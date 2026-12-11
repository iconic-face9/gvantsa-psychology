import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 let slotError=false,externalWrites=0;
 const firebase='export const db={};';
 const firestore='export const collection=(db,name)=>({name}); export const doc=(db,...parts)=>({parts}); export const where=(...x)=>x; export const limit=n=>n; export const query=(col,...args)=>col; export async function getDocFromServer(){return {exists:()=>true,data:()=>({bookingEnabled:false,v32BookingEnabled:false,contactEnabled:false,v33ContactEnabled:false,v32PriceUnit:"gel",controller:"TEST CONTROLLER",privacyEmail:"privacy@example.invalid",retention:{ka:"სატესტო ტექსტი",en:"Test retention"}})}} export async function getDocsFromServer(q){if(q.name==="slots"&&'+String(false)+')throw Error("fixture");const docs=q.name==="services"?[{id:"fixture",data:()=>({name:{ka:"სატესტო მომსახურება",en:"Test service"},duration:50,price:75})}]:[];return {docs,size:docs.length};}';
 await context.route("**/*",async route=>{
  const u=new URL(route.request().url());
  if(u.origin==="http://127.0.0.1:8765"){
   if(u.pathname==="/firebase.js")return route.fulfill({contentType:"text/javascript",body:firebase});
   return route.continue();
  }
  if(u.origin==="https://www.gstatic.com"&&u.pathname.endsWith("/firebase-firestore.js"))return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:firestore.replace('&&false)',slotError?'&&true)':'&&false)')});
  externalWrites++;return route.abort();
 });
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const base="http://127.0.0.1:8765";
 await page.goto(base+"/index.html");
 await page.waitForFunction(()=>document.querySelector("#live-price")?.textContent.includes("75"));
 await page.waitForFunction(()=>document.querySelector("#privacy-live")?.textContent.includes("TEST CONTROLLER"));
 await page.locator("#lang").click();
 assert.equal(await page.locator("html").getAttribute("lang"),"en");
 await page.locator("#lang").click();
 await page.locator("#lang").click();
 assert.match(await page.locator('[data-i="bookingRequest"]').getAttribute("href"),/lang=en/);
 await page.goto(base+"/booking.html?lang=en");
 await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("not enabled"));
 assert.equal(await page.locator("#request").isVisible(),false);
 assert.equal(await page.locator("#receipt").isVisible(),false);
 await page.goto(base+"/contact.html?lang=en");
 await page.waitForFunction(()=>document.querySelector("#status")?.textContent.includes("not enabled"));
 assert.equal(await page.locator("#form").isVisible(),false);
 slotError=true;
 await page.goto(base+"/index.html");
 await page.waitForFunction(()=>document.querySelector("#availability-status")?.textContent.includes("ვერ ჩაიტვირთა"));
 assert.match(await page.locator("#live-price").textContent(),/75/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
 assert.equal(externalWrites,0,"No calls to unmocked external endpoints");
 console.log("PASS: mobile price, privacy, repeated language toggles, disabled booking/contact, schedule failure isolation");
}finally{await browser.close();}
