import type {boardDefaults} from './board-display';
export type BathTeamSettings={boardDisplay?:typeof boardDefaults;prepWithBather?:boolean;dryWithBather?:boolean;boardHandoffs?:BoardHandoffs};
export function bathTeamRoles(s:BathTeamSettings):string[]{return [...(s.prepWithBather?['PREP']:[]),'BATH',...(s.dryWithBather?['DRY']:[])];}
export function boardAssignmentRoles(role:string,s:BathTeamSettings):string[]{return role==='BATH'?bathTeamRoles(s):[role];}

export function employeeCanHandleBoardRoles(jobTitle: string | null | undefined, roles: string[], serviceType = "") {
  if (!jobTitle?.trim()) return true;
  const titles = jobTitle.split(',').map(value => value.trim().toUpperCase());
  const aliases: Record<string, string[]> = {
    PREP: ['PREP', 'PREPARATION', 'PREPPER', 'PREPARER'],
    BATH: ['BATH', 'BATHER', 'BATHING'],
    DRY: ['DRY', 'DRYER', 'DRYING'],
    GROOM: ['GROOM', 'GROOMER', 'GROOMING', 'MASTER GROOMER', ...(['FFT','FFT VIP'].includes(serviceType) ? ['FFT'] : [])]
  };
  return roles.every(role => (aliases[role] || [role]).some(title => titles.includes(title)));
}

type BoardLine={petId?:string|null;pet?:{id:string}|null;role:string;packageId?:string|null;packageName?:string|null;packageGroupKey?:string|null};
export function boardLinesForDog<T extends BoardLine>(lines:T[],petId:string,roles:string[]):T[]{
 const dog=lines.filter(line=>(line.petId||line.pet?.id)===petId);
 const packaged=dog.filter(line=>line.packageId||line.packageName||line.packageGroupKey);
 return (packaged.length?packaged:dog).filter(line=>roles.includes(line.role));
}
export const handoffKey=(ticketId:string)=>'WHITEBOARD_HANDOFF:'+ticketId;
export function waitingLabel(role:string){return role==='BATH'?'PAW':role==='GROOM'?'WAG':''}

export const factoryHandoffs={
 PAW:{enabled:true,label:'PAW',description:'Prepared Awaiting Bath'},
 WAG:{enabled:true,label:'WAG',description:'Washed Awaiting Grooming'}
};
type BoardHandoffs=typeof factoryHandoffs;
export function boardHandoffs(value?:Partial<BoardHandoffs>):BoardHandoffs{
 const read=(key:keyof BoardHandoffs)=>{
  const defaults=factoryHandoffs[key],setting=value?.[key];
  return {enabled:setting?.enabled!==false,label:setting?.label?.trim().slice(0,24)||defaults.label,description:setting?.description?.trim().slice(0,100)||defaults.description};
 };
 return {PAW:read('PAW'),WAG:read('WAG')};
}
