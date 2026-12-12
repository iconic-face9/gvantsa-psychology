import {initializeApp} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {getMessaging,getToken,deleteToken,onMessage,isSupported} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";
const config={"apiKey":"AIzaSyBtth2IiYxDbjOtgylc5COf9f7DbMNxuV4","authDomain":"gvantsa-push-test.firebaseapp.com","projectId":"gvantsa-push-test","messagingSenderId":"932762990074","appId":"1:932762990074:web:7a4ea9b43228483f5fa043"};
const vapidKey="BLjKQHx3C6uIGbzA4yAuW5VybFnKLL33szr3dOwOmggtvUe4T1Jv-wSHlGTICxE_MJHY7ksFjaBF4Rr90SVYbtM";
const el=id=>document.getElementById(id);
const status=t=>el("status").textContent=t;
let messaging=null, unsub=null;
el("opt").onclick=async()=>{
 el("opt").disabled=true;
 try {
  if(!isSecureContext||!window.Notification||!navigator.serviceWorker) throw Error("unsupported");
  const permission=await Notification.requestPermission();
  if(permission!=="granted"){status("შეტყობინების ნებართვა არ გაიცა. შეამოწმე Chrome-ის საიტის პარამეტრები.");return;}
  if(!await isSupported()) throw Error("unsupported");
  const registration=await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  messaging ||= getMessaging(initializeApp(config));
  const token=await getToken(messaging,{vapidKey,serviceWorkerRegistration:registration});
  if(!token) throw Error("missing token");
  el("token").value=token;el("device").hidden=false;el("off").disabled=false;
  unsub?.();unsub=onMessage(messaging,()=>status("სატესტო შეტყობინება მოვიდა ✔"));
  status("მოწყობილობა მზადაა. Firebase-ის ტესტამდე გვერდი ფონზე გადაიტანე.");
 }catch(e){status(e.message==="unsupported"?"ამ ბრაუზერს Push არ აქვს. სცადე Android-ის Chrome.":"რეგისტრაცია ვერ დასრულდა. შეამოწმე ნებართვები და თავიდან სცადე.");}
 finally{el("opt").disabled=false;}
};
el("copy").onclick=async()=>{try{await navigator.clipboard.writeText(el("token").value);status("სატესტო კოდი დაკოპირდა.");}catch{el("token").focus();el("token").select();}};
el("off").onclick=async()=>{try{if(messaging&&!await deleteToken(messaging))throw Error();unsub?.();unsub=null;el("token").value="";el("device").hidden=true;el("off").disabled=true;status("ტესტი გამოირთო.");}catch{status("ტესტი ვერ გამოირთო. სცადე ისევ ან გამორთე ამ საიტის შეტყობინებები Chrome-ში.");}};
