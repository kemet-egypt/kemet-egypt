// ---- signed-in app shell: sidebar (desktop), top bar, bottom tabs (mobile). Wraps every signed-in page.
(function(){
var SKIP=["index.html","login.html","signup.html","partner-signup.html","partners.html","credits.html","partner-dashboard.html","admin.html",""];
function page(){return (location.pathname.split("/").pop()||"index.html")}
function ic(n){
  var P={home:'<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  explore:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  dest:'<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  trip:'<path d="M6 7h12l-1 13H7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  book:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  order:'<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  help:'<path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 2-3 3-7 3"/>',
  bell:'<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21h4"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
  biz:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  admin:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  heart:'<path d="M12 21s-7.5-4.7-9.3-9.3A5.2 5.2 0 0 1 12 8a5.2 5.2 0 0 1 9.3 3.7C19.5 16.3 12 21 12 21z"/>',
  out:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'};
  return '<svg class="ap-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+P[n]+'</svg>';
}
var ITEMS=[["home","app.html","","ap_home"],["explore","listings.html","","ap_explore"],["dest","destinations.html","","nav_dest"],["trip","trip.html","","ac_trip"],
 ["book","app.html","#bookings","ac_bookings"],["heart","app.html","#saved","ap_saved"],["order","app.html","#orders","ac_orders"],["bell","app.html","#alerts","ac_notifs"],["user","app.html","#profile","ac_profile"]];
function isActive(it){
  var p=page(),h=location.hash;
  if(it[1]==="app.html"){return p==="app.html"&&((it[2]||"")===(h==="#home"?"":h))}
  return p===it[1];
}
function build(user,role){
  document.body.classList.add("has-shell");
  var hd=document.getElementById("hd");
  var nav=ITEMS.map(function(it){
    return '<a class="ap-link'+(isActive(it)?" on":"")+'" href="'+it[1]+it[2]+'" data-nav="'+it[0]+'">'+ic(it[0])+'<span data-i="'+it[3]+'">'+t(it[3])+'</span>'+(it[0]==="trip"?'<b class="ap-badge" id="ap-trip-n"></b>':'')+(it[0]==="bell"?'<b class="ap-badge" id="ap-bell-n"></b>':'')+(it[0]==="book"?'<b class="ap-badge" id="ap-book-n"></b>':'')+'</a>';
  }).join("");
  var extra="";
  if(role.partner)extra+='<a class="ap-link" href="partner-dashboard.html">'+ic("biz")+'<span data-i="ap_biz">'+t("ap_biz")+'</span></a>';
  if(role.admin)extra+='<a class="ap-link" href="/admin/">'+ic("admin")+'<span data-i="ap_admin">'+t("ap_admin")+'</span></a>';
  extra+='<a class="ap-link" href="#support" data-kcsup="1" id="ap-sup">'+ic("help")+'<span data-i="sp_btn">'+t("sp_btn")+'</span></a>';
  var side=document.createElement("aside");side.className="ap-side";
  side.innerHTML='<a class="ap-logo" href="app.html"><svg width="30" height="30" viewBox="0 0 32 32" fill="none"><path d="M16 3 30 28H2Z" stroke="#e8c773" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 3 22 28" stroke="#e8c773" stroke-width="1.6"/></svg><span class="brand">Kemet</span></a><nav class="ap-nav">'+nav+extra+'</nav><div class="ap-user"><span class="ap-av">'+(user.email||"?").charAt(0).toUpperCase()+'</span><span class="ap-em">'+(user.email||"")+'</span><button class="ap-out" onclick="logout()" title="Log out" aria-label="Log out">'+ic("out")+'</button></div>';
  var top=document.createElement("div");top.className="ap-top";
  top.innerHTML='<a class="ap-mlogo" href="app.html"><svg width="26" height="26" viewBox="0 0 32 32" fill="none"><path d="M16 3 30 28H2Z" stroke="#c9a24b" stroke-width="2.6" stroke-linejoin="round"/></svg></a><form class="ap-search" id="ap-sf">'+ic("explore")+'<input id="ap-q" type="search" data-ph="ap_search_ph" placeholder="'+t("ap_search_ph")+'" aria-label="Search"></form><select id="ap-cur" class="ap-cur" aria-label="Currency"></select><span id="ap-langslot"></span>';
  document.body.insertBefore(side,document.body.firstChild);
  var sb2=document.createElement("button");sb2.type="button";sb2.className="ap-supbtn";sb2.setAttribute("data-kcsup","1");sb2.setAttribute("aria-label",t("sp_btn"));sb2.innerHTML=ic("help");
  var openSup=function(e){if(e)e.preventDefault();var go=function(){kcOpenSupport()};if(window.kcOpenSupport)return go();var sc=document.createElement("script");sc.src="js/chat.js";sc.onload=go;document.head.appendChild(sc)};
  sb2.onclick=openSup;side.querySelector("#ap-sup").onclick=openSup;window.kcOpenSupportLazy=openSup;
  if(location.hash==="#support")setTimeout(openSup,600);
  window.addEventListener("hashchange",function(){if(location.hash==="#support")openSup()});
  setTimeout(function(){var f=function(){if(window.kcSupportBadge)kcSupportBadge()};if(window.kcSupportBadge)f();else{var sc=document.createElement("script");sc.src="js/chat.js";sc.onload=f;document.head.appendChild(sc)}},1200);
  document.body.insertBefore(top,document.body.firstChild);
  var sl=top.querySelector("#ap-langslot");if(sl)top.insertBefore(sb2,sl);else top.appendChild(sb2);
  var tabs=document.createElement("nav");tabs.className="ap-tabs";
  tabs.innerHTML=[["home","app.html","","ap_home"],["explore","listings.html","","ap_explore"],["trip","trip.html","","ac_trip"],["book","app.html","#bookings","ac_bookings"],["heart","app.html","#saved","ap_saved"],["user","app.html","#profile","ac_profile"]].map(function(it){
    return '<a class="ap-tab'+(isActive(it)?" on":"")+'" href="'+it[1]+it[2]+'">'+ic(it[0])+'<span data-i="'+it[3]+'">'+t(it[3])+'</span>'+(it[0]==="trip"?'<b class="ap-badge" id="ap-trip-n2"></b>':'')+'</a>'}).join("");
  document.body.appendChild(tabs);
  var lang=document.getElementById("lang");if(lang){document.getElementById("ap-langslot").appendChild(lang);lang.className="ap-lang"}
  if(hd)hd.remove();
  var ft=document.querySelector("footer.f");if(ft)ft.remove();
  var cs=document.getElementById("ap-cur"),cur=localStorage.getItem("cur")||"USD";
  var rates=["USD","EGP","EUR","GBP","SAR","AED"];
  cs.innerHTML=rates.map(function(c){return '<option'+(c===cur?" selected":"")+'>'+c+'</option>'}).join("");
  cs.onchange=function(){localStorage.setItem("cur",cs.value);if(typeof setCur==="function")setCur(cs.value);else location.reload()};
  document.getElementById("ap-sf").onsubmit=function(e){e.preventDefault();var v=document.getElementById("ap-q").value.trim();location.href="listings.html"+(v?"?q="+encodeURIComponent(v):"")};
  if(typeof applyI18n==="function")applyI18n();
  badges();
  window.addEventListener("hashchange",function(){document.querySelectorAll(".ap-link,.ap-tab").forEach(function(a){var h=a.getAttribute("href")||"";var parts=h.split("#");var on=parts[0]===page()&&("#"+(parts[1]||""))===(location.hash||"#")||(parts[0]===page()&&!parts[1]&&(!location.hash||location.hash==="#home"));a.classList.toggle("on",on)})});
}
async function badges(){
  try{
    // Count only items that belong to a draft trip. The embed filter is not applied by the API,
    // so look the draft trips up first; otherwise a booked trip keeps the badge showing a count
    // while the trip page (correctly) shows an empty draft.
    var tr=await sb.from("trips").select("id").eq("status","draft");
    var ids=(tr.data||[]).map(function(t){return t.id});
    var n=0;
    if(ids.length){var r=await sb.from("trip_items").select("id").in("trip_id",ids);n=(r.data||[]).length}
    ["ap-trip-n","ap-trip-n2"].forEach(function(i){var e=document.getElementById(i);if(e)e.textContent=n?String(n):""});
    var r2=await sb.from("notifications").select("id",{count:"exact",head:true}).eq("read",false);
    var e2=document.getElementById("ap-bell-n");if(e2&&r2.count)e2.textContent=String(r2.count);
    var r3=await sb.from("bookings").select("id",{count:"exact",head:true}).eq("status","requested");
    var e3=document.getElementById("ap-book-n");if(e3&&r3.count)e3.textContent=String(r3.count);
  }catch(_){}
}
window.shellBadges=badges;
document.addEventListener("DOMContentLoaded",function(){
  if(SKIP.indexOf(page())>=0)return;
  setTimeout(async function(){
    if(typeof sb==="undefined"||!sb)return;
    var s=await sb.auth.getSession();var session=s.data&&s.data.session;
    if(!session){if(page()==="app.html"||page()==="trip.html"||page()==="invoice.html")location.href="login.html";return}
    var role={partner:false,admin:false};
    try{var a=await sb.from("profiles").select("role").eq("id",session.user.id).maybeSingle();role.admin=!!(a.data&&a.data.role==="admin");
      var b=await sb.from("partners").select("id").eq("user_id",session.user.id).maybeSingle();role.partner=!!b.data}catch(_){}
    build(session.user,role);
  },120);
});
})();
if("serviceWorker" in navigator&&location.protocol==="https:"){window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})})}

// report uncaught errors to the admin error log (throttled by the database)
(function(){var sent=0;function rep(m){if(sent>=3||!window.APP_CONFIG)return;sent++;try{fetch(APP_CONFIG.SUPABASE_URL+"/rest/v1/client_errors",{method:"POST",keepalive:true,headers:{apikey:APP_CONFIG.SUPABASE_ANON_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({page:location.pathname,msg:String(m).slice(0,480),ua:navigator.userAgent.slice(0,120)})})}catch(e){}}
window.addEventListener("error",function(e){if(e.message&&!/ResizeObserver|Script error/.test(e.message))rep(e.message+" @"+(e.filename||"").split("/").pop()+":"+e.lineno)});
window.addEventListener("unhandledrejection",function(e){rep("promise: "+(e.reason&&e.reason.message||e.reason))})})();
