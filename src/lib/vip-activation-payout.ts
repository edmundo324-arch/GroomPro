export const membershipGroups={GROOMING:'Grooming Memberships',FULL_WASH:'Full Wash Memberships',SELF_SERVICE:'Self Service Memberships'} as const;
export type MembershipGroup=keyof typeof membershipGroups;
export type PayoutRule={method:'PERCENT'|'FLAT';value:number};
export function membershipGroup(value:unknown):MembershipGroup|null{
 if(value==null||value==='')return null;
 if(typeof value==='string'&&Object.hasOwn(membershipGroups,value))return value as MembershipGroup;
 throw Error('Choose a VIP membership group.');
}
export function activationPayoutSettings(input:any,legacyPercent=5){
 function rule(raw:any):PayoutRule{
  const {method,value}=raw;
  if(!['PERCENT','FLAT'].includes(method)||!Number.isFinite(value)||value<0||
    value>(method==='PERCENT'?100:21474836.47)||Math.abs(value*100-Math.round(value*100))>0.00001)
   throw Error('Enter a valid VIP payout with up to two decimal places. Percentages must be between 0 and 100.');
  return {method,value};
 }
 const shared=rule(input?.shared??{method:'PERCENT',value:legacyPercent});
 const groups={} as Record<MembershipGroup,PayoutRule>;
 for(const key of Object.keys(membershipGroups) as MembershipGroup[])groups[key]=rule(input?.groups?.[key]??shared);
 return {byGroup:input?.byGroup===true,shared,groups};
}
export function enrollmentPayout(options:any,group:unknown,preTaxPriceCents:number){
 const settings=activationPayoutSettings(options.vipActivationPayout,options.vipActivationPayoutPercent??5);
 const key=membershipGroup(group);
 const rule=settings.byGroup&&key?settings.groups[key]:settings.shared;
 return {group:key,...rule,preTaxPriceCents,amountCents:Math.round(rule.method==='FLAT'?rule.value*100:preTaxPriceCents*rule.value/100)};
}
