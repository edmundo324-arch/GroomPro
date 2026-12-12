import {preparedDirectory} from '../lib/offline-device';
import {usePreferenceScope} from './floating-editor-window';
import {useEffect, useRef, useState} from 'react';
import {employeeFetch} from '../lib/employee-fetch';
import {useModuleRefresh} from './module-view';

type Request = {url: string; revision: number; delay: number};

// ModuleView keeps this component mounted for the current employee and shop.
// Switching screens must neither cancel a pending read nor repeat a completed one.
export function useProfileList<T extends {id: string}>(url: string, collection: 'customers' | 'pets', delay: number) {
  const scope=usePreferenceScope();
  const firstRead=useRef(true);
  const {visible, revision} = useModuleRefresh([
    '/api/customers', '/api/pets', '/api/customer-tags', '/api/tickets'
  ]);
  const [request, setRequest] = useState<Request>();
  const [result, setResult] = useState<{url: string; rows: T[]}>();
  const [failure, setFailure] = useState<{request: Request; message: string}>();

  useEffect(() => {
    if (!visible) {
      if (failure) setRequest(undefined);
      return;
    }
    setRequest(previous => previous?.url === url && previous.revision === revision
      ? previous : {url, revision, delay});
  }, [visible, url, revision, delay, failure]);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    async function read(next:Request) {
      let liveReceived=false;
      if(firstRead.current && scope && navigator.onLine){
        void preparedDirectory(scope,next.url).then(data=>{
          const rows=data?.[collection];
          if(!liveReceived && !controller.signal.aborted && rows?.length)
            setResult(previous=>previous??{url:next.url,rows});
        }).catch(()=>{});
      }
      firstRead.current=false;
      try {
        const response = await employeeFetch(next.url, {signal: controller.signal, cache: 'no-store',priority:'high'});
        liveReceived=true;
        if(!controller.signal.aborted&&(response.status===401||response.status===403))setResult(undefined);
        const data = await response.json();
        if (!response.ok) throw Error(data.error || 'Could not load ' + collection + '.');
        if (!controller.signal.aborted) {
          setResult({url: next.url, rows: data[collection] || []});
          setFailure(undefined);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setFailure({request:next, message: error instanceof Error ? error.message : 'Could not load ' + collection + '.'});
        }
      }
    }
    const timer = window.setTimeout(()=>void read(request),request.delay);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [request, collection]);

  const current = result?.url === url;
  const error = failure && failure.request === request && request.url === url ? failure.message : '';
  function updateRow(row: Partial<T> & {id: string}) {
    setResult(previous => previous && {...previous, rows: previous.rows.map(item =>
      item.id === row.id ? {...item, ...row} : item)});
  }
  return {rows: current ? result.rows : [], loading: !current && !error, error, updateRow};
}
