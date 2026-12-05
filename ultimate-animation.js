(() => {
  'use strict';
  const PI=Math.PI,TAU=PI*2;
  const clamp=(n,min=0,max=1)=>Math.min(max,Math.max(min,n));
  const mix=(a,b,t)=>a+(b-a)*t;
  const smooth=t=>t*t*(3-2*t);
  const pulse=(time,at,decay)=>time<at?Math.max(0,1-(at-time)/.035):Math.max(0,1-(time-at)/decay);
  const themes={
    koito:{tile:0,dark:'#130d28',light:'#f9eaff',color:'#bc7dff',subtitle:'在星光下，再快一步。'},
    toru:{tile:1,dark:'#081729',light:'#dbffff',color:'#50dfff',subtitle:'听，潮水来了。'},
    madoka:{tile:2,dark:'#200e24',light:'#ffe5f2',color:'#ff7bb8',subtitle:'看清楚，只有这一瞬。'},
    hinana:{tile:3,dark:'#291015',light:'#fff0a9',color:'#ff9549',subtitle:'最后一拍，听好了。'}
  };

  // Seconds, x, foot height, scale, tilt, facing and source pose.
  const shots={
    koito:{
      actor:[[0,377,487,1,-.06,1,'j2'],[.31,286,485,.98,.14,1,'crouch'],[.49,380,454,1.13,-.16,1,'step'],
        [.65,592,449,1.05,-.21,1,'j2'],[.80,822,420,.97,-.30,-1,'jump'],[.99,742,448,1.10,.24,-1,'l2'],
        [1.17,402,470,1.01,.07,1,'crouch'],[1.37,482,434,1.20,-.22,1,'jump'],[1.47,616,382,1.21,-.35,1,'l2'],
        [1.70,622,411,1.05,-.19,1,'l3'],[2.12,502,481,.99,0,1,'step']],
      target:[[0,670,492,1,-.10,-1,'hit'],[.44,655,491,1,0,-1,'standGuard'],[.65,727,469,1,-.22,-1,'hit'],
        [.86,642,433,1,.15,1,'hit'],[.99,567,452,1,.31,1,'hit'],[1.22,590,470,1,-.03,-1,'hit'],
        [1.47,720,396,1,-.48,-1,'hit'],[1.75,866,379,.97,-.79,-1,'hit'],[2.12,946,454,.95,-.76,-1,'hit']],
      camera:[[0,542,304,1.26],[.30,447,329,1.27],[.65,623,312,1.16],[.99,661,285,1.28],
        [1.21,482,320,1.20],[1.47,660,265,1.38],[2.12,680,299,1.02]]
    },
    toru:{
      actor:[[0,316,493,1,-.06,1,'k2'],[.32,302,500,1,.12,1,'k1'],[.68,355,497,1.06,-.13,1,'k2'],
        [.88,329,500,1,.11,1,'crouch'],[1.12,373,498,1.04,-.12,1,'l2'],[1.42,337,493,1.07,.15,1,'k1'],
        [1.71,397,475,1.16,-.23,1,'k2'],[1.98,383,493,1.03,-.07,1,'k3'],[2.32,360,493,1,0,1,'idle']],
      target:[[0,752,495,1,-.16,-1,'hit'],[.47,741,497,1,0,-1,'standGuard'],[.68,806,474,1,-.23,-1,'hit'],
        [.98,746,471,1,-.06,-1,'hit'],[1.12,828,431,1,-.38,-1,'hit'],[1.47,792,457,.97,-.18,-1,'hit'],
        [1.71,860,440,.98,-.96,-1,'hit'],[1.97,943,506,.90,-1.30,-1,'hit'],[2.32,988,517,.86,-1.50,-1,'hit']],
      camera:[[0,532,319,1.20],[.33,409,325,1.17],[.68,557,311,1.08],[1.12,642,316,1.12],
        [1.43,499,322,1.20],[1.71,615,283,1.09],[2.32,650,302,1]]
    },
    madoka:{
      actor:[[0,401,491,1,-.08,1,'j2'],[.33,364,491,1,.11,1,'standGuard'],[.55,442,485,1.04,.09,1,'k1'],
        [.70,604,442,1.14,-.25,1,'k2'],[.87,827,447,1,.03,-1,'step'],[1.05,722,404,1.18,.31,-1,'k2'],
        [1.28,408,485,1,.11,1,'standGuard'],[1.46,450,474,1.18,.12,1,'k1'],[1.59,660,442,1.18,-.30,1,'k2'],
        [1.88,663,480,1.05,-.14,1,'k3'],[2.24,548,492,1,0,1,'idle']],
      target:[[0,702,496,1,-.14,-1,'hit'],[.52,690,497,1,0,-1,'standGuard'],[.70,748,459,1,-.28,-1,'hit'],
        [.91,638,446,1,.18,1,'hit'],[1.05,552,425,1,.32,1,'hit'],[1.37,623,478,1,-.02,-1,'hit'],
        [1.59,778,425,1,-.36,-1,'hit'],[1.90,866,469,.97,-.45,-1,'hit'],[2.24,916,490,.95,-.28,-1,'hit']],
      camera:[[0,543,315,1.24],[.34,437,316,1.28],[.70,657,289,1.27],[1.05,614,267,1.31],
        [1.33,501,319,1.20],[1.59,685,280,1.36],[2.24,653,301,1.04]]
    },
    hinana:{
      actor:[[0,395,489,1,-.13,1,'l2'],[.36,360,488,1,.15,1,'crouch'],[.57,466,484,1.09,-.14,1,'step'],
        [.76,607,467,1.20,-.20,1,'j2'],[.96,527,420,1.03,.09,1,'jump'],[1.18,634,361,1.17,-.29,1,'k2'],
        [1.42,591,323,1.20,.16,1,'k1'],[1.66,635,365,1.25,.12,1,'k1'],[1.80,699,490,1.24,-.31,1,'k2'],
        [2.01,669,499,1.07,-.05,1,'crouch'],[2.42,569,480,1,0,1,'idle']],
      target:[[0,680,490,1,-.19,-1,'hit'],[.48,672,490,1,-.02,-1,'crouchGuard'],[.76,733,432,1,-.29,-1,'hit'],
        [1.03,712,380,1,-.18,-1,'hit'],[1.18,782,342,1,-.40,-1,'hit'],[1.49,764,372,1,-.21,-1,'hit'],
        [1.80,823,473,.99,-.94,-1,'hit'],[2.01,913,504,.93,-1.39,-1,'hit'],[2.42,949,514,.90,-1.45,-1,'hit']],
      camera:[[0,538,319,1.20],[.38,424,326,1.25],[.76,622,300,1.24],[1.18,674,230,1.28],
        [1.48,636,213,1.20],[1.80,719,326,1.34],[2.42,664,300,1.03]]
    }
  };

  function framePair(track,time) {
    const next=track.findIndex(key=>key[0]>time);
    const a=track[next<0?track.length-1:Math.max(0,next-1)];
    const b=next<0?a:track[next];
    return [a,b,a===b?0:smooth(clamp((time-a[0])/(b[0]-a[0])))];
  }
  function figure(track,time) {
    const [a,b,t]=framePair(track,time);
    return {x:mix(a[1],b[1],t),y:mix(a[2],b[2],t),scale:mix(a[3],b[3],t),tilt:mix(a[4],b[4],t),
      face:a[5],pose:a[6]};
  }

  function openerPose(id,active) {
    const step=active.move.steps[0];
    const t=clamp(active.age/active.move.duration);
    const contact=active.age>=step.at;
    const kind=step.pose|| (step.low?'l':'j');
    const name=active.move.parry && !contact ? 'standGuard' : t>.83 ? 'idle' : kind+(contact?(t>.53?'3':'2'):'1');
    return {name,foot:0,shift:(t<.36?-10:16)*Math.sin(t*PI),tilt:-.13*Math.sin(t*PI),stretch:1};
  }

  function ellipse(ctx,x,y,rx,ry,angle=0,from=0,to=TAU) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,from,to);ctx.stroke();
  }
  function star(ctx,x,y,r) {
    ctx.beginPath();
    for(let i=0;i<8;i++){
      const a=i*PI/4,rad=i%2?r*.26:r;
      if(i) ctx.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad);
      else ctx.moveTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad);
    }
    ctx.closePath();ctx.fill();
  }
  function shard(ctx,x,y,r,angle) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(0,-1.7*r);ctx.lineTo(r,0);ctx.lineTo(.1*r,1.4*r);ctx.lineTo(-.73*r,.14*r);
    ctx.closePath();ctx.stroke();ctx.restore();
  }
  function crest(ctx,x,y,width,height) {
    ctx.beginPath();ctx.moveTo(x-width*.7,y+height*.38);
    ctx.bezierCurveTo(x-width*.14,y+height*.45,x+width*.05,y-height*1.13,x+width*.50,y-height*.55);
    ctx.quadraticCurveTo(x+width*.68,y-height*.38,x+width*.53,y+.08*height);
    ctx.bezierCurveTo(x+width*.25,y-height*.60,x-width*.16,y+.63*height,x-width*.7,y+height*.38);
    ctx.stroke();
  }
  function projectile(ctx) {
    ctx.save();ctx.shadowColor='#5be4ff';ctx.shadowBlur=20;ctx.strokeStyle='#62e4ff';ctx.lineWidth=6;
    crest(ctx,0,0,108,32);ctx.strokeStyle='#e2ffff';ctx.lineWidth=2;
    crest(ctx,6,-3,101,26);ctx.restore();
  }

  function paintBackdrop(ctx,backdrop,theme,width,height,time) {
    ctx.fillStyle=theme.dark;ctx.fillRect(0,0,width,height);
    if (!backdrop?.naturalWidth) return;
    const w=backdrop.naturalWidth/2,h=backdrop.naturalHeight/2;
    const zoom=1.04+Math.sin(time*1.55)*.024;
    ctx.drawImage(backdrop,(theme.tile%2)*w+2,Math.floor(theme.tile/2)*h+2,w-4,h-4,
      width*(1-zoom)/2,height*(1-zoom)/2,width*zoom,height*zoom);
    const shade=ctx.createLinearGradient(0,0,0,height);
    shade.addColorStop(0,'#06091344');shade.addColorStop(.43,'#080a1608');shade.addColorStop(1,'#080a1644');
    ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
  }

  function drawAir(ctx,id,theme,time,width,height) {
    ctx.save();
    ctx.strokeStyle=theme.color;ctx.fillStyle=theme.light;ctx.lineWidth=1.8;
    for(let i=0;i<24;i++){
      const x=((i*173-time*(i%5+1)*15)%width+width)%width,y=45+(i*91)%(height-58);
      ctx.globalAlpha=.14+(i%4)*.085;
      if(id==='koito') star(ctx,x,y+Math.sin(time*4+i)*25,2+(i%4)*1.6);
      else if(id==='madoka') shard(ctx,x,y,4+i%5,time*.8+i);
      else {
        ctx.beginPath();ctx.moveTo(x,y);
        ctx.lineTo(x+(id==='toru'?36:-16),y+(id==='toru'?-8:25));ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawContact(ctx,id,theme,location,age,at,index) {
    const brightness=pulse(age,at,index===3?.54:.36);
    if(brightness<=0) return;
    const t=clamp((age-at)/(index===3?.54:.36)), size=index===3?1.54:1;
    ctx.save();ctx.translate(location.x,location.y-106);ctx.scale(size,size);
    ctx.strokeStyle=theme.color;ctx.fillStyle=theme.light;ctx.shadowColor=theme.color;ctx.shadowBlur=18;
    ctx.globalAlpha=brightness*.82;ctx.lineWidth=index===3?6:4;ctx.lineCap='round';
    if(id==='toru'){
      for(let n=0;n<4;n++) crest(ctx,-70+n*28,(n-1)*29,205+t*(90+n*18),44+n*15);
    } else if(id==='madoka'){
      for(let n=0;n<8;n++) {
        const a=n*TAU/8+.18,r=30+t*170+n*4;
        shard(ctx,Math.cos(a)*r,Math.sin(a)*r*.64,13+n%3*6,a+t);
      }
      ellipse(ctx,0,4,136+t*55,24,-.68+(index%2)*1.33,.14,PI*1.87);
    } else if(id==='hinana'){
      const r=29+t*130;
      ellipse(ctx,0,0,r,r*.88,.08,0,TAU);
      ellipse(ctx,1,36,r*1.38,11+t*31,-.07,0,TAU);
      for(let n=0;n<11;n++){
        const a=n*TAU/11+t*.17;
        ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);
        ctx.lineTo(Math.cos(a)*(r+39),Math.sin(a)*(r+39));ctx.stroke();
      }
    } else {
      ellipse(ctx,0,-8,104+t*63,22,-.50+(index%2)*1.05,.16,PI*1.86);
      for(let n=0;n<9;n++) {
        const a=TAU*n/9+t*.30,r=28+t*136;
        star(ctx,Math.cos(a)*r,Math.sin(a)*r*.57,6+n%3*4);
      }
    }
    ctx.globalAlpha=brightness*.94;
    ctx.fillStyle=theme.light;star(ctx,0,0,14+brightness*32);
    ctx.restore();
  }

  function brushWipe(ctx,theme,portrait,width,height,time) {
    const alpha=clamp(time/.09)*clamp((.53-time)/.19);
    if(!alpha||!portrait?.naturalHeight) return;
    const travel=smooth(clamp(time/.36));
    const x=-100+travel*123;
    ctx.save();ctx.globalAlpha=alpha*.88;ctx.translate(x,0);
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(490,0);ctx.lineTo(336,height);ctx.lineTo(0,height);ctx.closePath();ctx.clip();
    const wash=ctx.createLinearGradient(0,0,420,height);
    wash.addColorStop(0,theme.dark);wash.addColorStop(.48,theme.color);wash.addColorStop(1,theme.dark);
    ctx.fillStyle=wash;ctx.fillRect(0,0,width,height);
    const h=height*(1.30+travel*.20),w=portrait.naturalWidth/portrait.naturalHeight*h;
    ctx.shadowColor=theme.color;ctx.shadowBlur=23;
    ctx.drawImage(portrait,215-w/2,-height*.06,w,h);
    ctx.restore();
  }

  function drawScene(ctx,scene,art,width,height,paintFighter,subtitles) {
    const {owner,target,move,age,face}=scene,id=owner.data.id;
    const theme=themes[id],clip=shots[id],duration=move.sequence.duration;
    const time=clamp(age,0,duration),opening=smooth(clamp(time/.24)),closing=smooth(clamp((duration-time)/.32));
    const hits=[0,...move.sequence.hits.map(([at])=>at)];
    const [a,b,t]=framePair(clip.camera,time);
    const impact=Math.max(...hits.map((at,i)=>pulse(time,at,i===3?.21:.13)));
    const zoom=mix(a[3],b[3],t)+impact*.045;
    const cameraX=mix(a[1],b[1],t),cameraY=mix(a[2],b[2],t);
    ctx.save();ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();
    paintBackdrop(ctx,art.backdrop,theme,width,height,time);
    drawAir(ctx,id,theme,time,width,height);
    ctx.save();
    if(face===-1){ctx.translate(width,0);ctx.scale(-1,1);}
    ctx.translate(width*.5-cameraX*zoom+Math.sin(time*79)*impact*4,height*.5-cameraY*zoom);
    ctx.scale(zoom,zoom);
    const attacker=figure(clip.actor,time),victim=figure(clip.target,time);
    const trailBoost=id==='koito'||id==='madoka'?.25:.14;
    for(let lag=3;lag>=1;lag--){
      const trace=figure(clip.actor,Math.max(0,time-lag*.034));
      if(Math.abs(trace.x-attacker.x)<14) continue;
      paintFighter(owner,trace,trailBoost*(1-(lag-1)*.20));
    }
    paintFighter(target,victim,1);
    paintFighter(owner,attacker,1);
    for(const [index,at] of hits.entries()) drawContact(ctx,id,theme,figure(clip.target,at),time,at,index);
    ctx.restore();
    ctx.save();
    if(face===-1){ctx.translate(width,0);ctx.scale(-1,1);}
    brushWipe(ctx,theme,art.portrait,width,height,time);
    ctx.restore();
    ctx.globalAlpha=impact*.15;ctx.fillStyle=theme.light;ctx.fillRect(0,0,width,height);
    ctx.globalAlpha=1;
    const band=8+(1-opening*closing)*24;
    ctx.fillStyle='#090711';ctx.fillRect(0,0,width,band);ctx.fillRect(0,height-band,width,band);
    if(subtitles){
      const footerY=height-78;
      ctx.globalAlpha=clamp(time/.12)*clamp((duration-time)/.19);
      ctx.fillStyle='#0a0816dd';ctx.fillRect(width*.245,footerY-32,width*.51,62);
      ctx.strokeStyle=theme.color;ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(width*.245,footerY-32);ctx.lineTo(width*.755,footerY-32);ctx.stroke();
      ctx.fillStyle=theme.light;ctx.textAlign='center';ctx.font='italic 850 25px "Segoe UI", sans-serif';
      ctx.fillText(move.name,width*.5,footerY-3);
      ctx.font='600 17px "Microsoft YaHei UI", sans-serif';
      ctx.fillText(theme.subtitle,width*.5,footerY+20);
    }
    ctx.restore();
  }
  const animation={openerPose,projectile,drawScene};
  if (typeof module==='object' && module.exports) module.exports=animation;
  else window.AquaUltimates=animation;
})();
