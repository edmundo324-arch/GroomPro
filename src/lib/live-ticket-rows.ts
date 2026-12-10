// Keep server-only visits and drafts. A locally moved appointment follows
// the device's date filter until the shop accepts the change.
export function mergeTicketRows(live:any[],localRows:any[],pending:any[],bases:Map<string,any>,merge:(row:any)=>any){
  const inRange=new Set(localRows.map(t=>t.id));
  const existing=new Set(live.map((t:any)=>t.id));
  const moved=(t:any)=>{const base=bases.get(t.id);return !base || base.scheduledStart!==t.scheduledStart || JSON.stringify(base.lineStarts)!==JSON.stringify(t.lineStarts)};
  const movedIds=new Set(pending.filter(moved).map(t=>t.id));
  return live.filter((t:any)=>!movedIds.has(t.id)||inRange.has(t.id)).map(merge)
    .concat(localRows.filter(t=>movedIds.has(t.id)&&!existing.has(t.id)));
}
