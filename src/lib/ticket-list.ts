// Saved POS drafts and downloaded tickets can have incomplete customer or pet details.
export function ticketListRows(rows:unknown) {
 if(!Array.isArray(rows))return [];
 return rows.filter(row=>row?.id).map(row=>({
  ...row,
  customer:row.customer||{},
  pets:(Array.isArray(row.pets)?row.pets:[]).filter(Boolean).map((entry:any)=>({...entry,pet:entry.pet||entry})),
  lines:(Array.isArray(row.lines)?row.lines:[]).filter(Boolean)
 }));
}
export function ticketSearchText(ticket:any) {
 return [ticket.orderNumber,ticket.customer.firstName,ticket.customer.lastName,...ticket.pets.map((entry:any)=>entry.pet.name),...ticket.lines.map((line:any)=>line.description)].filter(Boolean).join(' ').toLowerCase();
}
