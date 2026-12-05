// Family lists use the same stable key as a POS customer roster. When a
// ticket is open its displayed order also applies to cached or draft pets.
export const familyPetOrderBy = { id: 'asc' } as const;
export function inFamilyOrder<T extends {id:string}>(pets:readonly T[], roster:readonly string[]=[]):T[]{
 const positions=new Map(roster.map((id,index)=>[id,index]));
 return [...pets].sort((a,b)=>(positions.get(a.id)??Infinity)-(positions.get(b.id)??Infinity)
   || (a.id<b.id?-1:a.id>b.id?1:0));
}
