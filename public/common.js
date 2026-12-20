const $ = s => document.querySelector(s);
function balloons(){
  const colors=['#60a5fa','#f472b6','#a78bfa','#fbbf24','#34d399'];
  for(let i=0;i<14;i++){
    const b=document.createElement('div'); b.className='balloon';
    b.style.left=(Math.random()*96)+'vw';
    b.style.background=colors[i%colors.length];
    b.style.animationDuration=(11+Math.random()*12)+'s';
    b.style.animationDelay=(-Math.random()*16)+'s';
    document.body.appendChild(b);
  }
}
function renderBars(state){
  const pct=n=>state.total?Math.round(n/state.total*100):0;
  if($('#boyFill')){$('#boyFill').style.width=pct(state.boy)+'%';$('#girlFill').style.width=pct(state.girl)+'%';
    $('#boyPct').textContent=pct(state.boy)+'% · '+state.boy;
    $('#girlPct').textContent=pct(state.girl)+'% · '+state.girl;
    $('#total').textContent=state.total;}
  if($('#chips')){$('#chips').innerHTML=state.voters.map(v=>`<span class="chip ${v.choice}">${escapeHtml(v.name)} ${v.choice==='boy'?'💙':'💗'}</span>`).join('');}
  if($('#title')&&state.title)$('#title').textContent=state.title;
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let revealedShown=false;
function maybeReveal(state){
  if(state.status==='revealed'&&state.revealedGender&&!revealedShown){
    revealedShown=true;
    const boy=state.revealedGender==='boy';
    const o=$('#revealOverlay');
    o.className='show '+(boy?'boy':'girl');
    o.innerHTML=`<div><div class="emoji">${boy?'👶💙':'👶💗'}</div><div class="big">${boy?'זה בן!':'זו בת!'}</div><div style="font-size:1.6rem">מזל טוב! 🎉</div></div>`;
    confetti(boy);
  }
}
function confetti(boy){
  const c=$('#confetti'),ctx=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;
  const colors=boy?['#fff','#93c5fd','#2563eb','#fbbf24']:['#fff','#fbcfe8','#db2777','#fbbf24'];
  const ps=Array.from({length:260},()=>({x:Math.random()*c.width,y:-20-Math.random()*c.height*.5,w:6+Math.random()*8,h:10+Math.random()*12,vy:2.5+Math.random()*4,vx:-2+Math.random()*4,r:Math.random()*Math.PI,vr:-.1+Math.random()*.2,color:colors[Math.floor(Math.random()*colors.length)]}));
  const start=Date.now();
  (function frame(){
    ctx.clearRect(0,0,c.width,c.height);
    for(const p of ps){p.y+=p.vy;p.x+=p.vx;p.r+=p.vr;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillStyle=p.color;ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h);ctx.restore();}
    if(Date.now()-start<7000)requestAnimationFrame(frame);else ctx.clearRect(0,0,c.width,c.height);
  })();
}
function listen(code,onState){
  const es=new EventSource(`/api/rooms/${code}/events`);
  es.onmessage=e=>{const s=JSON.parse(e.data);renderBars(s);maybeReveal(s);if(onState)onState(s);};
  return es;
}
const barsHtml=`<div class="bars">
 <div class="bar-row"><span>💙 בן</span><div class="track"><div id="boyFill" class="fill boy"></div></div><span id="boyPct">0%</span></div>
 <div class="bar-row"><span>💗 בת</span><div class="track"><div id="girlFill" class="fill girl"></div></div><span id="girlPct">0%</span></div>
</div><p class="sub">סך הכול מנחשים: <b id="total">0</b></p><div id="chips" class="chips"></div>`;
