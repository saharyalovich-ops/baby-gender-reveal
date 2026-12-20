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
    confetti(boy); try{partyMusic();}catch(e){}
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

/* ===== מוזיקה: שיר ערש ברקע + מנגינת מסיבה בחשיפה (WebAudio, בלי קבצים) ===== */
let audioCtx=null, lullabyTimer=null, lullabyOn=false, masterGain=null;
function ensureAudio(){
  if(!audioCtx){
    audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    masterGain=audioCtx.createGain(); masterGain.gain.value=0.9;
    const lp=audioCtx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=5200;
    masterGain.connect(lp); lp.connect(audioCtx.destination);
  }
  if(audioCtx.state==='suspended')audioCtx.resume();
  return audioCtx;
}
const NOTE={C4:261.63,D4:293.66,E4:329.63,F4:349.23,G4:392,A4:440,B4:493.88,C5:523.25,D5:587.33,E5:659.25,F5:698.46,G5:783.99,A5:880,C6:1046.5,G3:196,A3:220,F3:174.61,E3:164.81,D3:146.83,C3:130.81};
// מנגינת ערש עדינה בסגנון תיבת נגינה (מקורית), 3/4
const LULLABY=[
 ['E5',1],['G5',1],['C6',2],['B4',1],['A4',1],['G4',2],['E4',1],
 ['F4',1],['A4',1],['D5',2],['C5',1],['B4',1],['A4',2],['G4',1],
 ['E5',1],['G5',1],['C6',2],['A5',1],['G5',1],['E5',2],['D5',1],
 ['C5',1],['E5',1],['D5',2],['B4',1],['D5',1],['C5',3],
];
const LULLABY_BASS=['C3','G3','A3','E3','F3','C3','G3','D3','C3','G3','A3','E3','F3','G3','C3'];
function musicBox(freq,when,vol=0.16,dur=1.6){
  const o=audioCtx.createOscillator(),o2=audioCtx.createOscillator(),g=audioCtx.createGain();
  o.type='sine';o.frequency.value=freq;o2.type='sine';o2.frequency.value=freq*3;
  const g2=audioCtx.createGain();g2.gain.value=0.18;
  g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(vol,when+0.015);
  g.gain.exponentialRampToValueAtTime(0.0001,when+dur);
  o.connect(g);o2.connect(g2);g2.connect(g);g.connect(masterGain);
  o.start(when);o2.start(when);o.stop(when+dur);o2.stop(when+dur);
}
function startLullaby(){
  ensureAudio(); if(lullabyOn)return; lullabyOn=true;
  const beat=0.62; let nextTime=audioCtx.currentTime+0.1, idx=0, bar=0;
  const schedule=()=>{
    if(!lullabyOn)return;
    while(nextTime<audioCtx.currentTime+1.2){
      const [note,len]=LULLABY[idx];
      musicBox(NOTE[note],nextTime,0.15,1.8);
      if(idx%2===0)musicBox(NOTE[LULLABY_BASS[bar%LULLABY_BASS.length]]*2,nextTime,0.05,2.2);
      if(len>=2)bar++;
      nextTime+=beat*len; idx=(idx+1)%LULLABY.length;
      if(idx===0)nextTime+=beat*2; // נשימה בין סבבים
    }
    lullabyTimer=setTimeout(schedule,300);
  };
  schedule();
}
function stopLullaby(){lullabyOn=false;if(lullabyTimer)clearTimeout(lullabyTimer);}
function partyMusic(){
  ensureAudio(); stopLullaby();
  const t0=audioCtx.currentTime+0.05, beat=0.21;
  const fanfare=[['C5',0],['E5',1],['G5',2],['C6',3],['G5',5],['C6',6],['C6',8],['A5',9],['G5',10],['E5',11],['G5',12],['C6',14],['C6',16],['D5',17],['E5',18],['F5',19],['E5',20],['D5',21],['C5',22],['E5',24],['G5',25],['C6',27]];
  for(const [note,at] of fanfare){
    const when=t0+at*beat;
    for(const det of [0,4]){
      const o=audioCtx.createOscillator(),g=audioCtx.createGain();
      o.type='sawtooth';o.frequency.value=NOTE[note];o.detune.value=det;
      const f=audioCtx.createBiquadFilter();f.type='lowpass';f.frequency.value=2600;
      g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(0.07,when+0.03);
      g.gain.setValueAtTime(0.07,when+beat*1.4);g.gain.linearRampToValueAtTime(0,when+beat*1.9);
      o.connect(f);f.connect(g);g.connect(masterGain);o.start(when);o.stop(when+beat*2);
    }
    musicBox(NOTE[note]*2,when,0.05,0.7);
  }
  // תופים ומחיאות
  for(let i=0;i<32;i++){
    const when=t0+i*beat;
    const buf=audioCtx.createBuffer(1,audioCtx.sampleRate*0.08,audioCtx.sampleRate);
    const d=buf.getChannelData(0);for(let j=0;j<d.length;j++)d[j]=(Math.random()*2-1)*(1-j/d.length);
    const src=audioCtx.createBufferSource();src.buffer=buf;
    const f=audioCtx.createBiquadFilter();f.type=i%4===0?'lowpass':'highpass';f.frequency.value=i%4===0?300:5000;
    const g=audioCtx.createGain();g.gain.value=i%2?0.05:0.12;
    src.connect(f);f.connect(g);g.connect(masterGain);src.start(when);
  }
}
