export const petColorAreas={
 tabs:'POS pet tabs',notes:'Grooming Notes',profiles:'Customer and pet profiles',vip:'VIP',history:'Purchase and appointment history',calendar:'Calendar appointment blocks',items:'POS line items',other:'Other pet names'
};
export type PetColorArea=keyof typeof petColorAreas;
export const factoryPetAppearance={
 colors:['#e8f4e9','#e8f1fa','#f1ebf8','#faedf2'],
 areas:{tabs:true,notes:true,profiles:true,vip:true,history:true,calendar:false,items:false,other:true}
};
export function petAppearance(input:any){
 const colors=factoryPetAppearance.colors.map((color,i)=>typeof input?.colors?.[i]==='string'&&/^#[a-f0-9]{6}$/i.test(input.colors[i])?input.colors[i]:color);
 const areas={...factoryPetAppearance.areas};
 for(const key of Object.keys(areas) as PetColorArea[])if(typeof input?.areas?.[key]==='boolean')areas[key]=input.areas[key];
 return {colors,areas};
}
