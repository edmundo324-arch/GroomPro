"use client";
// DEVICE SYNCHRONIZATION STARTS HERE
import {mergeTicketRows} from './live-ticket-rows';
import {downloadReportHistory,type ReportHistory} from './offline-report-history';
import {offlineReport,offlineShopComparison} from './offline-report';
import { tipTeam,dogTipTeams } from './ticket-tips';
import { offlineAttendanceChoice, offlineRecordId, offlineAction, offlineRecordVersion, offlineScopeKey, offlineTargetKey, type OfflineCommand, type OfflineScope } from './offline-actions';
import { reportHistoryInfoKey, reportHistoryKey, saveDeviceSnapshot, readSnapshotAndOutbox, deviceSnapshotTime, deviceRead, deviceUpdate, emptyOutbox, outboxKey, snapshotKey, type OfflineOutbox } from './offline-device-store';
import { findRecord, offlineReadRecords, projectOffline, type OfflineRecords } from './offline-records';

import {unlockedScopeMatches,localPinSession,lockedForPin,pinLocked,preparedShiftScopes,signChange,shiftFetch} from './offline-pin-device';
import type {ShiftGrant} from './offline-pin-proof';
export async function activateLocalEmployee(grant:ShiftGrant){
  const scope={tenantId:grant.tenantId,locationId:grant.locationId,employeeId:grant.employeeId};
  if(!await deviceSnapshotTime(scope))throw Error('Prepare this employee on this device online first.');
  identityRevision++;
  preparingScope = '';
  await deviceUpdate<ActiveDevice>(activeKey,()=>({scope,validUntil:Date.now()+grant.idleMinutes*60000}));
  localAccessBlocked=false;
}
const activeKey = 'active-employee';
const lookups = ['/api/communications','/api/customer-tags','/api/staff-tasks','/api/offline/schedules','/api/booking-assets','/api/locations','/api/time-clock','/api/catalog', '/api/operating-hours', '/api/workflow-settings', '/api/customer-display', '/api/pet-display', '/api/breeds', '/api/features'];
import {peerEdits} from './shop-link';

type ActiveDevice = { scope: OfflineScope; validUntil: number };
let syncing: Promise<void> | null = null;
let preparing: Promise<void> | null = null;
let preparingScope = '';
let identityRevision = 0;
let unreachableUntil = 0;
let localAccessBlocked = false;

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'X-GroomPro-Device': 'true' },
});
function change() { window.dispatchEvent(new Event('groompro:offline-changed')); }
const same = (left: OfflineScope, right: OfflineScope) => offlineScopeKey(left) === offlineScopeKey(right);
const ticketSyncChannel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('groompro:ticket-sync') : null;
ticketSyncChannel?.addEventListener('message', async event => {
  const detail = event.data;
  if (!detail?.offlineSync || typeof detail.ticketId !== 'string') return;
  const active = await activeDevice();
  if (active && active.scope.tenantId === detail.tenantId && active.scope.locationId === detail.locationId)
    window.dispatchEvent(new CustomEvent('groompro:ticket-changed', { detail }));
});
function ticketSynced(scope: OfflineScope, ticketId: string) {
  const detail = { tenantId: scope.tenantId, locationId: scope.locationId, ticketId, offlineSync: true };
  window.dispatchEvent(new CustomEvent('groompro:ticket-changed', { detail }));
  ticketSyncChannel?.postMessage(detail);
}

async function activeDevice(): Promise<ActiveDevice | undefined> {
  if (localAccessBlocked || lockedForPin()) return;
  try {
    const active = await deviceRead<ActiveDevice>(activeKey);
    if (active && (localPinSession() ? unlockedScopeMatches(active.scope) : active.validUntil > Date.now())) return active;
  } catch { /* Storage may be unavailable in a private window. */ }
}

export async function offlineStatus(expected?: OfflineScope) {
  const active = await activeDevice();
  if (!active || (expected && !same(expected,active.scope))) return { ready: false, pending: [], archived: [], lastSaved: 0, signInRequired: false,reportSavedAt:0 };
  const [savedAt, queue, history] = await Promise.all([
    deviceSnapshotTime(active.scope),
    deviceRead<OfflineOutbox>(outboxKey(active.scope)),
    deviceRead<Pick<ReportHistory,'asOf'>>(reportHistoryInfoKey(active.scope)),
  ]);
  return { reportSavedAt:history?Date.parse(history.asOf):0, ready: savedAt !== undefined, pending: queue?.pending || [], archived: queue?.archived || [], lastSaved: savedAt || 0, signInRequired: Boolean(queue?.signInRequired) };
}

export async function stopOfflineAccess() {
  localAccessBlocked = true;
  identityRevision++;
  preparingScope = '';
  await deviceUpdate<ActiveDevice>(activeKey, () => undefined).catch(() => {});
  change();
}

