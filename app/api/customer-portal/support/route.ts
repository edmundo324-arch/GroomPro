import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/src/lib/db';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {platformSession} from '@/src/lib/platform-access';
import {requestLocation} from '@/src/lib/request-location';
import {agreementProfile,readAgreementConfig, type AgreementAccess} from '@/src/lib/customer-agreement-store';
import {readPortalMessagePreferences} from '@/src/lib/portal-message-preferences';
import {listPetDocuments} from '@/src/lib/pet-documents';
import {agreementPicturePath,getAgreementPhoto} from '@/src/lib/customer-agreement-store';
import {portalView} from '../view';

const reply=(value:object,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'no-store'}});
async function support(request:NextRequest){
 const session=await platformSession(request);
 if(!session)return reply({error:'Sign in with your employee PIN.'},401);
 const {tenantId,user}=session;
 const {customerId,action,petId}=await request.json();
 if(typeof customerId!=='string'||!['preview','reset','messagePreferences','petDocuments','photo'].includes(action))return reply({error:'Choose a customer and portal action.'},400);
 const manage=['ADMIN','MANAGER','PLATFORM_OWNER','DEVELOPER'].includes(user.role);
 if(action==='reset'&&!manage)return reply({error:'Ask a shop administrator or manager to reset portal access.'},403);
 const customer=await db.customer.findFirst({where:{id:customerId,tenantId,active:true},select:{id:true,phones:{where:{isPrimary:true},select:{normalized:true}}}});
 if(!customer)return reply({error:'Customer unavailable.'},404);
 if(action==='reset'){
  const phone=customer.phones[0]?.normalized;
  await db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
   await tx.tenantSetting.deleteMany({where:{tenantId,settingKey:{startsWith:'CUSTOMER_AGREEMENT:'},AND:[
    {value:{path:'$.portal',equals:true}},
    {OR:[{value:{path:'$.customerId',equals:customerId}},...(phone?[{AND:[{value:{path:'$.phone',equals:phone}},{value:{path:'$.proof',string_starts_with:''}}]}]:[])]}
   ]}});
   await tx.auditEntry.create({data:{tenantId,customerId,actorType:'EMPLOYEE',actorUserId:user.id,entityType:'CUSTOMER',entityId:customerId,action:'PORTAL_ACCESS_RESET',summary:'Reset customer portal sign-in.'}});
  });
  return reply({ok:true});
 }
 const location=await requestLocation(request,tenantId);
 const config=await readAgreementConfig(tenantId);
 const state:AgreementAccess={customerId,kind:'intake',channel:'online',locationId:location,terms:config.intake,shopEmail:config.shopEmail,quote:[],expires:0};
 const profile=await agreementProfile(db,tenantId,state);
 if(action==='messagePreferences')return reply({preferences:await readPortalMessagePreferences(tenantId,profile.id)});
 if(action==='photo'||action==='petDocuments'){
  const pet=profile.pets.find(p=>p.id===petId);
  if(!pet)return reply({error:'Dog unavailable.'},404);
  if(action==='petDocuments')return reply({documents:await listPetDocuments(tenantId,pet.id,profile.id)});
  const photo=pet.pictureUrl===agreementPicturePath(tenantId,pet.id)?await getAgreementPhoto(tenantId,pet.id):null;
  return photo?reply({photo:'data:image/jpeg;base64,'+photo.toString('base64')}):reply({error:'Photo unavailable.'},404);
 }
 return reply({tenant:tenantId,location,manage,view:await portalView(tenantId,location,state,profile,true)});
}
export const POST=withRequestPolicy(support,{feature:'CUSTOMERS'});
