(() => {
'use strict';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;
const W = 640, H = 360, FLOOR = 296, WORLD = 3900;
const $ = id => document.getElementById(id);
const ui = { hud:$('hud'), boss:$('boss-hud'), title:$('title-screen'), how:$('how-screen'), pause:$('pause-screen'), result:$('result-screen'), toast:$('toast'), combo:$('combo-pop') };
const input = { left:false, right:false, jump:false, punch:false, kick:false, special:false, dash:false };
let mode='title', player, enemies=[], coins=[], pickups=[], particles=[], scenery=[], bullets=[], camera=0, frame=0, elapsed=0, runCoins=0, totalCoins=0, best=0, audioCtx=null, muted=false, shake=0, combo=0, comboTimer=0, toastTimer=0, bossDefeated=false;
try { const save=JSON.parse(localStorage.getItem('neonBrawlerSave')||'{}'); totalCoins=save.coins||0; best=save.best||0; } catch(_) {}
$('best-score').textContent=String(best).padStart(4,'0');
function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));}
function line(x,y,w,c){rect(x,y,w,1,c)}
function text(s,x,y,size,color,align='left',font='monospace'){ctx.fillStyle=color;ctx.font=`bold ${size}px ${font}`;ctx.textAlign=align;ctx.fillText(s,Math.round(x),Math.round(y));ctx.textAlign='left';}
function sound(freq=220,dur=.07,type='square',vol=.035,slide=0){if(muted)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type=type;o.frequency.value=freq;o.frequency.exponentialRampToValueAtTime(Math.max(30,freq+slide),audioCtx.currentTime+dur);g.gain.setValueAtTime(vol,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);}catch(_){}}
function toast(msg,duration=110){ui.toast.textContent=msg;ui.toast.classList.add('show');toastTimer=duration;}
function hideOverlays(){ui.title.hidden=true;ui.how.hidden=true;ui.pause.hidden=true;ui.result.hidden=true;}
function updateHud(){if(!player)return;$('health-fill').style.width=`${Math.max(0,player.hp)}%`;$('health-text').textContent=Math.ceil(player.hp);$('energy-fill').style.width=`${Math.max(0,player.en)}%`;$('energy-text').textContent=Math.floor(player.en);$('coin-count').textContent=String(totalCoins+runCoins).padStart(3,'0');$('life-count').textContent=String(player.lives).padStart(2,'0');$('progress-fill').style.width=`${Math.min(100,player.x/(WORLD-220)*100)}%`;}
function makePlayer(){return {x:70,y:FLOOR-39,vx:0,vy:0,w:22,h:39,hp:100,en:100,lives:3,face:1,onGround:true,jumps:0,state:'idle',anim:0,attack:0,attackType:'',attackHits:new Set(),hurt:0,invuln:0,dash:0,combo:0,score:0,checkpoint:70,staminaTick:0};}
function resetGame(){player=makePlayer();camera=0;frame=0;elapsed=0;runCoins=0;combo=0;comboTimer=0;shake=0;bossDefeated=false;enemies=[];coins=[];pickups=[];particles=[];makeLevel();mode='playing';hideOverlays();ui.hud.hidden=false;ui.boss.hidden=true;ui.combo.hidden=true;updateHud();toast('CLEAR THE BLOCK!',100);sound(430,.13,'square',.04,160);}
function makeLevel(){
  const addEnemy=(x,type='punk')=>enemies.push({x,y:FLOOR-36,w:type==='boss'?40:23,h:type==='boss'?52:36,vx:0,vy:0,hp:type==='boss'?180:type==='bruiser'?70:type==='gunner'?40:45,max:type==='boss'?180:type==='bruiser'?70:type==='gunner'?40:45,type,face:-1,state:'patrol',timer:50+Math.random()*40,attackCd:Math.random()*50,flash:0,stun:0,onGround:true,anim:0,blocking:false,dead:false,hitSet:new Set(),bossPhase:0});
  [[350,'punk'],[590,'gunner'],[880,'punk'],[1010,'bruiser'],[1360,'punk'],[1590,'gunner'],[1850,'bruiser'],[2080,'punk'],[2310,'punk'],[2580,'bruiser'],[2790,'gunner'],[3030,'punk'],[3210,'bruiser']].forEach(([x,t])=>addEnemy(x,t));
  addEnemy(3500,'boss');
  for(let i=0;i<31;i++){let x=160+i*104+(i%3)*15,y=FLOOR-28-(i%4===2?52:0);coins.push({x,y,taken:false,bob:i*.9});}
  for(let x of [710,1280,1930,2480,3090])pickups.push({x,y:FLOOR-18,type:x===1930?'heart':'energy',taken:false,bob:x*.03});
  scenery=[];for(let i=0;i<65;i++)scenery.push({x:i*83,y:220+(i*47%70),h:35+(i*29%80),w:34+(i*17%44),seed:i});bullets=[];
}
function startAttack(type){if(mode!=='playing'||player.hurt>0||player.attack>0||player.dash>0)return;if(type==='special'){if(player.en<20){toast('NOT ENOUGH ENERGY',55);sound(100,.08);return}player.en-=20;player.attack=24;player.attackType='special';player.attackHits.clear();player.vx=player.face*2.7;sound(120,.23,'sawtooth',.06,500);particles.push({x:player.x+11,y:player.y+20,vx:player.face*2,vy:-.3,life:18,max:18,color:'#63f6e1',kind:'wave'});}else{player.attack=type==='punch'?14:22;player.attackType=type;player.attackHits.clear();player.combo=type==='punch'?(player.combo%3)+1:0;player.vx*=.35;sound(type==='punch'?260:150,type==='punch'?.055:.09,'square',.035,type==='punch'?90:180);}}
function attackBox(){const reach=player.attackType==='kick'?30:player.attackType==='special'?46:25;return {x:player.face>0?player.x+player.w-1:player.x-reach+2,y:player.y+(player.attackType==='kick'?18:7),w:reach,h:player.attackType==='kick'?16:24};}
function emit(x,y,color,n=6,power=2){for(let i=0;i<n;i++)particles.push({x,y,vx:(Math.random()-.5)*power*2,vy:(Math.random()-.8)*power*2,life:12+Math.random()*12,max:24,color,kind:'spark'});}
function hitEnemy(e,damage,knock){e.hp-=damage;e.flash=8;e.stun=e.type==='boss'?9:20;e.state='hurt';e.vx=player.face*knock;e.hitSet.add(frame);shake=Math.max(shake,2);emit(e.x+e.w/2,e.y+e.h/2,'#fff0a5',7,2.4);sound(e.type==='boss'?115:190,.08,'square',.045,-60);combo++;comboTimer=100;if(combo>=2){ui.combo.hidden=false;$('combo-count').textContent=`x${Math.min(combo,99)}`;}if(e.hp<=0&&!e.dead){e.dead=true;e.state='dead';e.timer=30;runCoins+=e.type==='boss'?30:e.type==='bruiser'?5:3;player.score+=e.type==='boss'?1000:100;emit(e.x+e.w/2,e.y+e.h/2,e.type==='boss'?'#ff8a76':'#ff5e88',18,3);if(e.type==='boss'){bossDefeated=true;ui.boss.hidden=true;toast('IRON JACKAL DOWN!',180);sound(80,.4,'sawtooth',.07,500);}}}
const platforms=[{x:430,y:248,w:100,h:12},{x:1120,y:235,w:128,h:12},{x:1700,y:245,w:120,h:12},{x:2200,y:230,w:116,h:12},{x:2710,y:245,w:126,h:12},{x:3050,y:235,w:100,h:12}];
const hazards=[{x:750,w:60},{x:1460,w:54},{x:2420,w:66},{x:2900,w:54}];
function rectsOverlap(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}
function update(){if(mode!=='playing')return;frame++;elapsed++;if(toastTimer>0&&!--toastTimer)ui.toast.classList.remove('show');if(shake>0)shake*=.82;if(comboTimer>0)comboTimer--;else{combo=0;ui.combo.hidden=true;}
  const p=player;p.anim++;if(p.invuln>0)p.invuln--;if(p.hurt>0)p.hurt--;if(p.attack>0)p.attack--;if(p.dash>0)p.dash--;if(p.en<100&&frame%5===0)p.en=Math.min(100,p.en+.45);
  if(input.left){p.vx-=p.onGround?.55:.34;p.face=-1;}if(input.right){p.vx+=p.onGround?.55:.34;p.face=1;}p.vx=Math.max(-3.15,Math.min(3.15,p.vx));if(!input.left&&!input.right&&p.dash<=0)p.vx*=p.onGround?.74:.96;
  if(input.jump){input.jump=false;if(p.jumps<2){p.vy=p.jumps===0?-7.1:-6.3;p.jumps++;p.onGround=false;sound(p.jumps===1?290:420,.09,'square',.025,110);emit(p.x+p.w/2,p.y+p.h,'#a8f4e3',4,1.2);}}
  if(input.dash&&p.dash<=0&&p.en>=10){input.dash=false;p.en-=10;p.dash=10;p.vx=p.face*6.2;p.invuln=12;sound(220,.11,'sawtooth',.04,420);for(let n=0;n<4;n++)particles.push({x:p.x,y:p.y+18,vx:-p.face*(1+n*.4),vy:(n-1.5)*.4,life:12,max:12,color:'#69f5e1',kind:'spark'});}
  if(input.punch){input.punch=false;startAttack('punch');}if(input.kick){input.kick=false;startAttack('kick');}if(input.special){input.special=false;startAttack('special');}
  p.vy=Math.min(8,p.vy+.34);const oldY=p.y;p.x=Math.max(0,Math.min(WORLD-p.w,p.x+p.vx));p.y+=p.vy;p.onGround=false;
  if(p.y+p.h>=FLOOR){p.y=FLOOR-p.h;p.vy=0;p.onGround=true;p.jumps=0;}
  for(const plat of platforms){if(p.vy>=0&&oldY+p.h<=plat.y+3&&p.y+p.h>=plat.y&&p.x+p.w>plat.x&&p.x<plat.x+plat.w){p.y=plat.y-p.h;p.vy=0;p.onGround=true;p.jumps=0;}}
  if(p.y>H+30){damagePlayer(25);p.y=FLOOR-p.h;p.vy=0;}
  for(const hz of hazards){const active=Math.sin(frame*.09+hz.x)>.35;if(active&&p.x+p.w>hz.x&&p.x<hz.x+hz.w&&p.y+p.h>FLOOR-8&&p.invuln<=0)damagePlayer(13);}
  if(p.attack>0){const box=attackBox();for(const e of enemies){if(e.dead||p.attackHits.has(e))continue;if(rectsOverlap(box,e)){p.attackHits.add(e);const dmg=p.attackType==='special'?34:p.attackType==='kick'?24:13+(p.combo===3?10:0);hitEnemy(e,dmg,p.attackType==='kick'?4.2:p.attackType==='special'?5.4:3);}}}
  updateEnemies();
  for(const c of coins){if(!c.taken&&Math.abs((p.x+p.w/2)-c.x)<18&&Math.abs((p.y+p.h/2)-(c.y+Math.sin(frame*.08+c.bob)*3))<30){c.taken=true;runCoins++;player.score+=10;sound(650+Math.random()*180,.055,'square',.025,130);emit(c.x,c.y,'#ffe175',4,1.2);}}
  for(const item of pickups){if(!item.taken&&Math.abs(p.x+11-item.x)<21&&Math.abs(p.y+20-item.y)<26){item.taken=true;if(item.type==='heart'){p.hp=Math.min(100,p.hp+28);toast('VITALITY +28',70);sound(480,.18,'sine',.04,230);}else{p.en=Math.min(100,p.en+50);toast('ENERGY +50',70);sound(390,.15,'sine',.04,280);}emit(item.x,item.y,'#a9ffe0',12,2);}}
  for(const b of bullets){b.x+=b.vx;b.life--;if(b.life<=0||Math.abs(b.x-p.x)>900)b.dead=true;else if(rectsOverlap({x:b.x-4,y:b.y-3,w:8,h:6},{x:p.x,y:p.y,w:p.w,h:p.h})&&p.invuln<=0){b.dead=true;damagePlayer(9);}}
  bullets=bullets.filter(b=>!b.dead);particles=particles.filter(a=>a.life-->0);for(const a of particles){a.x+=a.vx;a.y+=a.vy;a.vy+=a.kind==='spark'?.05:0;a.vx*=.96;}
  camera=Math.max(0,Math.min(WORLD-W,p.x-W*.36));if(p.x>WORLD-215&&bossDefeated){finishRun();return;}
  updateHud();$('stage-name').textContent=p.x>3280?'THE LAST STOP':p.x>2200?'RAIL YARD':p.x>1100?'NIGHT MARKET':'LAST STOP';
}
function damagePlayer(amount){const p=player;if(p.invuln>0||mode!=='playing')return;p.hp-=amount;p.invuln=48;p.hurt=18;p.vx=-p.face*3.2;p.vy=-3.4;shake=6;combo=0;ui.combo.hidden=true;emit(p.x+11,p.y+18,'#ff7387',9,2.5);sound(105,.16,'sawtooth',.05,-50);if(p.hp<=0){p.lives--;if(p.lives>0){p.hp=65;p.x=p.checkpoint;p.y=FLOOR-p.h;p.vx=0;p.invuln=95;toast('BACK IN THE FIGHT!',95);}else{finishRun(false);}}updateHud();}
function updateEnemies(){const p=player;for(const e of enemies){e.anim++;if(e.flash>0)e.flash--;if(e.timer>0)e.timer--;if(e.stun>0)e.stun--;if(e.dead){e.vy+=.27;e.y=Math.min(FLOOR-e.h,e.y+e.vy);e.vx*=.86;continue;}if(e.x<camera-100||e.x>camera+W+130)continue;
    const dx=p.x-e.x,dist=Math.abs(dx);e.face=dx<0?-1:1;e.attackCd=Math.max(0,e.attackCd-1);if(e.stun>0){e.x+=e.vx;e.vx*=.88;continue;}
    if(e.type==='boss'){
      ui.boss.hidden=false;
      e.state='chase';if(dist<190&&e.attackCd<=0){e.bossPhase=(e.bossPhase+1)%3;if(e.bossPhase===0){e.state='windup';e.timer=25;e.attackCd=86;}else if(e.bossPhase===1){e.state='charge';e.timer=28;e.vx=e.face*4.1;e.attackCd=105;}else{e.state='windup';e.timer=35;e.attackCd=120;}}
      if(e.state==='windup'){e.vx*=.72;if(e.timer===1){if(e.bossPhase===2){shake=5;emit(e.x+20,FLOOR,'#ff725f',17,3);if(dist<102&&Math.abs(p.y-e.y)<55)damagePlayer(22);else sound(90,.18,'square',.05,-40);}else{e.state='charge';e.timer=23;e.vx=e.face*5;}}}
      else if(e.state==='charge'){e.x+=e.vx;e.vx*=.91;if(e.timer===1)e.state='chase';if(dist<31&&Math.abs(p.y-e.y)<45&&p.invuln<=0)damagePlayer(18);}
      else{e.vx*=.8;if(dist<125)e.x+=e.face*.8;}
    }else if(e.type==='gunner'){
      if(dist<260&&dist>100){e.state='aim';e.vx*=.65;if(e.attackCd<=0){e.attackCd=105;bullets.push({x:e.x+e.w/2,y:e.y+15,vx:e.face*3.1,life:100,dead:false});sound(320,.07,'square',.025,-160);emit(e.x+e.w/2,e.y+15,'#ff9b80',4,1);}}
      else if(dist<=100){e.state='chase';e.x+=e.face*.72;if(dist<32&&e.attackCd<=0){e.attackCd=74;e.state='attack';if(Math.abs(p.y-e.y)<30)damagePlayer(9);}}
      else{e.state='patrol';e.vx=Math.sin(frame*.025+e.x)*.5;e.x+=e.vx;}
    }else{
      if(dist<145){e.state=dist<38?'attack':'chase';e.x+=e.face*(e.type==='bruiser'?1.1:1.45);if(dist<34&&Math.abs(p.y-e.y)<30&&e.attackCd<=0){e.attackCd=e.type==='bruiser'?90:68;e.state='attack';if(Math.random()<.22&&e.type==='bruiser'){e.blocking=true;e.timer=28;}else if(p.invuln<=0)damagePlayer(e.type==='bruiser'?16:10);}}
      else{e.blocking=false;e.state='patrol';e.x+=Math.sin(frame*.025+e.x)*.4;}
    }
    e.x=Math.max(25,Math.min(WORLD-e.w,e.x));if(e.y+e.h<FLOOR){e.vy=(e.vy||0)+.3;e.y+=e.vy;}else{e.y=FLOOR-e.h;e.vy=0;}
  }}
