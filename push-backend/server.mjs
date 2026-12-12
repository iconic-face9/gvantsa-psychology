import express from "express";
import {initializeApp,cert} from "firebase-admin/app";
import {getAuth} from "firebase-admin/auth";
import {getAppCheck} from "firebase-admin/app-check";
import {getFirestore,FieldValue,Timestamp} from "firebase-admin/firestore";
import {getMessaging} from "firebase-admin/messaging";
import {createHash} from "node:crypto";
const origin="https://gvantsa-psychology.onrender.com";
const appId="1:4610360188:web:387b4561b16ab9cb0b1af9";
const credentials=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||"{}");
if(credentials.project_id!=="gvantsa-psychology")throw Error("Missing or wrong Firebase server credential");
initializeApp({credential:cert(credentials),projectId:"gvantsa-psychology"});
const db=getFirestore(), app=express();
app.disable("x-powered-by");
app.get("/health",(_,res)=>res.json({ok:true}));
app.use((req,res,next)=>{
 if(req.get("Origin")!==origin)return res.status(403).json({ok:false});
 res.set({"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"Authorization, Content-Type, X-Firebase-AppCheck","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Vary":"Origin"});
 if(req.method==="OPTIONS")return res.sendStatus(204);
 next();
});
app.use(express.json({limit:"4kb"}));
const idOk=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const tokenOk=s=>typeof s==="string"&&s.length>=20&&s.length<=2048&&/^[A-Za-z0-9_:-]+$/.test(s);
const hash=s=>createHash("sha256").update(s).digest("hex");
async function verified(req,res,next){
 try{
 const bearer=req.get("Authorization")||"",attestation=req.get("X-Firebase-AppCheck")||"";
 if(!bearer.startsWith("Bearer ")||!attestation)return res.sendStatus(401);
 const [user,check]=await Promise.all([getAuth().verifyIdToken(bearer.slice(7),true),getAppCheck().verifyToken(attestation)]);
 if(check.appId!==appId)return res.sendStatus(403);
 req.user=user;next();
 }catch{return res.sendStatus(401);}
}
async function admin(req,res,next){
 if(req.user.firebase?.sign_in_provider!=="password")return res.sendStatus(403);
 if(!(await db.collection("admins").doc(req.user.uid).get()).exists)return res.sendStatus(403);
 next();
}
app.post("/register",verified,admin,async(req,res)=>{
 const token=req.body?.token;if(!tokenOk(token))return res.sendStatus(400);
 const ref=db.collection("pushDevices").doc(hash(token));
 await db.runTransaction(async tx=>{
 const rows=await tx.get(db.collection("pushDevices").where("uid","==",req.user.uid).limit(11));
 if(rows.size>=10&&!rows.docs.some(d=>d.id===ref.id))throw Error("device-limit");
 tx.set(ref,{uid:req.user.uid,token,updatedAt:FieldValue.serverTimestamp()});
 });
 res.json({ok:true});
});
app.post("/unregister",verified,admin,async(req,res)=>{
 const token=req.body?.token;if(!tokenOk(token))return res.sendStatus(400);
 const ref=db.collection("pushDevices").doc(hash(token));
 await db.runTransaction(async tx=>{const s=await tx.get(ref);if(s.exists&&s.data().uid===req.user.uid)tx.delete(ref);});
 res.json({ok:true});
});
app.post("/notify-booking",verified,async(req,res)=>{
 if(req.user.firebase?.sign_in_provider!=="anonymous"||!idOk(req.body?.bookingId))return res.sendStatus(403);
 const ref=db.collection("bookings").doc(req.body.bookingId),claim=db.collection("pushClaims").doc(ref.id);
 const accepted=await db.runTransaction(async tx=>{
 const [booking,seen]=await Promise.all([tx.get(ref),tx.get(claim)]);
 const b=booking.data(),created=b?.createdAt?.toMillis?.();
 if(!booking.exists||b.uid!==req.user.uid||b.status!=="requested"||!Number.isFinite(created)||Date.now()-created>600000||created>Date.now()+10000)return false;
 if(seen.exists)return false;
 tx.create(claim,{at:FieldValue.serverTimestamp()});return true;
 });
 if(!accepted)return res.status(409).json({ok:false});
 const devices=await db.collection("pushDevices").limit(101).get();
 if(devices.size>100)return res.status(503).json({ok:false});
 const eligible=[];
 for(const d of devices.docs){const v=d.data();if(!idOk(v.uid)||!tokenOk(v.token)||!Number.isFinite(v.updatedAt?.toMillis?.())||Date.now()-v.updatedAt.toMillis()>30*86400000)continue;
 if((await db.collection("admins").doc(v.uid).get()).exists)eligible.push({ref:d.ref,token:v.token});}
 if(!eligible.length)return res.json({ok:true,accepted:0});
 const result=await getMessaging().sendEachForMulticast({tokens:eligible.map(d=>d.token),notification:{title:"GVANTSA PSYCHOLOGY",body:"ახალი მოთხოვნაა. შეამოწმეთ მართვის პანელი."},webpush:{headers:{TTL:"600"},fcmOptions:{link:origin+"/admin.html"}}});
 for(let i=0;i<result.responses.length;i++){const code=result.responses[i].error?.code;if(code==="messaging/registration-token-not-registered"||code==="messaging/invalid-registration-token")await eligible[i].ref.delete();}
 res.json({ok:true,accepted:result.successCount});
});
app.use((err,req,res,next)=>{console.error("Push request failed");if(!res.headersSent)res.status(503).json({ok:false});});
app.listen(Number(process.env.PORT)||10000,"0.0.0.0");
