/** Business dates use the shop's calendar, independently of the device timezone. */
export function shopDate(value:Date|string|number=new Date()){
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))throw new Error('Invalid date.');
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
}
export function validCalendarDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(`${value}T00:00:00Z`);
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