async function refreshDevice(scope: OfflineScope) {
  const revision = identityRevision;
  const {snapshot: existing, queue: previous} = await readSnapshotAndOutbox<OfflineRecords>(scope);
  // Preserve the bases used by device edits until every pending change is confirmed.
  if (existing && previous?.pending.length) return;
  const response = await fetch('/api/offline/snapshot?' + new URLSearchParams({ locationId: scope.locationId }), { cache: 'no-store' });
  if (!response.ok) return;
  const snapshot: OfflineRecords = await response.json();
  if (!same(scope, snapshot.scope) || revision !== identityRevision) return;
  const requestLookups = [...lookups,
    '/api/calendar?' + new URLSearchParams({ start: snapshot.start, end: new Date(+new Date(snapshot.start) + 86400000).toISOString(), locationId: scope.locationId }),
    '/api/offline/staff?' + new URLSearchParams({ locationId: scope.locationId }),
  ];
  const denied = new Set<string>();
  // Leave connections and server capacity for the open screen during preparation.
  async function lookup(url:string) {
    const key = url.split('?')[0].replace('/offline/staff', '/employees');
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) return [key, await res.json()] as const;
      if (res.status === 401 || res.status === 403) {
        denied.add(key);
        return [key, null] as const;
      }
    } catch { /* Keep the last complete copy. */ }
    return null;
  }
  const results:Awaited<ReturnType<typeof lookup>>[]=[];
  for(let i=0;i<requestLookups.length;i+=2){
    if(revision!==identityRevision)return;
    results.push(...await Promise.all(requestLookups.slice(i,i+2).map(lookup)));
  }
  // A denied lookup must also be removed from the existing copy, even when
  // the denied resource prevents this refresh from preparing a new snapshot.
  if (denied.size && revision === identityRevision) {
    await deviceUpdate<OfflineRecords>(snapshotKey(scope), current => {
      if (!current?.lookups || revision !== identityRevision) return current;
      for (const key of denied) delete current.lookups[key];
      return current;
    });
  }
  snapshot.lookups = { ...existing?.lookups, ...Object.fromEntries(results.filter(result => result !== null)) };
  if (!['/api/catalog', '/api/operating-hours', '/api/calendar', '/api/employees'].every(url => snapshot.lookups[url])) return;
  const expectedReceipts = previous?.confirmed.map(entry => entry.command.id) || [];
  if (!await saveDeviceSnapshot(scope, snapshot, expectedReceipts, () => revision === identityRevision)) return;
  await deviceUpdate<ActiveDevice>(activeKey, current => revision === identityRevision ? {
    scope, validUntil: Date.now() + 12 * 60 * 60 * 1000,
  } : current);
  if (revision === identityRevision) localAccessBlocked = false;
  if (typeof navigator.storage?.persist === 'function') void navigator.storage.persist().catch(() => {});
  change();
  // Keep reporting history separate from editable records and their conflict bases.
  try {
    async function prepareHistory(reportScope:OfflineScope){
      const previousHistory=await deviceRead<Pick<ReportHistory,'accessKey'|'canManageTime'>>(reportHistoryInfoKey(reportScope));
      const discardHistory=async()=>{await deviceUpdate(reportHistoryKey(reportScope),()=>undefined);await deviceUpdate(reportHistoryInfoKey(reportScope),()=>undefined)};
      const history=await downloadReportHistory(async(part,after)=>{
        const result=await fetch('/api/offline/report-history?'+new URLSearchParams({locationId:reportScope.locationId,part,after}),{cache:'no-store'});
        if(!result.ok){if([401,403].includes(result.status))await discardHistory();throw Error('Reporting history is unavailable.');}
        const page=await result.json();if(previousHistory&&(previousHistory.accessKey!==page.accessKey||previousHistory.canManageTime!==page.canManageTime))await discardHistory();return page;
      },()=>revision===identityRevision&&navigator.onLine);
      if(history&&same(reportScope,history.scope)&&revision===identityRevision){await deviceUpdate<ReportHistory>(reportHistoryKey(reportScope),()=>history);await deviceUpdate(reportHistoryInfoKey(reportScope),()=>({asOf:history.asOf,accessKey:history.accessKey,canManageTime:history.canManageTime}));return history;}
      return null;
    }
    const history=await prepareHistory(scope),manifestKey='report-shops:'+offlineScopeKey(scope);
    if(history?.canManageTime){
      await deviceUpdate(manifestKey,()=>undefined);
      const response=await fetch('/api/reports?locations=1',{cache:'no-store'});if(!response.ok)throw Error('Shop list unavailable.');const data=await response.json();
      const locations=Array.isArray(data.locations)?data.locations:[];
      if(!locations.some((l:any)=>l.id===scope.locationId))throw Error('Shop list changed.');
      for(const location of locations){if(location.id===scope.locationId)continue;if(!await prepareHistory({...scope,locationId:location.id}))throw Error('Shop history incomplete.');}
      if(revision===identityRevision)await deviceUpdate(manifestKey,()=>({scope,locations,accessKey:history.accessKey}));
    }else await deviceUpdate(manifestKey,()=>undefined);

  } catch { /* Retain the last complete history after interrupted downloads. */ }
  change();
}

export function prepareOffline(scope: OfflineScope) {
  if(pinLocked())return Promise.resolve();
  const key = offlineScopeKey(scope);
  if (preparing && preparingScope === key) return preparing;
  preparingScope = key;
  const task = (async () => {
    if (!navigator.onLine) return;
    const current = await activeDevice();
    if (current && !same(current.scope, scope)) await stopOfflineAccess();
    // A fresh online sign-in for this same employee also unlocks an outbox
    // whose prior offline session expired.
    const savedAt = await deviceSnapshotTime(scope);
    if (savedAt !== undefined) {
      const revision = identityRevision;
      await deviceUpdate<ActiveDevice>(activeKey, current => revision === identityRevision ? ({ scope, validUntil: Date.now() + 12 * 60 * 60 * 1000 }) : current);
      if (revision !== identityRevision || pinLocked()) return;
      localAccessBlocked = false;
      // A saved copy and its pending changes are usable before report downloads finish.
      change();
    }
    await refreshDevice(scope);
    void syncOffline();
  })().catch(() => change());
  preparing = task;
  void task.finally(() => { if (preparing === task) preparing = null; });
  return task;
}

async function projected(active: ActiveDevice, includePeers=false, bases?: Map<string,any>) {
  const {snapshot, queue: storedQueue} = await readSnapshotAndOutbox<OfflineRecords>(active.scope);
  if (!snapshot) return null;
  const queue = storedQueue || emptyOutbox();
  for (const entry of queue.confirmed) {
    try {
      projectOffline(snapshot, entry.command);
      for (const [key, version] of Object.entries(entry.result.offlineVersions || {})) {
        const colon = key.indexOf(':');
        const record = findRecord(snapshot, key.slice(0, colon), key.slice(colon + 1));
        if(record){if(key.startsWith('package:')||key.startsWith('schedules:'))record._offlineVersion=version;else record.updatedAt=version;}
      }
      if(entry.result.task&&snapshot.lookups['/api/staff-tasks']){const rows=snapshot.lookups['/api/staff-tasks'].tasks,index=rows.findIndex((t:any)=>t.id===entry.result.task.id);if(index<0)rows.push(entry.result.task);else rows[index]=entry.result.task;}
      if(entry.result.clock&&snapshot.lookups['/api/time-clock'])snapshot.lookups['/api/time-clock'].clocks[entry.result.userId]=entry.result.clock;
      if (entry.result.ticket) {
        const record = findRecord(snapshot, 'ticket', entry.result.ticket.id);
        if (record) Object.assign(record, { arrivalPriorityPending: false }, entry.result.ticket);
      }
    } catch { /* The cloud receipt still confirms the saved operation. */ }
  }
  const peerCommands=includePeers?peerEdits(active.scope):[];
  const pending=peerCommands.length?[...new Map([...peerCommands,...queue.pending].map(c=>[c.id,c])).values()].sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id)):queue.pending;
  for (const command of pending) {
    if (bases) {
      const action=offlineAction(new URL(command.url,location.origin),command.method,JSON.parse(command.body));
      if(action?.target?.entity==='ticket' && !bases.has(action.target.id)){
        bases.set(action.target.id,structuredClone(findRecord(snapshot,'ticket',action.target.id)));
      }
    }
    try { projectOffline(snapshot, command); } catch { /* Keep the original command available for review. */ }
  }
  return { snapshot, queue };
}

