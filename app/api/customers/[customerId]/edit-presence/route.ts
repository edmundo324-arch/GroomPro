import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {employeeName} from '@/src/lib/employee-name';
import {platformSession} from '@/src/lib/platform-access';
import {withRequestPolicy} from '@/src/lib/request-policy';

async function presence(request:NextRequest,{params}:{params:Promise<{customerId:string}>}){
 const session=await platformSession(request);
 if(!session)return NextResponse.json({error:'Employee sign-in required.'},{status:401});
 const {customerId}=await params;
 const tenantId=session.tenantId;
 const view=request.nextUrl.searchParams.get('view')||'';
 if(!/^[a-f0-9-]{36}$/i.test(view))return NextResponse.json({error:'Invalid editor.'},{status:400});
 const customer=await db.customer.findFirst({where:{tenantId,id:customerId},select:{id:true}});
 if(!customer)return NextResponse.json({error:'Customer unavailable.'},{status:404});
 const prefix='customer-editor:'+customer.id+':';
 const settingKey=prefix+session.user.id+':'+view;
 const now=Date.now();
 if(request.method==='DELETE'){
  await db.tenantSetting.deleteMany({where:{tenantId,settingKey}});
  return new NextResponse(null,{status:204});
 }
 if(request.method==='POST'){
 // Remove abandoned edits even when the browser closed without sending its final request.
 await db.tenantSetting.deleteMany({where:{tenantId,settingKey:{startsWith:'customer-editor:'},value:{path:'$.expires',lt:now}}});
  const value={employee:employeeName(session.user),userId:session.user.id,expires:now+45000};
  await db.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value},update:{value}});
 }
 const rows=await db.tenantSetting.findMany({where:{tenantId,settingKey:{startsWith:prefix}},select:{value:true}});
 const names=new Set<string>();
 for(const row of rows){
  const value=row.value as {userId:string;employee:string;expires:number};
  if(value?.expires>now&&value.userId!==session.user.id)names.add(value.employee);
 }
 return NextResponse.json({employees:[...names]},{headers:{'Cache-Control':'no-store'}});
}
export const POST=withRequestPolicy(presence,{feature:'CUSTOMERS'});
export const DELETE=withRequestPolicy(presence,{feature:'CUSTOMERS'});
export const GET=withRequestPolicy(presence,{feature:'CUSTOMERS'});
