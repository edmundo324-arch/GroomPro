"use client";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { preparedView, offlineStatus, prepareOffline, reviewOffline, syncOffline } from '../lib/offline-device';
import type { OfflineCommand } from '../lib/offline-actions';
import { FloatingEditorWindow } from './floating-editor-window';
import './offline-indicator.css';
import {joinShop} from '../lib/shop-link';

type CloudStatus='Checking'|'Reachable'|'Unreachable'|'Sign-in required';
export function OfflineIndicator({ scope, employeeId }: { scope: string; employeeId?: string }) {
  const refreshReadiness=useRef<()=>void>(()=>{});
  const [online, setOnline] = useState(true);
  const [state, setState] = useState({ ready: false, pending: [] as OfflineCommand[], archived: [] as OfflineCommand[], lastSaved: 0, signInRequired: false,reportSavedAt:0 });
  const [shellReady, setShellReady] = useState(false);
  const [cloud,setCloud]=useState<CloudStatus>('Checking');
  const [testing,setTesting]=useState(false),[testResult,setTestResult]=useState(''),[storage,setStorage]=useState<number|null>(null);
  const [syncing,setSyncing]=useState(false);
  useEffect(()=>{
    if(!employeeId)return;
    const controller=new AbortController();
    let busy=false;
    async function probe(){
      if(busy||controller.signal.aborted)return;
      busy=true;
      try{
        if(!navigator.onLine){setCloud('Unreachable');return}
        const r=await fetch('/api/employee/session',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6000)])});
        const valid=r.ok && (await r.json()).employee?.id===employeeId;
        if(!controller.signal.aborted)setCloud(valid?'Reachable':r.ok||r.status===401||r.status===403?'Sign-in required':'Unreachable');
      }catch{if(!controller.signal.aborted)setCloud('Unreachable')}finally{busy=false}
    }
    void probe();const timer=setInterval(probe,30000);
    window.addEventListener('online',probe);window.addEventListener('offline',probe);window.addEventListener('focus',probe);
    return()=>{controller.abort();clearInterval(timer);window.removeEventListener('online',probe);window.removeEventListener('offline',probe);window.removeEventListener('focus',probe)};
  },[scope,employeeId]);
  const [review, setReview] = useState(false);
  const [linkEnabled,setLinkEnabled]=useState(''),[linkStatus,setLinkStatus]=useState('');
  const link=useRef<ReturnType<typeof joinShop>|null>(null);
  const linkKey='groompro:shop-link:'+scope;
  useEffect(()=>{setLinkEnabled(localStorage.getItem(linkKey)==='on'?linkKey:'');},[linkKey]);
  useEffect(()=>{
    if(linkEnabled!==linkKey||!scope||!employeeId||!state.ready)return;
    if(typeof RTCPeerConnection==='undefined'){setLinkStatus('This browser cannot connect to a shop host.');return;}
    const [tenantId,locationId]=scope.split(':');
    link.current=joinShop({tenantId,locationId,employeeId},async()=>(await offlineStatus()).pending,setLinkStatus);
    return ()=>{link.current?.close();link.current=null;};
  },[scope,employeeId,state.ready,linkEnabled]);
  useEffect(() => {
    if (!employeeId || !scope) return;
    const [tenantId, locationId] = scope.split(':');
    if (!tenantId || !locationId) return;
    let current=true,read=0;
    const update = () => {
      if(!current)return;
      const generation=++read;
      setOnline(navigator.onLine);
      void offlineStatus({tenantId,locationId,employeeId}).then(next=>{
        if(current&&generation===read)setState(next);
      }).catch(() => {});
    };
    const connect = () => {
      update();
      void prepareOffline({ tenantId, locationId, employeeId }).then(update);
    };
    connect();
    const openReview = () => {update(); setReview(true);};
    window.addEventListener('groompro:review-offline', openReview);
    window.addEventListener('online', connect);
    window.addEventListener('offline', update);
    window.addEventListener('groompro:offline-changed', update);
    const retry = window.setInterval(() => {
      if (navigator.onLine) {setSyncing(true);void syncOffline().finally(()=>setSyncing(false));}
    }, 20000);
    const resume = () => { if (navigator.onLine && document.visibilityState === 'visible') void syncOffline(); };
    refreshReadiness.current=update;
    document.addEventListener('visibilitychange', resume);
    const refresh = window.setInterval(connect, 10 * 60 * 1000);
    const shellPrepared = (event: MessageEvent) => { if (event.data?.type === 'shell-ready') setShellReady(true); };
    navigator.serviceWorker?.addEventListener('message', shellPrepared);
    if ('caches' in window) void caches.match('/__groompro_offline_shell').then(response => setShellReady(Boolean(response))).catch(() => {});
    if ('serviceWorker' in navigator && navigator.onLine) {
      void navigator.serviceWorker.register('/groompro-offline-worker.js').then(() => navigator.serviceWorker.ready).then(worker => {
        const assets = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src],link[rel="stylesheet"]')].map(node => 'src' in node ? node.src : node.href);
        assets.push(...performance.getEntriesByType('resource').map(entry => entry.name));
        worker.active?.postMessage({ type: 'prepare-shell', assets });
      }).catch(() => {});
    }
    return () => {
      current=false;
      clearInterval(retry);
      clearInterval(refresh);
      refreshReadiness.current=()=>{};
      document.removeEventListener('visibilitychange', resume);
      navigator.serviceWorker?.removeEventListener('message', shellPrepared);
      window.removeEventListener('groompro:review-offline', openReview);
      window.removeEventListener('online', connect);
      window.removeEventListener('offline', update);
      window.removeEventListener('groompro:offline-changed', update);
    };
  }, [scope, employeeId]);
  if (!employeeId) return null;
  const pending = state.pending.length;
  const issue = state.pending.find(command => command.issue);
  const status = issue ? 'Review offline changes' : state.signInRequired ? 'Sign in to sync' : pending ? pending + ' saved here · sync pending' : !online ? 'Working offline' : state.ready && shellReady ? 'Ready offline' : 'Preparing offline';
  const peers=link.current?.connections?.();
  const hostStatus=linkEnabled!==linkKey?'Sharing off':peers?.isHost?'This device is the shop host':peers?.connected?'Connected to shop host':'Local Server Unavailable';
  const mode=issue||state.signInRequired||cloud==='Sign-in required'?'Synchronization Required':syncing&&pending?'Synchronizing':!online||cloud==='Unreachable'?'Local Mode':cloud==='Reachable'?'Online':'Checking';
  async function testOffline(){
    setTesting(true);
    try{
      const ready=await preparedView(scope+':'+employeeId,s=>Array.isArray(s.tickets)&&Array.isArray(s.customers)&&!!s.lookups['/api/catalog']&&!!s.lookups['/api/calendar']);
      const shell=typeof caches!=='undefined' && !!await caches.match('/__groompro_offline_shell');
      setShellReady(shell);
      refreshReadiness.current();
      setTestResult(ready&&shell?'Passed: saved appointments, customers, catalog and app can be read locally.':'Incomplete: sign in online and wait for Ready offline.');
      const estimate=await navigator.storage?.estimate?.();
      setStorage(estimate?.quota!==undefined&&estimate.usage!==undefined?Math.round((estimate.quota-estimate.usage)/1048576):null);
    }catch{setTestResult('Device storage could not be read. Check browser storage permissions.')}
    finally{setTesting(false)}
  }
  function downloadReport(){
    const report={time:new Date().toISOString(),mode,network:navigator.onLine?'Network adapter online':'Network adapter offline',cloud,host:hostStatus,connectedPeers:peers?.connected||0,prepared:state.ready,shellReady,pending,conflicts:state.pending.filter(c=>c.issue).length,storageAvailableMB:storage,offlineReadTest:testResult||'Not tested'};
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='poodlemein-network-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="gp-offline-indicator">
    <button type="button" className="gp-btn" onClick={() => {if(!review)refreshReadiness.current();setReview(value => !value)}} aria-expanded={review} aria-label={status} title={mode+' · '+status}>
      <span className="gp-offline-status-text">{status}</span>
      <span className="gp-offline-status-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 18a4 4 0 0 1 0-8 6 6 0 0 1 11.5 1A3.5 3.5 0 0 1 18 18Z"/><path d="m9 14 2 2 4-4"/></svg>
        {(issue||state.signInRequired||pending>0)&&<small>{issue||state.signInRequired?'!':pending}</small>}
      </span>
    </button>
    {review && createPortal(<FloatingEditorWindow windowKey="offline-changes" title="Offline Changes" initialSize={{width:600,height:560}} onClose={() => setReview(false)} className="gp-offline-review" style={{zIndex:2200}}>
      <section aria-label="Offline changes">
      <p role="status"><strong>{mode}</strong> · {hostStatus}</p>
      <fieldset><legend>Shop Device Connection</legend>
        <details><summary>How to connect a shop computer and phone</summary><ol>
          <li><strong>Shop computer.</strong> Open this shop while online, enable sharing below, then choose Use This Device as Shop Host. Keep the app open.</li>
          <li><strong>Phone or tablet.</strong> Join the same shop Wi-Fi. Open the same business and location, sign in, then enable sharing on that device too.</li>
        </ol></details>
        <label><input type="checkbox" checked={linkEnabled===linkKey} onChange={e=>{const enabled=e.target.checked;localStorage.setItem(linkKey,enabled?'on':'off');setLinkEnabled(enabled?linkKey:'');}}/> Enable Shop Device Sharing</label>
        {linkEnabled===linkKey&&<div><p role="status">{state.ready?linkStatus:'Preparing local records.'}</p>
          <button type="button" className="gp-btn" disabled={!link.current} onClick={()=>void link.current?.chooseHost()}>Use This Device as Shop Host</button>
          <p>Open Network diagnostics & troubleshooting below. Direct shop connections shows how many other devices this one can reach.</p></div>}
      </fieldset>
      <details><summary>Network diagnostics &amp; troubleshooting</summary>
        <p>Device network: {online?'Connected':'Offline'}. PoodleMeIn cloud: {cloud}. Direct shop connections: {peers?.connected||0}.</p>
        {linkEnabled===linkKey&&!peers?.connected&&<p>Keep the host open on the same private network. Guest Wi-Fi, client isolation, a firewall or separate network segments can prevent a connection. This device cannot determine which one applies.</p>}
        <p>Pending changes: {pending}. Messages waiting for sync: {state.pending.filter(c=>c.url?.split('?')[0]==='/api/communications').length}. Changes needing review: {state.pending.filter(c=>c.issue).length}.</p>
        <button type="button" disabled={testing} onClick={testOffline}>Test offline readiness</button>
        {testResult&&<p role="status">{testResult}</p>}{storage!==null&&<p>Browser storage available on this device: {storage} MB.</p>}
        <button type="button" onClick={downloadReport}>Download support diagnostic report</button>
      </details>
      <p>{pending ? 'These changes are saved on this device until PoodleMeIn confirms them.' : state.ready ? 'The local records are ready.' : 'Keep PoodleMeIn open online while this device prepares.'}</p>
      <p>{state.reportSavedAt?`Reporting history is available through the copy saved ${new Date(state.reportSavedAt).toLocaleString()}.`:"Full reporting history has not finished preparing on this device. Keep PoodleMeIn connected to finish; previously opened reports remain available."}</p>
      {state.signInRequired && <p>Sign in as the employee who saved these changes to resume syncing.</p>}
      {issue && <>
        <p role="alert">{issue.issue?.replace(/\b(?:GoDaddy|GroomPro)\b/g,'PoodleMeIn')}</p>
        <details><summary>Saved change</summary><pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(JSON.parse(issue.body || '{}'), null, 2)}</pre></details>
        {issue.cloud != null && <details><summary>Current PoodleMeIn record</summary><pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(issue.cloud, null, 2)}</pre></details>}
        <div className="gp-actions">
          {issue.cloud != null && <button className="gp-btn" onClick={() => void reviewOffline(issue.id, 'device')}>Use my changes</button>}
          {issue.attendanceDecision&&<><button className="gp-btn" onClick={()=>void reviewOffline(issue.id,'attendance-send')}>Send new request and sync</button><button className="gp-btn" onClick={()=>void reviewOffline(issue.id,'attendance-skip')}>Sync without sending</button></>}
          {issue.warning && <button className="gp-btn" onClick={() => void reviewOffline(issue.id, 'warning')}>Accept warning and sync</button>}
          <button className="gp-btn" onClick={() => void reviewOffline(issue.id, 'retry')}>Try again</button>
          <button className="gp-btn" onClick={() => void reviewOffline(issue.id, 'cloud')}>{issue.cloud == null ? 'Set change aside' : 'Keep PoodleMeIn version'}</button>
        </div>
      </>}
      {state.archived.length > 0 && <details><summary>Changes set aside on this device ({state.archived.length})</summary>
        {state.archived.map(command => <details key={command.id}><summary>{new Date(command.createdAt).toLocaleString()} · {command.issue}</summary>
          <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(JSON.parse(command.body || '{}'), null, 2)}</pre>
        </details>)}
      </details>}
      {!issue && pending > 0 && <button className="gp-btn" disabled={!online} onClick={() => void syncOffline()}>Sync now</button>}
      </section>
    </FloatingEditorWindow>,document.body)}
  </div>;
}