function pendingReportTickets(data:{snapshot:OfflineRecords;queue:OfflineOutbox}|null){
 if(!data)return [];
const ids=new Set<string>();for(const command of data.queue.pending){try{const body=JSON.parse(command.body),action=offlineAction(new URL(command.url,location.origin),command.method,body);if(action?.target?.entity==='ticket'||action?.target?.entity==='draft')ids.add(action.target.id);if(action?.create==='ticket'||body.kind==='REBOOK'||new URL(command.url,location.origin).pathname==='/api/tickets/rebook')ids.add(offlineRecordId(command.id));}catch{}}
 return data.snapshot.tickets.filter(t=>ids.has(t.id));
}

export async function offlineBootstrap() {
  const active = await activeDevice();
  const state = active && await deviceRead<OfflineRecords>(snapshotKey(active.scope));
  return state ? { employee: state.employee, scope: state.scope, features: state.lookups['/api/features']?.features || [] } : null;
}

function sendCommand(command: OfflineCommand, version: OfflineCommand['version'], live?: RequestInit, signed=false) {
  const url = new URL(command.url, window.location.origin);
  if (!url.searchParams.has('locationId')) url.searchParams.set('locationId', command.locationId);
  const metadata = { id: command.id, tenantId: command.tenantId, locationId: command.locationId, employeeId: command.employeeId, createdAt: command.createdAt, version, live: Boolean(live) };
  const headers = new Headers(live?.headers);
  headers.set('Content-Type', 'application/json');
  headers.set('x-groompro-offline', encodeURIComponent(JSON.stringify(metadata)));
  if(command.attendanceChoice)headers.set('x-groompro-attendance-choice',JSON.stringify(command.attendanceChoice));
  if (command.overrides?.length) headers.set('x-groompro-scheduling-overrides', encodeURIComponent(JSON.stringify(command.overrides)));
  if(signed)headers.set('x-pmi-shift',JSON.stringify(command.shiftProof));
  return (signed?shiftFetch:fetch)(url, { ...live, method: command.method, body: command.body || '{}', headers, cache: 'no-store' });
}

async function confirmCommand(key: string, command: OfflineCommand, result: any) {
  await deviceUpdate<OfflineOutbox>(key, latest => {
    if (!latest?.pending.some(entry => entry.id === command.id)) return latest;
    return { ...latest, signInRequired: false, pending: latest.pending.filter(entry => entry.id !== command.id),
      confirmed: [...latest.confirmed, { command, result }] };
  });
}

