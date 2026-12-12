import {planSchedule,assertNoOverlap} from "./schedule-plan.mjs?v=7.1";
import { collection, getDocsFromServer, query, limit, where, doc, runTransaction, Timestamp, serverTimestamp, getDocFromServer } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db } from "./firebase.js";
const panel=document.getElementById("dashboard");
const results=document.getElementById("dashboard-results");
const info=document.getElementById("dashboard-info");
const sections={messages:{title:"შეტყობინებები",fields:["name","message","handled"],labels:["სახელი","შეტყობინება","დამუშავებულია"]},bookings:{title:"ჯავშნები",fields:["day","time","name","phone","status"],labels:["თარიღი","დრო","სახელი","WhatsApp","სტატუსი"]},services:{title:"მომსახურებები",fields:["name","duration","price","active"],labels:["დასახელება","წუთი","ფასი (ბაზის ერთეული)","აქტიურია"]},slots:{title:"თავისუფალი საათები",fields:["date","time","state"],labels:["თარიღი","დრო","მდგომარეობა"]}};
let approvedUid=null,generation=0;
let busy=false,truncated=false;
let currentRows=[],currentKey=null,requestedKey=null,weekMode=false,loadedWeek=null;
const dateBox=document.getElementById("date-filter");
const day=document.getElementById("dashboard-day");
function today(){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tbilisi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
document.getElementById("today-button").addEventListener("click",()=>{weekMode=false;day.value=today();if(requestedKey)load(requestedKey);});
document.getElementById("all-dates").addEventListener("click",()=>{weekMode=false;day.value="";if(requestedKey)load(requestedKey);});
day.addEventListener("change",()=>{if(requestedKey)load(requestedKey);});
const weekButton=document.createElement("button");weekButton.type="button";weekButton.textContent="კვირის ნახვა";weekButton.setAttribute("aria-pressed","false");dateBox.append(weekButton);
function weekRange(date){
 const anchor=new Date(date+"T12:00:00Z");if(!Number.isFinite(anchor.getTime()))return null;
 anchor.setUTCDate(anchor.getUTCDate()-((anchor.getUTCDay()+6)%7));
 const dates=[];for(let i=0;i<8;i++){const t=new Date(anchor);t.setUTCDate(t.getUTCDate()+i);dates.push(t.toISOString().slice(0,10));}
 return dates;
}
weekButton.addEventListener("click",()=>{if(!requestedKey||requestedKey==="services")return;weekMode=weekMode===true?false:true;if(!day.value)day.value=today();load(requestedKey);});
const monthButton=document.createElement("button");monthButton.type="button";monthButton.textContent="თვის ნახვა";monthButton.setAttribute("aria-pressed","false");dateBox.append(monthButton);
monthButton.addEventListener("click",()=>{if(!["bookings","slots"].includes(requestedKey))return;weekMode=weekMode==="month"?false:"month";if(!day.value)day.value=today();load(requestedKey);});
function monthRange(date){const a=new Date(date.slice(0,7)+"-01T12:00:00Z");if(!Number.isFinite(a.getTime()))return null;const dates=[];const m=a.getUTCMonth();while(a.getUTCMonth()===m){dates.push(a.toISOString().slice(0,10));a.setUTCDate(a.getUTCDate()+1);}dates.push(a.toISOString().slice(0,10));return dates;}
function updateWeekButton(){weekButton.textContent=weekMode===true?"ერთი დღის ნახვა":"კვირის ნახვა";weekButton.setAttribute("aria-pressed",String(weekMode===true));monthButton.textContent=weekMode==="month"?"ერთი დღის ნახვა":"თვის ნახვა";monthButton.setAttribute("aria-pressed",String(weekMode==="month"));}
const draftBox=document.createElement("section");draftBox.hidden=true;draftBox.style.cssText="margin-top:16px;padding:14px;border:1px solid #d5dcd0;border-radius:10px;background:white";
draftBox.innerHTML='<h3>დახურული სამუშაო საათის დამატება</h3><p>ჩანაწერი მხოლოდ ადმინისტრირების სივრცეში გამოჩნდება. V4.8-ის პარალელური შენახვები დღის მიხედვით კონტროლდება. ონლაინ დაჯავშნისთვის ჯერ არ გაიხსნება.</p><form id="slot-draft-form"><label for="slot-draft-date">თარიღი</label><input id="slot-draft-date" type="date" required><label for="slot-draft-time">დაწყების დრო (თბილისი)</label><input id="slot-draft-time" type="time" required><label for="slot-draft-service">მომსახურება</label><select id="slot-draft-service" required style="width:100%;padding:12px;font:inherit;border:1px solid #8b9c92;border-radius:7px"></select><button type="submit" disabled>დახურული საათის შენახვა</button></form><p id="slot-draft-status" role="status"></p>';
dateBox.after(draftBox);
const draftForm=draftBox.querySelector("form"),draftDate=draftBox.querySelector("#slot-draft-date"),draftTime=draftBox.querySelector("#slot-draft-time"),draftService=draftBox.querySelector("select"),draftSubmit=draftBox.querySelector("button"),draftStatus=draftBox.querySelector("#slot-draft-status");
let draftRun=0,draftBusy=false,draftOffers=[];

draftBox.insertAdjacentHTML("beforeend","<hr><h3>სამუშაო საათების ჯგუფურად შექმნა</h3><p>აირჩიეთ რეალური სამუშაო დღეები და საათები. მაქსიმუმ 14 დღე და 100 სესია. გადაფარვისას არცერთი ჩანაწერი არ შეიქმნება.</p><form id=\"bulk-form\"><label>პირველი თარიღი<input type=\"date\" id=\"bulk-from\" required></label><label>ბოლო თარიღი<input type=\"date\" id=\"bulk-to\" required></label><fieldset style=\"border:0;padding:0\"><legend>სამუშაო დღეები</legend><div style=\"display:flex;flex-wrap:wrap;gap:10px\"><label style=\"display:inline-flex;align-items:center;gap:4px\"><input type=\"checkbox\" name=\"bulk-day\" value=\"0\">კვ</label><label style=\"display:inline-flex;align-items:center;gap:4px\"><input type=\"checkbox\" name=\"bulk-day\" value=\"1\">ორ</label><label style=\"display:inline-flex;align-items:center;gap:4px\"><input type=\"checkbox\" name=\"bulk-day\" value=\"2\">სამ</label><label style=\"display:inline-flex;align-items:center;gap:4px\"><input type=\"checkbox\" name=\"bulk-day\" value=\"3\">ოთხ</label><label style=\"display:inline-flex;align-items:center;gap:4px\"><input type=\"checkbox\" name=\"bulk-day\" value=\"4\">ხუთ</label><label style=\"display:inline-flex;align-items:center;gap:4px\"><input type=\"checkbox\" name=\"bulk-day\" value=\"5\">პარ</label><label style=\"display:inline-flex;align-items:center;gap:4px\"><input type=\"checkbox\" name=\"bulk-day\" value=\"6\">შაბ</label></div></fieldset><label>დაწყება<input type=\"time\" id=\"bulk-start\" required></label><label>დასრულება<input type=\"time\" id=\"bulk-end\" required></label><label>შესვენება (წუთი)<input type=\"number\" id=\"bulk-gap\" min=\"0\" max=\"120\" value=\"10\" required></label><label>მომსახურება<select id=\"bulk-service\" required></select></label><label style=\"display:flex;gap:8px\"><input type=\"checkbox\" id=\"bulk-public\">დაუყოვნებლივ გამოქვეყნება (მხოლოდ გამორთული საჯარო ფორმების დროს)</label><button type=\"submit\">გადახედვა და შენახვა</button></form><p id=\"bulk-status\" role=\"status\"></p>");
const bulkForm=draftBox.querySelector("#bulk-form"),bulkService=draftBox.querySelector("#bulk-service"),bulkStatus=draftBox.querySelector("#bulk-status");
let bulkBusy=false;
bulkForm.addEventListener("submit",async e=>{
 e.preventDefault();if(bulkBusy||draftBusy||draftBox.hidden||requestedKey!=="slots"||!approvedUid||auth.currentUser?.uid!==approvedUid)return;
 const uid=approvedUid,run=draftRun,active=()=>run===draftRun&&approvedUid===uid&&auth.currentUser?.uid===uid&&!draftBox.hidden;
 const offer=draftOffers.find(s=>s.id===bulkService.value),pub=draftBox.querySelector("#bulk-public").checked;
 if(!offer)return;
 let planned;
 try{planned=planSchedule({from:draftBox.querySelector("#bulk-from").value,to:draftBox.querySelector("#bulk-to").value,weekdays:[...bulkForm.querySelectorAll('input[name="bulk-day"]:checked')].map(n=>Number(n.value)),start:draftBox.querySelector("#bulk-start").value,end:draftBox.querySelector("#bulk-end").value,duration:offer.duration,gap:Number(draftBox.querySelector("#bulk-gap").value)});}catch{bulkStatus.textContent="შეამოწმეთ თარიღები, სამუშაო დღეები, დრო და რაოდენობა.";return;}
 if(!window.confirm(planned.length+" რეალური თავისუფალი საათი · "+planned[0].date+" "+planned[0].time+" — "+planned.at(-1).date+" "+planned.at(-1).time+" · "+(pub?"გამოქვეყნდება":"დახურული დარჩება")+". ნამდვილად ხელმისაწვდომია?"))return;
 if(!active())return;
 bulkBusy=true;bulkForm.querySelector("button").disabled=true;draftSubmit.disabled=true;bulkStatus.textContent="მოწმდება და ინახება…";
 try{
 const dates=[...new Set(planned.map(p=>p.date))];
 const guards=await Promise.all(dates.map(async date=>{const ref=doc(db,"days","v48-guard-"+date),snap=await getDocFromServer(ref),revision=snap.exists()?snap.data().revision:0;if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER)throw Error("guard");return {date,ref,revision};}));
 const dayRows=await Promise.all(dates.map(async date=>{const snap=await getDocsFromServer(query(collection(db,"slots"),where("date","==",date),limit(501)));if(snap.size>500)throw Error("limit");return snap.docs;}));
 const existing=dayRows.flat();if(existing.length>200)throw Error("limit");
 assertNoOverlap(planned,existing.map(d=>({ms:d.data().start?.toMillis?.(),duration:d.data().duration})));
 const items=planned.map(p=>({...p,ref:doc(db,"slots",p.id),ticket:doc(collection(db,"bookings")).id}));
 await runTransaction(db,async tx=>{
 if(!active())throw Error("session");
 const [profile,service,...rest]=await Promise.all([tx.get(doc(db,"public","profile")),tx.get(doc(db,"services",offer.id)),...guards.map(g=>tx.get(g.ref)),...items.map(p=>tx.get(p.ref)),...existing.map(d=>tx.get(d.ref))]);
 const p=profile.data(),o=service.data();
 if(!profile.exists()||!service.exists()||o.duration!==offer.duration||o.active!==true||!Number.isSafeInteger(o.price)||o.price<=0||!["gel","tetri"].includes(p.v32PriceUnit))throw Error("service");
 if(pub&&!["bookingEnabled","v32BookingEnabled","contactEnabled","v33ContactEnabled"].every(k=>p[k]===false))throw Error("intake");
 if(guards.some((g,i)=>(rest[i].exists()?rest[i].data().revision:0)!==g.revision)||items.some((x,i)=>rest[guards.length+i].exists()||x.ms<=Date.now()))throw Error("changed");
 const fresh=rest.slice(guards.length+items.length);
 if(fresh.some(d=>!d.exists()))throw Error("changed");
 assertNoOverlap(planned,fresh.map(d=>({ms:d.data().start?.toMillis?.(),duration:d.data().duration})));
 for(const x of items)tx.set(x.ref,{date:x.date,time:x.time,serviceId:offer.id,duration:x.duration,start:Timestamp.fromMillis(x.ms),ticket:x.ticket,state:pub?"open":"closed"});
 for(const g of guards)tx.set(g.ref,{date:g.date,revision:g.revision+1,updatedAt:serverTimestamp()});
 });
 if(active()){day.value=planned[0].date;weekMode=false;await load("slots");if(approvedUid===uid&&requestedKey==="slots")bulkStatus.textContent=planned.length+" საათი "+(pub?"გამოქვეყნდა":"შენახულია დახურულად")+". ონლაინ ფორმები არ შეცვლილა.";}
 }catch(e){if(active())bulkStatus.textContent="შენახვა ვერ დადასტურდა. "+(e.message==="intake"?"გამორთეთ ოთხივე საჯარო ფორმა.":e.message==="overlap"?"არსებული საათების გადაფარვა.":"განაახლეთ განრიგი და გადაამოწმეთ მონაცემები.");}
 finally{bulkBusy=false;bulkForm.querySelector("button").disabled=false;if(!draftBox.hidden&&draftOffers.length)draftSubmit.disabled=false;}
});

