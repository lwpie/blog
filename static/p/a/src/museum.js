(()=>{
  const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
  const museum=$('#museum'),canvas=$('#metal'), clock=sec=>'00:'+Math.floor(sec).toString().padStart(2,'0');
  const screenPortrait=matchMedia('(orientation:portrait), (max-width:695px) and (min-height:539px)');
  const lerp=(a,b,t)=>a+(b-a)*t;
  const speedList=[.25,.5,1,1.5,2];
  const chapters=['日蚀之下','琥珀之眼','鎏金羽翼','啮合的齿轮','晶光流转','光环中的骑手'];
  const subtitles=['Under the eclipse','The amber eye','Gilded plumage','In perfect mesh','Prismatic wheels','The return'];
  const label=(btn,text,title,icon)=>{
    btn.setAttribute('aria-label',text);
    btn.title=title;
    btn.querySelector('use').setAttribute('href','#'+icon);
  };
  function sync(s){
    museum.dataset.tone=s.lamp;
    museum.classList.toggle('playing',s.movie);
    all('[data-lamp]').forEach((b,i)=>b.setAttribute('aria-pressed',s.lamp===i));
    all('[data-view]').forEach((b,i)=>b.setAttribute('aria-pressed',s.view===i));
    $('#orbit').setAttribute('aria-pressed',s.orbit);
    all('[data-pause]').forEach(b=>label(b,s.running?'暂停':'播放',s.running?'暂停 (空格)':'播放 (空格)',s.running?'pause':'play'));
    $('#cadence').textContent=s.running?Math.round(s.speed*40):0;
    $('#speed').textContent=s.speed.toFixed(s.speed===.25?2:1)+'×';
    $('#act small').textContent='ACT   0'+(s.chapter+1)+'    /    06';
    $('#act h3').textContent=chapters[s.chapter];
    const nextName=s.chapter===chapters.length-1?'完成':'下一幕';
    $('#next span').textContent=nextName;$('#next').setAttribute('aria-label',nextName);
    $('#act em').textContent=subtitles[s.chapter];
    $('#scrub').value=s.elapsed;$('#fill').style.width=s.elapsed/27*100+'%';$('#time').textContent=clock(s.elapsed);
  }
  function fail(){
    const group=$('.fallback');
    group.hidden=false;
    group.innerHTML='<video muted playsinline loop controls poster="poster.webp"></video><p>当前环境无法渲染 3D，正在展示骑行片段。</p>';
    const video=group.querySelector('video');
    video.addEventListener('error',()=>{
      const still=document.createElement('img'); still.src=video.poster;still.alt='鎏金鹈鹕骑钻石自行车';
      video.replaceWith(still);
      group.querySelector('p').textContent='在支持 WebGL 的浏览器中打开即可查看交互模型。';
    });
    video.src='sample.webm';
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches)video.play().catch(()=>{});
  }
  try{
    const model=makePelican(canvas,THREE);
    const api=orbitGallery(canvas,model,{
      onChange:sync,
      layout(w,h,cineFocus,movie){
        if(screenPortrait.matches)return {cx:.5,cy:lerp(.55,.525,cineFocus),span:lerp(.97,1.054,cineFocus)};
        const narrow=innerHeight<500;
        const factor=Math.min(1,Math.max(0,(w/h-1.12)/.55));
        return {cx:lerp(lerp(.684,.668,factor),.5,cineFocus),cy:lerp(narrow?.54:.545,.51,cineFocus),span:lerp(narrow?1.193:lerp(1.23,1.109,factor),1.005,cineFocus)};
      },
      onTime(value){
        $('#scrub').value=value;$('#time').textContent=clock(value);$('#fill').style.width=value/27*100+'%';
      },
      afterFrame(cfg,model,close){
        const inspect=!api.state.movie&&close;
        if(museum.classList.contains('inspect')!==inspect)museum.classList.toggle('inspect',inspect);
        if($('#still').style.display!=='none')$('#still').style.display='none';
      }
    });
    api.cuts.slice(1,-1).forEach(t=>{
      let line=document.createElement('i');line.style.left=100*t/27+'%';$('.rail').appendChild(line);
    });
    const changeSpeed=()=>api.speed(speedList[(speedList.indexOf(api.state.speed)+1)%speedList.length]);
    function full(){
      if(document.fullscreenElement){document.exitFullscreen?.();return;}
      if(document.webkitFullscreenElement){document.webkitExitFullscreen?.();return;}
      if(museum.requestFullscreen) museum.requestFullscreen().catch(()=>{ $('#status').textContent='此窗口无法使用全屏'; });
      else museum.webkitRequestFullscreen?.();
    }
    if(!(document.fullscreenEnabled&&museum.requestFullscreen)&&!(document.webkitFullscreenEnabled&&museum.webkitRequestFullscreen))$('#fs').style.display='none';
    document.addEventListener('fullscreenchange',()=>{
      const text=document.fullscreenElement?'退出全屏':'全屏';
      label($('#fs'),text,text+' (F)',document.fullscreenElement?'mini':'expand');
    });
    all('[data-lamp]').forEach((b,i)=>b.onclick=()=>api.light(i));
    all('[data-view]').forEach((b,i)=>b.onclick=()=>api.select(i));
    all('[data-pause]').forEach(b=>b.onclick=api.play);
    $('#fs').onclick=full;
    $('#photo').onclick=api.photograph;
    $('#glb').onclick=()=>{
      const glb=pelicanGLB(model,api.state.lamp,api.state.speed);
      const link=document.createElement('a');
      const theme=['Eclipse','Aurora','Rose'][api.state.lamp];
      link.download='Pelican-'+theme+'.glb';
      link.href=URL.createObjectURL(glb);link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    };
    $('#orbit').onclick=api.switchOrbit;
    $('#speed').onclick=changeSpeed;
    $('#tour').onclick=()=>{api.startFilm();$('#next').focus({preventScroll:true});};
    $('#exit').onclick=()=>{api.endFilm();$('#tour').focus({preventScroll:true});};
    $('#next').onclick=()=>api.skip();
    $('#prev').onclick=()=>api.skip(-1);
    $('#scrub').oninput=e=>api.seek(+e.target.value);
    $('#plus').onclick=()=>api.handleZoom(.8);
    $('#minus').onclick=()=>api.handleZoom(1.25);
    $('#home').onclick=()=>api.select(0);
    addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.target.tagName==='INPUT'&&e.key!=='Escape')return;
      const k=e.key.toLowerCase(),s=api.state;
      if(k===' '&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&!s.movie)return;
      if(k===' ')api.play();
      else if(k==='escape')s.movie?api.endFilm():api.select(0);
      else if(k==='arrowright')s.movie?api.skip():api.nudge(.14,0);
      else if(k==='arrowleft')s.movie?api.skip(-1):api.nudge(-.14,0);
      else if(k==='arrowup')api.nudge(0,.079);
      else if(k==='arrowdown')api.nudge(0,-.079);
      else if(k==='='||k==='+')api.handleZoom(.85);
      else if(k==='-')api.handleZoom(1/.85);
      else if(k==='r')api.select(0);
      else if(k==='a')api.switchOrbit();
      else if(k==='s')api.photograph();
      else if(k==='f')full();
      else if(k==='l')api.light((s.lamp+1)%3);
      else if(k==='t')s.movie?api.endFilm():api.startFilm();
      else if(/^[1-5]$/.test(k))api.select(Number(k)-1);
      else return;
      e.preventDefault();
    });
  }catch(e){if(e.message!=='WebGL unavailable')console.error(e);fail();}
})();
