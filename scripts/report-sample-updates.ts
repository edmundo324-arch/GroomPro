// Assignments may fill missing schedules first. A ticket awaiting review must
// not block the independent, idempotent timecard transaction.
export async function runReportUpdates(assignments:()=>Promise<unknown>,timecards:()=>Promise<unknown>){
 const failures:string[]=[];
 for(const [name,update] of [['report sample assignments',assignments],['scheduled test timecards',timecards]] as const){
  try{
   const result=await update();
   console.log('Rubber Doggies '+name+':',result??'No update required');
  }catch(error){
   failures.push(name+': '+(error instanceof Error?error.message:String(error)));
  }
 }
 if(failures.length)throw Error(failures.join(' | '));
}
