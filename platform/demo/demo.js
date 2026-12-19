'use strict';
let state=null, opened=null, billing=null, busy=false;
const $=s=>document.querySelector(s), dash=$('#dashboard'), status=$('#status');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const money=(v,c)=>new Intl.NumberFormat(c==='INR'?'en-IN':'en-US',{style:'currency',currency:c}).format(v/100);
const cents=v=>{const m=/^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(String(v));if(!m)throw Error('Use a price with up to two decimals.');return Number(m[1])*100+Number((m[2]||'').padEnd(2,'0'));};
const tag=s=>'<span class="tag">'+esc(s)+'</span>';
const btn=(label,action,id='',extra='',primary=false)=>'<button type="button" class="'+(primary?'primary':'')+'" data-action="'+esc(action)+'" data-id="'+esc(id)+'" data-extra="'+esc(extra)+'">'+esc(label)+'</button>';
const panel=(title,content,caption='')=>'<section class="panel"><div class="section-head"><h2>'+esc(title)+'</h2>'+ (caption?'<small>'+esc(caption)+'</small>':'')+'</div>'+content+'</section>';
const card=(content)=>'<article class="card">'+content+'</article>';
const pair=(label,value)=>'<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
const noItems=(message)=>'<p class="muted">'+esc(message)+'</p>';
function announce(msg,error=false){status.classList.toggle('error',error);status.textContent=msg;}
async function api(path,data){
 const opt=data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','x-arogym-demo':'1','x-demo-csrf':state?.csrf||''},body:JSON.stringify(data)};
 const r=await fetch(path,opt);const response=await r.json();if(!r.ok)throw Error(response.error||'Unable to complete action');return response;
}
const offerContent=o=>tag(o.kind+' · '+o.currency)+'<h3>'+esc(o.name)+'</h3><p class="price">'+esc(money(o.amount,o.currency))+' <span class="muted">/ month</span></p><ul>'+o.inclusions.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
function directory(){
 if(!state.directory.length)return panel('Find a trainer',noItems('No approved trainers yet. Switch to a trainer account and submit a sample profile, then approve it as an operator.'));
 return panel('Find a trainer','<div class="grid">'+state.directory.map(t=>{
  const r=state.relationships.find(r=>r.trainer===t.id&&!['declined','ended'].includes(r.state));
  const offers=state.offers.filter(o=>o.trainer===t.id);
  return card(tag('Sample approved')+'<h3>'+esc(t.name)+'</h3><p>'+esc(t.languages.join(' · ')+' · '+t.formats.join(', '))+'</p><p>'+esc(t.bio)+'</p>'+offers.map(o=>'<div class="line">'+offerContent(o)+'</div>').join('')+(r?'<p class="muted">Relationship '+esc(r.state)+'</p>':offers.length?'<form data-form="request" data-id="'+esc(t.id)+'"><label><input type="checkbox" name="consent" required> I agree to the synthetic coaching consent.</label><button class="primary" type="submit">Request coaching</button></form>':noItems('No published packages yet.')));
 }).join('')+'</div>');
}
function trainer(){
 const p=state.identity.profile;
 const intro=!p?'<p>Submit a pre-filled sample profile. This does not verify a real trainer.</p>'+btn('Submit sample profile','submit-profile','','',true):tag(p.state)+'<h3>'+esc(p.name)+'</h3><p>'+esc(p.bio)+'</p>';
 let content=panel('Your storefront',intro);
 if(p?.state==='approved'){
  content+=panel('Your packages', '<div class="grid">'+(state.myOffers.map(o=>card(offerContent(o)+tag(o.active?'Published':'Archived')+'<div class="actions">'+(o.active?btn('Archive package','archive',o.id,o.version):'')+'</div><details><summary>Edit package</summary>'+offerForm(o)+'</details>')).join('')||noItems('Publish your first package.'))+'</div><details open><summary>New coaching package</summary>'+offerForm()+'</details>');
 }
 content+=panel('Earnings by currency',state.earnings?.map(e=>card('<h3>'+esc(e.currency)+'</h3><div class="metrics">'+pair('Client payments, net of refunds',money(e.gross,e.currency))+pair('AROGYM commission',money(e.commission,e.currency))+pair('Trainer earned',money(e.earned,e.currency))+'</div><p>Simulated payouts: '+esc(money(e.paid,e.currency))+' · Available: '+esc(money(e.available,e.currency))+(e.held?' · Dispute hold':'')+'</p>'+e.entries.map(x=>'<div class="line">'+esc(x.kind)+' · '+esc(money(x.share,e.currency))+'</div>').join(''))).join('')||noItems('Earnings appear after profile setup and test payments.'));
 return content;
}
function offerForm(o={}){
 return '<form data-form="offer" data-id="'+esc(o.id||'')+'" data-version="'+esc(o.version||'')+'"><div class="grid"><label>Package name<input name="name" maxlength="80" required value="'+esc(o.name||'Personal coaching')+'"></label><label>Coaching level<select name="kind">'+['group','personal','high-touch'].map(k=>'<option '+(k===(o.kind||'personal')?'selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Currency<select name="currency">'+['USD','INR'].map(k=>'<option '+(k===(o.currency||'USD')?'selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Monthly package price<input name="amount" required inputmode="decimal" value="'+esc(o.amount===undefined?'119.00':(o.amount/100).toFixed(2))+'"></label></div><label>What is included? One item per line<textarea name="inclusions" required maxlength="1280">'+esc((o.inclusions||['Sample workout plan','Weekly check-in']).join('\n'))+'</textarea></label><button class="primary">'+(o.id?'Save changes':'Publish package')+'</button></form>';
}
function relations(){
 const r=state.relationships;if(!r.length)return panel('Coaching relationships',noItems('No coaching relationships yet.'));
 return panel('Coaching relationships','<div class="grid">'+r.map(x=>{
  const isTrainer=x.trainer===state.identity.id, sub=x.subscription;
  let actions='';
  if(isTrainer&&x.state==='requested')actions+=btn('Accept request','transition',x.id,'accept',true)+btn('Decline','transition',x.id,'decline');
  if(!isTrainer&&x.state==='accepted'&&!sub){
   const opts=state.offers.filter(o=>o.trainer===x.trainer);
   actions+=opts.length?'<form data-form="checkout" data-id="'+esc(x.id)+'"><label>Choose a monthly package<select name="offer">'+opts.map(o=>'<option value="'+esc(o.id)+'">'+esc(o.name+' — '+money(o.amount,o.currency))+'</option>').join('')+'</select></label><label><input type="checkbox" name="terms" required> I accept the sample monthly renewal and cancellation terms. No real charge.</label><button type="submit" class="primary">Create test checkout</button></form>':noItems('No packages available.');
  }
  if(sub){actions+='<p class="compact">Subscription: '+esc(sub.state)+' · '+esc(money(sub.amount,sub.currency))+'/month'+(sub.paidUntil?' · paid through '+esc(sub.paidUntil.slice(0,10)):'')+'</p>'+btn('View billing','billing',sub.id);if(!isTrainer&&['active','pending'].includes(sub.state))actions+=btn('Cancel subscription','cancel',sub.id);}
  if(x.state==='active'||(!isTrainer&&['suspended','ended'].includes(x.state)))actions+=btn('Open workspace','workspace',x.id,'',true);
  if(['active','requested','accepted','suspended'].includes(x.state))actions+=btn('End relationship','transition',x.id,'end');
  return card(tag(x.state)+'<h3>'+esc(sub?.offer.name||'Coaching request')+'</h3><p class="muted">'+esc(isTrainer?'Trainer view':'Customer view')+'</p><div class="actions">'+actions+'</div>');
 }).join('')+'</div>');
}
function operator(){
 const q=state.queue;
 return panel('Trainer applications',q.applications.map(t=>'<div class="line"><strong>'+esc(t.name)+'</strong> '+tag(t.state)+'<div class="actions">'+(t.state==='submitted'?btn('Approve sample trainer','approve',t.id,'',true):t.state==='approved'?btn('Activate founding rate','founding',t.id):'')+'</div></div>').join('')||noItems('No trainer applications yet.'))+
 panel('Test payments',q.invoices.map(i=>'<div class="line">'+tag(i.status)+'<strong>'+esc(money(i.amount,i.currency))+'</strong> · '+esc(i.id.slice(0,8))+'<p>Refunded: '+esc(money(i.refunded,i.currency))+'</p><div class="actions">'+(i.status==='pending'?btn('Confirm test payment','test-pay',i.id,'',true):i.status==='paid'&&i.refunded<i.amount?btn('Refund remaining test amount','test-refund',i.id,i.amount-i.refunded):'')+'</div></div>').join('')||noItems('No checkout invoices yet.'))+
 panel('Subscription operations', '<p class="muted">Advance the synthetic clock to test a billing cycle. This does not charge anyone.</p>'+btn('Advance 31 test days','advance-clock')+q.subscriptions.map(s=>'<div class="line">'+tag(s.state)+'<strong>'+esc(money(s.amount,s.currency))+'</strong><p>Paid through '+esc(s.paid_until?.slice(0,10)||'—')+'</p>'+(s.state==='active'&&s.paid_until<=state.clock?btn('Generate renewal invoice','renew',s.id):'')+'</div>').join(''))+
 panel('Test payout reconciliation',q.balances.map(b=>'<div class="line"><strong>'+esc(b.currency)+' · '+esc(money(b.available,b.currency))+'</strong><p class="muted">Trainer '+esc(b.trainer.slice(0,8))+' · Before any actual provider fees or taxes.</p>'+(b.available>0?btn('Record test payout','payout',b.trainer,b.currency+':'+b.available):'')+'</div>').join('')||noItems('No ledger balances yet.'));
}
function work(){
 if(!opened)return '';
 const r=state.relationships.find(r=>r.id===opened.id);if(!r)return '';
 const isTrainer=r.trainer===state.identity.id, active=opened.state==='active';
 let forms='';
 if(active&&isTrainer){const kind='workout',version=Math.max(0,...opened.plans.filter(p=>p.kind===kind).map(p=>p.version));forms='<form data-form="publish" data-id="'+esc(r.id)+'" data-version="'+version+'"><label>Sample workout plan, one item per line<textarea name="items" required maxlength="3000" placeholder="Sample movement"></textarea></label><button class="primary">Publish workout plan</button></form>';}
 if(active)forms+='<form data-form="message" data-id="'+esc(r.id)+'"><label>Sample message<textarea name="text" required maxlength="4000"></textarea></label><button class="primary">Send message</button></form>';
 if(active&&!isTrainer)forms+='<form data-form="checkin" data-id="'+esc(r.id)+'"><label>Sample check-in<textarea name="text" required maxlength="4000"></textarea></label><button>Log check-in</button></form>';
 return panel('Shared workspace · '+opened.state,'<div class="grid"><div><h3>Plans</h3>'+opened.plans.map(p=>'<div class="entry"><strong>'+esc(p.kind)+' · Version '+p.version+'</strong><ul>'+p.items.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul></div>').join('')+'<h3>Updates</h3>'+opened.entries.map(e=>'<div class="entry"><strong>'+esc(e.kind)+'</strong><p>'+esc(e.body.text)+'</p></div>').join('')+'</div><div>'+forms+'</div></div><div class="actions">'+btn('Refresh workspace','workspace',r.id)+btn('Close workspace','close-workspace')+'</div>');
}
function bills(){if(!billing)return '';const b=billing;return panel('Billing details',tag(b.subscription.state)+'<p>Monthly total: '+esc(money(b.subscription.amount,b.subscription.currency))+' · No separate platform booking fee in this test.</p>'+b.invoices.map(i=>'<div class="line">'+tag(i.status)+esc(money(i.amount,i.currency))+' · '+esc(i.periodStart.slice(0,10))+' to '+esc(i.periodEnd.slice(0,10))+'<p>Refunded '+esc(money(i.refunded,i.currency))+'</p></div>').join('')+btn('Close billing','close-billing'));}
function render(){
 if(!state)return;
 document.querySelectorAll('[data-persona]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.persona===state.persona)));
 const role=state.persona.startsWith('customer')?'Customer':state.persona.startsWith('trainer')?'Trainer':'Operator';
 dash.innerHTML='<div class="section-head state-title"><h2>'+esc(role)+' workspace</h2><small>Test clock '+esc(state.clock.slice(0,10))+'</small>'+btn('Refresh','refresh')+'</div>'+(state.identity.operator?operator():(role==='Trainer'?trainer():directory())+relations()+bills()+work());
}
async function runAction(action,args={}){
 if(busy)return;busy=true;announce('Working…');try{
  if(action==='persona'){state=await api('/api/session',{persona:args.persona});opened=null;billing=null;}
  else if(action==='refresh'){state=await api('/api/state');}
  else if(action==='workspace'){opened=await api('/api/workspace?relationship='+encodeURIComponent(args.id));}
  else if(action==='billing'){billing=await api('/api/billing?subscription='+encodeURIComponent(args.id));}
  else if(action==='close-workspace'){opened=null;}
  else if(action==='close-billing'){billing=null;}
  else {const x=await api('/api/'+action,args);state=x.state;if(opened){try{opened=await api('/api/workspace?relationship='+encodeURIComponent(opened.id));}catch{opened=null;}}if(billing){try{billing=await api('/api/billing?subscription='+encodeURIComponent(billing.subscription.id));}catch{billing=null;}}}
  render();announce('Updated successfully.');
 }catch(e){announce(e.message||'Unable to complete action.',true)}finally{busy=false;}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.persona){runAction('persona',{persona:b.dataset.persona});return;}
 const a=b.dataset.action;if(!a)return;const id=b.dataset.id,extra=b.dataset.extra;
 const payload={approve:{trainer:id},founding:{trainer:id},archive:{id,version:Number(extra)},transition:{relationship:id,event:extra},cancel:{subscription:id},renew:{subscription:id},'test-pay':{invoice:id},'test-refund':{invoice:id,amount:Number(extra)},payout:{trainer:id,currency:extra.split(':')[0],amount:Number(extra.split(':')[1])},workspace:{id},billing:{id}};
 runAction(a,payload[a]||{});
});
document.addEventListener('submit',e=>{
 const f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();const d=new FormData(f),id=f.dataset.id;
 try{
  switch(f.dataset.form){
   case 'request':runAction('request',{trainer:id,consent:d.has('consent')?state.consent:null});break;
   case 'checkout':{const o=state.offers.find(o=>o.id===d.get('offer'));if(!o)throw Error('Package unavailable');runAction('checkout',{relationship:id,offer:o.id,offerVersion:o.version,terms:d.has('terms')?state.terms:null});break;}
   case 'offer':runAction('offer',{...(id?{id,expectedVersion:Number(f.dataset.version)}:{}),name:d.get('name'),kind:d.get('kind'),currency:d.get('currency'),amount:cents(d.get('amount')),inclusions:String(d.get('inclusions')).split('\n').map(x=>x.trim()).filter(Boolean)});break;
   case 'publish':runAction('publish',{relationship:id,kind:'workout',expectedVersion:Number(f.dataset.version),items:String(d.get('items')).split('\n').map(x=>x.trim()).filter(Boolean)});break;
   case 'message':case 'checkin':runAction('log',{relationship:id,kind:f.dataset.form,text:d.get('text')});break;
  }
 }catch(e){announce(e.message,true);}
});
api('/api/state').then(s=>{state=s;render();}).catch(()=>{});