async function saveOnDevice(active: ActiveDevice, url: URL, method: string, raw: string, live?: RequestInit, missingTicketRequest?: RequestInit) {
  const body = JSON.parse(raw || '{}');
  const action = offlineAction(url, method, body);
  if (!action) {
    if(url.pathname==='/api/pos-operation'&&(body.kind==='PAYMENT'||body.kind==='CLOSE'))
      return json({error:'Connect to the shop and sign in online to record a payment or close this ticket.'},409);
    return json({error:'This action needs a connection. Your other offline changes are still saved.'},409);
  }
  const data = await projected(active);
  if (!data) {
    if (live) return fetch(url, live);
    return json({ error: 'Open PoodleMeIn online to prepare this device for offline work.' }, 409);
  }
  if(url.pathname==='/api/communications'){
    if (!data.snapshot.lookups['/api/communications']) return live ? fetch(url, live) : json({error:'Open Messaging online with this employee before queuing a message.'},403);
    const customer=data.snapshot.customers.find(c=>c.id===body.customerId);
    const phones=(customer?.phones||[]).filter((p:any)=>p.smsEnabled!==false);
    const phone=body.toAddress?phones.find((p:any)=>p.number===body.toAddress):body.phoneId?phones.find((p:any)=>p.id===body.phoneId):phones.find((p:any)=>p.isPrimary)||phones[0];
    const destination=body.channel==='EMAIL'?customer?.email:phone?.number;
    if(!destination)return live?fetch(url,live):json({error:'Open this customer online to prepare their contact details before queuing a message.'},409);
    raw=JSON.stringify({...body,expectedRecipient:destination,...(body.channel==='SMS'?{phoneId:phone.id}:{})});
  }
  const target = action.target;
  const record = target && findRecord(data.snapshot, target.entity, target.id);
  const predecessor=(queue:OfflineOutbox)=>target && [...queue.pending].reverse().find(prior => {
      const route = new URL(prior.url, window.location.origin);
      const priorBody = JSON.parse(prior.body || '{}');
      const priorAction = offlineAction(route, prior.method, priorBody);
      if (priorAction?.target && offlineTargetKey(priorAction.target) === offlineTargetKey(target)) return true;
      if (target.entity === 'ticket' && (priorBody.draft?.draftId === target.id || route.pathname === '/api/tickets' && prior.method === 'POST' && priorBody.draftId === target.id)) return true;
      return target.id === 'offline-' + prior.id;
    });
  // A stale copy can predate the pet or customer opened from a live ticket.
  // Preserve same-record ordering and let the server check the previous note.
  if(target && !record && url.pathname==='/api/grooming-notes' && body.permanent){
    if(predecessor(data.queue)||target.id.startsWith('offline-'))
      return json({error:'This profile has changes waiting to sync. Review Offline Changes before saving these notes.'},409);
    const onlineRequest=live??missingTicketRequest;
    if(onlineRequest)return fetch(url,onlineRequest);
    return json({error:'These notes are unavailable offline. Reconnect and reopen the profile to save your changes.'},409);
  }
  if(target?.entity==='ticket'&&!record){
    const waiting=()=>json({error:'This ticket has device changes waiting to sync. Open sync status and resolve them before continuing.'},409);
    if(predecessor(data.queue))return waiting();
    const onlineRequest=live??missingTicketRequest;
    // Synced rebookings retain their device-generated ID beyond the snapshot window.
    if(onlineRequest&&target.id.startsWith('offline-')){
      const check=await fetch('/api/tickets/'+encodeURIComponent(target.id),{cache:'no-store'});
      if(!check.ok|| (await check.json()).ticket?.id!==target.id)
        return json({error:'The shop could not verify this ticket. Reopen it online before making changes.'},409);
      const current=await deviceRead<ActiveDevice>(activeKey);
      if(!current||!same(current.scope,active.scope))return json({error:'Reopen this ticket under the original shop and employee.'},409);
      const latest=await deviceRead<OfflineOutbox>(outboxKey(active.scope));
      if(latest&&predecessor(latest))return waiting();
    }
    if(onlineRequest)return fetch(url,onlineRequest);
    return json({error:'This ticket is not saved on this device. Reconnect and reopen it to continue.'},409);
  }
  const command: OfflineCommand = {
    ...active.scope, id: crypto.randomUUID(), url: url.pathname + url.search, method, body: raw,
    version: offlineRecordVersion(record), createdAt: Date.now(),
  };
  let result;
  try { result = projectOffline(data.snapshot, command); }
  catch (error) { if (live) return fetch(url, live); throw error; }
  if ('error' in result && result.error) return live ? fetch(url, live) : json(result, 409);
  const key = outboxKey(active.scope);
  // Sign the exact dependency and save both the edit and its proof atomically.
  // A second tab may append another change while Web Crypto is signing.
  const revision=identityRevision;
  for (;;) {
    const before=await deviceRead<OfflineOutbox>(key) || emptyOutbox();
    command.follows=predecessor(before)?.id;
    command.shiftProof=await signChange(command);
    let added=false;
    await deviceUpdate<OfflineOutbox>(key,existing=>{
      const queue=existing || emptyOutbox();
      if(revision!==identityRevision || lockedForPin())throw Error('The employee changed. Open the record again.');
      if(predecessor(queue)?.id!==command.follows)return queue;
      if(live&&!queue.pending.length)command.directUntil=Date.now()+65000;
      added=true;
      return {...queue,pending:[...queue.pending,command]};
    });
    if(added)break;
  }
  if (command.directUntil) {
    let response: Response | undefined;
    try { response = await sendCommand(command, command.version, live); }
    catch { unreachableUntil = Date.now() + 15000; }
    if (response?.ok) {
      try {
        const receipt = await response.clone().json();
        await confirmCommand(key, command, receipt);
        change();
        const ticketId = receipt.ticket?.id || (target?.entity === 'ticket' ? target.id : null);
        if (ticketId) ticketSynced(active.scope, ticketId);
        return response;
      } catch { /* If the receipt is interrupted, retry the same command. */ }
    } else if (response && response.status < 500 && response.status !== 429) {
      await deviceUpdate<OfflineOutbox>(key, latest => latest && ({
        ...latest, pending: latest.pending.filter(entry => entry.id !== command.id),
      }));
      change();
      // This is a new online command rejected before any write, not an old
      // queued edit. Send it using the current authenticated session instead
      // of a stale device snapshot identity. Never reassign queued edits.
      if (response.status === 403 && (await response.clone().json().catch(()=>null))?.code === 'OFFLINE_SCOPE_MISMATCH') {
        await stopOfflineAccess();
        return fetch(url, live);
      }
      return response;
    }
    await deviceUpdate<OfflineOutbox>(key, latest => latest && ({
      ...latest, pending: latest.pending.map(entry => entry.id === command.id ? { ...entry, directUntil: undefined } : entry),
    }));
    change();
    return json({ ...result, offlinePending: true }, 202);
  }
  change();
  if (navigator.onLine) void syncOffline();
  return json({ ...result, offlinePending: true }, 202);
}

// The screen supplies its signed-in business, location and employee scope.
export async function preparedView(scope: string, select: (snapshot: OfflineRecords) => any) {
  const epoch = identityRevision;
  const device = await activeDevice();
  if (!device || !scope) return;
  const key = [device.scope.tenantId, device.scope.locationId, device.scope.employeeId].join(':');
  if (scope !== key) return;
  const data = await projected(device,true);
  if (data && same(data.snapshot.scope, device.scope) && epoch === identityRevision && !localAccessBlocked) {
    return select(data.snapshot);
  }
}

export function preparedDirectory(scope:string, path:string) {
  const url=new URL(path, location.origin);
  if(!['/api/customers/search','/api/pets'].includes(url.pathname))return Promise.resolve(undefined);
  return preparedView(scope, snapshot=>offlineReadRecords(snapshot,url));
}

export function preparedTicket(scope: string, id: string) {
  return preparedView(scope, snapshot => {
    if (!snapshot.tickets.some(t => t.id === id && t.locationId === snapshot.scope.locationId)) return;
    return offlineReadRecords(snapshot, new URL('/api/tickets/' + encodeURIComponent(id), location.origin));
  });
}

export function preparedCalendar(scope: string, range: (timezone: string) => URL) {
  return preparedView(scope, snapshot => {
    const zone = snapshot.location.timezone, url = range(zone);
    const start = Date.parse(url.searchParams.get('start') || '');
    const end = Date.parse(url.searchParams.get('end') || '');
    if (start >= Date.parse(snapshot.start) && end <= Date.parse(snapshot.through)) {
      return {zone, hours:snapshot.lookups['/api/operating-hours'], data: offlineReadRecords(snapshot, url)};
    }
  });
}

