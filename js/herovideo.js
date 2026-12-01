// Scroll-driven hero film. The video is paused and its time follows the scroll position.
// Falls back to the still poster for reduced motion, data saver, no video support or a failed load.
(function(){
  var root=document.querySelector(".hv");if(!root)return;
  var v=root.querySelector(".hv-vid"),scenes=[].slice.call(root.querySelectorAll(".hv-s")),bar=root.querySelector(".hv-prog i");
  var conn=navigator.connection||{};
  var off=matchMedia("(prefers-reduced-motion: reduce)").matches||conn.saveData||/2g/.test(conn.effectiveType||"")||!v||!v.canPlayType||!v.canPlayType("video/mp4");
  if(off){return}
  var ready=false,cur=0,tgt=0,raf=0,dur=22.375,seeking=false,last=0;
  // constant mapping: scroll progress -> video time, one fixed speed for the whole film
  function vt(p){return p*(dur-.05)}
  function clamp(x){return Math.max(0,Math.min(1,x))}
  function progress(){var r=root.querySelector(".hv-track").getBoundingClientRect(),m=r.height-innerHeight;return m>0?clamp(-r.top/m):0}
  function paintScenes(t){
    scenes.forEach(function(s){var a=+s.dataset.a,b=+s.dataset.b,f=.55;var o=clamp((t-a)/f+(a<=0?1:0))*clamp((b-t)/f);if(b>=dur-.01)o=clamp((t-a)/f);
      s.style.opacity=o.toFixed(3);s.style.transform="translateY("+((1-o)*(t<(a+b)/2?28:-28)).toFixed(1)+"px)";s.style.visibility=o<.01?"hidden":"visible";s.style.pointerEvents=o>.6?"auto":"none"})}
  function tick(now){
    var dt=Math.min(.1,Math.max(.001,((now||last+16)-last)/1000));last=now||last+16;
    var p=progress();tgt=vt(p);
    cur+=(tgt-cur)*(1-Math.exp(-dt/.16));if(Math.abs(tgt-cur)<.006)cur=tgt;
    if(ready&&!seeking&&Math.abs(v.currentTime-cur)>.02){seeking=true;try{v.currentTime=cur}catch(e){seeking=false}}
    paintScenes(cur);if(bar)bar.style.height=(p*100)+"%";
    raf=requestAnimationFrame(tick)}
  function start(){if(raf)return;root.classList.add("hv-on");raf=requestAnimationFrame(tick)}
  function load(){
    v.src=v.dataset.src;v.load();
    v.addEventListener("loadedmetadata",function(){dur=v.duration||dur});
    v.addEventListener("loadeddata",function(){ready=true;v.pause();root.classList.add("hv-ready")},{once:true});
    v.addEventListener("seeked",function(){seeking=false});
    v.addEventListener("error",function(){cancelAnimationFrame(raf);raf=0;root.classList.remove("hv-on")});
  }
  window.__hvJump=function(){var p=progress();cur=tgt=vt(p);if(ready)v.currentTime=cur;paintScenes(cur)};window.__hvReady=function(){return ready};
  start();
  var go=function(){load()};
  if("requestIdleCallback" in window)requestIdleCallback(go,{timeout:1500});else setTimeout(go,300);
  document.addEventListener("visibilitychange",function(){if(document.hidden){cancelAnimationFrame(raf);raf=0}else start()});
})();
