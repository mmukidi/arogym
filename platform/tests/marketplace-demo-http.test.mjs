import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import { createDemoServer } from '../src/marketplace-demo-server.mjs';
async function setup(t){const app=createDemoServer({allowDevPersonas:true});const origin=await app.listen();t.after(()=>app.close());
 function browser(){let cookie='',csrf='';async function call(path,data,extra={}){const h={...(cookie?{cookie}:{}),...(data!==undefined?{'content-type':'application/json',origin,'x-arogym-demo':'1','x-demo-csrf':csrf}:{}),...extra};const r=await fetch(origin+path,{method:data===undefined?'GET':'POST',headers:h,...(data===undefined?{}:{body:JSON.stringify(data)})});const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];const json=r.headers.get('content-type')?.includes('application/json')?await r.json():await r.text();if(path==='/api/session'&&r.ok)csrf=json.csrf;return {status:r.status,json,headers:r.headers};}
 return {call,login:role=>call('/api/session',{persona:role}),async ok(path,b){const r=await call(path,b);assert.equal(r.status,200,JSON.stringify(r.json));return r.json;}}}
 return {origin,browser};
}
test('loopback HTTP integration: profile approval → offer → accepted checkout → verified payment → both dashboards → renewal → payout → refund',async t=>{
 const {browser}=await setup(t),coach=browser(),client=browser(),ops=browser(),outsider=browser();
 await coach.login('trainer');await client.login('customer');await ops.login('operator');await outsider.login('customer-b');
 const profileBody={slug:'demo-coach',name:'Demo Trainer · Kiran',bio:'Synthetic profile for testing AROGYM workflows only.',languages:['Telugu','English'],goals:['Strength','General fitness'],formats:['Online','Home'],timeZone:'Asia/Kolkata'};
 const profile=(await coach.ok('/api/submit-profile',profileBody)).result;assert.equal(profile.state,'submitted');assert.equal((await coach.ok('/api/state')).identity.profile.name,profileBody.name);assert.equal((await client.ok('/api/state')).directory.length,0);
 await ops.ok('/api/approve',{trainer:profile.id});
 const founded=await ops.ok('/api/founding',{trainer:profile.id});assert.equal(founded.state.queue.applications.find(t=>t.id===profile.id).founding,true);
 const o=(await coach.ok('/api/offer',{name:'Sample Personal',kind:'personal',currency:'USD',amount:11900,inclusions:['Sample plan']})).result;
 assert.equal((await client.ok('/api/state')).offers[0].id,o.id);
 const rel=(await client.ok('/api/request',{trainer:profile.id,consent:'pilot-v1'})).result.id;
 assert.equal((await coach.ok('/api/state')).relationships[0].state,'requested');
 await coach.ok('/api/transition',{relationship:rel,event:'accept'});assert.equal((await client.ok('/api/state')).relationships[0].state,'accepted');
 const c=(await client.ok('/api/checkout',{relationship:rel,offer:o.id,offerVersion:o.version,terms:'synthetic-commerce-v1',amount:1,feeBps:700})).result;
 assert.equal(c.invoice.amount,11900);assert.equal(c.invoice.feeBps,1000);
 assert.equal((await coach.call('/api/test-pay',{invoice:c.invoice.id})).status,403);
 assert.equal((await ops.call('/api/transition',{relationship:rel,event:'activate'})).status,403);
 await ops.ok('/api/test-pay',{invoice:c.invoice.id});
 assert.equal((await coach.ok('/api/state')).relationships[0].state,'active');
 assert.equal((await client.ok('/api/state')).relationships[0].state,'active');
 assert.equal((await client.ok('/api/billing?subscription='+c.subscription.id)).invoices[0].status,'paid');
 assert.equal((await outsider.call('/api/billing?subscription='+c.subscription.id)).status,403);
 await coach.ok('/api/publish',{relationship:rel,kind:'workout',expectedVersion:0,items:['Sample movement']});
 await client.ok('/api/log',{relationship:rel,kind:'checkin',text:'Sample check-in'});
 assert.equal((await client.ok('/api/workspace?relationship='+rel)).plans[0].items[0],'Sample movement');
 assert.equal((await coach.ok('/api/workspace?relationship='+rel)).entries[0].body.text,'Sample check-in');
 assert.equal((await outsider.call('/api/workspace?relationship='+rel)).status,403);
 assert.equal((await ops.call('/api/workspace?relationship='+rel)).status,403);
 assert.equal((await coach.ok('/api/state')).earnings[0].available,10710);
 await ops.ok('/api/advance-clock',{});
 assert.equal((await coach.call('/api/workspace?relationship='+rel)).status,403);
 const renewal=(await ops.ok('/api/renew',{subscription:c.subscription.id})).result;await ops.ok('/api/test-pay',{invoice:renewal.id});
 assert.equal((await coach.ok('/api/state')).earnings[0].available,21420);
 await ops.ok('/api/payout',{trainer:profile.id,currency:'USD',amount:10710});
 assert.equal((await coach.ok('/api/state')).earnings[0].available,10710);
 await ops.ok('/api/test-refund',{invoice:renewal.id,amount:11900});
 assert.equal((await coach.ok('/api/state')).earnings[0].available,0);
 assert.equal((await coach.call('/api/workspace?relationship='+rel)).status,403);
 assert.equal((await client.ok('/api/workspace?relationship='+rel)).plans.length,1);
});
test('HTTP transport: no public private state; CSRF, wrong origin, forged persona, invalid body and unsafe host blocked',async t=>{
 const {browser,origin}=await setup(t),b=browser();
 const html=await b.call('/');assert.equal(html.status,200);assert.match(html.json,/Synthetic test workspace/);assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal(html.headers.get('cache-control'),'no-store');
 assert.equal((await b.call('/api/state')).status,401);
 assert.equal((await b.call('/api/session',{persona:'admin'})).status,400);
 const session=await b.login('customer');assert.match(session.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
 assert.equal((await b.call('/api/request',{trainer:'x',consent:'pilot-v1'},{'x-demo-csrf':'forged'})).status,403);
 assert.equal((await b.call('/api/request',{trainer:'x',consent:'pilot-v1'},{origin:'https://evil.example'})).status,403);
 assert.equal((await b.call('/api/request',{trainer:'x',consent:'pilot-v1'},{'content-type':'text/plain'})).status,415);
 assert.equal((await b.call('/api/request',{trainer:'x',consent:'pilot-v1'},{'content-type':'application/json; charset=utf-8'})).status,403);
 assert.equal((await b.call('/api/approve',{trainer:'x',operator:true})).status,403);
 const unsafe=await new Promise((resolve,reject)=>http.get(origin+'/',{headers:{host:'evil.example'}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject));assert.equal(unsafe,403);
 assert.equal((await b.call('/api/test-pay',{invoice:'x'})).status,403);
 assert.equal((await b.call('/demo.js')).status,200);
});
test('separate browser sessions and sign-in switch revoke previous local session',async t=>{
 const {browser}=await setup(t),a=browser(),b=browser();const aa=await a.login('customer'),bb=await b.login('customer-b');
 assert.notEqual(aa.json.identity.id,bb.json.identity.id);const prior=aa.headers.get('set-cookie').split(';')[0];await a.login('trainer');
 assert.equal((await a.call('/api/state',undefined,{cookie:prior})).status,401);
 assert.equal((await b.ok('/api/state')).persona,'customer-b');
});
