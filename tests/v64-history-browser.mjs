import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:320,height:800},isMobile:true,hasTouch:true});
 let approved=true, reads=0, unexpected=0;
 const firebase='export const auth={currentUser:null}; export const db={}; export const app={}; export const ensureAppCheck=()=>{}; export const verifyAppCheck=async()=>true;';
 const authModule='export const browserSessionPersistence={}; export async function setPersistence(){} export async function signInWithEmailAndPassword(){} export function onAuthStateChanged(a,cb){const u={uid:"test-user",getIdTokenResult:async()=>({signInProvider:"password"})};a.currentUser=u;queueMicrotask(()=>cb(u));a.cb=cb;} export async function signOut(a){a.currentUser=null;await a.cb(null);}';
 const dashboard='export function clearDashboard(){document.getElementById("dashboard").hidden=true;} export function showDashboard(){document.getElementById("dashboard").hidden=false;}';
 const baseFS='export const collection=(db,name)=>({name});export const doc=(db,...parts)=>({parts});export const where=(...x)=>x;export const limit=n=>n;export const query=(c,...x)=>c;export async function getCountFromServer(){return {data:()=>({count:0})}} export async function getDocsFromServer(){return {docs:[],size:0,empty:true}} export async function runTransaction(){throw Error("writes forbidden in fixture")};';
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.origin==="http://127.0.0.1:8765"){
   if(u.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:firebase});
   if(u.pathname==="/dashboard.js")return route.fulfill({contentType:"text/javascript",body:dashboard});
   return route.continue();
  }
  if(u.origin==="https://www.gstatic.com"){
   if(u.pathname.endsWith("/firebase-auth.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:authModule});
   if(u.pathname.endsWith("/firebase-firestore.js")){
    const fs=baseFS+"export function onSnapshot(q,options,cb,err){globalThis.fixtureAlert=(ids,fromCache=false,hasPendingWrites=false)=>cb({size:ids.length,docs:ids.map(id=>({id})),metadata:{fromCache,hasPendingWrites}});globalThis.fixtureAlertError=()=>err(Error(\"fixture disconnect\"));return ()=>{globalThis.fixtureAlert=null;globalThis.fixtureAlertError=null;globalThis.fixtureUnsubs=(globalThis.fixtureUnsubs||0)+1;};}"+'export async function getDocFromServer(ref){if(ref.parts[0]==="admins")return {exists:()=>'+approved+'};if(ref.parts[0]==="historicalReports"){globalThis.fixtureReads=(globalThis.fixtureReads||0)+1;return {exists:()=>true,data:()=>({source:"owner_records",asOf:"2026-12-12",rateGel:10,counts:{"2026-07":1,"2026-08":2,"2026-09":3,"2026-10":4,"2026-11":5,"2026-12":6}})}}throw Error("unexpected doc");}';
    return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:fs});
   }
  }
  unexpected++;return route.abort();
 });
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const url="http://127.0.0.1:8765/admin.html";
 await page.addInitScript(()=>{
 window.AudioContext=class{state="running";currentTime=0;destination={};resume(){return Promise.resolve();}close(){this.state="closed";return Promise.resolve();}createOscillator(){return {frequency:{},connect(){},start(){globalThis.fixtureBeeps=(globalThis.fixtureBeeps||0)+1;},stop(){}};}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}};
 });
 await page.goto(url);
 await page.waitForFunction(()=>!document.getElementById("dashboard").hidden);
 await page.locator("#live-alert-toggle").click();
 await page.waitForFunction(()=>typeof globalThis.fixtureAlert==="function");
 await page.evaluate(()=>globalThis.fixtureAlert(["old"]));
 assert.equal(await page.evaluate(()=>globalThis.fixtureBeeps||0),0);
 await page.evaluate(()=>globalThis.fixtureAlert(["old","new"],true));
 assert.equal(await page.evaluate(()=>globalThis.fixtureBeeps||0),0);
 await page.evaluate(()=>globalThis.fixtureAlert(["old","new"]));
 assert.equal(await page.evaluate(()=>globalThis.fixtureBeeps||0),1);
 assert.equal(await page.locator("#live-alert-open").isVisible(),true);
 await page.evaluate(()=>globalThis.fixtureAlert(["old","new"]));
 assert.equal(await page.evaluate(()=>globalThis.fixtureBeeps||0),1);
 await page.locator("#live-alert-toggle").click();
 assert.equal(await page.evaluate(()=>globalThis.fixtureAlert),null);
 await page.locator("#live-alert-toggle").click();
 await page.waitForFunction(()=>typeof globalThis.fixtureAlert==="function");
 await page.evaluate(()=>globalThis.fixtureAlertError());
 assert.equal(await page.evaluate(()=>globalThis.fixtureAlert),null);
 await page.locator("#live-alert-toggle").click();
 await page.waitForFunction(()=>typeof globalThis.fixtureAlert==="function");
 await page.locator("#finance-open").click();
 await page.waitForFunction(()=>!document.getElementById("historical-body").hidden);
 assert.equal(await page.locator("#historical-count").textContent(),"21");
 assert.match(await page.locator("#historical-total").textContent(),/210/);
 assert.equal(await page.locator(".historical-month").count(),6);
 assert.equal(await page.locator(".historical-chart-row").count(),6);
 await page.locator("#historical-chart-count").click();
 assert.equal(await page.locator(".historical-chart-label strong").last().textContent(),"6");
 assert.equal(await page.locator("#historical-chart-count").getAttribute("aria-pressed"),"true");
 await page.locator("#historical-chart-amount").click();
 assert.match(await page.locator(".historical-chart-label strong").last().textContent(),/60/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator("#logout").click();
 assert.equal(await page.evaluate(()=>globalThis.fixtureAlert),null);
 assert.equal(await page.locator("#historical-body").isVisible(),false);
 assert.equal(await page.locator(".historical-month").count(),0);
 assert.equal(await page.locator(".historical-chart-row").count(),0);
 approved=false;
 await page.goto(url);
 await page.waitForFunction(()=>document.getElementById("status").textContent.includes("როლი არ აქვს"));
 assert.equal(await page.locator("#dashboard").isVisible(),false);
 assert.equal(await page.evaluate(()=>globalThis.fixtureReads||0),0);
 assert.deepEqual(errors,[]);
 assert.equal(unexpected,0);
 console.log("PASS: isolated historical report layout, chart toggle, logout clearing, non-admin UI gate");
}finally{await browser.close();}
