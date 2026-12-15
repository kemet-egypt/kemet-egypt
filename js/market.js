// ---- marketplace: search, filters, sorting, map, booking request
let MK=[], NAMES={}, PAGE=24, MAP=null, MARKERS=[];
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function mmsg(k,txt){const m=document.getElementById("msg");if(!m)return;m.className="msg "+k;m.textContent=txt}
function kindName(k){return t("kn_"+k)||k}
function stars(n){n=Math.round(+n||0);return "★★★★★".slice(0,n)+"☆☆☆☆☆".slice(0,5-n)}
function priceLabel(l){
  if(l.price_usd==null)return t("mk_ask");
  const unit={per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit||"per_booking"]||"mk_u_booking";
  return (typeof moneyText==="function"?moneyText(l.price_usd):"$"+l.price_usd)+" "+t(unit);
}
function overlap(a1,a2,b1,b2){ // true when two date ranges clash
  if(!a1||!b1)return false;
  const A2=a2||a1,B2=b2||b1;
  return new Date(a1)<=new Date(B2)&&new Date(b1)<=new Date(A2);
}
async function loadListings(){
  const g=document.getElementById("grid");if(!g)return;
  if(!sb){mmsg("err",t("e_cfg"));return}
  const f=document.getElementById("filters");
  const sort=f.sort.value;
  if(typeof loadFavs==="function")await loadFavs();
  var qtxt=f.q.value.trim(),qIds=null;
  if(qtxt){const sr=await sb.rpc("search_listings",{p_q:qtxt,p_limit:100});if(!sr.error)qIds=(sr.data||[]).map(function(x){return x.id})}
  let q=sb.from("listings_ranked").select("*").limit(PAGE);
  if(qIds&&!qIds.length){MK=[];drawMap();g.innerHTML='<div class="empty"><p class="hint">'+esc(t("mk_empty"))+'</p></div>';return}
  if(f.kind.value)q=q.eq("kind",f.kind.value);
  if(f.city.value.trim())q=q.ilike("city","%"+f.city.value.trim()+"%");
  if(f.min.value)q=q.gte("price_usd",+f.min.value);
  if(f.max.value)q=q.lte("price_usd",+f.max.value);
  if(f.rating.value)q=q.gte("rating_avg",+f.rating.value);
  if(f.guests.value)q=q.gte("attributes->>guests",+f.guests.value);
  if(f.amenity&&f.amenity.value)q=q.not("attributes->>"+f.amenity.value,"is",null);
  if(qIds)q=q.in("id",qIds);else if(qtxt)q=q.or("title.ilike.%"+qtxt+"%,description.ilike.%"+qtxt+"%");
  if(sort==="price_asc")q=q.order("price_usd",{ascending:true,nullsFirst:false});
  else if(sort==="price_desc")q=q.order("price_usd",{ascending:false,nullsFirst:false});
  else if(sort==="rating")q=q.order("rating_avg",{ascending:false});
  else if(sort==="pop")q=q.order("rating_count",{ascending:false,nullsFirst:false});
  else if(sort==="new")q=q.order("created_at",{ascending:false});
  else if(sort==="fast")q=q.order("reply_hours",{ascending:true,nullsFirst:false}).order("rank_score",{ascending:false});
  else q=q.order("rank_score",{ascending:false}).order("created_at",{ascending:false});
  const {data,error}=await q;
  if(error){mmsg("err",error.message);return}
  MK=data||[];
  if(qIds&&(!sort||sort==="rank"||sort==="rec"))MK.sort(function(a,b){return qIds.indexOf(a.id)-qIds.indexOf(b.id)});
  // availability-aware: the database drops listings that are blocked or fully booked on the chosen dates
  if(f.from.value&&MK.length){
    const to=f.to.value||f.from.value;
    const {data:ok,error:ae}=await sb.rpc("available_listing_ids",{p_from:f.from.value,p_to:to<f.from.value?f.from.value:to});
    if(!ae&&Array.isArray(ok)){const set=new Set(ok.map(function(x){return typeof x==="string"?x:Object.values(x)[0]}));MK=MK.filter(function(l){return set.has(l.id)})}
  }
  var an=document.getElementById("avnote");
  if(an){if(f.from.value){var hid=(window.__avAll||0);an.className="avnote";an.textContent=t("mk_avail_on");an.style.display=""}else{an.style.display="none"}}
  const ids=MK.map(function(l){return l.partner_id});
  if(ids.length){
    const {data:pp}=await sb.from("public_partners").select("id,business_name,city").in("id",ids);
    NAMES={};for(const p of pp||[])NAMES[p.id]=p;
  }
  drawMap();
  if(!MK.length){g.innerHTML='<div class="empty"><p class="hint">'+esc(t("mk_empty"))+'</p></div>';return}
  if(typeof loadFxRates==="function"&&!window.APP_FX)await loadFxRates();
  g.innerHTML=MK.map(dCard).join("");
}
function toggleMap(){
  const box=document.getElementById("mapbox");
  if(!box)return;
  box.classList.toggle("hidden");
  if(!box.classList.contains("hidden"))drawMap();
}
function drawMap(){
  const box=document.getElementById("mapbox");
  if(!box||box.classList.contains("hidden")||!window.L)return;
  const pts=MK.filter(function(l){return l.lat!=null&&l.lng!=null});
  if(!MAP){
    MAP=L.map("mapbox",{scrollWheelZoom:false}).setView([26.8,30.8],6);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(MAP);
  }
  MARKERS.forEach(function(m){m.remove()});MARKERS=[];
  pts.forEach(function(l){
    const m=L.marker([l.lat,l.lng]).addTo(MAP)
      .bindPopup('<b>'+esc(l.title)+'</b><br>'+esc(priceLabel(l))+'<br><a href="listing.html?id='+esc(l.id)+'">'+esc(t("mk_open"))+'</a>');
    MARKERS.push(m);
  });
  if(pts.length){
    try{MAP.fitBounds(pts.map(function(l){return [l.lat,l.lng]}),{padding:[30,30],maxZoom:12})}catch(e){}
  }
}
document.addEventListener("DOMContentLoaded",function(){
  if(!document.getElementById("grid"))return;
  var P=new URLSearchParams(location.search),f=document.getElementById("filters");
  ["kind","city","q","from","to","guests"].forEach(function(k){if(P.get(k)&&f[k])f[k].value=P.get(k)});
  setTimeout(loadListings,150);
});
