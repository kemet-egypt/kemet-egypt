// ---- Kemet partner flow: light signup, verification inside the dashboard, publishing after approval
function pmsg(kind,text){const m=$("msg");if(!m)return;m.className="msg "+kind;m.textContent=text}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function safeName(s){return String(s||"file").replace(/[^\w.\-]/g,"_")}

async function partnerSignupLight(e){
  e.preventDefault();if(!guard())return;
  const f=e.target,email=f.email.value.trim();
  const cp=(f.cc.value||"20|EG").split("|"),local=f.phone.value.replace(/[^0-9]/g,"").replace(/^0+/,"");
  if(local.length<6)return pmsg("err",T2("Enter a valid phone number","أدخل رقم هاتف صحيح"));
  const fullPhone="+"+cp[0]+local,iso=cp[1];
  try{
    const captchaToken=await window.tsToken(f);const {data,error}=await sb.auth.signUp({email,password:f.password.value,options:{captchaToken,data:{
      full_name:f.full_name.value,phone:fullPhone,country:iso,role:"partner"}}});
    if(error)throw error;
    sessionStorage.setItem("pending_email",email);
    sessionStorage.setItem("pending_partner",JSON.stringify({phone:fullPhone,country:iso,full_name:f.full_name.value}));
    if(data.session){await ensurePartnerRow(data.user.id);location.href="partner-dashboard.html";return}
    $("signup").classList.add("hidden");$("step2").classList.remove("hidden");
  }catch(err){pmsg("err",err.message||t("e_gen"))}
}
async function partnerVerifyCode(e){
  e.preventDefault();if(!guard())return;
  const email=sessionStorage.getItem("pending_email");
  const {data,error}=await sb.auth.verifyOtp({email,token:e.target.code.value.trim(),type:"signup"});
  if(error)return pmsg("err",error.message);
  await ensurePartnerRow(data.user&&data.user.id);
  location.href="partner-dashboard.html";
}
async function ensurePartnerRow(uid){
  const {data:{user}}=await sb.auth.getUser();
  const id=uid||(user&&user.id);if(!id)return;
  const {data:ex}=await sb.from("partners").select("id").eq("user_id",id).maybeSingle();
  if(ex)return;
  let extra={};try{extra=JSON.parse(sessionStorage.getItem("pending_partner")||"{}")}catch(_){}
  await sb.from("partners").insert({user_id:id,phone:extra.phone||null,country:extra.country||null,status:"draft"});
}

// ---- dashboard
let P=null,UID=null;
async function pdInit(){
  if(!sb){pmsg("err",t("e_cfg"));return}
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html";return}
  UID=user.id;const who=$("who");if(who)who.textContent=user.email;
  await ensurePartnerRow(UID);
  const {data,error}=await sb.from("partners").select("*").eq("user_id",UID).maybeSingle();
  if(error){pmsg("err",error.message);return}
  P=data;
  const st=$("statuscard"),vt=$("verify"),pub=$("publish");
  st.classList.remove("hidden");
  const status=P?P.status:"draft";
  $("stitle").textContent=t("pd_status")+": "+t("ad_st_"+status);
  $("stext").textContent=t("pd_status_"+status);
  $("snote").textContent=P&&P.review_note&&(status==="approved"||status==="under_review")?P.review_note:"";renderBadge();
  vt.classList.toggle("hidden",!(status==="draft"||status==="rejected"||status==="changes_requested"));
  pub.classList.toggle("hidden",status!=="approved");
  if(status==="approved"){await renderListings();renderPartnerBookings();if(window.kcLoadNotifs)kcLoadNotifs("pnotif")}
  if(status==="draft"||status==="rejected"||status==="changes_requested"){if(window.wizInit)wizInit();else window.addEventListener("load",()=>window.wizInit&&wizInit())}
}
function catChg(v){$("gfields").classList.toggle("hidden",v!=="guide");$("dfields").classList.toggle("hidden",v!=="driver")}
function pubUrl(path){return path?C_URL()+"/storage/v1/object/public/listing-photos/"+path:""}
function C_URL(){return (window.APP_CONFIG||{}).SUPABASE_URL}
function renderBadge(){
  var c=$("statuscard");if(!c||!P)return;var old=$("pbadge");if(old)old.remove();
  var d=document.createElement("div");d.id="pbadge";d.style.cssText="display:flex;align-items:center;gap:14px;margin-bottom:14px";
  var ok=P.status==="approved";
  d.innerHTML=(P.photo_path?'<img class="avatar" style="margin:0" alt="" src="'+esc(pubUrl(P.photo_path))+'">':'')+'<div><span style="display:inline-flex;align-items:center;gap:6px;flex-wrap:nowrap"><b>'+esc(P.business_name||"")+'</b>'+(ok&&window.kcVerifiedBadge?kcVerifiedBadge(22):'')+'</span><br>'+(ok?'<span style="font-size:.85rem;color:#1573b8;font-weight:600">'+esc(t("verified"))+'</span>':'<span style="color:#8a6d1a;font-size:.85rem">'+esc(T2("Verification pending","التوثيق قيد المراجعة"))+'</span>')+'</div>';
  c.insertBefore(d,c.firstChild)}
