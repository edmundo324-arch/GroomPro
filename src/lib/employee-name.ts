export function employeeName(employee:{displayName?:string|null;firstName?:string;lastName?:string}|null|undefined){return employee?.displayName?.trim()||[employee?.firstName,employee?.lastName].filter(Boolean).join(' ')}

export function unavailableEmployeeLabel(employee:Parameters<typeof employeeName>[0]){
 const name=employeeName(employee);
 return name?name+' — Unavailable — reassign':'Unavailable — reassign';
}