function finishRun(won=true){if(mode!=='playing')return;mode='result';ui.hud.hidden=true;ui.boss.hidden=true;ui.result.hidden=false;$('result-kicker').textContent=won?'BLOCK CLEARED':'RUN OVER';$('result-title').innerHTML=won?'NICE WORK<span>!</span>':'OUT COLD<span>…</span>';$('result-copy').textContent=won?'The streets are yours again. The Jackal won’t be back.':'The block got the better of you this time. Reset and take it back.';$('result-coins').textContent=String(runCoins).padStart(3,'0');$('result-time').textContent=`${String(Math.floor(elapsed/3600)).padStart(2,'0')}:${String(Math.floor(elapsed/60)%60).padStart(2,'0')}`;totalCoins+=runCoins;best=Math.max(best,player.score+runCoins*10);$('best-score').textContent=String(best).padStart(4,'0');try{localStorage.setItem('neonBrawlerSave',JSON.stringify({coins:totalCoins,best}));}catch(_){}sound(won?520:90,.3,won?'triangle':'sawtooth',.05,won?200:-50);}
function drawBackground(){
 const sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#1a2545');sky.addColorStop(.52,'#53405b');sky.addColorStop(1,'#e6816a');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 // dusk moon and distant stars
 ctx.globalAlpha=.72;ctx.fillStyle='#ffdfaa';ctx.beginPath();ctx.arc(515,73,23,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.18;ctx.beginPath();ctx.arc(515,73,32,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
 for(let i=0;i<42;i++){let x=(i*97-camera*.08)%700;if(x<0)x+=700;let y=(i*43)%136;rect(x,y,1,1,i%4?'#ffe9c47a':'#a3d8e6');}
 // distant block silhouettes
 for(let i=0;i<20;i++){let x=((i*71-camera*.19)%760+760)%760-40;let h=60+(i*37%83),y=202-h;rect(x,y,54,h,'#34334f');rect(x+4,y-4,17,5,'#41405a');for(let wx=x+7;wx<x+49;wx+=10)for(let wy=y+10;wy<195;wy+=13)if((wx+wy+i)%3!==0)rect(wx,wy,3,5,'#f3a26866');}
 // midground apartment silhouettes
 for(let i=0;i<17;i++){let x=((i*96-camera*.34)%760+760)%760-45;let h=90+(i*31%91),y=213-h,w=67+(i*19%26);rect(x,y,w,h,'#262d49');rect(x+5,y-7,w-10,7,'#303452');rect(x+w-9,y+8,3,h-10,'#41405b');for(let wx=x+9;wx<x+w-7;wx+=13)for(let wy=y+14;wy<210;wy+=16){rect(wx,wy,5,7,(i+wx+wy)%4?'#e98b69':'#67c7c0');rect(wx,wy+8,5,2,'#242b46');}}
 // far skyline horizon
 rect(0,211,W,4,'#e47976');rect(0,215,W,3,'#e9ad83');rect(0,218,W,4,'#273149');
 // ground street
 rect(0,FLOOR,W,H-FLOOR,'#30364a');rect(0,FLOOR,W,4,'#e98a78');rect(0,FLOOR+4,W,2,'#ffcb83');rect(0,FLOOR+6,W,H-FLOOR-6,'#283044');
 for(let i=0;i<17;i++){let x=((i*79-camera*.8)%700+700)%700;rect(x,FLOOR+17,42,1,'#596076');rect(x+8,FLOOR+37,3,1,'#465065');}
 // foreground neon cables, lamps, signs & scenery details
 for(let i=0;i<scenery.length;i++){const s=scenery[i],x=s.x-camera*.96;if(x<-80||x>W+80)continue;const near=Math.floor(s.x/400);if(near%4===0){rect(x+7,FLOOR-s.h,2,s.h-3,'#20283d');rect(x-9,FLOOR-s.h+3,34,4,'#272e42');rect(x-6,FLOOR-s.h+7,27,19,'#ff506f');rect(x-3,FLOOR-s.h+10,21,12,'#ffd174');text('BAR',x+7,FLOOR-s.h+19,6,'#65364a','center');rect(x+9,FLOOR-s.h+26,2,6,'#303249');}
 else if(near%4===1){rect(x,FLOOR-s.h,35,s.h,'#353249');rect(x-4,FLOOR-s.h-7,43,8,'#202a40');for(let j=0;j<3;j++){rect(x+5+j*11,FLOOR-s.h+12,6,8,'#70b5ab');rect(x+5+j*11,FLOOR-s.h+22,6,2,'#1c2639');}rect(x+12,FLOOR-26,12,26,'#24283b');}
 else if(near%4===2){rect(x+15,FLOOR-s.h,3,s.h-5,'#273047');rect(x+2,FLOOR-s.h+4,30,26,'#ffab69');rect(x+5,FLOOR-s.h+7,24,20,'#2c3047');text('24',x+17,FLOOR-s.h+21,10,'#73f2d5','center');}
 else {rect(x,FLOOR-s.h,54,s.h,'#30324b');rect(x+4,FLOOR-s.h+8,46,3,'#df6c77');rect(x+10,FLOOR-32,32,32,'#252b40');rect(x+15,FLOOR-27,22,22,'#171f33');rect(x+20,FLOOR-25,12,20,'#59d9c5');}}
 // distant train/track sign
 const tx=1170-camera*.42;if(tx>-60&&tx<700){rect(tx,177,106,5,'#212840');rect(tx+9,181,4,36,'#1d273b');rect(tx+87,181,4,36,'#1d273b');rect(tx+12,169,75,8,'#db5979');text('NIGHT LINE',tx+50,175,6,'#fff0c4','center');}
}
function drawWorld(){
 ctx.save();ctx.translate(-Math.floor(camera),0);
 // sidewalk slabs and curb
 for(let x=Math.floor(camera/64)*64;x<camera+W+64;x+=64){rect(x,FLOOR+5,1,7,'#465064');rect(x+1,FLOOR+13,61,1,'#20283c');}
 // platforms
 for(const pl of platforms){rect(pl.x,pl.y+8,pl.w,6,'#202940');rect(pl.x,pl.y,pl.w,8,'#566074');rect(pl.x+2,pl.y+2,pl.w-4,2,'#9b8a7b');for(let x=pl.x+8;x<pl.x+pl.w;x+=16){rect(x,pl.y+9,2,6,'#394258');}}
 // rail barriers / street props
 for(const x of [530,1225,1800,2670,3150]){rect(x,FLOOR-26,4,26,'#474359');rect(x+28,FLOOR-26,4,26,'#474359');rect(x-2,FLOOR-22,38,5,'#e1a56f');rect(x-2,FLOOR-18,38,2,'#7b5361');}
 // active spike vents and grounded warning stripes
 for(const h of hazards){const active=Math.sin(frame*.09+h.x)>.35;rect(h.x,FLOOR-2,h.w,4,active?'#e56b79':'#44495c');for(let sx=h.x;sx<h.x+h.w;sx+=12){rect(sx,FLOOR-6,5,4,active?'#ffb16c':'#777484');if(active)rect(sx+1,FLOOR-9,3,3,'#ff746f');}}
 // checkpoints
 for(const x of [1050,2150]){rect(x,FLOOR-49,3,49,'#3f4057');rect(x+3,FLOOR-48,20,13,'#55e4d3');rect(x+3,FLOOR-48,20,2,'#d7f0cb');rect(x+7,FLOOR-43,12,2,'#2b5362');}
 // coins
 for(const c of coins){if(c.taken||c.x<camera-30||c.x>camera+W+30)continue;const bob=Math.sin(frame*.08+c.bob)*3;rect(c.x-4,c.y-8+bob,8,15,'#d8964f');rect(c.x-3,c.y-9+bob,6,14,'#ffe07a');rect(c.x-1,c.y-6+bob,2,8,'#fff3b7');rect(c.x+3,c.y-5+bob,1,8,'#cf8744');}
 // pickups
 for(const a of pickups){if(a.taken)continue;let y=a.y+Math.sin(frame*.08+a.bob)*3;rect(a.x-8,y-10,16,19,a.type==='heart'?'#ff547c':'#52dccc');rect(a.x-6,y-8,12,15,'#252d47');if(a.type==='heart'){rect(a.x-5,y-3,4,4,'#ff6682');rect(a.x+1,y-3,4,4,'#ff6682');rect(a.x-4,y,8,5,'#ff6682');rect(a.x-2,y+5,4,3,'#ff6682');}else{text('⚡',a.x,y+3,12,'#8effe4','center');}}
 // projectiles
 for(const b of bullets){rect(b.x-5,b.y-2,10,5,'#ff9b83');rect(b.x-2,b.y-1,4,3,'#fff0a5');}
 // enemies
 for(const e of enemies)drawEnemy(e);
 // hero
 drawHero();
 // particles
 for(const a of particles){ctx.globalAlpha=Math.min(1,a.life/a.max);if(a.kind==='wave'){ctx.strokeStyle=a.color;ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(a.x,a.y,9+(a.max-a.life)*3,8+(a.max-a.life)*1.3,0,0,Math.PI*2);ctx.stroke();}else rect(a.x,a.y,2,2,a.color);ctx.globalAlpha=1;}
 // goal gate
 const gx=WORLD-118;if(gx>camera-40){rect(gx,FLOOR-70,5,70,'#443451');rect(gx+83,FLOOR-70,5,70,'#443451');rect(gx,FLOOR-70,88,7,'#e85277');rect(gx+4,FLOOR-64,80,2,'#ffd174');text('EXIT',gx+44,FLOOR-47,10,'#fff1c5','center');rect(gx+31,FLOOR-36,26,36,'#16263a');rect(gx+34,FLOOR-33,20,33,'#58d8c6');}
 ctx.restore();
}
function drawHero(){const p=player;if(!p)return;const x=p.x+p.w/2,y=p.y,run=Math.abs(p.vx)>.7&&p.onGround,step=run?Math.sin(p.anim*.42)*3:0,jump=!p.onGround,attack=p.attack>0;ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(p.face,1);if(p.invuln>0&&Math.floor(p.invuln/4)%2===0)ctx.globalAlpha=.55;
 // grounded shadow
 ctx.globalAlpha*=.25;ctx.fillStyle='#111627';ctx.beginPath();ctx.ellipse(0,p.h+1,12,3,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=p.invuln>0&&Math.floor(p.invuln/4)%2===0?.55:1;
 // legs & chunky high-top sneakers
 const legY=jump?25:26,legShift=run?step:0;rect(-6,legY+Math.max(0,legShift),5,8,'#273b60');rect(1,legY+Math.max(0,-legShift),5,8,'#273b60');rect(-7,legY+7+Math.max(0,legShift),7,4,'#e6c578');rect(0,legY+7+Math.max(0,-legShift),8,4,'#e6c578');rect(-8,legY+10+Math.max(0,legShift),9,3,'#49364b');rect(0,legY+10+Math.max(0,-legShift),9,3,'#49364b');
 // torso, jacket and scarf
 rect(-8,13,16,15,'#bf405f');rect(-7,13,14,3,'#f26372');rect(-7,17,14,8,'#df4d65');rect(-1,15,2,12,'#ffd078');rect(-8,25,16,3,'#482e4c');rect(-7,26,14,2,'#efba66');
 // head, dark swept hair and headband
 rect(-6,3,13,11,'#e3a06f');rect(-7,1,14,6,'#26283b');rect(-7,4,3,5,'#26283b');rect(-3,4,8,2,'#3b3042');rect(1,9,4,2,'#fff0c1');rect(4,9,2,1,'#243047');rect(-6,7,13,2,'#63e1d0');rect(-6,8,3,2,'#f4d18a');rect(-6,12,5,2,'#f1bd86');
 // arms shift into readable hit poses
 if(attack&&p.attackType==='punch'){rect(5,15,8,5,'#df4d65');rect(11,14,9,6,'#e9ad77');rect(17,14,4,6,'#ffe0a2');rect(-10,16,5,8,'#a83f58');}
 else if(attack&&p.attackType==='kick'){rect(6,15,6,9,'#df4d65');rect(-11,16,5,8,'#aa405c');rect(0,25,8,4,'#273b60');rect(5,22,12,5,'#e8c77a');rect(15,21,5,5,'#f7d994');}
 else if(attack&&p.attackType==='special'){rect(6,15,13,5,'#df4d65');rect(16,14,5,7,'#65f6e2');ctx.globalAlpha=.6;rect(9,12,14,10,'#7bf6db');ctx.globalAlpha=1;}
 else{const armY=run?15+(step>0?1:0):16;rect(-11,armY,5,8,'#d94c64');rect(-11,armY+6,5,4,'#f0bb83');rect(6,armY,5,8,'#c44561');rect(6,armY+6,5,4,'#f0bb83');}
 if(p.hurt>0){rect(11,3,2,2,'#fff4d2');}
 ctx.restore();}
function drawEnemy(e){if(e.dead&&e.timer--<=0)return;const boss=e.type==='boss',x=e.x+e.w/2,y=e.y,bob=e.onGround?Math.sin(e.anim*.18)*.5:0;ctx.save();ctx.translate(Math.round(x),Math.round(y+bob));ctx.scale(e.face,1);if(e.flash>0&&Math.floor(e.flash/2)%2===0)ctx.globalAlpha=.5;
 ctx.globalAlpha*=e.dead?.6:1;ctx.fillStyle='#111627';ctx.globalAlpha*=.25;ctx.beginPath();ctx.ellipse(0,e.h+1,e.w*.42,3,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=e.flash>0&&Math.floor(e.flash/2)%2===0?.5:(e.dead?.6:1);
 if(boss){rect(-14,8,28,30,'#484a57');rect(-13,10,26,7,'#6b6b70');rect(-12,17,24,17,'#393b4a');rect(-16,14,7,18,'#67646a');rect(9,13,9,19,'#77716a');rect(13,15,8,11,'#e05a61');rect(-10,35,10,12,'#292d42');rect(2,35,10,12,'#292d42');rect(-12,46,13,5,'#d7ad72');rect(1,46,14,5,'#d7ad72');rect(-10,0,21,14,'#d79a70');rect(-12,-2,25,8,'#292535');rect(-7,8,15,3,'#be4d60');rect(4,5,4,3,'#ffecb1');rect(8,5,3,2,'#26283b');rect(9,22,12,11,'#bab5a6');rect(12,24,3,3,'#efdcaf');}
 else if(e.type==='gunner'){rect(-7,14,14,17,'#4e5270');rect(-8,13,16,4,'#73778a');rect(-6,31,5,8,'#29314a');rect(2,31,5,8,'#29314a');rect(-8,38,7,3,'#bba46d');rect(1,38,8,3,'#bba46d');rect(-6,3,12,11,'#bd866d');rect(-8,1,16,7,'#262839');rect(-6,6,12,2,'#e0ad65');rect(0,8,4,2,'#fff0bf');rect(4,9,4,4,'#d8d0b1');rect(-11,17,5,9,'#454a67');rect(7,18,8,4,'#252c43');rect(13,17,5,5,'#e07472');}
 else if(e.type==='bruiser'){rect(-10,11,20,20,'#925548');rect(-11,13,22,7,'#ae6751');rect(-8,28,7,10,'#34334b');rect(2,28,7,10,'#34334b');rect(-10,37,9,4,'#d2a266');rect(1,37,10,4,'#d2a266');rect(-7,1,14,12,'#c68b67');rect(-9,0,17,7,'#422a3d');rect(-6,8,11,2,'#24263b');rect(1,7,4,3,'#fff0b0');rect(-16,13,7,13,'#b87559');rect(9,14,8,12,'#b87559');rect(13,18,4,8,'#d5a477');}
 else{rect(-7,13,14,17,'#526185');rect(-8,12,16,5,'#707b9a');rect(-6,30,5,8,'#302f49');rect(2,30,5,8,'#302f49');rect(-8,37,8,4,'#bc9e6d');rect(1,37,8,4,'#bc9e6d');rect(-6,2,12,12,'#cc9876');rect(-8,1,16,6,'#292636');rect(-8,7,16,2,'#d34d66');rect(0,8,4,2,'#fff1c0');rect(4,9,3,2,'#29283c');rect(-10,16,5,8,'#d14d65');rect(6,16,5,8,'#d14d65');}
 if(e.blocking){rect(6,12,9,17,'#aaa9a1');rect(8,14,5,10,'#d5ccb2');}
 if(e.hp<e.max&&e.type!=='boss'&&!e.dead){rect(-12,-8,24,3,'#252b40');rect(-11,-7,22*Math.max(0,e.hp/e.max),1,'#ff6677');}
 ctx.restore();if(boss&&!e.dead){$('boss-fill').style.width=`${Math.max(0,e.hp/e.max*100)}%`;}
}
function render(){ctx.save();if(shake>.3){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);}drawBackground();drawWorld();if(mode==='title'){for(let i=0;i<5;i++){const x=450+i*40,y=91+Math.sin(frame*.04+i)*4;rect(x,y,2,2,i%2?'#ffe17b':'#65f6e2');}text('NEON CITY  /  11:48 PM',W-14,22,7,'#e3cfb5','right');text('NO. 07',W-14,33,6,'#a8b1bf','right');}
 if(mode==='paused'){ctx.fillStyle='#11182766';ctx.fillRect(0,0,W,H);}ctx.restore();}
function setModePause(){if(mode==='playing'){mode='paused';ui.pause.hidden=false;}else if(mode==='paused'){mode='playing';ui.pause.hidden=true;}}
function setAction(name,value){if(name==='left'||name==='right'){input[name]=value;return;}if(value){input[name]=true;}}
const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'jump',ArrowUp:'jump',KeyZ:'punch',KeyX:'kick',KeyC:'special',ShiftLeft:'dash',ShiftRight:'dash'};
window.addEventListener('keydown',e=>{if(['Space','ArrowLeft','ArrowRight','ArrowUp'].includes(e.code))e.preventDefault();if(e.repeat)return;if(e.code==='Escape'||e.code==='KeyP'){if(mode==='playing'||mode==='paused')setModePause();return;}if(e.code==='Enter'){if(mode==='title'||mode==='result')resetGame();else if(mode==='paused')setModePause();return;}if(e.code==='Slash'||e.code==='Question'){if(mode==='title'){ui.how.hidden=false;}return;}const a=keys[e.code];if(a)setAction(a,true);});
window.addEventListener('keyup',e=>{const a=keys[e.code];if(a==='left'||a==='right')setAction(a,false);});
window.addEventListener('blur',()=>{input.left=input.right=false;if(mode==='playing')setModePause();});
$('start-button').addEventListener('click',resetGame);$('how-button').addEventListener('click',()=>ui.how.hidden=false);$('how-start').addEventListener('click',resetGame);document.querySelector('[data-close]').addEventListener('click',()=>ui.how.hidden=true);$('pause-button').addEventListener('click',setModePause);$('resume-button').addEventListener('click',setModePause);$('restart-button').addEventListener('click',resetGame);$('again-button').addEventListener('click',resetGame);
$('sound-toggle').addEventListener('click',()=>{muted=!muted;$('sound-label').textContent=muted?'SOUND OFF':'SOUND ON';$('sound-toggle').textContent=muted?'♪̸':'♪';if(!muted)sound(440,.1,'sine');});
for(const button of document.querySelectorAll('.touch-controls button')){const action=button.dataset.action;const down=e=>{e.preventDefault();button.classList.add('pressed');setAction(action,true);try{button.setPointerCapture(e.pointerId);}catch(_){}};const up=e=>{e.preventDefault();button.classList.remove('pressed');if(action==='left'||action==='right')setAction(action,false);};button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);}
// Start on the title screen with a quiet animated street scene.
player=makePlayer();player.x=430;makeLevel();
function loop(){if(mode==='playing')update();else if(mode==='title'){frame++;player.anim++;}else if(mode==='paused'){frame++;}render();requestAnimationFrame(loop);}
requestAnimationFrame(loop);
})();