function hideDraft(){draftRun++;draftBox.hidden=true;draftOffers=[];draftForm.reset();bulkForm.reset();bulkService.replaceChildren();bulkStatus.textContent="";draftService.replaceChildren();draftSubmit.disabled=true;draftStatus.textContent="";}
async function showDraft(){hideDraft();const uid=approvedUid,run=++draftRun;if(!uid||auth.currentUser?.uid!==uid)return;draftBox.hidden=false;draftDate.min=today();draftDate.value=day.value||today();for(const id of ["bulk-from","bulk-to"]){const input=draftBox.querySelector("#"+id);input.min=today();input.value=draftDate.value;}draftStatus.textContent="მომსახურებები იტვირთება…";try{const snap=await getDocsFromServer(query(collection(db,"services"),limit(101)));if(run!==draftRun||auth.currentUser?.uid!==uid||approvedUid!==uid)return;if(snap.size>100){draftStatus.textContent="მომსახურებების სია არასრულია.";return;}draftOffers=snap.docs.map(s=>({id:s.id,name:s.data().name,duration:s.data().duration})).filter(s=>Number.isInteger(s.duration)&&s.duration>0&&s.duration<=720);for(const offer of draftOffers){draftService.add(new Option(value(offer.name)+" · "+offer.duration+" წთ",offer.id));bulkService.add(new Option(value(offer.name)+" · "+offer.duration+" წთ",offer.id));}draftSubmit.disabled=!draftOffers.length||draftBusy;draftStatus.textContent=draftOffers.length?"":"ჯერ დაამატეთ მომსახურება.";}catch{if(run===draftRun)draftStatus.textContent="მომსახურებები ვერ ჩაიტვირთა.";}}
draftForm.addEventListener("submit",async e=>{
 e.preventDefault();if(bulkBusy||draftBusy||draftBox.hidden||requestedKey!=="slots"||!approvedUid||auth.currentUser?.uid!==approvedUid)return;
 const uid=approvedUid,run=draftRun,date=draftDate.value,time=draftTime.value,offer=draftOffers.find(s=>s.id===draftService.value);
 if(!offer||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))return;
 const start=Date.parse(date+"T"+time+":00+04:00"),end=start+offer.duration*60000;
 if(!Number.isFinite(start)||start<=Date.now()||new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tbilisi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(end-1))!==date){draftStatus.textContent="აირჩიეთ მომავალი დრო, რომელიც იმავე დღეს სრულდება.";return;}
 if(!window.confirm(date+" "+time+" · "+offer.duration+" წთ. დახურული ჩანაწერი შეიქმნას?"))return;
 draftBusy=true;draftSubmit.disabled=true;draftStatus.textContent="ინახება…";
 try{
  const guardRef=doc(db,"days","v48-guard-"+date),guardSnap=await getDocFromServer(guardRef);
  const guardRevision=guardSnap.exists()?guardSnap.data().revision:0;
  if(!Number.isSafeInteger(guardRevision)||guardRevision<0||guardRevision>=Number.MAX_SAFE_INTEGER)throw Error("guard");
  const snap=await getDocsFromServer(query(collection(db,"slots"),where("date","==",date),limit(501)));
  if(run!==draftRun||approvedUid!==uid||auth.currentUser?.uid!==uid)return;
  if(snap.size>500)throw Error("limit");
  for(const record of snap.docs){const s=record.data(),a=s.start?.toMillis?.();if(!Number.isFinite(a)||!Number.isInteger(s.duration)||s.duration<=0)throw Error("unverified");if(start<a+s.duration*60000&&end>a)throw Error("overlap");}
  const ref=doc(db,"slots","v34_"+date+"_"+time.replace(":","")),ticket=doc(collection(db,"bookings")).id;
  await runTransaction(db,async tx=>{if(run!==draftRun||approvedUid!==uid||auth.currentUser?.uid!==uid)throw Error("session");const existing=await tx.get(ref),service=await tx.get(doc(db,"services",offer.id)),guard=await tx.get(guardRef);if(existing.exists()||!service.exists()||service.data().duration!==offer.duration||(guard.exists()?guard.data().revision:0)!==guardRevision)throw Error("changed");tx.set(ref,{date,time,serviceId:offer.id,duration:offer.duration,start:Timestamp.fromMillis(start),ticket,state:"closed"});tx.set(guardRef,{revision:guardRevision+1,date,updatedAt:serverTimestamp()});});
  if(run===draftRun&&auth.currentUser?.uid===uid){day.value=date;weekMode=false;await load("slots");if(approvedUid===uid&&requestedKey==="slots")draftStatus.textContent="დახურული საათი შენახულია. საჯაროდ არ გამოქვეყნებულა.";}
 }catch{if(run===draftRun)draftStatus.textContent="შენახვა ვერ დადასტურდა. შესაძლოა განრიგი სხვა სესიაში შეიცვალა ან დრო გადაფარულია. განაახლეთ სია და სცადეთ თავიდან.";}
 finally{draftBusy=false;if(!draftBox.hidden&&draftOffers.length)draftSubmit.disabled=false;}
});
const serviceEditor=document.createElement("section");serviceEditor.hidden=true;serviceEditor.className="service-editor";
serviceEditor.innerHTML='<h3>მომსახურების მართვა</h3><button type="button" id="new-service">ახალი მომსახურება</button><form hidden><p id="service-edit-mode"></p><label for="svc-ka">დასახელება (KA)</label><input id="svc-ka" maxlength="100" required><label for="svc-en">დასახელება (EN)</label><input id="svc-en" maxlength="100" required><label for="svc-duration">ხანგრძლივობა (წუთი)</label><input id="svc-duration" type="number" min="1" max="720" step="1" required><label for="svc-price">ფასი (₾)</label><input id="svc-price" type="number" min="0.01" max="1000000" step="0.01" required><p id="svc-unit"></p><button type="submit" disabled>შენახვა</button><button type="button" id="svc-cancel">გაუქმება</button></form><p id="svc-status" role="status"></p>';
document.getElementById("dashboard-filters").before(serviceEditor);
const svcForm=serviceEditor.querySelector("form"),svcKa=serviceEditor.querySelector("#svc-ka"),svcEn=serviceEditor.querySelector("#svc-en"),svcDuration=serviceEditor.querySelector("#svc-duration"),svcPrice=serviceEditor.querySelector("#svc-price"),svcStatus=serviceEditor.querySelector("#svc-status"),svcUnit=serviceEditor.querySelector("#svc-unit"),svcSubmit=svcForm.querySelector('[type="submit"]');
let svcRun=0,svcBusy=false,svcContext=null;
function hideServiceEditor(){svcRun++;svcContext=null;svcForm.hidden=true;svcForm.reset();svcSubmit.disabled=true;svcStatus.textContent="";serviceEditor.hidden=true;}
function cancelServiceEdit(){svcRun++;svcContext=null;svcForm.hidden=true;svcForm.reset();svcSubmit.disabled=true;svcStatus.textContent="";}
serviceEditor.querySelector("#svc-cancel").addEventListener("click",cancelServiceEdit);
async function openServiceEditor(row=null){
 if(svcBusy||busy||currentKey!=="services"||!approvedUid||auth.currentUser?.uid!==approvedUid)return;
 const uid=approvedUid,run=++svcRun,gen=generation;svcContext=null;svcForm.reset();svcForm.hidden=false;svcSubmit.disabled=true;svcStatus.textContent="იტვირთება…";
 svcKa.readOnly=svcEn.readOnly=svcDuration.readOnly=!!row;
 serviceEditor.querySelector("#service-edit-mode").textContent=row?"არსებული მომსახურების ფასის ცვლილება — ხანგრძლივობა და დასახელება უცვლელია.":"ახალი მომსახურება შეიქმნება არააქტიური.";
 try{
  const profile=await getDocFromServer(doc(db,"public","profile")),p=profile.data();
  if(run!==svcRun||gen!==generation||approvedUid!==uid||auth.currentUser?.uid!==uid)return;
  if(!profile.exists()||!["gel","tetri"].includes(p.v32PriceUnit)||!["bookingEnabled","v32BookingEnabled"].every(k=>p[k]===false))throw Error("configuration");
  const unit=p.v32PriceUnit,divisor=unit==="tetri"?100:1;
  if(row){if(!Number.isSafeInteger(row.price)||row.price<=0)throw Error("price");svcKa.value=row.name?.ka||"";svcEn.value=row.name?.en||"";svcDuration.value=row.duration;svcPrice.value=row.price/divisor;}
  svcPrice.step=unit==="tetri"?"0.01":"1";svcPrice.min=unit==="tetri"?"0.01":"1";
  svcUnit.textContent=unit==="tetri"?"ბაზაში ფასი თეთრებში შეინახება.":"ბაზაში ფასი მთელ ლარებში შეინახება.";
  svcContext={row,uid,run,gen,unit};svcSubmit.disabled=false;svcStatus.textContent="";svcForm.scrollIntoView({block:"nearest"});
 }catch{if(run===svcRun)svcStatus.textContent="რედაქტირებისთვის გამორთეთ დაჯავშნა და გადაამოწმეთ ფასის ერთეული.";}
}
serviceEditor.querySelector("#new-service").addEventListener("click",()=>openServiceEditor());
svcForm.addEventListener("submit",async e=>{
 e.preventDefault();const c=svcContext;if(!c||svcBusy||busy||c.run!==svcRun||c.gen!==generation||approvedUid!==c.uid||auth.currentUser?.uid!==c.uid)return;
 const price=Math.round(Number(svcPrice.value)*(c.unit==="tetri"?100:1)),duration=Number(svcDuration.value),name={ka:svcKa.value.trim(),en:svcEn.value.trim()};
 if(!svcForm.reportValidity()||!Number.isSafeInteger(price)||price<=0||price>100000000||!Number.isInteger(duration)||duration<1||duration>720||!name.ka||!name.en)return;
 if(!window.confirm((c.row?"ფასი შეიცვალოს":"არააქტიური მომსახურება დაემატოს")+" — "+svcPrice.value+" ₾? არსებული ჯავშნები არ შეიცვლება."))return;
 svcBusy=true;svcSubmit.disabled=true;svcStatus.textContent="ინახება…";
 const active=()=>c.run===svcRun&&c.gen===generation&&approvedUid===c.uid&&auth.currentUser?.uid===c.uid;
 try{
  const ref=c.row?doc(db,"services",c.row.id):doc(collection(db,"services"));
  await runTransaction(db,async tx=>{
   if(!active())throw Error("session");
   const [profile,existing]=await Promise.all([tx.get(doc(db,"public","profile")),tx.get(ref)]),p=profile.data();
   if(!profile.exists()||p.v32PriceUnit!==c.unit||!["bookingEnabled","v32BookingEnabled"].every(k=>p[k]===false))throw Error("configuration");
   if(c.row){const old=existing.data();if(!existing.exists()||old.price!==c.row.price||old.duration!==c.row.duration||JSON.stringify(old.name)!==JSON.stringify(c.row.name))throw Error("changed");tx.update(ref,{price});}
   else{if(existing.exists())throw Error("changed");tx.set(ref,{name,price,duration,active:false});}
  });
  if(active()){await load("services");if(currentKey==="services"&&approvedUid===c.uid)svcStatus.textContent="ცვლილება შენახულია.";}
 }catch{if(active()){svcStatus.textContent="შენახვა ვერ დადასტურდა. განაახლეთ სია.";svcSubmit.disabled=false;}}
 finally{svcBusy=false;}
});
const filters=document.getElementById("dashboard-filters");
const search=document.getElementById("dashboard-search");
const state=document.getElementById("dashboard-state");
function resetFilters(){hideServiceEditor();loadedWeek=null;truncated=false;currentRows=[];currentKey=null;search.value="";state.replaceChildren(new Option("ყველა სტატუსი",""));filters.hidden=true;}
function renderRows(){
 if(!approvedUid||auth.currentUser?.uid!==approvedUid||!currentKey)return;
 const section=sections[currentKey];
 const term=search.value.trim().toLowerCase();
 const rows=currentRows.filter(d=>(!state.value||value(d.status??d.state??d.active??d.handled)===state.value)&&(!term||section.fields.some(k=>value(d[k]).toLowerCase().includes(term))));
 results.replaceChildren();
 info.textContent=section.title+" · ნაჩვენებია "+rows.length+" / "+currentRows.length+" (ჩატვირთულია მაქსიმუმ 100)"+(truncated?" · შედეგები არასრულია.":"");
 if(loadedWeek){const week=document.createElement("div");week.className="week-grid"+(loadedWeek.length>8?" month-grid":"");for(const date of loadedWeek.slice(0,-1)){const item=document.createElement("div");const title=document.createElement("strong");title.textContent=new Intl.DateTimeFormat("ka-GE",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(date+"T12:00:00Z"));const count=document.createElement("div");const matches=rows.filter(r=>(r.day??r.date)===date);count.textContent=truncated?"არასრული მონაცემები":currentKey==="slots"?matches.filter(r=>r.state==="open").length+" ღია ჩანაწერი":matches.length+" ჯავშანი";const pick=document.createElement("button");pick.type="button";pick.className="calendar-pick";pick.textContent="ნახვა";pick.addEventListener("click",()=>{weekMode=false;day.value=date;load(currentKey);});item.append(title,count,pick);week.append(item);}results.append(week);}
 if(!rows.length)return;
 const table=document.createElement("table"),head=table.createTHead().insertRow();
 for(const label of [...section.labels,...(["services","messages","slots","bookings"].includes(currentKey)?["მართვა"]:[])]){const th=document.createElement("th");th.scope="col";th.textContent=label;head.append(th);}
 const body=table.createTBody();
 for(const d of rows){const tr=body.insertRow();for(const field of section.fields)tr.insertCell().textContent=currentKey==="bookings"&&field==="status"?({requested:"მოთხოვნილი",confirmed:"დადასტურებული",cancelled:"გაუქმებული",completed:"ჩატარებული"}[d.status]||value(d.status)):currentKey==="slots"&&field==="state"?({open:"ღია",closed:"დახურული",taken:"დაჯავშნილია"}[d.state]||value(d.state)):value(d[field]);if(currentKey==="services"){const cell=tr.insertCell();if(typeof d.active==="boolean"){const b=document.createElement("button");b.type="button";b.className="service-action";b.textContent=d.active?"გამორთვა":"ჩართვა";b.disabled=busy;b.addEventListener("click",()=>changeService(d));cell.append(b);const edit=document.createElement("button");edit.type="button";edit.className="service-action";edit.textContent="ფასის შეცვლა";edit.disabled=busy;edit.addEventListener("click",()=>openServiceEditor(d));cell.append(document.createElement("br"),edit);}else{cell.textContent="სტატუსი დაუდასტურებელია";}}else if(currentKey==="messages"){const cell=tr.insertCell();if(d.handled===false){const b=document.createElement("button");b.type="button";b.className="service-action";b.textContent="დამუშავება";b.disabled=busy;b.addEventListener("click",()=>markHandled(d));cell.append(b);}else{cell.textContent=d.handled===true?"დამუშავებულია":"სტატუსი უცნობია";}}else if(currentKey==="slots"){const cell=tr.insertCell();if(d.state==="open"){const b=document.createElement("button");b.type="button";b.className="service-action";b.textContent="დახურვა";b.disabled=busy;b.addEventListener("click",()=>closeSlot(d));cell.append(b);}else if(d.state==="closed"){const b=document.createElement("button");b.type="button";b.className="service-action";b.textContent="გამოქვეყნება";b.disabled=busy;b.addEventListener("click",()=>publishSlot(d));const note=document.createElement("small");note.style.cssText="display:block;letter-spacing:0;font-size:11px";note.textContent="მხოლოდ განრიგი — დაჯავშნის გარეშე";cell.append(b,note);}else{cell.textContent=d.state==="taken"?"დაჯავშნილია — დაცულია":"ცვლილება მიუწვდომელია";}}else if(currentKey==="bookings"){const cell=tr.insertCell();const choices=d.status==="requested"?[["confirmed","დადასტურება"],["cancelled","გაუქმება"]]:d.status==="confirmed"?[["completed","ჩატარებულია"],["cancelled","გაუქმება"]]:[];for(const [next,label] of choices){const b=document.createElement("button");b.type="button";b.className="service-action";b.textContent=label;b.disabled=busy;b.addEventListener("click",()=>changeBooking(d,next));cell.append(b,document.createElement("br"));}if(!choices.length)cell.textContent="—";if(typeof d.phone==="string"&&/^\+[1-9][0-9]{7,14}$/.test(d.phone)){for(const [label,msg] of [["WhatsApp-ში მიწერა","გამარჯობა, გიკავშირდებით თქვენი მოთხოვნის შესახებ."],...(d.status==="confirmed"?[["დადასტურების გაგზავნა","გამარჯობა, თქვენი ჯავშანი დადასტურებულია: "+d.day+" "+d.time+"."]]:d.status==="cancelled"?[["გაუქმების გაგზავნა","გამარჯობა, თქვენი ჯავშანი გაუქმებულია: "+d.day+" "+d.time+"."]]:[])]){const a=document.createElement("a");a.href="https://wa.me/"+d.phone.slice(1)+"?text="+encodeURIComponent(msg);a.target="_blank";a.rel="noopener noreferrer";a.textContent=label;a.style.cssText="display:block;margin-top:8px;overflow-wrap:anywhere";cell.append(a);}}}}
 results.append(table);
}
search.addEventListener("input",renderRows);state.addEventListener("change",renderRows);
export function clearDashboard(){hideDraft();approvedUid=null;generation++;requestedKey=null;weekMode=false;updateWeekButton();day.value="";dateBox.hidden=true;resetFilters();panel.hidden=true;results.replaceChildren();info.textContent="";}
export function showDashboard(uid){clearDashboard();if(auth.currentUser?.uid!==uid)return;approvedUid=uid;panel.hidden=false;}
function value(v){if(typeof v==="string"||typeof v==="number")return String(v);if(typeof v==="boolean")return v?"დიახ":"არა";if(v&&typeof v==="object"&&typeof v.ka==="string")return v.ka;return "—";}
async function load(key){if(!approvedUid||auth.currentUser?.uid!==approvedUid)return;const uid=approvedUid,run=++generation,section=sections[key];requestedKey=key;if(key==="slots"){showDraft();}else{hideDraft();}dateBox.hidden=key==="services"||key==="messages";if(key==="services"||key==="messages"){day.value="";weekMode=false;}if(weekMode&&!day.value)day.value=today();updateWeekButton();const selected=day.value;const dates=weekMode&&selected?(weekMode==="month"?monthRange(selected):weekRange(selected)):null;const dateField=key==="bookings"?"day":"date";resetFilters();results.replaceChildren();info.textContent="იტვირთება…";try{const snapshot=await getDocsFromServer(query(collection(db,key),...(dates?[where(dateField,">=",dates[0]),where(dateField,"<",dates[dates.length-1])]:selected&&key!=="services"&&key!=="messages"?[where(dateField,"==",selected)]:[]),limit(101)));if(run!==generation||auth.currentUser?.uid!==uid||approvedUid!==uid)return;currentKey=key;loadedWeek=dates;currentRows=snapshot.docs.slice(0,100).map(row=>{const data=row.data();return {...Object.fromEntries(section.fields.map(k=>[k,data[k]])),id:row.id};});
currentRows.sort((a,b)=>String(a.day??a.date??"").localeCompare(String(b.day??b.date??""))||String(a.time??"").localeCompare(String(b.time??"")));
for(const s of [...new Set(currentRows.map(d=>value(d.status??d.state??d.active??d.handled)))].sort())state.add(new Option(s,s));
truncated=snapshot.size>100;filters.hidden=false;serviceEditor.hidden=key!=="services";renderRows();}catch{if(run===generation)info.textContent="მონაცემები ვერ ჩაიტვირთა. გადაამოწმეთ წვდომა და კავშირი.";}}
panel.querySelectorAll("[data-section]").forEach(b=>b.addEventListener("click",()=>load(b.dataset.section)));panel.querySelectorAll("#finance-open,#profile-open,#consultation-open,#notification-open").forEach(b=>b.addEventListener("click",()=>{hideDraft();generation++;requestedKey=null;resetFilters();dateBox.hidden=true;results.replaceChildren();info.textContent="";}));

