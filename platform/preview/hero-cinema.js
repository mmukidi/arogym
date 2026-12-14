/* Progressive cinematic hero. Original HTML remains usable without JavaScript. */
(() => {
  'use strict';
  const hero = document.querySelector('.hero'), scene = document.querySelector('#studio');
  if (!hero || !scene) return;
  const stage = scene.querySelector('.stage'), slider = scene.querySelector('#rotation');
  const canvas = document.createElement('canvas');
  canvas.className = 'cinema-canvas'; canvas.setAttribute('aria-hidden','true');
  const ctx = canvas.getContext('2d'); if (!ctx) return;
  const style = document.createElement('style');
  style.textContent = `
    .cinema-track{position:relative;min-height:175vh;margin-inline:calc((min(1200px,calc(100vw - 40px)) - 100vw)/2);background:radial-gradient(ellipse at 76% 35%,#29322e 0,#111817 29%,#090d12 64%);border-bottom:1px solid #303a45}
    .cinema-track .hero{position:sticky;top:0;min-height:100svh;width:min(1200px,calc(100% - 40px));margin:auto;padding:46px 0;grid-template-columns:minmax(0,.93fr) minmax(0,1.07fr);gap:24px}
    .cinema-track h1{font-size:clamp(3.2rem,6.7vw,6.8rem);letter-spacing:-.085em;line-height:.96}
    .cinema-track .hero>div:first-child{position:relative;z-index:1}
    .cinema-track .hero>div:first-child>.tag{color:#e9c983;letter-spacing:.1em}
    .cinema-track .hero .actions{gap:10px;margin:24px 0}
    .cinema-track .hero .btn{border-radius:100px;padding:12px 18px}
    .cinema-track .scene{border-radius:26px;background:radial-gradient(ellipse at 50% 40%,#25352f 0,#141d20 38%,#0b1116 78%);box-shadow:0 28px 100px #0008;padding:20px;isolation:isolate}
    .cinema-track .stage{height:clamp(270px,37vw,440px);position:relative;display:block;perspective:none;overflow:hidden}
    .cinema-track .stage .sculpture{position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%) rotateY(35deg)}
    .cinema-ready .stage .sculpture{visibility:hidden}
    .cinema-canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
    .cinema-chip{position:absolute;z-index:1;pointer-events:none;font:650 10px/1.4 system-ui;letter-spacing:.12em;color:#e8dec6;border:1px solid #6c7669;border-radius:100px;padding:7px 10px;background:#111b20d9}
    .cinema-chip.a{top:12%;left:3%}.cinema-chip.b{right:3%;bottom:12%;color:#d2f5a4}
    .cinema-chapter{display:grid;grid-template-columns:1fr auto;gap:5px 12px;align-items:center;border-top:1px solid #3c4848;padding:14px 0 8px}
    .cinema-chapter strong{font-size:1.25rem;letter-spacing:-.04em}.cinema-chapter small{color:#b7c1cb;font-size:.78rem}.cinema-meter{grid-column:1/-1;height:2px;background:#3b4646;border-radius:4px;overflow:hidden}.cinema-meter i{display:block;height:100%;width:100%;transform:scaleX(var(--progress,.02));transform-origin:left;background:linear-gradient(90deg,#e3be78,#b9ef68)}
    .cinema-toggle{color:#f7f8fa;background:transparent;border:1px solid #75818a;border-radius:100px;padding:6px 12px;font-size:.78rem;cursor:pointer}.cinema-controls{display:flex;justify-content:space-between;align-items:center;gap:10px}.cinema-controls label{flex:1}.cinema-track .fine{max-width:60ch}.cinema-track .scene .fine{font-size:.76rem}
    @media(max-width:900px),(max-height:700px){.cinema-track{min-height:0}.cinema-track .hero{position:relative;min-height:0;top:auto;padding:42px 0}.cinema-track .stage{height:350px}}
    @media(max-width:760px){.cinema-track{margin-inline:-16px}.cinema-track .hero{width:calc(100% - 32px);grid-template-columns:1fr;gap:24px}.cinema-track h1{font-size:clamp(3rem,12vw,5.3rem)}.cinema-track .stage{height:290px}.cinema-track .scene{padding:14px}.cinema-track .hero .btn{padding:10px 15px}.cinema-chip{font-size:9px;padding:5px 7px}}
    @media(prefers-reduced-motion:reduce){.cinema-track{min-height:0}.cinema-track .hero{position:relative;min-height:0;top:auto}.cinema-meter i{transform:none}}
    .cinema-track.motion-off{min-height:0}.cinema-track.motion-off .hero{position:relative;min-height:0;top:auto}
  `;
  document.head.append(style);
  const track = document.createElement('div'); track.className='cinema-track';
  hero.before(track); track.append(hero); stage.append(canvas);
  const chipA=document.createElement('span'), chipB=document.createElement('span');
  chipA.className='cinema-chip a'; chipA.textContent='01 / STRENGTH'; chipB.className='cinema-chip b'; chipB.textContent='MADE FOR MANA LIFE'; stage.append(chipA,chipB);
  scene.querySelector('.scene-title span').textContent='Interactive 3D / 01';
  const chapter=document.createElement('div'); chapter.className='cinema-chapter'; chapter.setAttribute('aria-hidden','true');
  chapter.innerHTML='<strong>Train with purpose.</strong><small>01 / 03</small><div class="cinema-meter"><i></i></div>';
  stage.after(chapter);
  const toggle=document.createElement('button'); toggle.type='button'; toggle.className='cinema-toggle';
  const controls=document.createElement('div'); controls.className='cinema-controls';
  const label=scene.querySelector('label[for="rotation"]'); label.textContent='Rotate the 3D dumbbell'; label.before(controls); controls.append(label,toggle);
  scene.querySelector('.fine').textContent='Scroll to explore · drag the slider to rotate. Stylized 3D fitness object, not an anatomy model.';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'); let paused=false, pointer=0, progress=0, raf=0;
  const chapters=['Train with purpose.','Nourish your way.','Progress together.'];
  const mesh=[]; const tau=Math.PI*2;
  // Cylinders along the X axis. Actual 3D vertices, depth sorting and face lighting.
  function cylinder(x0,x1,r0,r1,material,n=48){
    for(let i=0;i<n;i++){const a=i*tau/n,b=(i+1)*tau/n; const v=(x,r,t)=>[x,r*Math.cos(t),r*Math.sin(t)];
      mesh.push({v:[v(x0,r0,a),v(x1,r1,a),v(x1,r1,b),v(x0,r0,b)],m:material});
    }
    for(const [x,r,sign] of [[x0,r0,-1],[x1,r1,1]]){const ring=[];for(let i=0;i<n;i++){const a=(sign>0?i:n-1-i)*tau/n;ring.push([x,r*Math.cos(a),r*Math.sin(a)]);}mesh.push({v:ring,m:material});}
  }
  cylinder(-1.3,1.3,.21,.21,'steel');
  for(let i=0;i<19;i++){const x=-.85+i*.094;cylinder(x,x+.034,.235,.235,'grip',24);}
  for(const s of [-1,1]){const band=(a,b,r0,r1,m)=>s===1?cylinder(a,b,r0,r1,m):cylinder(-b,-a,r1,r0,m);band(1.02,1.19,.42,.65,'gold');band(1.19,1.29,.65,.91,'gold');band(1.29,1.60,.91,.91,'black');band(1.60,1.69,.91,.99,'gold');band(1.69,1.79,.99,.99,'gold');band(1.79,1.87,.99,.91,'gold');band(1.87,2.10,.91,.91,'black');band(2.10,2.19,.91,.72,'gold');band(2.19,2.23,.72,.48,'gold');band(2.23,2.26,.48,.48,'black');band(2.26,2.29,.25,.25,'gold');}
  const colors={gold:[201,163,91],black:[55,65,67],steel:[157,169,175],grip:[45,53,57]};
  function render(){raf=0;const rect=stage.getBoundingClientRect();if(rect.width<1||rect.height<1)return;const dpr=Math.min(devicePixelRatio||1,1.7),w=rect.width,h=rect.height;const cw=Math.round(w*dpr),ch=Math.round(h*dpr);if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch;}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const angle=(Number(slider.value)-35)*Math.PI/180+.65+progress*2.0+pointer*.25, tilt=-.26+progress*.31, roll=-.34+progress*.55;const scale=Math.min(w/5.9,h/3.9);const cx=w*.5,cy=h*.5;
    const rot=([x,y,z])=>{const a=x*Math.cos(angle)+z*Math.sin(angle),b=-x*Math.sin(angle)+z*Math.cos(angle),c=y*Math.cos(tilt)-b*Math.sin(tilt),d=y*Math.sin(tilt)+b*Math.cos(tilt);return[a*Math.cos(roll)-c*Math.sin(roll),a*Math.sin(roll)+c*Math.cos(roll),d];};
    const project=([x,y,z])=>{const f=7/(7-z);return[cx+x*scale*f,cy-y*scale*f];};
    const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.min(w,h)*.56);glow.addColorStop(0,'#d4b16a25');glow.addColorStop(.6,'#a4ba7a0c');glow.addColorStop(1,'#090d1200');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    for(let j=0;j<3;j++){ctx.beginPath();ctx.ellipse(cx,cy,w*(.35+j*.045),h*(.12+j*.038),-.38+progress*.45+j*.12,0,tau);ctx.strokeStyle=j===1?'#b9ef6840':'#e3be7838';ctx.lineWidth=1;ctx.stroke();}
    const faces=mesh.map(f=>{const v=f.v.map(rot);return{v,m:f.m,z:v.reduce((a,b)=>a+b[2],0)/v.length};}).sort((a,b)=>a.z-b.z);
    for(const f of faces){const [a,b,c]=f.v,u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const len=Math.hypot(...n)||1;n=n.map(x=>x/len);const light=.35+.65*Math.abs(n[0]*-.38+n[1]*.73+n[2]*.56);const shine=Math.pow(Math.abs(n[2]),12)*.22;const rgb=colors[f.m].map(x=>Math.min(255,Math.round(x*light+255*shine)));ctx.beginPath();f.v.forEach((p,i)=>{const q=project(p);if(i===0)ctx.moveTo(...q);else ctx.lineTo(...q);});ctx.closePath();ctx.fillStyle=`rgb(${rgb.join(',')})`;ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.65;ctx.stroke();}
    scene.classList.add('cinema-ready');
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(render);}
  function update(){const off=paused||reduced.matches;const rect=track.getBoundingClientRect();const travel=Math.max(1,track.offsetHeight-innerHeight);progress=off?0:Math.max(0,Math.min(1,-rect.top/travel));const i=Math.min(2,Math.floor(progress*3));chapter.querySelector('strong').textContent=chapters[i];chapter.querySelector('small').textContent=`0${i+1} / 03`;chapter.style.setProperty('--progress',String(Math.max(.02,progress)));schedule();}
  function motion(){const off=paused||reduced.matches;track.classList.toggle('motion-off',off);toggle.textContent=off?'Enable motion':'Pause motion';toggle.setAttribute('aria-pressed',String(off));toggle.disabled=reduced.matches;pointer=0;update();}
  toggle.addEventListener('click',()=>{paused=!paused;motion();});slider.addEventListener('input',schedule);stage.addEventListener('pointermove',e=>{if(paused||reduced.matches||e.pointerType==='touch')return;const r=stage.getBoundingClientRect();pointer=(e.clientX-r.left)/r.width-.5;schedule();});stage.addEventListener('pointerleave',()=>{pointer=0;schedule();});window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update,{passive:true});reduced.addEventListener('change',motion);motion();
})();
