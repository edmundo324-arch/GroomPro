import {randomUUID} from 'node:crypto';
import {groomingPickLibrary} from './grooming-picks';
export async function learnGroomingPicks(tx:any,tenantId:string,previous:any,current:any){
 const entries=['body','tbf','ears','tail','specialNotes'].flatMap(field=>previous?.[field]===current[field]?[]:
  String(current[field]||'').split(/\r?\n/).map(text=>({field,text:text.trim()})).filter(p=>p.text&&p.text.length<=4000));
 if(!entries.length)return;
 await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
 const settingKey='BUSINESS_LIBRARY:grooming-picks',where={tenantId_settingKey:{tenantId,settingKey}};
 const saved=await tx.tenantSetting.findUnique({where});
 const {revision,rows}=groomingPickLibrary(saved?.value),next=[...rows];
 for(const p of entries){
  if(next.length>=2000||next.some(row=>row.field===p.field&&row.text.toLowerCase()===p.text.toLowerCase()))continue;
  next.push({...p,id:randomUUID(),name:p.text.slice(0,200),active:true});
 }
 if(next.length===rows.length)return;
 const value={revision:revision+1,rows:next,groomingPicksVersion:1};
 await tx.tenantSetting.upsert({where,create:{tenantId,settingKey,value},update:{value}});
}