export async function deviceFetch(input: string, init?: RequestInit): Promise<Response> {
  if (typeof window === 'undefined') return fetch(input, init);
  const url = new URL(input, window.location.origin);
  if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return fetch(input, init);
  const method = (init?.method || 'GET').toUpperCase();
  const read = method === 'GET';
  // A replaced view can cancel in the same turn (including React's dev remount).
  // Stop before opening device storage, starting a live query or asking for a PIN.
  const signal=init?.signal;
  if(read&&signal){
    await Promise.resolve();
    signal.throwIfAborted();
  }
  if(lockedForPin())return json({error:'Sign in with your employee PIN.'},401);
  const offline = localPinSession() || !navigator.onLine || Date.now() < unreachableUntil;
  const active = offline || !read ? await activeDevice() : undefined;
  if (!read && (offline || active)) {
    const raw = typeof init?.body === 'string' ? init.body : '';
    if (active) {
      const queue = await deviceRead<OfflineOutbox>(outboxKey(active.scope)).catch(() => undefined);
      if (!offline && url.searchParams.get('locationId') && url.searchParams.get('locationId') !== active.scope.locationId) return fetch(input, init);
      if (!offline && queue?.pending.length) {
        // A saved outbox belongs to its original employee. Before appending a
        // new online edit, verify that another sign-in has not replaced them.
        try {
          const check=await fetch('/api/employee/session',{cache:'no-store'});
          const current=check.ok?(await check.json()).employee:undefined;
          if(check.status===401||check.ok&&(!current||current.id!==active.scope.employeeId)){
            await stopOfflineAccess();
            return fetch(input,init);
          }
        } catch { /* A valid prepared employee can still work while offline. */ }
      }
      if(!offline && url.pathname==='/api/tickets/tips' && queue?.pending.length){
        const ticketId=JSON.parse(raw||'{}').ticketId;
        if(ticketId && pendingReportTickets(await projected(active)).some(t=>t.id===ticketId)){
          await syncOffline();
          if(pendingReportTickets(await projected(active)).some(t=>t.id===ticketId))
            return json({error:'This ticket is still saving. Check the sync status, then save the tip again.'},409);
        }
      }
      const supported = !init?.body || typeof init.body === 'string';
      let allowed = false;
      try { allowed = supported && Boolean(offlineAction(url, method, JSON.parse(raw || '{}'))); } catch {}
      if (offline || allowed && queue?.pending.length) {
        if (!supported) return json({ error: 'This upload needs a connection.' }, 409);
        try { return await saveOnDevice(active, url, method, raw, undefined, offline ? undefined : init || {method}); }
        catch (error) { return json({ error: (error as Error).message || 'This device could not save the change.' }, 409); }
      }
      if (allowed && !offline) return saveOnDevice(active, url, method, raw, init || { method });
    } else if (offline) return json({ error: 'Sign in online to prepare this device for offline saves.' }, 409);
  }
  if (!read) return fetch(input, init);
  const onlineHistory=url.pathname==='/api/tickets/confirmation-request';
  // A transfer must refer to a saved recipient, even with unposted profile edits.
  const giftRecipient=url.pathname==='/api/customers/search' && url.searchParams.get('purpose')==='prepaid-gift';
  async function localRead() {
    if(giftRecipient)return json({error:'Reconnect to find the family before transferring prepaid visits.'},503);
    if(url.pathname==='/api/workflow-settings'&&url.searchParams.has('verifySave'))return json({error:'Reconnect to verify your saved settings.'},503);
    if(onlineHistory)return json({error:'Reconnect to check this appointment’s confirmation history.'},503);
    const device = active || await activeDevice();
    const data = device && await projected(device,true);
    if (data) {
      try {
        if(url.pathname==='/api/reports'&&device){
          const history=await deviceRead<ReportHistory>(reportHistoryKey(device.scope));
          if(history&&same(history.scope,device.scope)){
            if(url.searchParams.has('locations')){
              const manifest=await deviceRead<any>('report-shops:'+offlineScopeKey(device.scope));
              if(url.searchParams.get('locations')==='compare'){
                if(!history.canManageTime||!manifest||manifest.accessKey!==history.accessKey)throw Error('Reconnect as an owner or manager to finish preparing shop comparisons.');
                const histories=await Promise.all(manifest.locations.map((l:any)=>deviceRead<ReportHistory>(reportHistoryKey({...device.scope,locationId:l.id}))));
                if(histories.some(h=>!h))throw Error('Reconnect to finish preparing each shop’s reporting history.');
                const pendingByShop:Record<string,any[]>={};for(const l of manifest.locations)pendingByShop[l.id]=pendingReportTickets(l.id===device.scope.locationId?data:await projected({...device,scope:{...device.scope,locationId:l.id}}));
                return json(offlineShopComparison(histories as ReportHistory[],url.searchParams.get('from')||'',url.searchParams.get('through')||'',pendingByShop));
              }
              if(history.canManageTime&&manifest?.accessKey===history.accessKey)return json({locations:manifest.locations,selected:device.scope.locationId});
            }
            const requested=url.searchParams.get('locationId');if(requested&&requested!==device.scope.locationId){
              const manifest=await deviceRead<any>('report-shops:'+offlineScopeKey(device.scope));
              if(!history.canManageTime||manifest?.accessKey!==history.accessKey||!manifest.locations.some((l:any)=>l.id===requested))throw Error('This shop’s reporting history is not prepared on this device.');
              const other=await deviceRead<ReportHistory>(reportHistoryKey({...device.scope,locationId:requested}));if(!other?.canManageTime)throw Error('Reconnect to refresh this shop’s reporting access.');return json(offlineReport(other,url.searchParams,pendingReportTickets(await projected({...device,scope:{...device.scope,locationId:requested}}))));
            }

            return json(offlineReport(history,url.searchParams,pendingReportTickets(data)));
          }
        }
        if (device && url.pathname === '/api/whiteboard') {
          const day = url.searchParams.get('date');
          if (url.searchParams.get('locationId') && url.searchParams.get('locationId') !== device.scope.locationId) throw Error('Select the prepared shop.');
          const board = await deviceRead('board:' + offlineScopeKey(device.scope) + ':' + day);
          if (!board) throw Error('Open this Whiteboard date while online to prepare it.');
          data.snapshot.lookups['/api/whiteboard?date=' + day] = board;
        }
        const value = offlineReadRecords(data.snapshot, url);
        if (value !== undefined) return json(value);
      } catch (error) { return json({ error: (error as Error).message }, 404); }
    }
    return json({ error: 'This information is not available on this device.' }, 503);
  }
  if (offline) return localRead();
  try {
    // Unposted appointment edits never change the saved layout. Avoid loading
    // and replaying the device queue before reading the signed-in user's settings.
    const appearance = url.pathname === '/api/workflow-settings' || url.pathname === '/api/appearance';
    const board=url.pathname==='/api/whiteboard';
    const calendar=url.pathname==='/api/calendar';
    const ticketList=url.pathname==='/api/tickets/list';
    const appointmentHistory=url.pathname==='/api/tickets/upcoming';
    const device=appearance ? undefined : await activeDevice();
    const queue=device && await deviceRead<OfflineOutbox>(outboxKey(device.scope));
    const petId=url.searchParams.get('petId');
    if (petId && url.pathname.startsWith('/api/pets/') &&
        queue?.pending.some(c=>offlineRecordId(c.id)===petId && c.method==='POST' &&
          new URL(c.url,location.origin).pathname==='/api/pets')) {
      return json({error:'This pet is saved on this device and is waiting to sync. Open Review offline changes, then reopen the pet after the shop confirms the save.'},409);
    }
    const revision=identityRevision;
    const detailId=/^\/api\/tickets\/([^/]+)$/.exec(url.pathname)?.[1];
    const ticketDetail=detailId && queue?.pending.length && device &&
      (await deviceRead<OfflineRecords>(snapshotKey(device.scope)))?.tickets.some(ticket=>ticket.id===detailId);
    const liveTickets=board||calendar||ticketList||appointmentHistory||ticketDetail;
    // Unrelated pending tickets must not hide current team-review permissions.
    // Preserve local punches until their own queue has synced.
    // The task panel and overdue badge share this read. A queue entry for
    // another module cannot override current assignments or team permissions.
    const liveTasks=url.pathname==='/api/staff-tasks'&&!queue?.pending.some(command=>
      new URL(command.url,location.origin).pathname==='/api/staff-tasks');
    const liveClock=url.pathname==='/api/time-clock'&&!queue?.pending.some(c=>new URL(c.url,location.origin).pathname==='/api/time-clock');
    // A pending ticket does not own the customer or pet directory. Keep the
    // projected copy for unsynced profile edits, and on connection failure.
    const directory=['/api/customers/search','/api/customers/list','/api/pets'].includes(url.pathname);
    const messageRecipients=url.pathname==='/api/customers/list' && url.searchParams.get('purpose')==='messaging';

    const overlayDirectory=directory&&!giftRecipient&&!messageRecipients&&queue?.pending.some(command=>{
      const path=new URL(command.url,location.origin).pathname;
      return path==='/api/customers'||path.startsWith('/api/customers/')||path==='/api/pets';
    });
    // Account entries are posted online. A queued profile or ticket edit cannot
    // represent credit already spent elsewhere. Keep localRead for outages only.
    const liveCheckout=url.pathname==='/api/tickets/checkout'&&!queue?.pending.some(command=>{
      const id=url.searchParams.get('ticketId');
      try{return !id||offlineRecordId(command.id)===id||JSON.parse(command.body).ticketId===id||new URL(command.url,location.origin).pathname==='/api/tickets/'+id}catch{return true}
    });
    const liveAccount=url.pathname==='/api/customers/account';
    // A saved copy can predate the booked pets. Keep the projection when
    // note, family or current visit edits still need to be posted.
    const liveNotes=url.pathname==='/api/grooming-notes'&&!queue?.pending.some(command=>{
      const path=new URL(command.url,location.origin).pathname;
      if(path==='/api/grooming-notes'||path==='/api/pets'||path==='/api/customers'||path==='/api/customers/'+url.searchParams.get('customerId'))return true;
      const visit=url.searchParams.get('ticketId');
      if(!visit)return false;
      try{return offlineRecordId(command.id)===visit||JSON.parse(command.body).ticketId===visit}catch{return true}
    });
    // A blocked appointment must not hide newly stocked products from POS.
    // Preserve projected services/packages while a catalog edit is pending.
    const liveCatalog=url.pathname==='/api/catalog'&&!queue?.pending.some(command=>
      new URL(command.url,location.origin).pathname==='/api/catalog');
    const scheduleSources = ['/api/employee-schedules', '/api/schedule-overrides', '/api/booking-assets/schedules', '/api/employees'];
    const liveSchedule = (url.pathname === '/api/employee-schedules' || url.pathname === '/api/schedule-overrides') &&
      !queue?.pending.some(command => scheduleSources.includes(new URL(command.url, location.origin).pathname));
    if (!liveSchedule && !liveTasks && !liveCheckout && !liveNotes && !liveCatalog && !liveAccount && !directory && !liveClock && !liveTickets && !onlineHistory && url.pathname!=='/api/reports' && url.pathname!=='/api/communications' && url.pathname!=='/api/tickets/tips' && !url.pathname.startsWith('/api/employee/') && queue?.pending.length) {
      const result=await localRead();
      if(result.ok)return result;
    }
    signal?.throwIfAborted();
    const response=await fetch(input,liveSchedule||liveTasks||liveCheckout||liveNotes||liveCatalog||liveAccount||directory||liveTickets||appearance?{...init,cache:'no-store'}:init);
    // Only replace matches belonging to pending profiles. A device snapshot
    // can predate every other family that currently matches this search.
    if(response.ok && overlayDirectory && device && queue){
      const result=await response.clone().json();
      const key=url.pathname==='/api/pets'?'pets':'customers';
      if(!Array.isArray(result[key]))return response;
      const state=await projected(device,true);
      if(!state||revision!==identityRevision||!same(state.snapshot.scope,device.scope))return response;
      const customers=new Set<string>(),pets=new Set<string>();
      for(const command of [...queue.pending,...peerEdits(device.scope)]){
        const path=new URL(command.url,location.origin);
        if(path.pathname==='/api/grooming-notes')continue;
        try{
          const body=JSON.parse(command.body);
          const action=offlineAction(path,command.method,body);
          if(action?.create==='customer')customers.add(offlineRecordId(command.id));
          if(action?.target?.entity==='customer')customers.add(action.target.id);
          if(action?.create==='pet')pets.add(offlineRecordId(command.id));
          if(action?.target?.entity==='pet')pets.add(action.target.id);
        }catch{/* Malformed edits stay in review. */}
      }
      const editedOwners=new Set(customers);
      for(const family of state.snapshot.customers){
        if(family.pets.some((pet:any)=>pets.has(pet.id)))customers.add(family.id);
      }
      const query=new URL(url.href);
      query.searchParams.set('limit','all');
      let local;
      try{local=offlineReadRecords(state.snapshot,query)?.[key]}catch{return response}
      if(!Array.isArray(local))return response;
      const edited=(row:any)=>key==='pets'?pets.has(row.id)||editedOwners.has(row.customerId||row.customer?.id):customers.has(row.id);
      const matches=[...local.filter(edited),...result[key].filter((row:any)=>!edited(row))];
      if(key==='pets')matches.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
      else matches.sort((a,b)=>a.lastName.localeCompare(b.lastName)||a.firstName.localeCompare(b.firstName));
      const limit=url.searchParams.get('limit');
      return json({...result,[key]:limit==='all'?matches:matches.slice(0,Number(limit)||(key==='pets'?100:25))});
    }
    if(response.status===404 && detailId && queue?.pending.some(command=>offlineRecordId(command.id)===detailId)){
      const local=await localRead();
      if(local.ok)return local;
    }
    if (board && device && revision === identityRevision) {
      const day = url.searchParams.get('date');
      const location = url.searchParams.get('locationId');
      if (day && (!location || location === device.scope.locationId)) {
        const key = 'board:' + offlineScopeKey(device.scope) + ':' + day;
        if (response.ok) {
          const {layout, snapshot, employees, bathTeam, tickets} = await response.clone().json();
          const pushedIds = (tickets || []).slice(0, snapshot?.itemCount || 0).map((ticket:any) => ticket.id);
          const petTypesByTicket=Object.fromEntries((tickets||[]).filter((t:any)=>t.petServiceTypes).map((t:any)=>[t.id,t.petServiceTypes]));
          const handoffsByTicket=Object.fromEntries((tickets||[]).filter((t:any)=>t.handoffs).map((t:any)=>[t.id,t.handoffs]));
          await deviceUpdate(key, () => ({layout, snapshot, employees, bathTeam, pushedIds, petTypesByTicket, handoffsByTicket})).catch(() => {});
        } else if (response.status === 401 || response.status === 403) {
          await deviceUpdate(key, () => undefined).catch(() => {});
        }
      }
    }
    if(response.ok && device && queue?.pending.length && (liveTickets || url.pathname==='/api/tickets/tips' && url.searchParams.has('ticketId'))){
        const bases=new Map<string,any>();
        const state=await projected(device,false,bases);
        if(revision!==identityRevision || url.searchParams.has("locationId") && url.searchParams.get("locationId")!==device.scope.locationId)return response;
        const pending=pendingReportTickets(state);
        if(pending.length && state){
          const result=await response.clone().json();
          // Apply only fields edited on this device. A queued note or service edit must
          // never replace a coworker's confirmed check-in or renumber their arrival.
          const merge=(row:any)=>{
            const local=pending.find(ticket=>ticket.id===row.id),base=bases.get(row.id);
            if(!local||!base)return row;
            const merged={...row};
            for(const key of Object.keys(local)){
              if(key!=='updatedAt' && JSON.stringify(local[key])!==JSON.stringify(base[key]))merged[key]=local[key];
            }
            if(local.arrivalPriorityPending && merged.checkedInAt){
              merged.arrivalPriorityPending=!row.arrivalPriority;
              merged.arrivalPriority=row.arrivalPriority??local.localArrivalOrder;
            }
            if(board && merged.lines!==row.lines){
              const staff=new Map(result.employees.map((e:any)=>[e.id,e]));
              merged.lines=merged.lines.map((line:any)=>({...line,pet:merged.pets.find((p:any)=>p.petId===line.petId)?.pet||line.pet,assignedUser:staff.get(line.assignedUserId)||null}));
            }
            return merged;
          };
          if(appointmentHistory){
            const owner=url.searchParams.get('customerId');
            const inScope=(ticket:any)=>ticket.customerId===owner&&ticket.locationId===device.scope.locationId&&ticket.scheduledStart;
            const rows=result.tickets.map(merge).filter(inScope);
            const ids=new Set(rows.map((ticket:any)=>ticket.id));
            return json({...result,tickets:[...rows,...pending.filter(ticket=>inScope(ticket)&&!ids.has(ticket.id))]});
          }
          if(calendar||ticketList){
            const localRows=offlineReadRecords(state.snapshot,url).tickets as any[];
            result.tickets=mergeTicketRows(result.tickets,localRows,pending,bases,merge);
            return json(result);
          }
          if(board)return json({...result,tickets:result.tickets.map(merge)});
          if(ticketDetail && result.ticket)return json({...result,ticket:merge(result.ticket)});
          const local=pending.find(t=>t.id===url.searchParams.get('ticketId'));
          if(local){
            const team=tipTeam(local.lines,local.plannedAssignments||[]);
            const ids=new Set([...team.map(t=>t.userId),...result.allocation.shares.map((s:any)=>s.userId)]);
            const staff=state.snapshot.lookups['/api/employees']?.employees||[];
            const employees=[...new Map([...staff,...result.employees].map((e:any)=>[e.id,e])).values()].filter(e=>ids.has(e.id));
            return json({...result,employees,team,workedUserIds:team.map(t=>t.userId),dogs:dogTipTeams(local.lines,local.plannedAssignments||[])});
          }
        }
    }
    if(response.ok&&url.pathname==='/api/reports'){
      const device=await activeDevice();const revision=identityRevision;
      if(device){const value=await response.clone().json();if(revision===identityRevision)await deviceUpdate<OfflineRecords>(snapshotKey(device.scope),state=>state&&({...state,lookups:{...state.lookups,[url.pathname+url.search]:{...value,offlineSavedAt:new Date().toISOString()}}})).catch(()=>{});}
    }
    if (response.status < 500 || init?.signal?.aborted) return response;
    const fallback = await localRead();
    return fallback.ok ? fallback : response;
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    unreachableUntil = Date.now() + 15000;
    return localRead();
  }
}