async function changeService(row){
 if(busy||currentKey!=="services"||!approvedUid||auth.currentUser?.uid!==approvedUid||typeof row.active!=="boolean")return;
 const uid=approvedUid,run=generation,next=!row.active;
 if(!window.confirm((next?"ჩაირთოს":"გამოირთოს")+" მომსახურება: "+value(row.name)+"? ეს მოქმედება გავლენას ახდენს არსებულ საიტზეც. არსებული ჯავშნები არ შეიცვლება."))return;
 if(run!==generation||auth.currentUser?.uid!==uid)return;
 busy=true;renderRows();
 try{
  await runTransaction(db,async tx=>{
   if(run!==generation||approvedUid!==uid||auth.currentUser?.uid!==uid)throw new Error("session changed");
   const ref=doc(db,"services",row.id),snap=await tx.get(ref);
   if(!snap.exists()||snap.data().active!==row.active)throw new Error("record changed");
   tx.update(ref,{active:next});
  });
  if(run===generation&&auth.currentUser?.uid===uid){busy=false;await load("services");}
 }catch{if(run===generation&&auth.currentUser?.uid===uid){busy=false;renderRows();info.textContent="ცვლილება ვერ შეინახა. ხელახლა ჩატვირთეთ მომსახურებები."}}
 finally{busy=false;if(run!==generation&&currentKey==="services")renderRows();}
}

