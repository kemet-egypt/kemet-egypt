// ---- shared: booking chat, report dialog, notifications
function kcEsc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
var KC_TIMER=null;
function kcClose(){if(window.kcStop)kcStop();if(KC_TIMER){clearInterval(KC_TIMER);KC_TIMER=null}var o=document.getElementById("kc-ov");if(o)o.remove()}
function kcOverlay(html,cls){
  kcClose();var o=document.createElement("div");o.id="kc-ov";o.className="kc-ov";
  o.innerHTML='<div class="kc-box '+(cls||"")+'" role="dialog" aria-modal="true">'+html+'</div>';
  o.addEventListener("click",function(e){if(e.target===o)kcClose()});
  document.body.appendChild(o);return o;
}
var KC_CH=null,KC_LANGS={ar:"العربية",en:"English",fr:"Français",de:"Deutsch",es:"Español",it:"Italiano",ru:"Русский",zh:"中文",ja:"日本語",ko:"한국어",tr:"Türkçe",pt:"Português",nl:"Nederlands",pl:"Polski",hi:"हिन्दी",uk:"Українська",sv:"Svenska",el:"Ελληνικά",he:"עברית",fa:"فارسی",id:"Indonesia",cs:"Čeština",ro:"Română"};
function kcLang(){var l=localStorage.getItem("chat_lang")||(typeof LANG!=="undefined"?LANG:"en");l=String(l).toLowerCase().split("-")[0];return KC_LANGS[l]?l:"en"}
function kcStop(){if(KC_CH&&window.sb){try{sb.removeChannel(KC_CH)}catch(e){}}KC_CH=null}
async function kcOpenChat(bookingId,title){
  if(!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  var lang=kcLang(),tr={},busy={},fail=0,shown={};
  const opts=Object.keys(KC_LANGS).map(function(k){return '<option value="'+k+'"'+(k===lang?" selected":"")+'>'+kcEsc(KC_LANGS[k])+'</option>'}).join("");
  kcOverlay('<div class="kc-h"><div><b>'+kcEsc(title||t("ch_title"))+'</b><small>'+kcEsc(t("ch_sub"))+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div>'+
    '<label class="kc-lg"><span>'+kcEsc(t("ch_lang"))+'</span><select id="kc-lang" aria-label="'+kcEsc(t("ch_lang"))+'">'+opts+'</select></label>'+
    '<div id="kc-list" class="kc-list"></div><form id="kc-form" class="kc-f"><input id="kc-in" maxlength="2000" autocomplete="off" placeholder="'+kcEsc(t("ch_ph"))+'"><button class="kc-send">'+kcEsc(t("ch_send"))+'</button></form>',"kc-chat");
  var data=[];
  async function fetchTr(m){
    if(busy[m.id]||fail>=3)return;busy[m.id]=1;
    try{
      const s=(await sb.auth.getSession()).data.session;
      const r=await fetch(APP_CONFIG.SUPABASE_URL+"/functions/v1/translate-message",{method:"POST",headers:{"Content-Type":"application/json",apikey:APP_CONFIG.SUPABASE_ANON_KEY,Authorization:"Bearer "+s.access_token},body:JSON.stringify({message_id:m.id,lang:lang})});
      const j=await r.json();if(r.ok&&j.text){tr[m.id]=j.text;fail=0}else fail++;
    }catch(e){fail++}
    delete busy[m.id];render();
  }
  function render(){
    const l=document.getElementById("kc-list");if(!l)return;
    if(!data.length){l.innerHTML='<p class="hint">'+kcEsc(t("ch_empty"))+'</p>';return}
    const atEnd=l.scrollHeight-l.scrollTop-l.clientHeight<60;
    var pending=0;
    l.innerHTML=data.map(function(m){
      const mine=m.sender_id===user.id,tt=tr[m.id],time=kcEsc(m.created_at.slice(11,16));
      if(mine)return '<div class="kc-m me"><span dir="auto">'+kcEsc(m.body)+'</span><small>'+time+(m.read_at?' ✓✓':' ✓')+'</small></div>';
      const same=tt&&tt.trim()===m.body.trim();
      if(!tt){pending++;return '<div class="kc-m th"><span dir="auto">'+kcEsc(m.body)+'</span><small>'+time+' · '+kcEsc(fail>=3?t("ch_unavail"):t("ch_translating"))+'</small></div>'}
      return '<div class="kc-m th"><span dir="auto">'+kcEsc(tt)+'</span>'+(same?'':'<a href="#" class="kc-orig" data-id="'+kcEsc(m.id)+'">'+kcEsc(shown[m.id]?t("ch_hide"):t("ch_show"))+'</a>'+(shown[m.id]?'<span class="kc-o" dir="auto">'+kcEsc(m.body)+'</span>':''))+'<small>'+time+'</small></div>';
    }).join("");
    l.querySelectorAll(".kc-orig").forEach(function(a){a.onclick=function(e){e.preventDefault();var i=a.getAttribute("data-id");shown[i]=!shown[i];render()}});
    if(atEnd)l.scrollTop=l.scrollHeight;
  }
  async function load(){
    const {data:d,error}=await sb.from("messages").select("id,sender_id,body,created_at,read_at").eq("booking_id",bookingId).order("created_at");
    const l=document.getElementById("kc-list");if(!l)return;
    if(error){l.innerHTML='<p class="hint">'+kcEsc(error.message)+'</p>';return}
    data=d;
    const ids=d.filter(function(m){return m.sender_id!==user.id}).map(function(m){return m.id});
    if(ids.length){
      const {data:tt}=await sb.from("message_translations").select("message_id,body").eq("lang",lang).in("message_id",ids);
      (tt||[]).forEach(function(x){tr[x.message_id]=x.body});
    }
    render();
    d.forEach(function(m){if(m.sender_id!==user.id&&!tr[m.id])fetchTr(m)});
    if(d.some(function(m){return m.sender_id!==user.id&&!m.read_at}))sb.rpc("mark_chat_read",{b:bookingId}).then(function(){if(window.kcBadges)kcBadges()});
  }
  document.getElementById("kc-lang").onchange=function(e){
    lang=e.target.value;tr={};fail=0;localStorage.setItem("chat_lang",lang);
    sb.from("profiles").update({chat_lang:lang}).eq("id",user.id).then(function(){});
    load();
  };
  document.getElementById("kc-form").onsubmit=async function(e){
    e.preventDefault();const i=document.getElementById("kc-in"),v=i.value.trim();if(!v)return;
    i.value="";
    const {error}=await sb.from("messages").insert({booking_id:bookingId,sender_id:user.id,body:v});
    if(error){alert(error.message);return}
    await load();const l=document.getElementById("kc-list");l.scrollTop=l.scrollHeight;
  };
  await load();const l0=document.getElementById("kc-list");if(l0)l0.scrollTop=l0.scrollHeight;
  kcStop();
  try{KC_CH=sb.channel("kc-"+bookingId).on("postgres_changes",{event:"*",schema:"public",table:"messages",filter:"booking_id=eq."+bookingId},load).on("postgres_changes",{event:"INSERT",schema:"public",table:"message_translations"},load).subscribe()}catch(e){}
  KC_TIMER=setInterval(load,10000);
}
// unread badges on every chat button: <button data-kcb="BOOKING_ID">
async function kcBadges(){
  if(!window.sb)return;
  const {data}=await sb.rpc("chat_unread");if(!data)return;
  var m={};data.forEach(function(r){m[r.booking_id]=Number(r.n)});
  document.querySelectorAll("[data-kcb]").forEach(function(b){
    var n=m[b.getAttribute("data-kcb")]||0,s=b.querySelector(".kc-badge");
    if(!n){if(s)s.remove();return}
    if(!s){s=document.createElement("span");s.className="kc-badge";b.appendChild(s)}
    s.textContent=n>9?"9+":n;
  });
}
setInterval(function(){if(document.querySelector("[data-kcb]"))kcBadges()},30000);
// ---- live location: partner shares from the phone browser, tourist watches on an OpenStreetMap map
var KC_SHARE={};
function kcLeaflet(){
  return new Promise(function(res){
    if(window.L)return res();
    var c=document.createElement("link");c.rel="stylesheet";c.href="vendor/leaflet/leaflet.css";document.head.appendChild(c);
    var s=document.createElement("script");s.src="vendor/leaflet/leaflet.js";s.onload=res;document.head.appendChild(s);
  });
}
function kcKm(a,b,c,d){var R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2),y=Math.sin((d-b)*r/2),h=x*x+Math.cos(a*r)*Math.cos(c*r)*y*y;return 2*R*Math.asin(Math.sqrt(h))}
function kcPill(){
  var p=document.getElementById("kc-pill"),ids=Object.keys(KC_SHARE);
  if(!ids.length){if(p)p.remove();return}
  if(!p){p=document.createElement("div");p.id="kc-pill";p.className="kc-pill";document.body.appendChild(p)}
  p.innerHTML='<span class="dot"></span><span>'+kcEsc(t("tk_sharing"))+'</span><button class="btn sm alt" id="kc-pill-stop">'+kcEsc(t("tk_stop"))+'</button>';
  document.getElementById("kc-pill-stop").onclick=function(){ids.forEach(kcStopShare)};
}
async function kcStartShare(b){
  if(!navigator.geolocation){alert(t("tk_nogeo"));return false}
  var last=0;
  KC_SHARE[b]={id:navigator.geolocation.watchPosition(function(p){
    var n=Date.now();if(n-last<5000)return;last=n;
    sb.rpc("share_location",{b:b,p_lat:p.coords.latitude,p_lng:p.coords.longitude,p_acc:p.coords.accuracy,p_speed:p.coords.speed,p_head:p.coords.heading}).then(function(r){if(r.error){kcStopShare(b);alert(r.error.message)}});
  },function(e){kcStopShare(b);alert(e.code===1?t("tk_denied"):t("tk_geoerr"))},{enableHighAccuracy:true,maximumAge:5000,timeout:20000})};
  try{if(navigator.wakeLock){KC_SHARE[b].wl=await navigator.wakeLock.request("screen");document.addEventListener("visibilitychange",kcRelock)}}catch(e){}
  kcPill();return true;
}
function kcRelock(){var ids=Object.keys(KC_SHARE);if(document.visibilityState==="visible"&&ids.length&&navigator.wakeLock){navigator.wakeLock.request("screen").then(function(w){KC_SHARE[ids[0]]&&(KC_SHARE[ids[0]].wl=w)}).catch(function(){})}}
async function kcStopShare(b){
  var s=KC_SHARE[b];if(s){navigator.geolocation.clearWatch(s.id);try{s.wl&&s.wl.release()}catch(e){}delete KC_SHARE[b]}
  await sb.rpc("stop_sharing",{b:b});kcPill();
  var el=document.getElementById("kc-trk-st");if(el)kcTrackRefresh();
}
var kcTrackRefresh=function(){};
async function kcOpenTrack(bookingId,title,role){
  if(!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  if(role==="partner"){
    kcOverlay('<div class="kc-h"><div><b>'+kcEsc(title||t("tk_title"))+'</b><small>'+kcEsc(t("tk_title"))+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><div class="kc-body"><p class="hint">'+kcEsc(t("tk_p_info"))+'</p><p id="kc-trk-st" class="kc-st"></p><button class="btn" id="kc-trk-go"></button><p class="hint">'+kcEsc(t("tk_p_limit"))+'</p></div>',"kc-chat");
    kcTrackRefresh=function(){var on=!!KC_SHARE[bookingId],st=document.getElementById("kc-trk-st"),bt=document.getElementById("kc-trk-go");if(!st)return;st.textContent=on?t("tk_on"):t("tk_off");bt.textContent=on?t("tk_stop"):t("tk_start");bt.onclick=async function(){bt.disabled=true;if(KC_SHARE[bookingId])await kcStopShare(bookingId);else await kcStartShare(bookingId);bt.disabled=false;kcTrackRefresh()}};
    kcTrackRefresh();return;
  }
  kcOverlay('<div class="kc-h"><div><b>'+kcEsc(title||t("tk_title"))+'</b><small>'+kcEsc(t("tk_title"))+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><div class="kc-body"><p id="kc-trk-st" class="kc-st"></p><div id="kc-map" class="kc-map"></div><div class="kc-eta" id="kc-eta"></div><div class="kc-row"><button class="btn sm alt" id="kc-me">'+kcEsc(t("tk_useme"))+'</button><span class="hint">'+kcEsc(t("tk_tap"))+'</span></div></div>',"kc-chat");
  await kcLeaflet();
  var map=L.map("kc-map",{zoomControl:true}).setView([26.8,30.8],6),drv=null,me=null,loc=null,lastRoute=0,route=null;
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  var icD=L.divIcon({className:"",html:'<div class="kc-pin d">🚗</div>',iconSize:[34,34],iconAnchor:[17,17]}),icM=L.divIcon({className:"",html:'<div class="kc-pin m"></div>',iconSize:[18,18],iconAnchor:[9,9]});
  map.on("click",function(e){setMe(e.latlng.lat,e.latlng.lng)});
  document.getElementById("kc-me").onclick=function(){if(!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(function(p){setMe(p.coords.latitude,p.coords.longitude)},function(){alert(t("tk_denied"))},{enableHighAccuracy:true,timeout:15000})};
  function setMe(a,b){if(me)me.setLatLng([a,b]);else me=L.marker([a,b],{icon:icM}).addTo(map);meLL=[a,b];upd(true)}
  var meLL=null,first=true;
  async function eta(){
    var el=document.getElementById("kc-eta");if(!el||!loc)return;
    if(!meLL){el.textContent=t("tk_setme");return}
    var km=kcKm(loc.lat,loc.lng,meLL[0],meLL[1]),txt=null;
    if(Date.now()-lastRoute>15000){
      lastRoute=Date.now();
      try{const r=await fetch("https://router.project-osrm.org/route/v1/driving/"+loc.lng+","+loc.lat+";"+meLL[1]+","+meLL[0]+"?overview=false");const j=await r.json();if(j.routes&&j.routes[0])route={km:j.routes[0].distance/1000,min:j.routes[0].duration/60}}catch(e){route=null}
    }
    if(route)txt=route.km.toFixed(1)+" km · ~"+Math.max(1,Math.round(route.min))+" "+t("tk_min");
    else txt="≈ "+km.toFixed(1)+" km · ~"+Math.max(1,Math.round(km*1.3/40*60))+" "+t("tk_min")+" ("+t("tk_approx")+")";
    el=document.getElementById("kc-eta");if(el)el.textContent=txt;
  }
  function upd(fit){
    var st=document.getElementById("kc-trk-st");if(!st)return;
    if(!loc){st.textContent=t("tk_none");var e=document.getElementById("kc-eta");if(e)e.textContent="";if(drv){map.removeLayer(drv);drv=null}return}
    var age=Math.round((Date.now()-new Date(loc.updated_at).getTime())/1000);
    st.textContent=age<90?t("tk_live")+" · "+age+"s":t("tk_stale").replace("{n}",Math.round(age/60));
    st.className="kc-st"+(age<90?" ok":" warn");
    if(drv)drv.setLatLng([loc.lat,loc.lng]);else drv=L.marker([loc.lat,loc.lng],{icon:icD}).addTo(map);
    if(first||fit){first=false;var pts=[[loc.lat,loc.lng]];if(meLL)pts.push(meLL);if(pts.length>1)map.fitBounds(pts,{padding:[40,40],maxZoom:16});else map.setView(pts[0],15)}
    eta();
  }
  async function load(){const {data}=await sb.from("live_locations").select("lat,lng,updated_at").eq("booking_id",bookingId).maybeSingle();loc=data;upd(false)}
  await load();
  kcStop();
  try{KC_CH=sb.channel("kt-"+bookingId).on("postgres_changes",{event:"*",schema:"public",table:"live_locations",filter:"booking_id=eq."+bookingId},load).subscribe()}catch(e){}
  KC_TIMER=setInterval(load,8000);
  setTimeout(function(){map.invalidateSize()},200);
}
async function kcReport(type,id){
  if(!sb)return;
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html";return}
  kcOverlay('<div class="kc-h"><b>'+kcEsc(t("rp_title"))+'</b><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><p class="hint">'+kcEsc(t("rp_sub"))+'</p><form id="kc-rf"><textarea id="kc-rr" rows="4" minlength="3" maxlength="1000" required></textarea><p id="kc-rm" class="hint"></p><button class="btn">'+kcEsc(t("rp_send"))+'</button></form>');
  document.getElementById("kc-rf").onsubmit=async function(e){
    e.preventDefault();
    const {error}=await sb.from("reports").insert({reporter_id:user.id,target_type:type,target_id:String(id),reason:document.getElementById("kc-rr").value.trim()});
    const m=document.getElementById("kc-rm");
    if(error){m.textContent=error.message;return}
    m.textContent=t("rp_done");setTimeout(kcClose,1200);
  };
}
async function kcLoadNotifs(boxId,badgeId){
  const box=document.getElementById(boxId);if(!box||!sb)return;
  const {data,error}=await sb.from("notifications").select("id,title,body,link,read,created_at").order("created_at",{ascending:false}).limit(50);
  if(error){box.innerHTML='<p class="hint">'+kcEsc(error.message)+'</p>';return}
  const unread=(data||[]).filter(function(n){return !n.read}).length;
  const b=badgeId&&document.getElementById(badgeId);if(b)b.textContent=unread?String(unread):"";
  if(!data.length){box.innerHTML='<p class="hint">'+kcEsc(t("nt_none"))+'</p>';return}
  box.innerHTML=data.map(function(n){return '<article class="bk"><div><b>'+kcEsc(n.title)+(n.read?"":' <span class="dot"></span>')+'</b><p class="hint">'+kcEsc(n.body||"")+' '+kcEsc(n.created_at.slice(0,16).replace("T"," "))+'</p></div>'+(n.link&&/^[\w\-.]+\.html$/.test(n.link)?'<a class="btn sm alt" href="'+kcEsc(n.link)+'">'+kcEsc(t("mk_open"))+'</a>':"")+'</article>'}).join("");
}
async function kcMarkAllRead(boxId,badgeId){
  await sb.from("notifications").update({read:true}).eq("read",false);
  kcLoadNotifs(boxId,badgeId);
}
document.addEventListener("keydown",function(e){if(e.key==="Escape")kcClose()});

;(function(){var r=document.documentElement,v=window.visualViewport;function f(){r.style.setProperty("--kb-h",(v?v.height:innerHeight)+"px");r.style.setProperty("--kb-t",(v?v.offsetTop:0)+"px")}f();if(v){v.addEventListener("resize",f);v.addEventListener("scroll",f)}addEventListener("resize",f)})();
