// ---- marketplace: search, filters, sorting, map, booking request
let MK=[], NAMES={}, PAGE=24, MAP=null, MARKERS=[];
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function mmsg(k,txt){const m=document.getElementById("msg");if(!m)return;m.className="msg "+k;m.textContent=txt}
function kindName(k){return t("c_"+({car:"driver",room:"hotel",property:"property",guide_service:"guide",restaurant:"restaurant"}[k]||"driver"))}
function stars(n){n=Math.round(+n||0);return "★★★★★".slice(0,n)+"☆☆☆☆☆".slice(0,5-n)}
function priceLabel(l){
  if(l.price_usd==null)return t("mk_ask");
  const unit={per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit||"per_booking"]||"mk_u_booking";
  return "$"+l.price_usd+" "+t(unit);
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
  let q=sb.from("listings").select("*").eq("active",true).limit(PAGE);
  if(f.kind.value)q=q.eq("kind",f.kind.value);
  if(f.city.value.trim())q=q.ilike("city","%"+f.city.value.trim()+"%");
  if(f.min.value)q=q.gte("price_usd",+f.min.value);
  if(f.max.value)q=q.lte("price_usd",+f.max.value);
  if(f.rating.value)q=q.gte("rating_avg",+f.rating.value);
  if(f.guests.value)q=q.gte("attributes->>guests",+f.guests.value);
  if(f.q.value.trim())q=q.or("title.ilike.%"+f.q.value.trim()+"%,description.ilike.%"+f.q.value.trim()+"%");
  if(sort==="price_asc")q=q.order("price_usd",{ascending:true,nullsFirst:false});
  else if(sort==="price_desc")q=q.order("price_usd",{ascending:false,nullsFirst:false});
  else if(sort==="rating")q=q.order("rating_avg",{ascending:false});
  else q=q.order("created_at",{ascending:false});
  const {data,error}=await q;
  if(error){mmsg("err",error.message);return}
  MK=data||[];
  // availability: drop listings booked over the requested dates
  if(f.from.value&&MK.length){
    const {data:av}=await sb.from("listing_availability").select("listing_id,starts_at,ends_at").in("listing_id",MK.map(function(l){return l.id}));
    if(av&&av.length){
      MK=MK.filter(function(l){
        return !av.some(function(b){return b.listing_id===l.id&&overlap(f.from.value,f.to.value||f.from.value,b.starts_at,b.ends_at)});
      });
    }
  }
  const ids=MK.map(function(l){return l.partner_id});
  if(ids.length){
    const {data:pp}=await sb.from("public_partners").select("id,business_name,city").in("id",ids);
    NAMES={};for(const p of pp||[])NAMES[p.id]=p;
  }
  drawMap();
  if(!MK.length){g.innerHTML='<div class="empty"><p class="hint">'+esc(t("mk_empty"))+'</p></div>';return}
  g.innerHTML=MK.map(function(l){
    const p=NAMES[l.partner_id]||{},img=(l.photos&&l.photos[0])?l.photos[0]:"";
    return '<a class="lcard" href="listing.html?id='+esc(l.id)+'">'+
      (img?'<img src="'+esc(img)+'" alt="" loading="lazy">':'<div class="lph"></div>')+
      '<div class="lin"><small>'+esc(kindName(l.kind))+(p.business_name?' · '+esc(p.business_name):'')+'</small>'+
      '<h3>'+esc(l.title)+'</h3><p class="hint">'+esc(l.city||"")+'</p>'+
      (l.rating_count?'<p class="lrate small">'+stars(l.rating_avg)+' <small>('+l.rating_count+')</small></p>':'')+
      '<b>'+esc(priceLabel(l))+'</b></div></a>';
  }).join("");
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
document.addEventListener("DOMContentLoaded",function(){if(document.getElementById("grid"))setTimeout(loadListings,80)});
