// ---- marketplace: browse published listings, open one, request a booking
let MK=[];
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function mmsg(k,txt){const m=document.getElementById("msg");if(!m)return;m.className="msg "+k;m.textContent=txt}
function kindName(k){return t("c_"+({car:"driver",room:"hotel",property:"property",guide_service:"guide",restaurant:"restaurant"}[k]||"driver"))}
function priceLabel(l){
  if(l.price_usd==null)return t("mk_ask");
  const unit={per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit||"per_booking"]||"mk_u_booking";
  return "$"+l.price_usd+" "+t(unit);
}
async function loadListings(){
  const g=document.getElementById("grid");if(!g)return;
  if(!sb){mmsg("err",t("e_cfg"));return}
  const f=document.getElementById("filters");
  let q=sb.from("listings").select("id,kind,title,description,city,price_usd,price_unit,attributes,photos,partner_id").eq("active",true).order("created_at",{ascending:false}).limit(60);
  if(f.kind.value)q=q.eq("kind",f.kind.value);
  if(f.city.value.trim())q=q.ilike("city","%"+f.city.value.trim()+"%");
  if(f.max.value)q=q.lte("price_usd",+f.max.value);
  if(f.q.value.trim())q=q.ilike("title","%"+f.q.value.trim()+"%");
  const {data,error}=await q;
  if(error){mmsg("err",error.message);return}
  MK=data||[];
  let names={};
  if(MK.length){
    const {data:pp}=await sb.from("public_partners").select("id,business_name,city");
    for(const p of pp||[])names[p.id]=p;
  }
  if(!MK.length){g.innerHTML='<p class="hint">'+esc(t("mk_empty"))+'</p>';return}
  g.innerHTML=MK.map(function(l,i){
    const p=names[l.partner_id]||{},img=(l.photos&&l.photos[0])?l.photos[0]:"";
    return '<article class="lcard" onclick="openListing('+i+')">'+
      (img?'<img src="'+esc(img)+'" alt="" loading="lazy">':'<div class="lph"></div>')+
      '<div class="lin"><small>'+esc(kindName(l.kind))+(p.business_name?' · '+esc(p.business_name):'')+'</small>'+
      '<h3>'+esc(l.title)+'</h3><p class="hint">'+esc(l.city||"")+'</p>'+
      '<b>'+esc(priceLabel(l))+'</b></div></article>';
  }).join("");
}
async function openListing(i){
  const l=MK[i];if(!l)return;
  const dm=document.getElementById("dm"),box=document.getElementById("dbox");
  const attrs=Object.entries(l.attributes||{}).map(function(e){return '<li><b>'+esc(e[0])+'</b>: '+esc(e[1]===true?t("mk_yes"):e[1])+'</li>'}).join("");
  const photos=(l.photos||[]).map(function(p){return '<img src="'+esc(p)+'" alt="" loading="lazy">'}).join("");
  box.innerHTML='<button class="x" onclick="closeListing()">×</button>'+
    '<h2>'+esc(l.title)+'</h2><p class="hint">'+esc(kindName(l.kind))+(l.city?' · '+esc(l.city):'')+'</p>'+
    '<p><b>'+esc(priceLabel(l))+'</b></p>'+
    (l.description?'<p>'+esc(l.description)+'</p>':'')+
    (attrs?'<ul class="attrs">'+attrs+'</ul>':'')+
    (photos?'<div class="shots">'+photos+'</div>':'')+
    '<form onsubmit="bookListing(event,'+i+')" class="bookform">'+
      '<div class="row"><div><label>'+esc(t("mk_from"))+'</label><input name="from" type="date" required></div>'+
      '<div><label>'+esc(t("mk_to"))+'</label><input name="to" type="date"></div></div>'+
      '<label>'+esc(t("d_guests"))+'</label><input name="guests" type="number" min="1" value="1">'+
      '<button class="btn">'+esc(t("mk_request"))+'</button>'+
    '</form><div id="bmsg" class="msg"></div>';
  dm.classList.remove("hidden");
  const d=new Date();document.querySelector('.bookform [name=from]').min=d.toISOString().slice(0,10);
}
function closeListing(){document.getElementById("dm").classList.add("hidden")}
async function bookListing(e,i){
  e.preventDefault();if(!guard())return;
  const l=MK[i],f=e.target,bm=document.getElementById("bmsg");
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html";return}
  const days=(f.to.value&&f.from.value)?Math.max(1,Math.round((new Date(f.to.value)-new Date(f.from.value))/86400000)):1;
  const total=l.price_usd==null?null:+(l.price_usd*(l.price_unit==="per_night"?days:1)).toFixed(2);
  const {error}=await sb.from("bookings").insert({
    tourist_id:user.id,listing_id:l.id,starts_at:f.from.value||null,ends_at:f.to.value||null,
    total_usd:total,platform_fee_usd:total==null?null:+(total*0.1).toFixed(2),status:"requested"
  });
  if(error){bm.className="msg err";bm.textContent=error.message;return}
  bm.className="msg ok";bm.textContent=t("mk_sent");
  setTimeout(closeListing,1500);
}
document.addEventListener("DOMContentLoaded",function(){if(document.getElementById("grid"))setTimeout(loadListings,80)});
