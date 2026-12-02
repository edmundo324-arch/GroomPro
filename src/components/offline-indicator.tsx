"use client";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { offlineStatus, prepareOffline, reviewOffline, syncOffline } from '../lib/offline-device';
import type { OfflineCommand } from '../lib/offline-actions';
import { FloatingEditorWindow } from './floating-editor-window';
import './offline-indicator.css';
import {joinShop} from '../lib/shop-link';

export function OfflineIndicator({ scope, employeeId }: { scope: string; employeeId?: string }) {
  const [online, setOnline] = useState(true);
  const [state, setState] = useState({ ready: false, pending: [] as OfflineCommand[], archived: [] as OfflineCommand[], lastSaved: 0, signInRequired: false,reportSavedAt:0 });
  const [shellReady, setShellReady] = useState(false);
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
    const update = () => {
      setOnline(navigator.onLine);
      void offlineStatus().then(setState).catch(() => {});
    };
    const connect = () => {
      update();
      void prepareOffline({ tenantId, locationId, employeeId });
    };
    connect();
    const openReview = () => {update(); setReview(true);};
    window.addEventListener('groompro:review-offline', openReview);
    window.addEventListener('online', connect);
    window.addEventListener('offline', update);
    window.addEventListener('groompro:offline-changed', update);
    const retry = window.setInterval(() => {
      if (navigator.onLine) void syncOffline();
    }, 20000);
    const resume = () => { if (navigator.onLine && document.visibilityState === 'visible') void syncOffline(); };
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
      clearInterval(retry);
      clearInterval(refresh);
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
  return <div className="gp-offline-indicator">
    <button type="button" className="gp-btn" onClick={() => setReview(value => !value)} aria-expanded={review} aria-label={status} title={status}>
      <span className="gp-offline-status-text">{status}</span>
      <span className="gp-offline-status-icon" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 18a4 4 0 0 1 0-8 6 6 0 0 1 11.5 1A3.5 3.5 0 0 1 18 18Z"/><path d="m9 14 2 2 4-4"/></svg>
        {(issue||state.signInRequired||pending>0)&&<small>{issue||state.signInRequired?'!':pending}</small>}
      </span>
    </button>
    {review && createPortal(<FloatingEditorWindow windowKey="offline-changes" title="Offline Changes" initialSize={{width:600,height:560}} onClose={() => setReview(false)} className="gp-offline-review" style={{zIndex:2200}}>
      <section aria-label="Offline changes">
      <fieldset><legend>Shop Device Connection</legend>
        <label><input type="checkbox" checked={linkEnabled===linkKey} onChange={e=>{const enabled=e.target.checked;localStorage.setItem(linkKey,enabled?'on':'off');setLinkEnabled(enabled?linkKey:'');}}/> Enable Shop Device Sharing</label>
        {linkEnabled===linkKey&&<div><p role="status">{state.ready?linkStatus:'Preparing local records.'}</p>
          <button type="button" className="gp-btn" disabled={!link.current} onClick={()=>void link.current?.chooseHost()}>Use This Device as Shop Host</button>
          <p>Connect each device while online on the same Wi-Fi. Keep PoodleMeIn open on the host during an outage.</p></div>}
      </fieldset>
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
