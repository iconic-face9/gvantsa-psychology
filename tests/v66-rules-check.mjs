import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, writeBatch, serverTimestamp, Timestamp, collection, getDocs } from 'firebase/firestore';
const projectId='demo-gvantsa-v43';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8080','Must use local emulator');
const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8080,rules:readFileSync('tests/v66-intake-candidate.rules','utf8')}});
const names={ka:'Test service',en:'Test service'};
const profile={controller:'Test controller',privacyEmail:'test@example.invalid',retention:{ka:'Test',en:'Test'},bookingEnabled:true,contactEnabled:true,v32BookingEnabled:true,v33ContactEnabled:true,v66IntakeGate:true,v70WhatsAppBooking:true,v32PriceUnit:'gel'};
const dbA=env.authenticatedContext('test-a',{firebase:{sign_in_provider:'anonymous'}}).firestore();
const dbB=env.authenticatedContext('test-b',{firebase:{sign_in_provider:'anonymous'}}).firestore();
const admin=env.authenticatedContext('test-admin',{firebase:{sign_in_provider:'password'}}).firestore();
const stranger=env.authenticatedContext('test-stranger',{firebase:{sign_in_provider:'password'}}).firestore();
const guest=env.unauthenticatedContext().firestore();
async function seed(flags={}){
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
 const db=ctx.firestore(),batch=writeBatch(db);
 batch.set(doc(db,'public','profile'),{...profile,...flags});
 batch.set(doc(db,'admins','test-admin'),{provisioned:true});
 batch.set(doc(db,'services','test-service'),{name:names,price:75,duration:50,active:true});
 for(const [id,state] of [['a','open'],['b','open'],['closed','closed']])batch.set(doc(db,'slots',id),{date:'2099-01-01',time:'12:00',serviceId:'test-service',duration:50,start:Timestamp.fromDate(new Date('2099-01-01T08:00:00Z')),ticket:'ticket-'+id,state});
 batch.set(doc(db,'historicalReports','2026-h2'),{source:'synthetic fixture'});
 batch.set(doc(db,'messages','existing'),{uid:'test-b',handled:false});
 batch.set(doc(db,'payments','existing'),{amount:75,status:'received'});
 await batch.commit();
 });
}
function booking(db,uid,slot='a',override={},gate=true){
 const id='ticket-'+slot,batch=writeBatch(db);
 batch.set(doc(db,'bookings',id),{slotId:slot,day:'2099-01-01',time:'12:00',duration:50,serviceId:'test-service',serviceName:names,price:75,name:'Synthetic tester',phone:'+12025550123',language:'en',status:'requested',consent:'1.1',createdAt:serverTimestamp(),uid,...override});
 batch.update(doc(db,'slots',slot),{state:'taken'});
 batch.set(doc(db,'intakeRate',uid),{kind:'booking',record:id,at:serverTimestamp()});
 if(gate)batch.set(doc(db,'intakeGate','booking'),{uid,record:id,at:serverTimestamp()});
 return batch.commit();
}
function message(db,uid,id='test-message',override={},gate=true){
 const batch=writeBatch(db);
 batch.set(doc(db,'messages',id),{uid,name:'Synthetic tester',email:'test@example.invalid',message:'Synthetic test only',language:'en',handled:false,consent:'1.0',createdAt:serverTimestamp(),...override});
 batch.set(doc(db,'intakeRate',uid),{kind:'message',record:id,at:serverTimestamp()});
 if(gate)batch.set(doc(db,'intakeGate','message'),{uid,record:id,at:serverTimestamp()});
 return batch.commit();
}
async function check(name,fn){await fn();console.log('PASS:',name);}
try{
 await seed();
 await check('private access and admin role',async()=>{
 await assertSucceeds(getDoc(doc(guest,'public','profile')));
 await assertSucceeds(getDoc(doc(guest,'slots','a')));
 await assertFails(getDoc(doc(guest,'slots','closed')));
 for(const db of [dbA,stranger,guest]){
 await assertFails(getDoc(doc(db,'messages','existing')));
 await assertFails(getDoc(doc(db,'payments','existing')));
 await assertFails(getDoc(doc(db,'admins','test-admin')));
 await assertFails(updateDoc(doc(db,'public','profile'),{bookingEnabled:false}));
 }
 await assertSucceeds(getDoc(doc(admin,'messages','existing')));
 await assertSucceeds(getDoc(doc(admin,'payments','existing')));
 });
 await check('release flags enforced',async()=>{
 await seed({v32BookingEnabled:false,v33ContactEnabled:false});
 await assertFails(booking(dbA,'test-a'));
 await assertFails(message(dbA,'test-a'));
 });
 await check('valid booking and rate limit',async()=>{
 await seed();
 await assertSucceeds(booking(dbA,'test-a'));
 await assertFails(getDoc(doc(dbA,'bookings','ticket-a')));
 await assertSucceeds(getDoc(doc(admin,'bookings','ticket-a')));
 await assertFails(booking(dbA,'test-a','b'));
 await assertFails(message(dbA,'test-a'));
 });
 await check('invalid price, consent, closed slot and incomplete write',async()=>{
 await seed();
 await assertFails(booking(dbA,'test-a','a',{price:1}));
 await assertFails(booking(dbA,'test-a','a',{consent:'invalid'}));
 await assertFails(booking(dbA,'test-a','closed'));
 await assertFails(updateDoc(doc(dbA,'slots','a'),{state:'taken'}));
 });
 await check('two users racing for same slot',async()=>{
 await seed();
 const results=await Promise.allSettled([booking(dbA,'test-a'),booking(dbB,'test-b')]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const rejected=results.find(r=>r.status==='rejected');
 assert.equal(rejected.reason.code,'permission-denied');
 const slot=await getDoc(doc(admin,'slots','a'));
 assert.equal(slot.data().state,'taken');
 });
 await check('valid contact and repeat blocked',async()=>{
 await seed();
 await assertSucceeds(message(dbA,'test-a'));
 await assertFails(message(dbA,'test-a','repeat'));
 await assertFails(getDoc(doc(dbA,'messages','test-message')));
 await assertSucceeds(getDoc(doc(admin,'messages','test-message')));
 });
 await check('global throttle across identities, separate form gates',async()=>{
 await seed();
 await assertSucceeds(booking(dbA,'test-a'));
 await assertFails(booking(dbB,'test-b','b'));
 await assertSucceeds(message(dbB,'test-b'));
 await assertFails(message(env.authenticatedContext('test-c',{firebase:{sign_in_provider:'anonymous'}}).firestore(),'test-c','another'));
 });
 await check('legacy client without gate rejected, direct gate writes rejected',async()=>{
 await seed();
 await assertFails(booking(dbA,'test-a','a',{},false));
 await assertFails(message(dbB,'test-b','legacy',{},false));
 await assertFails(setDoc(doc(dbA,'intakeGate','booking'),{uid:'test-a',record:'fake',at:serverTimestamp()}));
 await assertFails(message(stranger,'test-stranger'));
 });
 await check('WhatsApp schema and release flag',async()=>{
 await seed();
 await assertFails(booking(dbA,'test-a','a',{phone:'123'}));
 await assertFails(booking(dbA,'test-a','a',{email:'test@example.invalid'}));
 await assertFails(booking(dbA,'test-a','a',{consent:'1.0'}));
 await seed({v70WhatsAppBooking:false});
 await assertFails(booking(dbA,'test-a'));
 });
 await check('release gate disabled',async()=>{
 await seed({v66IntakeGate:false});
 await assertFails(booking(dbA,'test-a'));
 await assertFails(message(dbB,'test-b'));
 });
 await check('gate opens again after cooldown',async()=>{
 await seed();
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'intakeGate','booking'),{uid:'old',record:'old',at:Timestamp.fromMillis(Date.now()-30000)}));
 await assertSucceeds(booking(dbB,'test-b','b'));
 });
 await check('historical document admin get only',async()=>{
 await seed();
 await assertSucceeds(getDoc(doc(admin,'historicalReports','2026-h2')));
 for(const db of [dbA,stranger,guest])await assertFails(getDoc(doc(db,'historicalReports','2026-h2')));
 await assertFails(getDocs(collection(admin,'historicalReports')));
 await assertFails(updateDoc(doc(admin,'historicalReports','2026-h2'),{source:'changed'}));
 });
} finally {await env.cleanup();}