// A saved edit on another appointment can need staff review for hours.
// Staff tasks have their own IDs and revisions. Only pass blocked ticket
// edits, keeping all tasks in order and under the original signed-in employee.
function independentTask(pending: OfflineCommand[], scope: OfflineScope) {
  if(!pending[0]?.issue)return;
  for(const command of pending){
    if(!same(scope,command))return;
    const url=new URL(command.url,location.origin);
    const body=JSON.parse(command.body||'{}');
    if(url.pathname==='/api/staff-tasks'){
      if(command.issue||command.follows&&pending.some(c=>c.id===command.follows))return;
      if(command.method==='POST'&&['SAVE','COMPLETE','REOPEN'].includes(body.action)&&body.id)return command;
      return;
    }
    if(!command.issue||offlineAction(url,command.method,body)?.target?.entity!=='ticket')return;
  }
}

// Only new families can pass an unrelated blocked ticket in this path. Never reorder a
// transfer, a payment, a message, or a change to an existing family.
function independentFamilyChange(pending: OfflineCommand[], confirmed: OfflineOutbox['confirmed']) {
  const first = pending[0];
  if (!first?.issue) return;
  const families = new Set<string>(), pets = new Set<string>();
  for (const {command} of confirmed) {
    if (!same(first, command) || command.createdAt < first.createdAt || command.method !== 'POST') continue;
    const path = new URL(command.url, location.origin).pathname;
    if (path === '/api/customers') families.add(offlineRecordId(command.id));
    if (path === '/api/pets' && families.has(JSON.parse(command.body).customerId)) pets.add(offlineRecordId(command.id));
  }
  for (const command of pending) {
    if (!same(first, command)) return;
    const url = new URL(command.url, location.origin);
    const body = JSON.parse(command.body || '{}');
    const action = offlineAction(url, command.method, body);
    if (action?.target?.entity === 'ticket') {
      if (!command.issue || families.has(body.customerId) || pets.has(body.petId)) return;
      continue;
    }
    if (command.issue || command.follows && pending.some(c=>c.id===command.follows)) return;
    if (action?.create === 'customer' ||
        (families.has(body.customerId) && (action?.create === 'pet' ||
         (action?.target?.entity === 'pet' && pets.has(action.target.id))))) return command;
    return;
  }
}

