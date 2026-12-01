const choices={
 body:['#1GC','#2GC','#4 GC','#5','#7','#8.5','#10'],tbf:['#1 GC','#2 GC','Trim','Short','Round'],
 ears:['Trim','Short','Shave','#40 inside'],tail:['Trim','Long','Short','Shave']
};
const suffix={body:'Body',tbf:'TBF',ears:'Ears',tail:'Tail'};
export const factoryGroomingPicks=Object.entries(choices).flatMap(([field,values])=>values.map((value,i)=>{
 const text=value+' '+suffix[field as keyof typeof suffix];
 return {id:'factory-'+field+'-'+i,field,name:text,text,active:true};
}));
export function groomingPickLibrary(stored:any){
 const rows:any[]=stored?.rows||[];
 if(stored?.groomingPicksVersion===1)return {revision:stored.revision,rows};
 const missing=factoryGroomingPicks.filter(p=>!rows.some(row=>row.field===p.field&&row.text.trim().toLowerCase()===p.text.toLowerCase()));
 return {revision:stored?.revision||0,rows:[...missing,...rows]};
}
