// ---- one listing: photos, details, map, booking request, reviews
let CUR=null, PARTNER=null, MYBOOK=null;
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function kindName(k){return t("kn_"+k)||k}
function stars(n){n=Math.round(+n||0);return "★★★★★".slice(0,n)+"☆☆☆☆☆".slice(0,5-n)}
function priceLabel(l){
  if(l.price_usd==null)return t("mk_ask");
  const unit={per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit||"per_booking"]||"mk_u_booking";
  return "$"+l.price_usd+" "+t(unit);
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
  const {data:rv}=await sb.from("reviews").select("rating,body,created_at").eq("listing_id",CUR.id).order("created_at",{ascending:false}).limit(20);
  let mine=null;
  const {data:{user}}=await sb.auth.getUser();
  if(user){
    const {data:b}=await sb.from("bookings").select("id,status,starts_at").eq("listing_id",CUR.id).eq("tourist_id",user.id).in("status",["confirmed","done"]).limit(1);
    if(b&&b.length){
      const {data:have}=await sb.from("reviews").select("id").eq("booking_id",b[0].id).maybeSingle();
      if(!have)MYBOOK=b[0];
    }
  }
  render(rv||[],!!user);
}
function render(reviews,logged){
  const d=document.getElementById("detail");
  const attrs=Object.entries(CUR.attributes||{}).map(function(e){return '<li><b>'+esc(e[0])+'</b>: '+esc(e[1]===true?t("mk_yes"):e[1])+'</li>'}).join("");
  const photos=(CUR.photos||[]).map(function(p){return '<img src="'+esc(p)+'" alt="" loading="lazy">'}).join("");
  const avg=CUR.rating_count?stars(CUR.rating_avg)+' <small>('+CUR.rating_count+')</small>':'<small>'+esc(t("l_norating"))+'</small>';
  d.innerHTML='<p class="crumb"><a href="listings.html">'+esc(t("nav_market"))+'</a> / '+esc(kindName(CUR.kind))+'</p>'+
   '<h1>'+esc(CUR.title)+'</h1>'+
   (PARTNER&&PARTNER.photo_path?'<div style="display:flex;align-items:center;gap:12px;margin:6px 0"><img alt="" style="width:64px;height:64px;border-radius:50%;object-fit:cover" src="'+esc(APP_CONFIG.SUPABASE_URL+'/storage/v1/object/public/listing-photos/'+PARTNER.photo_path)+'"><b>'+esc(PARTNER.business_name||'')+'</b>'+(PARTNER.verified?kcVerifiedBadge(20):'')+'</div>':'')+'<p class="hint">'+esc(kindName(CUR.kind))+(PARTNER&&PARTNER.business_name?' · '+esc(PARTNER.business_name):'')+(PARTNER&&PARTNER.verified?' <span style="background:#e3f6ec;color:#146c43;border-radius:99px;padding:2px 10px;font-weight:600;font-size:.8rem;white-space:nowrap">&#10003; '+esc(t("verified"))+'</span>':'')+(CUR.city?' · '+esc(CUR.city):'')+'</p>'+
   '<p class="lrate">'+avg+'</p>'+
   (photos?'<div class="shots big">'+photos+'</div>':'')+
   '<div class="lcols"><div>'+
     '<p><b class="lprice">'+esc(priceLabel(CUR))+'</b></p>'+
     (CUR.description?'<p>'+esc(CUR.description)+'</p>':'')+
     (attrs?'<ul class="attrs">'+attrs+'</ul>':'')+
     (CUR.lat!=null&&CUR.lng!=null?'<div id="map" class="map"></div>':'<p class="hint">'+esc(t("l_nomap"))+'</p>')+
   '</div><aside class="lbook">'+
     '<form id="bf" onsubmit="requestBooking(event,true)">'+
       '<div class="row"><div><label>'+esc(t("mk_from"))+'</label><input name="from" type="date" required></div>'+
       '<div><label>'+esc(t("mk_to"))+'</label><input name="to" type="date"></div></div>'+
       '<label>'+esc(t("d_guests"))+'</label><input name="guests" type="number" min="1" value="1">'+
       '<button class="btn">'+esc(t("tr_book_now"))+'</button><button type="button" class="btn alt" onclick="requestBooking(null,false)">'+esc(t("tr_add"))+'</button>'+
     '</form><div id="bmsg" class="msg"></div><p style="margin-top:10px"><button type="button" class="linkbtn" onclick="kcReport(\'listing\',CUR.id)">'+esc(t("rp_link"))+'</button></p>'+
   '</aside></div>'+
   '<section class="lrev"><h2>'+esc(t("l_reviews"))+'</h2>'+
     (reviews.length?reviews.map(function(r){return '<article><b>'+stars(r.rating)+'</b><p>'+esc(r.body||"")+'</p><small>'+esc((r.created_at||"").slice(0,10))+'</small></article>'}).join(""):'<p class="hint">'+esc(t("l_noreviews"))+'</p>')+
     (MYBOOK?'<form id="rf" onsubmit="postReview(event,'+MYBOOK.id+')" class="rform"><h3>'+esc(t("l_write"))+'</h3><select name="rating">'+[5,4,3,2,1].map(function(n){return '<option value="'+n+'">'+stars(n)+'</option>'}).join("")+'</select><textarea name="body" rows="3" placeholder="'+esc(t("l_body_ph"))+'"></textarea><button class="btn">'+esc(t("l_post"))+'</button></form>':'')+
   '</section>';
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
async function postReview(e,bookingId){
  e.preventDefault();if(!guard())return;
  const f=e.target,{data:{user}}=await sb.auth.getUser();
  if(!user)return;
  const {error}=await sb.from("reviews").insert({listing_id:CUR.id,booking_id:bookingId,tourist_id:user.id,rating:+f.rating.value,body:f.body.value.trim()||null});
  if(error){alert(error.message);return}
  init();
}
document.addEventListener("DOMContentLoaded",function(){if(document.getElementById("detail"))setTimeout(init,80)});
