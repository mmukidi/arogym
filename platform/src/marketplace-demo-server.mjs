/** LOCAL ONLY. Synthetic accounts, SQLite and a test event gateway. Not production auth, PostgreSQL or Stripe.
 * Hard-coded loopback binding and explicit opt-in; do not deploy or expose.
 */
import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { openMarketplaceStore, CONSENT_VERSION } from './marketplace-store.mjs';
import { createSyntheticGateway, TERMS_VERSION } from './commerce-reference.mjs';
import { openLocalIdentity, SYNTHETIC_LOCAL_OPERATOR } from './identity-local.mjs';

const personas={customer:'client', 'customer-b':'client-b',trainer:'coach','trainer-b':'coach-b',operator:'operator'};
const files=Object.fromEntries([['/','demo.html'],['/demo.css','demo.css'],['/demo.js','demo.js']].map(([p,f])=>[p,readFileSync(new URL('../demo/'+f,import.meta.url))]));
const types={'/':'text/html; charset=utf-8','/demo.css':'text/css; charset=utf-8','/demo.js':'text/javascript; charset=utf-8'};
const bad=(message,status=400)=>Object.assign(new Error(message),{status});
const id=()=>randomBytes(24).toString('hex');
const mediaType=(value)=>String(value||'').split(';')[0].trim().toLowerCase();
const allowedErrors=/^(?:Forbidden|Unauthenticated|Not found|Invalid |Current |Open relationship|Offer unavailable|Checkout already|Version conflict|Founding rate|Not due|Cannot cancel|Payment mismatch|Charge mismatch|Event ID|Dispute |Insufficient|Payout reference|Expired credential|Slug unavailable|Payment event|Profile changes|Scope required|Email |Too many |Slot )/;
const authStatus={'Invalid email or password':401,'Email not verified':403,'Too many attempts':429,'Email already registered':400,'Invalid or expired token':400};
async function body(req){if(mediaType(req.headers['content-type'])!=='application/json')throw bad('JSON required',415);let s='';for await(const c of req){s+=c;if(Buffer.byteLength(s)>16384)throw bad('Payload too large',413);}let o;try{o=JSON.parse(s)}catch{throw bad('Invalid JSON')};if(!o||typeof o!=='object'||Array.isArray(o))throw bad('Invalid request');return o;}
function authCall(fn){try{return fn();}catch(e){if(e.status)throw e;throw bad(e.message,authStatus[e.message]||400);}}