async function markHandled(row){
 if(busy||currentKey!=="messages"||!approvedUid||auth.currentUser?.uid!==approvedUid||row.handled!==false)return;
 const uid=approvedUid,run=generation;
 if(!window.confirm("შეტყობინება დამუშავებულად მოინიშნოს? ეს სტატუსი ძველ საიტზეც შეიცვლება."))return;
 if(run!==generation||auth.currentUser?.uid!==uid)return;
 busy=true;renderRows();
 try{
  await runTransaction(db,async tx=>{
   if(run!==generation||approvedUid!==uid||auth.currentUser?.uid!==uid)throw new Error("session changed");
   const ref=doc(db,"messages",row.id),snap=await tx.get(ref);
   if(!snap.exists()||snap.data().handled!==false)throw new Error("record changed");
   tx.update(ref,{handled:true});
  });
  document.dispatchEvent(new Event("inbox-updated"));
  if(run===generation&&auth.currentUser?.uid===uid){busy=false;await load("messages");}
 }catch{if(run===generation&&auth.currentUser?.uid===uid){busy=false;renderRows();info.textContent="სტატუსი ვერ შეიცვალა. განაახლეთ სია."}}
 finally{busy=false;if(run!==generation&&["messages","services"].includes(currentKey))renderRows();}
}

