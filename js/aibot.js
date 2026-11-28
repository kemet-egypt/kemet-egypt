// Kemet AI trip planner widget. Talks to the trip-chat Edge Function, which reads live prices from the database.
(function(){
  if(document.getElementById("kb-fab")||!window.APP_CONFIG)return;
  var C=window.APP_CONFIG,hist=[],busy=false;
  var T={en:{t:"Trip planner",s:"Ask about prices, places and plans",ph:"Ask about Egypt trips...",send:"Send",hi:"Hi! I can plan your trip and quote live prices for hotels, cars, guides and tours. What are you looking for?",err:"The assistant is unavailable right now. Please try again.",open:"Open trip planner",close:"Close",nw:"New chat",hs:"Chat history",cam:"Take or upload a photo of a place",none:"No saved chats yet. Sign in to keep your chats.",ph2:"Photo sent",pay:"Pay now",bk:"My bookings",bc:"Booking confirmed. Complete your payment.",tot:"Total",untitled:"Chat"},
         ar:{t:"مخطط الرحلات",s:"اسأل عن الأسعار والأماكن والخطط",ph:"اسأل عن رحلاتك في مصر...",send:"إرسال",hi:"مرحباً! أستطيع تخطيط رحلتك وإعطاءك الأسعار الحالية للفنادق والسيارات والمرشدين والجولات. ماذا تبحث عنه؟",err:"المساعد غير متاح حالياً. حاول مرة أخرى.",open:"افتح مخطط الرحلات",close:"إغلاق",nw:"محادثة جديدة",hs:"سجل المحادثات",cam:"التقط أو ارفع صورة لمكان",none:"لا توجد محادثات محفوظة. سجّل الدخول لحفظ محادثاتك.",ph2:"تم إرسال صورة",pay:"ادفع الآن",bk:"حجوزاتي",bc:"تم تأكيد الحجز. أكمل الدفع.",tot:"الإجمالي",untitled:"محادثة"}};
  function L(){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?"ar":"en"}
  function tx(k){return T[L()][k]}
  var css=document.createElement("style");css.textContent=
  "#kb-fab{position:fixed;inset-block-end:20px;inset-inline-end:20px;z-index:9990;width:58px;height:58px;border-radius:50%;border:0;cursor:pointer;background:linear-gradient(135deg,#e8c773,#c9a24b);color:#2a1d04;box-shadow:0 10px 28px rgba(16,25,43,.35);display:flex;align-items:center;justify-content:center;transition:transform .25s}#kb-fab:hover{transform:scale(1.06)}#kb-fab svg{width:28px;height:28px}"+
  "#kb-p{position:fixed;inset-block-end:90px;inset-inline-end:20px;z-index:9991;width:380px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 110px);background:#fffaf0;border-radius:18px;box-shadow:0 20px 60px rgba(16,25,43,.4);display:none;flex-direction:column;overflow:hidden;font-family:inherit;color:#10192b}#kb-p.on{display:flex}"+
  "#kb-p .h{background:#10192b;color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px}#kb-p .h b{display:block;font-size:1rem}#kb-p .h small{opacity:.7;font-size:.78rem}#kb-p .h button{margin-inline-start:auto;background:none;border:0;color:#fff;font-size:1.5rem;cursor:pointer;line-height:1}"+
  "#kb-m{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}#kb-m div{max-width:86%;padding:10px 13px;border-radius:14px;font-size:.92rem;line-height:1.5;white-space:pre-wrap;word-wrap:break-word}#kb-m .b{background:#fff;border:1px solid rgba(16,25,43,.1);align-self:flex-start}#kb-m .u{background:#126f8c;color:#fff;align-self:flex-end}#kb-m a{color:#126f8c;font-weight:600}#kb-m .u a{color:#fff}"+
  "#kb-f{display:flex;gap:8px;padding:10px;border-top:1px solid rgba(16,25,43,.1);background:#fff}#kb-f input{flex:1;min-width:0;border:1px solid rgba(16,25,43,.2);border-radius:999px;padding:11px 14px;font:inherit;font-size:16px;background:#fff}#kb-f button{border:0;border-radius:999px;padding:0 18px;font:inherit;font-weight:600;background:#10192b;color:#fff;cursor:pointer}#kb-f button:disabled{opacity:.5}"+
  "@media(max-width:900px){#kb-fab{inset-block-end:84px;inset-inline-end:14px;width:52px;height:52px}#kb-p{inset-block-end:146px;max-height:calc(100vh - 160px)}}@media(max-width:520px){#kb-p{inset-inline:8px;width:auto;max-width:none;inset-block-start:calc(var(--kb-t,0px) + 8px);inset-block-end:auto;height:calc(var(--kb-h,100dvh) - 16px);max-height:none}}";
  css.textContent+="#kb-p .h button{margin-inline-start:0}#kb-p .h #kb-hist{margin-inline-start:auto}#kb-p .h #kb-hist,#kb-p .h #kb-new{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.14);font-size:1rem;display:flex;align-items:center;justify-content:center;flex:none}#kb-p .h #kb-hist svg,#kb-p .h #kb-new svg{width:17px;height:17px}#kb-f #kb-cam,#kb-f #kb-v{flex:none;width:42px;height:42px;padding:0;margin:0;border-radius:50%;background:#f3ead2;color:#10192b;display:flex;align-items:center;justify-content:center}#kb-f #kb-cam svg,#kb-f #kb-v svg{width:20px;height:20px}#kb-f #kb-v.on{background:#d33;color:#fff;animation:kbpulse 1.4s infinite}#kb-f #kb-send{flex:none;min-height:42px}#kb-f{align-items:center}#kb-hl{display:none;max-height:55%;overflow:auto;background:#fff;border-bottom:1px solid rgba(16,25,43,.1)}#kb-hl.on{display:block}#kb-hl button{display:block;width:100%;text-align:start;background:none;border:0;border-bottom:1px solid rgba(16,25,43,.06);padding:11px 14px;font:inherit;font-size:.9rem;cursor:pointer;color:#10192b}#kb-hl button small{display:block;opacity:.6;font-size:.74rem}#kb-hl p{padding:14px;margin:0;font-size:.88rem;opacity:.7}#kb-m .card{background:#eaf6ee;border:1px solid #2e8b57;align-self:stretch;max-width:100%}#kb-m .card b{display:block;margin-bottom:4px}#kb-m .card a.pay{display:inline-block;margin:8px 8px 0 0;padding:10px 18px;border-radius:999px;background:#10192b;color:#fff;text-decoration:none;font-weight:600}#kb-m .card a.alt{background:#fff;color:#10192b;border:1px solid rgba(16,25,43,.3)}#kb-m img.ph{max-width:100%;border-radius:10px;display:block}";document.head.appendChild(css);
  var fab=document.createElement("button");fab.id="kb-fab";fab.setAttribute("aria-label",tx("open"));
  fab.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.4A8 8 0 1 1 21 12z"/><path d="M9 11h6M9 14h4"/></svg>';
  var p=document.createElement("div");p.id="kb-p";p.setAttribute("role","dialog");
  p.innerHTML='<div class="h"><div><b></b><small></small></div><button type="button" id="kb-hist"></button><button type="button" id="kb-new"></button><button type="button" id="kb-x"></button></div><div id="kb-hl"></div><div id="kb-m"></div><form id="kb-f"><button type="button" id="kb-cam"></button><input maxlength="500" autocomplete="off"><button type="button" id="kb-v"></button><button id="kb-send"></button></form><input type="file" id="kb-file" accept="image/*" capture="environment" hidden>';
  document.body.appendChild(p);document.body.appendChild(fab);
  var m=p.querySelector("#kb-m"),inp=p.querySelector("input"),sendB=p.querySelector("#kb-send");
  function lab(){p.querySelector("b").textContent=tx("t");p.querySelector("small").textContent=tx("s");inp.placeholder=tx("ph");sendB.textContent=tx("send");p.querySelector("#kb-x").textContent="\u00d7";p.querySelector("#kb-x").setAttribute("aria-label",tx("close"));p.querySelector("#kb-new").title=tx("nw");p.querySelector("#kb-hist").title=tx("hs");p.querySelector("#kb-cam").title=tx("cam");fab.setAttribute("aria-label",tx("open"));p.dir=L()==="ar"?"rtl":"ltr"}
  function esc(s){return s.replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
  function fmt(s){s=esc(s).replace(/per_night/g,L()==="ar"?"لليلة":"per night").replace(/per_day/g,L()==="ar"?"لليوم":"per day").replace(/per_booking/g,L()==="ar"?"للحجز":"per booking").replace(/per_person/g,L()==="ar"?"للشخص":"per person");s=s.replace(/\*\*(.+?)\*\*/g,"<b>$1</b>");
    s=s.replace(/&lt;a href=&quot;(listing\.html\?id=[0-9a-f-]{36})&quot;&gt;(.*?)&lt;\/a&gt;/g,"[$2]($1)");
    s=s.replace(/\[([^\]]*)\]\(((?:listing\.html\?id=)[0-9a-f-]+)\)/g,'<a href="$2">$1</a>');
    s=s.replace(/\[?(?<![="])(listing\.html\?id=[0-9a-f-]{36})\]?/g,function(a,u){return '<a href="'+u+'">'+(L()==="ar"?"عرض الخدمة":"View listing")+'</a>'});return s}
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
  p.querySelector("#kb-x").onclick=function(){p.classList.remove("on")};
  // ---- account, saved chats, photo, booking
  var sid=null,CK="kemet_chat_v1";
  function persist(){try{if(hist.length)localStorage.setItem(CK,JSON.stringify({h:hist,sid:sid,t:Date.now()}));else localStorage.removeItem(CK)}catch(e){}}
  function session(){return (typeof sb!=="undefined"&&sb)?sb.auth.getSession().then(function(r){return r.data&&r.data.session}).catch(function(){return null}):Promise.resolve(null)}
  function headers(se){return {"Content-Type":"application/json",apikey:C.SUPABASE_ANON_KEY,Authorization:"Bearer "+((se&&se.access_token)||C.SUPABASE_ANON_KEY)}}
  function save(se){persist();if(!se||!hist.length)return Promise.resolve();var title=(hist.find(function(h){return h.role==="user"})||{text:tx("untitled")}).text.slice(0,60);var row={messages:hist,title:title,updated_at:new Date().toISOString()};
    if(sid)return sb.from("chat_sessions").update(row).eq("id",sid).then(function(){});
    row.user_id=se.user.id;return sb.from("chat_sessions").insert(row).select("id").single().then(function(r){if(r.data){sid=r.data.id;persist()}})}
  var sq=Promise.resolve();function saveQ(se){sq=sq.then(function(){return save(se)}).catch(function(){});return sq}
  function render(list){m.innerHTML="";list.forEach(function(h){if(h.role==="user")add("u",esc(h.text));else if(h.card)card(h.card);else add("b",fmt(h.text))})}
  function card(b){var d=add("b card","");d.innerHTML="<b>"+esc(tx("bc"))+"</b>"+esc((b.invoice_no||"")+" · "+tx("tot")+": $"+Number(b.total_usd).toFixed(2))+'<br><a class="pay" href="invoice.html?id='+esc(b.order_id)+'">'+esc(tx("pay"))+'</a><a class="pay alt" href="account.html">'+esc(tx("bk"))+"</a>"}
  function newChat(){hist=[];sid=null;persist();m.innerHTML="";add("b",esc(tx("hi")));hl.classList.remove("on")}
  var hl=p.querySelector("#kb-hl");
  p.querySelector("#kb-new").onclick=newChat;
  p.querySelector("#kb-hist").onclick=function(){if(hl.classList.toggle("on")===false)return;hl.innerHTML="<p>…</p>";
    session().then(function(se){if(!se){hl.innerHTML="<p>"+esc(tx("none"))+"</p>";return}
      return sb.from("chat_sessions").select("id,title,updated_at").order("updated_at",{ascending:false}).limit(30).then(function(r){var rows=r.data||[];if(!rows.length){hl.innerHTML="<p>"+esc(tx("none"))+"</p>";return}
        hl.innerHTML="";rows.forEach(function(x){var bt=document.createElement("button");bt.innerHTML=esc(x.title)+"<small>"+esc(new Date(x.updated_at).toLocaleString())+"</small>";
          bt.onclick=function(){sb.from("chat_sessions").select("messages").eq("id",x.id).single().then(function(q){hist=q.data.messages||[];sid=x.id;persist();render(hist);hl.classList.remove("on")})};hl.appendChild(bt)})})})};
  // restore the chat: instantly from this device, then reconcile with the saved copy in the account
  try{var lc=JSON.parse(localStorage.getItem(CK)||"null");if(lc&&lc.h&&lc.h.length){hist=lc.h;sid=lc.sid||null;render(hist)}}catch(e){}
  function syncAccount(tries){session().then(function(se){if(!se){if(tries<3&&typeof sb!=="undefined"&&sb)setTimeout(function(){syncAccount(tries+1)},1500);return}
    return sb.from("chat_sessions").select("id,messages,updated_at").order("updated_at",{ascending:false}).limit(1).then(function(r){var x=r.data&&r.data[0];
      var lt=0;try{lt=(JSON.parse(localStorage.getItem(CK)||"{}")).t||0}catch(e){}
      if(x&&x.messages&&x.messages.length&&(!hist.length||(!sid&&false)||(sid===x.id&&new Date(x.updated_at).getTime()>lt)||(!hist.length))){hist=x.messages;sid=x.id;persist();render(hist)}
      else if(x&&!hist.length){}
      else if(hist.length&&!sid){saveQ(se)}})})}
  syncAccount(0);
  function ask(q,image,shown){if(busy)return;busy=true;sendB.disabled=true;
    add("u",shown);hist.push({role:"user",text:q});persist();session().then(saveQ);var w=add("b","…");
    session().then(function(se){return fetch(C.SUPABASE_URL+"/functions/v1/trip-chat",{method:"POST",headers:headers(se),body:JSON.stringify({messages:hist.map(function(h){return {role:h.role,text:h.text}}),lang:L(),image:image||""})}).then(function(r){return r.json()}).then(function(j){var a=j.text||tx("err");hist.push({role:"bot",text:a});w.innerHTML=fmt(a);if(j.booking){hist.push({role:"bot",text:tx("bc")+" "+(j.booking.invoice_no||""),card:j.booking});card(j.booking)}return saveQ(se)})})
    .catch(function(){w.textContent=tx("err")}).then(function(){busy=false;sendB.disabled=false;m.scrollTop=m.scrollHeight})}
  p.querySelector("#kb-f").onsubmit=function(e){e.preventDefault();var q=inp.value.trim();if(!q)return;inp.value="";ask(q,"",esc(q))};
  var camB=p.querySelector("#kb-cam"),fileI=p.querySelector("#kb-file");
  camB.onclick=function(){fileI.click()};
  fileI.onchange=function(){var f=fileI.files&&fileI.files[0];fileI.value="";if(!f)return;var img=new Image(),u=URL.createObjectURL(f);
    img.onload=function(){var k=Math.min(1,1024/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);
      var data=c.toDataURL("image/jpeg",.8),q=inp.value.trim();inp.value="";ask((q?q+" ":"")+"["+tx("ph2")+"]",data,'<img class="ph" alt="" src="'+data+'">'+(q?esc(q):""))};
    img.onerror=function(){URL.revokeObjectURL(u)};img.src=u};
  window.addEventListener("storage",lab);new MutationObserver(lab).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});lab();

  // voice assistant: joins a LiveKit room (token from the voice-token Edge Function) where the Kemet voice agent answers with live prices
  var VT={en:{v:"Talk to the voice assistant",c:"Connecting...",l:"Listening... tap to stop",e:"Voice is unavailable right now. Please try again or use the chat.",m:"Please allow the microphone to talk."},
          ar:{v:"تحدث مع المساعد الصوتي",c:"جارٍ الاتصال...",l:"أستمع إليك... اضغط للإيقاف",e:"الصوت غير متاح حالياً. حاول مرة أخرى أو استخدم الدردشة.",m:"يرجى السماح باستخدام الميكروفون."}};
  var vs=document.createElement("style");vs.textContent="#kb-v{margin-inline-start:auto;width:34px;height:34px;border-radius:50%;border:0;cursor:pointer;background:rgba(255,255,255,.14);color:#fff;display:flex;align-items:center;justify-content:center;flex:none}#kb-v svg{width:18px;height:18px}#kb-v.on{background:#d33;animation:kbpulse 1.4s infinite}#kb-v.wait{opacity:.6}@keyframes kbpulse{50%{box-shadow:0 0 0 7px rgba(211,51,51,.25)}}";document.head.appendChild(vs);
  var vb=p.querySelector("#kb-v");
  vb.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>';
  p.querySelector("#kb-hist").innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';p.querySelector("#kb-new").innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';p.querySelector("#kb-cam").innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  var room=null,audioEls=[];
  function vt(k){return VT[L()][k]}
  function vlab(){vb.title=vt("v");vb.setAttribute("aria-label",vt("v"))}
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

;(function(){var r=document.documentElement,v=window.visualViewport;function f(){var h=v?v.height:innerHeight,t=v?v.offsetTop:0;r.style.setProperty("--kb-h",h+"px");r.style.setProperty("--kb-t",t+"px")}f();if(v){v.addEventListener("resize",f);v.addEventListener("scroll",f)}addEventListener("resize",f);addEventListener("orientationchange",f)})();
