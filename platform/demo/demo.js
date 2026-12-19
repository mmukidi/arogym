'use strict';
let state=null, opened=null, billing=null, busy=false, cfg={devPersonas:false};
const devRequested=new URLSearchParams(location.search).has('dev');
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
const goals=['Strength','General fitness','Mobility'];
const specialties=['Strength','Mobility','General fitness','Sports conditioning'];
const languages=['Telugu','English','Hindi'];
const formats=['Home','Gym','Online'];
const zones=['America/New_York','America/Chicago','America/Denver','America/Los_Angeles','Asia/Kolkata','UTC'];
function announce(msg,error=false){status.classList.toggle('error',error);status.textContent=msg;}
function paintChrome(){const sw=$('#switcher');if(sw)sw.hidden=!(devRequested&&cfg.devPersonas);const auth=$('#auth');if(auth)auth.hidden=!!state;}
function showAuthTab(name){document.querySelectorAll('[data-auth-form]').forEach(form=>{form.hidden=form.dataset.authForm!==name;});document.querySelectorAll('[data-auth-tab]').forEach(button=>{button.setAttribute('aria-pressed',String(button.dataset.authTab===name));});}
function showToken(token,label){const el=$('#local-token');el.textContent=token?(label+' '+token):(label||'If that account exists, the local token is shown above. No email was sent.');if(token&&label.includes('verification')){const input=$('#form-verify input[name=token]');if(input)input.value=token;}if(token&&label.includes('reset')){const input=$('#form-reset input[name=token]');if(input)input.value=token;}}
async function api(path,data){
 const opt=data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','x-arogym-demo':'1','x-demo-csrf':state?.csrf||''},body:JSON.stringify(data)};
 const r=await fetch(path,opt);const response=await r.json();if(!r.ok)throw Error(response.error||'Unable to complete action');return response;
}
const offerContent=o=>tag(o.kind+' · '+o.currency)+'<h3>'+esc(o.name)+'</h3><p class="price">'+esc(money(o.amount,o.currency))+' <span class="muted">/ month</span></p><ul>'+o.inclusions.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
function checks(name,options,selected){return '<fieldset><legend>'+esc(name)+'</legend>'+options.map(option=>'<label><input type="checkbox" name="'+esc(name.toLowerCase())+'" value="'+esc(option)+'"'+(selected.includes(option)?' checked':'')+'> '+esc(name+' '+option)+'</label>').join('')+'</fieldset>';}
function sampleProfile(){const alt=state.persona==='trainer-b';return {name:alt?'Demo Trainer · Priya':'Demo Trainer · Kiran',slug:alt?'demo-coach-b':'demo-coach',bio:'Synthetic profile for testing AROGYM workflows only.',languages:['Telugu','English'],goals:['Strength','General fitness'],specialties:['Strength'],formats:['Online','Home'],timeZone:'Asia/Kolkata',startingAmount:'119.00',startingCurrency:'USD',country:'US',payoutCurrency:'USD',credentialReference:'synthetic-demo-credential-ref'};}
function profileForm(){
 const existing=state.identity.profile;
 const sample=existing?{name:existing.name,slug:existing.slug,bio:existing.bio,languages:existing.languages||[],goals:existing.goals||[],specialties:existing.specialties||[],formats:existing.formats||[],timeZone:existing.timeZone||'America/New_York',startingAmount:existing.startingRate?(existing.startingRate.amount/100).toFixed(2):'',startingCurrency:existing.startingRate?.currency||'USD',country:'US',payoutCurrency:'USD',credentialReference:existing.credentialReference||''}:state.auth?.mode==='dev-persona'?sampleProfile():{name:'',slug:'',bio:'',languages:[],goals:[],specialties:[],formats:[],timeZone:'America/New_York',startingAmount:'',startingCurrency:'USD',country:'US',payoutCurrency:'USD',credentialReference:''};
 return '<form data-form="profile"><div class="grid"><label>Display name<input name="name" maxlength="100" required value="'+esc(sample.name)+'"></label><label>Profile slug<input name="slug" maxlength="60" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" value="'+esc(sample.slug)+'"></label></div><label>Bio<textarea name="bio" maxlength="700" required placeholder="Coaching background. No medical claims and no client health information.">'+esc(sample.bio)+'</textarea></label>'+checks('Languages',languages,sample.languages)+checks('Goals',goals,sample.goals)+checks('Specialties',specialties,sample.specialties)+checks('Formats',formats,sample.formats)+'<div class="grid"><label>Time zone<select name="timeZone">'+zones.map(zone=>'<option'+(zone===sample.timeZone?' selected':'')+'>'+esc(zone)+'</option>').join('')+'</select></label><label>Starting monthly rate<input name="startingAmount" inputmode="decimal" required value="'+esc(sample.startingAmount)+'"></label><label>Rate currency<select name="startingCurrency">'+['USD','INR'].map(c=>'<option'+(c===sample.startingCurrency?' selected':'')+'>'+c+'</option>').join('')+'</select></label><label>Country<select name="country"><option'+(sample.country==='US'?' selected':'')+'>US</option><option'+(sample.country==='IN'?' selected':'')+'>IN</option></select></label><label>Payout currency<select name="payoutCurrency">'+['USD','INR'].map(c=>'<option'+(c===sample.payoutCurrency?' selected':'')+'>'+c+'</option>').join('')+'</select></label></div><label>Credential reference<input name="credentialReference" maxlength="200" required placeholder="Issuer and certificate reference. Do not upload an identity document." value="'+esc(sample.credentialReference)+'"></label><button class="primary">Submit trainer application</button></form>';
}
function slotWhen(slot){try{return new Intl.DateTimeFormat('en-US',{timeZone:slot.timeZone,dateStyle:'medium',timeStyle:'short'}).format(new Date(slot.start));}catch{return slot.start;}}
function directory(){
 const filters='<form data-form="filters"><div class="grid"><label>Goal<select name="goal"><option value="">Any goal</option>'+goals.map(g=>'<option>'+esc(g)+'</option>').join('')+'</select></label><label>Specialty<select name="specialty"><option value="">Any specialty</option>'+specialties.map(g=>'<option>'+esc(g)+'</option>').join('')+'</select></label><label>Language<select name="language"><option value="">Any language</option>'+languages.map(g=>'<option>'+esc(g)+'</option>').join('')+'</select></label><label>Maximum price<input name="maxAmount" inputmode="decimal" placeholder="Optional"></label></div><label><input type="checkbox" name="available"> Has a 30-minute opening</label><button>Apply filters</button></form>';
 if(!state.directory.length)return panel('Find a trainer',filters+noItems('No approved trainers match. A trainer can submit an application for operator review.'));
 return panel('Find a trainer',filters+'<div class="grid">'+state.directory.map(t=>{
  const r=state.relationships.find(item=>item.trainer===t.id&&!['declined','ended'].includes(item.state));
  const offers=state.offers.filter(o=>o.trainer===t.id);
  const slots=(state.slots?.[t.id]||[]).slice(0,6).map(slot=>'<button type="button" class="primary" data-action="book" data-id="'+esc(t.id)+'" data-extra="'+esc(slot.start)+'" data-start="'+esc(slot.start)+'">Request 30-minute consult · '+esc(slotWhen(slot))+'</button>').join('');
  return card(tag('Approved trainer')+'<h3>'+esc(t.name)+'</h3><p>'+esc(t.languages.join(' · ')+' · '+t.formats.join(', '))+'</p><p>'+esc(t.bio)+'</p>'+(slots?'<div class="actions">'+slots+'</div>':'')+offers.map(o=>'<div class="line">'+offerContent(o)+'</div>').join('')+(r?'<p class="muted">Relationship '+esc(r.state)+'</p>':offers.length?'<form data-form="request" data-id="'+esc(t.id)+'"><label><input type="checkbox" name="consent" required> I agree to the synthetic coaching consent.</label><button class="primary" type="submit">Request coaching</button></form>':noItems('No published packages yet.')));
 }).join('')+'</div>');
}
function dstNote(samples){return (samples||[]).map(s=>'<p class="muted" data-dst-winter="'+esc(s.winter)+'" data-dst-summer="'+esc(s.summer)+'">DST check: '+esc(s.localStart)+' local is '+esc(s.winter)+' in January and '+esc(s.summer)+' in July.</p>').join('');}
function timeOptions(selected){let html='';for(let minute=0;minute<=1440;minute+=30){const label=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');html+='<option value="'+minute+'"'+(minute===selected?' selected':'')+'>'+label+'</option>';}return html;}
function trainer(){
 const p=state.identity.profile;
 const editable=!p||p.state==='submitted'||p.state==='declined';
 const intro=(!p?'<p>Submit an editable application. Credential references only. This does not verify a real trainer and does not accept identity documents.</p>':tag(p.state)+'<h3>'+esc(p.name)+'</h3><p>'+esc(p.bio)+'</p>'+(p.credentialReference?'<p class="muted">Credential reference '+esc(p.credentialReference)+'</p>':''))+(editable?profileForm():'');
 let content=panel('Your storefront',intro);
 if(p?.state==='approved'){
  const saved=state.availability||{windows:[],dstSamples:[]};
  content+=panel('Weekly availability','<p class="muted">30-minute consults use this IANA time zone, including daylight-saving changes.</p>'+(saved.windows.map(w=>'<div class="line">'+esc(['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][w.weekday])+' · '+esc(String(Math.floor(w.startMinute/60)).padStart(2,'0')+':'+String(w.startMinute%60).padStart(2,'0'))+'–'+esc(String(Math.floor(w.endMinute/60)).padStart(2,'0')+':'+String(w.endMinute%60).padStart(2,'0'))+'</div>').join('')||noItems('No weekly hours yet.'))+dstNote(saved.dstSamples)+'<form data-form="availability"><div class="grid"><label>Availability time zone<select name="timeZone">'+zones.map(zone=>'<option'+(zone===(saved.timeZone||'America/New_York')?' selected':'')+'>'+esc(zone)+'</option>').join('')+'</select></label><label>Weekday<select name="weekday"><option value="0">Sunday</option><option value="1">Monday</option><option value="2">Tuesday</option><option value="3" selected>Wednesday</option><option value="4">Thursday</option><option value="5">Friday</option><option value="6">Saturday</option></select></label><label>Starts<select name="startMinute">'+timeOptions(540)+'</select></label><label>Ends<select name="endMinute">'+timeOptions(660)+'</select></label></div><button class="primary">Save weekly hours</button></form>');
  content+=panel('Your packages', '<div class="grid">'+(state.myOffers.map(o=>card(offerContent(o)+tag(o.active?'Published':'Archived')+'<div class="actions">'+(o.active?btn('Archive package','archive',o.id,o.version):'')+'</div><details><summary>Edit package</summary>'+offerForm(o)+'</details>')).join('')||noItems('Publish your first package.'))+'</div><details open><summary>New coaching package</summary>'+offerForm()+'</details>');
 }
 content+=panel('Earnings by currency',(state.earnings||[]).map(e=>card('<h3>'+esc(e.currency)+'</h3><div class="metrics">'+pair('Client payments, net of refunds',money(e.gross,e.currency))+pair('AROGYM commission',money(e.commission,e.currency))+pair('Trainer earned',money(e.earned,e.currency))+'</div><p>Simulated payouts: '+esc(money(e.paid,e.currency))+' · Available: '+esc(money(e.available,e.currency))+' · Payable: '+esc(money(e.payable,e.currency))+(e.held?' · Dispute hold '+esc(money(e.heldAmount,e.currency)):'')+'</p>'+e.entries.map(x=>'<div class="line">'+esc(x.kind)+' · '+esc(money(x.share,e.currency))+'</div>').join(''))).join('')||noItems('Earnings appear after profile setup and test payments.'));
 return content+consults();
}
function offerForm(o={}){
 return '<form data-form="offer" data-id="'+esc(o.id||'')+'" data-version="'+esc(o.version||'')+'"><div class="grid"><label>Package name<input name="name" maxlength="80" required value="'+esc(o.name||'Personal coaching')+'"></label><label>Coaching level<select name="kind">'+['group','personal','high-touch'].map(k=>'<option '+(k===(o.kind||'personal')?'selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Currency<select name="currency">'+['USD','INR'].map(k=>'<option '+(k===(o.currency||'USD')?'selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Monthly package price<input name="amount" required inputmode="decimal" value="'+esc(o.amount===undefined?'119.00':(o.amount/100).toFixed(2))+'"></label></div><label>What is included? One item per line<textarea name="inclusions" required maxlength="1280">'+esc((o.inclusions||['Sample workout plan','Weekly check-in']).join('\n'))+'</textarea></label><button class="primary">'+(o.id?'Save changes':'Publish package')+'</button></form>';
}
function consults(){
 const list=state.consults||[];if(!list.length)return '';
 return panel('30-minute consultations',list.map(item=>{
  const mine=item.trainer===state.identity.id;let actions='';
  if(mine&&item.state==='requested')actions+=btn('Confirm consult','consult',item.id,'confirm',true)+btn('Decline consult','consult',item.id,'decline');
  if(['requested','confirmed'].includes(item.state))actions+=btn('Cancel consult','consult',item.id,'cancel');
  return '<div class="line">'+tag(item.state)+'<strong>'+esc(item.start)+'</strong><div class="actions">'+actions+'</div></div>';
 }).join(''));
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
  if(sub){actions+='<p class="compact">Subscription: '+esc(sub.state)+' · '+esc(money(sub.amount,sub.currency))+'/month'+(sub.paidUntil?' · paid through '+esc(sub.paidUntil.slice(0,10)):'')+'</p>'+btn('View billing','billing',sub.id);if(!isTrainer&&sub.state==='pending'&&sub.pendingInvoice&&sub.pendingInvoice.expires<=state.clock)actions+=btn('Reissue expired invoice','reissue',sub.id,'',true);if(!isTrainer&&['active','pending'].includes(sub.state))actions+=btn('Cancel subscription','cancel',sub.id);}
  if(x.state==='active'||(!isTrainer&&['suspended','ended'].includes(x.state)))actions+=btn('Open workspace','workspace',x.id,'',true);
  if(['active','requested','accepted','suspended'].includes(x.state))actions+=btn('End relationship','transition',x.id,'end');
  return card(tag(x.state)+'<h3>'+esc(sub?.offer.name||'Coaching request')+'</h3><p class="muted">'+esc(isTrainer?'Trainer view':'Customer view')+'</p><div class="actions">'+actions+'</div>');
 }).join('')+'</div>');
}
function operator(){
 const q=state.queue;
 const apps=q.applications.map(t=>'<div class="line"><strong>'+esc(t.name)+'</strong> '+tag(t.state)+(t.founding?tag('Founding rate'):'')+'<div class="actions">'+applicationActions(t)+'</div></div>').join('');
 return panel('Trainer applications',apps||noItems('No trainer applications yet.'))+
 panel('Test payments',q.invoices.map(i=>'<div class="line">'+tag(i.status)+'<strong>'+esc(money(i.amount,i.currency))+'</strong> · '+esc(i.id.slice(0,8))+'<p>Refunded: '+esc(money(i.refunded,i.currency))+(i.expires?' · quote until '+esc(i.expires.slice(0,16)):'')+'</p><div class="actions">'+invoiceActions(i,q.disputes)+'</div></div>').join('')||noItems('No checkout invoices yet.'))+
 panel('Subscription operations', '<p class="muted">Advance the synthetic clock to test a billing cycle. This does not charge anyone.</p>'+btn('Advance 31 test days','advance-clock')+q.subscriptions.map(s=>'<div class="line">'+tag(s.state)+'<strong>'+esc(money(s.amount,s.currency))+'</strong><p>Paid through '+esc(s.paid_until?.slice(0,10)||'—')+'</p>'+(s.state==='active'&&s.paid_until<=state.clock?btn('Generate renewal invoice','renew',s.id):'')+'</div>').join(''))+
 panel('Test payout reconciliation',q.balances.map(b=>'<div class="line"><strong>'+esc(b.currency)+' · available '+esc(money(b.available,b.currency))+'</strong><p class="muted">Payable '+esc(money(b.payable,b.currency))+(b.held?' · Dispute hold '+esc(money(b.heldAmount,b.currency)):'')+' · Trainer '+esc(b.trainer.slice(0,8))+' · Before any actual provider fees or taxes.</p>'+(b.payable>0?btn('Record test payout','payout',b.trainer,b.currency+':'+b.payable):'')+'</div>').join('')||noItems('No ledger balances yet.'));
}
function applicationActions(t){
 if(t.state==='submitted')return btn('Approve sample trainer','approve',t.id,'',true)+btn('Decline application','decline-trainer',t.id);
 if(t.state==='approved')return (t.founding?'':btn('Activate founding rate','founding',t.id))+btn('Suspend trainer','suspend-trainer',t.id);
 if(t.state==='suspended')return '<form data-form="reinstate" data-id="'+esc(t.id)+'"><label>Credential reference for reinstatement<input name="evidence" required maxlength="200" value="synthetic-demo-only"></label><button class="primary">Reinstate trainer</button></form>'+btn('Decline application','decline-trainer',t.id);
 return '';
}
function invoiceActions(i,disputes){
 const open=(disputes||[]).find(d=>d.invoice===i.id&&d.state==='open');let actions='';
 if(i.status==='pending')actions+=btn('Confirm test payment','test-pay',i.id,'',true);
 if(i.status==='paid'&&i.refunded<i.amount)actions+=btn('Refund remaining test amount','test-refund',i.id,String(i.amount-i.refunded));
 if(i.status==='paid'&&!open)actions+=btn('Open test dispute','test-dispute',i.id,'dispute.opened');
 if(open)actions+=btn('Mark dispute won','test-dispute',i.id,'dispute.won:'+open.id)+btn('Mark dispute lost','test-dispute',i.id,'dispute.lost:'+open.id);
 return actions;
}
function planForm(relationshipId,kind,label,button){const version=Math.max(0,...opened.plans.filter(p=>p.kind===kind).map(p=>p.version));return '<form data-form="publish" data-id="'+esc(relationshipId)+'" data-kind="'+esc(kind)+'" data-version="'+version+'"><label>'+esc(label)+'<textarea name="items" required maxlength="3000" placeholder="Sample movement"></textarea></label><button class="primary">'+esc(button)+'</button></form>';}
function work(){
 if(!opened)return '';
 const r=state.relationships.find(item=>item.id===opened.id);if(!r)return '';
 const isTrainer=r.trainer===state.identity.id, active=opened.state==='active', scopes=state.identity.profile?.scopes||[];
 let forms='';
 if(active&&isTrainer){
  forms+=planForm(r.id,'workout','Sample workout plan, one item per line','Publish workout plan');
  if(scopes.includes('general-nutrition'))forms+=planForm(r.id,'nutrition','Nutrition education, one item per line','Publish nutrition plan');
  if(scopes.includes('general-supplement-education'))forms+=planForm(r.id,'supplement-education','Supplement education, one item per line','Publish supplement education plan');
  const meals=opened.entries.filter(e=>e.kind==='meal');
  if(meals.length)forms+='<form data-form="meal-feedback" data-id="'+esc(r.id)+'"><label>Meal to review<select name="mealId">'+meals.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.body.text)+'</option>').join('')+'</select></label><label>Meal feedback<textarea name="text" required maxlength="4000"></textarea></label><button class="primary">Send meal feedback</button></form>';
 }
 if(active)forms+='<form data-form="message" data-id="'+esc(r.id)+'"><label>Sample message<textarea name="text" required maxlength="4000"></textarea></label><button class="primary">Send message</button></form>';
 if(active&&!isTrainer){
  const plans=opened.plans.filter(p=>p.kind==='workout');
  if(plans.length)forms+='<form data-form="workout" data-id="'+esc(r.id)+'"><label>Workout plan<select name="planId">'+plans.map(p=>'<option value="'+esc(p.id)+'">Version '+esc(p.version)+'</option>').join('')+'</select></label><label>Workout log<textarea name="text" required maxlength="4000"></textarea></label><button>Log workout</button></form>';
  forms+='<form data-form="meal" data-id="'+esc(r.id)+'"><label>Meal log<textarea name="text" required maxlength="4000"></textarea></label><button>Log meal</button></form>';
  forms+='<form data-form="checkin" data-id="'+esc(r.id)+'"><label>Sample check-in<textarea name="text" required maxlength="4000"></textarea></label><button>Log check-in</button></form>';
 }
 return panel('Shared workspace · '+opened.state,'<div class="grid"><div><h3>Plans</h3>'+opened.plans.map(p=>'<div class="entry"><strong>'+esc(p.kind)+' · Version '+p.version+'</strong><ul>'+p.items.map(i=>'<li>'+esc(i)+'</li>').join('')+'</ul></div>').join('')+'<h3>Updates</h3>'+opened.entries.map(e=>'<div class="entry"><strong>'+esc(e.kind)+'</strong><p>'+esc(e.body.text)+'</p></div>').join('')+'</div><div>'+forms+'</div></div><div class="actions">'+btn('Refresh workspace','workspace',r.id)+btn('Close workspace','close-workspace')+'</div>');
}
function bills(){if(!billing)return '';const b=billing;return panel('Billing details',tag(b.subscription.state)+'<p>Monthly total: '+esc(money(b.subscription.amount,b.subscription.currency))+' · No separate platform booking fee in this test.</p>'+b.invoices.map(i=>'<div class="line">'+tag(i.status)+esc(money(i.amount,i.currency))+' · '+esc(i.periodStart.slice(0,10))+' to '+esc(i.periodEnd.slice(0,10))+'<p>Refunded '+esc(money(i.refunded,i.currency))+(i.processingFee?' · Processing '+esc(money(i.processingFee,i.currency)):'')+(i.fxFee?' · FX '+esc(money(i.fxFee,i.currency)):'')+'</p></div>').join('')+(b.subscription.state==='pending'&&b.subscription.pendingInvoice&&b.subscription.pendingInvoice.expires<=state.clock?btn('Reissue expired invoice','reissue',b.subscription.id,'',true):'')+btn('Close billing','close-billing'));}
function roleLabel(){if(state.identity?.operator||state.auth?.role==='operator')return 'Operator';if(state.auth?.role==='trainer'||state.persona?.startsWith('trainer'))return 'Trainer';return 'Customer';}
function render(){
 paintChrome();
 if(!state){dash.innerHTML='<div class="empty"><h2>Start with a local account.</h2><p>Sign up as a customer or trainer. The dev persona switch stays behind ?dev=1.</p></div>';return;}
 document.querySelectorAll('[data-persona]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.persona===state.persona)));
 const role=roleLabel();
 const sessionBtn=btn('Log out','logout')+(state.auth?.mode==='local-identity'?btn('Log out everywhere','logout-everywhere'):'');
 dash.innerHTML='<div class="section-head state-title"><h2>'+esc(role)+' workspace</h2><small>Test clock '+esc(state.clock.slice(0,10))+'</small>'+btn('Refresh','refresh')+sessionBtn+'</div>'+(state.identity.operator?operator():(role==='Trainer'?trainer():directory()+consults())+relations()+bills()+work());
}
async function runAction(action,args={}){
 if(busy)return;busy=true;announce('Working…');let skipRender=false;try{
  if(action==='persona'){state=await api('/api/session',{persona:args.persona});opened=null;billing=null;}
  else if(action==='login'){state=await api('/api/login',args);opened=null;billing=null;}
  else if(action==='signup'){const response=await api('/api/signup',args);showToken(response.result.localDevToken,'Local email verification token (not sent by email).');showAuthTab('verify');announce('Account created. Verify the local token, then log in.');skipRender=true;}
  else if(action==='verify'){await api('/api/verify-email',args);announce('Email verified. You can log in.');showAuthTab('login');skipRender=true;}
  else if(action==='resend'){const response=await api('/api/resend-verification',args);showToken(response.localDevToken,'Local email verification token (not sent by email).');announce('If that account still needs verification, the local token is shown.');skipRender=true;}
  else if(action==='request-reset'){const response=await api('/api/request-reset',args);showToken(response.localDevToken,'Local password reset token (not sent by email).');announce('If that account exists, the local reset token is shown.');skipRender=true;}
  else if(action==='reset-password'){await api('/api/reset-password',args);announce('Password updated. Previous sessions were revoked.');showAuthTab('login');skipRender=true;}
  else if(action==='logout'||action==='logout-everywhere'){await api('/api/'+action,{});state=null;opened=null;billing=null;announce('Signed out.');}
  else if(action==='refresh'){state=await api('/api/state');}
  else if(action==='workspace'){opened=await api('/api/workspace?relationship='+encodeURIComponent(args.id));}
  else if(action==='billing'){billing=await api('/api/billing?subscription='+encodeURIComponent(args.id));}
  else if(action==='close-workspace'){opened=null;}
  else if(action==='close-billing'){billing=null;}
  else {const x=await api('/api/'+action,args);state=x.state;if(opened){try{opened=await api('/api/workspace?relationship='+encodeURIComponent(opened.id));}catch{opened=null;}}if(billing){try{billing=await api('/api/billing?subscription='+encodeURIComponent(billing.subscription.id));}catch{billing=null;}}}
  if(!skipRender)render();if(!skipRender&&action!=='logout'&&action!=='logout-everywhere')announce('Updated successfully.');
 }catch(e){announce(e.message||'Unable to complete action.',true);}finally{busy=false;}
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.authTab){showAuthTab(b.dataset.authTab);return;}
 if(b.dataset.persona){runAction('persona',{persona:b.dataset.persona});return;}
 const a=b.dataset.action;if(!a||b.closest('form[data-form],form[data-auth-form]'))return;const id=b.dataset.id,extra=b.dataset.extra||'';
 const dispute=extra.startsWith('dispute.')?extra.split(':'):[];
 const payload={approve:{trainer:id},founding:{trainer:id},'decline-trainer':{trainer:id},'suspend-trainer':{trainer:id},archive:{id,version:Number(extra)},transition:{relationship:id,event:extra},cancel:{subscription:id},renew:{subscription:id},reissue:{subscription:id},'test-pay':{invoice:id},'test-refund':{invoice:id,amount:Number(extra)},'test-dispute':{invoice:id,type:dispute[0]||extra,dispute:dispute[1]},payout:{trainer:id,currency:extra.split(':')[0],amount:Number(extra.split(':')[1])},workspace:{id},billing:{id},book:{trainer:id,start:extra},consult:{id,event:extra},logout:{},'logout-everywhere':{}};
 runAction(a,payload[a]||{});
});
document.addEventListener('submit',e=>{
 const auth=e.target.closest('form[data-auth-form]');
 if(auth){e.preventDefault();const d=new FormData(auth);const submitter=e.submitter;const step=submitter?.value;
  if(auth.dataset.authForm==='login')runAction('login',{email:d.get('email'),password:d.get('password')});
  else if(auth.dataset.authForm==='signup')runAction('signup',{email:d.get('email'),password:d.get('password'),role:d.get('role')});
  else if(auth.dataset.authForm==='verify')runAction('verify',{token:d.get('token')});
  else if(step==='confirm')runAction('reset-password',{token:d.get('token'),password:d.get('password')});
  else runAction('request-reset',{email:d.get('email')});
  return;
 }
 const f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();const d=new FormData(f),id=f.dataset.id;
 try{
  switch(f.dataset.form){
   case 'request':runAction('request',{trainer:id,consent:d.has('consent')?state.consent:null});break;
   case 'checkout':{const o=state.offers.find(o=>o.id===d.get('offer'));if(!o)throw Error('Package unavailable');runAction('checkout',{relationship:id,offer:o.id,offerVersion:o.version,terms:d.has('terms')?state.terms:null});break;}
   case 'offer':runAction('offer',{...(id?{id,expectedVersion:Number(f.dataset.version)}:{}),name:d.get('name'),kind:d.get('kind'),currency:d.get('currency'),amount:cents(d.get('amount')),inclusions:String(d.get('inclusions')).split('\n').map(x=>x.trim()).filter(Boolean)});break;
   case 'publish':runAction('publish',{relationship:id,kind:f.dataset.kind||'workout',expectedVersion:Number(f.dataset.version),items:String(d.get('items')).split('\n').map(x=>x.trim()).filter(Boolean)});break;
   case 'message':case 'checkin':case 'meal':runAction('log',{relationship:id,kind:f.dataset.form,text:d.get('text')});break;
   case 'workout':runAction('log',{relationship:id,kind:'workout',text:d.get('text'),planId:d.get('planId')});break;
   case 'meal-feedback':runAction('log',{relationship:id,kind:'meal-feedback',text:d.get('text'),mealId:d.get('mealId')});break;
   case 'profile':{
    const picked=name=>d.getAll(name);
    const payload={name:d.get('name'),slug:d.get('slug'),bio:d.get('bio'),languages:picked('languages'),goals:picked('goals'),specialties:picked('specialties'),formats:picked('formats'),timeZone:d.get('timeZone'),startingRate:{currency:d.get('startingCurrency'),amount:cents(d.get('startingAmount'))},credentialReference:d.get('credentialReference'),country:d.get('country'),payoutCurrency:d.get('payoutCurrency')};
    if(!payload.languages.length||!payload.goals.length||!payload.specialties.length||!payload.formats.length)throw Error('Choose language, goal, specialty and format.');
    runAction('submit-profile',payload);break;
   }
   case 'availability':runAction('availability',{timeZone:d.get('timeZone'),windows:[{weekday:Number(d.get('weekday')),startMinute:Number(d.get('startMinute')),endMinute:Number(d.get('endMinute'))}]});break;
   case 'reinstate':runAction('reinstate',{trainer:id,evidence:d.get('evidence')});break;
   case 'filters':{
    const q=new URLSearchParams();
    for(const key of ['goal','specialty','language'])if(d.get(key))q.set(key,d.get(key));
    if(String(d.get('maxAmount')||'').trim())q.set('maxAmount',String(cents(d.get('maxAmount'))));
    if(d.has('available'))q.set('available','1');
    api('/api/directory?'+q).then(rows=>{state.directory=rows;render();announce('Filters applied.');}).catch(err=>announce(err.message,true));
    break;
   }
  }
 }catch(err){announce(err.message,true);}
});
api('/api/config').then(c=>{cfg=c;paintChrome();}).catch(()=>{});
api('/api/state').then(s=>{state=s;render();}).catch(()=>{paintChrome();});
