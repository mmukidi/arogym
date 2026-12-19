/** Server-only, SQLite reference for synthetic pilot development. NOT a deployed auth system.
 *  A verified-session adapter is required; no caller-provided roles are trusted.
 *  Do not expose this module directly to an HTTP client or use with real customer data.
 *  Goals match the public marketplace filters and do not use weight-loss wording.
 */
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { installCommerce } from './commerce-reference.mjs';
import { installScheduling } from './scheduling.mjs';

export const CONSENT_VERSION = 'pilot-v1';
const languages = ['Telugu','English','Hindi'];
const goals = ['Strength','General fitness','Mobility'];
const specialties = ['Strength','Mobility','General fitness','Sports conditioning'];
const formats = ['Home','Gym','Online'];
const scopes = ['general-nutrition','general-supplement-education'];
const fail = (message='Forbidden') => { throw new Error(message); };
const str = (value, max=2000) => typeof value==='string' && value.trim().length>0 && value.trim().length<=max ? value.trim() : fail('Invalid input');
const pick = (value, allowed) => allowed.includes(value) ? value : fail('Invalid input');
const picks = (value, allowed) => Array.isArray(value) && value.length>0 && value.length<=allowed.length && value.every(x=>allowed.includes(x)) ? [...new Set(value)] : fail('Invalid input');
const iso = (v) => typeof v==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v ? v : fail('Invalid timestamp');
const zone = (v) => { try { return new Intl.DateTimeFormat('en',{timeZone:str(v,80)}).resolvedOptions().timeZone; } catch { return fail('Invalid time zone'); } };
const decode = (v) => JSON.parse(v);
const encode = (v) => JSON.stringify(v);

