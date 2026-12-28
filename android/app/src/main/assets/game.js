(() => {
  'use strict';
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
  const PAYOUTS = [
    {key:'royal',label:'ROYAL FLUSH',values:[250,500,750,1000,4000]},
    {key:'straight-flush',label:'STRAIGHT FLUSH',values:[50,100,150,200,250]},
    {key:'four-kind',label:'FOUR OF A KIND',values:[25,50,75,100,125]},
    {key:'full-house',label:'FULL HOUSE',values:[9,18,27,36,45]},
    {key:'flush',label:'FLUSH',values:[6,12,18,24,30]},
    {key:'straight',label:'STRAIGHT',values:[4,8,12,16,20]},
    {key:'three-kind',label:'THREE OF A KIND',values:[3,6,9,12,15]},
    {key:'two-pair',label:'TWO PAIR',values:[2,4,6,8,10]},
    {key:'jacks',label:'JACKS OR BETTER',values:[1,2,3,4,5]},
    {key:'no-win',label:'NO WIN',values:[0,0,0,0,0]}
  ];
  const $ = id => document.getElementById(id);
  const cardsEl = $('cards'), dealBtn = $('dealButton'), dealLabel = $('dealLabel'), dealSub = $('dealSub');
  const message = $('message'), messageText = $('messageText');
  let credits = loadNumber('arcadePokerCredits', 100), highScore = loadNumber('arcadePokerHigh', 0);
  let bet = 1, cards = [], held = [false,false,false,false,false], deck = [], phase = 'ready', round = 1, focusIndex = 6, soundOn = true, audioCtx = null, gamepadPrev = [], lastPadMove = 0, settlementTimer = null;

  function loadNumber(key, fallback) { try { const n = Number(localStorage.getItem(key)); return Number.isFinite(n) && n >= 0 ? n : fallback; } catch (_) { return fallback; } }
  function save() { try { localStorage.setItem('arcadePokerCredits', String(credits)); localStorage.setItem('arcadePokerHigh', String(highScore)); } catch (_) {} }
  function rankName(v) { return v === 14 ? 'A' : v === 13 ? 'K' : v === 12 ? 'Q' : v === 11 ? 'J' : String(v); }
  function newDeck() { const d = []; for (let s=0;s<4;s++) for (let r=2;r<=14;r++) d.push({rank:r,suit:SUITS[s]}); return d; }
  function shuffle(d) { for (let i=d.length-1;i>0;i--) { let j; if (window.crypto && crypto.getRandomValues) { const a=new Uint32Array(1); crypto.getRandomValues(a); j=a[0]%(i+1); } else j=Math.floor(Math.random()*(i+1)); [d[i],d[j]]=[d[j],d[i]]; } return d; }
  function renderPayouts() {
    $('payoutGrid').innerHTML = PAYOUTS.map(row => `<div class="payout-item" data-key="${row.key}"><span>${row.label}</span><strong>${row.values[bet-1]}</strong></div>`).join('');
  }
  function renderStats() { $('credits').textContent=credits.toLocaleString(); $('bet').textContent=bet; $('highScore').textContent=highScore.toLocaleString(); $('round').textContent=String(round).padStart(2,'0'); renderPayouts(); }
  function cardMarkup(card, i) {
    const selected = held[i] && phase === 'draw';
    if (!card) return `<div class="card back" data-index="${i}" style="--i:${i}" aria-label="Card ${i+1}, face down"><div class="card-face"></div><span class="hold-tag">HOLD</span></div>`;
    const red = card.suit === '♥' || card.suit === '♦', face = card.rank >= 11;
    return `<div class="card ${red?'red':''} ${selected?'selected':''}" data-index="${i}" tabindex="${phase==='draw'?'0':'-1'}" aria-label="${rankName(card.rank)} ${card.suit}${selected?', held':''}" style="--i:${i}"><div class="card-face"><span class="card-corner">${rankName(card.rank)}<em>${card.suit}</em></span><span class="card-art ${face?'face-art':''}">${face?rankName(card.rank):card.suit}</span><span class="card-corner bottom">${rankName(card.rank)}<em>${card.suit}</em></span><span class="card-gloss"></span></div><span class="hold-tag">HOLD</span></div>`;
  }
  function renderCards(dealing=false) { cardsEl.classList.toggle('dealing',dealing); cardsEl.innerHTML=Array.from({length:5},(_,i)=>cardMarkup(cards[i],i)).join(''); cardsEl.querySelectorAll('.card').forEach(el=>{el.addEventListener('click',()=>{ const i=Number(el.dataset.index); focusIndex=i; if(phase==='draw') toggleHold(i); else if(phase==='ready'||phase==='result') playTone(440,.045,'sine'); });el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();const i=Number(el.dataset.index);focusIndex=i;if(phase==='draw')toggleHold(i);}});}); }
  function setMessage(text, kind='') { messageText.textContent=text; message.classList.remove('win','no-win'); if(kind) message.classList.add(kind); }
  function updateAction() { if(phase==='draw'){dealLabel.textContent='DRAW';dealSub.textContent='REPLACE CARDS';dealBtn.querySelector('.btn-icon').textContent='↻';dealBtn.disabled=false;$('status').textContent='SELECT CARDS TO HOLD';} else {dealLabel.textContent='DEAL';dealSub.textContent=phase==='result'?'NEXT HAND':phase==='settling'?'COUNTING...':'START HAND';dealBtn.querySelector('.btn-icon').textContent='▶';dealBtn.disabled=phase==='settling';$('status').textContent=phase==='ready'?'READY TO PLAY':phase==='result'?'HAND COMPLETE':phase==='settling'?'COUNTING WIN':'READY TO PLAY';} }
  function update() { renderStats(); renderCards(); updateAction(); }
  function tone(freq, duration, type='triangle', volume=.045) { if(!soundOn) return; try { audioCtx ||= new (window.AudioContext||window.webkitAudioContext)(); if(audioCtx.state==='suspended') audioCtx.resume(); const osc=audioCtx.createOscillator(), gain=audioCtx.createGain(); osc.type=type;osc.frequency.value=freq;gain.gain.setValueAtTime(volume,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration);osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+duration); } catch (_) {} }
  function playTone(freq=520,d=.075,type='triangle'){tone(freq,d,type);}
  function soundDeal() { [390,520,660,780,930].forEach((f,i)=>setTimeout(()=>tone(f,.065,'triangle',.035),i*60)); }
  function soundWin() { [523,659,784,1047].forEach((f,i)=>setTimeout(()=>tone(f,.19,'sine',.055),i*100)); }
  function toggleHold(i) { if(phase!=='draw'||i<0||i>4)return; held[i]=!held[i]; playTone(held[i]?740:420,.07); renderCards(); }
  function deal() {
    if(phase==='settling') return;
    if(phase==='draw'){ draw(); return; }
    if(credits<bet){showToast('NOT ENOUGH CREDITS — PRESS RESET');playTone(180,.18,'square');return;}
    credits-=bet; save(); deck=shuffle(newDeck()); cards=deck.splice(0,5); held=[false,false,false,false,false]; phase='draw';$('lastWin').textContent='—';$('payline').classList.remove('winner');setMessage('CHOOSE CARDS TO HOLD');soundDeal();renderStats();renderCards(true);updateAction();
  }
  function draw() {
    let delay=0;
    for(let i=0;i<5;i++) if(!held[i]) { cards[i]=deck.pop(); delay=Math.max(delay, i*55); }
    phase='settling';held=[false,false,false,false,false];renderCards(true);updateAction();
    settlementTimer=window.setTimeout(()=>{
      settlementTimer=null;phase='result';
      const result=evaluate(cards), payout=PAYOUTS.find(p=>p.key===result.key), won=payout.values[bet-1];
      if(won>0){credits+=won;if(credits>highScore)highScore=credits;$('lastWin').textContent=`+${won} CR`; $('payline').classList.add('winner');setMessage(`${result.label}  ·  ${won} CREDITS`,'win');soundWin();}
      else { $('lastWin').textContent='—';$('payline').classList.remove('winner');setMessage('NO WIN  ·  TRY AGAIN','no-win');playTone(245,.2,'sine'); }
      round++;save();renderStats();renderCards();updateAction();highlightPayout(result.key);
    },Math.max(260,delay+180));
  }
  function evaluate(hand) {
    const vals=hand.map(c=>c.rank).sort((a,b)=>a-b), suits=hand.map(c=>c.suit), counts={}; vals.forEach(v=>counts[v]=(counts[v]||0)+1);
    const groups=Object.entries(counts).map(([v,n])=>({v:Number(v),n})).sort((a,b)=>b.n-a.n||b.v-a.v);
    const flush=suits.every(s=>s===suits[0]);
    let straight=vals.every((v,i)=>i===0||v===vals[i-1]+1), high=vals[4];
    if(vals.join(',')==='2,3,4,5,14'){straight=true;high=5;}
    if(flush&&straight&&high===14&&vals[0]===10)return {key:'royal'};
    if(flush&&straight)return {key:'straight-flush'};
    if(groups[0].n===4)return {key:'four-kind'};
    if(groups[0].n===3&&groups[1].n===2)return {key:'full-house'};
    if(flush)return {key:'flush'};
    if(straight)return {key:'straight'};
    if(groups[0].n===3)return {key:'three-kind'};
    if(groups[0].n===2&&groups[1].n===2)return {key:'two-pair'};
    if(groups[0].n===2&&groups[0].v>=11)return {key:'jacks'};
    return {key:'no-win'};
  }
  function highlightPayout(key){document.querySelectorAll('.payout-item').forEach(el=>el.classList.toggle('active',el.dataset.key===key));if(key!=='no-win')window.setTimeout(()=>document.querySelectorAll('.payout-item').forEach(el=>el.classList.remove('active')),2500);}
  function changeBet(){if(phase==='draw'||phase==='settling')return;bet=bet%5+1;renderStats();playTone(600,.05);if(phase==='ready'||phase==='result')setMessage(`BET SET TO ${bet} CREDIT${bet>1?'S':''}`);}
  function reset(){if(settlementTimer){clearTimeout(settlementTimer);settlementTimer=null;}credits=100;highScore=Math.max(highScore,credits);bet=1;cards=[];held=[false,false,false,false,false];deck=[];phase='ready';round=1;$('lastWin').textContent='—';$('payline').classList.remove('winner');document.querySelectorAll('.payout-item').forEach(el=>el.classList.remove('active'));setMessage('NEW GAME · PRESS DEAL');save();update();playTone(520,.1);}
  function showToast(text){const t=$('toast');t.textContent=text;t.classList.add('show');window.setTimeout(()=>t.classList.remove('show'),2100);}
  function action(){if($('pauseOverlay').hidden)deal();}
  dealBtn.addEventListener('click',action);$('betButton').addEventListener('click',changeBet);$('backButton').addEventListener('click',reset);
  $('soundToggle').addEventListener('click',()=>{soundOn=!soundOn;$('soundToggle').textContent=soundOn?'♫':'♪';$('soundToggle').title=soundOn?'Sound on':'Sound off';if(soundOn)playTone(700,.06);});
  $('fullscreenButton').addEventListener('click',()=>{if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>{});});
  $('pauseButton').addEventListener('click',()=>{$('pauseOverlay').hidden=false;});$('resumeButton').addEventListener('click',()=>{$('pauseOverlay').hidden=true;});
  $('cabinet').addEventListener('dblclick',()=>{if(document.fullscreenElement)document.exitFullscreen?.();else document.documentElement.requestFullscreen?.().catch(()=>{});});
  function navigate(delta){focusIndex=(focusIndex+delta+8)%8;focusTarget();}
  function focusTarget(){if(focusIndex<5){const el=cardsEl.querySelector(`[data-index="${focusIndex}"]`);if(el&&phase==='draw')el.focus({preventScroll:true});}else{const target=[null,null,null,null,null,$('betButton'),dealBtn,$('backButton')][focusIndex];target?.focus({preventScroll:true});}}
  function selectFocused(){if(focusIndex<5){if(phase==='draw')toggleHold(focusIndex);}else if(focusIndex===5)changeBet();else if(focusIndex===6)action();else if(focusIndex===7)reset();}
  window.addEventListener('keydown',e=>{
    const k=e.key.toLowerCase();if(['arrowleft','arrowright','arrowup','arrowdown',' ','enter'].includes(k))e.preventDefault();
    if(k==='arrowleft'||k==='a'){navigate(-1);playTone(360,.035);}
    else if(k==='arrowright'||k==='d'){navigate(1);playTone(360,.035);}
    else if(k==='arrowup'||k==='w'){navigate(-1);}
    else if(k==='arrowdown'||k==='s'){navigate(1);}
    else if(k==='enter'||k===' '){action();}
    else if(k==='x'||k==='z'){selectFocused();}
    else if(k==='b')changeBet();else if(k==='p'||k==='escape'){if(!$('pauseOverlay').hidden)$('pauseOverlay').hidden=true;else $('pauseOverlay').hidden=false;}
    else if(k==='r')reset();else if(/^[1-5]$/.test(k)){focusIndex=Number(k)-1;toggleHold(focusIndex);}
  },{passive:false});
  function pollGamepad(){const pads=navigator.getGamepads?.()||[];const pad=pads[0];if(pad){const now=performance.now(),x=pad.axes?.[0]||0,y=pad.axes?.[1]||0;let dir=0;if(now-lastPadMove>220){if(x>.6||y>.6)dir=1;else if(x<-.6||y<-.6)dir=-1;if(dir){navigate(dir);lastPadMove=now;}}
      const pressed=pad.buttons?.map(b=>b.pressed)||[];if(pressed[0]&&!gamepadPrev[0])selectFocused();if(pressed[1]&&!gamepadPrev[1])action();if(pressed[2]&&!gamepadPrev[2])reset();if(pressed[3]&&!gamepadPrev[3])changeBet();gamepadPrev=pressed;
    }requestAnimationFrame(pollGamepad);}
  renderPayouts();renderStats();renderCards();updateAction();requestAnimationFrame(pollGamepad);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./service-worker.js').catch(()=>{});
})();
