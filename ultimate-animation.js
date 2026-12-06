(() => {
  'use strict';
  const clamp = n => Math.max(0, Math.min(1,n));
  const mix = (a,b,t) => a+(b-a)*t;
  const smooth = t => t*t*(3-2*t);
  const directions = {
    koito:{line:'在星光下，再快一步。', recoil:22, finisher:18, finalLift:66,
      release:[20,21,22,23,24,25,19], lift:[0,8,3,17]},
    toru:{line:'听，潮水来了。', recoil:16, finisher:17, finalLift:24,
      release:[20,21,22,18,23,24,25,19], lift:[0,0,0,0]},
    madoka:{line:'看清楚，只有这一瞬。', recoil:12, finisher:17, finalLift:12,
      release:[20,21,18,22,23,24,25,19], lift:[0,0,0,0]},
    hinana:{line:'最后一拍，听好了。', recoil:18, finisher:17, finalLift:36,
      release:[20,18,21,22,23,24,25,19], lift:[0,12,65,0]}
  };
  const atlas = {};
  function loadAtlas(id) {
    if (atlas[id]) return atlas[id];
    const sheet=new Image();
    const file='assets/ultimate-'+id+'.webp';
    sheet.fetchPriority='low';
    sheet.src=window.AquaCelUrls?.[id] || (id==='toru'?file+'?v=14':file);
    return atlas[id]=sheet;
  }
  function prepare(id) {
    loadAtlas(id);
    loadAtlas('tide');
  }

  function paintCel(ctx,id,index,x,y,size) {
    const sheet=loadAtlas(id);
    if (!sheet.naturalWidth) return false;
    const [sx,sy,w,h,pivot,unit]=window.AquaCels[id][index];
    const scale=size*unit;
    ctx.drawImage(sheet,sx,sy,w,h,x-pivot*scale,y-h*scale,w*scale,h*scale);
    return true;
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
    return paintCel(ctx,fighter.data.id,index,0,0,size);
  }

  function water(ctx,index,x,y,w,h) {
    const sheet=loadAtlas('tide');
    if (!sheet.naturalWidth) return false;
    const [sx,sy,sw,sh]=window.AquaCels.tide[index];
    ctx.drawImage(sheet,sx,sy,sw,sh,x,y-h,w,h);
    return true;
  }

  function projectile(ctx,wave) {
    const t=clamp(wave.age/.38);
    ctx.shadowBlur=0;
    return water(ctx,Math.min(6,Math.floor(t*7)),-82,23,103,66);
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

  function contactRoot(id,index,size) {
    const frame=window.AquaCels[id][index];
    const reach=(frame[2]-frame[4])*frame[5]*size;
    return Math.min(-42,8-reach);
  }

  function drawScene(ctx,scene,{width:w,height:h,floor},subtitles) {
    const {owner,target,ownerY=0,targetY=0,face,age,move}=scene;
    const id=owner.data.id,other=target.data.id,clip=directions[id];
    const {index:beat,t}=segment(age,move.sequence);
    const ownerSize=window.AquaAnimation.size(id),targetSize=window.AquaAnimation.size(other);
    const origin=(owner.x-target.x)*face;
    // Coordinates are local to the point of impact, at the arena's original scale.
    const minX=(face>0?44-target.x:target.x-(w-44));
    const maxX=(face>0?w-44-target.x:target.x-44);
    const ranged=id==='toru';
    const contact=ranged ? [0,6,12,18,0].map(step=>origin+Math.min(step,Math.max(0,-46-origin))) :
      [origin,...[9,14,clip.finisher].map(cel=>contactRoot(id,cel,ownerSize)),origin];
    const travel=smooth(beat===3?t:clamp((t-.30)/.70));
    const x=Math.max(minX,Math.min(maxX,mix(contact[beat],contact[beat+1],travel)));
    const approach=smooth(clamp(age/.28));
    const poseLift=mix(clip.lift[beat],clip.lift[(beat+1)%4],travel);
    const up=ownerY*(1-approach)+poseLift;
    const jump=id==='hinana'&&beat===2?44*Math.sin(Math.PI*t):0;
    const vx=Math.min(maxX,clip.recoil*Math.sin(Math.PI*t));
    const lift=targetY*(1-approach)+(beat===3?clip.finalLift*Math.sin(Math.PI*clamp(t/.83)):
      id==='hinana'?poseLift*.55:7*Math.sin(Math.PI*clamp(t/.58)));
    const reactions=[[28,28,27,26,26],[28,29,28,27,27],[29,30,29,28,27],[29,30,30,31,31]];
    const recoilFrame=reactions[beat][Math.min(4,Math.floor(t*5))];
    const cel=actionCel(clip,beat,t);
    ctx.save();
    ctx.translate(target.x,0);
    ctx.scale(face,1);
    const groundShadow=(px,amount)=>{
      ctx.fillStyle='#09081d9e';ctx.beginPath();
      ctx.ellipse(px,floor+3,Math.max(26,57-amount*.10),Math.max(3,9-amount*.027),0,0,Math.PI*2);ctx.fill();
    };
    groundShadow(x,up+jump);groundShadow(vx,lift);
    if (!paintCel(ctx,other,recoilFrame,vx,floor-lift,targetSize)) {
      drawFallback(ctx,target,vx,floor-lift,-1,age,true);
    }
    if (!paintCel(ctx,id,cel,x,floor-up-jump,ownerSize)) {
      drawFallback(ctx,owner,x,floor-up-jump,1,age,false);
    }
    if(ranged) {
      // Send a new crest to the point of contact. Dissipate the prior crest
      // using the remaining splash drawings on the following beat.
      if(beat<3 && t>.42){
        const surge=clamp((t-.42)/.58),size=98+surge*(beat===2?116:85);
        const tip=mix(Math.min(x+70,-14),20,smooth(surge));
        water(ctx,Math.min(6,Math.floor(surge*7)),tip-size,floor+12,size,size*.77);
      }
      if(beat>0 && t<.55){
        const decay=clamp(t/.55),size=beat===3?214:183;
        ctx.save();ctx.globalAlpha=1-smooth(decay);
        water(ctx,Math.min(11,6+Math.floor(decay*6)),vx-size+20,floor+12,size,size*.77);
        ctx.restore();
      }
    }
    ctx.restore();
    if(subtitles){
      ctx.save();
      ctx.textAlign='center';ctx.fillStyle='#101420c9';
      ctx.fillRect(w*.30,h-53,w*.40,49);
      ctx.fillStyle='#fff';ctx.font='italic 700 19px "Segoe UI",sans-serif';
      ctx.fillText(move.name,w/2,h-32);
      ctx.font='500 15px "Microsoft YaHei UI",sans-serif';ctx.fillText(clip.line,w/2,h-12);
      ctx.restore();
    }
  }
  function drawFallback(ctx,fighter,x,y,facing,age,hit) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(facing,1);
    window.AquaAnimation.draw(ctx,{...fighter,attack:null,stun:hit?.25:0},{time:age*1000,facing});
    ctx.restore();
  }

  window.AquaUltimates={drawOpener,drawScene,prepare,projectile};
})();
