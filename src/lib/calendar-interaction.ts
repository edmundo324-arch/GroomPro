export function popupPosition(rect:{left:number;right:number;top:number;bottom?:number},vw:number,vh:number,height=320){
 const gap=8, width=Math.min(320,Math.max(0,vw-2*gap)),maxHeight=Math.max(0,vh-2*gap);
 const bottom=rect.bottom??rect.top;
 const leftSpace=Math.max(0,rect.left-2*gap),rightSpace=Math.max(0,vw-rect.right-2*gap);
 const above=Math.max(0,rect.top-2*gap),below=Math.max(0,vh-bottom-2*gap);
 const side=(right:boolean)=>{
  const w=Math.min(width,right?rightSpace:leftSpace);
  return {left:right?rect.right+gap:rect.left-gap-w,top:Math.max(gap,Math.min(rect.top,vh-gap-Math.min(maxHeight,height))),width:w,maxHeight};
 };
 if(rightSpace>=width)return side(true);
 if(leftSpace>=width)return side(false);
 const space=Math.max(above,below);
 if(space>=Math.min(height,100)||space*width>=Math.max(leftSpace,rightSpace)*Math.min(height,maxHeight)){
  return {left:Math.max(gap,Math.min(rect.left,vw-width-gap)),top:below>=above?bottom+gap:rect.top-gap-Math.min(height,space),width,maxHeight:space};
 }
 return side(rightSpace>=leftSpace);
}
export const DEFAULT_CALENDAR_PIXELS_PER_MINUTE=1.2;
export function slotMinute(y:number,top:number,first:number,pixelsPerMinute=DEFAULT_CALENDAR_PIXELS_PER_MINUTE){
 return Math.max(0,Math.min(1435,first+Math.floor((y-top)/pixelsPerMinute/5)*5));
}
export function intervalsOverlap(a:string,b:string,c:string,d:string){return +new Date(a)<+new Date(d)&&+new Date(c)<+new Date(b)}
export type CalendarBlock={id:string;resourceKind:'employee'|'asset';resourceId:string;start:string;end:string;label:string;revision:number};
