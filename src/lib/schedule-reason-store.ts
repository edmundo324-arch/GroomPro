import type {Prisma} from '@prisma/client';
import type {ShiftDetails} from './schedule-reasons';
export async function saveRosterValue(tx:Prisma.TransactionClient,tenantId:string,settingKey:string,value:ShiftDetails|string){
  await tx.tenantSetting.upsert({where:{tenantId_settingKey:{tenantId,settingKey}},create:{tenantId,settingKey,value},update:{value}});
}
