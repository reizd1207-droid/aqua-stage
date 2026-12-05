(() => {
  'use strict';

  const TAU=Math.PI*2;
  const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
  const easing=n=>n*n*(3-2*n);
  const blend=(a,b,t)=>a+(b-a)*t;
  const palettes={
    koito:{dark:'#1e1240',mid:'#7541ba',light:'#e6c8ff',ink:'#9e77ff',caption:'流光碎步'},
    toru:{dark:'#072944',mid:'#175e91',light:'#bcffff',ink:'#5cdfff',caption:'蓝夜三重潮'},
    madoka:{dark:'#32152c',mid:'#87335a',light:'#ffd5e8',ink:'#ff84b5',caption:'碎镜裁决'},
    hinana:{dark:'#472117',mid:'#ae4d27',light:'#fff0b5',ink:'#ffad58',caption:'盛夏返场'}
  };
  // [seconds, pose, horizontal offset, foot lift, tilt, scale].
  const clips={
    koito:[[0,'crouch',-11,0,.07,.95],[.06,'step',4,-4,-.14,.98],[.11,'j2',17,-6,-.16,1.04],
      [.18,'j3',7,-5,-.05,1],[.27,'j2',19,-13,-.17,1.03],[.38,'jump',10,-24,-.25,1],
      [.46,'l2',24,-14,-.35,1.05],[.56,'l3',11,-6,-.19,1],[.75,'step',0,0,0,1],[.89,'idle',0,0,0,1]],
    toru:[[0,'idle',-7,0,.05,1],[.08,'k1',-16,0,.14,.97],[.17,'k2',19,-2,-.10,1.02],
      [.28,'crouch',-8,0,.11,.95],[.39,'l2',16,-2,-.09,1.02],[.53,'k1',-21,-4,.14,1],
      [.63,'k2',31,-7,-.17,1.05],[.78,'k3',17,0,-.06,1],[1.14,'idle',0,0,0,1]],
    madoka:[[0,'standGuard',-4,0,.06,1],[.15,'standGuard',-12,0,.09,1],
      [.29,'j1',1,-3,-.06,.99],[.34,'j2',18,-4,-.12,1.03],[.45,'k1',-6,-9,.10,1.02],
      [.53,'k2',24,-3,-.17,1.02],[.63,'step',-5,-4,.05,1],[.72,'k2',27,-5,-.19,1.05],
      [.84,'k3',12,0,-.06,1],[1.07,'idle',0,0,0,1]],
    hinana:[[0,'idle',-8,0,.06,1],[.11,'crouch',-14,0,.12,.92],[.19,'l1',4,-9,-.06,1.02],
      [.25,'l2',25,-1,-.16,1.05],[.34,'step',-5,-6,.07,1],[.45,'j2',23,-12,-.18,1.03],
      [.53,'k1',-8,-28,.12,1.02],[.65,'k2',30,0,-.22,1.08],
      [.79,'crouch',9,0,-.10,.91],[.97,'step',2,0,0,1],[1.16,'idle',0,0,0,1]]
  };

  function pose(id,active) {
    const clip=clips[id];
    const next=clip.findIndex(frame=>frame[0]>active.age);
    const a=clip[next<0?clip.length-1:Math.max(0,next-1)],b=next<0?a:clip[next];
    const t=a===b?0:easing(clamp((active.age-a[0])/(b[0]-a[0])));
    return {name:a[1],shift:blend(a[2],b[2],t),foot:blend(a[3],b[3],t),
      tilt:blend(a[4],b[4],t),stretch:blend(a[5],b[5],t)};
  }

  function oval(ctx,x,y,rx,ry,rotation=0,from=0,to=TAU) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,rotation,from,to);ctx.stroke();
  }
  function star(ctx,x,y,r) {
    ctx.beginPath();
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4, radius=i%2?r*.3:r;
      const px=x+radius*Math.cos(a),py=y+radius*Math.sin(a);
      if (i) ctx.lineTo(px,py); else ctx.moveTo(px,py);
    }
    ctx.closePath();ctx.stroke();
  }
  function facet(ctx,x,y,w,h,rotation=0) {
    ctx.save();
    ctx.translate(x,y);ctx.rotate(rotation);
    ctx.beginPath();ctx.moveTo(-w,0);ctx.lineTo(0,-h);ctx.lineTo(w,0);ctx.lineTo(0,h);
    ctx.closePath();ctx.stroke();ctx.restore();
  }
  function band(ctx,x,y,width,height) {
    ctx.beginPath();ctx.moveTo(x-width*.70,y+height*.43);
    ctx.bezierCurveTo(x-width*.3,y+height*.60,x-width*.01,y-height*1.04,x+width*.45,y-height*.51);
    ctx.quadraticCurveTo(x+width*.65,y-height*.45,x+width*.52,y+height*.06);
    ctx.bezierCurveTo(x+width*.17,y-height*.60,x-width*.10,y+height*.64,x-width*.70,y+height*.43);
    ctx.stroke();
  }

  function signature(ctx,id,t,scale) {
    ctx.save();ctx.scale(scale,scale);
    const pulse=t*TAU;
    switch (id) {
      case 'koito':
        for(let i=0;i<11;i++) {
          const a=pulse*.36+i*1.93,r=28+i*10;
          const x=Math.cos(a)*r+46,y=Math.sin(a)*r*.66-9;
          if (i%3===0) star(ctx,x,y,8+i*.65);
          else oval(ctx,x,y,4+i*.52,3+i*.50);
        }
        oval(ctx,13,15,115,19,-.20,.22,Math.PI*1.89);
        break;
      case 'toru':
        for(let i=0;i<5;i++) band(ctx,i*21-34,(i-2)*25+Math.sin(pulse+i*.6)*12,160+i*28,60+i*8);
        break;
      case 'madoka':
        for(let i=0;i<7;i++) {
          const a=i*TAU/7-pulse*.10,r=32+i*16;
          facet(ctx,Math.cos(a)*r,Math.sin(a)*r*.86,16+(i%3)*11,38+(i%2)*17,a*.57);
        }
        facet(ctx,5,-3,68,101,-.22+t*.3);
        break;
      case 'hinana':
        oval(ctx,6,4,81,77,0,.1,TAU-.3);
        oval(ctx,6,4,66,62,.07,0,TAU);
        for(let i=0;i<13;i++) {
          const a=i*TAU/13+t*.47,r=91+i%3*8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);
          ctx.lineTo(Math.cos(a)*(r+42+(i%3)*8),Math.sin(a)*(r+42+(i%3)*8));ctx.stroke();
        }
        break;
    }
    ctx.restore();
  }

  function cinematic(ctx,scene,portrait,width,height,floor) {
    const {owner,age,duration,kind,move}=scene;
    const id=owner.data.id,palette=palettes[id],t=clamp(age/duration);
    const intro=kind==='intro';
    const visibility=clamp(t*12)*clamp((1-t)*(intro?6:4));
    ctx.save();
    if (!intro) {
      const x=scene.target.x,y=floor-scene.target.y-105;
      ctx.fillStyle=palette.dark;ctx.globalAlpha=.54*visibility;ctx.fillRect(0,0,width,height);
      ctx.translate(x,y);ctx.scale(scene.face,1);
      ctx.globalAlpha=visibility;ctx.strokeStyle=palette.light;ctx.shadowColor=palette.ink;ctx.shadowBlur=21;
      ctx.lineWidth=4.4;
      signature(ctx,id,t,1.15+t*.95);
      ctx.restore();return;
    }
    const fade=ctx.createLinearGradient(0,0,width,height*.8);
    fade.addColorStop(0,palette.dark);fade.addColorStop(.56,palette.mid);fade.addColorStop(1,palette.dark);
    ctx.globalAlpha=visibility*.91;ctx.fillStyle=fade;ctx.fillRect(0,0,width,height);
    const face=owner.attack?.face ?? owner.face;
    const figure=face===1?width*.27:width*.73;
    const title=face===1?width*.57:width*.10;
    ctx.globalAlpha=visibility*.68;
    ctx.strokeStyle=palette.ink;
    ctx.lineWidth=2;
    for(let i=0;i<23;i++) {
      const x=((i*137+t*170)%width);
      ctx.beginPath();ctx.moveTo(x+100,0);ctx.lineTo(x-120,height);ctx.stroke();
    }
    ctx.save();ctx.translate(figure,height*.50);ctx.strokeStyle=palette.light;ctx.lineWidth=2.5;
    signature(ctx,id,t,1.95+t*.38);ctx.restore();
    if (portrait?.naturalHeight) {
      const zoom=1.04+easing(t)*.14, portraitHeight=height*1.30*zoom;
      const portraitWidth=portrait.naturalWidth/portrait.naturalHeight*portraitHeight;
      const drift=face*(1-easing(clamp(t*3)))*126;
      ctx.save();
      ctx.beginPath();ctx.moveTo(figure-155,0);ctx.lineTo(figure+212,0);
      ctx.lineTo(figure+130,height);ctx.lineTo(figure-237,height);ctx.closePath();ctx.clip();
      ctx.globalAlpha=visibility*.98;ctx.shadowColor=palette.ink;ctx.shadowBlur=18;
      ctx.drawImage(portrait,figure-portraitWidth/2-drift,-height*.05,portraitWidth,portraitHeight);
      ctx.restore();
    }
    const bandY=height*.62;
    ctx.globalAlpha=visibility*.93;
    ctx.fillStyle=palette.dark;
    ctx.beginPath();ctx.moveTo(title-26,bandY-92);ctx.lineTo(title+width*.42,bandY-92);
    ctx.lineTo(title+width*.39,bandY+64);ctx.lineTo(title-66,bandY+64);ctx.closePath();ctx.fill();
    ctx.strokeStyle=palette.light;ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle=palette.light;
    ctx.font='800 23px "Segoe UI", sans-serif';ctx.fillText(`三气必杀 · ${palette.caption}`,title,bandY-47);
    ctx.font='italic 900 58px "Segoe UI", sans-serif';ctx.fillText(move.name,title,bandY+17,width*.38);
    ctx.globalAlpha=visibility;ctx.fillStyle='#070913';
    ctx.fillRect(0,0,width,22+t*8);ctx.fillRect(0,height-22-t*8,width,22+t*8);
    ctx.restore();
  }

  function aura(ctx,fighter,foot,face) {
    const {age,move}=fighter.attack;
    const nearest=Math.min(...move.steps.map(step=>Math.abs(step.at-age)));
    const intensity=1-clamp(nearest/.20);
    const id=fighter.data.id,palette=palettes[id];
    ctx.save();ctx.translate(fighter.x+face*60,foot-105);ctx.scale(face,1);
    ctx.globalAlpha=.21+intensity*.64;ctx.strokeStyle=palette.light;ctx.lineWidth=2.8;
    ctx.shadowColor=palette.ink;ctx.shadowBlur=16;
    signature(ctx,id,age/move.duration,.56+intensity*.30);
    ctx.restore();
  }
  function projectile(ctx,wave) {
    const palette=palettes.toru;
    const height=wave.hit.low?18:wave.hit.overhead?76:43;
    ctx.save();
    ctx.shadowColor=palette.ink;ctx.shadowBlur=18;
    ctx.strokeStyle=palette.ink;ctx.lineWidth=7;
    band(ctx,0,0,141,height);
    ctx.strokeStyle=palette.light;ctx.lineWidth=2.6;
    band(ctx,10,-5,126,height*.85);
    star(ctx,31,-height*.35,8);
    ctx.restore();
  }
  function impact(ctx,effect,t) {
    const palette=palettes[effect.id];
    ctx.save();ctx.translate(effect.x,effect.y);ctx.scale(effect.face,1);
    ctx.strokeStyle=palette.light;ctx.shadowColor=palette.ink;ctx.shadowBlur=14;
    ctx.lineWidth=2.8;ctx.globalAlpha=(1-t)*(1-t);
    signature(ctx,effect.id,t,.48+t*.95);
    ctx.restore();
  }
  const animation={pose,cinematic,aura,projectile,impact};
  if (typeof module==='object' && module.exports) module.exports=animation;
  else window.AquaUltimates=animation;
})();
