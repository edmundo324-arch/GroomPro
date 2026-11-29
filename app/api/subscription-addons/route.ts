import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {platformSession} from '@/src/lib/platform-access';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {addonSummary,changeAddon} from '@/src/lib/subscription-addons';
async function handle(req:NextRequest){
 const session=await platformSession(req);
 if(!session||!['PLATFORM_OWNER','DEVELOPER','ADMIN'].includes(session.user.role))return NextResponse.json({error:'Sign in as a business administrator to manage monthly add-ons.'},{status:403});
 const {tenantId,user}=session;
 try{
 const input=req.method==='POST'?await req.json():null;
 const subscription=req.method==='POST'?await db.$transaction(tx=>changeAddon(tx,tenantId,user.id,input)):await addonSummary(db,tenantId);
 return NextResponse.json({subscription},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return NextResponse.json({error:(e as Error).message},{status:400});}
}
export const GET=withRequestPolicy(handle,{configure:true});
export const POST=withRequestPolicy(handle,{configure:true});
