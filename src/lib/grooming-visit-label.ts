export function visitLabel(note: {appointmentAt?: string | Date | null; imported?: boolean; sourceDate?: string; visitZone?: string}) {
  if (note.sourceDate) return note.sourceDate;
  if (!note.appointmentAt) return 'Unscheduled';
  const date = new Date(note.appointmentAt);
  if (!Number.isFinite(date.getTime())) return 'Unscheduled';
  if (note.imported) return date.toLocaleDateString();
  const format: Intl.DateTimeFormatOptions = {year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'};
  try {
    return date.toLocaleString('en-US', {...format, timeZone:note.visitZone || undefined});
  } catch {
    return date.toLocaleString('en-US', format);
  }
}
