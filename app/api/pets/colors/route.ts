import {NextRequest,NextResponse} from 'next/server';
import {getActiveEmployeeSession} from '@/src/lib/employee-session';
import {db} from '@/src/lib/db';
import {withRequestPolicy} from '@/src/lib/request-policy';

async function colors(request:NextRequest){
 const tenantId=request.headers.get('x-tenant-id')||request.cookies.get('groompro_tenant')?.value||process.env.GROOMPRO_DEV_TENANT_ID;
 if(!tenantId)return NextResponse.json({error:'Business context is required.'},{status:401});
 const sid=request.cookies.get('groompro_session')?.value;
 if(!sid||!await getActiveEmployeeSession(tenantId,sid))return NextResponse.json({error:'Employee PIN is required.'},{status:401});
 const ids=request.nextUrl.searchParams.getAll('id');
 if(!ids.length||ids.length>100)return NextResponse.json({error:'Choose up to 100 pets.'},{status:400});
 const owners=await db.customer.findMany({where:{tenantId,pets:{some:{id:{in:ids},tenantId}}},select:{id:true,pets:{where:{tenantId},orderBy:[{name:'asc'},{id:'asc'}],select:{id:true}}}});
 const key=(id:string)=>'FAMILY_PET_COLORS:'+id;
 const existing=await db.tenantSetting.findMany({where:{tenantId,settingKey:{in:owners.map(o=>key(o.id))}},select:{settingKey:true,value:true}});
 const colors:Record<string,number>={};
 for(const owner of owners){
  const settingKey=key(owner.id),where={tenantId_settingKey:{tenantId,settingKey}};
  let roster=(existing.find(s=>s.settingKey===settingKey)?.value||[]) as string[];
  if(owner.pets.some(p=>!roster.includes(p.id))){
   roster=await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM Customer WHERE id=${owner.id} AND tenantId=${tenantId} FOR UPDATE`;
    const prior=(await tx.tenantSetting.findUnique({where}))?.value;
    const next=Array.isArray(prior)?prior.filter((id):id is string=>typeof id==='string'):[];
    for(const p of owner.pets)if(!next.includes(p.id))next.push(p.id);
    await tx.tenantSetting.upsert({where,create:{tenantId,settingKey,value:next},update:{value:next}});
    return next;
   });
  }
  for(const p of owner.pets)colors[p.id]=roster.indexOf(p.id)%4;
 }
 return NextResponse.json({colors},{headers:{'Cache-Control':'private, no-store'}});
}
export const GET=withRequestPolicy(colors);