async function closeSlot(row){
 if(busy||currentKey!=="slots"||!approvedUid||auth.currentUser?.uid!==approvedUid||row.state!=="open")return;
 const uid=approvedUid,run=generation;
 if(!window.confirm(row.date+" "+row.time+" — თავისუფალი დრო დაიხუროს?"))return;
 if(run!==generation||auth.currentUser?.uid!==uid)return;
 busy=true;renderRows();
 try{
  await runTransaction(db,async tx=>{
   if(run!==generation||approvedUid!==uid||auth.currentUser?.uid!==uid)throw Error("session");
   const ref=doc(db,"slots",row.id),snap=await tx.get(ref),s=snap.data();
   if(!snap.exists()||s.state!=="open"||s.date!==row.date||s.time!==row.time||typeof s.ticket!=="string"||!s.ticket||s.ticket.includes("/"))throw Error("changed");
   const booking=await tx.get(doc(db,"bookings",s.ticket));if(booking.exists())throw Error("booked");
   tx.update(ref,{state:"closed"});
  });
  if(run===generation&&auth.currentUser?.uid===uid){busy=false;await load("slots");if(currentKey==="slots")info.textContent+=" · საათი დაიხურა.";}
 }catch{if(run===generation&&auth.currentUser?.uid===uid){busy=false;renderRows();info.textContent="დახურვა ვერ დადასტურდა. შესაძლოა დრო უკვე დაჯავშნილია; განაახლეთ სია.";}}
 finally{busy=false;if(run!==generation&&["slots","messages","services"].includes(currentKey))renderRows();}
}

