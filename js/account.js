// ---- tourist account: tabs, my bookings, cancel
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function showTab(n){
  ["b","o","n","p"].forEach(function(k){
    document.getElementById("tab-"+k).classList.toggle("hidden",k!==n);
    document.getElementById("tb-"+k).classList.toggle("on",k===n);
  });
}
function stLabel(s){return t("st_"+s)||s}
async function loadBookings(){
  const box=document.getElementById("blist");if(!box||!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  const r1=await sb.from("bookings").select("id,status,starts_at,ends_at,total_usd,created_at,listing_id,pickup_place,dropoff_place,pickup_time,contact_phone,driver_name,vehicle_label,listings(title,city,kind)").eq("tourist_id",user.id).order("created_at",{ascending:false});
  const r2=await sb.from("destination_bookings").select("*").eq("tourist_id",user.id).order("created_at",{ascending:false});
  const rows=[];
  (r1.data||[]).forEach(function(b){rows.push({t:"b",id:b.id,title:(b.listings&&b.listings.title)||"",sub:((b.listings&&b.listings.city)||"")+(b.starts_at?" · "+b.starts_at.slice(0,10)+(b.ends_at?" → "+b.ends_at.slice(0,10):""):""),total:b.total_usd,status:b.status,at:b.created_at,link:"listing.html?id="+b.listing_id,pk:b})});
  (r2.data||[]).forEach(function(b){rows.push({t:"d",id:b.id,title:b.destination,sub:b.visit_date+" · "+b.slot+" · "+b.guests+" "+t("d_guests"),total:null,status:b.status,at:b.created_at})});
  rows.sort(function(a,b){return String(b.at).localeCompare(String(a.at))});
  const up=rows.filter(function(x){return x.status==="requested"||x.status==="confirmed"}).length;
  document.getElementById("bcount").textContent=rows.length+" · "+up+" "+t("ac_open");
  if(!rows.length){box.innerHTML='<div class="empty"><p class="hint">'+esc(t("ac_none"))+'</p><a class="btn" href="listings.html">'+esc(t("nav_market"))+'</a> <a class="btn alt" href="destinations.html">'+esc(t("nav_dest"))+'</a></div>';return}
  box.innerHTML=rows.map(function(x){
    const can=x.status==="requested"||x.status==="confirmed";
    return '<article class="bk"><div><b>'+esc(x.title)+'</b><p class="hint">'+esc(x.sub)+'</p>'+(x.total!=null?'<p class="hint">$'+esc(x.total)+'</p>':'')+pickupBox(x)+'</div>'+
      '<div class="bkr"><span class="pill s-'+esc(x.status)+'">'+esc(stLabel(x.status))+'</span>'+
      (x.link?'<a class="small" href="'+esc(x.link)+'">'+esc(t("mk_open"))+'</a>':'')+
      (x.t==="b"?'<button class="btn sm alt" onclick="kcOpenChat(\''+esc(x.id)+'\',\''+esc(x.title).replace(/'/g,'')+'\')">'+esc(t('ch_title'))+'</button>':'')+(can?'<button class="btn sm alt" onclick="cancelBooking(\''+x.t+'\',\''+esc(x.id)+'\')">'+esc(t("ac_cancel"))+'</button>':'')+'</div></article>';
  }).join("");
}
async function cancelBooking(kind,id){
  if(!confirm(t("ac_confirm_cancel")))return;
  const {error}=await sb.from(kind==="b"?"bookings":"destination_bookings").update({status:"cancelled"}).eq("id",id);
  if(error){alert(error.message);return}
  loadBookings();
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(loadBookings,120)});

async function loadOrders(){
  const box=document.getElementById("olist");if(!box||!sb)return;
  const {data}=await sb.from("orders").select("id,invoice_no,status,total_usd,currency,fx_rate,created_at").order("created_at",{ascending:false});
  if(!data||!data.length){box.innerHTML='<p class="hint">'+esc(t("ac_noorders"))+'</p>';return}
  box.innerHTML=data.map(function(o){return '<article class="bk"><div><b>'+esc(o.invoice_no)+'</b><p class="hint">'+esc(o.created_at.slice(0,10))+' · '+(o.total_usd*o.fx_rate).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+' '+esc(o.currency)+'</p></div><div class="bkr"><span class="pill s-'+(o.status==="paid"?"confirmed":o.status==="cancelled"?"cancelled":"requested")+'">'+esc(t("os_"+o.status))+'</span><a class="btn sm" href="invoice.html?id='+esc(o.id)+'">'+esc(t("inv_title"))+'</a>'+(o.status==="awaiting_payment"?'<button class="btn sm alt" onclick="cancelOrder(\''+esc(o.id)+'\')">'+esc(t("ac_cancel"))+'</button>':'')+'</div></article>'}).join("");
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(loadOrders,150)});

async function cancelOrder(id){
  if(!confirm(t("ac_confirm_cancel")))return;
  const {error}=await sb.rpc("cancel_order",{p_order:id});
  if(error){alert(error.message);return}
  loadOrders();loadBookings();
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(function(){if(window.kcLoadNotifs)kcLoadNotifs("nlist","nbadge")},400)});

function L2(en,ar){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?ar:en}
// pickup and coordination details (phase 37): the guest tells the supplier where and when, the supplier assigns a driver
function pickupBox(x){
  if(x.t!=="b"||!x.pk)return "";
  const b=x.pk,k=b.listings&&b.listings.kind,open=x.status==="requested"||x.status==="confirmed",out=[];
  if(b.driver_name||b.vehicle_label)out.push('<p class="hint">'+esc(L2("Your driver or guide","السائق أو المرشد"))+': <b>'+esc(b.driver_name||"")+'</b> '+esc(b.vehicle_label||"")+'</p>');
  if(b.pickup_place||b.dropoff_place||b.pickup_time)out.push('<p class="hint">'+esc(L2("Pickup","الاستلام"))+': '+esc(b.pickup_place||"-")+(b.pickup_time?' · '+esc(b.pickup_time):'')+' · '+esc(L2("Drop-off","التوصيل"))+': '+esc(b.dropoff_place||"-")+'</p>');
  if(open&&(k==="car"||k==="guide_service"||k==="activity"||k==="room"))
    out.push('<details class="pk"><summary>'+esc(L2("Pickup details","تفاصيل الاستلام"))+'</summary><form class="asg" onsubmit="return savePickup(event,\''+esc(b.id)+'\')"><input name="p" maxlength="200" placeholder="'+esc(L2("Pickup place","مكان الاستلام"))+'" value="'+esc(b.pickup_place||"")+'"><input name="d" maxlength="200" placeholder="'+esc(L2("Drop-off place","مكان التوصيل"))+'" value="'+esc(b.dropoff_place||"")+'"><input name="t" maxlength="40" placeholder="'+esc(L2("Pickup time, e.g. 09:30","وقت الاستلام مثل 09:30"))+'" value="'+esc(b.pickup_time||"")+'"><input name="ph" maxlength="40" type="tel" placeholder="'+esc(L2("Phone for the driver","هاتف للتواصل"))+'" value="'+esc(b.contact_phone||"")+'"><button class="btn sm">'+esc(L2("Save","حفظ"))+'</button></form></details>');
  return out.join("");
}
async function savePickup(e,id){
  e.preventDefault();const f=e.target;
  const {error}=await sb.rpc("set_pickup",{p_booking:id,p_pickup:f.p.value,p_dropoff:f.d.value,p_time:f.t.value,p_phone:f.ph.value});
  if(error){alert(error.message);return false}
  loadBookings();return false;
}
