// The selected date changes the calendar query, but not the shop hours endpoint.
// employeeFetch shares simultaneous reads without an individual abort signal.
export async function readCalendarHours(read:()=>Promise<Response>,signal:AbortSignal){
 for(let attempt=0;attempt<2;attempt++){
  if(signal.aborted)return;
  const response=await read().catch(error=>{
   if(signal.aborted||(!attempt&&error instanceof TypeError))return undefined;
   throw error;
  });
  if(signal.aborted)return;
  if(response?.headers.get('content-type')?.includes('text/html')&&[200,401,403,404].includes(response.status)){
   const page=await response.text();
   if(/this preview is private/i.test(page))throw Error('This preview is private. Ask the owner for a new share link and open it to return to the calendar.');
   throw Error('The shop returned a web page instead of its hours. Reopen your shop link and check that you’re signed in.');
  }
  if(response?.ok)return response.json();
  if(!attempt&&(!response||[502,503,504].includes(response.status))){
   await new Promise(resolve=>setTimeout(resolve,350));
   continue;
  }
  const body=await response?.json().catch(()=>null);
  throw Error(body?.error||'We couldn’t load the shop hours. Check your connection and try the date again.');
 }
}