function nextSyncCommand(pending: OfflineCommand[]) {
  const first = pending[0];
  if (!first?.issue) return first;
  const earlierTickets = new Set<string>();
  for (const command of pending) {
    const url = new URL(command.url, window.location.origin);
    const body = JSON.parse(command.body || '{}');
    const target = offlineAction(url, command.method, body)?.target;
    if (target?.entity !== 'ticket') return;
    const checkIn = url.pathname === '/api/pos-operation' && body.kind === 'STATUS'
      ? body.details?.status === 'CHECKED_IN' && !body.details.action
      : url.pathname === '/api/tickets/status' && body.status === 'CHECKED_IN' && !body.action;
    if (checkIn) {
      // Keep arrival order, same-ticket edits and offline record creation in sequence.
      if (command.issue || earlierTickets.has(target.id) || target.id.startsWith('offline-') ||
          pending.some(entry => entry.id === command.follows)) return;
      return command;
    }
    if (url.pathname === '/api/whiteboard' || url.pathname === '/api/tickets/status' ||
        url.pathname === '/api/pos-operation' || url.pathname === '/api/tickets' && ('arrivalPriority' in body || 'status' in body)) return;
    earlierTickets.add(target.id);
  }
}

export function syncOffline() {
  if (syncing) return syncing;
  const run = async () => {
    if (!navigator.onLine) return;
    const current = await activeDevice();
    const scopes:OfflineScope[] = current?[current.scope]:[];
    for(const scope of await preparedShiftScopes()){
      if(!scopes.some(existing=>same(scope,existing)))scopes.push(scope);
    }
    for(const scope of scopes)await drain(scope);
    async function drain(scope:OfflineScope){
      const key = outboxKey(scope);
      let completed = false;
      for (;;) {
        const queue = await deviceRead<OfflineOutbox>(key);
        const command = nextSyncCommand(queue?.pending || []) ||
          (queue && current && same(current.scope,scope) && !pinLocked()
            ? independentTask(queue.pending,scope) || independentFamilyChange(queue.pending, queue.confirmed) : undefined);
        if (!command) break;
        if (command.issue || (command.directUntil || 0) > Date.now()) return;
        const session = await activeDevice();
        const signed=pinLocked() || !session || !same(session.scope, scope);
        if(signed && (!command.shiftProof||command.overrides?.length||command.attendanceChoice))return;
        const url = new URL(command.url, window.location.origin);
        const target = offlineAction(url, command.method, JSON.parse(command.body || '{}'))?.target;
        const prior = queue?.confirmed.find(entry => entry.command.id === command.follows);
        const version = target && prior?.result.offlineVersions?.[offlineTargetKey(target)] || command.version;
        const response = await sendCommand(command, version, undefined, signed);
        unreachableUntil = 0;
        if (response.status >= 500 || response.status === 429) return;
        const result = await response.json();
        if (!response.ok) {
          if (response.status === 401) {
            await deviceUpdate<OfflineOutbox>(key, latest => latest && ({ ...latest, signInRequired: true }));
            change();
            return;
          }
          await deviceUpdate<OfflineOutbox>(key, latest => latest && ({
            ...latest, pending: latest.pending.map(entry => entry.id === command.id ? {
              ...entry, issue: result.error || 'Review this offline change.', cloud: result.cloud, warning: result.schedulingWarning, attendanceDecision:result.attendanceDecision, attendanceChoice:undefined,
            } : entry),
          }));
          change();
          continue;
        }
        await confirmCommand(key, command, result);
        completed = true;
        change();
        // Publish each saved ticket even when a later queued change needs review.
        // Readers apply remaining queued edits before showing the confirmed order.
        const ticketId = result.ticket?.id || (target?.entity === 'ticket' ? target.id : null);
        if (ticketId) ticketSynced(scope, ticketId);
      }
      if (completed && !pinLocked() && current && same(current.scope,scope)) {
        await refreshDevice(scope);
        window.dispatchEvent(new CustomEvent('groompro:data-changed', { detail: { url: '/api/customers' } }));
        window.dispatchEvent(new CustomEvent('groompro:data-changed', { detail: { url: '/api/pets' } }));
        window.dispatchEvent(new CustomEvent('groompro:ticket-changed'));
      }
    }
  };
  syncing = run().catch(() => {}).finally(() => { syncing = null; });
  return syncing;
}

