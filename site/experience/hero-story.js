/* Optional scene layer for the public experience. No tracking or private data. */
(() => {
  'use strict';
  const scene = document.querySelector('#studio');
  if (!scene) return;
  const stage = scene.querySelector('.stage');
  const chapter = scene.querySelector('.cinema-chapter');
  if (!stage || !chapter) return;
  const css = document.createElement('style');
  css.textContent = `
    .story-nav{display:flex;gap:6px;margin:12px 0;flex-wrap:wrap}
    .story-nav button{flex:1;min-width:75px;background:#111a17;color:#c4d0c4;border:1px solid #52644e;border-radius:99px;padding:8px 10px;font-size:.78rem;font-weight:750;cursor:pointer}
    .story-nav button[aria-pressed="true"]{background:#c8fa70;color:#10170b;border-color:#c8fa70}
    .story-view{position:absolute;inset:10px;display:grid;place-items:center;perspective:800px;isolation:isolate;pointer-events:none}
    .story-view[hidden]{display:none!important}.story-view>div{position:relative;width:100%;height:100%;display:grid;place-items:center}
    .story-food .meal{position:absolute;width:46%;max-width:185px;aspect-ratio:4/3;object-fit:cover;border-radius:18px;border:1px solid #b8cf8c;box-shadow:0 18px 35px #0009;background:#202b23;transform:rotateY(-14deg) rotateZ(-7deg) translateZ(30px);animation:story-enter .65s cubic-bezier(.2,.75,.2,1) both}
    .story-food .meal:nth-child(1){left:8%;top:13%}.story-food .meal:nth-child(2){right:7%;top:31%;transform:rotateY(12deg) rotateZ(7deg) translateZ(58px);animation-delay:.08s}.story-food .meal:nth-child(3){left:25%;bottom:6%;transform:rotateY(-5deg) rotateZ(-3deg) translateZ(85px);animation-delay:.16s}
    .story-connect .float-card{position:absolute;width:55%;max-width:230px;min-width:130px;padding:15px;background:#111d19;border:1px solid #71905d;border-radius:16px;box-shadow:0 18px 42px #000a;transform:rotateY(-15deg) rotateZ(-6deg) translateZ(25px);animation:story-enter .65s ease both;color:#eff7ee}
    .story-connect .float-card:nth-child(1){top:11%;left:9%}.story-connect .float-card:nth-child(2){top:37%;right:5%;transform:rotateY(12deg) rotateZ(6deg) translateZ(65px);animation-delay:.08s}.story-connect .float-card:nth-child(3){bottom:3%;left:21%;transform:rotateY(-4deg) rotateZ(-2deg) translateZ(90px);animation-delay:.16s}
    .float-card b{display:block;color:#c8fa70;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase}.float-card span{display:block;margin-top:6px;font-size:.86rem}.float-card i{display:block;height:4px;background:linear-gradient(90deg,#c8fa70 65%,#40523d 65%);border-radius:4px;margin-top:10px}
    .story-alt .cinema-canvas,.story-alt .cinema-chip{visibility:hidden}.story-view .story-label{position:absolute;top:1%;right:2%;font-size:.65rem;letter-spacing:.08em;color:#d5e5c3;text-transform:uppercase}
    .story-caption{font-size:.78rem;color:#b7c8b6;min-height:2.7em;margin:4px 0}
    @keyframes story-enter{from{opacity:0;translate:0 18px}to{opacity:1;translate:0 0}}
    @media(max-width:480px){.story-connect .float-card{padding:11px}.float-card span{font-size:.73rem}.story-food .meal{width:46%}}
    @media(prefers-reduced-motion:reduce){.story-view *{animation:none!important}}
    .motion-off .story-view *{animation:none!important}
  `;
  document.head.append(css);
  const nav = document.createElement('div'); nav.className='story-nav'; nav.setAttribute('role','group'); nav.setAttribute('aria-label','Explore the AROGYM experience');
  const food = document.createElement('div'); food.className='story-view story-food'; food.hidden=true; food.setAttribute('aria-hidden','true');
  food.innerHTML='<div><span class="story-label">Telugu kitchen / illustrations</span><img class="meal" src="../images/food/pesarattu.webp" alt="" width="800" height="600"><img class="meal" src="../images/food/pappu-rice.webp" alt="" width="800" height="600"><img class="meal" src="../images/food/chicken-curry.webp" alt="" width="800" height="600"></div>';
  const connect=document.createElement('div');connect.className='story-view story-connect';connect.hidden=true;connect.setAttribute('aria-hidden','true');
  connect.innerHTML='<div><span class="story-label">Workspace concept</span><div class="float-card"><b>Workout plan</b><span>Coach-assigned strength session</span><i></i></div><div class="float-card"><b>Food journal</b><span>Meal photo and nutrition feedback</span></div><div class="float-card"><b>Coach check-in</b><span>Plan updates and private conversation</span></div></div>';
  stage.append(food,connect);chapter.before(nav);
  const caption=document.createElement('p');caption.className='story-caption';nav.after(caption);
  const names=['Train','Nourish','Connect'];
  const descriptions=['Explore the stylized 3D fitness object. Live coaching in Telugu and English.','Pesarattu, pappu and rice, and Andhra chicken curry. Keep the food you love.','Preview the planned shared workspace for workouts, meal photographs and coach feedback.'];
  const buttons=names.map((name,i)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.addEventListener('click',()=>show(i));nav.append(b);return b;});
  function show(i){stage.classList.toggle('story-alt',i!==0);food.hidden=i!==1;connect.hidden=i!==2;buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));caption.textContent=descriptions[i];}
  let scrollIndex=0;
  const number=chapter.querySelector('small');
  if(number)new MutationObserver(()=>{const next=Math.min(2,Math.max(0,Number(number.textContent.slice(0,2))-1||0));if(next!==scrollIndex){scrollIndex=next;show(next);}}).observe(number,{childList:true,characterData:true,subtree:true});
  show(0);
})();
