// ---- one listing: photos, details, map, booking request, reviews
let CUR=null, PARTNER=null, MYBOOK=null;
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function kindName(k){return t("kn_"+k)||k}
function stars(n){n=Math.round(+n||0);return "★★★★★".slice(0,n)+"☆☆☆☆☆".slice(0,5-n)}
function priceLabel(l){
  if(l.price_usd==null)return t("mk_ask");
  const unit={per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit||"per_booking"]||"mk_u_booking";
  return (typeof moneyText==="function"?moneyText(l.price_usd):"$"+l.price_usd)+" "+t(unit);
}
function setMsg(k,txt){const m=document.getElementById("msg");m.className="msg "+k;m.textContent=txt}
async function init(){
  const id=new URLSearchParams(location.search).get("id");
  if(!id){setMsg("err",t("l_missing"));return}
  if(!sb){setMsg("err",t("e_cfg"));return}
  const {data,error}=await sb.from("listings").select("*").eq("id",id).eq("active",true).maybeSingle();
  if(error||!data){setMsg("err",t("l_missing"));return}
  CUR=data;
  const {data:pp}=await sb.from("public_partners").select("id,business_name,city,photo_path,verified").eq("id",CUR.partner_id).maybeSingle();
  PARTNER=pp||null;
  const {data:rv}=await sb.rpc("listing_reviews",{p_listing:CUR.id});
  let mine=null;
  const {data:{user}}=await sb.auth.getUser();
  if(user){
    const {data:b}=await sb.from("bookings").select("id,status,starts_at").eq("listing_id",CUR.id).eq("tourist_id",user.id).eq("status","done").order("starts_at",{ascending:false}).limit(1);
    if(b&&b.length){
      const {data:have}=await sb.from("reviews").select("id").eq("booking_id",b[0].id).maybeSingle();
      MYBOOK=b[0];MYBOOK.rev=!!have;
    }
  }
  render(rv||[],!!user);
  trustBlock();
  try{if(!sessionStorage.getItem("v_"+CUR.id)){sessionStorage.setItem("v_"+CUR.id,"1");sb.rpc("track_listing_view",{p_listing:CUR.id})}}catch(e){}
  CUR.__fav=false;
  if(user){const {data:fv}=await sb.from("favorites").select("listing_id").eq("listing_id",CUR.id).maybeSingle();CUR.__fav=!!fv}
  favBtn();
}
function favBtn(){var b=document.getElementById("lfav");if(!b)return;b.textContent=(CUR.__fav?"\u2665 ":"\u2661 ")+t(CUR.__fav?"ap_unsave":"ap_save");b.setAttribute("aria-pressed",String(!!CUR.__fav))}
async function toggleFav(){
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html?next="+encodeURIComponent(location.pathname+location.search);return}
  const r=CUR.__fav?await sb.from("favorites").delete().eq("listing_id",CUR.id):await sb.from("favorites").insert({listing_id:CUR.id});
  if(r.error){setMsg("err",r.error.message);return}
  CUR.__fav=!CUR.__fav;favBtn();
}
function render(reviews,logged){
  const d=document.getElementById("detail");
  const attrs=Object.entries(CUR.attributes||{}).map(function(e){return '<li><b>'+esc(attrName(e[0]))+'</b>: '+esc(attrVal(e[1]))+'</li>'}).join("");
  const photos=(CUR.photos||[]).map(function(p){return '<img src="'+esc(p)+'" alt="" loading="lazy">'}).join("");
  const avg=CUR.rating_count?stars(CUR.rating_avg)+' <small>('+CUR.rating_count+')</small>':'<small>'+esc(t("l_norating"))+'</small>';
  d.innerHTML='<p class="crumb"><a href="listings.html">'+esc(t("nav_market"))+'</a> / '+esc(kindName(CUR.kind))+'</p>'+
   '<h1 dir="auto">'+esc(CUR.title)+'</h1>'+
   (PARTNER&&PARTNER.photo_path?'<div style="display:flex;align-items:center;gap:12px;margin:6px 0"><img alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover" src="'+esc(APP_CONFIG.SUPABASE_URL+'/storage/v1/object/public/listing-photos/'+PARTNER.photo_path)+'"><a href="provider.html?id='+esc(PARTNER.id)+'"><b>'+esc(PARTNER.business_name||'')+'</b></a>'+(PARTNER.verified?kcVerifiedBadge(20):'')+'</div>':'')+'<p class="hint">'+esc(kindName(CUR.kind))+(PARTNER&&PARTNER.business_name?' · <a href="provider.html?id='+esc(PARTNER.id)+'" style="text-decoration:underline">'+esc(PARTNER.business_name)+'</a>':'')+(PARTNER&&PARTNER.verified?' <span style="background:#e3f6ec;color:#146c43;border-radius:99px;padding:2px 10px;font-weight:600;font-size:.8rem;white-space:nowrap">&#10003; '+esc(t("verified"))+'</span>':'')+(CUR.city?' · '+esc(CUR.city):'')+'</p>'+
   '<p class="lrate">'+avg+'</p>'+
   (photos?'<div class="shots big">'+photos+'</div>':'')+
   '<div class="lcols"><div>'+
     '<p><b class="lprice">'+esc(priceLabel(CUR))+'</b><button type="button" class="btn sm alt lfav" id="lfav" onclick="toggleFav()"></button></p>'+
     (CUR.description?'<p dir="auto">'+esc(CUR.description)+'</p>':'')+
     (attrs?'<ul class="attrs">'+attrs+'</ul>':'')+
     (CUR.lat!=null&&CUR.lng!=null?'<div id="map" class="map"></div>':'<p class="hint">'+esc(t("l_nomap"))+'</p>')+
   '</div><aside class="lbook">'+
     '<form id="bf" onsubmit="requestBooking(event,true)">'+
       '<div class="row"><div><label>'+esc(t("mk_from"))+'</label><input name="from" type="date" required></div>'+
       '<div><label>'+esc(t("mk_to"))+'</label><input name="to" type="date"></div></div>'+
       '<label>'+esc(t("d_guests"))+'</label><input name="guests" type="number" min="1" value="1">'+
       '<div id="bprev" class="hint" style="margin:10px 0"></div><button class="btn">'+esc(t("tr_book_now"))+'</button><button type="button" class="btn alt" onclick="requestBooking(null,false)">'+esc(t("tr_add"))+'</button>'+
     '</form><div id="bmsg" class="msg"></div><p style="margin-top:10px"><button type="button" class="linkbtn" onclick="kcReport(\'listing\',CUR.id)">'+esc(t("rp_link"))+'</button></p>'+
   '</aside></div>'+
   '<section class="lrev"><h2>'+esc(t("l_reviews"))+'</h2>'+
     (reviews.length?reviews.map(function(r){return '<article><b>'+stars(r.rating)+'</b> <small>'+esc(r.reviewer||"")+' · '+esc((r.created_at||"").slice(0,10))+'</small><p>'+esc(r.body||"")+'</p>'+(r.partner_reply?'<p class="hint" style="background:#f7f1e5;border-radius:10px;padding:8px 12px"><b>'+esc(t("l_reply"))+':</b> '+esc(r.partner_reply)+'</p>':'')+'</article>'}).join(""):'<p class="hint">'+esc(t("l_noreviews"))+'</p>')+
     (MYBOOK?'<p><button type="button" class="btn" onclick="kcRate({booking:\''+MYBOOK.id+'\',listing:CUR.id,title:CUR.title,done:init})">'+esc(t(MYBOOK.rev?"rv_yours":"l_write"))+'</button></p>':'<p class="hint">'+esc(t("l_after"))+'</p>')+
   '</section>';
  var bf=document.getElementById("bf");if(bf){["from","to","guests"].forEach(function(n){bf[n].addEventListener("input",bookPreview)});bookPreview()}
  const f=document.querySelector('#bf [name=from]');if(f)f.min=new Date().toISOString().slice(0,10);
  if(CUR.lat!=null&&CUR.lng!=null&&window.L){
    try{
      const m=LeafletMap(CUR.lat,CUR.lng,CUR.title);
    }catch(e){const el=document.getElementById("map");if(el)el.innerHTML='<p class="hint">'+esc(t("l_mapfail"))+'</p>'}
  }
}
function LeafletMap(lat,lng,title){
  const m=L.map("map",{scrollWheelZoom:false}).setView([lat,lng],12);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(m);
  L.marker([lat,lng]).addTo(m).bindPopup(String(title));
  return m;
}
var L2=function(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en};
async function trustBlock(){
  var d=document.getElementById("detail"),anchor=d&&d.querySelector(".lrate");if(!anchor||document.getElementById("ltrust"))return;
  var [so,rk,ru]=await Promise.all([sb.rpc("listing_social",{p_listing:CUR.id}),sb.from("listings_ranked").select("p_verified,fast_reply,top_rated,trips_done").eq("id",CUR.id).maybeSingle(),sb.from("price_rules").select("kind,pct,date_from,date_to,days_ahead").eq("listing_id",CUR.id).eq("active",true)]);
  var s=so.data||{},r=rk.data||{},bits=[];
  if(r.p_verified)bits.push('<span class="ap-bd">&#10003; '+esc(t("bd_verified"))+'</span>');
  if(r.fast_reply)bits.push('<span class="ap-bd fast">&#9889; '+esc(t("bd_fast"))+'</span>');
  if(r.top_rated)bits.push('<span class="ap-bd">&#9733; '+esc(L2("Top rated","الأعلى تقييماً"))+'</span>');
  if(r.trips_done>0)bits.push('<span class="ap-bd">'+r.trips_done+' '+esc(L2(r.trips_done===1?"trip done":"trips done","رحلة تمت"))+'</span>');
  var live=[];
  if(+s.views_today>=3)live.push(s.views_today+" "+L2("people viewed this today","شخص شاهدوا ده النهاردة"));
  if(+s.saves>=2)live.push(s.saves+" "+L2("saved it","حفظوه"));
  if(+s.booked_week>=1)live.push(L2("requested ","اتطلب ")+s.booked_week+L2(" times this week"," مرات الأسبوع ده"));
  var rules=(ru.data||[]).map(function(x){var p=(x.pct>0?"+":"")+(+x.pct)+"%";return x.kind==="weekend"?L2("Fri/Sat ","الجمعة والسبت ")+p:x.kind==="season"?x.date_from+" → "+x.date_to+" "+p:L2("Within "+x.days_ahead+" days ","خلال "+x.days_ahead+" أيام ")+p});
  anchor.insertAdjacentHTML("afterend",'<div id="ltrust" class="ltrust">'+(bits.length?'<div class="ap-badges st">'+bits.join("")+'</div>':'')+(live.length?'<p class="lt-live">'+esc(live.join(" · "))+'</p>':'')+(rules.length?'<p class="lt-rules">'+esc(L2("Special prices: ","أسعار خاصة: "))+esc(rules.join(" · "))+'</p>':'')+
   '<p class="lt-pro"><b>'+esc(L2("Kemet protection","حماية كيميت"))+'</b> '+esc(L2("The partner must accept before you pay. Cancel 48 hours or more ahead for a full refund, 24 to 48 hours for 50% of the service price, under 24 hours no refund. Kemet reviews and processes refunds.","الشريك لازم يقبل قبل ما تدفع. الإلغاء قبل 48 ساعة أو أكتر: استرداد كامل. من 24 لـ 48 ساعة: 50% من سعر الخدمة. أقل من 24 ساعة: مفيش استرداد. كيميت بتراجع الاسترداد وتنفذه."))+'</p></div>');
}
var FEEPCT=null;
async function bookPreview(){
  var el=document.getElementById("bprev"),f=document.getElementById("bf");if(!el||!f)return;
  if(CUR.price_usd==null){el.textContent=t("mk_ask");return}
  if(FEEPCT==null){FEEPCT=10;try{var r=await sb.from("platform_settings").select("value").eq("key","fees").maybeSingle();if(r.data&&r.data.value&&r.data.value.platform_fee_pct!=null)FEEPCT=+r.data.value.platform_fee_pct}catch(e){}}
  var nights=(f.to.value&&f.from.value)?Math.max(1,Math.round((new Date(f.to.value)-new Date(f.from.value))/86400000)):1;
  var unitP=+CUR.price_usd,note="";
  if(f.from.value){try{var ep=await sb.rpc("eff_price",{p_listing:CUR.id,p_day:f.from.value,p_base:CUR.price_usd});if(ep.data!=null&&+ep.data!==unitP){var pc=Math.round((+ep.data/unitP-1)*100);note=' <small>('+(pc>0?"+":"")+pc+'% '+esc(L2("for these dates","للتواريخ دي"))+')</small>';unitP=+ep.data}}catch(e){}}
  var sub=unitP*(CUR.price_unit==="per_night"?nights:1),fee=sub*FEEPCT/100;
  var m=function(x){return typeof moneyText==="function"?moneyText(x):"$"+x.toFixed(2)};
  el.innerHTML='<div class="sumrow"><span>'+esc(t("tr_sub"))+(CUR.price_unit==="per_night"?' ('+nights+' × '+esc(m(unitP))+')':'')+note+'</span><b>'+esc(m(sub))+'</b></div><div class="sumrow"><span>'+esc(t("tr_fee"))+' ('+FEEPCT+'%)</span><b>'+esc(m(fee))+'</b></div><div class="sumrow tot"><span>'+esc(t("tr_total"))+'</span><b>'+esc(m(sub+fee))+'</b></div>';
}
async function requestBooking(e,go){
  if(e&&e.preventDefault)e.preventDefault();if(!guard())return;
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html?next="+encodeURIComponent(location.pathname+location.search);return}
  const f=document.getElementById("bf"),bm=document.getElementById("bmsg");
  if(!f.from.value){bm.className="msg err";bm.textContent=t("tr_pick_date");return}
  const nights=(f.to.value&&f.from.value)?Math.max(1,Math.round((new Date(f.to.value)-new Date(f.from.value))/86400000)):1;
  try{await addToTrip(CUR.id,f.from.value,nights,+f.guests.value||1)}catch(err){bm.className="msg err";bm.textContent=err.message;return}
  if(go){location.href="trip.html";return}
  bm.className="msg ok";bm.innerHTML=esc(t("tr_added"))+' <a href="trip.html">'+esc(t("tr_view"))+'</a>';
}
document.addEventListener("DOMContentLoaded",function(){if(document.getElementById("detail"))setTimeout(init,80)});