export async function reviewOffline(id: string, resolution: 'retry' | 'device' | 'cloud' | 'warning' | 'attendance-send' | 'attendance-skip') {
  const active = await activeDevice();
  if (!active) return;
  const key = outboxKey(active.scope);
  const queue = await deviceRead<OfflineOutbox>(key);
  const command = queue?.pending.find(entry => entry.id === id);
  if (!command?.issue) return;
  await deviceUpdate<OfflineOutbox>(key, latest => latest && ({
    ...latest,
    ...(resolution === 'cloud' ? { archived: [...(latest.archived || []), command] } : {}),
    pending: latest.pending.flatMap(entry => {
      if (entry.id !== id) return [entry];
      if (resolution === 'cloud') return [];
      return [{
        ...entry, issue: undefined, cloud: undefined,
        ...(resolution === 'device' ? { version: offlineRecordVersion(entry.cloud), follows: undefined } : {}),
        ...(['attendance-send','attendance-skip'].includes(resolution)?{attendanceChoice:offlineAttendanceChoice(entry,resolution==='attendance-send'),attendanceDecision:undefined}:{}),
        ...(resolution === 'warning' && entry.warning ? { overrides: [...(entry.overrides || []), entry.warning] } : {}),
      }];
    }),
  }));
  change();
  void syncOffline();
}
// DEVICE SYNCHRONIZATION ENDS HERE
