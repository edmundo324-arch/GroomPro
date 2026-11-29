const catalogId='groompro-platform-sales-catalog';
type Addon={code:string;name:string;cents:number;added:boolean;included:boolean;blocked:boolean};
export async function addonSummary(db:any,tenantId:string){
 const sub=await db.subscription.findUnique({where:{tenantId}});
 if(!sub||sub.status!=='active')return null;
 const [plan,links,flags,modules,catalog]=await Promise.all([
 db.subscriptionPlan.findUnique({where:{code:sub.plan}}),db.planFeature.findMany({where:{planCode:sub.plan}}),
 db.tenantFeature.findMany({where:{tenantId}}),db.featureModule.findMany({where:{active:true},orderBy:{name:'asc'}}),
 db.tenantSetting.findUnique({where:{id:catalogId}})]);
 if(!plan)return null;
 const rates=catalog?.value?.rates??{};
 const items:Addon[]=modules.flatMap((m:any)=>{
 const flag=flags.find((f:any)=>f.featureCode===m.code),saved=flag?.config?.monthlyAddon;
 const added=Number.isInteger(saved?.cents),included=links.some((l:any)=>l.featureCode===m.code);
 if(!added&&(included||!Object.hasOwn(rates,m.code)))return [];
 return [{code:m.code,name:m.name,cents:added?saved.cents:rates[m.code],included,added,blocked:flag?.config?.platformOverride===true&&flag.enabled===false}];
 });
 const total=items.reduce((sum,i)=>sum+(i.added&&!i.included?i.cents:0),plan.monthlyCents);
 return {plan:plan.code,name:plan.name,base:plan.monthlyCents,total,items};
}
export async function changeAddon(tx:any,tenantId:string,actorUserId:string,input:any){
 await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
 const summary=await addonSummary(tx,tenantId);
 if(!summary||summary.plan!==input.plan)throw Error('Your subscription changed. Reopen Monthly add-ons to review it.');
 const item=summary.items.find(i=>i.code===input.code);
 if(!item||!['ADD','REMOVE'].includes(input.action))throw Error('This module is unavailable. Reload the subscription.');
 const add=input.action==='ADD';
 if(add&&(item.blocked||item.included||item.cents!==input.cents))throw Error('Review the current module price and availability before adding it.');
 if(item.added===add)return summary;
 const key={tenantId_featureCode:{tenantId,featureCode:item.code}};
 const row=await tx.tenantFeature.findUnique({where:key}),config={...row?.config};
 if(add){if(item.code==='VISUAL_CAMPAIGNS'){
 const dep=await tx.tenantFeature.findUnique({where:{tenantId_featureCode:{tenantId,featureCode:'MESSAGING'}}});
 const base=await tx.planFeature.findUnique({where:{planCode_featureCode:{planCode:summary.plan,featureCode:'MESSAGING'}}});
 if(dep?.enabled===false||!(base||dep?.config?.monthlyAddon||dep?.config?.platformOverride))throw Error('Add Messaging before adding Campaign Builder.');
 }
 config.monthlyAddon={cents:item.cents,startedAt:new Date().toISOString(),previousEnabled:row?.enabled??true};}
 else{
 if(item.code==='MESSAGING'&&!item.included&&summary.items.some(i=>i.code==='VISUAL_CAMPAIGNS'&&i.added))throw Error('Remove Campaign Builder before removing Messaging.');
 delete config.monthlyAddon;
 }
 const enabled=add?true:(config.platformOverride?row.enabled:row?.config?.monthlyAddon?.previousEnabled??true);
 await tx.tenantFeature.upsert({where:key,create:{tenantId,featureCode:item.code,enabled,config},update:{enabled,config}});
 await tx.auditEntry.create({data:{tenantId,actorType:'EMPLOYEE',actorUserId,entityType:'TENANT',entityId:tenantId,action:'SUBSCRIPTION',summary:(add?'Added ':'Removed ')+item.name,details:{plan:summary.plan,monthlyCents:item.cents,previousTotalCents:summary.total,newTotalCents:summary.total+(item.included?0:add?item.cents:-item.cents)}}});
 return addonSummary(tx,tenantId);
}
