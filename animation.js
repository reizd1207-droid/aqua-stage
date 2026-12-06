(() => {
  'use strict';

  const Frame = Object.freeze({idle:0, step:1, jump:2, crouch:3, standGuard:4, crouchGuard:5, jab:6, windup:7, smash:8, sweep:9, hit:10, win:11});
  const rows = {j:0,k:1,l:2};
  const styles = {
    koito: {stride:54,breath:1.6,walkRise:1.8,recovery:.82,attacks:{j:[.35,.23,6],k:[.47,.19,8],l:[.39,.20,8]}},
    toru: {stride:93,breath:1.2,walkRise:1.35,recovery:.91,attacks:{j:[.51,.32,4],k:[.47,.34,9],l:[.47,.36,8]}},
    madoka: {stride:65,breath:.75,walkRise:.8,recovery:.79,attacks:{j:[.28,.26,3],k:[.40,.23,4],l:[.35,.20,4]}},
    hinana: {stride:87,breath:2.1,walkRise:3.8,recovery:.92,attacks:{j:[.59,.30,13],k:[.58,.31,14],l:[.48,.28,12]}}
  };
  const spriteSize = id=>window.AquaFighterGeometry[id].idle;
  const frameOrder = {toru:{k:[4,6,7,3]}};
  const source = window.AquaAssets || Object.fromEntries(Object.keys(styles).map(id=>[id,{
    sheet:`assets/${id}-motion.png`, sequence:`assets/${id}-sequence.png`, badge:`assets/${id}-badge.png`
  }]));
  function image(url,fallback,priority) {
    const atlas = new Image();
    atlas.fetchPriority = priority;
    if (fallback) atlas.onerror = ()=>{
      atlas.onerror = null;
      atlas.src = fallback;
    };
    atlas.src = url;
    return atlas;
  }
  const sheets = {};
  function prepare(id) {
    const entry = source[id];
    return sheets[id] ||= {base:image(entry.sheet,entry.sheetFallback,'high')};
  }
  function loadState(id) {
    const sprite = prepare(id);
    const {base} = sprite;
    if (id==='koito' && base.naturalWidth) prepareUppercut(sprite);
    return base.naturalWidth?'ready':base.complete?'failed':'loading';
  }
  function prepareUppercut(sprite) {
    return sprite.uppercut ||= image(source.koito.uppercut || 'assets/koito-shoryuken.webp',null,'low');
  }
  // Each cel is registered to the same hip axis and the actor's current foot height.
  const uppercutFrames = [0,2,5,8,13,24,33,42,49];
  function drawUppercut(ctx,atlas,age,size) {
    const time = age*60;
    let pose = 0;
    while (pose+1<uppercutFrames.length && time>=uppercutFrames[pose+1]) pose++;
    const scale = size/347;
    ctx.drawImage(atlas,(pose%3)*320,Math.floor(pose/3)*414,320,414,-168*scale,-412*scale,320*scale,414*scale);
  }
  function retry(id) {
    const {sheet,sheetFallback} = source[id];
    const withRetry = url => url && !url.startsWith('data:')
      ? url+(url.includes('?')?'&':'?')+'retry='+Date.now() : url;
    prepare(id).base = image(withRetry(sheet),withRetry(sheetFallback),'high');
  }
  const transitions = new WeakMap();
  const clamp = (n,min,max)=>Math.max(min,Math.min(max,n));

  function basicPose(fighter,{time,kind,step,victory}) {
    if (victory) return Frame.win;
    if (fighter.stun>0) return Frame.hit;
    if (fighter.guard) return fighter.crouch ? Frame.crouchGuard : Frame.standGuard;
    if (fighter.attack) {
      const active = fighter.attack;
      if (active.move.airDash && active.age<active.move.airDash.duration) return Frame.jump;
      if (active.move.parry && active.age<active.move.parry) return Frame.standGuard;
      if (active.move.counterOnly && !active.parried) return Frame.idle;
      if (step && !step.damage) return Frame.step;
      const before = active.age < (step?.at||0);
      if (kind==='k') return before ? Frame.windup : Frame.smash;
      if (kind==='l') return before ? Frame.crouch : Frame.sweep;
      return before ? Frame.idle : Frame.jab;
    }
    if (fighter.y>0) return Frame.jump;
    if (fighter.crouch) return Frame.crouch;
    if (fighter.walking) return Math.floor(time/108)%2 ? Frame.step : Frame.idle;
    return Frame.idle;
  }

  function attackFrame(fighter,frame,style) {
    const active = fighter.attack;
    const {age,move} = active;
    const {step,kind} = frame;
    const index = move.steps.indexOf(step);
    const previous = move.steps[index-1], next = move.steps[index+1];
    const start = previous ? (previous.at+step.at)/2 : 0;
    const end = next ? (step.at+next.at)/2 : move.duration;
    const [windup,hold,reach] = style.attacks[kind];
    let pose, shift;
    if (age<step.at) {
      const phase = clamp((age-start)/Math.max(.02,step.at-start),0,1);
      pose = phase<windup ? 0 : 1;
      shift = reach*phase*.56;
    } else {
      const phase = clamp((age-step.at)/Math.max(.03,end-step.at),0,1);
      if (!next && phase>style.recovery) return {index:fighter.y>0?Frame.jump:Frame.idle,foot:0,shift:reach*(1-phase)};
      pose = phase<hold ? 2 : 3;
      shift = reach*(1-phase);
    }
    const indexInSheet = frameOrder[fighter.data.id]?.[kind]?.[pose] ?? rows[kind]*4+pose;
    return {sequence:true,index:indexInSheet,foot:0,shift};
  }

  function illustratedFrame(id,name,motion) {
    if (Frame[name]!==undefined) return {...motion,index:Frame[name]};
    const [kind,phase] = name;
    const frame = Number(phase);
    const index = frameOrder[id]?.[kind]?.[frame] ?? rows[kind]*4+frame;
    return {...motion,index,sequence:true};
  }
  function superFrame(fighter) {
    const {id}=fighter.data;
    const {name,...motion}=window.AquaSuperAnimation.pose(id,fighter.attack);
    return illustratedFrame(id,name,motion);
  }

  function knockdownFrame(fighter,facing) {
    const {age,fall,standAt,total,face,startTilt} = fighter.down;
    const direction = face*facing;
    if (age<fall) {
      const progress=clamp(age/fall,0,1);
      return {index:Frame.hit,shift:0,foot:-15*progress,tilt:direction*(startTilt+(1.47-startTilt)*progress)};
    }
    if (age<standAt) return {index:Frame.hit,shift:0,foot:-16,tilt:direction*1.47};
    const progress=clamp((age-standAt)/(total-standAt),0,1);
    const pose=progress<.43?Frame.hit:progress<.80?Frame.crouch:Frame.step;
    return {index:pose,shift:direction*(1-progress)*5,foot:-16*(1-progress),tilt:direction*1.47*(1-progress)**2};
  }

  const throwPoses = {
    koito:{poses:[Frame.crouch,Frame.step,Frame.sweep],tilt:.68,lift:29,shift:15},
    toru:{poses:[Frame.step,Frame.windup,Frame.smash],tilt:1.12,lift:53,shift:24},
    madoka:{poses:[Frame.standGuard,Frame.windup,Frame.smash],tilt:.91,lift:42,shift:18},
    hinana:{poses:[Frame.step,Frame.windup,Frame.crouch],tilt:1.19,lift:64,shift:24}
  };
  function throwFrame(fighter,grapple) {
    if (!grapple) {
      const windup = fighter.attack.age<.16;
      return {index:windup?Frame.jab:Frame.step,shift:windup?12:-5,foot:0,tilt:windup?-.11:.08};
    }
    const {owner,target,age} = grapple;
    const profile=throwPoses[owner.data.id];
    const phase=clamp(age/owner.data.throw.duration,0,1);
    const lift=Math.sin(phase*Math.PI);
    if (fighter===target) {
      return {index:phase<.24?Frame.standGuard:Frame.hit,shift:lift*24,foot:-phase*21-lift*profile.lift,
        tilt:profile.tilt*phase*(owner.data.throw.reverse?-1:1),stretch:1};
    }
    const reverse = owner.data.throw.reverse ? Math.abs(owner.x-target.x)+55 : 0;
    return {index:profile.poses[Math.min(2,Math.floor(phase*3))],foot:-lift*(owner.data.id==='koito'?9:3),
      shift:profile.shift*lift+reverse*phase**2,tilt:-.16*lift,stretch:1-.06*lift};
  }

  function locomotion(fighter,frame,style,size) {
    const pose = basicPose(fighter,frame);
    if (fighter.walking && [Frame.idle,Frame.step].includes(pose)) {
      const phase = (fighter.walkDistance/style.stride)%1;
      const step = Math.floor(phase*4);
      const backwards = fighter.walkDirection!==fighter.face;
      return {sequence:true,index:12+(backwards?(4-step)%4:step),foot:-Math.sin(phase*Math.PI*2)*style.walkRise,shift:0};
    }
    if (fighter.attack?.move.airDash && fighter.attack.age<fighter.attack.move.airDash.duration) {
      const progress = fighter.attack.age/fighter.attack.move.airDash.duration;
      return {index:Frame.jump,foot:-6,shift:4+progress*8,tilt:-.10-progress*.12,stretch:1};
    }
    const previous = transitions.get(fighter);
    const unchanged = previous?.pose===pose;
    const at = unchanged ? previous.at : frame.time;
    const fromStand = unchanged ? previous.fromStand : previous && previous.pose!==Frame.crouch && previous.pose!==Frame.crouchGuard;
    transitions.set(fighter,{pose,at,fromStand});
    const held = Math.max(0,frame.time-at);
    const crouch = pose===Frame.crouch || pose===Frame.crouchGuard;
    if (crouch && held<38 && fromStand) {
      return {index:pose===Frame.crouchGuard?Frame.standGuard:Frame.idle,stretch:1-.16*(held/38),foot:0,shift:0};
    }
    const foot = pose===Frame.jump ? -7 : 0;
    const breath = pose===Frame.idle || pose===Frame.win ? Math.sin(frame.time*.005)*style.breath/size : 0;
    return {index:pose,stretch:1+breath,foot,shift:0};
  }

  function draw(ctx,fighter,frame) {
    const id = fighter.data.id;
    const style = styles[id];
    const size = spriteSize(id);
    const isUltimate = fighter.attack?.move.bars===3 && !frame.victory;
    if (isUltimate && window.AquaUltimates.drawOpener(ctx,fighter,size)) return;
    const sprite = prepare(id), {base} = sprite;
    const baseFrames = window.AquaFrames[id], sequenceData = window.AquaSequences?.[id];
    if (!base.naturalWidth || !baseFrames) return;
    const entry = source[id];
    const sequence = sprite.sequence ||= image(entry.sequence,entry.sequenceFallback,'low');
    const canSequence = sequence.naturalWidth && sequenceData;
    const active = fighter.attack;
    const parrying = active?.move.parry && active.age<active.move.parry;
    const counterFailed = active?.move.counterOnly && !active.parried;
    const dashing = active?.move.airDash && active.age<active.move.airDash.duration;
    const attacking = !frame.victory && fighter.stun===0 && active && frame.step?.damage && !parrying && !counterFailed && !dashing;
    const isSuper = !frame.victory && fighter.stun===0 && active?.move.bars && !isUltimate;
    let drawing;
    if (!frame.victory && fighter.down) drawing=knockdownFrame(fighter,frame.facing||fighter.face);
    else if (!frame.victory && (frame.grapple || active?.move.throw)) drawing=throwFrame(fighter,frame.grapple);
    else if (!frame.victory && !fighter.stun && id==='koito' && active?.move.shoryuken && prepareUppercut(sprite).naturalWidth)
      return drawUppercut(ctx,sprite.uppercut,active.age,size);
    else if (isSuper) drawing=superFrame(fighter);
    else drawing=canSequence && attacking ? attackFrame(fighter,frame,style) : locomotion(fighter,frame,style,size);
    const useSequence = canSequence && drawing.sequence;
    const index = drawing.sequence && !canSequence ? basicPose(fighter,frame) : drawing.index;
    const [sx,sy,sw,sh,center] = useSequence ? sequenceData.frames[index] : baseFrames[index];
    const scale = size/(useSequence ? sequenceData.height : baseFrames[Frame.idle][3]);
    const width = sw*scale, height = sh*scale*(drawing.stretch||1);
    ctx.save();
    ctx.translate(drawing.shift,drawing.foot);
    if (drawing.tilt) ctx.rotate(drawing.tilt);
    ctx.drawImage(useSequence?sequence:base,sx,sy,sw,sh,-center*scale,-height,width,height);
    ctx.restore();
  }

  window.AquaAnimation = {draw, loadState, retry, size:spriteSize, portrait:id=>source[id].badge};
})();