export function createDemoServer({filename=':memory:',port=0,startAt='2026-12-16T12:00:00.000Z',allowDevPersonas=false,operators=[SYNTHETIC_LOCAL_OPERATOR],sessionTtlMs=6*60*60*1000,identityNow=()=>Date.now()}={}){
 let clock=startAt;const personaSessions=new Map();
 const identity=openLocalIdentity({filename,now:identityNow,sessionTtlMs,operators});
 const gateway=createSyntheticGateway(id(),{clock:()=>Date.parse(clock)});
 const store=openMarketplaceStore({filename,paidOnly:true,operatorSubjects:['operator',...identity.operatorSubjects()],now:()=>clock,verifyPaymentEvent:gateway.verify,verifySession:token=>{
   const persona=personaSessions.get(token);
   if(persona&&persona.expires>Date.now())return {verified:true,subject:persona.subject};
   return identity.verifySession(token);
 }});
 function send(res,status,data,type='application/json; charset=utf-8',extra={}){res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",...extra});res.end(type.startsWith('application/json')?JSON.stringify(data):data);}
 function cookie(req){return /(?:^|;\s*)arogym_demo=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie||'')?.[1];}
 function clearPrior(req){const prior=cookie(req);if(!prior)return;personaSessions.delete(prior);identity.logout(prior);}
 function cookieHeader(token,maxAge){return 'arogym_demo='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+maxAge;}
 function getSession(req){
  const token=cookie(req);if(!token)throw bad('Demo session required',401);
  const persona=personaSessions.get(token);
  if(persona){if(persona.expires<=Date.now())throw bad('Demo session required',401);const role=persona.persona.startsWith('customer')?'customer':persona.persona.startsWith('trainer')?'trainer':'operator';return {token,...persona,role,devPersona:true};}
  const session=identity.readSession(token);if(!session)throw bad('Demo session required',401);
  return {token,csrf:session.csrf,subject:session.subject,role:session.role,email:session.email,persona:null,devPersona:false};
 }
 function state(s){
  const who=store.myIdentity(s.token),relationships=store.myRelationships(s.token);
  const out={persona:s.persona||null,csrf:s.csrf,clock,identity:who,relationships,directory:store.directory(),offers:store.offers(),terms:TERMS_VERSION,consent:CONSENT_VERSION,
    auth:s.devPersona?{mode:'dev-persona',persona:s.persona,syntheticLocal:true,productionAuth:false}:{mode:'local-identity',email:s.email,role:s.role,syntheticLocal:true,productionAuth:false,storage:'sqlite-local-development-reference'},
    slots:{},consults:store.myConsults(s.token),availability:who.profile?store.availabilityFor(who.id):{timeZone:null,windows:[],dstSamples:[]}};
  for(const trainer of out.directory) out.slots[trainer.id]=store.openSlots(trainer.id);
  if(who.operator)out.queue=store.operatorQueue(s.token);
  if(who.profile){out.myOffers=store.myOffers(s.token);out.earnings=store.earnings(s.token);}
  return out;
 }
 function simEvent(s,b,type){
  if(!store.myIdentity(s.token).operator)throw bad('Forbidden',403);
  const invoice=store.operatorQueue(s.token).invoices.find(item=>item.id===b.invoice);if(!invoice)throw bad('Not found',404);
  const event={mode:'synthetic',id:randomUUID(),type,invoice:invoice.id,currency:invoice.currency,charge:'demo-charge-'+invoice.id,amount:type==='refund.succeeded'?b.amount:invoice.amount};
  if(type==='refund.succeeded')event.refund=randomUUID();
  if(type.startsWith('dispute.'))event.dispute=b.dispute||('demo-dispute-'+invoice.id);
  const raw=JSON.stringify(event);return store.paymentEvent(raw,gateway.sign(raw));
 }
 function directoryFilters(url){
  const filters={};
  for(const key of ['language','goal','format','timeZone','specialty','currency']){const value=url.searchParams.get(key);if(value)filters[key]=value;}
  if(url.searchParams.get('maxAmount'))filters.maxAmount=Number(url.searchParams.get('maxAmount'));
  if(url.searchParams.get('available')==='1')filters.available=true;
  return filters;
 }
 const server=http.createServer(async(req,res)=>{
  try {
    const actualPort=server.address().port,host=req.headers.host;
    if(!['127.0.0.1:'+actualPort,'localhost:'+actualPort].includes(host))throw bad('Loopback host required',403);
    const url=new URL(req.url,'http://'+host),p=url.pathname;
    if(req.method==='GET'&&Object.hasOwn(files,p))return send(res,200,files[p],types[p]);
    if(p==='/api/config'&&req.method==='GET')return send(res,200,{syntheticLocal:true,productionAuth:false,storage:'sqlite-local-development-reference',commerce:'synthetic-simulator',devPersonas:!!allowDevPersonas,operatorEmail:SYNTHETIC_LOCAL_OPERATOR.email});
    if(p==='/api/state'&&req.method==='GET')return send(res,200,state(getSession(req)));
    if(p==='/api/workspace'&&req.method==='GET'){const s=getSession(req);return send(res,200,store.workspace(s.token,url.searchParams.get('relationship')));}
    if(p==='/api/billing'&&req.method==='GET'){const s=getSession(req);return send(res,200,store.billing(s.token,url.searchParams.get('subscription')));}
    if(p==='/api/directory'&&req.method==='GET'){getSession(req);return send(res,200,store.directory(directoryFilters(url)));}
    if(req.method!=='POST'||!p.startsWith('/api/'))throw bad('Not found',404);
    if(req.headers.origin!=='http://'+host||req.headers['x-arogym-demo']!=='1')throw bad('Same-origin demo request required',403);
    const b=await body(req);
    if(p==='/api/session'){
      if(!allowDevPersonas)throw bad('Forbidden',403);
      if(!Object.hasOwn(personas,b.persona))throw bad('Invalid demo persona');
      clearPrior(req);
      for(const [k,v] of personaSessions)if(v.expires<=Date.now())personaSessions.delete(k);
      if(personaSessions.size>=1000)throw bad('Demo session capacity reached',429);
      const token=id(),s={persona:b.persona,subject:personas[b.persona],csrf:id(),expires:Date.now()+21600000};personaSessions.set(token,s);
      return send(res,200,state({token,...s,role:b.persona.startsWith('customer')?'customer':b.persona.startsWith('trainer')?'trainer':'operator',devPersona:true}),'application/json; charset=utf-8',{'Set-Cookie':cookieHeader(token,21600)});
    }
    if(p==='/api/signup')return send(res,200,{result:authCall(()=>identity.signup(b)),syntheticLocal:true});
    if(p==='/api/resend-verification')return send(res,200,authCall(()=>identity.resendVerification(b)));
    if(p==='/api/verify-email')return send(res,200,authCall(()=>identity.verifyEmail(b)));
    if(p==='/api/request-reset')return send(res,200,authCall(()=>identity.requestReset(b)));
    if(p==='/api/reset-password')return send(res,200,authCall(()=>identity.resetPassword(b)));
    if(p==='/api/login'){
      const session=authCall(()=>identity.login(b));clearPrior(req);
      return send(res,200,state({token:session.token,csrf:session.csrf,role:session.role,email:session.email,persona:null,devPersona:false}),'application/json; charset=utf-8',{'Set-Cookie':cookieHeader(session.token,Math.floor(sessionTtlMs/1000))});
    }
    const s=getSession(req),a=s.token;if(req.headers['x-demo-csrf']!==s.csrf)throw bad('Invalid session CSRF token',403);
    if(p==='/api/logout'||p==='/api/logout-everywhere'){
      if(s.devPersona)personaSessions.delete(s.token);
      else if(p==='/api/logout-everywhere')identity.logoutEverywhere(s.token);else identity.logout(s.token);
      return send(res,200,{ok:true,syntheticLocal:true},'application/json; charset=utf-8',{'Set-Cookie':'arogym_demo=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'});
    }
    let result;
    const trainerRole=s.devPersona?['trainer','trainer-b'].includes(s.persona):s.role==='trainer';
    switch(p){
      case '/api/submit-profile':if(!trainerRole)throw bad('Forbidden',403);result=store.submitProfile(a,b);if(b.country&&b.payoutCurrency)result.settlement=store.setSettlement(a,{country:b.country,currency:b.payoutCurrency});break;
      case '/api/approve':result=store.reviewTrainer(a,b.trainer,'approved',{expires:b.expires||new Date(Date.parse(clock)+365*86400000).toISOString(),evidence:b.evidence||'synthetic-demo-only',scopes:Array.isArray(b.scopes)&&b.scopes.length?b.scopes:['general-nutrition','general-supplement-education']});break;
      case '/api/decline-trainer':result=store.reviewTrainer(a,b.trainer,'declined');break;
      case '/api/suspend-trainer':result=store.reviewTrainer(a,b.trainer,'suspended');break;
      case '/api/reinstate':result=store.reviewTrainer(a,b.trainer,'approved',{expires:b.expires||new Date(Date.parse(clock)+365*86400000).toISOString(),evidence:b.evidence,scopes:Array.isArray(b.scopes)&&b.scopes.length?b.scopes:['general-nutrition','general-supplement-education']});break;
      case '/api/founding':result=store.activateFounding(a,b.trainer);break;
      case '/api/settlement':result=store.setSettlement(a,{country:b.country,currency:b.currency||b.payoutCurrency});break;
      case '/api/offer':result=store.publishOffer(a,b);break;
      case '/api/archive':result=store.archiveOffer(a,b.id,b.version);break;
      case '/api/request':result=store.request(a,b.trainer,b.consent);break;
      case '/api/transition':result=store.transition(a,b.relationship,b.event);break;
      case '/api/checkout':result=store.checkout(a,b);break;
      case '/api/reissue':{const bill=store.billing(a,b.subscription);result=store.checkout(a,{relationship:bill.subscription.relationship,offer:bill.subscription.offer.id,offerVersion:bill.subscription.offer.version,terms:TERMS_VERSION});break;}
      case '/api/test-pay':result=simEvent(s,b,'payment.succeeded');break;
      case '/api/test-refund':result=simEvent(s,b,'refund.succeeded');break;
      case '/api/test-dispute':if(!['dispute.opened','dispute.won','dispute.lost'].includes(b.type))throw bad('Invalid input');result=simEvent(s,b,b.type);break;
      case '/api/renew':result=store.renew(a,b.subscription);break;
      case '/api/cancel':result=store.cancel(a,b.subscription);break;
      case '/api/payout':result=store.simulatePayout(a,{...b,reference:'demo-payout-'+randomUUID()});break;
      case '/api/advance-clock':if(!store.myIdentity(a).operator)throw bad('Forbidden',403);clock=new Date(Date.parse(clock)+31*86400000).toISOString();result={clock};break;
      case '/api/publish':result=store.publish(a,b.relationship,{kind:b.kind,expectedVersion:b.expectedVersion,items:b.items});break;
      case '/api/log':result=store.log(a,b.relationship,b.kind,b);break;
      case '/api/availability':result=store.setAvailability(a,b);break;
      case '/api/book':result=store.requestConsult(a,b);break;
      case '/api/consult':result=store.transitionConsult(a,b.id,b.event);break;
      default:throw bad('Not found',404);
    }
    return send(res,200,{result,state:state(s)});
  }catch(e){const msg=String(e.message);send(res,e.status||(/^(Forbidden|Unauthenticated)/.test(msg)?403:allowedErrors.test(msg)?400:500),{error:e.status||allowedErrors.test(msg)?msg:'Unexpected demo error'});}
 });
 return {server,store,identity,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve('http://127.0.0.1:'+server.address().port));}),close:()=>new Promise(resolve=>server.close(()=>{try{store.close();}catch{/* already closed */}try{identity.close();}catch{/* already closed */}resolve();}))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.AROGYM_SYNTHETIC_DEMO!=='1')throw Error('Explicit AROGYM_SYNTHETIC_DEMO=1 required. Never expose this demo.');
 const app=createDemoServer({filename:process.env.AROGYM_DEMO_DB||':memory:',port:Number(process.env.PORT||8787),allowDevPersonas:process.env.AROGYM_DEMO_PERSONAS==='1'});
 console.log('Synthetic-only practice workspace at '+await app.listen());console.log('Local SQLite and synthetic identity only. No real identities, health information or money. Ctrl+C to stop.');
}
