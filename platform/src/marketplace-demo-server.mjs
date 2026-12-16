/** LOCAL ONLY. Synthetic accounts/test event gateway, no real identity or PSP.
 * Hard-coded loopback binding and explicit opt-in; do not deploy/expose.
 */
import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { openMarketplaceStore, CONSENT_VERSION } from './marketplace-store.mjs';
import { createSyntheticGateway, TERMS_VERSION } from './commerce-reference.mjs';
const personas={customer:'client', 'customer-b':'client-b',trainer:'coach','trainer-b':'coach-b',operator:'operator'};
const files=Object.fromEntries([['/','demo.html'],['/demo.css','demo.css'],['/demo.js','demo.js']].map(([p,f])=>[p,readFileSync(new URL('../demo/'+f,import.meta.url))]));
const types={'/':'text/html; charset=utf-8','/demo.css':'text/css; charset=utf-8','/demo.js':'text/javascript; charset=utf-8'};
const bad=(message,status=400)=>Object.assign(new Error(message),{status});
const id=()=>randomBytes(24).toString('hex');
const allowedErrors=/^(?:Forbidden|Unauthenticated|Not found|Invalid |Current |Open relationship|Offer unavailable|Checkout already|Version conflict|Founding rate|Not due|Cannot cancel|Payment mismatch|Charge mismatch|Event ID|Dispute |Insufficient|Payout reference|Expired credential|Slug unavailable|Payment event|Profile changes|Scope required)/;
async function body(req){if(req.headers['content-type']!=='application/json')throw bad('JSON required',415);let s='';for await(const c of req){s+=c;if(Buffer.byteLength(s)>16384)throw bad('Payload too large',413);}let o;try{o=JSON.parse(s)}catch{throw bad('Invalid JSON')};if(!o||typeof o!=='object'||Array.isArray(o))throw bad('Invalid request');return o;}
export function createDemoServer({filename=':memory:',port=0,startAt='2026-12-16T12:00:00.000Z'}={}){
 let clock=startAt;const sessions=new Map(),gateway=createSyntheticGateway(id(),{clock:()=>Date.parse(clock)});
 const store=openMarketplaceStore({filename,paidOnly:true,operatorSubjects:['operator'],now:()=>clock,verifyPaymentEvent:gateway.verify,verifySession:token=>{const s=sessions.get(token);return s&&s.expires>Date.now()?{verified:true,subject:s.subject}:null;}});
 function send(res,status,data,type='application/json; charset=utf-8',extra={}){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",...extra});res.end(type.startsWith('application/json')?JSON.stringify(data):data);}
 function cookie(req){return /(?:^|;\s*)arogym_demo=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie||'')?.[1];}
 function getSession(req){const token=cookie(req),s=sessions.get(token);if(!s||s.expires<=Date.now())throw bad('Demo session required',401);return {token,...s};}
 function state(s){
  const identity=store.myIdentity(s.token),relationships=store.myRelationships(s.token),out={persona:s.persona,csrf:s.csrf,clock,identity,relationships,directory:store.directory(),offers:store.offers(),terms:TERMS_VERSION,consent:CONSENT_VERSION};
  if(identity.operator)out.queue=store.operatorQueue(s.token);
  if(identity.profile){out.myOffers=store.myOffers(s.token);out.earnings=store.earnings(s.token);}
  return out;
 }
 function profile(subject){return {slug:'demo-'+subject,name:subject==='coach'?'Demo Trainer · Kiran':'Demo Trainer · Priya',bio:'Synthetic profile for testing AROGYM workflows only.',languages:['Telugu','English'],goals:['Strength','General fitness'],formats:['Online','Home'],timeZone:'Asia/Kolkata'};}
 function simEvent(s,b,type){
  if(!store.myIdentity(s.token).operator)throw bad('Forbidden',403);
  const i=store.operatorQueue(s.token).invoices.find(i=>i.id===b.invoice);if(!i)throw bad('Not found',404);
  const e={mode:'synthetic',id:randomUUID(),type,invoice:i.id,currency:i.currency,charge:'demo-charge-'+i.id,amount:type==='refund.succeeded'?b.amount:i.amount};
  if(type==='refund.succeeded')e.refund=randomUUID();
  const raw=JSON.stringify(e);return store.paymentEvent(raw,gateway.sign(raw));
 }
 const server=http.createServer(async(req,res)=>{
  try {
    const actualPort=server.address().port,host=req.headers.host;
    if(!['127.0.0.1:'+actualPort,'localhost:'+actualPort].includes(host))throw bad('Loopback host required',403);
    const url=new URL(req.url,'http://'+host),p=url.pathname;
    if(req.method==='GET'&&Object.hasOwn(files,p))return send(res,200,files[p],types[p]);
    if(p==='/api/state'&&req.method==='GET'){return send(res,200,state(getSession(req)));}
    if(p==='/api/workspace'&&req.method==='GET'){const s=getSession(req);return send(res,200,store.workspace(s.token,url.searchParams.get('relationship')));}
    if(p==='/api/billing'&&req.method==='GET'){const s=getSession(req);return send(res,200,store.billing(s.token,url.searchParams.get('subscription')));}
    if(req.method!=='POST'||!p.startsWith('/api/'))throw bad('Not found',404);
    if(req.headers.origin!=='http://'+host||req.headers['x-arogym-demo']!=='1')throw bad('Same-origin demo request required',403);
    const b=await body(req);
    if(p==='/api/session'){
      if(!Object.hasOwn(personas,b.persona))throw bad('Invalid demo persona');
      const prior=cookie(req);if(prior)sessions.delete(prior);
      for(const [k,v] of sessions)if(v.expires<=Date.now())sessions.delete(k);
      if(sessions.size>=1000)throw bad('Demo session capacity reached',429);
      const token=id(),s={persona:b.persona,subject:personas[b.persona],csrf:id(),expires:Date.now()+21600000};sessions.set(token,s);
      return send(res,200,state({token,...s}),'application/json; charset=utf-8',{'Set-Cookie':'arogym_demo='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=21600'});
    }
    const s=getSession(req),a=s.token;if(req.headers['x-demo-csrf']!==s.csrf)throw bad('Invalid session CSRF token',403);
    let result;
    switch(p){
      case '/api/submit-profile':if(!['trainer','trainer-b'].includes(s.persona))throw bad('Forbidden',403);result=store.submitProfile(a,profile(s.subject));break;
      case '/api/approve':result=store.reviewTrainer(a,b.trainer,'approved',{expires:new Date(Date.parse(clock)+365*86400000).toISOString(),evidence:'synthetic-demo-only',scopes:['general-nutrition']});break;
      case '/api/founding':result=store.activateFounding(a,b.trainer);break;
      case '/api/offer':result=store.publishOffer(a,b);break;
      case '/api/archive':result=store.archiveOffer(a,b.id,b.version);break;
      case '/api/request':result=store.request(a,b.trainer,b.consent);break;
      case '/api/transition':result=store.transition(a,b.relationship,b.event);break;
      case '/api/checkout':result=store.checkout(a,b);break;
      case '/api/test-pay':result=simEvent(s,b,'payment.succeeded');break;
      case '/api/test-refund':result=simEvent(s,b,'refund.succeeded');break;
      case '/api/renew':result=store.renew(a,b.subscription);break;
      case '/api/cancel':result=store.cancel(a,b.subscription);break;
      case '/api/payout':result=store.simulatePayout(a,{...b,reference:'demo-payout-'+randomUUID()});break;
      case '/api/advance-clock':if(!store.myIdentity(a).operator)throw bad('Forbidden',403);const next=new Date(Date.parse(clock)+31*86400000).toISOString();clock=next;result={clock};break;
      case '/api/publish':result=store.publish(a,b.relationship,{kind:b.kind,expectedVersion:b.expectedVersion,items:b.items});break;
      case '/api/log':result=store.log(a,b.relationship,b.kind,b);break;
      default:throw bad('Not found',404);
    }
    return send(res,200,{result,state:state(s)});
  }catch(e){const msg=String(e.message);send(res,e.status||(/^(Forbidden|Unauthenticated)/.test(msg)?403:allowedErrors.test(msg)?400:500),{error:e.status||allowedErrors.test(msg)?msg:'Unexpected demo error'});}
 });
 return {server,store,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port));}),close:()=>new Promise(resolve=>server.close(()=>{store.close();resolve();}))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.AROGYM_SYNTHETIC_DEMO!=='1')throw Error('Explicit AROGYM_SYNTHETIC_DEMO=1 required. Never expose this demo.');
 const app=createDemoServer({filename:process.env.AROGYM_DEMO_DB||':memory:',port:Number(process.env.PORT||8787)});
 console.log('Synthetic-only practice workspace at '+await app.listen());console.log('No real identities, health information or money. Ctrl+C to stop.');
}
