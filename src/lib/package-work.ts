type WorkLine = {serviceId?:string|null; role?:string|null; assignedUserId?:string|null; assignedAt?:string|Date|null};
export function startedPackage(checkedIn:unknown,lines:WorkLine[]) {
 return Boolean(checkedIn && lines.some(line=>line.assignedUserId && ['PREP','BATH','GROOM','DRY'].includes(line.role||'')));
}
export function rememberWork(lines:WorkLine[]) {
 return lines.map(line=>({serviceId:line.serviceId||'',role:line.role||'',userId:line.assignedUserId||null,at:line.assignedAt?new Date(line.assignedAt).toISOString():null}));
}
export function restoreWork<T extends WorkLine>(lines:T[],saved:ReturnType<typeof rememberWork>) {
 const remaining=[...saved];
 return lines.map(line=>{
  const index=remaining.findIndex(entry=>entry.serviceId===(line.serviceId||'') && entry.role===(line.role||''));
  if(index<0)return line;
  const [entry]=remaining.splice(index,1);
  return entry.userId?{...line,assignedUserId:entry.userId,assignedAt:entry.at}:line;
 });
}
