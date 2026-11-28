// Kemet AI trip planner widget. Talks to the trip-chat Edge Function, which reads live prices from the database.
(function(){
  if(document.getElementById("kb-fab")||!window.APP_CONFIG)return;
  var C=window.APP_CONFIG,hist=[],busy=false;
  var T={en:{t:"Trip planner",s:"Ask about prices, places and plans",ph:"Ask about Egypt trips...",send:"Send",hi:"Hi! I can plan your trip and quote live prices for hotels, cars, guides and tours. What are you looking for?",err:"The assistant is unavailable right now. Please try again.",open:"Open trip planner",close:"Close"},
         ar:{t:"مخطط الرحلات",s:"اسأل عن الأسعار والأماكن والخطط",ph:"اسأل عن رحلاتك في مصر...",send:"إرسال",hi:"مرحباً! أستطيع تخطيط رحلتك وإعطاءك الأسعار الحالية للفنادق والسيارات والمرشدين والجولات. ماذا تبحث عنه؟",err:"المساعد غير متاح حالياً. حاول مرة أخرى.",open:"افتح مخطط الرحلات",close:"إغلاق"}};
  function L(){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?"ar":"en"}
  function tx(k){return T[L()][k]}
  var css=document.createElement("style");css.textContent=
  "#kb-fab{position:fixed;inset-block-end:20px;inset-inline-end:20px;z-index:9990;width:58px;height:58px;border-radius:50%;border:0;cursor:pointer;background:linear-gradient(135deg,#e8c773,#c9a24b);color:#2a1d04;box-shadow:0 10px 28px rgba(16,25,43,.35);display:flex;align-items:center;justify-content:center;transition:transform .25s}#kb-fab:hover{transform:scale(1.06)}#kb-fab svg{width:28px;height:28px}"+
  "#kb-p{position:fixed;inset-block-end:90px;inset-inline-end:20px;z-index:9991;width:380px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 110px);background:#fffaf0;border-radius:18px;box-shadow:0 20px 60px rgba(16,25,43,.4);display:none;flex-direction:column;overflow:hidden;font-family:inherit;color:#10192b}#kb-p.on{display:flex}"+
  "#kb-p .h{background:#10192b;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px}#kb-p .h b{display:block;font-size:1rem}#kb-p .h small{opacity:.7;font-size:.78rem}#kb-p .h button{margin-inline-start:auto;background:none;border:0;color:#fff;font-size:1.5rem;cursor:pointer;line-height:1}"+
  "#kb-m{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}#kb-m div{max-width:86%;padding:10px 13px;border-radius:14px;font-size:.92rem;line-height:1.5;white-space:pre-wrap;word-wrap:break-word}#kb-m .b{background:#fff;border:1px solid rgba(16,25,43,.1);align-self:flex-start}#kb-m .u{background:#126f8c;color:#fff;align-self:flex-end}#kb-m a{color:#126f8c;font-weight:600}#kb-m .u a{color:#fff}"+
  "#kb-f{display:flex;gap:8px;padding:10px;border-top:1px solid rgba(16,25,43,.1);background:#fff}#kb-f input{flex:1;min-width:0;border:1px solid rgba(16,25,43,.2);border-radius:999px;padding:11px 14px;font:inherit;font-size:16px;background:#fff}#kb-f button{border:0;border-radius:999px;padding:0 18px;font:inherit;font-weight:600;background:#10192b;color:#fff;cursor:pointer}#kb-f button:disabled{opacity:.5}"+
  "@media(max-width:900px){#kb-fab{inset-block-end:84px;inset-inline-end:14px;width:52px;height:52px}#kb-p{inset-block-end:146px;max-height:calc(100vh - 160px)}}@media(max-width:520px){#kb-p{inset-inline:8px;width:auto;max-width:none}}";
  document.head.appendChild(css);
  var fab=document.createElement("button");fab.id="kb-fab";fab.setAttribute("aria-label",tx("open"));
  fab.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.4A8 8 0 1 1 21 12z"/><path d="M9 11h6M9 14h4"/></svg>';
  var p=document.createElement("div");p.id="kb-p";p.setAttribute("role","dialog");
  p.innerHTML='<div class="h"><div><b></b><small></small></div><button type="button"></button></div><div id="kb-m"></div><form id="kb-f"><input maxlength="500" autocomplete="off"><button></button></form>';
  document.body.appendChild(p);document.body.appendChild(fab);
  var m=p.querySelector("#kb-m"),inp=p.querySelector("input"),sendB=p.querySelector("#kb-f button");
  function lab(){p.querySelector("b").textContent=tx("t");p.querySelector("small").textContent=tx("s");inp.placeholder=tx("ph");sendB.textContent=tx("send");p.querySelector(".h button").textContent="\u00d7";p.querySelector(".h button").setAttribute("aria-label",tx("close"));fab.setAttribute("aria-label",tx("open"));p.dir=L()==="ar"?"rtl":"ltr"}
  function esc(s){return s.replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
  function fmt(s){s=esc(s).replace(/per_night/g,L()==="ar"?"لليلة":"per night").replace(/per_day/g,L()==="ar"?"لليوم":"per day").replace(/per_person/g,L()==="ar"?"للشخص":"per person");s=s.replace(/\*\*(.+?)\*\*/g,"<b>$1</b>");
    s=s.replace(/\[([^\]]*)\]\(((?:listing\.html\?id=)[0-9a-f-]+)\)/g,'<a href="$2">$1</a>');
    s=s.replace(/\[?(listing\.html\?id=[0-9a-f-]{36})\]?/g,function(a,u){return '<a href="'+u+'">'+(L()==="ar"?"عرض الخدمة":"View listing")+'</a>'});return s}
  function add(c,h){var d=document.createElement("div");d.className=c;d.innerHTML=h;m.appendChild(d);m.scrollTop=m.scrollHeight;return d}
  function open(){lab();p.classList.add("on");if(!m.children.length)add("b",esc(tx("hi")));setTimeout(function(){inp.focus()},50)}
  // draggable bubble: pointer events (touch + mouse), position remembered, kept inside the screen
  var PK="kb-pos",drag=null,moved=false;
  function clamp(x,y){var w=fab.offsetWidth,h=fab.offsetHeight;return [Math.max(4,Math.min(innerWidth-w-4,x)),Math.max(4,Math.min(innerHeight-h-4,y))]}
  function place(x,y){var c=clamp(x,y);fab.style.insetInlineEnd="auto";fab.style.insetBlockEnd="auto";fab.style.left=c[0]+"px";fab.style.top=c[1]+"px";return c}
  function restore(){try{var v=JSON.parse(localStorage.getItem(PK)||"null");if(v&&typeof v.x==="number")place(v.x*innerWidth,v.y*innerHeight)}catch(e){}}
  fab.style.touchAction="none";fab.style.userSelect="none";fab.style.webkitUserSelect="none";
  fab.addEventListener("pointerdown",function(e){var r=fab.getBoundingClientRect();drag={dx:e.clientX-r.left,dy:e.clientY-r.top,sx:e.clientX,sy:e.clientY};moved=false;try{fab.setPointerCapture(e.pointerId)}catch(x){}});
  fab.addEventListener("pointermove",function(e){if(!drag)return;if(!moved&&Math.abs(e.clientX-drag.sx)+Math.abs(e.clientY-drag.sy)<6)return;moved=true;e.preventDefault();place(e.clientX-drag.dx,e.clientY-drag.dy)});
  function end(){if(!drag)return;drag=null;if(moved){var r=fab.getBoundingClientRect();localStorage.setItem(PK,JSON.stringify({x:r.left/innerWidth,y:r.top/innerHeight}))}}
  fab.addEventListener("pointerup",end);fab.addEventListener("pointercancel",end);
  window.addEventListener("resize",restore);restore();
  fab.onclick=function(){if(moved){moved=false;return}p.classList.contains("on")?p.classList.remove("on"):open()};
  p.querySelector(".h button").onclick=function(){p.classList.remove("on")};
  p.querySelector("#kb-f").onsubmit=function(e){e.preventDefault();var q=inp.value.trim();if(!q||busy)return;inp.value="";
    add("u",esc(q));hist.push({role:"user",text:q});busy=true;sendB.disabled=true;var w=add("b","…");
    fetch(C.SUPABASE_URL+"/functions/v1/trip-chat",{method:"POST",headers:{"Content-Type":"application/json",apikey:C.SUPABASE_ANON_KEY,Authorization:"Bearer "+C.SUPABASE_ANON_KEY},body:JSON.stringify({messages:hist,lang:L()})})
    .then(function(r){return r.json()}).then(function(j){var a=j.text||tx("err");hist.push({role:"bot",text:a});w.innerHTML=fmt(a)})
    .catch(function(){w.textContent=tx("err")}).then(function(){busy=false;sendB.disabled=false;m.scrollTop=m.scrollHeight})};
  window.addEventListener("storage",lab);new MutationObserver(lab).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});lab();

  // voice assistant: joins a LiveKit room (token from the voice-token Edge Function) where the Kemet voice agent answers with live prices
  var VT={en:{v:"Talk to the voice assistant",c:"Connecting...",l:"Listening... tap to stop",e:"Voice is unavailable right now. Please try again or use the chat.",m:"Please allow the microphone to talk."},
          ar:{v:"تحدث مع المساعد الصوتي",c:"جارٍ الاتصال...",l:"أستمع إليك... اضغط للإيقاف",e:"الصوت غير متاح حالياً. حاول مرة أخرى أو استخدم الدردشة.",m:"يرجى السماح باستخدام الميكروفون."}};
  var vs=document.createElement("style");vs.textContent="#kb-v{margin-inline-start:auto;width:34px;height:34px;border-radius:50%;border:0;cursor:pointer;background:rgba(255,255,255,.14);color:#fff;display:flex;align-items:center;justify-content:center;flex:none}#kb-v svg{width:18px;height:18px}#kb-v.on{background:#d33;animation:kbpulse 1.4s infinite}#kb-v.wait{opacity:.6}@keyframes kbpulse{50%{box-shadow:0 0 0 7px rgba(211,51,51,.25)}}";document.head.appendChild(vs);
  var vb=document.createElement("button");vb.id="kb-v";vb.type="button";
  vb.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>';
  var hd=p.querySelector(".h");hd.insertBefore(vb,hd.querySelector("button"));
  var room=null,audioEls=[];
  function vt(k){return VT[L()][k]}
  function vlab(){vb.title=vb.getAttribute("aria-label")=vt("v");vb.setAttribute("aria-label",vt("v"))}
  function stopV(){if(room){try{room.disconnect()}catch(e){}room=null}audioEls.forEach(function(a){a.remove()});audioEls=[];vb.classList.remove("on","wait");vlab()}
  function loadLK(){return new Promise(function(ok,no){if(window.LivekitClient)return ok();var s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/livekit-client@2/dist/livekit-client.umd.js";s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
  vb.onclick=function(){
    if(room||vb.classList.contains("wait")){stopV();return}
    vb.classList.add("wait");vb.title=vt("c");var w=add("b",esc(vt("c")));
    loadLK().then(function(){return fetch(C.SUPABASE_URL+"/functions/v1/voice-token",{method:"POST",headers:{"Content-Type":"application/json",apikey:C.SUPABASE_ANON_KEY,Authorization:"Bearer "+C.SUPABASE_ANON_KEY},body:"{}"}).then(function(r){return r.json()})})
    .then(function(j){if(!j.token)throw 0;var LK=window.LivekitClient;room=new LK.Room({adaptiveStream:true});
      room.on(LK.RoomEvent.TrackSubscribed,function(t){if(t.kind==="audio"){var a=t.attach();document.body.appendChild(a);audioEls.push(a)}});
      room.on(LK.RoomEvent.Disconnected,function(){stopV()});
      return room.connect(j.url,j.token).then(function(){return room.localParticipant.setMicrophoneEnabled(true)}).catch(function(e){var denied=e&&/permission|denied|NotAllowed/i.test(String(e.name||e));throw denied?"mic":0})})
    .then(function(){vb.classList.remove("wait");vb.classList.add("on");w.textContent=vt("l")})
    .catch(function(e){stopV();w.textContent=e==="mic"?vt("m"):vt("e")})};
  window.addEventListener("pagehide",stopV);vlab();
})();
