// ---- signed-in home: greeting, search, categories, featured services, next bookings, trip, destinations
var DASH_KINDS=[["room","kn_room","#126f8c","M3 18v-7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v7M3 15h18M7 8V6h4v2"],
["car","kn_car","#c9a24b","M5 16l1.5-5h11L19 16M4 16h16v3H4zM7 19v2M17 19v2"],
["guide_service","kn_guide_service","#7a4a12","M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6"],
["property","kn_property","#2e8b57","M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6"],
["restaurant","kn_restaurant","#b5413a","M6 3v8M10 3v8M6 7h4M8 11v10M17 3c-2 2-2 6 0 8v10"],
["activity","kn_activity","#0e6e8c","M3 17l5-8 4 5 3-4 6 7z"]];
function dEsc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function dPrice(l){
  if(l.price_usd==null)return t("mk_ask");
  var u={per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit||"per_booking"]||"mk_u_booking";
  var cur=localStorage.getItem("cur")||"USD",r=1;
  if(window.APP_FX&&APP_FX[cur])r=APP_FX[cur];
  var v=l.price_usd*r;
  return (cur==="USD"?"$":"")+v.toLocaleString(undefined,{maximumFractionDigits:cur==="EGP"?0:2})+(cur==="USD"?"":" "+cur)+" "+t(u);
}
var KFAV=null;
async function loadFavs(){
  if(KFAV)return KFAV;KFAV=new Set();
  try{var u=await sb.auth.getUser();if(u.data&&u.data.user){var r=await sb.from("favorites").select("listing_id");(r.data||[]).forEach(function(x){KFAV.add(x.listing_id)})}}catch(e){}
  return KFAV;
}
async function kcFav(btn,id){
  var u=await sb.auth.getUser();
  if(!(u.data&&u.data.user)){location.href="login.html?next="+encodeURIComponent(location.pathname+location.search);return}
  await loadFavs();var on=KFAV.has(id);
  var r=on?await sb.from("favorites").delete().eq("listing_id",id):await sb.from("favorites").insert({listing_id:id});
  if(r.error){alert(r.error.message);return}
  if(on)KFAV.delete(id);else KFAV.add(id);
  document.querySelectorAll('[data-fav="'+id+'"]').forEach(function(b){b.classList.toggle("on",!on);b.setAttribute("aria-pressed",String(!on));b.setAttribute("aria-label",t(on?"ap_save":"ap_unsave"))});
  if(typeof loadSaved==="function"&&document.getElementById("v-saved")&&!document.getElementById("v-saved").classList.contains("hidden"))loadSaved();
}
function heartSvg(){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.7-9.3-9.3A5.2 5.2 0 0 1 12 8a5.2 5.2 0 0 1 9.3 3.7C19.5 16.3 12 21 12 21z"/></svg>'}
function dCard(l){
  var img=(l.photos&&l.photos[0])||"";
  var sample=l.attributes&&(l.attributes.sample===true||l.attributes.sample==="true"||l.attributes.Sample);
  var on=KFAV&&KFAV.has(l.id);
  var bd=(l.p_verified?'<span class="ap-bd">&#10003; '+dEsc(t("bd_verified"))+'</span>':'')+(l.fast_reply?'<span class="ap-bd fast">&#9889; '+dEsc(t("bd_fast"))+'</span>':'')+(l.top_rated?'<span class="ap-bd">&#9733; '+((typeof LANG!=="undefined"&&LANG==="ar")?"الأعلى تقييماً":"Top rated")+'</span>':'')+(l.trips_done>=3?'<span class="ap-bd">'+l.trips_done+' '+((typeof LANG!=="undefined"&&LANG==="ar")?"رحلة":"trips")+'</span>':'');
  return '<a class="ap-card" href="listing.html?id='+dEsc(l.id)+'"><div class="ap-ph">'+(img?'<img src="'+dEsc(img)+'" alt="" loading="lazy">':'')+'<span class="ap-kind">'+dEsc(t("kn_"+l.kind))+'</span>'+(sample?'<span class="ap-sample">'+dEsc(t("ap_sample"))+'</span>':'')+
   '<button type="button" class="ap-fav'+(on?" on":"")+'" data-fav="'+dEsc(l.id)+'" aria-pressed="'+(on?"true":"false")+'" aria-label="'+dEsc(t(on?"ap_unsave":"ap_save"))+'" onclick="event.preventDefault();event.stopPropagation();kcFav(this,\''+dEsc(l.id)+'\')">'+heartSvg()+'</button>'+(bd?'<div class="ap-badges">'+bd+'</div>':'')+'</div>'+
   '<div class="ap-cb"><h3>'+dEsc(l.title)+'</h3><p class="ap-loc">'+dEsc(l.city||"")+'</p><div class="ap-meta"><span class="ap-rate">'+(l.rating_count?'★ '+(+l.rating_avg).toFixed(1)+' <small>('+l.rating_count+')</small>':'<small>'+dEsc(t("l_norating"))+'</small>')+'</span><b>'+dEsc(dPrice(l))+'</b></div></div></a>';
}
async function loadSaved(){
  var box=document.getElementById("saved-list");if(!box)return;
  await loadFavs();var ids=Array.from(KFAV);
  if(!ids.length){box.innerHTML='<div class="empty"><p class="hint">'+dEsc(t("ap_saved_none"))+'</p><a class="btn" href="listings.html">'+dEsc(t("nav_market"))+'</a></div>';return}
  var r=await sb.from("listings_ranked").select("*").in("id",ids);
  box.innerHTML='<div class="ap-grid">'+((r.data||[]).map(dCard).join("")||'<p class="hint">'+dEsc(t("ap_saved_none"))+'</p>')+'</div>';
}
function showView(n){
  ["home","bookings","orders","alerts","profile","saved"].forEach(function(k){var e=document.getElementById("v-"+k);if(e)e.classList.toggle("hidden",k!==n)});
  window.scrollTo(0,0);if(n==="profile"&&typeof loadAccount==="function")loadAccount();if(n==="saved")loadSaved();
}
function routeView(){
  var h=(location.hash||"#home").slice(1);
  if(["home","bookings","orders","alerts","profile","saved"].indexOf(h)<0)h="home";
  showView(h);
}
async function dashInit(){
  if(!sb)return;
  var s=await sb.auth.getSession();var user=s.data&&s.data.session&&s.data.session.user;
  if(!user){location.href="login.html";return}
  routeView();window.addEventListener("hashchange",routeView);
  var pr=await sb.from("profiles").select("full_name").eq("id",user.id).maybeSingle();
  var nm=((pr.data&&pr.data.full_name)||"").split(" ")[0]||user.email.split("@")[0];
  document.getElementById("ap-hi").textContent=t("ap_hi")+", "+nm;
  document.getElementById("ap-cats").innerHTML=DASH_KINDS.map(function(k){
    return '<a class="ap-cat" href="listings.html?kind='+k[0]+'"><span class="ap-cic" style="background:'+k[2]+'1f;color:'+k[2]+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+k[3]+'"/></svg></span><span>'+dEsc(t(k[1]))+'</span></a>'}).join("")+
    '<a class="ap-cat" href="destinations.html"><span class="ap-cic" style="background:#1c2a441f;color:#1c2a44"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg></span><span>'+dEsc(t("nav_dest"))+'</span></a>';
  document.getElementById("ap-hs").onsubmit=function(e){
    e.preventDefault();var p=[];var k=document.getElementById("ap-hk").value,c=document.getElementById("ap-hc").value.trim(),q=document.getElementById("ap-hq").value.trim();
    if(k)p.push("kind="+encodeURIComponent(k));if(c)p.push("city="+encodeURIComponent(c));if(q)p.push("q="+encodeURIComponent(q));
    location.href="listings.html"+(p.length?"?"+p.join("&"):"");
  };
  await loadFxRates();
  // featured
  await loadFavs();
  var fr=await sb.from("listings_ranked").select("*").order("rank_score",{ascending:false}).order("created_at",{ascending:false}).limit(8);
  var fe=document.getElementById("ap-feat");
  fe.innerHTML=(fr.data&&fr.data.length)?fr.data.map(dCard).join(""):'<div class="ap-empty"><p>'+dEsc(t("mk_empty"))+'</p></div>';
  // next bookings
  var br=await sb.from("bookings").select("id,status,starts_at,ends_at,total_usd,listings(title,city,photos)").in("status",["requested","confirmed"]).order("starts_at").limit(3);
  var nb=document.getElementById("ap-nextb");
  nb.innerHTML=(br.data&&br.data.length)?br.data.map(function(b){var l=b.listings||{};return '<a class="ap-mini" href="app.html#bookings"><div class="ap-mi" style="background-image:url('+dEsc((l.photos&&l.photos[0])||"")+')"></div><div><b>'+dEsc(l.title||"")+'</b><small>'+dEsc((b.starts_at||"").slice(0,10))+' · '+dEsc(t("st_"+b.status))+'</small></div></a>'}).join(""):
    '<div class="ap-empty"><p>'+dEsc(t("ac_none"))+'</p><a class="btn sm" href="listings.html">'+dEsc(t("ap_start"))+'</a></div>';
  // trip
  var tr=await sb.from("trip_items").select("id,day,nights,listings(title,photos),trips!inner(status)").eq("trips.status","draft").limit(3);
  var tb=document.getElementById("ap-tripbox");
  tb.innerHTML=(tr.data&&tr.data.length)?tr.data.map(function(i){var l=i.listings||{};return '<a class="ap-mini" href="trip.html"><div class="ap-mi" style="background-image:url('+dEsc((l.photos&&l.photos[0])||"")+')"></div><div><b>'+dEsc(l.title||"")+'</b><small>'+dEsc(i.day)+' · '+i.nights+' '+dEsc(t("tr_nights"))+'</small></div></a>'}).join("")+'<a class="btn sm" href="trip.html">'+dEsc(t("tr_checkout"))+'</a>':
    '<div class="ap-empty"><p>'+dEsc(t("tr_empty"))+'</p></div>';
  // destinations
  var dr=document.getElementById("ap-dest");
  if(window.DEST)dr.innerHTML=DEST.slice(0,10).map(function(d){var nm=(LANG==="ar"?d[2]:d[1]);return '<a class="ap-dc" href="destinations.html#'+d[0]+'"><img src="img/'+d[0]+'.webp" alt="" loading="lazy" onerror="this.remove()"><span>'+dEsc(nm)+'</span><small>'+dEsc(d[3])+'</small></a>'}).join("");
}
async function loadFxRates(){
  try{var r=await sb.from("platform_settings").select("value").eq("key","fx").maybeSingle();if(r.data&&r.data.value)window.APP_FX=r.data.value.rates||null}catch(_){}
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(function(){if(document.getElementById("ap-feat"))dashInit()},150)});