export function openMarketplaceStore({filename=':memory:', verifySession, operatorSubjects=[], verifyPaymentEvent, paidOnly=false, now=()=>new Date().toISOString(), feeSchedule}={}) {
  if(typeof verifySession!=='function') fail('Verified session adapter required');
  if(!Array.isArray(operatorSubjects)||!operatorSubjects.every(s=>typeof s==='string'&&s.length>0)) fail('Invalid operator configuration');
  const operators=new Set(operatorSubjects); // server configuration only, never an input field
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS account(id TEXT PRIMARY KEY, subject TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS trainer(id TEXT PRIMARY KEY REFERENCES account(id), slug TEXT UNIQUE NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('draft','submitted','approved','suspended','declined')),
      profile TEXT NOT NULL, scopes TEXT NOT NULL DEFAULT '[]', expires TEXT, evidence TEXT);
    CREATE TABLE IF NOT EXISTS relationship(id TEXT PRIMARY KEY, client TEXT NOT NULL REFERENCES account(id),
      trainer TEXT NOT NULL REFERENCES trainer(id), state TEXT NOT NULL CHECK(state IN ('requested','accepted','active','suspended','ended','declined')),
      consent TEXT NOT NULL, consent_at TEXT NOT NULL, CHECK(client<>trainer));
    CREATE UNIQUE INDEX IF NOT EXISTS one_open_relationship ON relationship(client,trainer) WHERE state IN ('requested','accepted','active','suspended');
    CREATE TABLE IF NOT EXISTS plan(id TEXT PRIMARY KEY, relationship TEXT NOT NULL REFERENCES relationship(id),
      kind TEXT NOT NULL CHECK(kind IN ('workout','nutrition','supplement-education')), version INTEGER NOT NULL CHECK(version>0),
      author TEXT NOT NULL REFERENCES account(id), items TEXT NOT NULL, created TEXT NOT NULL, UNIQUE(relationship,kind,version));
    CREATE TABLE IF NOT EXISTS entry(id TEXT PRIMARY KEY, relationship TEXT NOT NULL REFERENCES relationship(id),
      author TEXT NOT NULL REFERENCES account(id), kind TEXT NOT NULL CHECK(kind IN ('message','workout','meal','meal-feedback','checkin')),
      parent TEXT REFERENCES entry(id), plan_id TEXT REFERENCES plan(id), body TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES account(id), action TEXT NOT NULL, target TEXT NOT NULL, created TEXT NOT NULL);
  `);
  const get=(sql,...args)=>db.prepare(sql).get(...args);
  const all=(sql,...args)=>db.prepare(sql).all(...args);
  const run=(sql,...args)=>db.prepare(sql).run(...args);
  const time=()=>iso(now());
  const tx=(fn)=>{db.exec('BEGIN IMMEDIATE');try{const v=fn();db.exec('COMMIT');return v;}catch(e){db.exec('ROLLBACK');throw e;}};
  function actor(token){
    // Adapter must validate signature, issuer, audience, expiry and revocation in the real server.
    const identity=verifySession(token);
    if(!identity || identity.verified!==true || typeof identity.subject!=='string' || !identity.subject.trim() || identity.subject.length>256) fail('Unauthenticated');
    const subject=identity.subject;
    run('INSERT INTO account(id,subject) VALUES(?,?) ON CONFLICT(subject) DO NOTHING',randomUUID(),subject);
    const row=get('SELECT id FROM account WHERE subject=?',subject);
    return {id:row.id,operator:operators.has(subject)};
  }
  const audit=(a,action,target)=>run('INSERT INTO audit(id,actor,action,target,created) VALUES(?,?,?,?,?)',randomUUID(),a.id,action,target,time());
  const trainer=(id)=>get('SELECT * FROM trainer WHERE id=?',id);
  const eligible=(t)=>!!t && t.state==='approved' && !!t.expires && t.expires>time();
  const requireOperator=(a)=>{if(!a.operator)fail();};
  const readRel=(id)=>get('SELECT * FROM relationship WHERE id=?',str(id,80))||fail('Not found');
  const isParticipant=(a,r)=>a.id===r.client||a.id===r.trainer;
  const active=(a,id,role)=>{const r=readRel(id);if(!isParticipant(a,r)||r.state!=='active'||!eligible(trainer(r.trainer))||(paidOnly&&!commerce.byRel(r.id))||!commerce.canAccess(r)||(role&&r[role]!==a.id))fail();return r;};
  const commerce=installCommerce({db,get,all,run,tx,time,actor,audit,trainer,eligible,requireOperator,readRel,isParticipant,consentVersion:CONSENT_VERSION,verifyPaymentEvent,feeSchedule});
  const scheduling=installScheduling({db,get,all,run,tx,time,actor,trainer,eligible,audit,zone,iso,fail});
  const profile=(data)=>{
    if(!data||typeof data!=='object'||Array.isArray(data))fail('Invalid profile');
    for(const key of ['credentialFile','idDocument','photoId','phi','diagnosis','dateOfBirth','ssn']) if(Object.hasOwn(data,key)) fail('Invalid input');
    const out={name:str(data.name,100),bio:str(data.bio,700),languages:picks(data.languages,languages),goals:picks(data.goals,goals),formats:picks(data.formats,formats),timeZone:zone(data.timeZone)};
    if(data.specialties!==undefined) out.specialties=picks(data.specialties,specialties);
    if(data.credentialReference!==undefined) out.credentialReference=str(data.credentialReference,200);
    if(data.startingRate!==undefined){
      const rate=data.startingRate;
      if(!rate||typeof rate!=='object'||Array.isArray(rate)) fail('Invalid amount');
      const currency=['USD','INR'].includes(rate.currency)?rate.currency:fail('Invalid input');
      const amount=Number.isSafeInteger(rate.amount)&&rate.amount>0&&rate.amount<=10000000?rate.amount:fail('Invalid amount');
      out.startingRate={currency,amount};
    }
    return out;
  };
  const publicTrainer=(t)=>{const p=decode(t.profile);delete p.credentialReference;return {id:t.id,slug:t.slug,...p,verification:'approved',scopes:decode(t.scopes)};};
  const rateMatches=(rate,currency,max)=>!!rate&&(!currency||rate.currency===currency)&&(max===null||rate.amount<=max);
  const append=(a,r,kind,body,parent=null,planId=null)=>{const id=randomUUID();run('INSERT INTO entry(id,relationship,author,kind,parent,plan_id,body,created) VALUES(?,?,?,?,?,?,?,?)',id,r.id,a.id,kind,parent,planId,encode(body),time());return id;};
  function submitProfile(token,data){return tx(()=>{const a=actor(token);const old=trainer(a.id);if(old&&!['draft','declined','submitted'].includes(old.state))fail('Profile changes require operator review');const slug=str(data?.slug,60);if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))fail('Invalid slug');const p=profile(data);if(get('SELECT id FROM trainer WHERE slug=? AND id<>?',slug,a.id))fail('Slug unavailable');run(`INSERT INTO trainer(id,slug,state,profile) VALUES(?,?,'submitted',?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,state='submitted',profile=excluded.profile,scopes='[]',expires=NULL,evidence=NULL`,a.id,slug,encode(p));audit(a,'trainer.submit',a.id);return {id:a.id,state:'submitted'};});}
  function reviewTrainer(token,id,decision,details={}){return tx(()=>{const a=actor(token);requireOperator(a);const t=trainer(str(id,80))||fail('Not found');if(a.id===t.id)fail('Self-review forbidden');const transitions={submitted:['approved','declined'],approved:['suspended'],suspended:['approved','declined']};if(!transitions[t.state]?.includes(decision))fail('Invalid transition');let expires=null,evidence=null,s=[];if(decision==='approved'){expires=iso(details.expires);if(expires<=time())fail('Expired credential');evidence=str(details.evidence,200);s=details.scopes?.length?picks(details.scopes,scopes):[];}run('UPDATE trainer SET state=?,expires=?,evidence=?,scopes=? WHERE id=?',decision,expires,evidence,encode(s),id);if(decision==='suspended')run("UPDATE relationship SET state='suspended' WHERE trainer=? AND state='active'",id);audit(a,'trainer.'+decision,id);return {id,state:decision};});}
  function directory(filters={}){
    const q={language:filters.language?pick(filters.language,languages):null,goal:filters.goal?pick(filters.goal,goals):null,format:filters.format?pick(filters.format,formats):null,timeZone:filters.timeZone?zone(filters.timeZone):null,specialty:filters.specialty?pick(filters.specialty,specialties):null};
    let rows=all("SELECT * FROM trainer WHERE state='approved' AND expires>? ORDER BY slug",time()).map(publicTrainer).filter(t=>(!q.language||t.languages.includes(q.language))&&(!q.goal||t.goals.includes(q.goal))&&(!q.format||t.formats.includes(q.format))&&(!q.timeZone||t.timeZone===q.timeZone)&&(!q.specialty||(t.specialties||[]).includes(q.specialty)));
    if(filters.available===true){const ids=new Set(scheduling.trainerIdsWithOpenSlots());rows=rows.filter(t=>ids.has(t.id));}
    if(filters.maxAmount!==undefined||filters.currency){
      const currency=filters.currency?pick(filters.currency,['USD','INR']):null;
      const max=filters.maxAmount===undefined?null:(Number.isSafeInteger(filters.maxAmount)&&filters.maxAmount>0&&filters.maxAmount<=10000000?filters.maxAmount:fail('Invalid amount'));
      const priced=new Set(commerce.offers({...(currency?{currency}:{}),...(max?{maxAmount:max}:{})}).map(o=>o.trainer));
      rows=rows.filter(t=>priced.has(t.id)||rateMatches(t.startingRate,currency,max));
    }
    return rows;
  }
  function request(token,trainerId,consent){return tx(()=>{const a=actor(token);if(consent!==CONSENT_VERSION)fail('Current consent required');const t=trainer(str(trainerId,80));if(!eligible(t)||a.id===t.id)fail();if(get("SELECT id FROM relationship WHERE client=? AND trainer=? AND state IN ('requested','accepted','active','suspended')",a.id,t.id))fail('Open relationship exists');const id=randomUUID();run("INSERT INTO relationship(id,client,trainer,state,consent,consent_at) VALUES(?,?,?,'requested',?,?)",id,a.id,t.id,consent,time());audit(a,'relationship.request',id);return {id,state:'requested'};});}
  function transition(token,id,event){return tx(()=>{const a=actor(token),r=readRel(id),t=trainer(r.trainer);let next;switch(event){case 'accept':case 'decline':if(r.state!=='requested'||r.trainer!==a.id||!eligible(t))fail();next=event==='accept'?'accepted':'declined';break;case 'activate':if(paidOnly||commerce.byRel(r.id)||r.state!=='accepted'||!a.operator||!eligible(t)||r.consent!==CONSENT_VERSION)fail();next='active';break;case 'suspend':if(r.state!=='active'||(!isParticipant(a,r)&&!a.operator))fail();next='suspended';break;case 'resume':if((paidOnly&&!commerce.byRel(r.id))||!commerce.canAccess(r)||r.state!=='suspended'||!a.operator||!eligible(t)||r.consent!==CONSENT_VERSION)fail();next='active';break;case 'end':if(!['requested','accepted','active','suspended'].includes(r.state)||(!isParticipant(a,r)&&!a.operator))fail();next='ended';commerce.endRelationship(r);break;default:fail('Invalid transition');}run('UPDATE relationship SET state=? WHERE id=?',next,id);audit(a,'relationship.'+event,id);return {id,state:next};});}
  function publish(token,id,{kind,expectedVersion,items}={}){return tx(()=>{const a=actor(token),r=active(a,id,'trainer');pick(kind,['workout','nutrition','supplement-education']);const required=kind==='nutrition'?'general-nutrition':kind==='supplement-education'?'general-supplement-education':null;if(required&&!decode(trainer(a.id).scopes).includes(required))fail('Scope required');if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0||!Array.isArray(items)||items.length<1||items.length>100)fail('Invalid plan');const clean=items.map(v=>str(v));const previous=get('SELECT max(version) AS version FROM plan WHERE relationship=? AND kind=?',id,kind).version||0;if(previous!==expectedVersion)fail('Version conflict');const pid=randomUUID(),version=previous+1;run('INSERT INTO plan(id,relationship,kind,version,author,items,created) VALUES(?,?,?,?,?,?,?)',pid,id,kind,version,a.id,encode(clean),time());audit(a,'plan.publish',pid);return {id:pid,version,kind};});}
  function log(token,id,kind,data={}){return tx(()=>{const a=actor(token);pick(kind,['message','workout','meal','checkin','meal-feedback']);const role=kind==='message'?null:kind==='meal-feedback'?'trainer':'client';const r=active(a,id,role);let parent=null,planId=null;const body={text:str(data.text,4000)};if(kind==='workout'){planId=str(data.planId,80);const p=get('SELECT id FROM plan WHERE id=? AND relationship=? AND kind=?',planId,id,'workout');if(!p)fail('Invalid workout plan');}if(kind==='meal-feedback'){parent=str(data.mealId,80);if(!get('SELECT id FROM entry WHERE id=? AND relationship=? AND kind=?',parent,id,'meal'))fail('Invalid meal');}return {id:append(a,r,kind,body,parent,planId)};});}
  function workspace(token,id){const a=actor(token),r=readRel(id);if(a.id===r.client){if(!['active','suspended','ended'].includes(r.state))fail();}else if(a.id!==r.trainer||r.state!=='active'||!eligible(trainer(r.trainer))||(paidOnly&&!commerce.byRel(r.id))||!commerce.canAccess(r))fail();return {id:r.id,state:commerce.effectiveState(r),plans:all('SELECT id,kind,version,items,created FROM plan WHERE relationship=? ORDER BY kind,version',id).map(x=>({...x,items:decode(x.items)})),entries:all('SELECT id,author,kind,parent,plan_id,body,created FROM entry WHERE relationship=? ORDER BY rowid',id).map(x=>({...x,body:decode(x.body)}))};}
  function myRelationships(token){const a=actor(token);return all('SELECT * FROM relationship WHERE client=? OR trainer=? ORDER BY rowid',a.id,a.id).map(r=>({id:r.id,client:r.client,trainer:r.trainer,state:commerce.effectiveState(r),subscription:commerce.commercialStatus(r)}));}
  function myIdentity(token){const a=actor(token),t=trainer(a.id);if(!t)return {id:a.id,operator:a.operator,profile:null};const p=decode(t.profile);return {id:a.id,operator:a.operator,profile:{id:t.id,state:t.state,slug:t.slug,...p,scopes:decode(t.scopes)}};}
  function operatorQueue(token){const a=actor(token);requireOperator(a);
    return {applications:all("SELECT t.id,t.state,t.profile,(EXISTS(SELECT 1 FROM founding_rate f WHERE f.trainer=t.id)) AS founding FROM trainer t ORDER BY t.rowid").map(t=>({id:t.id,state:t.state,name:decode(t.profile).name,founding:Number(t.founding)===1})),
      subscriptions:all("SELECT s.id,s.state,s.currency,s.amount,s.paid_until,r.trainer,r.id relationship FROM subscription s JOIN relationship r ON r.id=s.relationship ORDER BY s.rowid"),
      invoices:all("SELECT id,sub,currency,amount,status,refunded,period_end,expires FROM invoice ORDER BY rowid"),
      disputes:all("SELECT id,invoice,state,amount FROM dispute ORDER BY rowid"),
      balances:commerce.balances()};
  }
  const {canAccess,byRel,endRelationship,commercialStatus,effectiveState,...commercialAPI}=commerce;
  return Object.freeze({...commercialAPI,...scheduling,myIdentity,operatorQueue,submitProfile,reviewTrainer,directory,request,transition,publish,log,workspace,myRelationships,close:()=>db.close()});
}
