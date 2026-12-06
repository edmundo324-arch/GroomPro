export const dateShortcuts=['Yesterday','Today','Tomorrow','Last Week','This Week','Next Week'] as const;
export function dateRangeShortcut(name:string,today:string){
 const anchor=new Date(today+'T12:00:00Z');
 const monday=-((anchor.getUTCDay()+6)%7);
 const offsets:Record<string,number>={'Yesterday':-1,'Today':0,'Tomorrow':1,'Last Week':monday-7,'This Week':monday,'Next Week':monday+7};
 const offset=offsets[name]??0;
 const date=(delta:number)=>new Date(+anchor+delta*86400000).toISOString().slice(0,10);
 return {from:date(offset),through:date(offset+(name.endsWith('Week')?6:0))};
}
