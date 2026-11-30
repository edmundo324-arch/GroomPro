import {profileBirthday} from '@/src/lib/profile-birthday';
import {petCareDetails} from '@/src/lib/pet-care-details';
import {offlineCreateId} from '@/src/lib/offline-transaction';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {petBreedData} from '@/src/lib/breed-classification';
import {loadBreeds} from '@/src/lib/breed-store';
import {writeAudit} from '@/src/lib/audit';
import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {getActiveEmployeeSession} from '@/src/lib/employee-session';
const tenant=(r:NextRequest)=>r.headers.get('x-tenant-id')||r.cookies.get('groompro_tenant')?.value||process.env.GROOMPRO_DEV_TENANT_ID;
async function handlePolicyGET(r:NextRequest){
 const tenantId=tenant(r);if(!tenantId)return NextResponse.json({error:'Business context is required.'},{status:401});
 const q=(r.nextUrl.searchParams.get('q')||'').trim();
 const limit=r.nextUrl.searchParams.get('limit');
 if(limit!==null&&!['50','100','200','all'].includes(limit))return NextResponse.json({error:'Choose 50, 100, 200, or All pets.'},{status:400});
 const pets=await db.pet.findMany({where:{tenantId,...(r.nextUrl.searchParams.get('showInactive')==='true'?{}:{active:true}),customer:{tenantId,active:true},...(q?{OR:[{name:{contains:q}},{breed:{contains:q}},{customer:{firstName:{contains:q}}},{customer:{lastName:{contains:q}}}]}:{})},include:{customer:{select:{id:true,firstName:true,lastName:true}},vaccinations:true},orderBy:[{name:'asc'},{id:'asc'}],take:limit==='all'?undefined:Number(limit)||100});
 return NextResponse.json({pets});
}
async function save(r:NextRequest,editing:boolean){
 const tenantId=tenant(r);if(!tenantId)return NextResponse.json({error:'Business context is required.'},{status:401});
 const sid=r.cookies.get('groompro_session')?.value;const session=sid?await getActiveEmployeeSession(tenantId,sid):null;
 if(!session)return NextResponse.json({error:'Employee PIN is required.'},{status:401});
 try{const b=await r.json();const customerId=String(b.customerId||''),name=String(b.name||'').trim(),breed=String(b.breed||'').trim(),notes=String(b.notes||'').trim();
 if(b.vipAssessment==='DO_NOT_OFFER'&&!String(b.vipEligibilityNotes||'').trim())throw Error('Enter the reason this dog is not eligible for VIP.');
 if(editing&&b.vipAssessmentOnly===true){
  if(!['ASSESS','ELIGIBLE','DO_NOT_OFFER'].includes(b.vipAssessment))throw Error('Choose a VIP eligibility status.');
  const id=String(b.id||'');
  const pet=await db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM Pet WHERE id=${id} AND tenantId=${tenantId} AND customerId=${customerId} FOR UPDATE`;
   const current=await tx.pet.findFirst({where:{id,tenantId,customerId}});
   if(!current)return null;
   return tx.pet.update({where:{id},data:{vipEligible:b.vipAssessment==='ELIGIBLE',vipEligibilityNotes:String(b.vipEligibilityNotes||'').trim()||null,careFlags:{...(current.careFlags as Record<string,any>||{}),vipDoNotOffer:b.vipAssessment==='DO_NOT_OFFER'}}});
  });
  if(!pet)return NextResponse.json({error:'Dog not found for this customer.'},{status:404});
  await writeAudit({tenantId,actorUserId:session.user.id,entityType:'PET',entityId:id,customerId,action:'EDIT',summary:'Updated VIP eligibility for '+pet.name+'.'});
  return NextResponse.json({pet});
 }
 if(!name||name.length>191||breed.length>191)return NextResponse.json({error:'Pet name is required. Names and breeds may contain up to 191 characters.'},{status:400});
 const owner=await db.customer.findFirst({where:{id:customerId,tenantId,active:true},select:{id:true}});if(!owner)return NextResponse.json({error:'Customer not found.'},{status:404});
 const preferredPackageId=b.preferredPackageId===undefined?undefined:String(b.preferredPackageId||'').trim()||null;
 if(preferredPackageId&&!await db.package.findFirst({where:{id:preferredPackageId,tenantId,active:true}}))return NextResponse.json({error:'Choose an active package for this business.'},{status:400});
 if(b.weightLbs!==undefined&&b.weightLbs!==''&&b.weightLbs!==null&&(!Number.isFinite(Number(b.weightLbs))||Number(b.weightLbs)<0||Number(b.weightLbs)>9999.99))throw Error('Invalid weight.');
 if(b.veterinarian!==undefined&&String(b.veterinarian).length>191)throw Error('Veterinarian must be 191 characters or fewer.');
 const previous=editing?await db.pet.findFirst({where:{id:String(b.id||''),tenantId,customerId}}):null;
 const classification=petBreedData(b,await loadBreeds(db,tenantId),previous||{});
 const coat:any={};for(const key of ['coatLength','coatTexture','groomingClassification'])if(b[key]!==undefined){if(b[key]!==null&&(typeof b[key]!=='string'||b[key].length>191))throw Error('Invalid '+key);coat[key]=b[key]?.trim()||null;}
 const vipAssessment=b.vipAssessment;
 if(vipAssessment!==undefined&&!['ASSESS','ELIGIBLE','DO_NOT_OFFER'].includes(vipAssessment))throw Error('Choose a valid VIP eligibility.');
 const data={...profileBirthday(b),...petCareDetails(b),...classification,...coat,...(b.active!==undefined?{active:b.active===true}:{}),...(b.weightLbs!==undefined?{weightLbs:b.weightLbs===''?null:b.weightLbs}:{}),...(b.veterinarian!==undefined?{veterinarian:String(b.veterinarian)||null}:{}),...(vipAssessment!==undefined?{vipEligible:vipAssessment==='ELIGIBLE'}:b.vipEligible!==undefined?{vipEligible:b.vipEligible===true}:{}),...(b.vipEligibilityNotes!==undefined?{vipEligibilityNotes:String(b.vipEligibilityNotes).trim()||null}:{}),...(b.groomingNotes!==undefined?{groomingNotes:String(b.groomingNotes).trim()||null}:{}),name,...(b.notes!==undefined?{notes:notes||null}:{}),...(preferredPackageId!==undefined?{preferredPackageId}:{})};
 if(editing){const id=String(b.id||'');const result=await db.$transaction(async tx=>{
  if(vipAssessment!==undefined)await tx.$executeRaw`UPDATE Pet SET careFlags=JSON_SET(COALESCE(careFlags,'{}'),'$.vipDoNotOffer',${vipAssessment==='DO_NOT_OFFER'?1:0}) WHERE id=${id} AND tenantId=${tenantId} AND customerId=${customerId}`;
  return tx.pet.updateMany({where:{id,tenantId,customerId},data});
 });if(!result.count)return NextResponse.json({error:'Pet not found for this customer.'},{status:404});await writeAudit({tenantId,actorUserId:session.user.id,entityType:'PET',entityId:id,customerId,action:'EDIT',summary:'Updated pet '+name+'.'});return NextResponse.json({pet:await db.pet.findFirst({where:{id,tenantId,customerId},include:{vaccinations:true}})})}
 const pet=await db.pet.create({data:{...data,...(vipAssessment==='DO_NOT_OFFER'?{careFlags:{vipDoNotOffer:true}}:{}),id:offlineCreateId(),tenantId,customerId},include:{vaccinations:true}});await writeAudit({tenantId,actorUserId:session.user.id,entityType:'PET',entityId:pet.id,customerId,action:'CREATE',summary:'Added pet '+name+'.'});return NextResponse.json({pet},{status:201});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Could not save pet. Please retry.'},{status:400})}
}
const handlePolicyPOST=(r:NextRequest)=>save(r,false);
const handlePolicyPATCH=(r:NextRequest)=>save(r,true);

export const GET=withRequestPolicy(handlePolicyGET, {feature:'PETS'});
export const POST=withRequestPolicy(handlePolicyPOST, {feature:'PETS'});
export const PATCH=withRequestPolicy(handlePolicyPATCH, {feature:'PETS'});
