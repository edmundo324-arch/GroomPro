import {createHash} from 'node:crypto';
import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {requestLocation} from '@/src/lib/request-location';

async function context(r:NextRequest){
 const tenantId=r.headers.get('x-tenant-id')||r.cookies.get('groompro_tenant')?.value||process.env.GROOMPRO_DEV_TENANT_ID||'';
 const locationId=await requestLocation(r,tenantId);
 return {tenantId,locationId,prefix:'WB_QUOTE_DAY:'+locationId+':'};
}
export const GET=withRequestPolicy(async(r:NextRequest)=>{
 const {tenantId,locationId,prefix}=await context(r);
 if(!locationId)return NextResponse.json({error:'Choose a shop.'},{status:400});
 const rows=await db.tenantSetting.findMany({where:{tenantId,settingKey:{startsWith:prefix}},select:{value:true}});
 const history=new Map<string,{quote:string,first:string,last:string,days:number}>();
 for(const row of rows){
  const {quote,date}=row.value as {quote:string,date:string};
  const stamp=history.get(quote)||{quote,first:date,last:date,days:0};
  if(date<stamp.first)stamp.first=date;
  if(date>stamp.last)stamp.last=date;
  stamp.days++;
  history.set(quote,stamp);
 }
 const shop=await db.location.findFirst({where:{id:locationId,tenantId},select:{timezone:true}});
 return NextResponse.json({history:[...history.values()].sort((a,b)=>b.last.localeCompare(a.last)),timezone:shop?.timezone});
},{feature:'WHITEBOARD'});
export const POST=withRequestPolicy(async(r:NextRequest)=>{
 const {tenantId,locationId,prefix}=await context(r);
 const body=await r.json();
 if(!locationId||body.locationId!==locationId||body.tenantId!==tenantId)return NextResponse.json({error:'Shop changed.'},{status:403});
 const {quote,date}=body;
 if(typeof quote!=='string'||!quote.trim()||quote.length>600||typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return NextResponse.json({error:'Invalid display record.'},{status:400});
 const key={tenantId,settingKey:prefix+date+':'+createHash('sha256').update(quote).digest('hex')};
 await db.tenantSetting.upsert({where:{tenantId_settingKey:key},create:{...key,value:{quote,date}},update:{}});
 return NextResponse.json({ok:true});
},{feature:'WHITEBOARD'});