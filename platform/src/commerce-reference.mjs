/** Synthetic-only commerce reference. No card data, payment provider or real transfers.
 * Install on the SAME database/transaction as the coaching domain.
 * Processing, payout and FX fees default to zero so existing commission math is unchanged
 * until a caller sets feeSchedule. Dispute holds cover only the trainer share of the
 * disputed invoice, not unrelated payouts. Trainer country and payout currency are
 * copied onto invoices and ledger rows from trainer_settlement.
 */
import { randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
export const TERMS_VERSION = 'synthetic-commerce-v1';
export const STANDARD_BPS = 1500;
export const FOUNDING_BPS = 1000;
const DAY = 86400000;
const fail = (message = 'Forbidden') => { throw new Error(message); };
const text = (v,max=100) => typeof v==='string'&&v.trim()&&v.trim().length<=max?v.trim():fail('Invalid input');
const choice=(v,list)=>list.includes(v)?v:fail('Invalid input');
const money=(v,max=10000000)=>Number.isSafeInteger(v)&&v>0&&v<=max?v:fail('Invalid amount');
const bounded=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:fail('Invalid amount');
export const feeMinor=(amount,bps)=>Math.floor((amount*bps+5000)/10000);
export function nextMonth(iso) {
  const d=new Date(iso), day=d.getUTCDate();
  d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
  d.setUTCDate(Math.min(day,last));return d.toISOString();
}
/** Test gateway transport. Distinct from real PSP webhooks; HMAC binds timestamp and exact bytes. */
export function createSyntheticGateway(secret,{clock=()=>Date.now()}={}) {
  if(typeof secret!=='string'||secret.length<32)fail('Test gateway secret must be at least 32 characters');
  const digest=(ts,raw)=>createHmac('sha256',secret).update(ts+'.').update(raw).digest('hex');
  return Object.freeze({
    sign(raw){const ts=String(Math.floor(clock()/1000));return ts+'.'+digest(ts,raw);},
    verify(raw,signature){
      if(typeof raw!=='string'||Buffer.byteLength(raw)>16384||typeof signature!=='string')fail('Invalid gateway signature');
      const m=/^(\d{10})\.([a-f0-9]{64})$/.exec(signature);
      if(!m||Math.abs(Math.floor(clock()/1000)-Number(m[1]))>300||!timingSafeEqual(Buffer.from(m[2],'hex'),Buffer.from(digest(m[1],raw),'hex')))fail('Invalid gateway signature');
      let e;try{e=JSON.parse(raw);}catch{fail('Invalid event');}
      if(!e||e.mode!=='synthetic')fail('Invalid event mode');return e;
    }
  });
}
export function installCommerce({db,get,all,run,tx,time,actor,audit,trainer,eligible,requireOperator,readRel,isParticipant,consentVersion,verifyPaymentEvent,feeSchedule}={}) {
  const schedule={processingBps:bounded(feeSchedule?.processingBps??0,10000),fxBps:bounded(feeSchedule?.fxBps??0,10000),payoutFlat:bounded(feeSchedule?.payoutFlat??0,10000000)};
  db.exec(`CREATE TABLE IF NOT EXISTS founding_rate(trainer TEXT PRIMARY KEY REFERENCES trainer(id), start_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS trainer_settlement(trainer TEXT PRIMARY KEY REFERENCES trainer(id), country TEXT NOT NULL, currency TEXT NOT NULL CHECK(currency IN ('USD','INR')));
    CREATE TABLE IF NOT EXISTS offer(id TEXT PRIMARY KEY, trainer TEXT NOT NULL REFERENCES trainer(id), name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('group','personal','high-touch')), currency TEXT NOT NULL CHECK(currency IN ('USD','INR')), amount INTEGER NOT NULL CHECK(amount>0), inclusions TEXT NOT NULL, version INTEGER NOT NULL CHECK(version>0), active INTEGER NOT NULL CHECK(active IN (0,1)));
    CREATE TABLE IF NOT EXISTS subscription(id TEXT PRIMARY KEY, relationship TEXT UNIQUE NOT NULL REFERENCES relationship(id), offer TEXT NOT NULL REFERENCES offer(id), snapshot TEXT NOT NULL, currency TEXT NOT NULL CHECK(currency IN ('USD','INR')), amount INTEGER NOT NULL CHECK(amount>0), state TEXT NOT NULL CHECK(state IN ('pending','active','cancelled','ended','review')), paid_until TEXT, terms TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS invoice(id TEXT PRIMARY KEY, sub TEXT NOT NULL REFERENCES subscription(id), currency TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), fee_bps INTEGER NOT NULL CHECK(fee_bps IN (1000,1500)), fee INTEGER NOT NULL CHECK(fee>=0 AND fee<=amount), period_start TEXT NOT NULL, period_end TEXT NOT NULL, expires TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','paid','void')), charge TEXT UNIQUE, refunded INTEGER NOT NULL DEFAULT 0 CHECK(refunded>=0 AND refunded<=amount), processing_bps INTEGER NOT NULL DEFAULT 0 CHECK(processing_bps>=0 AND processing_bps<=10000), processing_fee INTEGER NOT NULL DEFAULT 0 CHECK(processing_fee>=0 AND processing_fee<=amount), fx_bps INTEGER NOT NULL DEFAULT 0 CHECK(fx_bps>=0 AND fx_bps<=10000), fx_fee INTEGER NOT NULL DEFAULT 0 CHECK(fx_fee>=0 AND fx_fee<=amount), payout_fee INTEGER NOT NULL DEFAULT 0 CHECK(payout_fee>=0), trainer_country TEXT, trainer_currency TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS one_pending_invoice ON invoice(sub) WHERE status='pending';
    CREATE TABLE IF NOT EXISTS gateway_event(id TEXT PRIMARY KEY, digest TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS refund(id TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES invoice(id), amount INTEGER NOT NULL CHECK(amount>0));
    CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY, trainer TEXT NOT NULL REFERENCES trainer(id), currency TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('payment','refund','payout')), ref TEXT NOT NULL, gross INTEGER NOT NULL, commission INTEGER NOT NULL, share INTEGER NOT NULL, created TEXT NOT NULL, processing_fee INTEGER NOT NULL DEFAULT 0, payout_fee INTEGER NOT NULL DEFAULT 0, fx_fee INTEGER NOT NULL DEFAULT 0, trainer_country TEXT, trainer_currency TEXT, UNIQUE(kind,ref));
    CREATE TABLE IF NOT EXISTS dispute(id TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES invoice(id), state TEXT NOT NULL CHECK(state IN ('open','won','lost')), amount INTEGER NOT NULL CHECK(amount>=0));
  `);
  const offerRow=id=>get('SELECT * FROM offer WHERE id=?',text(id))||fail('Not found');
  const subRow=id=>get('SELECT * FROM subscription WHERE id=?',text(id))||fail('Not found');
  const invoiceRow=id=>get('SELECT * FROM invoice WHERE id=?',text(id))||fail('Not found');
  const byRel=id=>get('SELECT * FROM subscription WHERE relationship=?',id);
  const canAccess=r=>{const s=byRel(r.id);return !s||(['active','cancelled'].includes(s.state)&&s.paid_until>time());};
  const owner=(a,r)=>{if(!isParticipant(a,r))fail();};
  const publicOffer=o=>({id:o.id,trainer:o.trainer,name:o.name,kind:o.kind,currency:o.currency,amount:o.amount,inclusions:JSON.parse(o.inclusions),version:o.version,active:!!o.active});
  const subView=s=>({id:s.id,relationship:s.relationship,offer:JSON.parse(s.snapshot),currency:s.currency,amount:s.amount,state:s.state,paidUntil:s.paid_until,terms:s.terms});
  const invView=i=>({id:i.id,subscription:i.sub,currency:i.currency,amount:i.amount,feeBps:i.fee_bps,fee:i.fee,processingBps:i.processing_bps,processingFee:i.processing_fee,fxBps:i.fx_bps,fxFee:i.fx_fee,payoutFee:i.payout_fee,trainerCountry:i.trainer_country,trainerCurrency:i.trainer_currency,periodStart:i.period_start,periodEnd:i.period_end,expires:i.expires,status:i.status,refunded:i.refunded});
  const settlementOf=id=>get('SELECT country,currency FROM trainer_settlement WHERE trainer=?',id)||{country:null,currency:null};
  function publishOffer(token,data={}) {return tx(()=>{
    const a=actor(token);if(!eligible(trainer(a.id)))fail();
    const name=text(data.name,80),kind=choice(data.kind,['group','personal','high-touch']),currency=choice(data.currency,['USD','INR']),amount=money(data.amount);
    if(!Array.isArray(data.inclusions)||data.inclusions.length<1||data.inclusions.length>8)fail('Invalid inclusions');
    const inclusions=JSON.stringify(data.inclusions.map(i=>text(i,160)));
    if(data.id){const old=offerRow(data.id);if(old.trainer!==a.id)fail();if(old.version!==data.expectedVersion)fail('Version conflict');run('UPDATE offer SET name=?,kind=?,currency=?,amount=?,inclusions=?,version=version+1,active=1 WHERE id=?',name,kind,currency,amount,inclusions,old.id);audit(a,'offer.update',old.id);return publicOffer(offerRow(old.id));}
    const id=randomUUID();run('INSERT INTO offer(id,trainer,name,kind,currency,amount,inclusions,version,active) VALUES(?,?,?,?,?,?,?,1,1)',id,a.id,name,kind,currency,amount,inclusions);audit(a,'offer.publish',id);return publicOffer(offerRow(id));
  });}
  function archiveOffer(token,id,version){return tx(()=>{const a=actor(token),o=offerRow(id);if(o.trainer!==a.id)fail();if(o.version!==version)fail('Version conflict');run('UPDATE offer SET active=0,version=version+1 WHERE id=?',id);audit(a,'offer.archive',id);return publicOffer(offerRow(id));});}
  function offers(filters={}) {const currency=filters.currency?choice(filters.currency,['USD','INR']):null;const max=filters.maxAmount===undefined?null:money(filters.maxAmount);return all("SELECT o.* FROM offer o JOIN trainer t ON t.id=o.trainer WHERE o.active=1 AND t.state='approved' AND t.expires>? ORDER BY o.name,o.id",time()).filter(o=>(!filters.trainer||o.trainer===filters.trainer)&&(!currency||o.currency===currency)&&(!max||o.amount<=max)).map(publicOffer);}
  function myOffers(token){const a=actor(token);return all('SELECT * FROM offer WHERE trainer=? ORDER BY rowid',a.id).map(publicOffer);}
  function activateFounding(token,id){return tx(()=>{const a=actor(token);requireOperator(a);if(a.id===id||!eligible(trainer(id)))fail();if(get('SELECT trainer FROM founding_rate WHERE trainer=?',id))fail('Founding rate already activated');const start=time();run('INSERT INTO founding_rate(trainer,start_at) VALUES(?,?)',id,start);audit(a,'founding.activate',id);return {trainer:id,start,ends:new Date(Date.parse(start)+90*DAY).toISOString()};});}
  function setSettlement(token,{country,currency}={}){return tx(()=>{const a=actor(token);if(!trainer(a.id))fail();const code=text(country,2);if(!/^[A-Z]{2}$/.test(code))fail('Invalid input');const cur=choice(currency,['USD','INR']);run('INSERT INTO trainer_settlement(trainer,country,currency) VALUES(?,?,?) ON CONFLICT(trainer) DO UPDATE SET country=excluded.country,currency=excluded.currency',a.id,code,cur);audit(a,'settlement.update',a.id);return {country:code,currency:cur};});}
  function rate(id,at){const f=get('SELECT start_at FROM founding_rate WHERE trainer=?',id);return f&&at>=f.start_at&&Date.parse(at)<Date.parse(f.start_at)+90*DAY?FOUNDING_BPS:STANDARD_BPS;}
  function makeInvoice(s,r){const now=time(),pending=get("SELECT * FROM invoice WHERE sub=? AND status='pending'",s.id);
    if(pending&&pending.expires>now)return invView(pending);
    if(pending)run("UPDATE invoice SET status='void' WHERE id=?",pending.id);
    const start=now,end=nextMonth(start),bps=rate(r.trainer,start),id=randomUUID();
    const settle=settlementOf(r.trainer),trainerCurrency=settle.currency||s.currency;
    const processingBps=schedule.processingBps,fxBps=trainerCurrency!==s.currency?schedule.fxBps:0;
    const commission=feeMinor(s.amount,bps),processingFee=feeMinor(s.amount,processingBps),fxFee=feeMinor(s.amount,fxBps);
    if(commission+processingFee+fxFee>s.amount)fail('Invalid amount');
    run(`INSERT INTO invoice(id,sub,currency,amount,fee_bps,fee,period_start,period_end,expires,status,processing_bps,processing_fee,fx_bps,fx_fee,payout_fee,trainer_country,trainer_currency) VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,0,?,?)`,id,s.id,s.currency,s.amount,bps,commission,start,end,new Date(Date.parse(start)+DAY).toISOString(),processingBps,processingFee,fxBps,fxFee,settle.country,trainerCurrency);
    return invView(invoiceRow(id));
  }
  function checkout(token,{relationship,offer:oid,offerVersion,terms}={}){return tx(()=>{
    const a=actor(token),r=readRel(relationship);if(a.id!==r.client||r.state!=='accepted'||r.consent!==consentVersion||!eligible(trainer(r.trainer)))fail();
    if(terms!==TERMS_VERSION)fail('Current commerce terms required');
    let s=byRel(r.id);
    if(s){if(s.state!=='pending'||s.offer!==oid||JSON.parse(s.snapshot).version!==offerVersion)fail('Checkout already exists');}
    else {const o=offerRow(oid);if(o.trainer!==r.trainer||!o.active||o.version!==offerVersion)fail('Offer unavailable or changed');const id=randomUUID();run("INSERT INTO subscription(id,relationship,offer,snapshot,currency,amount,state,terms) VALUES(?,?,?,?,?,?,'pending',?)",id,r.id,o.id,JSON.stringify(publicOffer(o)),o.currency,o.amount,terms);audit(a,'subscription.checkout',id);s=subRow(id);}
    return {subscription:subView(s),invoice:makeInvoice(s,r)};
  });}
  function renew(token,id){return tx(()=>{const a=actor(token),s=subRow(id),r=readRel(s.relationship);requireOperator(a);if(s.state!=='active'||r.state!=='active'||!eligible(trainer(r.trainer))||s.paid_until>time())fail('Not due or unavailable');return makeInvoice(s,r);});}
  function cancel(token,id){return tx(()=>{const a=actor(token),s=subRow(id),r=readRel(s.relationship);if(a.id!==r.client&&!a.operator)fail();if(!['pending','active'].includes(s.state))fail('Cannot cancel');const state=s.state==='pending'?'ended':'cancelled';run('UPDATE subscription SET state=? WHERE id=?',state,s.id);run("UPDATE invoice SET status='void' WHERE sub=? AND status='pending'",s.id);if(state==='ended')run("UPDATE relationship SET state='ended' WHERE id=? AND state IN ('active','suspended','accepted','requested')",r.id);audit(a,'subscription.cancel',s.id);return subView(subRow(id));});}
  function endRelationship(r){const s=byRel(r.id);if(s){run("UPDATE subscription SET state='ended' WHERE id=?",s.id);run("UPDATE invoice SET status='void' WHERE sub=? AND status='pending'",s.id);}}
  function closeRelationship(r){run("UPDATE relationship SET state='ended' WHERE id=? AND state IN ('active','suspended')",r.id);}
  function commercialStatus(r){const s=byRel(r.id);if(!s)return null;const pending=get("SELECT id,expires,status FROM invoice WHERE sub=? AND status='pending'",s.id);return {...subView(s),pendingInvoice:pending?{id:pending.id,expires:pending.expires,status:pending.status}:null};}
  function effectiveState(r){return r.state==='active'&&(!canAccess(r)||!eligible(trainer(r.trainer)))?'suspended':r.state;}
  function ledgerEntry(trainerId,currency,kind,ref,gross,commission,share,extras={}){const settle=settlementOf(trainerId);run('INSERT INTO ledger(id,trainer,currency,kind,ref,gross,commission,share,created,processing_fee,payout_fee,fx_fee,trainer_country,trainer_currency) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',randomUUID(),trainerId,currency,kind,ref,gross,commission,share,time(),extras.processingFee||0,extras.payoutFee||0,extras.fxFee||0,settle.country,settle.currency||currency);}
  const feeDelta=(bps,before,amount)=>feeMinor(before+amount,bps)-feeMinor(before,bps);
  function applyRefund(i,r,refundId,amount){
    money(amount);if(i.status!=='paid'||i.refunded+amount>i.amount||get('SELECT id FROM refund WHERE id=?',refundId))fail('Invalid refund');
    const commission=feeDelta(i.fee_bps,i.refunded,amount),processing=feeDelta(i.processing_bps||0,i.refunded,amount),fx=feeDelta(i.fx_bps||0,i.refunded,amount);
    run('INSERT INTO refund(id,invoice,amount) VALUES(?,?,?)',refundId,i.id,amount);run('UPDATE invoice SET refunded=refunded+? WHERE id=?',amount,i.id);
    ledgerEntry(r.trainer,i.currency,'refund',refundId,-amount,-commission,-(amount-commission-processing-fx),{processingFee:-processing,fxFee:-fx});
    const s=subRow(i.sub);if(i.refunded+amount===i.amount&&s.paid_until===i.period_end){
      run("UPDATE subscription SET state='ended' WHERE id=?",s.id);run("UPDATE invoice SET status='void' WHERE sub=? AND status='pending'",s.id);
      closeRelationship(r);
    }
  }
  /** Transport verification occurs BEFORE transaction. No client-supplied amount/rate can activate coaching. */
  function paymentEvent(raw,signature){
    if(typeof verifyPaymentEvent!=='function')fail('Payment event adapter unavailable');
    const e=verifyPaymentEvent(raw,signature);if(!e||e.mode!=='synthetic')fail('Invalid event mode');
    const id=text(e.id),kind=choice(e.type,['payment.succeeded','refund.succeeded','dispute.opened','dispute.won','dispute.lost']);
    const digest=createHash('sha256').update(raw).digest('hex');
    return tx(()=>{const existing=get('SELECT digest FROM gateway_event WHERE id=?',id);if(existing){if(existing.digest!==digest)fail('Event ID collision');return {duplicate:true};}
      const i=invoiceRow(e.invoice),s=subRow(i.sub),r=readRel(s.relationship);
      if(e.currency!==i.currency)fail('Currency mismatch');
      if(kind==='payment.succeeded'){
        const charge=text(e.charge);if(i.status!=='pending'||i.expires<=time()||e.amount!==i.amount||get('SELECT id FROM invoice WHERE charge=?',charge)||!eligible(trainer(r.trainer))||r.consent!==consentVersion)fail('Payment mismatch or unavailable');
        if(!((s.state==='pending'&&r.state==='accepted')||(s.state==='active'&&r.state==='active'&&s.paid_until<=time())))fail('Invalid payment state');
        run("UPDATE invoice SET status='paid',charge=? WHERE id=?",charge,i.id);run("UPDATE subscription SET state='active',paid_until=? WHERE id=?",i.period_end,s.id);
        run("UPDATE relationship SET state='active' WHERE id=?",r.id);ledgerEntry(r.trainer,i.currency,'payment',charge,i.amount,i.fee,i.amount-i.fee-i.processing_fee-i.fx_fee,{processingFee:i.processing_fee,fxFee:i.fx_fee});
      }else {
        if(i.status!=='paid'||e.charge!==i.charge)fail('Charge mismatch');
        if(kind==='refund.succeeded')applyRefund(i,r,text(e.refund),e.amount);
        else {const d=text(e.dispute);if(kind==='dispute.opened'){
            if(get('SELECT id FROM dispute WHERE id=?',d)||get("SELECT id FROM dispute WHERE invoice=? AND state='open'",i.id))fail('Dispute already open');
            run("INSERT INTO dispute(id,invoice,state,amount) VALUES(?,?,'open',?)",d,i.id,Math.max(0,i.amount-i.refunded));
            if(s.state==='active'||s.state==='cancelled'){run("UPDATE subscription SET state='review' WHERE id=?",s.id);run("UPDATE invoice SET status='void' WHERE sub=? AND status='pending'",s.id);run("UPDATE relationship SET state='suspended' WHERE id=? AND state='active'",r.id);}
          }else {const prior=get("SELECT * FROM dispute WHERE id=? AND invoice=? AND state='open'",d,i.id);if(!prior)fail('Dispute not open');run('UPDATE dispute SET state=? WHERE id=?',kind==='dispute.won'?'won':'lost',d);
            if(kind==='dispute.lost'&&i.refunded<i.amount)applyRefund(i,r,'dispute:'+d,i.amount-i.refunded);
            // Do not resume automatically. A won dispute restores only paid-through access; stop renewal until reviewed.
            if(kind==='dispute.won'&&s.state==='review'&&!get("SELECT d.id FROM dispute d JOIN invoice i ON i.id=d.invoice WHERE i.sub=? AND d.state='open'",s.id))run("UPDATE subscription SET state='cancelled' WHERE id=?",s.id);
            if(kind==='dispute.lost'){run("UPDATE subscription SET state='ended' WHERE id=?",s.id);closeRelationship(r);}
          }}
      }
      run('INSERT INTO gateway_event(id,digest,created) VALUES(?,?,?)',id,digest,time());return {duplicate:false,subscription:subView(subRow(s.id)),invoice:invView(invoiceRow(i.id))};
    });
  }
  function billing(token,id){const a=actor(token),s=subRow(id),r=readRel(s.relationship);owner(a,r);return {subscription:commercialStatus(r),invoices:all('SELECT * FROM invoice WHERE sub=? ORDER BY rowid',s.id).map(invView),disputes:all('SELECT id,state,amount,invoice FROM dispute WHERE invoice IN (SELECT id FROM invoice WHERE sub=?) ORDER BY rowid',s.id)};}
  function heldShare(id,currency){return get(`SELECT COALESCE(SUM(share),0) AS held FROM (
      SELECT l.share AS share FROM ledger l JOIN invoice i ON i.charge=l.ref JOIN dispute d ON d.invoice=i.id AND d.state='open' WHERE l.trainer=? AND l.currency=? AND l.kind='payment'
      UNION ALL
      SELECT l.share FROM ledger l JOIN refund rf ON rf.id=l.ref JOIN dispute d ON d.invoice=rf.invoice AND d.state='open' WHERE l.trainer=? AND l.currency=? AND l.kind='refund'
    ) AS held_rows`,id,currency,id,currency).held;}
  function totals(id,currency){const t=get("SELECT COALESCE(SUM(gross),0) gross,COALESCE(SUM(commission),0) commission,COALESCE(SUM(CASE WHEN kind<>'payout' THEN share ELSE 0 END),0) earned,COALESCE(SUM(CASE WHEN kind='payout' THEN -share ELSE 0 END),0) paid,COALESCE(SUM(share),0) available FROM ledger WHERE trainer=? AND currency=?",id,currency);
    const available=Number(t.available),heldAmount=Number(heldShare(id,currency));
    return {...t,available,held:heldAmount!==0,heldAmount,payable:Math.max(0,available-Math.max(0,heldAmount))};
  }
  function balances(){return all('SELECT trainer,currency FROM ledger GROUP BY trainer,currency ORDER BY trainer,currency').map(r=>({trainer:r.trainer,currency:r.currency,...totals(r.trainer,r.currency)}));}
  function earnings(token){const a=actor(token);if(!trainer(a.id))fail();return ['USD','INR'].map(currency=>({currency,...totals(a.id,currency),entries:all('SELECT kind,ref,gross,commission,share,created,processing_fee,payout_fee,fx_fee,trainer_country,trainer_currency FROM ledger WHERE trainer=? AND currency=? ORDER BY rowid',a.id,currency).map(e=>({kind:e.kind,ref:e.ref,gross:e.gross,commission:e.commission,share:e.share,created:e.created,processingFee:e.processing_fee,payoutFee:e.payout_fee,fxFee:e.fx_fee,trainerCountry:e.trainer_country,trainerCurrency:e.trainer_currency}))}));}
  function simulatePayout(token,{trainer:id,currency,amount,reference}={}){return tx(()=>{const a=actor(token);requireOperator(a);if(!eligible(trainer(id))||a.id===id)fail();choice(currency,['USD','INR']);money(amount,1000000000);const ref=text(reference);if(get("SELECT id FROM ledger WHERE kind='payout' AND ref=?",ref))fail('Payout reference already used');const payoutFee=schedule.payoutFlat,debit=amount+payoutFee;if(debit>totals(id,currency).payable)fail('Insufficient or held balance');ledgerEntry(id,currency,'payout',ref,0,0,-debit,{payoutFee});audit(a,'synthetic.payout',ref);return totals(id,currency);});}
  return {publishOffer,archiveOffer,offers,myOffers,activateFounding,setSettlement,checkout,renew,cancel,paymentEvent,billing,earnings,simulatePayout,balances,canAccess,byRel,endRelationship,commercialStatus,effectiveState};
}
