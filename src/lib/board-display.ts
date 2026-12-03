import quotes from './whiteboard-quotes.json';
export const outcomes=['DONE_REQUESTED','DONE_NOT_REQUESTED','NOT_NEEDED'] as const;
export type Outcome=typeof outcomes[number];
export const defaultMessages={
 DONE_REQUESTED:'Requested anal expression was completed.',
 DONE_NOT_REQUESTED:'Anal expression was needed and performed at no charge.',
 NOT_NEEDED:'Requested anal expression was not needed. The charge was removed.'
};
export const outcomeLabels={DONE_REQUESTED:'Done',DONE_NOT_REQUESTED:'Needed',NOT_NEEDED:'N/A'};
export const boardTypeColors:Record<string,string>={GR:'#0000ff',FW:'#0000ff',FFT:'#0000ff','GR/FFT VIP':'#9900ff','FW VIP':'#9900ff','FFT VIP':'#9900ff'};
export const boardDefaults={typeColors:boardTypeColors,timeColor:'#ff0000',frequency:'monthly',sequence:[] as string[],startsOn:'',mode:'alternating',first:'#eeebfa',second:'#ffffff',quotes:[...quotes,{category:'Shop motto',quotes:['WE WASH UNTIL THE WATER RUNS CLEAR']}],analEnabled:true,notices:Object.fromEntries(outcomes.map(key=>[key,{enabled:true,text:defaultMessages[key]}])) as Record<Outcome,{enabled:boolean;text:string}>};
export function validateBoard(value:typeof boardDefaults=boardDefaults){
 const v={...boardDefaults,...value};
 if(!['solid','alternating'].includes(v.mode)||![v.first,v.second].every(c=>/^#[a-f0-9]{6}$/i.test(c)))throw Error('Choose valid Whiteboard colors.');
 if(!Array.isArray(v.quotes)||v.quotes.length>100||v.quotes.some(g=>typeof g?.category!=='string'||!Array.isArray(g.quotes)||g.quotes.some(q=>typeof q!=='string'||q.length>600)))throw Error('Use one quote per line, up to 600 characters each.');
 if(!['daily','weekly','monthly'].includes(v.frequency)||!Array.isArray(v.sequence)||v.sequence.length>12||v.sequence.some(q=>typeof q!=='string'||q.length>600)||v.startsOn&&!/^\d{4}-\d{2}-\d{2}$/.test(v.startsOn))throw Error('Choose a valid quote schedule.');
 for(const map of [v.typeColors])if(!map||Object.keys(boardTypeColors).some(k=>!/^#[a-f0-9]{6}$/i.test(map[k])))throw Error('Choose a valid grooming type text color.');
 if(!/^#[a-f0-9]{6}$/i.test(v.timeColor))throw Error('Choose a valid time color.');
 const notices={...boardDefaults.notices};
 for(const key of outcomes){const n=v.notices[key]??notices[key];if(typeof n.text!=='string'||!n.text.trim()||n.text.length>500)throw Error('Enter a front desk notification of 1–500 characters.');notices[key]={enabled:n.enabled!==false,text:n.text.trim()}}
 return {...v,notices,quotes:v.quotes.map(g=>({...g,quotes:g.quotes.map(q=>q.trim()).filter(Boolean)}))};
}
export function quoteForDate(settings:typeof boardDefaults,date:string){
 const entries=settings.sequence.filter(Boolean).length?settings.sequence.filter(Boolean):settings.quotes.flatMap(g=>g.quotes).filter(Boolean);
 const start=new Date((settings.startsOn||'2026-12-01')+'T00:00:00Z'),today=new Date(date+'T00:00:00Z');
 const days=Math.max(0,Math.floor((+today-+start)/86400000));
 const months=Math.max(0,(today.getUTCFullYear()-start.getUTCFullYear())*12+today.getUTCMonth()-start.getUTCMonth());
 const period=settings.frequency==='daily'?days:settings.frequency==='weekly'?Math.floor(days/7):months;
 return entries[period%entries.length]||'';
}
export function expressionLine(line:{description?:string;service?:{name?:string}|null;sourceKey?:string|null}){
 return line.sourceKey==='WHITEBOARD_ANAL_FREE'||[line.description,line.service?.name].some(label=>/\banal\s+(?:gland(?:s)?(?:\s+expression)?|expression)\b/i.test(label||''));
}