async function changeBooking(row,next){
 const transitions={requested:["confirmed","cancelled"],confirmed:["completed","cancelled"]};
 if(busy||currentKey!=="bookings"||!approvedUid||auth.currentUser?.uid!==approvedUid||!transitions[row.status]?.includes(next))return;
 const uid=approvedUid,run=generation;
 const prompts={confirmed:"დაადასტურეთ მხოლოდ რეალური მომხმარებლის მოთხოვნა.",cancelled:"ჯავშანი გაუქმდება, მაგრამ დრო ავტომატურად არ გაიხსნება. მომხმარებელს ცალკე აცნობეთ.",completed:"ადასტურებთ, რომ კონსულტაცია ნამდვილად ჩატარდა? ფინანსური ჩანაწერი არ შეიქმნება."};
 if(!window.confirm(row.day+" "+row.time+" — "+prompts[next]))return;
 if(run!==generation||auth.currentUser?.uid!==uid)return;
 busy=true;renderRows();
 try{
  await runTransaction(db,async tx=>{
   if(run!==generation||approvedUid!==uid||auth.currentUser?.uid!==uid)throw Error("session");
   const ref=doc(db,"bookings",row.id),snap=await tx.get(ref),b=snap.data();
   if(!snap.exists()||b.status!==row.status||!transitions[b.status]?.includes(next)||b.day!==row.day||b.time!==row.time||typeof b.slotId!=="string"||!b.slotId||b.slotId.includes("/"))throw Error("changed");
   const slotSnap=await tx.get(doc(db,"slots",b.slotId)),s=slotSnap.data();
   if(!slotSnap.exists()||s.ticket!==row.id||s.state!=="taken"||s.date!==b.day||s.time!==b.time||s.serviceId!==b.serviceId||s.duration!==b.duration||!Number.isInteger(s.duration)||s.duration<=0)throw Error("slot");
   const start=s.start?.toMillis?.();if(!Number.isFinite(start))throw Error("time");
   if(next==="confirmed"&&start<=Date.now())throw Error("past");
   if(next==="completed"&&start+s.duration*60000>Date.now())throw Error("not ended");
   tx.update(ref,{status:next,statusChangedAt:serverTimestamp(),statusChangedBy:uid});
  });
  if(run===generation&&auth.currentUser?.uid===uid){busy=false;await load("bookings");if(currentKey==="bookings")info.textContent+=" · სტატუსი განახლდა.";}
 }catch{if(run===generation&&auth.currentUser?.uid===uid){busy=false;renderRows();info.textContent="ცვლილება ვერ დადასტურდა. გადაამოწმეთ დრო, ჯავშნის სტატუსი და კავშირი.";}}
 finally{busy=false;if(run!==generation&&["bookings","slots","messages","services"].includes(currentKey))renderRows();}
}

