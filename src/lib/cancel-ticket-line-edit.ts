type Patch=Record<string,unknown>;
export function cancelTicketLineEdit(edits:Map<string,Patch>,line:Patch & {id:string},value:Patch){
  const pending={...edits.get(line.id)};
  const restore:Record<string,unknown>={};
  for(const key of Object.keys(value)){
   if(!Object.prototype.hasOwnProperty.call(pending,key)||pending[key]!==value[key])continue;
   restore[key]=line[key];
   delete pending[key];
  }
  if(Object.keys(pending).length)edits.set(line.id,pending);
  else edits.delete(line.id);
  return restore;
}
