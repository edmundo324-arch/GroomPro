import { offlineScopeKey, type OfflineCommand, type OfflineScope } from './offline-actions';

type Batch = {source:string; commands:OfflineCommand[]};
let remote = new Map<string,OfflineCommand[]>();
let linkedScope='';
const allowed=new Set(['/api/tickets/status','/api/whiteboard','/api/tickets/groomer','/api/tickets/line-times','/api/calendar/move-pet','/api/ticket-lines','/api/tickets/planned-packages','/api/tickets/timing','/api/tickets','/api/pos-operation']);
function shareable(c:OfflineCommand,scope:OfflineScope) {
  if(!c||c.tenantId!==scope.tenantId||c.locationId!==scope.locationId||!allowed.has(c.url)||typeof c.body!=='string'||c.body.length>24000||!Number.isFinite(c.createdAt))return false;
  try{
    const b=JSON.parse(c.body);
    return typeof b.ticketId==='string' && (c.url!=='/api/pos-operation'||b.kind==='STATUS') &&
      (c.url!=='/api/tickets'||c.method==='PATCH') && !c.issue;
  }catch{return false;}
}
export function peerEdits(scope:OfflineScope){
  return linkedScope===offlineScopeKey(scope)?[...remote.values()].flat():[];
}

export function joinShop(scope:OfflineScope,readPending:()=>Promise<OfflineCommand[]>,status:(value:string)=>void){
  const peer=crypto.randomUUID(), pcs=new Map<string,RTCPeerConnection>(),channels=new Map<string,RTCDataChannel>();
  linkedScope=offlineScopeKey(scope);remote=new Map();
  let stopped=false,busy=false,isHost=false,host:string|null=null,expires=Date.now()+12*3600000;
  const messages=new Map<string,string>();
  let requestedHost=false,broadcastEpoch=0;
  const controller=new AbortController();
  const connecting=new Map<string,number>();
  const endpoint='/api/offline/shop-link?locationId='+encodeURIComponent(scope.locationId);
  function disconnect(id:string){
    connecting.delete(id);channels.delete(id);const pc=pcs.get(id);pcs.delete(id);pc?.close();
  }
  function info(){
    status(isHost?'Shop Host · '+channels.size+' Connected':channels.size?'Connected to Shop Host':'Waiting for Shop Host');
  }
  async function signal(body:object){
    const r=await fetch(endpoint,{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({peer,...body})});
    if(r.status===401||r.status===403){for(const id of pcs.keys())disconnect(id);remote.clear();}
    if(!r.ok)throw Error((await r.json()).error||'Could not connect this device.');
    return r.json();
  }
  function send(c:RTCDataChannel,text:string){
    if(c.readyState!=='open')return;
    // RTC messages have a negotiated size limit. Reassemble one batch per ordered channel.
    const size=10000;
    for(let i=0;i<text.length;i+=size)c.send((i+size>=text.length?'!':'+')+text.slice(i,i+size));
  }
  async function broadcast(){
    const epoch=++broadcastEpoch;
    const pending=await readPending();
    if(stopped||epoch!==broadcastEpoch)return;
    const commands=pending.filter(c=>shareable(c,scope)).map(({id,url,method,body,createdAt,employeeId})=>({...scope,employeeId,id,url,method,body,createdAt}));
    const text=JSON.stringify({source:peer,commands});
    for(const c of channels.values())send(c,text);
  }
  function attach(id:string,c:RTCDataChannel){
    let buffer='';
    c.onopen=()=>{connecting.delete(id);if(stopped){c.close();return;}channels.set(id,c);info();void broadcast();if(isHost)for(const text of messages.values())send(c,text);};
    c.onmessage=e=>{
      if(stopped||Date.now()>expires||typeof e.data!=='string'||e.data.length>=60000)return;
      if(!['+','!'].includes(e.data[0])||buffer.length>4*1024*1024){c.close();return;}
      buffer+=e.data.slice(1);
      if(e.data[0]==='+')return;
      const text=buffer;buffer='';
      try{
        const batch:Batch=JSON.parse(text);
        if((isHost?batch.source!==id:id!==host)||batch.source===peer||!Array.isArray(batch.commands)||!batch.commands.every(c=>shareable(c,scope)))return;
        if(messages.get(batch.source)===text)return;
        const previous=remote.get(batch.source)||[];
        messages.set(batch.source,text);remote.set(batch.source,batch.commands);
        if(isHost)for(const [other,channel] of channels)if(other!==id)send(channel,text);
        const ids=new Set([...previous,...batch.commands].map(c=>JSON.parse(c.body).ticketId));
        for(const ticketId of ids)window.dispatchEvent(new CustomEvent('groompro:shop-ticket',{detail:{ticketId}}));
      }catch{ /* Ignore incomplete peer messages. */ }
    };
    c.onclose=()=>{if(channels.get(id)===c){disconnect(id);info();}};
  }
  async function connect(id:string,offer?:RTCSessionDescriptionInit){
    disconnect(id);
    const pc=new RTCPeerConnection({iceServers:[]});pcs.set(id,pc);connecting.set(id,Date.now());
    pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'&&pcs.get(id)===pc){disconnect(id);info();}};
    if(offer){pc.ondatachannel=e=>attach(id,e.channel);await pc.setRemoteDescription(offer);}
    else attach(id,pc.createDataChannel('shop'));
    await pc.setLocalDescription(offer?await pc.createAnswer():await pc.createOffer());
    if(pc.iceGatheringState!=='complete')await new Promise<void>(resolve=>{
      const finish=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',changed);resolve();};
      const changed=()=>{if(pc.iceGatheringState==='complete')finish();};
      const timer=setTimeout(finish,2500);pc.addEventListener('icegatheringstatechange',changed);
    });
    if(!stopped&&pcs.get(id)===pc)await signal({to:id,description:pc.localDescription});
  }
  async function tick(chooseHost=false){
    if(chooseHost)requestedHost=true;
    if(stopped||busy)return;
    chooseHost=requestedHost;requestedHost=false;
    for(const [id,time] of connecting)if(Date.now()-time>30000)disconnect(id);
    if(Date.now()>expires){for(const id of pcs.keys())disconnect(id);remote.clear();}
    busy=true;
    try{
      const data=await signal({chooseHost});
      if(stopped)return;
      expires=Date.now()+12*3600000;
      if(data.host!==host){for(const id of pcs.keys())disconnect(id);remote.clear();messages.clear();}
      host=data.host;isHost=data.isHost;
      for(const m of data.mail){
        if(isHost&&m.description.type==='offer')await connect(m.from,m.description);
        else if(m.from===host&&m.description.type==='answer')await pcs.get(m.from)?.setRemoteDescription(m.description);
      }
      if(host&&!isHost&&!pcs.has(host))await connect(host);
      info();
    }catch(e){if(!stopped&&(chooseHost||!channels.size))status((e as Error).message);}
    finally{busy=false;if(requestedHost&&!stopped)void tick();}
  }
  void tick();
  const timer=setInterval(()=>void tick(),5000);
  window.addEventListener('groompro:offline-changed',broadcast);
  return {connections:()=>({isHost,hostKnown:!!host,connected:channels.size}),chooseHost:()=>tick(true), close(){
    stopped=true;controller.abort();clearInterval(timer);window.removeEventListener('groompro:offline-changed',broadcast);
    for(const id of pcs.keys())disconnect(id);
    remote.clear();linkedScope='';
  }};
}
