(() => {
  const canvas = document.querySelector('#game'), ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const ui = {speed:$('speed'),gear:$('gear'),bar:$('speedBar'),pos:$('position'),timer:$('timer'),lap:$('lap'),damage:$('damageText'),damageBar:$('damageBar'),toast:$('toast'),repair:$('repairPrompt'),district:$('district'),start:$('startOverlay'),finish:$('finishOverlay')};
  let W=0,H=0,DPR=1,now=0,last=0,started=false,finished=false,muted=false;
  const S={speed:0, steer:0, x:0, distance:0, time:0, damage:0, shake:0, flash:0, drift:0, nearPit:false, best:0, rank:4};
  const keys={},touch={left:false,right:false,gas:false,brake:false};
  let seed=72931; const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  const buildings=[];
  for(let side of [-1,1]) for(let i=0;i<27;i++) buildings.push({side,z:i/27,w:20+rand()*55,h:45+rand()*170,depth:12+rand()*24,hue:rand(),lit:rand(),windows:Array.from({length:18},()=>rand())});
  const racers=Array.from({length:11},(_,i)=>({x:(i%2?1:-1)*(0.18+rand()*.65),z:rand()*.9+.08,speed:130+rand()*135,color:['#ed465c','#f0b52f','#34d8da','#9d70ff','#e9eef2','#65c870'][i%6],name:['KAZU','MIKA','REN','YUKI','TAK','SORA','JIN','AKI','RYO','EMI','DAI'][i]}));
  const pits=[.34,.73];
  function resize(){DPR=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;canvas.width=Math.floor(W*DPR);canvas.height=Math.floor(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0)}
  addEventListener('resize',resize);resize();
  function poly(points,fill,stroke=null,width=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}}
  function line(points,color,width=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  function roadCurve(depth){return Math.sin((S.distance*.000095)+depth*2.35)*.28+Math.sin(S.distance*.000037+depth*4)*.11}
  function roadAt(y){let horizon=H*.355,p=clamp((y-horizon)/(H-horizon),0,1),curve=roadCurve(1-p);return {p,cx:W*.5+curve*W*.48-S.x*W*.21,width:W*(.065+.55*p),y}}
  function roundedRect(x,y,w,h,r,fill){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill()}
  function drawSky(){
    const grad=ctx.createLinearGradient(0,0,0,H*.63);grad.addColorStop(0,'#080c1b');grad.addColorStop(.52,'#202344');grad.addColorStop(1,'#c54b69');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H*.67);
    const glow=ctx.createRadialGradient(W*.5,H*.36,2,W*.5,H*.36,W*.52);glow.addColorStop(0,'#ffb16d38');glow.addColorStop(.38,'#b34c8650');glow.addColorStop(1,'#11152b00');ctx.fillStyle=glow;ctx.fillRect(0,0,W,H*.65);
    // Distant city silhouettes and windows
    const horizon=H*.355;
    for(let i=0;i<29;i++){let x=i*W/25-W*.04,ww=W*.024+((i*37)%19),hh=H*(.07+((i*29)%17)/100);let y=horizon-hh;ctx.fillStyle=i%3?'#11172b':'#151a32';ctx.fillRect(x,y,ww,hh);ctx.fillStyle='#ffcb7830';for(let wy=y+8;wy<horizon-5;wy+=9)for(let wx=x+4;wx<x+ww-2;wx+=8)if(((wx+wy+i)%4)<2)ctx.fillRect(wx,wy,2,3)}
    // Tokyo tower silhouette in the distance
    ctx.save();ctx.translate(W*.79,horizon+4);ctx.fillStyle='#17172c';poly([[-5,0],[0,-H*.22],[5,0]],'#17172c');ctx.fillRect(-13,-H*.12,26,3);ctx.fillRect(-9,-H*.17,18,3);ctx.fillRect(-3,-H*.23,6,H*.23);ctx.restore();
    // atmospheric horizon haze
    const haze=ctx.createLinearGradient(0,H*.29,0,H*.45);haze.addColorStop(0,'#f46b8c00');haze.addColorStop(1,'#f46b8c40');ctx.fillStyle=haze;ctx.fillRect(0,H*.29,W,H*.17);
  }
  function drawCity(){
    const horizon=H*.355;
    for(const b of buildings){let z=(b.z+S.distance*.00013)%1, p=1-z, scale=.18+p*1.35, x=W*.5+b.side*(W*.11+p*W*.67), w=b.w*scale, h=b.h*scale, y=horizon-h+Math.sin(z*12)*3;
      if(x<-w-5||x>W+w+5)continue;
      let base=b.hue>.78?'#25203e':b.hue>.56?'#18253b':'#131a30';ctx.fillStyle=base;ctx.fillRect(x,y,w,h);
      ctx.fillStyle='#ffffff0b';ctx.fillRect(x,y,w,Math.max(2,2*scale));
      const rows=Math.floor(h/(8*scale)),cols=Math.floor(w/(8*scale));for(let r=1;r<rows;r++)for(let c=0;c<cols;c++){let on=b.windows[(r*7+c*3)%b.windows.length]>.27;if(on){ctx.fillStyle=b.windows[(r+c)%b.windows.length]>.79?'#ff8b6a99':'#63d6e166';ctx.fillRect(x+4*scale+c*8*scale,y+r*8*scale,2.4*scale,3.8*scale)}}
      // luminous storefronts and signs
      if(p>.35&&b.lit>.48){ctx.shadowBlur=10*scale;ctx.shadowColor=b.hue>.5?'#ff4e8a':'#39e9ed';ctx.fillStyle=b.hue>.5?'#ff4e8a':'#3be5ed';ctx.fillRect(x+(b.side<0?w-2*scale:2*scale),y+h*.35,2*scale,h*.18);ctx.shadowBlur=0;}
      if(p>.68&&b.lit>.66){ctx.save();ctx.translate(x+w*.6,y+h*.54);ctx.scale(scale,scale);ctx.fillStyle='#080b19e8';ctx.fillRect(-2,-8,32,12);ctx.strokeStyle=b.hue>.5?'#ff4e8a':'#53f5f2';ctx.strokeRect(-2,-8,32,12);ctx.fillStyle='#f8f2f3';ctx.font='bold 6px sans-serif';ctx.fillText(['東京','RAMEN','湾岸'][Math.floor(b.hue*3)],1,0);ctx.restore()}
    }
  }
  function drawRoad(){
    const horizon=H*.355;
    ctx.fillStyle='#10151f';ctx.fillRect(0,horizon,W,H-horizon);
    // roadside ground
    const ground=ctx.createLinearGradient(0,horizon,0,H);ground.addColorStop(0,'#252537');ground.addColorStop(.45,'#171c27');ground.addColorStop(1,'#0e121b');ctx.fillStyle=ground;ctx.fillRect(0,horizon,W,H-horizon);
    const top=roadAt(horizon),bottom=roadAt(H+5),half=bottom.width;
    // road shadow, asphalt and edge barriers
    poly([[top.cx-top.width,horizon],[top.cx+top.width,horizon],[bottom.cx+half,H],[bottom.cx-half,H]],'#080b12');
    const asphalt=ctx.createLinearGradient(0,horizon,0,H);asphalt.addColorStop(0,'#343541');asphalt.addColorStop(.45,'#282b34');asphalt.addColorStop(1,'#20232c');poly([[top.cx-top.width*.98,horizon],[top.cx+top.width*.98,horizon],[bottom.cx+half*.98,H],[bottom.cx-half*.98,H]],asphalt);
    // fine asphalt grain
    for(let i=0;i<80;i++){let y=horizon+((i*73+S.distance*.23)%(H-horizon)),r=roadAt(y),x=r.cx+Math.sin(i*17+S.distance*.01)*r.width*.88;ctx.fillStyle=i%2?'#ffffff0a':'#00000012';ctx.fillRect(x,y,1+r.p*2,1)}
    // rumble strips, red and cream blocks
    for(let i=0;i<28;i++){let z=((i/28+S.distance*.00048)%1),y=horizon+Math.pow(z,1.52)*(H-horizon),r=roadAt(y),w=2+r.p*10;let c=i%2?'#ede7d4':'#e94d65';poly([[r.cx-r.width-w,y],[r.cx-r.width,y],[r.cx-r.width,y+3+r.p*10],[r.cx-r.width-w,y+3+r.p*10]],c);poly([[r.cx+r.width,y],[r.cx+r.width+w,y],[r.cx+r.width+w,y+3+r.p*10],[r.cx+r.width,y+3+r.p*10]],c)}
    // lane stripes dashed, transformed down the road
    for(let lane=1;lane<=2;lane++)for(let i=0;i<18;i++){let z=((i/18+S.distance*.0007)%1);if(z>.95)continue;let y=horizon+Math.pow(z,1.7)*(H-horizon),r=roadAt(y),laneX=r.cx-r.width+(r.width*2*lane/3),thick=1+r.p*5,len=(H-horizon)*(.012+r.p*.034);ctx.fillStyle='#f7f1df';ctx.globalAlpha=.42+r.p*.44;ctx.fillRect(laneX-thick/2,y,thick,len);ctx.globalAlpha=1}
    // reflective puddle glints
    for(let i=0;i<9;i++){let y=horizon+((i*117+S.distance*.31)%(H-horizon)),r=roadAt(y),x=r.cx+Math.sin(i*7+S.distance*.001)*r.width*.7;ctx.fillStyle='#91e5ec22';ctx.fillRect(x,y,2+r.p*11,1+r.p*2)}
  }
  function drawStreetProps(){
    const horizon=H*.355;
    for(let i=0;i<9;i++){let z=((i/9+S.distance*.00062)%1),y=horizon+Math.pow(z,1.8)*(H-horizon),r=roadAt(y),scale=.22+r.p*1.35;
      for(let side of [-1,1]){let x=r.cx+side*(r.width+W*.025*scale),height=H*.13*scale;
        // metal streetlight with bloom
        ctx.strokeStyle='#202b3b';ctx.lineWidth=1+scale*2;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-height);ctx.lineTo(x-side*height*.42,y-height);ctx.stroke();
        ctx.shadowBlur=14*scale;ctx.shadowColor=i%2?'#ff477d':'#5cf5f3';ctx.fillStyle=i%2?'#ff8baf':'#a3ffff';ctx.fillRect(x-side*height*.42-2*scale,y-height-1*scale,5*scale,2.4*scale);ctx.shadowBlur=0;
        // low concrete barrier segments
        ctx.fillStyle='#747a84';ctx.fillRect(x-side*13*scale,y-3*scale,15*scale,4*scale);ctx.fillStyle='#ff4d65';ctx.fillRect(x-side*13*scale,y-3*scale,3*scale,4*scale);
      }
    }
    // distinctive roadside repair garage, shown as a landmark on approach
    const lapPhase=(S.distance%3900)/3900, pitDelta=Math.min(...pits.map(p=>Math.abs(p-lapPhase)));
    S.nearPit=pitDelta<.04;
    if(pitDelta<.21){let progress=1-pitDelta/.21, scale=.18+progress*.55, x=W*.82, y=H*.53;
      ctx.save();ctx.globalAlpha=.35+progress*.65;ctx.fillStyle='#111526';ctx.fillRect(x,y,110*scale,55*scale);poly([[x-8*scale,y],[x+52*scale,y-30*scale],[x+118*scale,y]],'#272a3b');ctx.fillStyle='#0a111d';ctx.fillRect(x+10*scale,y+13*scale,89*scale,42*scale);ctx.fillStyle='#59f4f4';ctx.fillRect(x+21*scale,y+20*scale,60*scale,3*scale);ctx.fillStyle='#f0f3f5';ctx.font=`${Math.max(6,9*scale)}px monospace`;ctx.fillText('REPAIR',x+27*scale,y+34*scale);ctx.fillStyle='#ff4e8a';ctx.fillRect(x+12*scale,y+42*scale,84*scale,2*scale);ctx.restore();
    }
  }
  function drawCar(x,y,scale,color,opts={}){
    const w=34*scale,h=65*scale,damage=opts.damage||0,player=!!opts.player;
    ctx.save();ctx.translate(x,y);if(opts.angle)ctx.rotate(opts.angle);
    // ground shadow
    ctx.fillStyle='#0009';ctx.beginPath();ctx.ellipse(0,h*.36,w*.8,h*.26,0,0,Math.PI*2);ctx.fill();
    // underglow
    ctx.shadowBlur=16*scale;ctx.shadowColor=player?'#42f2ef':'#ff396e';ctx.fillStyle=player?'#2cebed33':'#ff396e24';ctx.fillRect(-w*.54,h*.05,w*1.08,h*.54);ctx.shadowBlur=0;
    // tires and sidewalls
    const tire='#090a0d';roundedRect(-w*.61,-h*.23,w*.23,h*.3,3*scale,tire);roundedRect(w*.38,-h*.23,w*.23,h*.3,3*scale,tire);roundedRect(-w*.61,h*.23,w*.23,h*.3,3*scale,tire);roundedRect(w*.38,h*.23,w*.23,h*.3,3*scale,tire);
    // body contour, dents bend the side and hood progressively
    let dent=damage*scale*8;poly([[-w*.46,-h*.46],[-w*.31,-h*.55],[w*.31,-h*.55],[w*.46,-h*.46],[w*.53,-h*.18],[w*.48,0],[w*.52,h*.25],[w*.4,h*.49],[-w*.4,h*.49],[-w*.52,h*.25],[-w*.48,0],[-w*.53,-h*.18]],color,'#11151d',1.5*scale);
    if(damage>.12){poly([[-w*.44,-h*.35],[-w*.4,-h*.44],[-w*.18,-h*.45],[-w*.29,-h*.3],[-w*.47,-h*.26]],'#080b13aa');line([[-w*.42,-h*.33],[-w*.24,-h*.4],[-w*.1,-h*.38]],'#bec0bd77',Math.max(1,scale));poly([[w*.46,h*.13],[w*.37,h*.08-dent],[w*.29,h*.22],[w*.45,h*.29]],'#080b13b8');line([[w*.43,h*.17],[w*.34,h*.2],[w*.29,h*.29]],'#a6a7a788',Math.max(1,scale))}
    // hood highlights
    let shine=ctx.createLinearGradient(-w/2,0,w/2,0);shine.addColorStop(0,'#ffffff11');shine.addColorStop(.45,'#ffffff62');shine.addColorStop(1,'#00000022');poly([[-w*.36,-h*.45],[w*.36,-h*.45],[w*.28,-h*.15],[-w*.28,-h*.15]],shine);
    // windshield and roof glass
    poly([[-w*.31,-h*.14],[-w*.23,-h*.37],[w*.23,-h*.37],[w*.31,-h*.14]],'#152231');poly([[-w*.28,-h*.16],[-w*.21,-h*.34],[0,-h*.34],[0,-h*.16]],'#8ce5e844');line([[-w*.27,-h*.14],[w*.27,-h*.14]],'#d5faff77',1*scale);
    poly([[-w*.29,h*.2],[-w*.22,h*.04],[w*.22,h*.04],[w*.29,h*.2]],'#17212d');
    // tail lamps / headlights depending on racer orientation
    ctx.shadowBlur=10*scale;ctx.shadowColor='#ff244d';ctx.fillStyle='#ff315d';ctx.fillRect(-w*.4,h*.37,w*.23,3.8*scale);ctx.fillRect(w*.17,h*.37,w*.23,3.8*scale);ctx.shadowBlur=0;
    ctx.fillStyle='#edf8ff';ctx.fillRect(-w*.38,-h*.49,w*.18,2.4*scale);ctx.fillRect(w*.2,-h*.49,w*.18,2.4*scale);
    // rear spoiler on player car
    if(player){ctx.fillStyle='#161a24';ctx.fillRect(-w*.52,h*.25,w*1.04,2.4*scale);ctx.fillRect(-w*.43,h*.19,2*scale,8*scale);ctx.fillRect(w*.38,h*.19,2*scale,8*scale)}
    ctx.restore();
  }
  function drawTraffic(){
    const horizon=H*.355;
    for(const c of racers){c.z-=((S.speed+c.speed*.38)*.0000028);if(c.z<.02){c.z=.92+rand()*.1;c.x=(rand()-.5)*1.3}
      if(c.z<.04||c.z>.97)continue;let y=horizon+Math.pow(c.z,1.65)*(H-horizon),r=roadAt(y),scale=.2+c.z*.72,x=r.cx+c.x*r.width*.74;
      if(x<-80||x>W+80)continue;drawCar(x,y,scale,c.color,{angle:0});if(c.z>.45&&Math.abs(c.x-S.x)<.12){ctx.fillStyle='#e3e9f2';ctx.font=`${Math.max(7,8*scale)}px monospace`;ctx.textAlign='center';ctx.fillText(c.name,x,y-46*scale);ctx.textAlign='left'}
    }
  }
  function drawPlayer(){let y=H*.82,r=roadAt(y),x=r.cx+S.x*r.width*.72;drawCar(x,y,Math.min(1.48,H/550),S.damage>.72?'#9b4351':'#dce4e9',{player:true,damage:S.damage,angle:S.steer*.09});
    if(S.drift>.1){ctx.globalAlpha=S.drift*.27;ctx.fillStyle='#e1ecff';for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(x+(rand()-.5)*60,y+28+i*7,8+i*2,2+i*.35,-.3,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1}
  }
  function drawSpeedEffects(){if(S.speed>180){let amount=(S.speed-180)/220;ctx.globalAlpha=amount*.23;ctx.strokeStyle='#c2fbff';ctx.lineWidth=1;for(let i=0;i<19;i++){let x=rand()*W,y=H*.48+rand()*H*.49;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(x<W*.5?-1:1)*(8+amount*34),y+22+rand()*48);ctx.stroke()}ctx.globalAlpha=1}
    if(S.flash>0){ctx.fillStyle=`rgba(255,66,100,${S.flash*.16})`;ctx.fillRect(0,0,W,H)}
  }
  function render(){ctx.save();if(S.shake>.1)ctx.translate((rand()-.5)*S.shake,(rand()-.5)*S.shake);ctx.clearRect(-10,-10,W+20,H+20);drawSky();drawCity();drawRoad();drawStreetProps();drawTraffic();drawPlayer();drawSpeedEffects();ctx.restore()}
  let audioCtx=null,engineOsc=null,engineGain=null;
  function toggleAudio(){muted=!muted;$('soundBtn').innerHTML=muted?'♫ <span>SOUND OFF</span>':'♫ <span>SOUND ON</span>';if(!audioCtx){try{audioCtx=new (window.AudioContext||window.webkitAudioContext)();engineOsc=audioCtx.createOscillator();engineGain=audioCtx.createGain();engineOsc.type='sawtooth';engineOsc.frequency.value=55;engineGain.gain.value=0;engineOsc.connect(engineGain);engineGain.connect(audioCtx.destination);engineOsc.start()}catch(e){muted=true}}if(audioCtx)engineGain.gain.setTargetAtTime(muted?0:.025,audioCtx.currentTime,.08)}
  function startRace(){started=true;finished=false;S.speed=0;S.time=0;S.distance=0;S.damage=0;S.x=0;ui.start.classList.add('hidden');ui.finish.classList.add('hidden');}
  function repair(){if(S.nearPit&&S.damage>.01){S.damage=0;S.speed=Math.min(S.speed,95);toast('PIT STOP','Bodywork repaired · fresh tyres');ui.repair.classList.remove('show')}}
  let toastTimer=0;function toast(title,copy){ui.toast.querySelector('b').textContent=title;ui.toast.querySelector('span').textContent=copy;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),1650)}
  function update(dt){now+=dt;S.shake=Math.max(0,S.shake-dt*20);S.flash=Math.max(0,S.flash-dt*1.6);if(!started||finished)return;
    const gas=keys.KeyW||keys.ArrowUp||touch.gas,brake=keys.KeyS||keys.ArrowDown||touch.brake,left=keys.KeyA||keys.ArrowLeft||touch.left,right=keys.KeyD||keys.ArrowRight||touch.right,drift=keys.Space;
    if(gas)S.speed+=120*dt;else S.speed-=19*dt;if(brake)S.speed-=185*dt;S.speed=clamp(S.speed,0,315);
    let target=(right?1:0)-(left?1:0);S.steer+=(target-S.steer)*Math.min(1,dt*8);S.drift=drift&&Math.abs(S.steer)>.2?1:Math.max(0,S.drift-dt*2);
    S.x+=S.steer*dt*(.52+S.speed/240)*(S.drift?1.55:1);S.x*=1-dt*.17;
    if(Math.abs(S.x)>.84){S.x=clamp(S.x,-1.2,1.2);S.speed=Math.max(65,S.speed-55*dt);if(Math.random()<dt*.55){S.damage=Math.min(1,S.damage+.015);S.shake=5;S.flash=.5}}
    // Pack traffic closes and passes as you race through the field
    for(const c of racers){c.z-=(S.speed-c.speed*.72)*dt*.00013;if(c.z<.08){c.z=.96+rand()*.16;c.x=(rand()-.5)*1.45}if(c.z>.76&&c.z<.84&&Math.abs(c.x-S.x)<.17&&Math.random()<dt*.42){c.z=.55;S.speed=Math.max(35,S.speed-34);S.damage=Math.min(1,S.damage+.12);S.shake=11;S.flash=1;toast('CONTACT!','Panel dented · keep it clean')}}
    S.distance+=S.speed*dt*.69;S.time+=dt;
    const lap=Math.floor(S.distance/3900)+1;ui.lap.innerHTML=`${String(Math.min(lap,3)).padStart(2,'0')} <span>/ 03</span>`;
    if(S.distance>=11700){finished=true;ui.finish.classList.remove('hidden');let place=S.damage>.7?'ROUGH FINISH.':'NICE DRIVE.';$('finishTitle').textContent=place;$('finishCopy').textContent=`Finished the night run · ${formatTime(S.time)} · Bodywork ${Math.round((1-S.damage)*100)}%`;}
    let rank=1+racers.filter(c=>c.z<.63).length;rank=clamp(rank,1,12);ui.pos.innerHTML=`${String(rank).padStart(2,'0')}<span>/12</span>`;ui.pos.nextElementSibling.firstElementChild.style.width=`${Math.max(8,((12-rank)/11)*100)}%`;
    const shown=Math.round(S.speed),gear=shown<35?1:shown<90?2:shown<145?3:shown<205?4:shown<265?5:6;ui.speed.textContent=String(shown).padStart(3,'0');ui.gear.textContent=gear;ui.bar.style.width=`${(S.speed/315)*100}%`;
    ui.damage.textContent=`${Math.round((1-S.damage)*100)}%`;ui.damage.style.color=S.damage>.6?'#ff6485':S.damage>.3?'#ffc76e':'#76f6bf';ui.damageBar.style.width=`${(1-S.damage)*100}%`;ui.damageBar.style.background=S.damage>.6?'#ff4e8a':S.damage>.3?'#ffc76e':'#76f6bf';ui.timer.textContent=formatTime(S.time);
    let phase=(S.distance%3900)/3900;ui.district.textContent=phase<.32?'SHIBUYA · CENTRAL LOOP':phase<.68?'SHINJUKU · NEON MILE':'BAYFRONT · EXPRESSWAY';ui.repair.classList.toggle('show',S.nearPit&&S.damage>.01);
    if(audioCtx&&engineOsc){engineOsc.frequency.setTargetAtTime(48+S.speed*.62,audioCtx.currentTime,.06);engineGain.gain.setTargetAtTime(muted?0:(started?.018:0),audioCtx.currentTime,.08)}
  }
  function formatTime(s){let m=Math.floor(s/60),sec=Math.floor(s%60),cs=Math.floor((s%1)*100);return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${String(cs).padStart(2,'0')}`}
  addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();keys[e.code]=true;if(e.code==='KeyR')repair();if(e.code==='Enter'&&!started)startRace()});
  addEventListener('keyup',e=>keys[e.code]=false);
  $('startBtn').addEventListener('click',()=>{startRace();if(!audioCtx){muted=true;toggleAudio()}else if(audioCtx.state==='suspended')audioCtx.resume()});$('restartBtn').addEventListener('click',startRace);$('soundBtn').addEventListener('click',toggleAudio);
  document.querySelectorAll('.touch-controls button').forEach(button=>{const key=button.dataset.control;button.addEventListener('pointerdown',e=>{e.preventDefault();touch[key]=true;button.setPointerCapture(e.pointerId)});const release=e=>{e.preventDefault();touch[key]=false};button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',()=>touch[key]=false)});
  function frame(t){let dt=Math.min(.04,(t-last)/1000||0);last=t;update(dt);render();requestAnimationFrame(frame)}requestAnimationFrame(frame);
})();