function parseLines(txt){
  return String(txt||"").split("\n").map(s=>s.trim()).filter(Boolean);
}
function parseAttrs(txt){
  const o={};parseLines(txt).forEach(line=>{const i=line.indexOf(":");if(i>0)o[line.slice(0,i).trim()]=line.slice(i+1).trim();else o[line]=true});return o;
}
async function uploadTo(bucket,file,prefix){
  const path=UID+"/"+prefix+"-"+Date.now()+"-"+safeName(file.name);
  const {error}=await sb.storage.from(bucket).upload(path,file,{upsert:true});
  if(error)throw error;return path;
}
async function submitVerification(e){
  e.preventDefault();const f=e.target;
  try{
    pmsg("ok",t("pd_uploading"));
    const docs={};
    for(const name of ["photo","id_front","id_back","license_front","license_back","ownership","photos"]){
      const inp=f.elements[name];
      if(!inp||!inp.files||!inp.files.length)continue;
      const paths=[];
      for(const file of inp.files)paths.push(await uploadTo("verification-docs",file,name));
      docs[name]=paths;
    }
    const need=["photo","id_front","id_back"].concat(f.category.value==="driver"?["license_front","license_back"]:[]);
    const have=Object.assign({},(P&&P.documents)||{},docs);
    for(const k of need){if(!(have[k]&&have[k].length)){pmsg("err",T2("Missing required document: ","مستند مطلوب ناقص: ")+k);return}}
    let photoPath=P&&P.photo_path||null;
    if(f.photo.files&&f.photo.files.length)photoPath=await uploadTo("listing-photos",f.photo.files[0],"profile");
    const upd={photo_path:photoPath,
      category:f.category.value,business_name:f.business_name.value,city:f.city.value,
      description:f.description.value,services:parseLines(f.services.value),
      documents:Object.assign({},(P&&P.documents)||{},docs),
      details:Object.assign({},(P&&P.details)||{},f.category.value==="driver"?{driving_years:f.driving_years.value}:{},f.category.value==="guide"?{languages:f.g_langs.value.trim(),areas:f.g_areas.value.trim(),years:f.g_years.value,license_no:f.g_lic.value.trim()}:{}),
      status:"under_review",submitted_at:new Date().toISOString()
    };
    const {error}=await sb.from("partners").update(upd).eq("user_id",UID);
    if(error)throw error;
    pmsg("ok",t("pd_submitted"));
    setTimeout(()=>location.reload(),1200);
  }catch(err){pmsg("err",err.message||t("e_gen"))}
}
async function addListing(e){
  e.preventDefault();const f=e.target;
  try{
    const photos=[],extra={};
    if(f.kind.value==="car"){
      for(const k of ["p_front","p_back","p_inside"]){const fl=f.elements[k].files[0];if(!fl){pmsg("err",T2("Add the front, back and inside car photos","أضف صور السيارة: أمامية وخلفية وداخلية"));return}photos.push(await uploadTo("listing-photos",fl,"car"))}
      if(f.car_year.value)extra["Year"]=f.car_year.value;if(f.car_seats.value)extra["Seats"]=f.car_seats.value;extra["Air conditioning"]=f.car_ac.checked?"Yes":"No";
      if(f.car_extras.value.trim())extra["Extras"]=f.car_extras.value.trim();if(f.car_exp.value)extra["Driver experience"]=f.car_exp.value+" years"}
    const inp=f.elements.photos;
    if(inp&&inp.files&&inp.files.length)for(const file of inp.files)photos.push(await uploadTo("listing-photos",file,"listing"));
    const {error}=await sb.from("listings").insert({
      partner_id:P.id,kind:f.kind.value,title:f.title.value,description:f.description.value,
      city:f.city.value,price_usd:f.price_usd.value?+f.price_usd.value:null,price_unit:f.price_unit.value,
      attributes:Object.assign(parseAttrs(f.attributes.value),extra),photos:photos,active:true
    });
    if(error)throw error;
    pmsg("ok",t("pd_added"));f.reset();await renderListings();
  }catch(err){pmsg("err",err.message||t("e_gen"))}
}
async function renderListings(){
  const w=$("listings");if(!w||!P)return;
  const {data,error}=await sb.from("listings").select("id,kind,title,city,price_usd,price_unit,active,photos,attributes,price_locked").eq("partner_id",P.id).order("created_at",{ascending:false});
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  if(!data||!data.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  w.innerHTML='<div class="lcards">'+data.map(l=>'<article class="lcard"><div class="lc-img" style="background-image:url('+esc((l.photos&&l.photos[0])||"")+')"></div><div class="lc-b"><div class="lc-t"><b>'+esc(l.title)+'</b> <span class="spill '+(l.active?"approved":"declined")+'">'+esc(l.active?t("pd_live"):t("pd_off"))+'</span></div><p class="hint">'+esc(t("kn_"+l.kind)||l.kind)+(l.city?" · "+esc(l.city):"")+' · <b>'+(l.price_usd!=null?'$'+esc(l.price_usd)+' '+esc(l.price_unit||""):esc(T2("No price yet","لا يوجد سعر بعد")))+'</b></p>'+
      '<div class="acts">'+'<button class="btn sm" onclick="lfEdit(\''+l.id+'\')">'+esc(T2("Edit","تعديل"))+'</button>'+(l.price_locked?'<span class="spill approved" title="'+esc(T2("Price fixed by Kemet","السعر محدد من كيميت"))+'">'+esc(T2("Price fixed","السعر ثابت"))+'</span> ':'<button class="btn sm alt" onclick="editPrice(\''+l.id+'\','+(l.price_usd==null?'null':l.price_usd)+')">'+esc(T2("Change price","غيّر السعر"))+'</button>')+'<button class="btn sm alt" onclick="toggleListing(\''+l.id+'\','+(!l.active)+')">'+esc(l.active?t("pd_unpublish"):t("pd_publish"))+'</button>'+
      '<button class="btn sm alt" onclick="openAvail(\''+l.id+'\')">'+esc(T2("Availability","التوافر"))+'</button><button class="btn sm alt" onclick="deleteListing(\''+l.id+'\')">'+esc(t("pd_delete"))+'</button></div></div></article>').join("")+'</div>';
}
async function editPrice(id,cur){const v=prompt(T2("New price in USD","السعر الجديد بالدولار"),cur==null?"":cur);if(v===null)return;const n=+v;if(!(n>0))return pmsg("err",T2("Enter a valid price","أدخل سعرًا صحيحًا"));const {error}=await sb.from("listings").update({price_usd:n}).eq("id",id);if(error)return pmsg("err",error.message);pmsg("ok",T2("Price updated","تم تحديث السعر"));await renderListings()}
async function toggleListing(id,active){
  const {error}=await sb.from("listings").update({active:active}).eq("id",id);
  if(error)return pmsg("err",error.message);await renderListings();
}
async function deleteListing(id){
  const {error}=await sb.from("listings").delete().eq("id",id);
  if(error)return pmsg("err",error.message);await renderListings();
}
document.addEventListener("DOMContentLoaded",()=>{
  if(document.getElementById("vform")||document.getElementById("listings"))setTimeout(pdInit,60);
});

async function renderPartnerBookings(){
  const w=$("pbook");if(!w||!P)return;
  const {data,error}=await sb.from("bookings").select("id,status,respond_by,decline_reason,starts_at,ends_at,total_usd,platform_fee_usd,guests,created_at,pickup_place,dropoff_place,pickup_time,contact_phone,driver_name,vehicle_label,listings(title,kind)").order("created_at",{ascending:false}).limit(200);
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  if(!data.length){w.innerHTML='<p class="hint">'+esc(t("pb_none"))+'</p>';return}
  w.innerHTML=data.map(function(b){
    const st=b.status,btn=[];
    if(st==="requested")btn.push('<button class="btn sm" onclick="pRespond(\''+b.id+'\',\'confirm\')">'+esc(t("pb_confirm"))+'</button>');
    if(st==="requested"||st==="confirmed")btn.push('<button class="btn sm alt" onclick="pDecline(\''+b.id+'\')">'+esc(t("pb_decline"))+'</button>');
    if(st==="confirmed"&&b.starts_at&&b.starts_at.slice(0,10)<=new Date().toISOString().slice(0,10))btn.push('<button class="btn sm alt" onclick="pRespond(\''+b.id+'\',\'complete\')">'+esc(t("pb_complete"))+'</button>');
    if(st==="confirmed"||st==="done")btn.push('<button class="btn sm alt" data-kcb="'+b.id+'" onclick="kcOpenChat(\''+b.id+'\',\''+esc(((b.listings&&b.listings.title)||"").replace(/'/g,""))+'\')">'+esc(t("ch_title"))+'</button>');
    if(st==="confirmed")btn.push('<button class="btn sm alt" onclick="kcOpenTrack(\''+b.id+'\',\''+esc(((b.listings&&b.listings.title)||"").replace(/'/g,""))+'\',\'partner\')">'+esc(t("tk_share"))+'</button>');
    const net=(b.total_usd||0)-(b.platform_fee_usd||0);
    return '<article class="bk"><div><b>'+esc(b.listings&&b.listings.title||"")+'</b><p class="hint">'+esc((b.starts_at||"").slice(0,10))+(b.ends_at&&b.ends_at!==b.starts_at?' → '+esc(b.ends_at.slice(0,10)):'')+' · '+esc(b.guests||1)+' '+esc(t("d_guests"))+'</p><p class="hint">$'+esc(b.total_usd)+' · '+esc(t("pb_net"))+' $'+net.toFixed(2)+'</p>'+(st==="requested"&&b.respond_by?'<p class="hint"><b>'+esc(t("ap_resp_by"))+' '+esc(new Date(b.respond_by).toLocaleString())+'</b></p>':'')+(st==="declined"&&b.decline_reason?'<p class="hint">'+esc(t("ap_reason"))+': '+esc(b.decline_reason)+'</p>':'')+pDetails(b)+'</div><div class="bkr"><span class="pill s-'+esc(st)+'">'+esc(t("st_"+st)||st)+'</span>'+btn.join("")+'</div></article>';
  }).join("");
  if(window.kcBadges)kcBadges();
}
function pDecline(id){
  var m=document.createElement("div");m.className="modal";m.id="declm";
  m.innerHTML='<div class="form" style="padding:22px;max-width:420px;width:100%"><h3>'+esc(t("pb_decline"))+'</h3><p class="hint">'+esc(t("ap_decline_p"))+'</p><textarea id="decr" rows="3" maxlength="300" placeholder="'+esc(t("ap_reason_ph"))+'" style="width:100%;padding:10px;border:1px solid rgba(16,25,43,.2);border-radius:12px;font:inherit"></textarea><p class="msg err" id="decerr" style="display:none"></p><div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="decgo">'+esc(t("pb_decline"))+'</button><button class="btn alt" id="decno" style="color:var(--ink);border-color:rgba(16,25,43,.35)">'+esc(t("ap_back"))+'</button></div></div>';
  document.body.appendChild(m);
  document.getElementById("decno").onclick=function(){m.remove()};
  document.getElementById("decgo").onclick=async function(){
    var r=document.getElementById("decr").value.trim();
    if(r.length<3){var e=document.getElementById("decerr");e.textContent=t("ap_reason_req");e.style.display="block";return}
    var {error}=await sb.rpc("partner_respond",{p_booking:id,p_action:"decline",p_reason:r});
    m.remove();if(error)return pmsg("err",error.message);pmsg("ok",t("pb_done"));renderPartnerBookings();
  };
}
async function pRespond(id,action){
  const {error}=await sb.rpc("partner_respond",{p_booking:id,p_action:action});
  if(error)return pmsg("err",error.message);
  pmsg("ok",t("pb_done"));renderPartnerBookings();
}

function T2(en,ar){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?ar:en}
// ---- pickup details and driver/vehicle assignment (phases 16, 37)
function pDetails(b){
  const k=b.listings&&b.listings.kind,out=[];
  if(b.pickup_place||b.dropoff_place||b.pickup_time||b.contact_phone)
    out.push('<p class="hint">'+esc(T2("Pickup","الاستلام"))+': '+esc(b.pickup_place||"-")+(b.pickup_time?' · '+esc(b.pickup_time):'')+' · '+esc(T2("Drop-off","التوصيل"))+': '+esc(b.dropoff_place||"-")+(b.contact_phone?' · '+esc(b.contact_phone):'')+'</p>');
  if((k==="car"||k==="guide_service")&&(b.status==="requested"||b.status==="confirmed"))
    out.push('<form class="asg" onsubmit="return assignDriver(event,\''+b.id+'\')"><input name="d" maxlength="80" placeholder="'+esc(T2("Driver or guide","السائق أو المرشد"))+'" value="'+esc(b.driver_name||"")+'"><input name="v" maxlength="80" placeholder="'+esc(T2("Vehicle plate or name","رقم المركبة أو اسمها"))+'" value="'+esc(b.vehicle_label||"")+'"><button class="btn sm alt">'+esc(T2("Assign","تعيين"))+'</button></form>');
  else if(b.driver_name||b.vehicle_label)out.push('<p class="hint">'+esc(b.driver_name||"")+' '+esc(b.vehicle_label||"")+'</p>');
  return out.join("");
}
async function assignDriver(e,id){
  e.preventDefault();const f=e.target;
  const {error}=await sb.rpc("assign_driver",{p_booking:id,p_driver:f.d.value,p_vehicle:f.v.value});
  if(error)pmsg("err",error.message);else{pmsg("ok",T2("Assignment saved","تم حفظ التعيين"));renderPartnerBookings()}
  return false;
}
// ---- availability, blocked dates and inventory (phases 11, 13)
async function openAvail(id){
  const w=$("pavail");if(!w)return;
  const [{data:l},{data:bl}]=await Promise.all([
    sb.from("listings").select("id,title,kind,attributes").eq("id",id).single(),
    sb.from("availability_blocks").select("id,start_date,end_date,reason").eq("listing_id",id).order("start_date")]);
  if(!l)return;
  const inv=(l.attributes&&l.attributes.inventory)||1;
  const stock=["room","property","car","guide_service"].indexOf(l.kind)>-1;
  w.innerHTML='<div class="card" style="margin-top:18px;padding:18px"><h3>'+esc(T2("Availability","التوافر"))+': '+esc(l.title)+'</h3>'+
   (stock?'<form class="asg" onsubmit="return saveInventory(event,\''+id+'\')"><label>'+esc(T2("Units available (rooms, cars or guides of this type)","عدد الوحدات المتاحة"))+'</label><input name="n" type="number" min="1" max="500" value="'+esc(inv)+'"><button class="btn sm">'+esc(T2("Save","حفظ"))+'</button></form>':'')+
   '<p class="hint">'+esc(T2("Block dates when this is not available. Guests cannot book blocked dates.","احجب التواريخ التي لا يتوفر فيها هذا العرض. لا يمكن للضيوف الحجز فيها."))+'</p>'+
   '<form class="asg" onsubmit="return addBlock(event,\''+id+'\')"><input name="s" type="date" required><input name="e" type="date" required><input name="r" maxlength="80" placeholder="'+esc(T2("Reason (optional)","السبب (اختياري)"))+'"><button class="btn sm">'+esc(T2("Block dates","حجب التواريخ"))+'</button></form>'+
   '<div>'+((bl||[]).map(function(b){return '<p class="hint">'+esc(b.start_date)+' → '+esc(b.end_date)+(b.reason?' · '+esc(b.reason):'')+' <button class="btn sm alt" onclick="delBlock(\''+b.id+'\',\''+id+'\')">'+esc(T2("Remove","إزالة"))+'</button></p>'}).join("")||'<p class="hint">'+esc(T2("No blocked dates.","لا توجد تواريخ محجوبة."))+'</p>')+'</div></div>';
  w.scrollIntoView({behavior:"smooth",block:"nearest"});
}
async function addBlock(e,id){
  e.preventDefault();const f=e.target;
  if(f.e.value<f.s.value){pmsg("err",T2("End date must be after the start date","يجب أن يكون تاريخ النهاية بعد البداية"));return false}
  const {error}=await sb.from("availability_blocks").insert({listing_id:id,start_date:f.s.value,end_date:f.e.value,reason:f.r.value||null});
  if(error)pmsg("err",error.message);else openAvail(id);
  return false;
}
async function delBlock(bid,id){const {error}=await sb.from("availability_blocks").delete().eq("id",bid);if(error)pmsg("err",error.message);else openAvail(id)}
async function saveInventory(e,id){
  e.preventDefault();const n=Math.max(1,Math.min(500,parseInt(e.target.n.value,10)||1));
  const {data:l}=await sb.from("listings").select("attributes").eq("id",id).single();
  const a=Object.assign({},(l&&l.attributes)||{},{inventory:n});
  const {error}=await sb.from("listings").update({attributes:a}).eq("id",id);
  if(error)pmsg("err",error.message);else pmsg("ok",T2("Saved","تم الحفظ"));
  return false;
}

// ---- payouts (rule: payable once a booking is marked done)
async function loadPayouts(){
  const host=document.getElementById("pbook");if(!host||typeof sb==="undefined"||!sb)return;
  if(!document.getElementById("ppay")){var h=document.createElement("div");h.innerHTML='<h2 class="mt">'+esc(L3("Earnings by booking","الأرباح حسب الحجز"))+'</h2><p class="sub">'+esc(L3("Payout rule: a booking becomes payable after you mark it done. Platform fee is deducted.","قاعدة الدفع: يصبح الحجز مستحق الدفع بعد تعليمه كمكتمل. تُخصم رسوم المنصة."))+'</p><div id="ppay"></div><div style="height:24px"></div>';host.parentNode.insertBefore(h,host.nextSibling)}
  const {data,error}=await sb.rpc("my_partner_payouts");const b=document.getElementById("ppay");
  if(error||!data||!data.length){b.innerHTML='<p class="hint">'+esc(L3("No bookings yet.","لا توجد حجوزات بعد."))+'</p>';return}
  var pay=0,pend=0;data.forEach(function(x){if(x.order_status==="paid"&&x.booking_status==="done")pay+=Number(x.net_usd);else if(x.order_status==="paid"&&(x.booking_status==="confirmed"||x.booking_status==="requested"))pend+=Number(x.net_usd)});
  b.innerHTML='<div class="kpis" style="display:flex;gap:12px;flex-wrap:wrap;margin:8px 0"><div class="kpi"><b>$'+pay.toFixed(2)+'</b><small>'+esc(L3("Earned from done bookings","أرباح الحجوزات المكتملة"))+'</small></div><div class="kpi"><b>$'+pend.toFixed(2)+'</b><small>'+esc(L3("Paid by guest, service pending","مدفوع من الضيف والخدمة قادمة"))+'</small></div></div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:14px"><tr><th>'+esc(L3("Service","الخدمة"))+'</th><th style="padding:10px 12px">'+esc(L3("Date","التاريخ"))+'</th><th style="padding:10px 12px">'+esc(L3("Net","الصافي"))+'</th><th style="padding:10px 12px">'+esc(L3("Status","الحالة"))+'</th></tr>'+data.map(function(x){return "<tr style=\"border-top:1px solid #eee\"><td style=\"padding:10px 12px\">"+esc(x.title)+"</td><td style=\"padding:10px 12px\">"+esc((x.starts_at||"").slice(0,10))+"</td><td style=\"padding:10px 12px\">$"+Number(x.net_usd).toFixed(2)+"</td><td style=\"padding:10px 12px\">"+esc(x.booking_status+(x.order_status?" / "+x.order_status:""))+"</td></tr>"}).join("")+"</table></div>";
}
function L3(en,ar){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?ar:en}
document.addEventListener("DOMContentLoaded",function(){setTimeout(loadPayouts,900)});
