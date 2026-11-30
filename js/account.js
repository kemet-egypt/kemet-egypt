// ---- tourist account: tabs, my bookings, cancel
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function showTab(n){
  ["b","o","n","p"].forEach(function(k){
    document.getElementById("tab-"+k).classList.toggle("hidden",k!==n);
    document.getElementById("tb-"+k).classList.toggle("on",k===n);
  });
}
function tlHtml(x){
  if(x.t!=="b"||!x.pk)return "";var b=x.pk,st=b.status,paid=window.__ost&&window.__ost[b.order_id]==="paid",rv=window.__rvd&&window.__rvd[b.id];
  var bad=(st==="declined"||st==="expired"||st==="cancelled");
  var steps=[["tl_req",1]];
  if(bad)steps.push(["st_"+st,"bad"]);
  else steps=steps.concat([["tl_acc",st==="confirmed"||st==="done"],["tl_paid",paid],["tl_done",st==="done"],["tl_rev",!!rv]]);
  return '<div class="tl" role="list" aria-label="Booking progress">'+steps.map(function(p){var c=p[1]==="bad"?"bad":p[1]?"on":"";return '<div class="st '+c+'" role="listitem"><i></i><span>'+esc(t(p[0]))+'</span></div>'}).join("")+'</div>';
}
function payHint(x){
  var b=x.pk||{};if(x.t!=="b"||b.status!=="confirmed"||!b.pay_by||window.__ost[b.order_id]==="paid")return "";
  return '<p class="hint"><b>'+esc(t("ap_payby"))+' '+esc(new Date(b.pay_by).toLocaleString())+'</b>. '+esc(t("ap_payby_h"))+'</p>';
}
function similarBtn(x){
  var b=x.pk||{};if(x.t!=="b"||!(b.status==="declined"||b.status==="expired"))return "";
  var l=b.listings||{},p=[];if(l.kind)p.push("kind="+encodeURIComponent(l.kind));if(l.city)p.push("city="+encodeURIComponent(l.city));
  if(b.starts_at)p.push("from="+b.starts_at.slice(0,10));if(b.ends_at&&b.ends_at.slice(0,10)!==b.starts_at.slice(0,10))p.push("to="+b.ends_at.slice(0,10));
  return '<a class="btn sm" href="listings.html?'+p.join("&")+'">'+esc(t("ap_similar"))+'</a>';
}
function stLabel(s){return s==="requested"?t("st_wait"):(t("st_"+s)||s)}
function apHint(x){var b=x.pk||{};if(x.t!=="b")return"";if(x.status==="requested")return '<p class="hint">'+esc(t("ap_wait_hint"))+(b.respond_by?' '+esc(t("ap_resp_by"))+' '+esc(new Date(b.respond_by).toLocaleString()):'')+'</p>';if(x.status==="declined")return '<p class="hint">'+esc(t("ap_reason"))+': '+esc(b.decline_reason||"-")+'. '+esc(t("ap_nocharge"))+'</p>';if(x.status==="expired")return '<p class="hint">'+esc(t(b.expire_reason==="unpaid"?"ap_unpaid_exp":"ap_expired_hint"))+'</p>';return""}
async function loadBookings(){
  const box=document.getElementById("blist");if(!box||!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  const r1=await sb.from("bookings").select("id,status,order_id,pay_by,expire_reason,respond_by,decline_reason,starts_at,ends_at,total_usd,created_at,listing_id,pickup_place,dropoff_place,pickup_time,contact_phone,driver_name,vehicle_label,trip_stage,code_verified,listings(title,city,kind)").eq("tourist_id",user.id).order("created_at",{ascending:false});
  var oids=(r1.data||[]).map(function(b){return b.order_id}).filter(Boolean),bids=(r1.data||[]).map(function(b){return b.id});
  window.__ost={};window.__rvd={};
  if(oids.length){var ro=await sb.from("orders").select("id,status").in("id",oids);(ro.data||[]).forEach(function(o){window.__ost[o.id]=o.status})}
  if(bids.length){var rr2=await sb.from("reviews").select("booking_id").in("booking_id",bids);(rr2.data||[]).forEach(function(r){window.__rvd[r.booking_id]=1})}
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
    return '<article class="bk"><div><b>'+esc(x.title)+'</b><p class="hint">'+esc(x.sub)+'</p>'+(x.total!=null?'<p class="hint">$'+esc(x.total)+'</p>':'')+apHint(x)+payHint(x)+tlHtml(x)+pickupBox(x)+(window.tfTouristBox?tfTouristBox(x):"")+'</div>'+
      '<div class="bkr"><span class="pill s-'+esc(x.status)+'">'+esc(stLabel(x.status))+'</span>'+
      (x.link?'<a class="small" href="'+esc(x.link)+'">'+esc(t("mk_open"))+'</a>':'')+similarBtn(x)+(x.t==='b'&&x.pk&&x.pk.starts_at&&(x.status==='confirmed'||x.status==='requested')&&window.kcCalBtn?kcCalBtn(x.title,x.pk.starts_at,x.pk.ends_at,x.sub,x.id):'')+
      (x.t==="b"&&(x.status==="confirmed"||x.status==="done")?'<a class="btn sm alt" href="ticket.html?id='+esc(x.id)+'">'+esc(L2('E-ticket','التذكرة'))+'</a><button class="btn sm alt" data-kcb="'+esc(x.id)+'" onclick="kcOpenChat(\''+esc(x.id)+'\',\''+esc(x.title).replace(/'/g,'')+'\')">'+esc(t('ch_title'))+'</button>'+(x.status==="confirmed"&&x.pk.order_id?'<a class="btn sm" href="invoice.html?id='+esc(x.pk.order_id)+'">'+esc(t('ap_pay'))+'</a>':'')+(x.status==="confirmed"?'<button class="btn sm alt" onclick="kcOpenTrack(\''+esc(x.id)+'\',\''+esc(x.title).replace(/'/g,'')+'\',\'tourist\')">'+esc(t('tk_btn'))+'</button>':''):'')+(x.t==="b"&&x.status==="done"?'<button class="btn sm" onclick="kcRate({booking:\''+esc(x.id)+'\',listing:\''+esc(x.pk.listing_id)+'\',title:\''+esc(x.title).replace(/'/g,'')+'\',done:loadBookings})">&#9733; '+esc(t("rv_rate"))+'</button>':'')+(can?'<button class="btn sm alt" onclick="cancelBooking(\''+x.t+'\',\''+esc(x.id)+'\')">'+esc(t("ac_cancel"))+'</button>':'')+'</div></article>';
  }).join("");
  if(window.kcBadges)kcBadges();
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
  const rr=(await sb.from("refund_requests").select("order_id,status,refund_pct,refund_usd,created_at").order("created_at",{ascending:false})).data||[];window.__rr={};rr.forEach(function(r){if(!window.__rr[r.order_id])window.__rr[r.order_id]=r});
  if(!data||!data.length){box.innerHTML='<p class="hint">'+esc(t("ac_noorders"))+'</p>';return}
  box.innerHTML=data.map(function(o){return '<article class="bk"><div><b>'+esc(o.invoice_no)+'</b><p class="hint">'+esc(o.created_at.slice(0,10))+' · '+(o.total_usd*o.fx_rate).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+' '+esc(o.currency)+'</p></div><div class="bkr"><span class="pill s-'+(o.status==="paid"?"confirmed":o.status==="cancelled"?"cancelled":"requested")+'">'+esc(t("os_"+o.status))+'</span><a class="btn sm" href="invoice.html?id='+esc(o.id)+'">'+esc(t("inv_title"))+'</a>'+(o.status==="awaiting_payment"?'<button class="btn sm alt" onclick="cancelOrder(\''+esc(o.id)+'\')">'+esc(t("ac_cancel"))+'</button>':'')+(o.status==="paid"&&!(window.__rr||{})[o.id]?'<button class="btn sm alt" onclick="requestRefund(\''+esc(o.id)+'\')">'+esc(L2("Cancel and request refund","إلغاء وطلب استرداد"))+'</button>':'')+'</div>'+refundLine(o)+'</article>'}).join("");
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

function refundLine(o){var r=(window.__rr||{})[o.id];if(!r)return "";var st={pending:L2("Refund requested, being processed","تم طلب الاسترداد وجارٍ المعالجة"),processed:L2("Refund processed","تم الاسترداد"),rejected:L2("Refund not approved","لم تتم الموافقة على الاسترداد")}[r.status];return '<p class="hint" style="width:100%;margin:6px 0 0">'+esc(st)+" · "+esc(r.refund_pct)+"% · $"+Number(r.refund_usd).toFixed(2)+"</p>"}
async function requestRefund(id){
  if(!confirm(L2("Cancel this paid order? The refund depends on how soon the service starts: 100% at 48h or more, 50% at 24 to 48h, none under 24h (see the Refunds page).","إلغاء هذا الطلب المدفوع؟ يعتمد الاسترداد على موعد بدء الخدمة: 100% قبل 48 ساعة أو أكثر، و50% من 24 إلى 48 ساعة، ولا استرداد قبل أقل من 24 ساعة (راجع صفحة الاسترداد).")))return;
  const {data,error}=await sb.rpc("request_refund",{p_order:id});
  if(error){alert(error.message);return}
  alert(L2("Refund requested: ","تم طلب الاسترداد: ")+data.pct+"% ($"+Number(data.refund_usd).toFixed(2)+")");
  loadOrders();loadBookings();
}
