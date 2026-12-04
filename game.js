(() => {
  'use strict';
  const W = 900, H = 472, FLOOR = 411, ROUND_TIME = 60;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const strike = (at, range, damage, options = {}) => ({at, range, damage, ...options});
  const combo = (name, keys, note, duration, steps, options = {}) => ({name, keys: keys.split(' '), note, duration, steps, ...options});
  const fighters = [
    {id:'koito', name:'福丸小糸', style:'轻击抢招', color:'#b7a8ff', card:'#54498a', hp:94, speed:283,
      tactic:'轻击出手最快，贴身打短连段，打完及时撤开。',
      attacks:{j:[.065,103,5,.23], k:[.225,121,12,.50], l:[.14,130,8,.37]},
      combos:[
        combo('泡影三连','F J J L','两次贴身轻击后接下段扫踢。',.75,[strike(.10,112,5,{dash:32}),strike(.25,117,6),strike(.44,139,11,{push:48,low:true})]),
        combo('花沫回旋','D B J K','滑步撤开，再回身打两击。',.88,[strike(.13,0,0,{dash:-62}),strike(.35,113,8,{dash:74}),strike(.55,132,14,{push:66})])]},
    {id:'toru', name:'浅仓透', style:'距离牵制', color:'#77ebff', card:'#246f8d', hp:100, speed:241,
      tactic:'踢击距离最远，拉开身位后用水波逼对手防御。',
      attacks:{j:[.11,113,7,.31], k:[.27,144,13,.56], l:[.16,178,10,.43]},
      combos:[
        combo('折光潮汐','D F J K','连发两道水波，适合中远距离。',.89,[strike(.18,0,8,{wave:575}),strike(.47,0,13,{wave:660,push:44})]),
        combo('回涌水线','F L J L','滑步踢接一道低位水波。',.82,[strike(.15,167,9,{dash:49}),strike(.40,0,12,{wave:620,push:54,low:true})])]},
    {id:'madoka', name:'樋口円香', style:'守势反击', color:'#ff9abb', card:'#7c3c63', hp:108, speed:218, defense:.09,
      tactic:'格挡时削血更少。诱使对手出手，再用反击窗口还击。',
      attacks:{j:[.11,107,7,.30], k:[.20,139,15,.54], l:[.17,150,9,.44]},
      combos:[
        combo('镜海返照','B I J K','先进入招架。触发后会追加更强的反击。',1.04,[strike(.53,145,12),strike(.76,172,8,{push:60})],{parry:true}),
        combo('退潮弧光','D B K L','拉出距离后回身，收尾把对手击退。',.91,[strike(.11,0,0,{dash:-52}),strike(.38,143,10,{dash:63}),strike(.59,171,14,{push:103})])]},
    {id:'hinana', name:'市川雏菜', style:'突进压制', color:'#ffcb88', card:'#8d5839', hp:104, speed:249,
      tactic:'打近身逼对手守，突进能扛一次攻击，重击收尾可破防。',
      attacks:{j:[.13,111,8,.34], k:[.28,139,17,.62], l:[.17,151,11,.40]},
      combos:[
        combo('浪尖节拍','D F L J','带一次霸体的突进，接两段贴身压制。',.90,[strike(.18,133,9,{dash:120}),strike(.36,132,8,{dash:25}),strike(.59,144,12,{push:63})],{armor:1}),
        combo('盛夏重拍','F J K K','轻击贴近后接下砸，最后一击可破防。',1.00,[strike(.13,111,7,{dash:43}),strike(.39,131,9,{dash:18,overhead:true}),strike(.64,147,16,{overhead:true,unblockable:true,push:74})])]}
  ];
  const basicNames = {j:'轻击', k:'重击', l:'踢击'};
  const inputLabels = {D:'↓', F:'→', B:'←', I:'I', J:'J', K:'K', L:'L'};
  const secondInputLabels = {...inputLabels,I:'0',J:'1',K:'2',L:'3'};
  const firstKeys = {KeyA:'a',KeyD:'d',KeyW:'w',KeyS:'s',KeyI:'i',KeyJ:'j',KeyK:'k',KeyL:'l'};
  const secondKeys = {ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s',Digit0:'i',Digit1:'j',Digit2:'k',Digit3:'l',Numpad0:'i',Numpad1:'j',Numpad2:'k',Numpad3:'l'};
  const cpuNames = ['j','k','l'];
  const hitLevel = step => step.low ? 'low' : step.overhead ? 'overhead' : 'ordinary';

  class Match {
    constructor({mode='versus', player=1, rival=(player+1)%fighters.length, emit=()=>{}, random=Math.random}={}) {
      Object.assign(this,{mode,player,rival,emit,random});
      this.wins = [0,0];
      this.round = 1;
      this.state = 'ready';
      this.roundSetup();
    }
    roundSetup() {
      this.time = ROUND_TIME;
      this.elapsed = 0;
      this.fighters = [this.makeFighter(this.player,255,1),this.makeFighter(this.rival,645,-1)];
      this.inputs = this.fighters.map(()=>({keys:new Set(),history:[],hitCount:0,lastHit:-5}));
      this.waves = [];
      this.cpuWait = .50;
      this.cpuGuard = 0;
      this.cpuGuardLow = false;
      this.dummyGuard = this.dummyGuard || 'none';
    }
    makeFighter(index,x,face) {
      const data = fighters[index];
      return {data,x,face,hp:data.hp,y:0,vy:0,stun:0,flash:0,attack:null,guard:false,crouch:false,walking:false,walkDistance:0,walkDirection:face};
    }
    start() {
      if (this.state === 'complete') {this.wins = [0,0];this.round = 1;}
      if (['ready','between','complete'].includes(this.state)) this.roundSetup();
      this.state = 'active';
      this.emit('start');
    }
    pause() {
      if (this.state === 'active') {this.clearInputs();this.state = 'paused';}
      else if (this.state === 'paused') this.state = 'active';
    }
    clearInputs() {
      for (const input of this.inputs) {input.keys.clear();input.history = [];}
    }
    keyDown(key, index=0) {
      if (this.state !== 'active' || (index!==0 && this.mode!=='local')) return;
      const input = this.inputs[index];
      if (!input || input.keys.has(key)) return;
      const player = this.fighters[index];
      input.keys.add(key);
      if (player.stun > 0) return;
      if (key === 'w' && player.y === 0 && !player.attack) {player.vy = 545;player.y = 0.1;}
      const command = key === 'a' || key === 'd' ? ((key === 'd') === (player.face === 1) ? 'F' : 'B') : key === 's' ? 'D' : ['i','j','k','l'].includes(key) ? key.toUpperCase() : '';
      if (command) {
        input.history.push({command, time:this.elapsed});
        input.history = input.history.filter(entry => this.elapsed - entry.time <= 1.12).slice(-4);
      }
      const special = basicNames[key] && !player.attack?.special && player.data.combos.find(move => input.history.map(entry => entry.command).join(' ') === move.keys.join(' '));
      if (special) {
        input.history = [];
        input.hitCount = 0;
        this.startAttack(player,special,true);
      } else if (basicNames[key] && !player.attack) {
        this.startBasic(player,key);
      }
    }
    keyUp(key, index=0) {this.inputs[index]?.keys.delete(key);}
    startBasic(fighter,key) {
      const [at,range,damage,duration] = fighter.data.attacks[key];
      const airborne = fighter.y>23;
      this.startAttack(fighter,{name:basicNames[key],duration,steps:[strike(at,range,damage,{push:key==='k'?64:key==='l'?40:23,low:key==='l'&&!airborne,overhead:key==='k'||airborne})],kind:key});
    }
    startAttack(fighter,move,special=false) {
      fighter.guard = false;
      fighter.crouch = false;
      fighter.attack = {move,special,age:0,index:0,armor:move.armor||0,parried:false,face:fighter.face};
      if (special) this.emit('combo',{fighter,name:move.name});
    }
    moveFighter(fighter,speed,dt) {
      const next = clamp(fighter.x + speed*dt,44,W-44);
      const distance = next-fighter.x;
      fighter.walking = distance!==0;
      if (fighter.walking) {
        fighter.walkDistance += Math.abs(distance);
        fighter.walkDirection = Math.sign(distance);
      }
      fighter.x = next;
    }
    updatePlayer(fighter,input,dt) {
      if (fighter.attack || fighter.stun>0) return;
      const {keys} = input;
      fighter.guard = keys.has('i') && fighter.y===0;
      fighter.crouch = keys.has('s') && fighter.y===0;
      const direction = Number(keys.has('d'))-Number(keys.has('a'));
      this.moveFighter(fighter,(fighter.guard || fighter.crouch ? 0 : direction)*fighter.data.speed,dt);
    }
    tick(dt) {
      if (this.state !== 'active') return;
      this.elapsed += dt;
      if (this.mode !== 'training') this.time = Math.max(0,this.time-dt);
      const [player,rival] = this.fighters;
      for (const fighter of this.fighters) {
        fighter.stun = Math.max(0,fighter.stun-dt);
        fighter.flash = Math.max(0,fighter.flash-dt);
        if (fighter.y > 0) {
          fighter.y = Math.max(0,fighter.y+fighter.vy*dt);
          fighter.vy -= 1410*dt;
        }
        fighter.walking = false;
      }
      this.updatePlayer(player,this.inputs[0],dt);
      if (this.mode === 'versus') this.updateCpu(rival,player,dt);
      else if (this.mode === 'local') this.updatePlayer(rival,this.inputs[1],dt);
      else if (rival.stun===0 && !rival.attack) {
        rival.guard = this.dummyGuard!=='none';
        rival.crouch = this.dummyGuard==='crouch';
      }
      if (Math.abs(player.x-rival.x)<54 && Math.abs(player.y-rival.y)<75) {
        const side = player.x <= rival.x ? 1 : -1;
        if (this.mode==='local') {
          const midpoint = clamp((player.x+rival.x)/2,71,W-71);
          player.x = midpoint-side*27;
          rival.x = midpoint+side*27;
        } else if (rival.x-side*54>=44 && rival.x-side*54<=W-44) {
          player.x = rival.x-side*54;
        } else {
          player.x = clamp(player.x,98,W-98);
          rival.x = player.x+side*54;
        }
      }
      player.face = player.x <= rival.x ? 1 : -1;
      rival.face = -player.face;
      // Collect both players' contacts before hitstun can cancel a same-frame attack.
      const contacts = this.mode==='local' ? [] : null;
      this.advanceAttack(player,rival,dt,contacts);
      this.advanceAttack(rival,player,dt,contacts);
      this.advanceWaves(dt,contacts);
      if (contacts) for (const hit of contacts) this.land(...hit);
      if (this.mode === 'training') {
        if (rival.hp <= 0) {rival.hp = rival.data.hp;this.emit('refill');}
        return;
      }
      if (player.hp <= 0 || rival.hp <= 0 || this.time <= 0) this.endRound();
    }
    updateCpu(rival,player,dt) {
      this.cpuWait -= dt;
      this.cpuGuard = Math.max(0,this.cpuGuard-dt);
      if (rival.attack || rival.stun > 0) return;
      const gap = Math.abs(rival.x-player.x);
      const wave = this.waves.find(w => w.owner===player && Math.abs(w.x-rival.x)<133);
      const incoming = wave?.hit || (gap < 185 && player.attack?.move.steps[player.attack.index]);
      if (this.cpuWait<=0 && incoming && this.random() < (rival.data.id==='madoka'?.64:.31)) {
        this.cpuGuard = .34;
        this.cpuWait = .38;
        this.cpuGuardLow = this.random()<.78 ? hitLevel(incoming)==='low' : this.random()<.5;
      }
      rival.guard = this.cpuGuard>0;
      rival.crouch = rival.guard && this.cpuGuardLow;
      if (rival.guard) return;
      const preferred = rival.data.id==='toru' ? 154 : rival.data.id==='koito' ? 94 : 120;
      if (this.cpuWait <= 0 && (gap < preferred+36 || (rival.data.id==='toru' && gap<435))) {
        this.cpuWait = .53 + this.random()*.49;
        if (this.random()<.22 || gap>200) {
          const choice = gap>200?0:Math.floor(this.random()*2);
          this.startAttack(rival,rival.data.combos[choice],true);
        } else {
          this.startBasic(rival,gap>145?'l':cpuNames[Math.floor(this.random()*3)]);
        }
      } else if (gap > preferred - 12) {
        this.moveFighter(rival,Math.sign(player.x-rival.x)*rival.data.speed*.70,dt);
      } else if (gap < preferred - 24 && ['toru','madoka'].includes(rival.data.id)) {
        this.moveFighter(rival,Math.sign(rival.x-player.x)*rival.data.speed*.46,dt);
      }
    }
    resolveHit(contacts,owner,target,step,face) {
      if (contacts) contacts.push([owner,target,step,face]);
      else this.land(owner,target,step,face);
    }
    advanceAttack(owner,target,dt,contacts) {
      const active = owner.attack;
      if (!active || owner.hp<=0) return;
      active.age += dt;
      const steps = active.move.steps;
      while (active.index<steps.length && active.age>=steps[active.index].at) {
        const step = steps[active.index++];
        if (step.dash) {
          const gap = (target.x-owner.x)*active.face;
          const dash = step.dash>0 && gap>=0 ? Math.min(step.dash,Math.max(0,gap-42)) : step.dash;
          owner.x = clamp(owner.x + dash*active.face,44,W-44);
        }
        const delta = (target.x-owner.x)*active.face;
        if (step.damage === 0) continue;
        this.emit('swing',{fighter:owner,kind:active.move.kind||'special'});
        const damage = step.damage + (active.parried?7:0);
        if (step.wave) this.waves.push({owner,target,x:owner.x+active.face*40,y:step.low?28:owner.y+106, speed:step.wave*active.face,hit:{...step,damage}});
        else if (delta >= -24 && delta <= step.range + (active.parried?48:0) && Math.abs(owner.y-target.y)<96) this.resolveHit(contacts,owner,target,{...step,damage},active.face);
      }
      if (active.age >= active.move.duration) owner.attack = null;
    }
    advanceWaves(dt,contacts) {
      this.waves = this.waves.filter(wave => {
        const before = wave.x;
        wave.x += wave.speed*dt;
        const target = wave.target;
        const crossed = Math.min(before,wave.x)<=target.x+35 && Math.max(before,wave.x)>=target.x-35;
        const low = target.y + (target.crouch?8:15), high = target.y + (target.crouch?85:208);
        if (crossed && wave.y>=low && wave.y<=high) {this.resolveHit(contacts,wave.owner,target,wave.hit,Math.sign(wave.speed));return false;}
        return wave.x>-45 && wave.x<W+45;
      });
    }
    land(owner,target,step,face) {
      if (target.hp<=0) return;
      const defender = target.attack;
      if (defender?.move.parry && defender.age<.53 && !defender.parried) {
        defender.parried = true;
        defender.age = .51;
        if (Math.abs(owner.x-target.x)<238) target.x = clamp(owner.x+face*112,44,W-44);
        this.emit('parry',{fighter:target});
        return;
      }
      const level = hitLevel(step);
      const correctStance = level==='ordinary' || (level==='low' ? target.crouch : !target.crouch);
      const blocked = target.guard && target.y===0 && correctStance && !step.unblockable;
      const attemptedGuard = target.guard;
      const damage = blocked ? step.damage*(target.data.defense || .24) : step.damage;
      target.hp = Math.max(0,target.hp-damage);
      target.flash = blocked?.10:.17;
      if (!blocked && defender?.armor > 0) defender.armor--;
      else if (!blocked) {
        target.attack = null;
        target.guard = false;
        target.stun = step.unblockable?.32:.23;
      }
      const ownerIndex = this.fighters.indexOf(owner);
      if (this.mode!=='training' || target===this.fighters[0]) {
        target.x = clamp(target.x + face*(step.push||16)*(blocked?.43:1),44,W-44);
      }
      if (!blocked && (ownerIndex===0 || this.mode==='local')) {
        const input = this.inputs[ownerIndex];
        input.hitCount = (!owner.attack?.special && this.elapsed-input.lastHit>.87) ? 1 : input.hitCount+1;
        input.lastHit = this.elapsed;
      }
      this.emit(blocked?'block':'hit',{fighter:target,owner,breakGuard:step.unblockable,wrongGuard:attemptedGuard&&!correctStance,level,damage});
    }
    endRound() {
      const [me,rival] = this.fighters;
      const difference = me.hp/me.data.hp - rival.hp/rival.data.hp;
      const winner = Math.abs(difference)<.001 ? -1 : difference>0 ? 0 : 1;
      if (winner >= 0) this.wins[winner]++;
      this.state = this.wins.some(score=>score===2) ? 'complete' : 'between';
      this.clearInputs();
      this.emit('result',{winner,endedByTime:this.time<=0});
      if (this.state === 'between') this.round++;
    }
  }

  if (typeof module === 'object' && module.exports) {module.exports = {Match,fighters};return;}
  const $ = id => document.getElementById(id);
  const canvas = $('battle'), ctx = canvas.getContext('2d');
  const animation = window.AquaAnimation;
  const selected = [1,2];
  let picking = 0, mode = 'versus', match, muted = false, audio, previous = 0;
  let feedbackUntil = 0, shake = 0, particles = [];

  function tone(event) {
    if (muted || !audio || audio.state !== 'running') return;
    const notes = {start:[340,570],combo:[290,650],hit:[155,54],block:[320,173],parry:[550,880],result:[450,190]};
    const pair = notes[event];
    if (!pair) return;
    const oscillator = audio.createOscillator(), gain = audio.createGain(), time = audio.currentTime;
    oscillator.type = ['hit','block'].includes(event)?'triangle':'sine';
    oscillator.frequency.setValueAtTime(pair[0],time);
    oscillator.frequency.exponentialRampToValueAtTime(pair[1],time+.11);
    gain.gain.setValueAtTime(.0001,time);
    gain.gain.exponentialRampToValueAtTime(.095,time+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,time+.16);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(time);oscillator.stop(time+.17);
  }
  function notify(message, ms=1250) {
    $('feedback').textContent = message;
    feedbackUntil = performance.now()+ms;
  }
  function burst(x,y,color,count,size) {
    for(let i=0;i<count;i++) {
      const a = Math.random()*Math.PI*2, force = 30+Math.random()*250;
      particles.push({x,y,vx:Math.cos(a)*force,vy:Math.sin(a)*force,lifetime:.19+Math.random()*.34,color,size:size+Math.random()*4});
    }
  }
  function handleEvent(type,event) {
    tone(type);
    if (type==='combo') {
      const index = match.fighters.indexOf(event.fighter);
      if (mode==='local') notify(`${index+1}P · ${event.name}`);
      else if (index===0) notify(event.name);
      burst(event.fighter.x,FLOOR-event.fighter.y-110,event.fighter.data.color,22,1);
    }
    if (type==='swing') {
      const fighter = event.fighter;
      burst(fighter.x+fighter.face*63,FLOOR-fighter.y-(event.kind==='l'?64:128),fighter.data.color,8,1);
    }
    if (type==='hit'||type==='block'||type==='parry') {
      const fighter = event.fighter;
      const color = type==='block'?'#a4d1ff':type==='parry'?'#ffe1a2':event.owner.data.color;
      burst(fighter.x,FLOOR-fighter.y-106,color,type==='hit'?24:14,1.5);
      if (type==='hit') shake=5;
      if (type==='parry') notify('招架成功');
      if (event.breakGuard && (mode==='local' || fighter===match.fighters[1])) notify('破防重击');
      else if (event.wrongGuard) notify(event.level==='low'?'下段穿过站防':'头顶攻击穿过蹲防');
      else if (type==='block') notify(fighter.crouch?'蹲防成功':'站防成功');
    }
    if (type==='refill') notify('训练对手体力恢复');
    if (type==='result') {
      const {winner,endedByTime} = event;
      const complete = match.state==='complete';
      const title = winner===-1?'平局':mode==='local'?`${winner+1}P ${complete?'获胜':'拿下一局'}`:complete?(winner===0?'你赢了':'对手获胜'):(winner===0?'拿下一局':'失去一局');
      showOverlay(title,endedByTime?'TIME UP':winner===-1?'DRAW':'K.O.',match.state==='complete'?'再来一场':'下一局');
    }
  }
  function showOverlay(title,caption,button) {
    $('overlay-title').textContent = title;
    $('overlay-caption').textContent = caption;
    $('start').textContent = button;
    $('overlay').hidden = false;
    $('pause').hidden = true;
  }
  function reset() {
    const local = mode==='local';
    const rival = local ? selected[1] : (selected[0]+1)%fighters.length;
    match = new Match({mode,player:selected[0],rival,emit:handleEvent});
    match.dummyGuard = $('dummy-guard').value;
    $('dummy-settings').hidden = mode!=='training';
    particles = [];
    clearHeldKeys();
    for (const choice of ['versus','local','training']) $(choice).setAttribute('aria-pressed',mode===choice);
    for (const id of ['first-guide-label','second-guide','second-touch','pick-player']) $(id).hidden = !local;
    $('roster-state').hidden = local;
    $('stage').closest('.game').classList.toggle('local-game',local);
    $('player-name').textContent = match.fighters[0].data.name;
    $('rival-name').textContent = match.fighters[1].data.name;
    $('rival-name').nextElementSibling.textContent = local?'2P':mode==='training'?'DUMMY':'CPU';
    refreshSelection();
    $('feedback').textContent = '';
    const caption = local?'LOCAL VERSUS':mode==='training'?'TRAINING DUMMY':'NOCTCHILL DUEL';
    const startLabel = local?'开始 1v1':mode==='training'?'开始练习':'开始对战';
    showOverlay('准备就绪',caption,startLabel);
  }
  function refreshSelection() {
    const local = mode==='local';
    const viewing = local?picking:0;
    const fighter = fighters[selected[viewing]];
    const labels = viewing===1 ? secondInputLabels : inputLabels;
    $('command-owner').textContent = local?`${viewing+1}P COMMANDS`:'COMMAND LIST';
    $('pick-1p').setAttribute('aria-pressed',viewing===0);
    $('pick-2p').setAttribute('aria-pressed',viewing===1);
    $('style').textContent = fighter.style;
    $('style').style.color = fighter.color;
    $('character').textContent = fighter.name;
    $('tactic').textContent = fighter.tactic;
    $('profile-picture').src = animation.portrait(fighter.id);
    $('commands').innerHTML = fighter.combos.map((move,i)=>`<div class="command"><div class="command-name"><span class="command-number">0${i+1}</span>${move.name}</div><div class="command-input">${move.keys.map(key=>`<kbd class="${'JKL'.includes(key)?'bright':''}">${labels[key]}</kbd>`).join('<span aria-hidden="true">·</span>')}</div><p>${move.note}</p></div>`).join('');
    for (const [index,button] of [...$('roster-cards').children].entries()) {
      button.setAttribute('aria-pressed',index===selected[viewing]);
      button.classList.toggle('first-pick',index===selected[0]);
      button.classList.toggle('rival',index===match.rival);
      const owners = [];
      if (index===selected[0]) owners.push('1P');
      if (index===match.rival) owners.push(local?'2P':mode==='training'?'DUMMY':'CPU');
      button.querySelector('.pick-marker').textContent = owners.join(' · ');
    }
  }
  function start() {
    if ($('help-dialog').open || match.state==='active') return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio && !muted) {audio ||= new Audio();audio.resume().catch(()=>{});}
    const resuming = match.state==='paused';
    match.start();
    $('overlay').hidden = true;
    $('pause').hidden = false;
    if (!resuming) notify(mode==='training'?'练习开始':'开演！',650);
    $('start').blur();
  }
  function pause() {
    if (match.state==='paused') {start();return;}
    if (match.state!=='active') return;
    match.pause();
    clearHeldKeys();
    showOverlay('对战暂停','PAUSED','继续');
  }
  function updateHud() {
    const [player,rival] = match.fighters;
    $('player-health').style.width = `${player.hp/player.data.hp*100}%`;
    $('rival-health').style.width = `${rival.hp/rival.data.hp*100}%`;
    $('clock').textContent = mode==='training'?'∞':String(Math.ceil(match.time)).padStart(2,'0');
    $('round-label').textContent = mode==='training'?'TRAINING':`ROUND ${match.state==='between'?match.round-1:match.round}`;
    ['player-rounds','rival-rounds'].forEach((id,index)=>[...$(id).children].forEach((pip,i)=>pip.classList.toggle('won',i<match.wins[index])));
    for (const [index,id] of ['hitcount','hitcount-2p'].entries()) {
      const input = match.inputs[index];
      $(id).textContent = (index===0 || mode==='local') && input.hitCount>=2 && match.elapsed-input.lastHit<.95 && match.state==='active' ? `${input.hitCount} HITS` : '';
    }
    if (feedbackUntil<performance.now() && $('feedback').textContent) $('feedback').textContent = '';
  }
  function ellipse(x,y,rx,ry,color) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function drawFighter(fighter,now) {
    const {data,attack,guard,crouch,flash,y,x} = fighter;
    const facing = attack?.face||fighter.face;
    const step = attack?.move.steps.reduce((best,next)=>Math.abs(next.at-attack.age)<Math.abs(best.at-attack.age)?next:best);
    const at = step?.at || 0;
    const motion = attack ? Math.max(0,1-Math.abs(attack.age-at)/.17) : 0;
    const kind = attack?.move.kind || (step?.low?'l':step?.overhead?'k':'j');
    const foot = FLOOR-y;
    ellipse(x,FLOOR+3,57-y*.10,9-y*.027,'#09081d9e');
    ctx.save();
    ctx.translate(x,foot);
    ctx.scale(facing,1);
    ctx.shadowBlur = guard||attack?.special?14:7;
    ctx.shadowColor = guard?'#83cdff':data.color;
    if (flash) ctx.filter = 'brightness(1.3)';
    const winner = match.state==='complete' && match.wins[match.fighters.indexOf(fighter)]===2;
    animation.draw(ctx,fighter,{time:match.state==='paused'?match.elapsed*1000:now,kind,step,motion,victory:winner});
    ctx.restore();
    if (y<8) {
      ctx.save();ctx.globalAlpha=.55;ctx.shadowColor=data.color;ctx.shadowBlur=13;ctx.strokeStyle=data.color;
      ctx.beginPath();ctx.ellipse(x,FLOOR+1,55,8,0,0,Math.PI);ctx.stroke();
      ctx.beginPath();ctx.ellipse(x,FLOOR+4,66+Math.sin(now*.004)*6,10,0,.24,Math.PI-.24);ctx.globalAlpha=.25;ctx.stroke();ctx.restore();
    }
    if (attack && motion>.23) {
      const low = kind==='l';
      ctx.save();
      ctx.translate(x+facing*36,foot-(low?48:kind==='k'?155:125));ctx.scale(facing,1);ctx.rotate(low?.08:kind==='k'?.64:-.27);
      ctx.globalAlpha = motion*.88;
      ctx.strokeStyle = data.color;ctx.shadowColor = data.color;ctx.shadowBlur = 16;
      ctx.lineWidth = kind==='k'?12:kind==='j'?5:8;
      ctx.beginPath();ctx.ellipse(10,0,low?79:64,low?25:42,0,-1.32,1.35);ctx.stroke();
      ctx.lineWidth = 2;ctx.strokeStyle='#f3fbff';ctx.beginPath();ctx.ellipse(12,-2,low?82:66,low?29:46,0,-1.10,1.1);ctx.stroke();
      ctx.restore();
    }
    if (guard || attack?.move.parry && attack.age < .53) {
      ctx.save();ctx.strokeStyle=attack?.move.parry?'#ffb7d9':'#8fe9ff';ctx.globalAlpha=.79;ctx.shadowBlur=16;ctx.shadowColor=ctx.strokeStyle;ctx.lineWidth=3;
      ctx.beginPath();ctx.ellipse(x+facing*26,foot-(crouch?63:108),crouch?59:48,crouch?65:108,0,facing===1?-1.22:1.94,facing===1?1.22:4.34);ctx.stroke();ctx.restore();
    }
  }
  function render(now,dt) {
    ctx.clearRect(0,0,W,H);
    ctx.save();
    if (shake>0) {ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake=Math.max(0,shake-39*dt);}
    const glow = ctx.createLinearGradient(0,FLOOR,0,H);
    glow.addColorStop(0,'#4966ff2b');glow.addColorStop(1,'#130d2c70');ctx.fillStyle=glow;ctx.fillRect(0,FLOOR,W,H-FLOOR);
    ctx.strokeStyle='#b6bbff24';ctx.beginPath();ctx.moveTo(0,FLOOR);ctx.lineTo(W,FLOOR);ctx.stroke();
    for(let i=0;i<23;i++) {
      const x=(i*193+now*(i%2===0?.012:.025))%W, y=115+(i*47)%302;
      ellipse(x,y,1.1,1.1,`rgb(195 215 255 / ${.12+(Math.sin(now*.001+i)+1)*.13})`);
    }
    for (const fighter of match.fighters) drawFighter(fighter,now);
    for (const wave of match.waves) {
      ctx.save();ctx.translate(wave.x,FLOOR-wave.y);ctx.scale(Math.sign(wave.speed),1);ctx.shadowBlur=19;ctx.shadowColor=wave.owner.data.color;
      ellipse(-8,0,32,10,wave.owner.data.color);ellipse(5,0,20,4,'#edfcff');ctx.restore();
    }
    particles = particles.filter(p=>{
      p.lifetime -= dt;
      p.x += p.vx*dt;p.y += p.vy*dt;p.vy += 300*dt;
      if(p.lifetime<=0)return false;
      ctx.globalAlpha=Math.min(1,p.lifetime*4);ellipse(p.x,p.y,p.size,p.size*.6,p.color);return true;
    });
    ctx.restore();
    ctx.globalAlpha=1;
    updateHud();
  }
  function frame(now) {
    const dt = Math.min(.045,(now-(previous||now))/1000);
    previous = now;
    match.tick(dt);
    render(now,dt);
    requestAnimationFrame(frame);
  }
  $('roster-cards').innerHTML = fighters.map(fighter=>`<button type="button" class="fighter-card" style="--card-color:${fighter.card}" aria-pressed="false"><img src="${animation.portrait(fighter.id)}" alt=""><span class="pick-marker" aria-hidden="true"></span><span class="card-copy"><span>${fighter.style}</span><strong>${fighter.name}</strong></span></button>`).join('');
  [...$('roster-cards').children].forEach((btn,i)=>btn.addEventListener('click',()=>{
    const slot = mode==='local'?picking:0;
    if (i!==selected[slot]) {selected[slot]=i;reset();}
  }));
  for (const [index,id] of ['pick-1p','pick-2p'].entries()) $(id).addEventListener('click',()=>{
    picking=index;
    refreshSelection();
  });
  $('start').addEventListener('click',start);
  $('pause').addEventListener('click',pause);
  for (const choice of ['versus','local','training']) $(choice).addEventListener('click',()=>{
    if (mode===choice) return;
    mode=choice;
    picking=0;
    if (mode==='training') $('dummy-guard').value='none';
    reset();
  });
  $('dummy-guard').addEventListener('change',event=>{match.dummyGuard=event.target.value;});
  $('sound').addEventListener('click',()=>{muted=!muted;$('sound').setAttribute('aria-pressed',!muted);$('sound').title=muted?'开启音效':'关闭音效';$('sound').setAttribute('aria-label',$('sound').title);});
  $('help').addEventListener('click',()=>{if(match.state==='active')pause();$('help-dialog').showModal();});
  $('help-close').addEventListener('click',()=>$('help-dialog').close());
  const heldButtons = new Set();
  const controlSources = new Map();
  function clearHeldKeys() {
    match.clearInputs();
    for(const button of heldButtons) button.classList.remove('active');
    heldButtons.clear();
    controlSources.clear();
  }
  function activeControl(index,key) {
    return [...controlSources.values()].some(control=>control.index===index && control.key===key);
  }
  function pressControl(source,index,key) {
    if (controlSources.has(source) || match.state!=='active' || (index===1 && mode!=='local')) return;
    if (!activeControl(index,key)) match.keyDown(key,index);
    controlSources.set(source,{index,key});
  }
  function releaseControl(source) {
    const control = controlSources.get(source);
    if (!control) return;
    const {index,key} = control;
    controlSources.delete(source);
    if (!activeControl(index,key)) match.keyUp(key,index);
  }
  window.addEventListener('keydown',event=>{
    if (event.ctrlKey || event.metaKey || event.altKey || $('help-dialog').open) return;
    const key = event.key.toLowerCase();
    if (key==='escape' && ['active','paused'].includes(match.state)) {event.preventDefault();if(!event.repeat)pause();return;}
    if (key==='r') {event.preventDefault();if(!event.repeat){reset();start();}return;}
    const first = firstKeys[event.code], second = mode==='local' && secondKeys[event.code];
    if ((first || second) && match.state==='active') {
      event.preventDefault();
      if (!event.repeat) pressControl(`key:${event.code}`,first?0:1,first||second);
    }
  });
  window.addEventListener('keyup',event=>releaseControl(`key:${event.code}`));
  window.addEventListener('blur',()=>{clearHeldKeys();if(match.state==='active')pause();});
  for (const button of document.querySelectorAll('[data-key]')) {
    const key = button.dataset.key, index = button.closest('[data-player]')?1:0;
    button.addEventListener('pointerdown',event=>{
      event.preventDefault();
      if(match.state!=='active')return;
      button.setPointerCapture(event.pointerId);
      heldButtons.add(button);
      button.classList.add('active');
      pressControl(`pointer:${event.pointerId}`,index,key);
    });
    ['pointerup','pointercancel','lostpointercapture'].forEach(type=>button.addEventListener(type,event=>{
      heldButtons.delete(button);
      button.classList.remove('active');
      releaseControl(`pointer:${event.pointerId}`);
    }));
  }
  reset();
  requestAnimationFrame(frame);
})();
