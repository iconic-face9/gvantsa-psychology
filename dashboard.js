import { collection, getDocsFromServer, query, limit } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db } from "./firebase.js";
const panel=document.getElementById("dashboard");
const results=document.getElementById("dashboard-results");
const info=document.getElementById("dashboard-info");
const sections={bookings:{title:"ჯავშნები",fields:["day","time","status"],labels:["თარიღი","დრო","სტატუსი"]},services:{title:"მომსახურებები",fields:["name","duration","active"],labels:["დასახელება","ხანგრძლივობა","აქტიურია"]},slots:{title:"თავისუფალი საათები",fields:["date","time","state"],labels:["თარიღი","დრო","მდგომარეობა"]}};
let approvedUid=null,generation=0;
export function clearDashboard(){approvedUid=null;generation++;panel.hidden=true;results.replaceChildren();info.textContent="";}
export function showDashboard(uid){clearDashboard();if(auth.currentUser?.uid!==uid)return;approvedUid=uid;panel.hidden=false;}
function value(v){if(typeof v==="string"||typeof v==="number")return String(v);if(typeof v==="boolean")return v?"დიახ":"არა";if(v&&typeof v==="object"&&typeof v.ka==="string")return v.ka;return "—";}
async function load(key){if(!approvedUid||auth.currentUser?.uid!==approvedUid)return;const uid=approvedUid,run=++generation,section=sections[key];results.replaceChildren();info.textContent="იტვირთება…";try{const snapshot=await getDocsFromServer(query(collection(db,key),limit(100)));if(run!==generation||auth.currentUser?.uid!==uid||approvedUid!==uid)return;info.textContent=snapshot.empty?"ჩანაწერები არ არის.":section.title+" · ნაჩვენებია "+snapshot.size+" ჩანაწერი (მაქსიმუმ 100).";if(snapshot.empty)return;const table=document.createElement("table");const head=table.createTHead().insertRow();for(const label of section.labels){const th=document.createElement("th");th.scope="col";th.textContent=label;head.append(th);}const body=table.createTBody();for(const row of snapshot.docs){const data=row.data(),tr=body.insertRow();for(const field of section.fields){tr.insertCell().textContent=value(data[field]);}}results.append(table);}catch{if(run===generation)info.textContent="მონაცემები ვერ ჩაიტვირთა. გადაამოწმეთ წვდომა და კავშირი.";}}
panel.querySelectorAll("[data-section]").forEach(b=>b.addEventListener("click",()=>load(b.dataset.section)));
