// Pure schedule planning: no database writes.
export function planSchedule({from,to,weekdays,start,end,duration,gap,now=Date.now()}){
 const dateOk=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
 const mins=v=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):NaN;
 if(!dateOk(from)||!dateOk(to)||!Array.isArray(weekdays)||!weekdays.length||weekdays.some(x=>!Number.isInteger(x)||x<0||x>6)||!Number.isInteger(duration)||duration<1||duration>720||!Number.isInteger(gap)||gap<0||gap>120||!Number.isFinite(now))throw Error("input");
 const first=Date.parse(from+"T00:00:00Z"),last=Date.parse(to+"T00:00:00Z"),a=mins(start),b=mins(end);
 if(last<first||last-first>13*86400000||!Number.isFinite(a)||!Number.isFinite(b)||b-a<duration)throw Error("range");
 const rows=[];
 for(let d=first;d<=last;d+=86400000){
 const day=new Date(d);if(!weekdays.includes(day.getUTCDay()))continue;
 const date=day.toISOString().slice(0,10);
 for(let m=a;m+duration<=b;m+=duration+gap){
 const time=String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"),ms=Date.parse(date+"T"+time+":00+04:00");
 if(ms<=now)throw Error("past");
 rows.push({date,time,ms,duration,id:"v34_"+date+"_"+time.replace(":","")});
 if(rows.length>100)throw Error("limit");
 }
 }
 if(!rows.length)throw Error("empty");return rows;
}
export function assertNoOverlap(planned,existing){
 for(const s of existing){
 if(!Number.isFinite(s.ms)||!Number.isInteger(s.duration)||s.duration<=0||s.duration>720)throw Error("unverified");
 for(const p of planned)if(p.ms<s.ms+s.duration*60000&&p.ms+p.duration*60000>s.ms)throw Error("overlap");
 }
}