async function publishSlot(row){
 if(busy||currentKey!=="slots"||!approvedUid||auth.currentUser?.uid!==approvedUid||row.state!=="closed")return;
 const uid=approvedUid,run=generation;
 const session=()=>run===generation&&approvedUid===uid&&auth.currentUser?.uid===uid&&currentKey==="slots";
 if(!window.confirm(row.date+" "+row.time+" — ნამდვილად თავისუფალია? დრო საჯაროდ გამოჩნდება, მაგრამ დაჯავშნა გამორთული დარჩება. გამოიყენეთ მხოლოდ ახალი პანელი; ძველ საიტზე და Firebase Console-ში ამავე დღის განრიგი პარალელურად არ შეცვალოთ."))return;
 if(!session())return;
 busy=true;renderRows();
 try{
  const guardRef=doc(db,"days","v48-guard-"+row.date),guardSnap=await getDocFromServer(guardRef);
  const revision=guardSnap.exists()?guardSnap.data().revision:0;
  if(!Number.isSafeInteger(revision)||revision<0||revision>=Number.MAX_SAFE_INTEGER)throw Error("guard");
  const daySnap=await getDocsFromServer(query(collection(db,"slots"),where("date","==",row.date),limit(101)));
  if(!session())return;
  if(daySnap.size>100||!daySnap.docs.some(d=>d.id===row.id))throw Error("list");
  const slotRef=doc(db,"slots",row.id);
  await runTransaction(db,async tx=>{
   if(!session())throw Error("session");
   const [profile,guard,slot]=await Promise.all([tx.get(doc(db,"public","profile")),tx.get(guardRef),tx.get(slotRef)]);
   const p=profile.data(),s=slot.data();
   if(!profile.exists()||!["bookingEnabled","v32BookingEnabled","contactEnabled","v33ContactEnabled"].every(k=>p[k]===false))throw Error("intake");
   if((guard.exists()?guard.data().revision:0)!==revision||!slot.exists()||s.state!=="closed"||s.date!==row.date||s.time!==row.time)throw Error("changed");
   const validId=v=>typeof v==="string"&&v.length>0&&!v.includes("/");
   const start=s.start?.toMillis?.(),end=start+s.duration*60000;
   if(!validId(s.ticket)||!validId(s.serviceId)||!Number.isFinite(start)||start<=Date.now()||!Number.isInteger(s.duration)||s.duration<=0||s.duration>720||!/^\d{4}-\d{2}-\d{2}$/.test(s.date)||!/^\d{2}:\d{2}$/.test(s.time)||Date.parse(s.date+"T"+s.time+":00+04:00")!==start||new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tbilisi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(end-1))!==s.date)throw Error("time");
   const [offer,booking,...others]=await Promise.all([tx.get(doc(db,"services",s.serviceId)),tx.get(doc(db,"bookings",s.ticket)),...daySnap.docs.filter(d=>d.id!==row.id).map(d=>tx.get(d.ref))]);
   const service=offer.data();
   if(!offer.exists()||service.active!==true||service.duration!==s.duration||!Number.isSafeInteger(service.price)||service.price<=0||!["gel","tetri"].includes(p.v32PriceUnit))throw Error("service");
   if(booking.exists())throw Error("booked");
   for(const other of others){const q=other.data(),t=q?.start?.toMillis?.();if(!other.exists()||q.date!==s.date||!Number.isFinite(t)||!Number.isInteger(q.duration)||q.duration<=0||q.ticket===s.ticket||start<t+q.duration*60000&&end>t)throw Error("overlap");}
   tx.update(slotRef,{state:"open"});
   tx.set(guardRef,{revision:revision+1,date:s.date,updatedAt:serverTimestamp()});
  });
  if(session()){busy=false;await load("slots");if(currentKey==="slots")info.textContent+=" · საათი გამოქვეყნდა; დაჯავშნა გამორთულია.";}
 }catch(e){if(session()){busy=false;renderRows();const reasons={intake:"ჯერ გამორთეთ ოთხივე საჯარო ფორმის პარამეტრი.",service:"მომსახურება უნდა იყოს აქტიური და ფასი / ხანგრძლივობა სწორი.",time:"დრო გასულია ან არასწორია.",booked:"ამ საათს უკვე აქვს ჯავშანი.",overlap:"არსებობს გადაფარვა ან შეუსაბამო ჩანაწერი."};info.textContent="გამოქვეყნება ვერ დადასტურდა. "+(reasons[e.message]||"განაახლეთ სია და შეამოწმეთ კავშირი.");}}
 finally{busy=false;if(run!==generation&&["slots","messages","services","bookings"].includes(currentKey))renderRows();}
}
