(() => {
  'use strict';
  const clamp = n => Math.max(0, Math.min(1,n));
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = t => t*t*(3-2*t);
  const height = {koito:322,toru:357,madoka:342,hinana:340};
  const directions = {
    koito:{tile:0, line:'在星光下，再快一步。', start:474, target:624, stride:31, finisher:18,
      release:[20,21,22,23,24,25,19], lift:[0,8,3,17], travel:102},
    toru:{tile:1, line:'听，潮水来了。', start:333, target:666, stride:21, finisher:17,
      release:[20,21,22,18,23,24,25,19], lift:[0,0,0,0], travel:107},
    madoka:{tile:2, line:'看清楚，只有这一瞬。', start:481, target:619, stride:19, finisher:17,
      release:[20,21,18,22,23,24,25,19], lift:[0,0,0,0], travel:70},
    hinana:{tile:3, line:'最后一拍，听好了。', start:485, target:615, stride:25, finisher:17,
      release:[20,18,21,22,23,24,25,19], lift:[0,12,93,0], travel:82}
  };
  const atlas = {};
  for (const id of [...Object.keys(directions),'tide']) {
    const sheet=new Image();
    const file='assets/ultimate-'+id+'.webp';
    sheet.src=window.AquaCelUrls?.[id] || (id==='toru'?file+'?v=14':file);
    atlas[id]=sheet;
  }

  function paintCel(ctx,id,index,x,y,size) {
    if (!atlas[id].naturalWidth) return;
    const [sx,sy,w,h,pivot,unit]=window.AquaCels[id][index];
    const scale=size*unit;
    ctx.drawImage(atlas[id],sx,sy,w,h,x-pivot*scale,y-h*scale,w*scale,h*scale);
  }

  function drawOpener(ctx,fighter,size) {
    const {age,move}=fighter.attack,at=move.steps[0].at;
    // After a miss or block the opener settles on the stage.
    const casting=Boolean(move.steps[0].wave);
    const windup=casting?[1,2,6,7,8]:[0,1,2,3,4];
    const settle=casting?[9,10,11,24,25]:[4,5,6,23,24,25];
    const frames=age<at?windup:settle;
    const t=clamp(age<at?age/at:(age-at)/(move.duration-at));
    const index=frames[Math.min(frames.length-1,Math.floor(t*frames.length))];
    paintCel(ctx,fighter.data.id,index,0,0,size);
  }

  function water(ctx,index,x,y,w,h) {
    if (!atlas.tide.naturalWidth) return;
    const [sx,sy,sw,sh]=window.AquaCels.tide[index];
    ctx.drawImage(atlas.tide,sx,sy,sw,sh,x,y-h,w,h);
  }

  function projectile(ctx,wave) {
    const t=clamp(wave.age/.38);
    ctx.shadowBlur=0;
    water(ctx,Math.min(6,Math.floor(t*7)),-82,23,103,66);
  }

  function segment(age,sequence) {
    const marks=[0,...sequence.hits.map(hit=>hit[0]),sequence.duration];
    const next=marks.findIndex(t=>t>age);
    const index=next===-1?3:Math.max(0,next-1);
    return {index,t:clamp((age-marks[index])/(marks[index+1]-marks[index]))};
  }

  // Each contact is exposed on the same tick that deducts the hit's damage.
  function actionCel(clip,beat,t) {
    const frames=beat===0?[4,5,6,7,8]:beat===1?[9,10,11,12,13]:
      beat===2?Array.from({length:clip.finisher-14},(_,i)=>14+i):[clip.finisher,...clip.release];
    return frames[Math.min(frames.length-1,Math.floor(t*frames.length))];
  }

  function contactRoot(id,index,targetX) {
    const frame=window.AquaCels[id][index];
    const reach=(frame[2]-frame[4])*frame[5]*height[id];
    return targetX-reach+10;
  }

  function drawBackdrop(ctx,backdrop,tile,w,h,t) {
    ctx.fillStyle='#182032';
    ctx.fillRect(0,0,w,h);
    if (!backdrop?.naturalWidth) return;
    const sw=backdrop.naturalWidth/2,sh=backdrop.naturalHeight/2;
    const scale=1.035+t*.023;
    ctx.drawImage(backdrop,(tile%2)*sw+2,Math.floor(tile/2)*sh+2,sw-4,sh-4,
      (1-scale)*w*.45,(1-scale)*h*.52,w*scale,h*scale);
    ctx.fillStyle='rgba(10,14,27,.24)';
    ctx.fillRect(0,0,w,h);
  }

  function drawScene(ctx,scene,backdrop,w,h,subtitles) {
    const {owner,target,face,age,move}=scene;
    const id=owner.data.id,other=target.data.id,clip=directions[id];
    const {index:beat,t}=segment(age,move.sequence);
    const progress=clamp(age/move.sequence.duration);
    const floor=h-70;
    const victimX=clip.target+clip.stride*beat;
    const advance=beat===3?clip.travel:clip.stride;
    // The opponent gives ground after impact, then braces for the next strike.
    const recoil=smooth(clamp(t/(beat===3?.66:.53)));
    const vx=victimX+advance*recoil;
    const contact=[clip.start,...[9,14,clip.finisher].map((cel,i)=>
      contactRoot(id,cel,clip.target+clip.stride*(i+1)))];
    if (id==='toru') {
      contact[1]=347; contact[2]=383; contact[3]=426;
    }
    const from=contact[beat],to=beat===3?from-17:contact[beat+1];
    const travel=beat===3?smooth(t):smooth(clamp((t-.30)/.66));
    const x=mix(from,to,travel);
    const up=mix(clip.lift[beat],clip.lift[Math.min(3,beat+1)],travel);
    const jump=id==='hinana'&&beat===2?66*Math.sin(Math.PI*t):0;
    const finalLift=id==='koito'?99:id==='hinana'?51:id==='toru'?32:13;
    const lift=beat===3?finalLift*Math.sin(Math.PI*clamp(t/.83)):
      id==='hinana'?up*.72:9*Math.sin(Math.PI*clamp(t/.58));
    const reactions=[[28,28,27,26,26],[28,29,28,27,27],[29,30,29,28,27],[29,30,30,31,31]];
    const recoilFrame=reactions[beat][Math.min(4,Math.floor(t*5))];
    const cel=actionCel(clip,beat,t);
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    drawBackdrop(ctx,backdrop,clip.tile,w,h,progress);
    ctx.save();
    if(face<0){ctx.translate(w,0);ctx.scale(-1,1);}
    // Track both bodies with a single continuous camera.
    const cameraCenter=mix(557,(x+vx)/2,.47);
    const zoom=1.03+.075*Math.sin(progress*Math.PI);
    ctx.translate(w/2-cameraCenter*zoom,(1-zoom)*floor+3);
    ctx.scale(zoom,zoom);
    const groundShadow=(px,amount)=>{
      ctx.fillStyle='rgba(12,15,25,.26)';ctx.beginPath();
      ctx.ellipse(px,floor+2,Math.max(26,51-amount*.18),5.5,0,0,Math.PI*2);ctx.fill();
    };
    groundShadow(x,up+jump);groundShadow(vx,lift);
    paintCel(ctx,other,recoilFrame,vx,floor-lift,height[other]);
    paintCel(ctx,id,cel,x,floor-up-jump,height[id]);
    if(id==='toru') {
      // Send a new crest to the point of contact. Dissipate the prior crest
      // using the remaining splash drawings on the following beat.
      if(beat<3 && t>.42){
        const approach=clamp((t-.42)/.58),size=128+approach*(beat===2?177:115);
        const tip=mix(x+96,victimX+clip.stride+20,smooth(approach));
        water(ctx,Math.min(6,Math.floor(approach*7)),tip-size,floor+12,size,size*.77);
      }
      if(beat>0 && t<.55){
        const decay=clamp(t/.55),size=beat===3?306:244;
        ctx.save();ctx.globalAlpha=1-smooth(decay);
        water(ctx,Math.min(11,6+Math.floor(decay*6)),vx-size+20,floor+12,size,size*.77);
        ctx.restore();
      }
    }
    ctx.restore();
    if(subtitles){
      ctx.textAlign='center';ctx.fillStyle='#101420c9';
      ctx.fillRect(w*.30,h-53,w*.40,49);
      ctx.fillStyle='#fff';ctx.font='italic 700 19px "Segoe UI",sans-serif';
      ctx.fillText(move.name,w/2,h-32);
      ctx.font='500 15px "Microsoft YaHei UI",sans-serif';ctx.fillText(clip.line,w/2,h-12);
    }
    ctx.restore();
  }
  window.AquaUltimates={drawOpener,drawScene,projectile};
})();
