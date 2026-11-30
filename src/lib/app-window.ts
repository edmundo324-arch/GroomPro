// Desktop browsers decide whether an installed app may move or resize its own window.
export function restoreAppWindow(tenantId:string) {
 if(!tenantId || !window.matchMedia('(display-mode: standalone) and (pointer: fine)').matches)return;
 const key='groompro:app-window:'+tenantId;
 const display=window.screen as Screen & {availLeft?:number;availTop?:number};
 const full={left:display.availLeft??0,top:display.availTop??0,width:display.availWidth,height:display.availHeight};
 const current=()=>({left:window.screenX,top:window.screenY,width:window.outerWidth,height:window.outerHeight});
 let target=full;
 try {
  const saved=JSON.parse(localStorage.getItem(key)||'null');
  if(saved && Object.keys(full).every(k=>Number.isFinite(saved[k])) && saved.width>=300 && saved.height>=200)target=saved;
  window.moveTo(target.left,target.top);
  window.resizeTo(target.width,target.height);
 }catch{}
 const remember=()=>{
  const size=current();
  if(size.width<300 || size.height<200)return;
  try{localStorage.setItem(key,JSON.stringify(size))}catch{}
 };
 window.addEventListener('resize',remember);
 window.addEventListener('pagehide',remember);
 return ()=>{window.removeEventListener('resize',remember);window.removeEventListener('pagehide',remember)};
}
