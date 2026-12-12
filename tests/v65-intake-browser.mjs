import { chromium } from "playwright";
import assert from "node:assert/strict";
const fs="const p={bookingEnabled:true,v32BookingEnabled:true,contactEnabled:true,v33ContactEnabled:true,v66IntakeGate:true,v70WhatsAppBooking:true,v32PriceUnit:\"gel\",controller:\"TEST ONLY\",privacyEmail:\"privacy@example.invalid\",retention:{ka:\"Test\",en:\"Test\"}};\nconst service={name:{ka:\"ტესტი\",en:\"Fixture service\"},active:true,price:10,duration:50};\nconst date=\"2099-01-01\",startMs=Date.parse(date+\"T12:00:00+04:00\");\nconst slot={serviceId:\"fixture-service\",state:\"open\",ticket:\"fixture-ticket\",date,time:\"12:00\",duration:50,start:{toMillis:()=>startMs,toDate:()=>new Date(startMs)}};\nexport const collection=(db,name)=>({name}); export const doc=(db,...parts)=>({parts:db.name?[db.name,\"fixture-message\"]:parts}); export const where=(...v)=>v;export const limit=n=>n;export const query=(c,...v)=>c;export const getFirestore=()=>({});export const serverTimestamp=()=>({fixture:true});\nexport async function getDocsFromServer(q){const rows=q.name===\"services\"?[{id:\"fixture-service\",data:()=>service}]:[{id:\"fixture-slot\",data:()=>slot}];return {docs:rows,size:rows.length};}\nexport async function getDocFromServer(ref){const name=ref.parts[0],flags=globalThis.fixtureFlags||{};let data=name===\"public\"?{...p,...(flags.closed?{bookingEnabled:false,contactEnabled:false}:{})}:name===\"slots\"?{...slot,...(flags.taken?{state:\"taken\"}:{})}:name===\"services\"?{...service,price:flags.priceChanged?11:10}:null;return {exists:()=>!!data,data:()=>data};}\nexport function writeBatch(){const ops=[];return {set:(ref,value)=>ops.push({kind:\"set\",path:ref.parts.join(\"/\"),value}),update:(ref,value)=>ops.push({kind:\"update\",path:ref.parts.join(\"/\"),value}),commit:async()=>{if(globalThis.fixtureFlags?.reject)throw Error(\"fixture rejected\");globalThis.fixtureCommits=(globalThis.fixtureCommits||[]).concat([ops]);}}}";
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 let unexpected=0;
 const firebase='export const app={options:{}};export const db={};export const ensureAppCheck=()=>{};';
 const app='export const getApps=()=>[];export const initializeApp=(options,name)=>({name});';
 const auth='const auth={currentUser:null,authStateReady:async()=>{}};export const getAuth=()=>auth;export const browserLocalPersistence={};export const setPersistence=async()=>{};export async function signInAnonymously(){auth.currentUser={uid:"fixture-user",isAnonymous:true};return {user:auth.currentUser};}';
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.origin==="http://127.0.0.1:8765"){
   if(u.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:firebase});
   return route.continue();
  }
  if(u.origin==="https://www.gstatic.com"){
   const body=u.pathname.endsWith("/firebase-firestore.js")?fs:u.pathname.endsWith("/firebase-auth.js")?auth:u.pathname.endsWith("/firebase-app.js")?app:null;
   if(body)return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body});
  }
  unexpected++;return route.abort();
 });
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const base="http://127.0.0.1:8765";
 async function booking(flags={}){
  await page.goto(base+"/booking.html?lang=en");
  await page.locator("#request").waitFor({state:"visible"});
  await page.locator("#service").selectOption("fixture-service");
  assert.equal(await page.locator("#calendar-box").isVisible(),true);
  assert.equal(await page.locator('[data-date="2099-01-02"]').isDisabled(),true);
  await page.locator('[data-date="2099-01-01"]').click();
  await page.locator('[data-slot="fixture-slot"]').click();
  assert.equal(await page.locator("#slot").inputValue(),"fixture-slot");
  await page.locator("#name").fill("Fixture User");
  await page.locator("#phone").fill("+1 202 555 0123");
  await page.locator("#consent").check();
  await page.evaluate(f=>{globalThis.fixtureFlags=f;},flags);
  await page.locator("#submit").click();
 }
 await booking();
 await page.waitForFunction(()=>document.getElementById("status").textContent.includes("Request received"));
 assert.equal(await page.locator("#receipt").isVisible(),true);
 let commits=await page.evaluate(()=>globalThis.fixtureCommits);
 assert.equal(commits.length,1);
 assert.deepEqual(commits[0].map(o=>o.path),["bookings/fixture-ticket","slots/fixture-slot","intakeRate/fixture-user","intakeGate/booking"]);
 assert.equal(commits[0][0].value.status,"requested");
 assert.equal(commits[0][0].value.price,10);
 assert.equal(commits[0][0].value.phone,"+12025550123");assert.equal("email" in commits[0][0].value,false);
 assert.equal(commits[0][1].value.state,"taken");
 assert.equal(await page.locator("#request").isVisible(),false);
 for(const flags of [{priceChanged:true},{taken:true},{closed:true},{reject:true}]){
  await booking(flags);
  await page.waitForFunction(()=>document.getElementById("status").textContent.includes("could not be confirmed"));
  assert.equal(await page.locator("#receipt").isVisible(),false);
  assert.equal(await page.evaluate(()=>globalThis.fixtureCommits?.length||0),0);
 }
 await page.goto(base+"/contact.html?lang=en");
 await page.locator("#form").waitFor({state:"visible"});
 await page.locator("#name").fill("Fixture User");
 await page.locator("#email").fill("fixture@example.invalid");
 await page.locator("#message").fill("General test enquiry");
 await page.locator("#agree").check();
 await page.locator("#send").click();
 await page.waitForFunction(()=>document.getElementById("status").textContent==="Message received.");
 commits=await page.evaluate(()=>globalThis.fixtureCommits);
 assert.equal(commits.length,1);
 assert.deepEqual(commits[0].map(o=>o.path),["messages/fixture-message","intakeRate/fixture-user","intakeGate/message"]);
 assert.equal(commits[0][0].value.handled,false);
 assert.equal(await page.locator("#form").isVisible(),false);
 assert.deepEqual(errors,[]);assert.equal(unexpected,0);
 console.log("PASS: isolated booking/contact submissions and stale price, taken slot, disabled intake, rejected write");
}finally{await browser.close();}
