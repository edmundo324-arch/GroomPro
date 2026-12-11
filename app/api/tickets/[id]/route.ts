import {familyPetOrderBy} from '@/src/lib/family-pet-order';
import {pickupCallAction,pickupCallTime} from '@/src/lib/pickup-call';
import {customerStates} from '@/src/lib/appointment-customer-state';
import {popupPetMemberships} from '@/src/lib/popup-pet-memberships';
import {readLineStarts} from '@/src/lib/line-time-store';
import {attendingPets} from '@/src/lib/appointment-pets';
import {readPlannedPackages} from '@/src/lib/planned-package-store';
import {withRequestPolicy} from '@/src/lib/request-policy';
import {recoverPackageRoles} from '@/src/lib/recover-package-roles';
import {identifyPackageLines} from '@/src/lib/package-identification';
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/src/lib/db";
const tenantFrom=(r:NextRequest)=>r.headers.get("x-tenant-id")||process.env.GROOMPRO_DEV_TENANT_ID||"";
async function handlePolicyGET(request:NextRequest,{params}:{params:Promise<{id:string}>}){const tenantId=tenantFrom(request);const{id}=await params;if(!tenantId)return NextResponse.json({error:"Tenant context is required."},{status:401});const ticket=await db.ticket.findFirst({where:{id,tenantId},include:{customer:{include:{phones:true,pets:{orderBy:familyPetOrderBy}}},location:true,pets:{include:{pet:true}},lines:{include:{pet:true,service:true,product:true,assignedUser:{select:{displayName:true,id:true,firstName:true,lastName:true,role:true,active:true}}}},assignments:{include:{user:{select:{displayName:true,id:true,firstName:true,lastName:true,role:true,active:true}}}},payments:true,scheduleHistory:{include:{actor:{select:{id:true,displayName:true,firstName:true,lastName:true,role:true,active:true}}},orderBy:{changedAt:"asc"}}}});if(!ticket)return NextResponse.json({error:"Ticket could not be found."},{status:404});
 const [bookingAssets,packages,marker,accountRows,methods,rewards,pets,promotion,lineStarts,plannedAssignments]=await Promise.all([
  ticket.bookingAssetId?db.$queryRaw<{name:string}[]>`SELECT name FROM BookingAsset WHERE id=${ticket.bookingAssetId} AND tenantId=${tenantId} AND locationId=${ticket.locationId}`:[],
  db.package.findMany({where:{tenantId},include:{items:{include:{service:true}}}}),
  db.$queryRaw<any[]>`SELECT noShowFeeCents,noShowFeeProcessedAt,noShowFeePaymentId FROM Ticket WHERE id=${id} AND tenantId=${tenantId} LIMIT 1`,
  db.$queryRaw<any[]>`SELECT balanceCents,creditCents,loyaltyPoints FROM Customer WHERE id=${ticket.customerId} AND tenantId=${tenantId} LIMIT 1`,
  db.$queryRaw<any[]>`SELECT id,provider,brand,last4,expMonth,expYear,isDefault,active FROM CustomerPaymentMethod WHERE customerId=${ticket.customerId} AND tenantId=${tenantId} AND active=true ORDER BY isDefault DESC,createdAt DESC`,
  db.$queryRaw<any[]>`SELECT id,name,description,rewardType,pointsCost,discountCents,secret FROM RewardCatalogItem WHERE tenantId=${tenantId} AND active=true ORDER BY pointsCost ASC,name ASC`,
  popupPetMemberships(db,tenantId,{customerId:ticket.customerId,pets:ticket.customer.pets.map(pet=>({pet}))}),
  db.tenantSetting.findUnique({where:{tenantId_settingKey:{tenantId,settingKey:"PROMOTION_DISPLAY:"+id}}}),
  readLineStarts(db,tenantId,id),readPlannedPackages(tenantId,id)
 ]);
 ticket.lines=identifyPackageLines(ticket.lines,packages);
 // Match Whiteboard's read-only role recovery, using the already loaded shop catalog.
 if(!['CLOSED','CANCELLED','NO_SHOW','VOIDED'].includes(ticket.status)){
  ticket.lines=recoverPackageRoles(ticket.lines,packages.flatMap(pkg=>pkg.items));
 }
 const noShow=marker[0]?.noShowFeeProcessedAt!=null;
 const [[presentation],pickupCall]=await Promise.all([customerStates(tenantId,[attendingPets(ticket)]),ticket.pickupAt?db.auditEntry.findFirst({where:{tenantId,entityType:"TICKET",entityId:id,action:pickupCallAction,occurredAt:{gte:ticket.pickupAt}},orderBy:{occurredAt:"desc"},select:{occurredAt:true,details:true}}):null]);return NextResponse.json({ticket:{...presentation,promotionDisplay:promotion?.value||[],pickupCalledAt:pickupCallTime(pickupCall),customer:{...ticket.customer,pets:pets.pets.map((entry:any)=>entry.pet)},lineStarts,plannedAssignments,bookingAssetName:bookingAssets[0]?.name||null,status:noShow?"NO_SHOW":ticket.status},noShow:{isNoShow:noShow,feeCents:Number(marker[0]?.noShowFeeCents||0),processedAt:marker[0]?.noShowFeeProcessedAt||null,paymentId:marker[0]?.noShowFeePaymentId||null},account:accountRows[0]||{balanceCents:0,creditCents:0,loyaltyPoints:0},paymentMethods:methods,rewards});}

export const GET=withRequestPolicy(handlePolicyGET, {feature:'TICKETS'});
