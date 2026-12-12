import {PUSH_BACKEND,VAPID_KEY,pushConfigured} from "./push-config.js";
export {pushConfigured};
const SDK="https://www.gstatic.com/firebasejs/13.4.0/";
async function call(path,body,user,check,keepalive=false){
 if(!pushConfigured)throw Error("not-configured");
 const {getToken}=await import(SDK+"firebase-app-check.js");
 const [id,attest]=await Promise.all([user.getIdToken(),getToken(check,false)]);
 const res=await fetch(PUSH_BACKEND+path,{method:"POST",mode:"cors",cache:"no-store",credentials:"omit",redirect:"error",keepalive,headers:{"Content-Type":"application/json","Authorization":"Bearer "+id,"X-Firebase-AppCheck":attest.token},body:JSON.stringify(body)});
 if(!res.ok)throw Error("push-request");
 return res.json();
}
export async function enableDevice(firebase,user){
 if(!pushConfigured||!window.Notification||!navigator.serviceWorker)throw Error("unsupported");
 // Ask only in direct response to the admin's button click.
 if(await Notification.requestPermission()!=="granted")throw Error("permission");
 const m=await import(SDK+"firebase-messaging.js");if(!await m.isSupported())throw Error("unsupported");
 const sw=await navigator.serviceWorker.register("/firebase-messaging-sw.js",{scope:"/firebase-cloud-messaging-push-scope/"});
 const messaging=m.getMessaging(firebase.app),token=await m.getToken(messaging,{vapidKey:VAPID_KEY,serviceWorkerRegistration:sw});
 if(!token)throw Error("token");
 try{await call("/register",{token},user,firebase.appCheck);}catch(e){await m.deleteToken(messaging).catch(()=>{});throw e;}
 return true;
}
export async function disableDevice(firebase,user){
 if(!pushConfigured)throw Error("not-configured");
 const m=await import(SDK+"firebase-messaging.js");
 if(!await m.isSupported())throw Error("unsupported");
 const registration=await navigator.serviceWorker.getRegistration("/firebase-cloud-messaging-push-scope/");
 if(!registration)return;
 const messaging=m.getMessaging(firebase.app);
 // If permission was revoked in the OS, deleteToken also invalidates the subscription.
 try{if(Notification.permission==="granted"){const token=await m.getToken(messaging,{vapidKey:VAPID_KEY,serviceWorkerRegistration:registration});if(token)await call("/unregister",{token},user,firebase.appCheck);}}
 finally{await m.deleteToken(messaging);}
}
export async function notifyBooking(bookingId,user,check){
 if(!pushConfigured)return;
 await call("/notify-booking",{bookingId},user,check,true);
}
