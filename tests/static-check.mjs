import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const files=['admin.html','index.html','booking.html','contact.html','dashboard.js','firebase.js'];
for(const path of files){
 const source=readFileSync(path,'utf8');
 const chunks=path.endsWith('.html')?[...source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]):[source];
 assert.ok(chunks.length,path+' has scripts');
 for(const code of chunks){
  const test=spawnSync(process.execPath,['--input-type=module','--check'],{input:code,encoding:'utf8'});
  assert.equal(test.status,0,path+': '+test.stderr);
 }
 if(path.endsWith('.html')){
  const ids=[...source.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,path+' duplicate IDs');
 }
 console.log('PASS syntax / structure:',path);
}
const booking=readFileSync('booking.html','utf8'),contact=readFileSync('contact.html','utf8');
assert.ok(booking.includes('p?.bookingEnabled===true&&p.v32BookingEnabled===true'));
assert.ok(contact.includes('p?.contactEnabled===true&&p.v33ContactEnabled===true'));
assert.ok(booking.includes('batch.update(doc(db,"slots",chosen.id),{state:"taken"})'));
assert.ok(booking.includes('await batch.commit()')&&contact.includes('await batch.commit()'));
console.log('PASS release-gate and atomic-write source checks (not runtime authorization tests)');
