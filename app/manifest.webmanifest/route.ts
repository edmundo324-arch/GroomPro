import type {MetadataRoute} from 'next';

// Keep the existing URL, but link explicitly so preview access cookies accompany
// the browser's manifest request. Next's file convention omits them on GoDaddy.
export function GET(){
 const manifest:MetadataRoute.Manifest={
  id:'/',name:'Poodle Me In',short_name:'Poodle Me In',description:'Poodle Me In salon management',
  start_url:'/',scope:'/',display:'standalone',background_color:'#ffffff',theme_color:'#17354d',
  icons:[192,512].map(size=>({src:`/icons/poodlemein-${size}.png?v=2`,sizes:`${size}x${size}`,type:'image/png',purpose:'any'}))
 };
 return Response.json(manifest,{headers:{'Content-Type':'application/manifest+json','Cache-Control':'no-cache'}});
}
