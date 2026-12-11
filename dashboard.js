import { collection, getDocsFromServer, query, limit, where, doc, runTransaction } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db } from "./firebase.js";
const panel=document.getElementById("dashboard");
const results=document.getElementById("dashboard-results");
const info=document.getElementById("dashboard-info");
const sections={bookings:{title:"ჯავშნები",fields:["day","time","status"],labels:["თარიღი","დრო","სტატუსი"]},services:{title:"მომსახურებები",fields:["name","duration","active"],labels:["დასახელება","ხანგრძლივობა","აქტიურია"]},slots:{title:"თავისუფალი საათები",fields:["date","time","state"],labels:["თარიღი","დრო","მდგომარეობა"]}};
let approvedUid=null,generation=0;
let busy=false,truncated=false;
let currentRows=[],currentKey=null,requestedKey=null;
const dateBox=document.getElementById("date-filter");
const day=document.getElementById("dashboard-day");
function today(){return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tbilisi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}
document.getElementById("today-button").addEventListener("click",()=>{day.value=today();if(requestedKey)load(requestedKey);});
document.getElementById("all-dates").addEventListener("click",()=>{day.value="";if(requestedKey)load(requestedKey);});
day.addEventListener("change",()=>{if(requestedKey)load(requestedKey);});
const filters=document.getElementById("dashboard-filters");
const search=document.getElementById("dashboard-search");
const state=document.getElementById("dashboard-state");
function resetFilters(){truncated=false;currentRows=[];currentKey=null;search.value="";state.replaceChildren(new Option("ყველა სტატუსი",""));filters.hidden=true;}
function renderRows(){
 if(!approvedUid||auth.currentUser?.uid!==approvedUid||!currentKey)return;
 const section=sections[currentKey];
 const term=search.value.trim().toLowerCase();
 const rows=currentRows.filter(d=>(!state.value||value(d.status??d.state??d.active)===state.value)&&(!term||section.fields.some(k=>value(d[k]).toLowerCase().includes(term))));
 results.replaceChildren();
 info.textContent=section.title+" · ნაჩვენებია "+rows.length+" / "+currentRows.length+" (ჩატვირთულია მაქსიმუმ 100)"+(truncated?" · შედეგები არასრულია.":"");
 if(!rows.length)return;
 const table=document.createElement("table"),head=table.createTHead().insertRow();
 for(const label of [...section.labels,...(currentKey==="services"?["მართვა"]:[])]){const th=document.createElement("th");th.scope="col";th.textContent=label;head.append(th);}
 const body=table.createTBody();
 for(const d of rows){const tr=body.insertRow();for(const field of section.fields)tr.insertCell().textContent=value(d[field]);if(currentKey==="services"){const cell=tr.insertCell();if(typeof d.active==="boolean"){const b=document.createElement("button");b.type="button";b.className="service-action";b.textContent=d.active?"გამორთვა":"ჩართვა";b.disabled=busy;b.addEventListener("click",()=>changeService(d));cell.append(b);}else{cell.textContent="სტატუსი დაუდასტურებელია";}}}
 results.append(table);
}
search.addEventListener("input",renderRows);state.addEventListener("change",renderRows);
export function clearDashboard(){approvedUid=null;generation++;requestedKey=null;day.value="";dateBox.hidden=true;resetFilters();panel.hidden=true;results.replaceChildren();info.textContent="";}
export function showDashboard(uid){clearDashboard();if(auth.currentUser?.uid!==uid)return;approvedUid=uid;panel.hidden=false;}
function value(v){if(typeof v==="string"||typeof v==="number")return String(v);if(typeof v==="boolean")return v?"დიახ":"არა";if(v&&typeof v==="object"&&typeof v.ka==="string")return v.ka;return "—";}
async function load(key){if(!approvedUid||auth.currentUser?.uid!==approvedUid)return;const uid=approvedUid,run=++generation,section=sections[key];requestedKey=key;dateBox.hidden=key==="services";if(key==="services")day.value="";const selected=day.value;resetFilters();results.replaceChildren();info.textContent="იტვირთება…";try{const snapshot=await getDocsFromServer(query(collection(db,key),...(selected&&key!=="services"?[where(key==="bookings"?"day":"date","==",selected)]:[]),limit(101)));if(run!==generation||auth.currentUser?.uid!==uid||approvedUid!==uid)return;currentKey=key;currentRows=snapshot.docs.slice(0,100).map(row=>{const data=row.data();return {...Object.fromEntries(section.fields.map(k=>[k,data[k]])),id:row.id};});
currentRows.sort((a,b)=>String(a.day??a.date??"").localeCompare(String(b.day??b.date??""))||String(a.time??"").localeCompare(String(b.time??"")));
for(const s of [...new Set(currentRows.map(d=>value(d.status??d.state??d.active)))].sort())state.add(new Option(s,s));
truncated=snapshot.size>100;filters.hidden=false;renderRows();}catch{if(run===generation)info.textContent="მონაცემები ვერ ჩაიტვირთა. გადაამოწმეთ წვდომა და კავშირი.";}}
panel.querySelectorAll("[data-section]").forEach(b=>b.addEventListener("click",()=>load(b.dataset.section)));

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
