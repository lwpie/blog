/* Shared motion controller. Camera settings specify a framing height at the
   focal point. Hand control, the directed sequence and presets use one rig. */
function orbitGallery(canvas,model,options={}){
  const {cos,sin,min,max,exp,PI,abs}=Math,TAU=2*PI;
  const clamp=(x,a=0,b=1)=>max(a,min(b,x)), lerp=(a,b,t)=>a+(b-a)*t;
  const soften=t=>t*t*(3-2*t),wrap=x=>Math.atan2(sin(x),cos(x));
  const names=['全景','侧影','羽翼','传动','晶轮'];
  const presets=[
    [.526,.091,.055,2.194,0,6.11],
    [.0,.038,.064,2.17,0,5.86],
    [-.21,.267,-.415,2.579,.25,2.485],
    [.323,.094,-.168,.84,.181,1.932],
    [.848,.215,.895,.852,.061,2.197]
  ];
  const chapters=[
    ['日蚀之下','Under the eclipse'],
    ['琥珀之眼','The amber eye'],
    ['鎏金羽翼','Gilded plumage'],
    ['啮合的齿轮','In perfect mesh'],
    ['晶光流转','Prismatic wheels'],
    ['光环中的骑手','The return']
  ];
  // Seconds, yaw, elevation, gaze (x,y,z), vertical field span.
  const keys=[
    [0,.755,.115,.07,2.225,0,6.15],
    [3.7,.186,.056,.08,2.234,0,5.694],
    [6.7,.525,.132,.799,3.636,.071,2.219],
    [8.25,.785,.113,.79,3.717,.047,1.962],
    [11.55,-.123,.206,-.403,2.671,.282,2.481],
    [12.79,-.458,.207,-.484,2.548,.349,2.134],
    [15.9,.089,.116,-.397,.904,.195,1.711],
    [17.65,.48,.165,-.133,.796,.161,1.953],
    [20.32,.922,.197,.67,.852,.04,2.31],
    [22.3,1.032,.124,.844,.886,.038,2.501],
    [25.25,.762,.098,.09,2.166,0,6.152],
    [27,.755,.115,.07,2.225,0,6.15]
  ];
  const cuts=[0,4.74,9.36,14.01,18.88,23.48,27];
  function track(t) {
    let i=0;while(i<keys.length-2&&keys[i+1][0]<t)i++;
    const a=keys[i],b=keys[i+1],p=keys[max(0,i-1)],q=keys[min(keys.length-1,i+2)];
    const len=b[0]-a[0],u=clamp((t-a[0])/len);
    return a.slice(1).map((v,k)=>{
      const j=k+1,w=b[j];
      const m0=i&&((w-v)*(v-p[j])>0)?(w-p[j])*len/(b[0]-p[0])*.79:0;
      const m1=(q[j]-w)*(w-v)>0?(q[j]-v)*len/(q[0]-a[0])*.79:0;
      return lerp(v,w,soften(u))+u*(1-u)*((1-u)*m0-u*m1);
    });
  }
  const prefers=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const state={lamp:0,view:0,orbit:false,movie:false,running:!prefers,speed:1,chapter:0,elapsed:0};
  let aim=presets[0].slice(),pose=aim.slice(),t=0,phase=.82,weights=[1,0,0],cine=0,
    drift=0,centering=0,last=0,req=0,redraw=true,drag=false,spin=0,tilt=0,
    W=0,H=0,quality=1,limit=0,inview=true,manual=false,pausedMotion=false;
  const points=new Map();
  let beforeTour=null;
  const notify=(save=true)=>{redraw=true;options.onChange?.(state,save);start();};
  function select(index){
    if(state.movie)endFilm(false);
    state.view=index;state.orbit=false;spin=tilt=0;drift=0;manual=false;
    aim=presets[index].slice();notify();
  }
  function light(i){state.lamp=i;notify();}
  function play(){state.running=!state.running;notify();}
  function switchOrbit(){
    if(state.movie)endFilm(false);
    state.orbit=!state.orbit;manual=true;spin=tilt=0;
    if(state.orbit){state.running=true;aim[0]=pose[0];}
    notify();
  }
  function speed(s){state.speed=clamp(s,.2,3);notify();}
  function startFilm(){
    if(state.movie)return;
    beforeTour={...state,aim:aim.slice(),manual};
    Object.assign(state,{movie:true,chapter:0,elapsed:0,orbit:false,running:true});
    manual=false;spin=tilt=0;notify(false);
  }
  function endFilm(save=true){
    if(!state.movie)return;
    const {aim:a,manual:m,...prev}=beforeTour;
    aim=a;manual=m;Object.assign(state,prev,{lamp:state.lamp});
    if(save)notify(false);
  }
  function chapterAt(t){
    let index=0;
    while(index+1<cuts.length-1&&t>=cuts[index+1])index++;
    return index;
  }
  function isClose(){return state.view>=2||manual&&aim[5]<4.23;}
  function seek(x){
    if(!state.movie)return;
    const lastTime=state.elapsed;
    state.elapsed=clamp(x,0,cuts[cuts.length-1]-.001);
    const jump=state.elapsed-lastTime;
    t+=jump;phase+=jump*TAU*(40/60)*state.speed;
    state.chapter=chapterAt(state.elapsed);notify(false);
  }
  function skip(j=1){
    const i=state.chapter+j;
    if(i>=chapters.length)endFilm();
    else seek([0,6.95,11.68,15.89,20.75,25.14][Math.max(0,i)]);
  }
  function disengage(){
    if(state.movie)endFilm(false);
    if(!manual||state.orbit)aim=pose.slice();
    manual=true;spin=tilt=0;state.orbit=false;notify(false);
  }
  function zoom(by){aim[5]=clamp(aim[5]*by,.92,10.4);notify(false);}
  function handleZoom(by){disengage();zoom(by);}
  function nudge(dx,dy){disengage();aim[0]+=dx;aim[1]=clamp(aim[1]+dy,-.235,1.24);notify(false);}
  function pan(dx,dy){
    const a=aim[0],b=aim[1];
    aim[2]=clamp(aim[2]-dx*cos(a)-dy*sin(a)*sin(b),-1.84,1.86);
    aim[3]=clamp(aim[3]+dy*cos(b),.16,4.21);
    aim[4]=clamp(aim[4]+dx*sin(a)-dy*cos(a)*sin(b),-.71,.71);
  }
  function center(){
    const [a,b]=[...points.values()];
    if(!b)return {...a,d:0};
    return {x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,d:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0&&e.button!==2)return;
    canvas.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    drag=true;canvas.classList.add('is-dragging');disengage();
  });
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId))return;
    const old=center();
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const now=center(),dx=now.x-old.x,dy=now.y-old.y;
    if(points.size>=2&&now.d>5&&old.d>5)zoom(old.d/now.d);
    if(e.buttons===2||points.size===2||e.shiftKey)pan(dx*pose[5]/H,dy*pose[5]/H);
    else{
      const a=3.85/min(W,H);spin=clamp(-dx*a*31,-2.4,2.4);tilt=clamp(dy*a*22,-1,1);
      aim[0]-=dx*a;aim[1]=clamp(aim[1]+dy*a,-.235,1.24);
    }
    redraw=true;start();
  });
  function release(e){
    if(!points.has(e.pointerId))return;
    points.delete(e.pointerId);drag=points.size!==0;
    if(!drag){canvas.classList.remove('is-dragging');notify();}
  }
  for(const key of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(key,release);
  canvas.addEventListener('wheel',e=>{
    if(options.inline&&!e.ctrlKey&&!e.shiftKey)return;
    e.preventDefault();handleZoom(exp(clamp(e.deltaY*(e.deltaMode?.04:.00136),-.34,.34)));
  },{passive:false});
  canvas.addEventListener('dblclick',()=>select(0));
  function resize(){
    const box=canvas.getBoundingClientRect();
    W=Math.round(box.width);H=Math.round(box.height);
    const ratio=min(2.5,max(1.3125,devicePixelRatio),Math.sqrt(3190000/max(1,W*H)));
    limit=ratio;quality=min(limit,max(.52,Math.sqrt(targetPixels/max(1,W*H))));
    redraw=true;start();
  }
  function config(p,center,film,q,time,lamp,w=W,h=H){
    const layout=options.layout?.(w,h,center,film)||{cx:.5,cy:.523,span:1};
    const [yaw,pitch,x,y,z,sz]=p;
    let scaling=(layout.span||1);
    const aspect=w/h;
    if(aspect<.974)scaling*=1+(.874/max(.46,aspect)-1)*clamp((.977-aspect)/.2)*clamp((sz-2.88)/2.34);
    if(aspect<1.36){
      const detail=soften(clamp((4.07-sz)/1.41));
      scaling*=1+clamp((1.36-aspect)*.51,0,.413)*detail;
    }
    return {yaw,pitch,x,y,z,size:sz*scaling,cx:layout.cx,cy:layout.cy,q,time,lamp};
  }
  let budget=0,frames=0,lowCost=0,curConfig,settled=false,targetPixels=3190000;
  function tick(stamp) {
    req=0;if(pausedMotion||!inview||document.hidden||!W||!H)return;
    const elapsed=last?(stamp-last)*.001:.01667;
    const dt=clamp(elapsed,.001,.135);last=stamp;
    const run=state.running&&!pausedMotion;
    if(run){
      t+=dt;
      phase+=dt*TAU*(40/60)*state.speed;
      if(state.movie){
        state.elapsed+=dt;
        if(state.elapsed>=cuts[cuts.length-1])endFilm();
        else{
          const i=chapterAt(state.elapsed);
          if(i!==state.chapter){state.chapter=i;notify(false);}
          options.onTime?.(state.elapsed,state.chapter,cuts);
        }
      }else if(state.orbit){
        aim[0]+=dt*.3927;
      }else if(!manual&&state.view===0)drift+=dt;
    }
    if(!drag){
      spin*=exp(-dt*8.5);tilt*=exp(-dt*9.4);
      aim[0]+=spin*dt;aim[1]=clamp(aim[1]+tilt*dt,-.235,1.24);
    }
    let residual=abs(spin)+abs(tilt);
    const damp=(a,b,rate)=>{
      const x=lerp(a,b,1-exp(-rate*dt));residual+=abs(b-x);return x;
    };
    cine=damp(cine,+state.movie,4.9);
    centering=damp(centering,+(state.movie||isClose()),4.8);
    const target=state.movie?track(state.elapsed):aim.slice();
    if(state.movie&&W/H<1.16){
      // Reserve room for the long bill as the camera passes the eye.
      const portrait=soften(clamp((1.16-W/H)/.56));
      const nearHead=soften(clamp((target[3]-2.80)/.53));
      target[2]=lerp(target[2],.872,nearHead*portrait);
      target[5]*=1+.23*portrait*nearHead;
    }
    if(!state.movie&&!state.orbit&&!manual&&state.view===0)target[0]+=.122*sin(drift*.398);
    if(state.orbit&&state.view>1){
      // The gaze stays attached to the chosen part during a full turn.
      target[4]=aim[4]*cos(aim[0]-presets[state.view][0]);
    }
    const rate=prefers&&!state.movie?50:drag?29:state.movie?7.2:manual?13:5.65;
    target.forEach((x,i)=>{
      const desired=i===0?pose[i]+wrap(x-pose[i]):x;
      pose[i]=damp(pose[i],desired,rate);
    });
    weights=weights.map((z,i)=>damp(z,+(i===state.lamp),6.9));
    const active=run||state.orbit&&state.running||residual>.00039||drag;
    if(active||redraw||!settled){
      // Maintain detail when idle. Reduce pixel cost if an integrated GPU
      // misses frames continuously rather than dropping simulation time.
      if(run&&elapsed<1.2){
        budget+=min(elapsed,.35);frames++;
        if(frames>=12||frames>=6&&budget>.52){
          const mean=budget/frames;
          lowCost=mean<.021?lowCost+1:0;
          if(mean>.043){
            const base=Math.max(260000,Math.min(505000,W*H*.66));
            targetPixels=Math.max(base,W*H*quality*quality*clamp(.027/mean,.44,.82));
            quality=min(limit,max(.52,Math.sqrt(targetPixels/(W*H))));
          }
          if(lowCost>=7&&quality<limit){
            quality=min(limit,quality*1.12);targetPixels=quality*quality*W*H;lowCost=0;
          }
          frames=0;budget=0;
        }
      }
      curConfig=config(pose,centering,cine,phase,t,weights);
      model.resize(W,H,active?quality:limit);
      model.draw(curConfig);redraw=false;settled=!active;
      options.afterFrame?.(curConfig,model,isClose());
    }
    if(active)start();else last=0;
  }
  function start(){if(!req&&inview&&!pausedMotion&&!document.hidden)req=requestAnimationFrame(tick);}
  function watch(){last=0;redraw=true;start();}
  document.addEventListener('visibilitychange',watch);
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  const visible=new IntersectionObserver(entries=>{inview=entries[0].isIntersecting;if(inview)watch();});
  visible.observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pausedMotion=true;});
  canvas.addEventListener('webglcontextrestored',()=>{pausedMotion=false;resize();});
  function photograph(){
    if(!curConfig)return;
    const ratio=min(3200/W,2700/H,3.25,Math.sqrt(4950000/(W*H)));
    model.resize(W,H,ratio);
    const photo={...curConfig,cx:.5,cy:isClose()?.51:.532};
    if(W>H&&!isClose())photo.size*=.917;
    model.draw(photo);
    canvas.toBlob(blob=>{
      if(!blob)return;
      const link=document.createElement('a'); link.download='Pelican-'+names[state.view]+'.png';
      link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    });
    redraw=true;start();
  }
  function restore(cfg={}){
    if([0,1,2].includes(cfg.lamp))state.lamp=cfg.lamp;
    if([0,1,2,3,4].includes(cfg.view)){state.view=cfg.view;aim=presets[cfg.view].slice();manual=false;}
    if(typeof cfg.running==='boolean')state.running=cfg.running;
    if(typeof cfg.orbit==='boolean')state.orbit=cfg.orbit;
    if(Number.isFinite(cfg.speed))state.speed=clamp(cfg.speed,.2,3);
    if(Array.isArray(cfg.pose)&&cfg.pose.length===6&&cfg.pose.every(Number.isFinite)){
      manual=true;aim=cfg.pose.slice();
    }
    pose=aim.slice();centering=+(isClose());
    weights=[0,1,2].map(i=>+(i===state.lamp));notify(false);
  }
  function snapshot(){
    const {lamp,view,speed,orbit,running}=state;
    return {lamp,view,speed,orbit,running,pose:manual?aim.slice():null};
  }
  resize();notify(false);
  return {state,names,chapters,cuts,select,light,play,switchOrbit,speed,startFilm,endFilm,seek,skip,nudge,handleZoom,photograph,track,config,restore,snapshot};
}
