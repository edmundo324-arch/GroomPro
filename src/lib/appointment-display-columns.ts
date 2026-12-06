export function selectedColumns(fields:string[],prefix:string){
  return Object.fromEntries(fields.filter(key=>key.startsWith(prefix+'.')).map(key=>[
   key.slice(prefix.length+1),key==='customer.phones'?{select:{number:true}}:key==='pet.vaccinations'?{select:{vaccineName:true,expiresAt:true}}:true
  ]));
 }
