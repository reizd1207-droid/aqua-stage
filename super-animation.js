(() => {
  'use strict';

  // Each clip uses the fighter's existing poses, with new timing and body motion.
  // Entries are [time, pose, forward offset, foot lift, tilt, vertical scale].
  const clips = {
    koito: [
      [[0,'idle',0,0,0,1],[.045,'crouch',-11,0,-.07,.95],[.08,'j2',18,-8,-.13,1.02],
       [.15,'step',-2,-3,0,1],[.22,'j2',15,-11,-.11,1.01],[.29,'j1',-9,0,.055,.96],
       [.37,'j2',24,-5,-.15,1.035],[.49,'j3',9,0,-.04,1],[.64,'idle',0,0,0,1]],
      [[0,'idle',0,0,0,1],[.08,'step',-18,-8,.12,1],[.21,'crouch',-14,0,.15,.96],
       [.32,'l2',20,-1,-.15,1],[.44,'jump',11,-24,-.11,1.04],[.52,'l2',19,-28,-.35,1],
       [.62,'step',-6,-3,0,1],[.71,'j2',22,-7,-.14,1.03],[.87,'j3',7,0,-.04,1],[1.03,'idle',0,0,0,1]]
    ],
    toru: [
      [[0,'idle',0,0,0,1],[.09,'k0',-13,0,.095,.96],[.16,'k2',20,0,-.12,1.04],
       [.24,'k3',13,0,-.08,1],[.41,'step',-5,0,.04,1],[.57,'idle',0,0,0,1]],
      [[0,'idle',0,0,0,1],[.13,'k1',-16,-4,.095,.96],[.24,'k2',19,0,-.16,1.04],
       [.37,'crouch',-6,0,.04,.97],[.49,'l2',17,0,-.06,1],[.63,'k1',-14,-3,.11,.98],
       [.78,'k2',29,-9,-.22,1.05],[.95,'k3',10,0,-.08,1],[1.24,'idle',0,0,0,1]]
    ],
    madoka: [
      [[0,'idle',0,0,0,1],[.07,'step',-8,-2,.07,.98],[.115,'j1',5,-5,-.14,.99],
       [.15,'j2',22,-4,-.16,1.02],[.25,'k1',-8,-3,.08,1],[.34,'k2',26,0,-.20,1.04],
       [.45,'k3',13,0,-.06,1],[.67,'idle',0,0,0,1]],
      [[0,'idle',0,0,0,1],[.09,'standGuard',-10,0,.05,1],[.51,'standGuard',-17,0,.11,.96],
       [.55,'k2',18,0,-.1,1.02],[.64,'step',-13,-2,.07,.98],[.72,'k2',25,-3,-.17,1.04],
       [.85,'k3',10,0,-.04,1],[1.10,'idle',0,0,0,1]]
    ],
    hinana: [
      [[0,'idle',0,0,0,1],[.08,'crouch',-12,0,.09,.91],[.16,'k1',4,-19,-.09,1.04],
       [.24,'k2',30,0,-.22,1.08],[.32,'k3',14,0,-.15,.93],[.51,'step',-3,0,.05,1],[.70,'idle',0,0,0,1]],
      [[0,'idle',0,0,0,1],[.12,'k1',-17,-10,.13,.99],[.25,'l2',18,0,-.11,.97],
       [.34,'step',-7,-10,.06,1],[.43,'j2',23,-5,-.15,1.03],[.53,'k1',-10,-28,.12,1.02],
       [.62,'k2',32,0,-.23,1.07],[.74,'crouch',12,0,-.07,.92],[.91,'step',-5,0,.05,1],[1.12,'idle',0,0,0,1]]
    ]
  };
  const TAU = Math.PI*2;
  const clamp = (n,min,max)=>Math.max(min,Math.min(max,n));
  const lerp = (a,b,t)=>a+(b-a)*t;
  const ease = t=>t*t*(3-2*t);
  const ink = {
    koito:['#ae92ff','#f6eaff','#6553b9'],
    toru:['#65e9ff','#e9ffff','#2584ce'],
    madoka:['#ff94c0','#ffe9f4','#9e447e'],
    hinana:['#ffc065','#fff2ad','#f57642']
  };

  function pose(id,active) {
    const {move,age,parried} = active;
    if (move.counterOnly && !parried && age>=move.parry) return {name:'idle',shift:0,foot:0,tilt:0,stretch:1};
    const clip = clips[id][move.bars-1];
    const index = clip.findIndex(key=>key[0]>age);
    const a = clip[index<0?clip.length-1:index-1], b = index<0?a:clip[index];
    const t = a===b?0:ease((age-a[0])/(b[0]-a[0]));
    return {name:a[1],shift:lerp(a[2],b[2],t),foot:lerp(a[3],b[3],t),tilt:lerp(a[4],b[4],t),stretch:lerp(a[5],b[5],t)};
  }

  function oval(ctx,x,y,rx,ry,rotation=0,start=0,end=TAU) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,start,end);ctx.stroke();
  }
  function glint(ctx,x,y,size) {
    ctx.beginPath();
    ctx.moveTo(x-size,y);ctx.lineTo(x+size,y);
    ctx.moveTo(x,y-size*.75);ctx.lineTo(x,y+size*.75);
    ctx.stroke();
  }
  function diamond(ctx,x,y,w,h) {
    ctx.beginPath();
    ctx.moveTo(x,y-h);ctx.lineTo(x+w,y);ctx.lineTo(x,y+h);ctx.lineTo(x-w,y);ctx.closePath();
  }
  function pulse(age,at,fade=.23) {
    return 1-clamp(Math.abs(age-at)/(age<at?.12:fade),0,1);
  }

  function skip(ctx,age,bars,steps) {
    const bright = Math.max(...steps.filter(step=>step.damage).map(step=>pulse(age,step.at)));
    const reverse = bars===2 && age<.30;
    const direction = reverse?-1:1;
    ctx.lineWidth = bars===2?3.7:2.7;
    ctx.globalAlpha *= .27+bright*.66;
    const start = reverse ? -35 : 33;
    for(let i=0;i<6;i++) {
      const offset = (age*3.7+i*.18)%1;
      const x = direction*(start+offset*(bars===2?143:105));
      const y = -13-(bars===2?79:53)*Math.sin(offset*Math.PI);
      oval(ctx,x,y,4+offset*11,4+offset*9);
      if (i%2===0) glint(ctx,x+9,y-13,4+offset*5);
    }
    if (bars===2) {
      oval(ctx,direction*68,-10,92,19,-.055,.1,Math.PI*1.8);
      oval(ctx,direction*68,-10,60,12,0,.25,Math.PI*1.8);
    }
  }
  function tide(ctx,age,bars,steps) {
    ctx.lineWidth = bars===2?4:3;
    for (const [index,step] of steps.entries()) {
      const energy = pulse(age,step.at,.30);
      if (!energy) continue;
      const level = step.low ? -28 : -85-index*12;
      ctx.globalAlpha = energy*.78;
      for (let i=0;i<bars+1;i++) {
        const x = 35+age*24+i*24;
        ctx.beginPath();
        ctx.moveTo(x-57,level+29);
        ctx.bezierCurveTo(x-18,level+45,x+24,level-52,x+84,level-26);
        ctx.quadraticCurveTo(x+45,level-48,x+35,level-3);
        ctx.stroke();
      }
      glint(ctx,57+energy*42,level-33,5+energy*5);
    }
  }
  function mirror(ctx,age,bars,move,parried) {
    const held = age<move.parry && !parried;
    if (!held && !parried) return;
    const open = held ? ease(clamp(age/.105,0,1)) : pulse(age,move.parry,.50);
    ctx.globalAlpha = open*.78;
    ctx.lineWidth = bars===2?3.4:2.1;
    const width = (bars===2?53:37)*(held?open:1);
    for(let i=0;i<bars;i++) {
      const x = 47+i*30+(held?0:(age-move.parry)*85);
      const y = -119-i*15;
      diamond(ctx,x,y,width,79-i*10);
      ctx.stroke();
      diamond(ctx,x,y,width*.68,54-i*6);
      ctx.stroke();
      glint(ctx,x+width*.45,y-33,5+i*3);
    }
    if (held) return;
    for(let i=0;i<7;i++) {
      const angle = -.95+i*.31;
      const distance = 30+Math.max(0,age-move.parry)*260;
      const x = 36+Math.cos(angle)*distance, y = -111+Math.sin(angle)*distance;
      diamond(ctx,x,y,4+i%3*2,7+i%2*3);
      ctx.stroke();
    }
  }
  function prismCut(ctx,age,steps) {
    for (const [index,step] of steps.entries()) {
      const power = pulse(age,step.at,.25);
      if (!power) continue;
      const x = 57+index*19, y = -116-index*47;
      ctx.globalAlpha = power*.86;
      ctx.lineWidth = 2.4+index;
      for (let layer=0;layer<3;layer++) {
        const shift=layer*12;
        ctx.beginPath();
        ctx.moveTo(x-45+shift,y+28+shift*.6);
        ctx.lineTo(x+8+shift,y-40+shift*.7);
        ctx.lineTo(x+69+shift,y+index*56-shift);
        ctx.stroke();
      }
      diamond(ctx,x+56,y+index*44,15+power*8,17+power*11);ctx.stroke();
      glint(ctx,x+65,y-19+index*32,6+power*5);
    }
  }
  function sunlight(ctx,age,bars,steps) {
    const index = steps.findIndex(step=>age<step.at+.2);
    if (index<0) return;
    const energy = pulse(age,steps[index].at,.26);
    const x = 73+(bars===2?index*12:0), y = index===0&&bars===2?-65:-137;
    ctx.globalAlpha *= energy*.85;
    ctx.lineWidth = 3.5+bars;
    oval(ctx,x,y,62+18*energy,37+20*energy,.63,-1.65,2.1);
    oval(ctx,x+20,y+18,72+19*energy,38+17*energy,.63,-1.12,1.62);
    for(let i=0;i<bars+4;i++) {
      const angle = -.90+i*.34;
      const rad = 64+energy*35;
      glint(ctx,x+Math.cos(angle)*rad,y+Math.sin(angle)*rad,6+(i%2)*5);
    }
    if (age>=steps[index].at) oval(ctx,97,-9,81+energy*24,8+energy*10,0,.05,Math.PI*1.35);
  }

  function aura(ctx,fighter,foot,facing) {
    const {id} = fighter.data, {age,move,parried} = fighter.attack;
    const [color,light] = ink[id];
    ctx.save();
    ctx.translate(fighter.x,foot);ctx.scale(facing,1);
    ctx.strokeStyle = light;ctx.shadowColor = color;ctx.shadowBlur = 12;
    if (id==='koito') skip(ctx,age,move.bars,move.steps);
    if (id==='toru') tide(ctx,age,move.bars,move.steps);
    if (id==='madoka') {
      if (move.counterOnly) mirror(ctx,age,move.bars,move,parried);
      else prismCut(ctx,age,move.steps);
    }
    if (id==='hinana') sunlight(ctx,age,move.bars,move.steps);
    ctx.restore();
  }

  function projectile(ctx,wave) {
    const id = wave.owner.data.id;
    const [color,light,deep] = ink[id];
    const size = wave.hit.superBars===2?1.26:1;
    ctx.save();
    ctx.scale(size,size);
    ctx.strokeStyle = light;ctx.fillStyle = color;ctx.shadowColor = color;ctx.shadowBlur = 14;
    ctx.lineWidth = 2.3;
    if (id==='madoka') {
      diamond(ctx,0,0,48,21);
      ctx.fill();ctx.stroke();
      ctx.strokeStyle = deep;
      diamond(ctx,3,0,25,10);ctx.stroke();
      glint(ctx,-35,-14,8);
    } else {
      const crest = wave.hit.low ? 18 : wave.hit.overhead ? 48 : 34;
      ctx.beginPath();
      ctx.moveTo(-68,13);
      ctx.bezierCurveTo(-23,13,-8,-crest,26,-crest);
      ctx.quadraticCurveTo(51,-crest,58,-10);
      ctx.quadraticCurveTo(33,-crest*.80,20,5);
      ctx.quadraticCurveTo(-10,24,-68,13);
      ctx.fill();ctx.stroke();
      ctx.strokeStyle = deep;ctx.lineWidth = 1.6;
      oval(ctx,-22,7,24,5,-.14,.17,Math.PI*1.42);
      ctx.strokeStyle = light;
      glint(ctx,-8,-14,5);
    }
    ctx.restore();
  }

  function impact(ctx,effect,t) {
    const {x,y,id,bars,face} = effect;
    const [color,light] = ink[id];
    const spread = 21+t*(bars===2?108:74);
    ctx.save();
    ctx.translate(x,y);ctx.scale(face,1);
    ctx.globalAlpha = (1-t)*(1-t);
    ctx.lineWidth = 2+bars;
    ctx.strokeStyle = light;ctx.shadowColor = color;ctx.shadowBlur = 11;
    if (id==='toru') {
      oval(ctx,4,0,spread,spread*.30,-.3,0,Math.PI*1.8);
      oval(ctx,-11,6,spread*.68,spread*.26,-.3,0,Math.PI*1.8);
    } else if (id==='madoka') {
      diamond(ctx,0,0,spread*.65,spread);ctx.stroke();
      diamond(ctx,25,4,spread*.47,spread*.64);ctx.stroke();
    } else {
      const count = bars===2?9:6;
      for(let i=0;i<count;i++) {
        const angle = i*TAU/count;
        const bx = Math.cos(angle)*spread, by = Math.sin(angle)*spread*.75;
        if (id==='koito') oval(ctx,bx,by,5+i%3,5+i%3);
        else glint(ctx,bx,by,6+i%3*3);
      }
    }
    ctx.restore();
  }

  const animation = {pose,aura,projectile,impact};
  if (typeof module==='object' && module.exports) module.exports = animation;
  else window.AquaSuperAnimation = animation;
})();
