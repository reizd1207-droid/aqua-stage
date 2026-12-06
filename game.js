(() => {
  'use strict';
  const W = 1456, H = 885, FLOOR = 777, ROUND_TIME = 60;
  const JUMP_SCALE = 1.3, TAKEOFF_SCALE = Math.sqrt(JUMP_SCALE);
  const AIR_STEER_SCALE = 1.5/TAKEOFF_SCALE;
  const JUMP_SPEED = 620, GRAVITY = 1100, AERIAL_LIMIT = 225*JUMP_SCALE;
  const FRAME_TIME = 1/60, THROW_RECOVERY = .45, TECH_WINDOW = .17;
  const QUICK_SUPER_DAMAGE = .8;
  const EDGE = 44, BODY_GAP = 54;
  const HIT_REACH_PAD = 6, HIT_HEIGHT_PAD = 24, WAVE_HALF_WIDTH = 39;
  const fighterGeometry = typeof module==='object' && module.exports ? require('./fighter-geometry.js') : window.AquaFighterGeometry;
  const inStrikeRange = (distance,range) => distance>=-24-HIT_REACH_PAD && distance<=range+HIT_REACH_PAD;
  const FALL_TIME = .24, KNOCKDOWN_TIME = 1.62, GET_UP_TIME = .25, WAKE_THROW_PROTECTION = .18;
  const BAR = 100, STANDARD_METER = 2 * BAR, MAX_METER = 3 * BAR;
  const WALK_SCALE = .7, MOVE_SPEED_SCALE = .9, DASH_SPEED_SCALE = 1.3, DASH_TIME = .8, DASH_WINDOW = .25;
  const SUPER_KEYS = ['u','o','p'];
  const FULL_GUARD_DRAIN = 24, METER_GAIN = 1.5, SUPER_DAMAGE = .8, THROW_DAMAGE = 16;
  const ULTIMATE_DAMAGE_SCALE = 1.2;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const bodyTop = fighter=>fighter.y+(fighter.down?52:fighter.crouch?115:150);
  const bodiesOverlap = (a,b)=>a.y<bodyTop(b) && b.y<bodyTop(a);
  function headHeight(fighter) {
    const size=fighterGeometry[fighter.data.id];
    if (fighter.y>0) return fighter.y+size.jump;
    if (fighter.crouch) return fighter.guard ? size.crouchGuard : size.crouch;
    if (fighter.guard) return size.guard;
    return fighter.walking ? size.walk : size.idle+3;
  }
  function protectedFrom(fighter,property,now) {
    const attack=fighter.attack;
    return attack?.move[property] && now-attack.startedAt<=attack.move[property]+1e-8;
  }
  function vulnerableTop(target,now) {
    const top=headHeight(target);
    return protectedFrom(target,'upperInvuln',now) ? target.y+(top-target.y)*.48 : top;
  }
  function strikeHeightOverlaps(step,owner,target,antiAir,now) {
    if (antiAir && target.y<=0) return false;
    if (owner.y>0 && protectedFrom(target,'airInvuln',now)) return false;
    const bottom=owner.y+(step.airRange ? step.airRange[0]-HIT_HEIGHT_PAD : 0);
    const top=owner.y+(step.airRange?.[1]??96)+HIT_HEIGHT_PAD;
    if (protectedFrom(target,'upperInvuln',now)) {
      const contact=step.airRange ? bottom : owner.y+(step.low?0:owner.y>0?50:step.overhead?148:136);
      if (contact>vulnerableTop(target,now)) return false;
    }
    return target.y<=top && headHeight(target)>=bottom;
  }
  function waveHeightOverlaps(target,height) {
    return height>=waveHitFloor(target) && height<=headHeight(target);
  }
  function waveHitFloor(target) {
    return target.y+(target.crouch?3:7);
  }
  function overlapInterval(position,velocity,min,max,dt) {
    if (velocity===0) return position>=min && position<=max ? [0,dt] : null;
    const a=(min-position)/velocity,b=(max-position)/velocity;
    const start=Math.max(0,Math.min(a,b)),end=Math.min(dt,Math.max(a,b));
    return start<=end ? [start,end] : null;
  }
  function firstOverlap(horizontal,vertical) {
    if (!horizontal || !vertical) return null;
    const time=Math.max(horizontal[0],vertical[0]);
    return time<=Math.min(horizontal[1],vertical[1]) ? time : null;
  }
  function waveHitTime(wave,dt,now) {
    const target=wave.target;
    if (target.down || target.hp<=0 || wave.rise && target.y<=15) return null;
    return firstOverlap(
      overlapInterval(wave.x-target.x,wave.speed,-WAVE_HALF_WIDTH,WAVE_HALF_WIDTH,dt),
      overlapInterval(wave.y,wave.rise,waveHitFloor(target),vulnerableTop(target,now),dt)
    );
  }
  function waveClashTime(a,b,dt) {
    if (a.owner===b.owner || a.speed*b.speed>=0 || (b.x-a.x)*a.speed<0) return null;
    const halfWidth=wave=>wave.hit.superBars?36:28;
    const halfHeight=wave=>wave.hit.superBars?22:13;
    const width=halfWidth(a)+halfWidth(b),height=halfHeight(a)+halfHeight(b);
    return firstOverlap(
      overlapInterval(a.x-b.x,a.speed-b.speed,-width,width,dt),
      overlapInterval(a.y-b.y,a.rise-b.rise,-height,height,dt)
    );
  }
  function receiveDamage(fighter,damage) {
    const health=fighter.hp/fighter.data.hp;
    const reduction=.7*clamp((.50-health)/.40,0,1);
    const dealt=damage*(1-reduction);
    fighter.hp=Math.max(0,fighter.hp-dealt);
    return dealt;
  }
  const horizontal = keys=>Number(keys.has('d'))-Number(keys.has('a'));
  const meterTotal = fighter=>fighter.meter+fighter.reserve;
  function gainMeter(fighter,base) {
    const gain=base*METER_GAIN;
    const regular=Math.min(gain,Math.max(0,STANDARD_METER-fighter.meter));
    fighter.meter+=regular;
    fighter.reserve=clamp(fighter.reserve+gain-regular,0,BAR);
  }
  function spendMeter(fighter,cost) {
    const regular=Math.min(fighter.meter,cost);
    fighter.meter-=regular;
    fighter.reserve=Math.max(0,fighter.reserve-(cost-regular));
  }
  const strike = (at, range, damage, options = {}) => ({at, range, damage, ...options});
  const combo = (name, keys, note, duration, steps, options = {}) => ({name, keys: keys.split(' '), note, duration, steps, ...options});
  const superInputs = [['236236','J'],['214214','K'],['236236','K']];
  const superMove = (name, bars, note, duration, reach, steps, options = {}) => {
    const [motion,button] = superInputs[bars-1];
    return {name, bars, note, duration, reach, steps, motion:[...motion], button, ...options};
  };
  const ultimateMove = (name,note,duration,reach,opener,sequence,options={}) =>
    superMove(name,3,note,duration,reach,[opener],{sequence,...options});
  const fighters = [
    {id:'koito', name:'福丸小糸', style:'轻击抢招', color:'#b7a8ff', card:'#54498a', hp:149, speed:284, airSpeed:1.16, jumpSpeed:645,
      tactic:'用轻击抢近身，跳起后快速调整方向，也能用空中突进缩短距离。',
      throw:{name:'借步带倒',distance:67,duration:.37},
      attacks:{j:[.075,108,6,.27], k:[.215,129,13,.48], l:[.16,138,9,.52]},
      combos:[
        combo('泡影三连','2 3 6 J','两次贴身轻击后接下段扫踢，命中可扫倒对手。',.75,[strike(.12,116,6,{dash:39}),strike(.25,126,7),strike(.44,146,11,{push:48,low:true,knockdown:true})]),
        combo('花沫空步','2 1 4 L','跳起后向前突进，接一记空中踢。每次起跳可用一次。',.46,[
          strike(.25,113,11,{airRange:[-146,70],overhead:true,pose:'l',push:37})],
          {airDash:{duration:.22,speed:720,minHeight:50}}),
        combo('星跃升龙拳','6 2 3 K','压低重心后起跳出拳。近身两段命中击倒，前 8 帧回避空中打击，落地有破绽。',55/60,[
          strike(6/60,106,10.5,{until:9/60,dash:15,hop:338,airRange:[32,198],launch:240,push:5}),
          strike(9/60,108,9,{until:16/60,airRange:[75,240],push:61,knockdown:true})],
          {antiAir:true,groundContact:true,frontOnly:true,shoryuken:true,airInvuln:8/60,reach:121})],
      supers:[
        superMove('Skip',1,'短距离抢招，滑步贴身打出三记轻击。',.68,177,[
          strike(.08,112,6,{dash:65}),strike(.22,119,7,{push:10}),strike(.37,134,10,{push:44})]),
        superMove('Ripple Step',2,'先小步退开，再折返扫低，接一记头顶踢。',1.05,195,[
          strike(.08,0,0,{dash:-78}),strike(.32,127,10,{dash:160,low:true,push:11}),
          strike(.52,148,13,{dash:32,overhead:true,pose:'l',push:18}),strike(.71,140,13,{dash:18,push:69})]),
        ultimateMove('Starstep','滑步贴近后交替出掌，最后抬膝侧踢，挑飞对手。',.59,198,
          strike(.13,112,0,{dash:86,fraction:.05,pose:'j',push:8}),
          {duration:2.12,hits:[[.65,.06],[.99,.07],[1.47,.10]],push:74,launch:185})]},
    {id:'toru', name:'浅仓透', style:'距离牵制', color:'#77ebff', card:'#246f8d', hp:152, speed:245,
      tactic:'踢击距离最远，拉开身位后用水波逼对手防御。',
      throw:{name:'回潮摆投',distance:72,duration:.42,reverse:true},
      attacks:{j:[.09,122,8,.285], k:[.235,146,14,.50], l:[.15,191,12,.46]},
      combos:[
        combo('折光潮汐','2 3 6 J','发射一道水波，基础伤害 25 点，适合中远距离。',.89,[strike(.18,0,25,{wave:575})]),
        combo('回涌水线','2 1 4 L','滑步踢接一道低位水波。',.82,[strike(.13,170,9,{dash:49}),strike(.40,0,12,{wave:620,push:54,low:true})]),
        combo('斜潮截空','6 2 3 K','从中距离送出两道斜向水波，封住跳入路线。',.77,[
          strike(.13,0,7,{wave:700,waveHeight:114,rise:280,launch:200,pose:'k',push:12}),
          strike(.31,0,11,{wave:735,waveHeight:137,rise:330,pose:'k',push:74})],{antiAir:true,reach:430})],
      supers:[
        superMove('Ebb',1,'甩出一道快浪，把对手推回远处。',.62,900,[
          strike(.16,0,20,{wave:855,waveHeight:72,push:128,pose:'k'})]),
        superMove('Night Tide',2,'依次送出平浪、低潮和高浪，迫使对手换防。',1.32,965,[
          strike(.24,0,9,{wave:710,waveHeight:67,push:24,pose:'k'}),
          strike(.49,0,12,{wave:710,low:true,push:26}),
          strike(.78,0,17,{wave:710,waveHeight:76,overhead:true,push:97})]),
        ultimateMove('Blue Hour','先掷出一道横浪。命中后，暗潮相继涌来并把对手卷倒。',.68,1000,
          strike(.19,0,0,{wave:845,waveHeight:73,fraction:.06,pose:'k',push:8}),
          {duration:2.32,hits:[[.68,.07],[1.12,.08],[1.71,.09]],push:105,down:true})]},
    {id:'madoka', name:'樋口円香', style:'守势反击', color:'#ff9abb', card:'#7c3c63', hp:157, speed:234, defense:.13,
      tactic:'格挡时削血更少。诱使对手出手，再用反击窗口还击。',
      throw:{name:'折身别摔',distance:55,duration:.40},
      attacks:{j:[.11,107,7,.30], k:[.20,139,15,.54], l:[.17,155,10,.48]},
      combos:[
        combo('镜海返照','2 3 6 J','先进入招架。触发后会追加更强的反击。',1.04,[strike(.53,145,12),strike(.76,172,8,{push:60})],{parry:.53,parryBonus:7}),
        combo('退潮弧光','2 3 6 L','拉出距离后回身，收尾把对手击退。',.91,[strike(.11,0,0,{dash:-52}),strike(.38,143,10,{dash:63}),strike(.59,171,14,{push:103})]),
        combo('空镜返身','6 2 3 K','接住跳跃近身攻击才会出手，连续两击把对手送远。',.95,[
          strike(.36,145,9,{airRange:[0,210],launch:225,pose:'k',push:16}),
          strike(.55,174,13,{airRange:[0,225],push:103})],{antiAir:true,reach:160,parry:.36,parryAir:true,counterOnly:true})],
      supers:[
        superMove('Prism Cut',1,'主动滑步切入，第二击从头顶斩落，可用站防挡住。',.73,220,[
          strike(.15,116,10,{dash:104,pose:'j',push:12}),
          strike(.34,153,15,{dash:18,overhead:true,pose:'k',push:76})]),
        superMove('Silent Mirror',2,'延长招架窗口。成功后挥出镜浪，近身会多中一击。',1.19,900,[
          strike(.55,155,13,{pose:'k',push:18}),strike(.72,0,26,{wave:825,waveHeight:70,push:115,pose:'k'})],
          {parry:.55,counterOnly:true}),
        ultimateMove('Mirror Verdict','起手可招架一击。转肩切掌接斜向上挑，最后跨步双掌击退对手。',.75,213,
          strike(.28,159,0,{dash:54,pose:'j',fraction:.07,push:8}),
          {duration:2.24,hits:[[.70,.07],[1.05,.08],[1.59,.10]],push:91},{parry:.28})]},
    {id:'hinana', name:'市川雏菜', style:'突进压制', color:'#ffcb88', card:'#8d5839', hp:151, speed:241,
      tactic:'打近身逼对手守，突进能扛一次攻击，重击收尾可破防。',
      throw:{name:'踏步坐摔',distance:82,duration:.44},
      attacks:{j:[.13,111,8,.34], k:[.28,139,17,.62], l:[.17,151,11,.47]},
      combos:[
        combo('浪尖节拍','2 3 6 L','突进起手带一次霸体，接两段贴身压制。',.90,[strike(.22,126,7,{dash:69}),strike(.39,132,7,{dash:25}),strike(.59,144,10,{push:63})],{armor:1,armorUntil:.30}),
        combo('盛夏重拍','2 1 4 K','轻击贴近后接下砸，最后一击可破防。',1.00,[strike(.13,111,7,{dash:43}),strike(.39,131,9,{dash:18,overhead:true}),strike(.64,147,12,{overhead:true,unblockable:true,push:74})]),
        combo('晴空拍落','6 2 3 K','顶住一次攻击，向上重拍截空，再把对手拍倒。',.92,[
          strike(.23,139,10,{dash:29,airRange:[24,225],launch:275,pose:'k',push:10}),
          strike(.44,156,14,{dash:24,airRange:[16,240],pose:'k',push:100,knockdown:true})],{antiAir:true,reach:162,armor:1,armorUntil:.33})],
      supers:[
        superMove('Sunny Pop',1,'起手能扛住一次命中，再向前下砸，蹲防挡不住。',.80,260,[
          strike(.255,138,22,{dash:122,overhead:true,push:84})],{armor:1,armorUntil:.30}),
        superMove('Heatwave',2,'突进起手能扛两击，接下段、轻击和头顶重拍。',1.17,272,[
          strike(.26,137,9,{dash:135,low:true,push:12}),strike(.43,136,8,{dash:24,push:12}),
          strike(.62,153,20,{dash:28,overhead:true,push:110})],{armor:2,armorUntil:.34}),
        ultimateMove('Solar Encore','带霸体低位突进。双掌上挑后跃起，在落地的重拍将对手击倒。',.78,254,
          strike(.235,133,0,{dash:121,low:true,fraction:.075,push:9}),
          {duration:2.42,hits:[[.76,.075],[1.18,.085],[1.80,.115]],push:119,down:true},
          {armor:2,armorUntil:.31})]}
  ];
  const basicNames = {j:'轻击', k:'重击', l:'踢击'};
  for (const fighter of fighters) {
    const [jabStartup,jabRange]=fighter.attacks.j;
    fighter.throw.startup=jabStartup+FRAME_TIME;
    fighter.throw.range=jabRange;
    fighter.throw.damage=THROW_DAMAGE;
  }
  const inputLabels = {'1':'↙','2':'↓','3':'↘','4':'←','6':'→',J:'J',K:'K',L:'L'};
  const secondInputLabels = {...inputLabels,J:'1',K:'2',L:'3'};
  const directionNames = {'1':'后下','2':'下','3':'前下','4':'后','6':'前'};
  const directionKeys = new Set(['a','s','d']);
  const MOTION_WINDOW = .95, ATTACK_WINDOW = .39, ULTIMATE_WINDOW = 1.55;
  const motionPatterns = {
    '236':/236$/,
    '214':/214$/,
    '623':/(?:(?:63?23|323)6?|636)$/,
    // A double quarter circle needs both cardinals twice and at least one diagonal.
    // Also allow the diagonal that can occur while rolling back to down between circles.
    '236236':/2(?:363?23?6|63?236)$/,
    '214214':/2(?:141?21?4|41?214)$/
  };
  const firstKeys = {KeyA:'a',KeyD:'d',Space:'w',KeyS:'s',KeyI:'i',KeyJ:'j',KeyK:'k',KeyL:'l',KeyU:'u',KeyO:'o',KeyP:'p',KeyH:'h'};
  const secondKeys = {ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s',Digit0:'i',Digit1:'j',Digit2:'k',Digit3:'l',Digit4:'u',Digit5:'o',Digit6:'h',Digit7:'p',Numpad0:'i',Numpad1:'j',Numpad2:'k',Numpad3:'l',Numpad4:'u',Numpad5:'o',Numpad6:'h',Numpad7:'p'};
  const cpuNames = ['j','k','l'];
  const cpuDifficulty = {
    easy:{opening:.80,wait:1.65,guard:.24,guardStance:.44,fullGuard:.12,antiAir:.095,
      airDash:.04,superUse:.25,throwUse:.30,throwTech:.10,combo:.08},
    normal:{opening:.50,wait:1,guard:1,guardStance:.78,fullGuard:.40,antiAir:.40,
      airDash:.15,superUse:1,throwUse:1,throwTech:.30,combo:.22},
    hard:{opening:.30,wait:.68,guard:1.46,guardStance:.95,fullGuard:.57,antiAir:.68,
      airDash:.25,superUse:1.24,throwUse:1.38,throwTech:.52,combo:.49}
  };
  const hitLevel = step => step.low ? 'low' : step.overhead ? 'overhead' : 'ordinary';
  const rise = (fighter,speed) => {
    fighter.y = Math.max(fighter.y,.1);
    fighter.vy = Math.min(speed,Math.sqrt(2*GRAVITY*Math.max(0,AERIAL_LIMIT-fighter.y)));
  };
  const jump = fighter => rise(fighter,(fighter.data.jumpSpeed||JUMP_SPEED)*TAKEOFF_SCALE);
  function motionDirection(keys,face) {
    const direction = horizontal(keys)*face;
    if (keys.has('s')) return String(2+direction);
    return direction===0?'':String(5+direction);
  }
  function matchesMotion(history,directions,now,window=MOTION_WINDOW) {
    const pattern=motionPatterns[directions.join('')];
    const matchesAt = end => {
      if (now-history[end-1].time>ATTACK_WINDOW) return false;
      const sequence=history.slice(0,end).map(step=>step.direction).join('');
      const matched=pattern.exec(sequence);
      return matched!==null && now-history[matched.index].time<=window;
    };
    if (history.length<3) return false;
    if (matchesAt(history.length)) return true;
    const last = history.at(-1), diagonal = history.at(-2);
    // Accept a quick attack after releasing one half of the last diagonal.
    const components = {'1':'24','3':'26'};
    return last.release && components[diagonal.direction]?.includes(last.direction) &&
      matchesAt(history.length-1);
  }

  class Match {
    constructor({mode='versus',difficulty='normal',player=1,rival=(player+1)%fighters.length,emit=()=>{},random=Math.random}={}) {
      Object.assign(this,{mode,player,rival,emit,random});
      this.cpu = Object.hasOwn(cpuDifficulty,difficulty) ? cpuDifficulty[difficulty] : cpuDifficulty.normal;
      this.wins = [0,0];
      this.round = 1;
      this.state = 'ready';
      this.roundSetup();
    }
    roundSetup(heldMeters) {
      this.time = ROUND_TIME;
      this.elapsed = 0;
      this.fighters = [this.makeFighter(this.player,W/2-195,1),this.makeFighter(this.rival,W/2+195,-1)];
      if (heldMeters) this.fighters.forEach((fighter,index)=>Object.assign(fighter,heldMeters[index]));
      this.inputs = this.fighters.map(()=>({keys:new Set(),history:[],dashTap:null,hitCount:0,lastHit:-5}));
      this.waves = [];
      this.grapple = null;
      this.cinematic = null;
      this.cpuWait = this.cpu.opening;
      this.cpuGuard = 0;
      this.cpuGuardLow = false;
      this.dummyGuard = this.dummyGuard || 'none';
    }
    makeFighter(index,x,face) {
      const data = fighters[index];
      return {data,x,face,hp:data.hp,meter:0,reserve:0,y:0,vy:0,stun:0,flash:0,attack:null,guard:false,fullGuard:false,
        guardFacing:0,guardUntil:0,blockUntil:0,crouch:false,walking:false,walkDistance:0,walkDirection:face,
        dash:null,airDashUsed:false,down:null,wake:0};
    }
    start() {
      if (this.state === 'complete') {this.wins = [0,0];this.round = 1;}
      if (this.state === 'between') this.roundSetup(this.fighters.map(({meter,reserve})=>({meter,reserve})));
      else if (this.state === 'ready' || this.state === 'complete') this.roundSetup();
      this.state = 'active';
      this.emit('start');
    }
    pause() {
      if (this.state === 'active') {this.clearInputs();this.state = 'paused';}
      else if (this.state === 'paused') this.state = 'active';
    }
    clearInputs() {
      for (const input of this.inputs) {input.keys.clear();input.history = [];input.dashTap=null;}
    }
    keyDown(key, index=0) {
      if (this.state !== 'active' || (index!==0 && this.mode!=='local')) return;
      const input = this.inputs[index];
      if (!input || input.keys.has(key)) return;
      const player = this.fighters[index];
      const previousDirection = motionDirection(input.keys,player.face);
      input.keys.add(key);
      if (this.cinematic || this.elapsed<player.blockUntil) return;
      if (key==='h') {
        input.history = [];
        if (this.grapple?.target===player && this.grapple.age<=TECH_WINDOW) this.breakThrow();
        else this.startThrow(player);
        return;
      }
      if (this.grapple || player.stun>0 || player.down) return;
      if (directionKeys.has(key)) {
        this.recordDirection(input,player.face,previousDirection,false);
        this.checkDashTap(player,input,key);
        return;
      }
      input.dashTap=null;
      if (player.dash) return;
      const superIndex=SUPER_KEYS.indexOf(key);
      if (superIndex!==-1) {
        input.history = [];
        this.startSuper(player,superIndex,QUICK_SUPER_DAMAGE);
        return;
      }
      if (basicNames[key] && !player.attack && player.y===0) {
        const commandSuper=player.data.supers.findIndex(move=>move.button.toLowerCase()===key &&
          meterTotal(player)+1e-8>=move.bars*BAR && matchesMotion(input.history,move.motion,this.elapsed,ULTIMATE_WINDOW));
        if (commandSuper!==-1 && this.startSuper(player,commandSuper)) return;
      }
      if (key === 'w' && player.y === 0 && !player.attack) jump(player);
      const special = basicNames[key] && !player.attack?.special && player.data.combos.find(move =>
        move.keys[3]===key.toUpperCase() && (!move.antiAir || player.y===0) &&
        (!move.airDash || this.canAirDash(player,move)) &&
        matchesMotion(input.history,move.keys.slice(0,-1),this.elapsed));
      input.history = [];
      if (special) {
        input.hitCount = 0;
        this.startAttack(player,special,true);
      } else if (basicNames[key] && !player.attack) {
        if (key==='j' && player.y===0 && motionDirection(input.keys,player.face)==='6') {
          const [,reach,damage]=player.data.attacks.j;
          this.startAttack(player,{name:'迎空轻击',kind:'j',antiAir:true,upperInvuln:11/60,duration:30/60,
            steps:[strike(7/60,reach,damage+2,{until:12/60,airRange:[96,235],launch:160,push:31})]});
        } else this.startBasic(player,key);
      }
    }
    keyUp(key, index=0) {
      const input = this.inputs[index];
      if (!input?.keys.has(key)) return;
      const fighter = this.fighters[index];
      const previousDirection = motionDirection(input.keys,fighter.face);
      input.keys.delete(key);
      if (key==='i' && fighter.fullGuard) {
        fighter.fullGuard=false;
        fighter.guard=false;
      }
      if (this.state==='active' && fighter.stun===0 && !fighter.down && !this.grapple && !this.cinematic && directionKeys.has(key)) {
        this.recordDirection(input,fighter.face,previousDirection,true);
      }
    }
    recordDirection(input,face,previous,release) {
      const direction = motionDirection(input.keys,face);
      if (!direction || direction===previous) return;
      input.history = input.history.filter(entry=>this.elapsed-entry.time<=ULTIMATE_WINDOW).slice(-7);
      input.history.push({direction,time:this.elapsed,release});
    }
    checkDashTap(fighter,input,key) {
      const reverseKey=fighter.dash?.direction===1?'a':'d';
      if (fighter.dash && key===reverseKey) {
        fighter.dash=null;
        fighter.dashing=false;
        input.dashTap=null;
        return;
      }
      const direction=horizontal(input.keys);
      if (!direction || input.keys.has('s') || input.keys.has('i') && meterTotal(fighter)>0 ||
          fighter.y>0 || fighter.attack || fighter.dash) {
        input.dashTap=null;
        return;
      }
      const last=input.dashTap;
      if (last?.key===key && this.elapsed-last.time<=DASH_WINDOW && this.startDash(fighter,direction)) {
        input.dashTap=null;
        input.history=[];
      } else {
        input.dashTap={key,time:this.elapsed};
      }
    }
    startDash(fighter,direction) {
      if (this.grapple || fighter.attack || fighter.stun>0 || fighter.down || fighter.dash ||
          fighter.y>0 || fighter.fullGuard || fighter.hp<=0 || !direction) return false;
      fighter.dash={direction,left:DASH_TIME};
      fighter.guard=false;
      fighter.crouch=false;
      return true;
    }
    advanceDash(fighter,dt) {
      const dash=fighter.dash;
      fighter.dashing=true;
      this.moveFighter(fighter,dash.direction*fighter.data.speed*DASH_SPEED_SCALE,Math.min(dt,dash.left));
      dash.left-=dt;
      if (dash.left<=1e-8) fighter.dash=null;
    }
    startBasic(fighter,key) {
      const [at,range,damage,duration] = fighter.data.attacks[key];
      const airborne = fighter.y>23;
      this.startAttack(fighter,{name:basicNames[key],duration,steps:[strike(at,range,damage,{push:key==='k'?64:key==='l'?40:23,low:key==='l'&&!airborne,overhead:key==='k'||airborne,knockdown:key==='l'&&!airborne})],kind:key});
    }
    canAirDash(fighter,move) {
      return fighter.y>=move.airDash.minHeight && !fighter.airDashUsed;
    }
    startAttack(fighter,move,special=false) {
      if (move.airDash) {
        if (!this.canAirDash(fighter,move)) return false;
        fighter.airDashUsed = true;
        fighter.vy = clamp(fighter.vy,-85,120);
      }
      fighter.guard = false;
      fighter.fullGuard = false;
      fighter.crouch = false;
      fighter.attack = {move,special,age:0,startedAt:this.elapsed,index:0,armor:move.armor||0,parried:false,face:fighter.face};
      if (move.bars) this.emit('super',{fighter,move});
      else if (special) this.emit('combo',{fighter,name:move.name});
      return true;
    }
    startSuper(fighter,index,damageScale=1) {
      if (fighter.attack || fighter.stun>0 || fighter.y>0 || fighter.down || fighter.dash || this.grapple || this.cinematic) return false;
      const move = fighter.data.supers[index];
      const cost = move.bars * BAR;
      if (meterTotal(fighter)+1e-8 < cost) {
        if (fighter===this.fighters[0] || this.mode==='local') this.emit('meter-low',{bars:move.bars});
        return false;
      }
      const input = this.inputs[this.fighters.indexOf(fighter)];
      input.history = [];
      input.hitCount = 0;
      spendMeter(fighter,cost);
      this.startAttack(fighter,damageScale===1 ? move : {...move,damageScale},true);
      return true;
    }
    beginUltimate(owner,target,face,move) {
      this.cinematic={owner,target,face,move,ownerY:owner.y,targetY:target.y,age:0,index:0,beat:0,beatAt:0};
      for(const fighter of [owner,target]) {
        fighter.attack=null;
        fighter.guard=false;
        fighter.fullGuard=false;
        fighter.dash=null;
        fighter.dashing=false;
        fighter.crouch=false;
        fighter.walking=false;
        fighter.y=0;
        fighter.vy=0;
        const input=this.inputs[this.fighters.indexOf(fighter)];
        input.history=[];
        input.dashTap=null;
      }
      this.emit('ultimate-scene',this.cinematic);
    }
    advanceUltimate(dt) {
      const scene=this.cinematic;
      const {owner,target,face,move}=scene;
      const sequence=move.sequence;
      scene.age+=dt;
      while(scene.index<sequence.hits.length && scene.age>=sequence.hits[scene.index][0]) {
        const [at,fraction]=sequence.hits[scene.index++];
        const base=target.data.hp*fraction*ULTIMATE_DAMAGE_SCALE*(move.damageScale??1);
        const alive=target.hp>0;
        const damage=receiveDamage(target,base);
        if (alive) gainMeter(target,4+Math.round(base*.53));
        scene.beat=scene.index;
        scene.beatAt=at;
        const input=this.inputs[this.fighters.indexOf(owner)];
        input.hitCount=scene.index+1;
        input.lastHit=this.elapsed;
        this.emit('ultimate-hit',{owner,fighter:target,damage,beat:scene.beat});
      }
      if (scene.age<sequence.duration) return;
      this.cinematic=null;
      owner.stun=.12;
      if (sequence.down || target.hp<=0) this.knockDown(target,face,sequence.push);
      else {
        if (this.mode!=='training'||target===this.fighters[0]) this.moveTo(target,target.x+face*sequence.push);
        if (sequence.launch) rise(target,sequence.launch);
        target.stun=.25;
      }
      this.emit('ultimate-end',{owner,fighter:target,name:move.name});
    }
    startThrow(fighter) {
      if (this.grapple || fighter.attack || fighter.stun>0 || fighter.y>0 || fighter.down || fighter.dash || fighter.hp<=0) return false;
      const move = fighter.data.throw;
      return this.startAttack(fighter,{name:move.name,duration:THROW_RECOVERY,steps:[],throw:true});
    }
    advanceThrowAttempt(owner,target,dt) {
      const attack = owner.attack;
      if (!attack?.move.throw || owner.hp<=0) return;
      const startup=owner.data.throw.startup;
      const tried = attack.age>=startup;
      attack.age += dt;
      if (!tried && attack.age>=startup) {
        const distance = (target.x-owner.x)*attack.face;
        if (target.hp>0 && target.y===0 && !target.down && !target.wake && !target.stun &&
            inStrikeRange(distance,owner.data.throw.range)) {
          this.grapple = {owner,target,face:attack.face,age:0,cpuChecked:false};
          const simultaneous = target.attack?.move.throw && target.attack.age<=target.data.throw.startup+.06;
          for (const fighter of [owner,target]) {
            fighter.attack = null;
            fighter.guard = false;
            fighter.fullGuard = false;
            fighter.dash = null;
            fighter.crouch = false;
            fighter.walking = false;
            this.inputs[this.fighters.indexOf(fighter)].history = [];
          }
          if (simultaneous) this.breakThrow();
          else this.emit('throw-catch',this.grapple);
          return;
        }
        this.emit('throw-whiff',{fighter:owner});
      }
      if (attack.age>=attack.move.duration) owner.attack=null;
    }
    breakThrow() {
      const {owner,target,face} = this.grapple;
      this.grapple = null;
      const fixedDummy = this.mode==='training' && target===this.fighters[1];
      this.moveTo(owner,owner.x-face*46);
      if (!fixedDummy) this.moveTo(target,target.x+face*46);
      owner.stun = target.stun = .19;
      this.emit('throw-tech',{owner,fighter:target});
    }
    advanceGrapple(dt) {
      const grab = this.grapple;
      const {owner,target,face} = grab;
      const move = owner.data.throw;
      grab.age+=dt;
      if (!grab.cpuChecked && grab.age>=.10 && this.mode==='versus' && target===this.fighters[1]) {
        grab.cpuChecked = true;
        if (this.random()<this.cpu.throwTech) {this.breakThrow();return;}
      }
      if (grab.age<move.duration) return;
      this.grapple = null;
      if (move.reverse) {
        // The throw's scripted side swap clears space before the target falls.
        owner.x=clamp(target.x+face*BODY_GAP,EDGE,W-EDGE);
        if (this.mode!=='training'||target===this.fighters[0]) target.x=owner.x-face*BODY_GAP;
      }
      const damage=receiveDamage(target,move.damage);
      gainMeter(owner,14);
      gainMeter(target,10);
      target.y = move.reverse?37:21;
      this.knockDown(target,move.reverse?-face:face,move.distance,.80);
      owner.stun = .17;
      this.emit('throw-hit',{owner,fighter:target,name:move.name,damage});
    }
    knockDown(fighter,face,distance,startTilt=0) {
      const fixedDummy=this.mode==='training' && fighter===this.fighters[1];
      const endX=fixedDummy?fighter.x:clamp(fighter.x+face*distance,EDGE,W-EDGE);
      fighter.down = {age:0,fall:FALL_TIME,standAt:KNOCKDOWN_TIME-GET_UP_TIME,total:KNOCKDOWN_TIME,
        face,startX:fighter.x,endX,startY:fighter.y,startTilt};
      fighter.attack = null;
      fighter.guard = false;
      fighter.fullGuard = false;
      fighter.dash = null;
      fighter.crouch = false;
      fighter.stun = 0;
      fighter.vy = 0;
      this.inputs[this.fighters.indexOf(fighter)].history = [];
      this.emit('knockdown',{fighter});
    }
    advanceKnockdown(fighter,dt) {
      const down=fighter.down;
      const falling=down.age<down.fall;
      down.age += dt;
      if (falling) {
        const phase = Math.min(1,down.age/down.fall);
        fighter.y = down.startY*(1-phase)+Math.sin(phase*Math.PI)*25;
        this.moveTo(fighter,down.startX+(down.endX-down.startX)*(1-(1-phase)**2));
        if (phase===1) {
          fighter.y=0;
          fighter.airDashUsed=false;
          this.emit('knockdown-land',{fighter});
        }
      }
      if (down.age>=down.total) {
        fighter.down=null;
        fighter.wake=WAKE_THROW_PROTECTION;
      }
    }
    moveTo(fighter,x) {
      let next=clamp(x,EDGE,W-EDGE);
      const opponent=this.fighters[fighter===this.fighters[0]?1:0];
      if (bodiesOverlap(fighter,opponent)) {
        // Clamp against the side the fighter occupies before moving, even for one-frame lunges.
        const side=Math.sign(fighter.x-opponent.x)||-fighter.face;
        const limit=opponent.x+side*BODY_GAP;
        next=side<0?Math.min(next,Math.max(fighter.x,limit)):Math.max(next,Math.min(fighter.x,limit));
      }
      const distance=next-fighter.x;
      fighter.x=next;
      return distance;
    }
    separateBodies(player,rival) {
      if (!bodiesOverlap(player,rival) || Math.abs(player.x-rival.x)>=BODY_GAP) return;
      const side=Math.sign(rival.x-player.x)||player.face;
      if (this.mode==='training') {
        const near=rival.x-side*BODY_GAP;
        player.x=near>=EDGE && near<=W-EDGE ? near : rival.x+side*BODY_GAP;
        return;
      }
      const [left,right]=side>0?[player,rival]:[rival,player];
      const leftX=left.down&&!right.down ? left.x : right.down&&!left.down ? right.x-BODY_GAP : (left.x+right.x-BODY_GAP)/2;
      left.x=clamp(leftX,EDGE,W-EDGE-BODY_GAP);
      right.x=left.x+BODY_GAP;
    }
    moveFighter(fighter,speed,dt) {
      const distance=this.moveTo(fighter,fighter.x+speed*dt*MOVE_SPEED_SCALE);
      fighter.walking = distance!==0;
      if (fighter.walking) {
        fighter.walkDistance += Math.abs(distance);
        fighter.walkDirection = Math.sign(distance);
      }
    }
    spendFullGuard(fighter,requested,dt) {
      if (requested) spendMeter(fighter,FULL_GUARD_DRAIN*dt);
      fighter.fullGuard=requested && meterTotal(fighter)>1e-8;
    }
    guardThreat(fighter,opponent) {
      if (this.elapsed<fighter.guardUntil) return true;
      const attack=opponent.attack;
      const step=attack?.move.steps[attack.index];
      if ((step?.damage || step?.fraction) && !step.wave && step.at-attack.age<.24 &&
          inStrikeRange((fighter.x-opponent.x)*attack.face,step.range+Math.max(0,step.dash||0)+40) &&
          strikeHeightOverlaps(step,opponent,fighter,attack.move.antiAir && !attack.move.groundContact,this.elapsed)) return true;
      return this.waves.some(wave=>wave.target===fighter && Math.abs(wave.x-fighter.x)<133 &&
        (fighter.x-wave.x)*Math.sign(wave.speed)>=-WAVE_HALF_WIDTH && waveHeightOverlaps(fighter,wave.y));
    }
    updatePlayer(fighter,input,dt,opponent) {
      if (fighter.attack || fighter.stun>0 || fighter.down || fighter.hp<=0 || this.elapsed<fighter.blockUntil) return;
      if (fighter.dash) {this.advanceDash(fighter,dt);return;}
      const {keys} = input;
      const direction=horizontal(keys);
      const grounded=fighter.y===0;
      const back=direction===-fighter.face;
      this.spendFullGuard(fighter,grounded && keys.has('i'),dt);
      fighter.guard = fighter.fullGuard || back && this.guardThreat(fighter,opponent);
      fighter.guardFacing = fighter.face;
      fighter.crouch = keys.has('s') && fighter.y===0;
      const airSpeed = grounded ? 1 : (fighter.data.airSpeed||1)*AIR_STEER_SCALE;
      this.moveFighter(fighter,(fighter.guard || fighter.crouch ? 0 : direction)*fighter.data.speed*airSpeed*WALK_SCALE,dt);
    }
    tick(dt) {
      if (this.state !== 'active') return;
      if (this.cinematic) {
        this.advanceUltimate(dt);
        return;
      }
      this.elapsed += dt;
      if (this.grapple) {this.advanceGrapple(dt);return;}
      if (this.mode !== 'training') this.time = Math.max(0,this.time-dt);
      const [player,rival] = this.fighters;
      for (const fighter of this.fighters) {
        fighter.stun = Math.max(0,fighter.stun-dt);
        fighter.flash = Math.max(0,fighter.flash-dt);
        fighter.wake = Math.max(0,fighter.wake-dt);
        fighter.walking = false;
        fighter.dashing = false;
        if (fighter.down) {this.advanceKnockdown(fighter,dt);continue;}
        if (fighter.y > 0) {
          fighter.y = Math.max(0,fighter.y+(fighter.vy-GRAVITY*dt/2)*dt);
          fighter.vy = fighter.y>0 ? fighter.vy-GRAVITY*dt : 0;
          if (fighter.y===0) fighter.airDashUsed = false;
        }
      }
      this.updatePlayer(player,this.inputs[0],dt,rival);
      if (this.mode === 'versus') this.updateCpu(rival,player,dt);
      else if (this.mode === 'local') this.updatePlayer(rival,this.inputs[1],dt,player);
      else if (rival.stun===0 && !rival.attack && !rival.down) {
        rival.guard = this.dummyGuard!=='none';
        rival.crouch = this.dummyGuard==='crouch';
      }
      if (this.cinematic) return;
      this.separateBodies(player,rival);
      const nextFace = player.x <= rival.x ? 1 : -1;
      if (player.face!==nextFace) for (const input of this.inputs) input.history = [];
      player.face = nextFace;
      rival.face = -player.face;
      // Collect both players' contacts before hitstun can cancel a same-frame attack.
      const contacts = this.mode==='local' ? [] : null;
      this.advanceAttack(player,rival,dt,contacts);
      this.advanceAttack(rival,player,dt,contacts);
      this.advanceWaves(dt,contacts);
      if (contacts) for (const hit of contacts) this.land(...hit);
      if (this.cinematic) return;
      this.advanceThrowAttempt(player,rival,dt);
      if (!this.grapple) this.advanceThrowAttempt(rival,player,dt);
      if (this.grapple) return;
      if (this.mode === 'training') {
        if (rival.hp <= 0) {rival.hp = rival.data.hp;this.emit('refill');}
        return;
      }
      const fallingKO = this.fighters.some(f=>f.hp<=0 && f.down && f.down.age<f.down.fall);
      if (!fallingKO && (player.hp<=0 || rival.hp<=0 || this.time<=0)) this.endRound();
    }
    updateCpu(rival,player,dt) {
      const cpu=this.cpu;
      this.cpuWait -= dt;
      this.cpuGuard = Math.max(0,this.cpuGuard-dt);
      if (rival.attack || rival.stun>0 || rival.down || rival.hp<=0 || this.elapsed<rival.blockUntil) return;
      if (rival.dash) {this.advanceDash(rival,dt);return;}
      const stride=rival.data.speed*WALK_SCALE;
      const gap = Math.abs(rival.x-player.x);
      if (rival.y>0) {
        const airDash = rival.data.combos.find(move=>move.airDash);
        if (airDash && this.canAirDash(rival,airDash) && rival.vy<50 && rival.y<154 &&
            gap>105 && gap<240 && this.cpuWait<=.40 && this.random()<cpu.airDash) {
          this.startAttack(rival,airDash,true);
          this.cpuWait = .62*cpu.wait;
          return;
        }
        const [windup,reach] = rival.data.attacks.j;
        const strikeHeight = rival.y+(rival.vy-GRAVITY*windup/2)*windup-player.y;
        if (rival.vy<0 && gap<=reach && strikeHeight>0 && strikeHeight<85) this.startBasic(rival,'j');
        else if (gap>88) this.moveFighter(rival,Math.sign(player.x-rival.x)*stride*.84*(rival.data.airSpeed||1)*AIR_STEER_SCALE,dt);
        return;
      }
      if (player.down) {
        rival.guard=false;
        rival.fullGuard=false;
        if (gap>117) this.moveFighter(rival,Math.sign(player.x-rival.x)*stride*.67,dt);
        return;
      }
      const wave = this.waves.find(w => w.owner===player && Math.abs(w.x-rival.x)<133);
      const incoming = wave?.hit || (gap < 185 && player.attack?.move.steps[player.attack.index]);
      const antiAir = rival.data.combos.find(move=>move.antiAir);
      const directJumpAttack = player.y>0 && incoming && !incoming.wave;
      if (this.cpuWait<=0 && this.cpuGuard===0 && player.y>30 && gap<=antiAir.reach &&
          (!antiAir.parryAir || directJumpAttack) && this.random()<cpu.antiAir) {
        this.startAttack(rival,antiAir,true);
        this.cpuWait = antiAir.duration+.23*cpu.wait;
        return;
      }
      const charge = meterTotal(rival);
      const ultimate = rival.data.supers[2];
      const superIndex = charge>=MAX_METER-1e-8 && gap<=ultimate.reach ? 2 :
        charge>=STANDARD_METER && (!rival.data.supers[1].counterOnly || incoming) ? 1 : 0;
      const superMove = rival.data.supers[superIndex];
      const superRange = superMove.counterOnly ? incoming : gap<=superMove.reach;
      const superChance = superIndex===2 ? .75 : charge>STANDARD_METER ? .15 : superIndex===1 ? .67 : .23;
      if (this.cpuWait<=0 && this.cpuGuard===0 && charge>=BAR && superRange &&
          this.random()<superChance*cpu.superUse && this.startSuper(rival,superIndex)) {
        this.cpuWait = superMove.duration+.32*cpu.wait;
        return;
      }
      if (this.cpuWait<=0 && incoming && this.random() < (rival.data.id==='madoka'?.64:.31)*cpu.guard) {
        this.cpuGuard = .34;
        this.cpuWait = .38*cpu.wait;
        this.cpuGuardLow = this.random()<cpu.guardStance ? hitLevel(incoming)==='low' : this.random()<.5;
        const dangerous = incoming.unblockable || incoming.superBars || player.attack?.move.bars;
        rival.cpuFullGuard = Boolean(dangerous && charge>=18 && this.random()<cpu.fullGuard);
      }
      rival.guard = this.cpuGuard>0;
      this.spendFullGuard(rival,rival.guard && Boolean(rival.cpuFullGuard),dt);
      rival.crouch = rival.guard && this.cpuGuardLow;
      if (rival.guard) return;
      if (this.cpuWait<=0 && inStrikeRange(gap,rival.data.throw.range) && player.y===0 && !player.wake && !player.stun &&
          this.random()<(player.guard?.65:.18)*cpu.throwUse && this.startThrow(rival)) {
        this.cpuWait=.62*cpu.wait;
        return;
      }
      if (this.cpuWait<=0 && gap>155 && gap<335 && this.random()<.18) {
        jump(rival);
        this.cpuWait = cpu.wait;
        return;
      }
      if (this.cpuWait<=0 && gap>220 && gap<395 && rival.data.id!=='toru' && this.random()<.12 &&
          this.startDash(rival,Math.sign(player.x-rival.x))) {
        this.cpuWait=.28*cpu.wait;
        return;
      }
      const preferred = rival.data.id==='toru' ? 154 : rival.data.id==='koito' ? 94 : 120;
      if (player.guard && !player.wake && !inStrikeRange(gap,rival.data.throw.range) && gap<preferred+25 && this.cpuWait<=.18) {
        this.moveFighter(rival,Math.sign(player.x-rival.x)*stride*.88,dt);
        return;
      }
      if (this.cpuWait <= 0 && (gap < preferred+36 || (rival.data.id==='toru' && gap<435))) {
        this.cpuWait = (.53 + this.random()*.49)*cpu.wait;
        if (this.random()<cpu.combo || gap>200) {
          const groundCombos = rival.data.combos.filter(move=>!move.antiAir && !move.airDash);
          const choice = gap>200?0:Math.floor(this.random()*groundCombos.length);
          this.startAttack(rival,groundCombos[choice],true);
        } else {
          this.startBasic(rival,gap>145?'l':cpuNames[Math.floor(this.random()*3)]);
        }
      } else if (gap > preferred - 12) {
        this.moveFighter(rival,Math.sign(player.x-rival.x)*stride,dt);
      } else if (gap < preferred - 24 && ['toru','madoka'].includes(rival.data.id)) {
        this.moveFighter(rival,Math.sign(rival.x-player.x)*stride*.66,dt);
      }
    }
    resolveHit(contacts,owner,target,step,face) {
      if (contacts) contacts.push([owner,target,step,face]);
      else this.land(owner,target,step,face);
    }
    advanceAttack(owner,target,dt,contacts) {
      const active = owner.attack;
      if (!active || active.move.throw || owner.hp<=0) return;
      const airDash = active.move.airDash;
      if (airDash && owner.y>0 && active.age<airDash.duration) {
        const dashTime = Math.min(dt,airDash.duration-active.age);
        this.moveFighter(owner,active.face*airDash.speed,dashTime);
      }
      const lastAge=active.age;
      active.age += dt;
      const steps = active.move.steps;
      while (active.index<steps.length && active.age+1e-8>=steps[active.index].at) {
        const index=active.index++;
        const step = steps[index];
        if (step.until && active.age+1e-8>=step.until && lastAge+1e-8>=step.at) continue;
        const starting=active.lastStep!==index;
        active.lastStep=index;
        if (active.move.counterOnly && !active.parried) continue;
        if (airDash && owner.y===0) continue;
        if (starting && step.hop) rise(owner,step.hop);
        if (starting && step.dash) {
          const gap = (target.x-owner.x)*active.face;
          const dash = step.dash>0 && gap>=0 ? Math.min(step.dash,Math.max(0,gap-42)) : step.dash;
          this.moveTo(owner,owner.x+dash*active.face);
        }
        const delta = (target.x-owner.x)*active.face;
        if (!step.damage && !step.fraction) continue;
        if (starting) this.emit('swing',{fighter:owner,kind:active.move.kind||'special',antiAir:active.move.antiAir});
        const damage = (step.fraction ? target.data.hp*step.fraction*ULTIMATE_DAMAGE_SCALE*(active.move.damageScale??1) : step.damage) +
          (active.parried?(active.move.parryBonus||0):0);
        const hit = {...step,damage,superBars:active.move.bars||0,damageScale:active.move.damageScale,
          ultimate:active.move.sequence ? active.move : undefined};
        if (step.wave) {
          this.waves.push({owner,target,age:0,x:owner.x+active.face*40,y:owner.y+(step.waveHeight ?? (step.low?28:106)),speed:step.wave*active.face,rise:step.rise||0,hit});
        } else {
          if (strikeHeightOverlaps(step,owner,target,active.move.antiAir && !active.move.groundContact,this.elapsed) &&
              (!active.move.frontOnly || delta>=0) && inStrikeRange(delta,step.range+(active.parried?48:0))) {
            if (active.move.shoryuken) hit.blockUntil=active.startedAt+27/60;
            this.resolveHit(contacts,owner,target,hit,active.face);
          } else if (step.until && active.age+1e-8<step.until) {
            active.index=index;
            break;
          }
        }
      }
      if (active.age >= active.move.duration) owner.attack = null;
    }
    advanceWaves(dt,contacts) {
      if (!this.waves.length || this.cinematic) return;
      const events=[];
      for (let i=0;i<this.waves.length;i++) {
        const wave=this.waves[i];
        const hit=waveHitTime(wave,dt,this.elapsed);
        if (hit!==null) events.push({time:hit,wave});
        for (let j=i+1;j<this.waves.length;j++) {
          const other=this.waves[j];
          const time=waveClashTime(wave,other,dt);
          if (time!==null) events.push({time,wave,other});
        }
      }
      // The first contact consumes the wave. Clashes take priority at equal times.
      events.sort((a,b)=>a.time-b.time || Number(Boolean(b.other))-Number(Boolean(a.other)));
      const spent=new Set();
      for (const {time,wave,other} of events) {
        if (this.cinematic) break;
        if (spent.has(wave) || spent.has(other)) continue;
        if (other) {
          spent.add(wave);
          spent.add(other);
          this.emit('wave-clash',{
            x:(wave.x+other.x+(wave.speed+other.speed)*time)/2,
            y:(wave.y+other.y+(wave.rise+other.rise)*time)/2
          });
        } else {
          spent.add(wave);
          this.resolveHit(contacts,wave.owner,wave.target,wave.hit,Math.sign(wave.speed));
        }
      }
      this.waves=this.waves.filter(wave=>{
        if (spent.has(wave)) return false;
        wave.age=(wave.age||0)+dt;
        wave.x += wave.speed*dt;
        wave.y += wave.rise*dt;
        return wave.x>-45 && wave.x<W+45 && wave.y<FLOOR+45;
      });
    }
    land(owner,target,step,face) {
      if (target.hp<=0 || target.down || this.cinematic) return;
      const defender = target.attack;
      if (defender?.move.parry && defender.age<defender.move.parry && !defender.parried &&
          (!defender.move.parryAir || (owner.y>0 && !step.wave))) {
        defender.parried = true;
        defender.age = defender.move.parry-.02;
        defender.face = Math.sign(owner.x-target.x) || target.face;
        if (Math.abs(owner.x-target.x)<238 && this.mode!=='training') this.moveTo(target,owner.x-defender.face*112);
        gainMeter(target,10);
        this.emit('parry',{fighter:target});
        return;
      }
      const level = hitLevel(step);
      const input=this.inputs[this.fighters.indexOf(target)];
      const airborne=target.y>0;
      const canGuard=!target.attack && !target.stun && !target.dash && !target.dashing;
      const backHeld=horizontal(input.keys)===-target.face;
      const crouch=!airborne && (target.crouch || backHeld && input.keys.has('s'));
      const correctStance=level==='ordinary' || (level==='low'?crouch:!crouch);
      const full=canGuard && !airborne && target.fullGuard;
      const attemptedGuard=canGuard && (full || backHeld || target.guard && (!target.guardFacing || target.guardFacing===target.face));
      const blocked=full || attemptedGuard && correctStance && !step.unblockable;
      const baseDamage=blocked ? step.damage*(target.data.defense||.24) : step.damage;
      const regularSuperScale=step.superBars && step.superBars<3 ? SUPER_DAMAGE*(step.damageScale??1) : 1;
      const damage=receiveDamage(target,full ? 0 : baseDamage*regularSuperScale);
      if (!step.superBars) {
        gainMeter(owner,blocked?3+Math.round(step.damage*.24):5+Math.round(step.damage*.78));
      }
      if (!full) gainMeter(target,blocked?2+Math.round(step.damage*.25):4+Math.round(step.damage*.53));
      target.flash = blocked?.10:.17;
      if (blocked) {
        target.guard=true;
        target.guardUntil=this.elapsed+.14;
        if (step.blockUntil) target.blockUntil=Math.max(target.blockUntil,step.blockUntil);
      }
      const armored = defender?.armor>0 && defender.age<(defender.move.armorUntil??Infinity);
      if (!blocked && armored) defender.armor--;
      else if (!blocked) {
        target.attack = null;
        target.guard = false;
        target.fullGuard = false;
        target.dash = null;
        target.stun = step.unblockable?.32:.23;
        input.history = [];
        input.dashTap = null;
        if (step.launch && (target.y>0 || step.launch>0)) rise(target,step.launch);
      }
      const ownerIndex = this.fighters.indexOf(owner);
      if (!blocked && !armored && step.knockdown) {
        this.knockDown(target,face,(step.push||16)+13);
      } else if (this.mode!=='training' || target===this.fighters[0]) {
        this.moveTo(target,target.x+face*(step.push||16)*(blocked?.43:1));
      }
      if (!blocked && (ownerIndex===0 || this.mode==='local')) {
        const input = this.inputs[ownerIndex];
        input.hitCount = (!owner.attack?.special && this.elapsed-input.lastHit>.87) ? 1 : input.hitCount+1;
        input.lastHit = this.elapsed;
      }
      this.emit(blocked?'block':'hit',{fighter:target,owner,breakGuard:Boolean(step.unblockable&&!blocked),
        airGuard:airborne && blocked,wrongGuard:attemptedGuard&&!correctStance&&!full,fullGuard:full,level,damage,superBars:step.superBars});
      if (!blocked && step.ultimate && owner.hp>0) this.beginUltimate(owner,target,face,step.ultimate);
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
  const superAnimation = window.AquaSuperAnimation;
  const ultimates = window.AquaUltimates;
  const readyLabel = ()=>mode==='local'?'开始 1v1':mode==='training'?'开始练习':'开始对战';
  let assetState;
  const stage = {width:W,height:H,floor:FLOOR};
  const arenas = [
    {id:'waterfront',name:'水上剧场',image:'assets/arena.png',position:'68%'},
    {id:'greenhouse',name:'雨后温室',image:'assets/arena-greenhouse.webp'},
    {id:'clock-court',name:'月见钟庭',image:'assets/arena-clock-court.webp'},
    {id:'sunset-platform',name:'晚霞车站',image:'assets/arena-sunset-platform.webp'}
  ];
  const arenaImage = arena => window.AquaArenaAssets?.[arena.id] || arena.image;
  const arenaDialog = $('arena-dialog');
  let resumeAfterArena = false;
  const selected = [1,2];
  let difficulty = 'normal';
  let picking = 0, selectedCpu = 2, mode = 'versus', match, muted = false, audio, previous = 0;
  let subtitles=true, feedbackIsSubtitle=false;
  try {subtitles=localStorage.getItem('aqua-stage-subtitles')!=='off';} catch {}
  function refreshSubtitles() {
    const button=$('subtitles');
    button.setAttribute('aria-pressed',subtitles);
    button.textContent=subtitles?'字幕 开':'字幕 关';
    $('super-callout').hidden=!subtitles;
    if (!subtitles && feedbackIsSubtitle) $('feedback').textContent='';
  }
  let feedbackUntil = 0, superUntil = 0, shake = 0, particles = [], superImpacts = [];

  function tone(event) {
    if (muted || !audio || audio.state !== 'running') return;
    const notes = {start:[340,570],combo:[290,650],super:[185,935],'ultimate-scene':[120,790],'ultimate-hit':[180,43],
      hit:[155,54],block:[320,173],parry:[550,880],result:[450,190],
      'throw-tech':[460,210],'throw-hit':[202,58],'wave-clash':[660,265]};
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
  function notify(message,{duration=1250,subtitle=false}={}) {
    if (subtitle && !subtitles) return;
    feedbackIsSubtitle=subtitle;
    $('feedback').textContent = message;
    feedbackUntil = performance.now()+duration;
  }
  function burst(x,y,color,count,size) {
    for(let i=0;i<count;i++) {
      const a = Math.random()*Math.PI*2, force = 30+Math.random()*250;
      particles.push({x,y,vx:Math.cos(a)*force,vy:Math.sin(a)*force,lifetime:.19+Math.random()*.34,color,size:size+Math.random()*4});
    }
  }
  function handleEvent(type,event) {
    if (type==='super' && event.move.bars===3) return;
    tone(type);
    if (type==='meter-low') notify(`需要 ${event.bars} 格斗气`,{duration:800});
    if (type==='ultimate-scene') {
      $('super-callout').textContent='';
      $('feedback').textContent='';
      particles=[];
      superImpacts=[];
      return;
    }
    if (type==='ultimate-end') shake=8;
    if (type==='super') {
      const {fighter,move} = event;
      const side = fighter===match.fighters[0] ? '1P' : mode==='local' ? '2P' : 'CPU';
      const callout = $('super-callout');
      callout.style.setProperty('--super-color',fighter.data.color);
      callout.textContent = `${side} · ${move.bars} 气 · ${move.name}`;
      superUntil = performance.now()+1350;
      shake = move.bars===2?9:4;
      burst(fighter.x,FLOOR-110,fighter.data.color,move.bars===2?36:20,2);
    }
    if (type==='combo') {
      const index = match.fighters.indexOf(event.fighter);
      if (mode==='local' || index===0) {
        const caption=mode==='local' ? `${index+1}P · ${event.name}` : event.name;
        notify(caption,{subtitle:true});
      }
      burst(event.fighter.x,FLOOR-event.fighter.y-110,event.fighter.data.color,22,1);
    }
    if (type==='swing') {
      const fighter = event.fighter;
      const height = event.antiAir ? 194 : event.kind==='l' ? 64 : 128;
      burst(fighter.x+fighter.face*63,FLOOR-fighter.y-height,fighter.data.color,8,1);
    }
    if (type==='wave-clash') burst(event.x,FLOOR-event.y,'#dff9ff',13,1.2);
    if (type==='throw-catch') {
      if (mode==='local' || event.target===match.fighters[0]) notify('按投拆投',{duration:240});
      burst((event.owner.x+event.target.x)/2,FLOOR-111,event.owner.data.color,11,1.4);
    }
    if (type==='throw-tech') {
      notify('拆投成功');
      burst((event.owner.x+event.fighter.x)/2,FLOOR-112,'#aee6ff',26,2);
    }
    if (type==='throw-whiff' && (mode==='local' || event.fighter===match.fighters[0])) notify('投技挥空',{duration:550});
    if (type==='throw-hit') {
      notify(event.name,{subtitle:true});
      shake=7;
    }
    if (type==='knockdown-land') {
      burst(event.fighter.x,FLOOR-6,event.fighter.data.color,17,1.6);
      shake=Math.max(shake,3);
    }
    if (type==='hit'||type==='block'||type==='parry') {
      const fighter = event.fighter;
      const color = type==='block'?'#a4d1ff':type==='parry'?'#ffe1a2':event.owner.data.color;
      burst(fighter.x,FLOOR-fighter.y-106,color,type==='hit'?24:14,1.5);
      if (type==='hit') shake=5;
      if (type==='hit' && event.superBars>0 && event.superBars<3) {
        superImpacts.push({x:fighter.x,y:FLOOR-fighter.y-105,id:event.owner.data.id,
          bars:event.superBars,face:Math.sign(fighter.x-event.owner.x)||event.owner.face,age:0});
        shake = event.superBars===2?8:5;
      }
      if (type==='parry') notify('招架成功');
      if (event.fullGuard) notify('完全防御',{duration:650});
      else if (event.breakGuard && (mode==='local' || fighter===match.fighters[1])) notify('破防重击');
      else if (event.wrongGuard) notify(event.level==='low'?(fighter.y>0?'下段穿过空防':'下段穿过站防'):'头顶攻击穿过蹲防');
      else if (type==='block') notify(event.airGuard?'空防成功':fighter.crouch?'蹲防成功':'站防成功');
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
    $('start').disabled = false;
    $('overlay').hidden = false;
    $('pause').hidden = true;
    $('change-opponent').hidden = mode!=='versus' || match.state!=='ready';
    $('difficulty-settings').hidden = mode!=='versus' || match.state!=='ready';
    $('training-meter').disabled = match.state==='paused';
  }
  function refreshReadyAssets() {
    if (match.state!=='ready') return;
    const ids=match.fighters.map(fighter=>fighter.data.id);
    const states=ids.map(id=>animation.loadState(id));
    const next = states.includes('failed')?'failed':states.includes('loading')?'loading':'ready';
    if (assetState===next) return;
    assetState=next;
    $('overlay-title').textContent = next==='ready'?'准备就绪':next==='loading'?'正在加载角色…':'角色素材加载失败';
    $('start').textContent = next==='failed'?'重试加载':readyLabel();
    $('start').disabled = next==='loading';
    $('training-meter').disabled = next!=='ready';
    if (next==='ready') for (const id of ids) ultimates.prepare(id);
  }
  function reset() {
    const local = mode==='local';
    const rival = local ? selected[1] : mode==='versus' ? selectedCpu : (selected[0]+1)%fighters.length;
    match = new Match({mode,difficulty,player:selected[0],rival,emit:handleEvent});
    match.dummyGuard = $('dummy-guard').value;
    $('dummy-settings').hidden = mode!=='training';
    $('training-meter').hidden = mode!=='training';
    particles = [];
    superImpacts = [];
    clearHeldKeys();
    for (const choice of ['versus','local','training']) $(choice).setAttribute('aria-pressed',mode===choice);
    for (const id of ['first-guide-label','second-guide','second-touch']) $(id).hidden = !local;
    $('pick-player').hidden = mode==='training';
    $('pick-2p').textContent = local?'2P 选角':'选择对手';
    $('roster-state').hidden = mode!=='training';
    $('stage').closest('.game').classList.toggle('local-game',local);
    $('player-name').textContent = match.fighters[0].data.name;
    $('rival-name').textContent = match.fighters[1].data.name;
    $('rival-name').nextElementSibling.textContent = local?'2P':mode==='training'?'DUMMY':'CPU';
    refreshSelection();
    $('feedback').textContent = '';
    $('super-callout').textContent = '';
    const caption = local?'LOCAL VERSUS':mode==='training'?'TRAINING DUMMY':'NOCTCHILL DUEL';
    assetState=undefined;
    showOverlay('正在加载角色…',caption,readyLabel());
    refreshReadyAssets();
  }
  function refreshSelection() {
    const local = mode==='local';
    const viewing = mode==='training'?0:picking;
    const picked = viewing===0 ? selected[0] : match.rival;
    const fighter = fighters[picked];
    const labels = viewing===1 ? secondInputLabels : inputLabels;
    $('command-owner').textContent = viewing===1 ? local?'2P':'CPU' : '1P';
    $('pick-1p').setAttribute('aria-pressed',viewing===0);
    $('pick-2p').setAttribute('aria-pressed',viewing===1);
    $('style').textContent = fighter.style;
    $('style').style.color = fighter.color;
    $('character').textContent = fighter.name;
    $('tactic').textContent = fighter.tactic;
    $('profile-picture').src = animation.portrait(fighter.id);
    const arrowKeys = motion=>motion.map(key=>`<kbd aria-label="${directionNames[key]}" title="${directionNames[key]}">${labels[key]}</kbd>`).join('<span aria-hidden="true">·</span>');
    const combos = fighter.combos.map(move=>{
      const arrows = arrowKeys(move.keys.slice(0,-1));
      const attack = move.keys.at(-1);
      const airLabel = move.antiAir ? '对空' : move.airDash ? '空中' : '';
      return `<div class="command${airLabel?' air-command':''}"><div class="command-name">${airLabel?`<span class="air-label">${airLabel}</span>`:''}${move.name}</div><div class="command-input">${arrows}<span aria-hidden="true">·</span><kbd class="bright">${labels[attack]}</kbd></div><p>${move.note}</p></div>`;
    });
    const supers = fighter.supers.map((move,index)=>{
      const key=viewing===1 ? local?[4,5,7][index]:'' : SUPER_KEYS[index].toUpperCase();
      const name=`<div class="command-name"><span class="super-cost">${move.bars} 气</span>${move.name}</div>`;
      const button=key?`<kbd class="meter-key" aria-label="快捷键 ${key}" title="快捷键">${key}</kbd>`:'';
      let damageNote = `一键伤害为指令版的 ${QUICK_SUPER_DAMAGE*100}%。`;
      if (move.sequence) {
        const afterOpener=move.sequence.hits.reduce((sum,[,fraction])=>sum+fraction,0);
        const percentage=Math.round((move.steps[0].fraction+afterOpener)*ULTIMATE_DAMAGE_SCALE*1000)/10;
        const quickPercent=Number((percentage*QUICK_SUPER_DAMAGE).toFixed(2));
        damageNote = `指令版 ${percentage}% · 一键版 ${quickPercent}%（最大体力的基础伤害比例）。`;
      }
      return `<div class="command super-command">${name}${button}<div class="command-input super-motion">${arrowKeys(move.motion)}<span aria-hidden="true">·</span><kbd class="bright">${labels[move.button]}</kbd></div><p>${damageNote}${move.note}</p></div>`;
    });
    const throwKey = viewing===1 ? local?'6':'' : 'H';
    const throwCommand = `<div class="command throw-command"><div class="command-name"><span class="air-label">投技</span>${fighter.throw.name}${throwKey?`<kbd class="bright">${throwKey}</kbd>`:''}</div><p>贴身抓住站立或蹲着的对手，摔倒并造成 ${fighter.throw.damage} 点基础伤害。${fighter.throw.reverse?'投中会换边。':''}</p></div>`;
    const antiAirCommand = `<div class="command air-command"><div class="command-name"><span class="air-label">对空</span>迎空轻击</div><div class="command-input">${arrowKeys(['6'])}<span>＋</span><kbd class="bright">${labels.J}</kbd></div><p>在地面按住前再按轻击。前 11 帧上半身无敌，低位攻击仍能命中。</p></div>`;
    $('commands').innerHTML = [antiAirCommand,...combos,throwCommand,...supers].join('');
    for (const [index,button] of [...$('roster-cards').children].entries()) {
      button.setAttribute('aria-pressed',index===picked);
      button.classList.toggle('first-pick',index===selected[0]);
      button.classList.toggle('rival',index===match.rival);
      const owners = [];
      if (index===selected[0]) owners.push('1P');
      if (index===match.rival) owners.push(local?'2P':mode==='training'?'DUMMY':'CPU');
      button.querySelector('.pick-marker').textContent = owners.join(' · ');
    }
  }
  function start() {
    if ($('help-dialog').open || arenaDialog.open || match.state==='active') return;
    refreshReadyAssets();
    if (match.state==='ready' && assetState!=='ready') {
      if (assetState==='failed') {
        const ids=new Set(match.fighters.map(fighter=>fighter.data.id));
        for (const id of ids) if (animation.loadState(id)==='failed') animation.retry(id);
        refreshReadyAssets();
      }
      return;
    }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (Audio && !muted) {audio ||= new Audio();audio.resume().catch(()=>{});}
    const resuming = match.state==='paused';
    match.start();
    $('training-meter').disabled = false;
    $('overlay').hidden = true;
    $('pause').hidden = false;
    if (!resuming) notify(mode==='training'?'练习开始':'开演！',{duration:650});
    $('start').blur();
  }
  function pause() {
    if (match.state==='paused') {start();return;}
    if (match.state!=='active') return;
    match.pause();
    clearHeldKeys();
    showOverlay('对战暂停','PAUSED','继续');
  }
  function selectArena(arena) {
    $('arena-name').textContent = arena.name;
    $('stage').style.backgroundImage = `url("${arenaImage(arena)}")`;
    $('stage').style.setProperty('--arena-position',arena.position||'50%');
    canvas.setAttribute('aria-label',`${arena.name}实时对战画面`);
    [...$('arena-list').children].forEach((card,index)=>card.setAttribute('aria-pressed',arenas[index]===arena));
  }
  function updateHud() {
    const [player,rival] = match.fighters;
    $('player-health').style.width = `${player.hp/player.data.hp*100}%`;
    $('rival-health').style.width = `${rival.hp/rival.data.hp*100}%`;
    $('clock').textContent = mode==='training'?'∞':String(Math.ceil(match.time)).padStart(2,'0');
    $('round-label').textContent = mode==='training'?'TRAINING':`ROUND ${match.state==='between'?match.round-1:match.round}`;
    ['player-rounds','rival-rounds'].forEach((id,index)=>[...$(id).children].forEach((pip,i)=>pip.classList.toggle('won',i<match.wins[index])));
    for (const [index,id] of ['player-meter','rival-meter'].entries()) {
      const meter=$(id), fighter=match.fighters[index];
      const regular=Math.floor(fighter.meter*10+1e-7)/10, reserve=Math.floor(fighter.reserve*10+1e-7)/10;
      const gauge=`${regular}/${reserve}`;
      if (meter.dataset.gauge===gauge) continue;
      meter.dataset.gauge=gauge;
      meter.setAttribute('aria-valuenow',regular+reserve);
      meter.setAttribute('aria-valuetext',`常规斗气 ${regular/BAR} 格，第三格 ${Math.floor(reserve)}%`);
      [...meter.children].forEach((bar,i)=>{
        const fill = i===2 ? reserve : clamp(regular-i*BAR,0,BAR);
        bar.style.setProperty('--fill',`${fill}%`);
        bar.classList.toggle('charged',fill===BAR);
      });
    }
    for (const [index,id] of ['hitcount','hitcount-2p'].entries()) {
      const input = match.inputs[index];
      $(id).textContent = (index===0 || mode==='local') && input.hitCount>=2 && match.elapsed-input.lastHit<.95 && match.state==='active' ? `${input.hitCount} HITS` : '';
    }
    if (feedbackUntil<performance.now() && $('feedback').textContent) $('feedback').textContent = '';
    if (superUntil<performance.now() && $('super-callout').textContent) $('super-callout').textContent = '';
  }
  function ellipse(x,y,rx,ry,color) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function drawAirDash(x,foot,face,color,progress) {
    ctx.save();
    ctx.translate(x,foot-114);
    ctx.scale(face,1);
    ctx.strokeStyle=color;
    ctx.shadowColor=color;
    ctx.shadowBlur=11;
    ctx.lineCap='round';
    ctx.globalAlpha=.80*(1-progress);
    for (let lane=0;lane<3;lane++) {
      const height=(lane-1)*21, length=73+lane*22+progress*48;
      ctx.lineWidth=3.5-lane*.7;
      ctx.beginPath();
      ctx.moveTo(-9-lane*11,height);
      ctx.quadraticCurveTo(-length*.60,height+14,-length,height+8);
      ctx.stroke();
      ellipse(-length-9,height+8,3+lane,2,color);
    }
    ctx.restore();
  }
  function drawGroundDash(fighter,color) {
    const {x,walkDirection} = fighter;
    ctx.save();
    ctx.translate(x,FLOOR);
    ctx.scale(walkDirection,1);
    ctx.strokeStyle=color;
    ctx.globalAlpha=.45;
    ctx.lineCap='round';
    for (let line=0; line<3; line++) {
      const height=-8-line*11;
      ctx.lineWidth=3-line*.6;
      ctx.beginPath();
      ctx.moveTo(-25-line*11,height);
      ctx.quadraticCurveTo(-54-line*11,height+3,-100-line*11,height+2);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawFighter(fighter,now) {
    const {data,attack,guard,crouch,flash,y,x} = fighter;
    const grapple = match.grapple;
    const facing = grapple ? grapple.owner===fighter?grapple.face:-grapple.face : attack?.face||fighter.face;
    const step = attack?.move.steps.reduce((best,next)=>!best||Math.abs(next.at-attack.age)<Math.abs(best.at-attack.age)?next:best,null);
    const at = step?.at || 0;
    const motion = attack ? Math.max(0,1-Math.abs(attack.age-at)/.17) : 0;
    const kind = step?.pose || attack?.move.kind || (step?.low?'l':step?.overhead?'k':'j');
    const foot = FLOOR-y;
    ellipse(x,FLOOR+3,57-y*.10,9-y*.027,'#09081d9e');
    if (fighter.dashing && fighter.walking) drawGroundDash(fighter,data.color);
    const dashTime = attack?.move.airDash?.duration;
    if (y>0 && dashTime && attack.age<dashTime) drawAirDash(x,foot,facing,data.color,attack.age/dashTime);
    if (attack?.move.bars && attack.move.bars<3) superAnimation.aura(ctx,fighter,foot,facing);
    ctx.save();
    ctx.translate(x,foot);
    ctx.scale(facing,1);
    ctx.shadowBlur = guard||attack?.special?14:7;
    ctx.shadowColor = guard?'#83cdff':data.color;
    if (flash) ctx.filter = 'brightness(1.3)';
    const winner = match.state==='complete' && match.wins[match.fighters.indexOf(fighter)]===2;
    animation.draw(ctx,fighter,{time:match.state==='paused'?match.elapsed*1000:now,kind,step,motion,victory:winner,grapple,facing});
    ctx.restore();
    if (y<8 && !fighter.down) {
      ctx.save();ctx.globalAlpha=.55;ctx.shadowColor=data.color;ctx.shadowBlur=13;ctx.strokeStyle=data.color;
      ctx.beginPath();ctx.ellipse(x,FLOOR+1,55,8,0,0,Math.PI);ctx.stroke();
      ctx.beginPath();ctx.ellipse(x,FLOOR+4,66+Math.sin(now*.004)*6,10,0,.24,Math.PI-.24);ctx.globalAlpha=.25;ctx.stroke();ctx.restore();
    }
    if (attack && !attack.move.bars && !attack.move.throw && motion>.23 && (!attack.move.counterOnly || attack.parried)) {
      const antiAir = attack.move.antiAir;
      const low = kind==='l' && !antiAir;
      const height = antiAir ? 163 : low ? 48 : kind==='k' ? 155 : 125;
      const angle = antiAir ? step.knockdown?.92:-.76 : low?.08:kind==='k'?.64:-.27;
      ctx.save();
      ctx.translate(x+facing*36,foot-height);ctx.scale(facing,1);ctx.rotate(angle);
      ctx.globalAlpha = motion*.88;
      ctx.strokeStyle = data.color;ctx.shadowColor = data.color;ctx.shadowBlur = 16;
      ctx.lineWidth = kind==='k'?12:kind==='j'?5:8;
      ctx.beginPath();ctx.ellipse(10,0,low?79:64,low?25:42,0,-1.32,1.35);ctx.stroke();
      ctx.lineWidth = 2;ctx.strokeStyle='#f3fbff';ctx.beginPath();ctx.ellipse(12,-2,low?82:66,low?29:46,0,-1.10,1.1);ctx.stroke();
      ctx.restore();
    }
    if (fighter.fullGuard) {
      ctx.save();ctx.strokeStyle='#ffe4a3';ctx.shadowColor='#ffbb6b';ctx.shadowBlur=18;ctx.lineWidth=3.5;
      ctx.globalAlpha=.78;
      ctx.beginPath();ctx.ellipse(x,foot-112,88,116,0,0,Math.PI*2);ctx.stroke();
      ctx.globalAlpha=.38;ctx.lineWidth=1.5;
      ctx.beginPath();ctx.ellipse(x,foot-112,99,124,0,0,Math.PI*2);ctx.stroke();
      ctx.restore();
    } else if (guard || attack?.move.parry && !attack.move.bars && attack.age < attack.move.parry) {
      ctx.save();ctx.strokeStyle=attack?.move.parry?'#ffb7d9':'#8fe9ff';ctx.globalAlpha=.79;ctx.shadowBlur=16;ctx.shadowColor=ctx.strokeStyle;ctx.lineWidth=3;
      ctx.beginPath();ctx.ellipse(x+facing*26,foot-(crouch?63:108),crouch?59:48,crouch?65:108,0,facing===1?-1.22:1.94,facing===1?1.22:4.34);ctx.stroke();ctx.restore();
    }
  }
  function render(now,dt) {
    ctx.clearRect(0,0,W,H);
    ctx.save();
    if (shake>0 && !match.cinematic) {ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake=Math.max(0,shake-39*dt);}
    const glow = ctx.createLinearGradient(0,FLOOR,0,H);
    glow.addColorStop(0,'#4966ff2b');glow.addColorStop(1,'#130d2c70');ctx.fillStyle=glow;ctx.fillRect(0,FLOOR,W,H-FLOOR);
    ctx.strokeStyle='#b6bbff24';ctx.beginPath();ctx.moveTo(0,FLOOR);ctx.lineTo(W,FLOOR);ctx.stroke();
    for(let i=0;i<28;i++) {
      const x=(i*193+now*(i%2===0?.012:.025))%W, y=115+(i*47)%(FLOOR-109);
      ellipse(x,y,1.1,1.1,`rgb(195 215 255 / ${.12+(Math.sin(now*.001+i)+1)*.13})`);
    }
    if (match.cinematic) {
      ultimates.drawScene(ctx,match.cinematic,stage,subtitles);
      ctx.restore();
      updateHud();
      return;
    }
    for (const fighter of match.fighters) drawFighter(fighter,now);
    for (const wave of match.waves) {
      ctx.save();ctx.translate(wave.x,FLOOR-wave.y);ctx.scale(Math.sign(wave.speed),1);ctx.shadowBlur=19;ctx.shadowColor=wave.owner.data.color;
      if (wave.rise) ctx.rotate(-Math.atan2(wave.rise,Math.abs(wave.speed)));
      if (wave.hit.superBars) {
        if (wave.hit.superBars!==3 || !ultimates.projectile(ctx,wave)) superAnimation.projectile(ctx,wave);
      }
      else {ellipse(-8,0,32,10,wave.owner.data.color);ellipse(5,0,20,4,'#edfcff');}
      ctx.restore();
    }
    superImpacts = superImpacts.filter(effect=>{
      effect.age += dt;
      if (effect.age>=.40) return false;
      superAnimation.impact(ctx,effect,effect.age/.40);
      return true;
    });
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
    refreshReadyAssets();
    match.tick(dt);
    render(now,dt);
    requestAnimationFrame(frame);
  }
  $('roster-cards').innerHTML = fighters.map(fighter=>`<button type="button" class="fighter-card" style="--card-color:${fighter.card}" aria-pressed="false"><img src="${animation.portrait(fighter.id)}" alt=""><span class="pick-marker" aria-hidden="true"></span><span class="card-copy"><span>${fighter.style}</span><strong>${fighter.name}</strong></span></button>`).join('');
  [...$('roster-cards').children].forEach((btn,i)=>btn.addEventListener('click',()=>{
    if (picking===1 && mode==='versus') {
      if (i===selectedCpu) return;
      selectedCpu=i;
    } else {
      const slot = mode==='local'?picking:0;
      if (i===selected[slot]) return;
      selected[slot]=i;
    }
    reset();
  }));
  for (const [index,id] of ['pick-1p','pick-2p'].entries()) $(id).addEventListener('click',()=>{
    picking=index;
    refreshSelection();
  });
  $('start').addEventListener('click',start);
  $('change-opponent').addEventListener('click',()=>{
    picking=1;
    refreshSelection();
    $('pick-2p').focus();
  });
  $('pause').addEventListener('click',pause);
  $('cpu-difficulty').addEventListener('change',event=>{
    const value=event.target.value;
    if (mode!=='versus' || match.state!=='ready' || !Object.hasOwn(cpuDifficulty,value)) return;
    difficulty=value;
    reset();
  });
  for (const choice of ['versus','local','training']) $(choice).addEventListener('click',()=>{
    if (mode===choice) return;
    mode=choice;
    picking=0;
    if (mode==='training') $('dummy-guard').value='none';
    reset();
  });
  $('dummy-guard').addEventListener('change',event=>{match.dummyGuard=event.target.value;});
  $('training-meter').addEventListener('click',()=>{
    if (mode!=='training') return;
    if (match.state==='ready') start();
    if (match.state!=='active') return;
    const fighter=match.fighters[0];
    fighter.meter=STANDARD_METER;
    fighter.reserve=BAR;
    notify('斗气已补满');
  });
  $('sound').addEventListener('click',()=>{muted=!muted;$('sound').setAttribute('aria-pressed',!muted);$('sound').title=muted?'开启音效':'关闭音效';$('sound').setAttribute('aria-label',$('sound').title);});
  $('subtitles').addEventListener('click',()=>{
    subtitles=!subtitles;
    try {localStorage.setItem('aqua-stage-subtitles',subtitles?'on':'off');} catch {}
    refreshSubtitles();
  });
  $('help').addEventListener('click',()=>{if(match.state==='active')pause();$('help-dialog').showModal();});
  $('help-close').addEventListener('click',()=>$('help-dialog').close());
  $('arena-list').innerHTML = arenas.map(arena=>`<button type="button" class="arena-card" aria-pressed="false"><img src="${arenaImage(arena)}" loading="lazy" alt=""><strong>${arena.name}</strong></button>`).join('');
  [...$('arena-list').children].forEach((card,index)=>card.addEventListener('click',()=>{
    const arena = arenas[index];
    selectArena(arena);
    try {localStorage.setItem('aqua-stage-arena',arena.id);} catch {}
    arenaDialog.close();
  }));
  let lastArena;
  try {lastArena=localStorage.getItem('aqua-stage-arena');} catch {}
  selectArena(arenas.find(arena=>arena.id===lastArena)||arenas[0]);
  $('arena-picker').addEventListener('click',()=>{
    resumeAfterArena = match.state==='active';
    if (resumeAfterArena) pause();
    arenaDialog.showModal();
  });
  $('arena-close').addEventListener('click',()=>arenaDialog.close());
  arenaDialog.addEventListener('close',()=>{
    if (resumeAfterArena && document.hasFocus()) start();
    resumeAfterArena = false;
  });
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
    if (event.ctrlKey || event.metaKey || event.altKey || $('help-dialog').open || arenaDialog.open) return;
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
  refreshSubtitles();
  reset();
  requestAnimationFrame(frame);
})();
