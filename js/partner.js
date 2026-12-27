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
  const {data,error}=await sb.auth.verifyOtp({email,token:(typeof normCode==="function"?normCode(e.target.code.value):e.target.code.value.trim()),type:"signup"});
  if(error)return pmsg("err",error.message);
  await ensurePartnerRow(data.user&&data.user.id);
  location.href="partner-dashboard.html";
}
async function ensurePartnerRow(uid){
  const {data:{user}}=await sb.auth.getUser();
  const id=uid||(user&&user.id);if(!id)return;
  const {data:ex}=await sb.from("partners").select("id").eq("user_id",id).maybeSingle();
  if(ex&&ex.id)return;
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
  const status=(P&&P.status)?P.status:"draft";
  // A partner row created outside the wizard can arrive without a status; treat it as a draft
  // so the verification form is shown instead of the page showing an undefined status.
  if(P&&P.id&&!P.status){try{await sb.from("partners").update({status:"draft"}).eq("id",P.id);P.status="draft"}catch(e){}}
  $("stitle").textContent=t("pd_status")+": "+t("ad_st_"+status);
  $("stext").textContent=t("pd_status_"+status);
  $("snote").textContent=P&&P.review_note&&(status==="approved"||status==="under_review")?P.review_note:"";renderBadge();
  vt.classList.toggle("hidden",!(status==="draft"||status==="rejected"||status==="changes_requested"));
  pub.classList.toggle("hidden",status!=="approved");
  if(status==="approved"){await renderListings();renderPartnerBookings();if(window.kcLoadNotifs)kcLoadNotifs("pnotif")}
  if(status==="draft"||status==="rejected"||status==="changes_requested"){if(window.wizInit)wizInit();else window.addEventListener("load",()=>window.wizInit&&wizInit())}
}
function catChg(v){$("gfields").classList.toggle("hidden",v!=="guide");$("dfields").classList.toggle("hidden",v!=="driver")}
function pubUrl(path){return path?apiStorageUrl(path):""}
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
function lsMode(){return localStorage.getItem("pl_sort")||"status"}
function lsSetMode(v){localStorage.setItem("pl_sort",v);renderListings()}
async function lsMove(id,dir){
  const {data}=await sb.from("listings").select("id").eq("partner_id",P.id).order("sort_order",{ascending:false}).order("created_at",{ascending:false});
  var ids=(data||[]).map(function(x){return x.id}),i=ids.indexOf(id),j=i+dir;if(i<0||j<0||j>=ids.length)return;
  var tmp=ids[i];ids[i]=ids[j];ids[j]=tmp;
  const rs=await Promise.all(ids.map(function(x,k){return sb.from("listings").update({sort_order:ids.length-k}).eq("id",x)}));
  var er=rs.find(function(r){return r.error});if(er)return pmsg("err",er.error.message);
  renderListings();
}
async function renderListings(){
  const w=$("listings");if(!w||!P)return;
  const [{data,error},{data:bks}]=await Promise.all([
    sb.from("listings").select("id,description,kind,title,city,price_usd,price_unit,active,photos,attributes,price_locked,views,sort_order,rating_avg,rating_count,created_at").eq("partner_id",P.id),
    sb.from("bookings").select("listing_id,status")]);
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  if(!data||!data.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  var st={};(bks||[]).forEach(function(b){var o=st[b.listing_id]||(st[b.listing_id]={req:0,acc:0});o.req++;if(b.status==="confirmed"||b.status==="done")o.acc++});
  data.forEach(function(l){l.__s=st[l.id]||{req:0,acc:0};l.__attn=(!l.active?1:0)+(l.price_usd==null?1:0)+(!(l.photos&&l.photos.length)?1:0)});
  var mode=lsMode(),byNew=function(a,b){return String(b.created_at).localeCompare(String(a.created_at))};
  var cmp={status:function(a,b){return (b.__attn>0)-(a.__attn>0)||(a.active-b.active)||byNew(a,b)},
    new:byNew,req:function(a,b){return b.__s.req-a.__s.req||byNew(a,b)},rate:function(a,b){return (+b.rating_avg||0)-(+a.rating_avg||0)||(b.rating_count||0)-(a.rating_count||0)||byNew(a,b)},
    views:function(a,b){return (b.views||0)-(a.views||0)||byNew(a,b)},feat:function(a,b){return (b.sort_order||0)-(a.sort_order||0)||byNew(a,b)}}[mode]||byNew;
  data.sort(cmp);
  var f=window.__lsF||(window.__lsF={q:"",chip:"all"});
  var counts={all:data.length,live:0,paused:0,attn:0};
  data.forEach(function(l){counts[l.active?"live":"paused"]++;if(l.__attn)counts.attn++});
  var q=(f.q||"").trim().toLowerCase();
  var shown=data.filter(function(l){if(f.chip==="live"&&!l.active)return false;if(f.chip==="paused"&&l.active)return false;if(f.chip==="attn"&&!l.__attn)return false;if(!q)return true;return ((l.title||"")+" "+(l.city||"")).toLowerCase().indexOf(q)>=0});
  var ctl='<div class="lk-sort"><label><span>'+esc(t("ls_sort"))+'</span> <select id="lsort" onchange="lsSetMode(this.value)">'+[["status","ls_s_status"],["new","ls_s_new"],["req","ls_s_req"],["rate","ls_s_rate"],["views","ls_s_views"],["feat","ls_s_feat"]].map(function(o){return '<option value="'+o[0]+'"'+(o[0]===mode?" selected":"")+'>'+esc(t(o[1]))+'</option>'}).join("")+'</select></label>'+(mode==="feat"?'<span class="hint">'+esc(t("ls_feat"))+'</span>':'')+'</div>';
  if(window.LK)LK.ensure("ls-tools",{before:"listings",ph:LK.L("Search your listings","ابحث في عروضك"),unit:LK.L("listings","عرض"),total:data.length,shown:shown.length,chips:[{k:"all",label:LK.L("All","الكل"),n:counts.all},{k:"live",label:LK.L("Live","منشور"),n:counts.live},{k:"paused",label:LK.L("Paused","موقوف"),n:counts.paused},{k:"attn",label:LK.L("Needs attention","يحتاج متابعة"),n:counts.attn}],state:f},renderListings);
  if(!shown.length){w.innerHTML=ctl+'<p class="hint">'+esc(LK.L("Nothing matches this filter.","لا يوجد شيء مطابق لهذه التصفية."))+'</p>';return}
  w.innerHTML=ctl+'<div class="lcards">'+shown.map(function(l,i){
    var attn=[];if(!l.active)attn.push(t("ls_attn_off"));if(l.price_usd==null)attn.push(t("ls_attn_np"));if(!(l.photos&&l.photos.length))attn.push(t("ls_attn_nf"));
    var mv=mode==="feat"?'<button class="btn sm alt" aria-label="'+esc(t("ls_up"))+'" onclick="lsMove(\''+l.id+'\',-1)"'+(i===0?" disabled":"")+'>&uarr;</button><button class="btn sm alt" aria-label="'+esc(t("ls_down"))+'" onclick="lsMove(\''+l.id+'\',1)"'+(i===shown.length-1?" disabled":"")+'>&darr;</button>':'';
    return '<article class="lcard"><div class="lc-img" style="background-image:url('+esc((l.photos&&l.photos[0])||"")+')"></div><div class="lc-b"><div class="lc-t"><b>'+esc(l.title)+'</b> <span class="spill '+(l.active?"approved":"declined")+'">'+esc(l.active?t("pd_live"):t("pd_off"))+'</span></div><p class="hint">'+esc(t("kn_"+l.kind)||l.kind)+(l.city?" · "+esc(l.city):"")+' · <b>'+(l.price_usd!=null?'$'+esc(l.price_usd)+' '+esc(t({per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit]||"mk_u_booking")):esc(T2("No price yet","لا يوجد سعر بعد")))+'</b></p>'+
      '<p class="lstat"><span>'+esc(t("ls_views"))+' <b>'+(l.views||0)+'</b></span><span>'+esc(t("ls_req"))+' <b>'+l.__s.req+'</b></span><span>'+esc(t("ls_acc"))+' <b>'+l.__s.acc+'</b></span><span>&#9733; <b>'+(l.rating_count?(+l.rating_avg).toFixed(1)+' ('+l.rating_count+')':'-')+'</b></span></p>'+
      scoreHtml(l)+
      (attn.length?'<p class="hint" style="color:#a33"><b>'+esc(t("ls_attn"))+':</b> '+esc(attn.join(", "))+'</p>':'')+
      '<div class="acts">'+mv+'<button class="btn sm" onclick="lfEdit(\''+l.id+'\')">'+esc(T2("Edit","تعديل"))+'</button>'+(l.price_locked?'<span class="spill approved" title="'+esc(T2("Price fixed by Kemet","السعر محدد من كيميت"))+'">'+esc(T2("Price fixed","السعر ثابت"))+'</span> ':'<button class="btn sm alt" onclick="editPrice(\''+l.id+'\','+(l.price_usd==null?'null':l.price_usd)+')">'+esc(T2("Change price","غيّر السعر"))+'</button>')+'<button class="btn sm alt" onclick="toggleListing(\''+l.id+'\','+(!l.active)+')">'+esc(l.active?t("pd_unpublish"):t("pd_publish"))+'</button>'+
      '<button class="btn sm alt" onclick="openRules(\''+l.id+'\')">'+esc(T2("Special prices","أسعار خاصة"))+'</button><button class="btn sm alt" onclick="openAvail(\''+l.id+'\')">'+esc(T2("Availability","التوافر"))+'</button><button class="btn sm alt" onclick="deleteListing(\''+l.id+'\')">'+esc(t("pd_delete"))+'</button></div></div></article>'}).join("")+'</div>';
}
function listingScore(l){
  var ph=(l.photos||[]).length,d=(l.description||"").trim().length,sc=0,tips=[];
  if(ph>=1)sc+=20;else tips.push(T2("Add photos. Listings with photos rank much higher.","ضيف صور. الإعلانات اللي فيها صور بتظهر أعلى بكتير."));
  if(ph>=4)sc+=15;else if(ph>=1)tips.push(T2("Add at least 4 photos.","ضيف 4 صور على الأقل."));
  if(d>=80)sc+=20;else tips.push(T2("Write a longer description (80+ characters).","اكتب وصف أطول (80 حرف أو أكتر)."));
  if(l.price_usd!=null)sc+=20;else tips.push(T2("Set a price so guests can book.","حدد سعر عشان الضيوف يقدروا يحجزوا."));
  if(l.city)sc+=5;if(l.active)sc+=10;else tips.push(T2("Publish the listing.","انشر الإعلان."));
  if(l.rating_count>0)sc+=10;else tips.push(T2("Ask happy guests for a review after the trip.","اطلب تقييم من الضيوف بعد الرحلة."));
  return {sc:Math.min(sc,100),tip:tips[0]||T2("Great listing. Keep replying fast.","إعلان ممتاز. كمّل ردود سريعة.")};
}
function scoreHtml(l){var r=listingScore(l),c=r.sc>=80?"#1a7a3a":r.sc>=50?"#c98a00":"#c0392b";return '<div class="lscore"><div class="lsbar"><i style="width:'+r.sc+'%;background:'+c+'"></i></div><span><b>'+r.sc+'%</b> '+esc(T2("quality","جودة الإعلان"))+' · '+esc(r.tip)+'</span></div>'}
async function openRules(id){
  const {data,error}=await sb.from("price_rules").select("*").eq("listing_id",id).order("created_at");
  if(error)return pmsg("err",error.message);
  var row=function(r){var p=(r.pct>0?"+":"")+(+r.pct)+"%",lab=r.kind==="weekend"?T2("Weekends (Fri, Sat)","الويك إند (جمعة، سبت)"):r.kind==="season"?(r.date_from+" → "+r.date_to):T2("Booked within "+r.days_ahead+" days of the trip","حجز قبل الرحلة بـ "+r.days_ahead+" أيام");return '<li><span><b>'+esc(p)+'</b> '+esc(lab)+'</span><button class="btn sm alt" onclick="delRule(\''+r.id+'\',\''+id+'\')">'+esc(T2("Remove","حذف"))+'</button></li>'};
  kcOverlay('<div class="kc-h"><b>'+esc(T2("Special prices","أسعار خاصة"))+'</b><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><p class="hint">'+esc(T2("Change the price for weekends, a season or last-minute bookings. The guest sees the final price before booking. Rules add up (max -60% / +100%).","غيّر السعر للويك إند أو موسم أو الحجز في آخر لحظة. الضيف يشوف السعر النهائي قبل الحجز. القواعد بتتجمع (أقصى خصم 60% وزيادة 100%)."))+'</p><ul class="rules">'+((data||[]).map(row).join("")||'<li class="hint">'+esc(T2("No special prices yet","لسه مفيش أسعار خاصة"))+'</li>')+'</ul>'+
   '<form id="rf" class="rf" onsubmit="addRule(event,\''+id+'\')"><select name="kind" onchange="ruleKind(this.value)"><option value="weekend">'+esc(T2("Weekend (Fri, Sat)","ويك إند (جمعة، سبت)"))+'</option><option value="season">'+esc(T2("Season (dates)","موسم (تواريخ)"))+'</option><option value="last_minute">'+esc(T2("Last minute","آخر لحظة"))+'</option></select>'+
   '<div class="row"><select name="dir"><option value="1">'+esc(T2("Increase","زيادة"))+'</option><option value="-1">'+esc(T2("Discount","خصم"))+'</option></select><input name="pct" type="number" min="1" max="100" required placeholder="%"></div>'+
   '<div class="row" id="r-season" hidden><input name="from" type="date"><input name="to" type="date"></div><div id="r-lm" hidden><input name="days" type="number" min="0" max="30" placeholder="'+esc(T2("Days before the trip (0-30)","عدد الأيام قبل الرحلة (0-30)"))+'"></div><button class="btn">'+esc(T2("Add","إضافة"))+'</button></form><div id="rmsg" class="msg"></div>');
}
function ruleKind(k){document.getElementById("r-season").hidden=k!=="season";document.getElementById("r-lm").hidden=k!=="last_minute"}
async function addRule(e,id){
  e.preventDefault();var f=e.target,k=f.kind.value,pct=(+f.pct.value)*(+f.dir.value),m=document.getElementById("rmsg");
  if(!pct||pct<-60||pct>100){m.className="msg err";m.textContent=T2("Discount up to 60%, increase up to 100%","الخصم لحد 60% والزيادة لحد 100%");return}
  var row={listing_id:id,kind:k,pct:pct};
  if(k==="season"){if(!f.from.value||!f.to.value||f.to.value<f.from.value){m.className="msg err";m.textContent=T2("Choose valid dates","اختار تواريخ صحيحة");return}row.date_from=f.from.value;row.date_to=f.to.value}
  if(k==="last_minute"){if(f.days.value===""){m.className="msg err";m.textContent=T2("Enter the number of days","اكتب عدد الأيام");return}row.days_ahead=+f.days.value}
  const {error}=await sb.from("price_rules").insert(row);if(error){m.className="msg err";m.textContent=error.message;return}
  openRules(id)
}
async function delRule(rid,id){const {error}=await sb.from("price_rules").delete().eq("id",rid);if(error)return pmsg("err",error.message);openRules(id)}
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
  const {data,error}=await sb.from("bookings").select("id,status,respond_by,decline_reason,starts_at,ends_at,total_usd,platform_fee_usd,guests,created_at,pickup_place,dropoff_place,pickup_time,contact_phone,driver_name,vehicle_label,trip_stage,code_verified,listings(title,kind)").order("created_at",{ascending:false}).limit(200);
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  if(!data.length){w.innerHTML='<p class="hint">'+esc(t("pb_none"))+'</p>';return}
  window.__bkKind={};data.forEach(function(b){window.__bkKind[b.id]=b.listings&&b.listings.kind});
  var rank=function(b){return b.status==="requested"?0:b.status==="confirmed"?1:2};
  data.sort(function(a,b){return rank(a)-rank(b)||(rank(a)===0?String(a.respond_by||"").localeCompare(String(b.respond_by||"")):rank(a)===1?String(a.starts_at||"").localeCompare(String(b.starts_at||"")):String(b.created_at).localeCompare(String(a.created_at)))});
  window.__reqN=data.filter(function(b){return b.status==="requested"}).length;if(typeof pdTabs==="function")pdTabs();
  var bf=window.__pbF||(window.__pbF={q:"",chip:"all"});
  var bc={all:data.length,requested:0,confirmed:0,done:0,closed:0};
  data.forEach(function(b){var k=b.status==="requested"?"requested":b.status==="confirmed"?"confirmed":b.status==="done"?"done":"closed";bc[k]++});
  var bq=(bf.q||"").trim().toLowerCase();
  var bshown=data.filter(function(b){var k=b.status==="requested"?"requested":b.status==="confirmed"?"confirmed":b.status==="done"?"done":"closed";if(bf.chip!=="all"&&k!==bf.chip)return false;if(!bq)return true;return (((b.listings&&b.listings.title)||"")+" "+(b.status||"")).toLowerCase().indexOf(bq)>=0});
  if(window.LK)LK.ensure("pb-tools",{before:"pbook",ph:LK.L("Search bookings","ابحث في الحجوزات"),unit:LK.L("bookings","حجز"),total:data.length,shown:bshown.length,chips:[{k:"all",label:LK.L("All","الكل"),n:bc.all},{k:"requested",label:LK.L("Requests","طلبات"),n:bc.requested},{k:"confirmed",label:LK.L("Confirmed","مؤكد"),n:bc.confirmed},{k:"done",label:LK.L("Completed","مكتمل"),n:bc.done},{k:"closed",label:LK.L("Closed","مغلق"),n:bc.closed}],state:bf},renderPartnerBookings);
  if(!bshown.length){w.innerHTML='<p class="hint">'+esc(LK.L("Nothing matches this filter.","لا يوجد شيء مطابق لهذه التصفية."))+'</p>';return}
  w.innerHTML=bshown.map(function(b){
    const st=b.status,btn=[];
    if(st==="requested")btn.push('<button class="btn sm" onclick="pRespond(\''+b.id+'\',\'confirm\')">'+esc(t("pb_confirm"))+'</button>');
    if(st==="requested"||st==="confirmed")btn.push('<button class="btn sm alt" onclick="pDecline(\''+b.id+'\')">'+esc(t("pb_decline"))+'</button>');
    if(st==="confirmed"&&b.starts_at&&b.starts_at.slice(0,10)<=new Date().toISOString().slice(0,10))btn.push('<button class="btn sm alt" onclick="pRespond(\''+b.id+'\',\'complete\')">'+esc(t("pb_complete"))+'</button>');
    if(st==="confirmed"||st==="done")btn.push('<button class="btn sm alt" data-kcb="'+b.id+'" onclick="kcOpenChat(\''+b.id+'\',\''+esc(((b.listings&&b.listings.title)||"").replace(/'/g,""))+'\')">'+esc(t("ch_title"))+'</button>');
    if(st==="confirmed")btn.push('<button class="btn sm alt" onclick="kcOpenTrack(\''+b.id+'\',\''+esc(((b.listings&&b.listings.title)||"").replace(/'/g,""))+'\',\'partner\')">'+esc(t("tk_share"))+'</button>');
    if(st==="confirmed"&&window.tfPartnerBtns)btn.push(tfPartnerBtns(b));
    const net=(b.total_usd||0)-(b.platform_fee_usd||0);
    return '<article class="bk" data-tfp="'+b.id+'"><div><b>'+esc(b.listings&&b.listings.title||"")+'</b><p class="hint">'+esc(dateRange(b.starts_at,b.ends_at))+' · '+esc(b.guests||1)+' '+esc(t("d_guests"))+'</p><p class="hint">$'+esc(b.total_usd)+' · '+esc(t("pb_net"))+' $'+net.toFixed(2)+'</p>'+(st==="requested"&&b.respond_by?'<p class="hint"><span class="nr-b'+(new Date(b.respond_by)-Date.now()<6*3600e3?' soon':'')+'">'+esc(t("pn_needs"))+' · '+esc(leftTxt(b.respond_by))+'</span> <b>'+esc(t("ap_resp_by"))+' '+esc(dtText(b.respond_by))+'</b></p>':'')+(st==="declined"&&b.decline_reason?'<p class="hint">'+esc(t("ap_reason"))+': '+esc(b.decline_reason)+'</p>':'')+pDetails(b)+'</div><div class="bkr"><span class="pill s-'+esc(st)+'">'+esc(t("st_"+st)||st)+'</span>'+btn.join("")+'</div></article>';
  }).join("");
  if(window.kcBadges)kcBadges();
}
function leftTxt(iso){var ms=new Date(iso)-Date.now();if(ms<=0)return t("pn_late");var h=Math.floor(ms/3600e3),m=Math.floor(ms%3600e3/60e3);return (h>=24?Math.floor(h/24)+"d "+(h%24)+"h":h>0?h+"h "+m+"m":m+"m")+" "+t("pn_left")}
function reasonPh(k){return {car:T2("For example: the car is not available on this date","مثال: السيارة غير متاحة في هذا التاريخ"),room:T2("For example: the room is not available on these dates","مثال: الغرفة غير متاحة في هذه التواريخ"),property:T2("For example: the apartment is not available on these dates","مثال: الشقة غير متاحة في هذه التواريخ"),guide_service:T2("For example: the guide is busy on this date","مثال: المرشد مشغول في هذا التاريخ"),restaurant:T2("For example: no tables left at that time","مثال: لا توجد طاولات في هذا الوقت"),activity:T2("For example: the activity is full on this date","مثال: النشاط ممتلئ في هذا التاريخ")}[k]||t("ap_reason_ph")}
Object.defineProperty(window,"KC_QUICK",{get:function(){return [1,2,3,4,5].map(function(i){return t("qr_c"+i)})},configurable:true});
function pDecline(id){
  var m=document.createElement("div");m.className="modal";m.id="declm";
  m.innerHTML='<div class="form" style="padding:22px;max-width:420px;width:100%"><h3>'+esc(t("pb_decline"))+'</h3><p class="hint">'+esc(t("ap_decline_p"))+'</p><textarea id="decr" rows="3" maxlength="300" placeholder="'+esc(reasonPh(window.__bkKind&&window.__bkKind[id]))+'" style="width:100%;padding:10px;border:1px solid rgba(16,25,43,.2);border-radius:12px;font:inherit"></textarea><div class="chips" id="decchips">'+[1,2,3,4,5].map(function(i){return '<button type="button" data-r="'+i+'">'+esc(t("qr_d"+i))+'</button>'}).join("")+'</div><p class="msg err" id="decerr" style="display:none"></p><div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="decgo">'+esc(t("pb_decline"))+'</button><button class="btn alt" id="decno" style="color:var(--ink);border-color:rgba(16,25,43,.35)">'+esc(t("ap_back"))+'</button></div></div>';
  document.body.appendChild(m);
  document.getElementById("decno").onclick=function(){m.remove()};
  document.getElementById("decchips").onclick=function(e){var b=e.target.closest("button[data-r]");if(!b)return;document.getElementById("decr").value=t("qr_d"+b.getAttribute("data-r"));document.getElementById("decr").focus()};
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
  if((k==="car"||k==="guide_service")&&b.status==="confirmed")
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
    sb.from("listings").select("id,title,kind,attributes,buffer_hours").eq("id",id).single(),
    sb.from("availability_blocks").select("id,start_date,end_date,reason").eq("listing_id",id).order("start_date")]);
  if(!l)return;
  const inv=(l.attributes&&l.attributes.inventory)||1;
  const stock=["room","property","car","guide_service"].indexOf(l.kind)>-1;
  w.innerHTML='<div class="card" style="margin-top:18px;padding:18px"><h3>'+esc(T2("Availability","التوافر"))+': '+esc(l.title)+'</h3>'+
   (stock?'<form class="asg" onsubmit="return saveInventory(event,\''+id+'\')"><label>'+esc(T2("Units available (rooms, cars or guides of this type)","عدد الوحدات المتاحة"))+'</label><input name="n" type="number" min="1" max="500" value="'+esc(inv)+'"><button class="btn sm">'+esc(T2("Save","حفظ"))+'</button></form>':'')+
   (window.tfBufferForm?tfBufferForm(l):'')+'<div id="pcal" class="pcal"></div>'+
   '<p class="hint">'+esc(T2("Block dates when this is not available. Guests cannot book blocked dates.","احجب التواريخ التي لا يتوفر فيها هذا العرض. لا يمكن للضيوف الحجز فيها."))+'</p>'+
   '<form class="asg" onsubmit="return addBlock(event,\''+id+'\')"><input name="s" type="date" required><input name="e" type="date" required><input name="r" maxlength="80" placeholder="'+esc(T2("Reason (optional)","السبب (اختياري)"))+'"><button class="btn sm">'+esc(T2("Block dates","حجب التواريخ"))+'</button></form>'+
   '<div>'+((bl||[]).map(function(b){return '<p class="hint">'+esc(b.start_date)+' → '+esc(b.end_date)+(b.reason?' · '+esc(b.reason):'')+' <button class="btn sm alt" onclick="delBlock(\''+b.id+'\',\''+id+'\')">'+esc(T2("Remove","إزالة"))+'</button></p>'}).join("")||'<p class="hint">'+esc(T2("No blocked dates.","لا توجد تواريخ محجوبة."))+'</p>')+'</div></div>';
  if(!window.__cal||window.__cal.id!==id){var n=new Date();window.__cal={id:id,y:n.getFullYear(),m:n.getMonth()}}
  calRender();
  w.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function dkey(y,m,d){return y+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0")}
async function calRender(){
  var C=window.__cal,box=$("pcal");if(!C||!box)return;
  var first=dkey(C.y,C.m,1),last=dkey(C.y,C.m,new Date(C.y,C.m+1,0).getDate());
  const [{data:bl},{data:bk}]=await Promise.all([
    sb.from("availability_blocks").select("id,start_date,end_date").eq("listing_id",C.id).lte("start_date",last).gte("end_date",first),
    sb.from("bookings").select("status,starts_at,ends_at").eq("listing_id",C.id).in("status",["requested","confirmed","done"])]);
  var blocked={},booked={},reqd={};
  (bl||[]).forEach(function(b){for(var d=new Date(b.start_date+"T00:00:00Z");d<=new Date(b.end_date+"T00:00:00Z");d=new Date(d.getTime()+864e5))blocked[d.toISOString().slice(0,10)]=b.id});
  (bk||[]).forEach(function(b){var s0=(b.starts_at||"").slice(0,10),e0=(b.ends_at||b.starts_at||"").slice(0,10);if(!s0)return;for(var d=new Date(s0+"T00:00:00Z");d<=new Date(e0+"T00:00:00Z");d=new Date(d.getTime()+864e5)){var k=d.toISOString().slice(0,10);if(b.status==="requested")reqd[k]=1;else booked[k]=1}});
  var today=new Date().toISOString().slice(0,10),lead=(new Date(C.y,C.m,1).getDay()+6)%7,days=new Date(C.y,C.m+1,0).getDate();
  var mn=new Date(C.y,C.m,1).toLocaleDateString(undefined,{month:"long",year:"numeric"});
  var wk=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(function(x,i){return '<small>'+new Date(2024,0,1+i).toLocaleDateString(undefined,{weekday:"short"})+'</small>'}).join("");
  var cells="";for(var i=0;i<lead;i++)cells+='<span class="pcal-d empty"></span>';
  for(var d=1;d<=days;d++){var k=dkey(C.y,C.m,d),cl=k<today?"past":booked[k]?"bk":blocked[k]?"bl":reqd[k]?"rq":"";
    cells+='<button type="button" class="pcal-d '+cl+'" data-d="'+k+'" aria-label="'+k+(blocked[k]?" blocked":booked[k]?" booked":reqd[k]?" request":"")+'"'+(cl==="past"||cl==="bk"||cl==="rq"?" disabled":"")+'>'+d+'</button>'}
  box.innerHTML='<div class="pcal-h"><button type="button" class="btn sm alt" id="cprev">&lsaquo; '+esc(t("cal_prev"))+'</button><b>'+esc(mn)+'</b><button type="button" class="btn sm alt" id="cnext">'+esc(t("cal_next"))+' &rsaquo;</button></div><div class="pcal-g">'+wk+cells+'</div><div class="pcal-lg"><span><i style="background:#f3d9d7"></i>'+esc(t("cal_bl"))+'</span><span><i style="background:#d9ecf4"></i>'+esc(t("cal_bk"))+'</span><span><i style="background:#fff3cf"></i>'+esc(t("cal_rq"))+'</span></div><p class="hint">'+esc(t("cal_free"))+'</p>';
  $("cprev").onclick=function(){C.m--;if(C.m<0){C.m=11;C.y--}calRender()};
  $("cnext").onclick=function(){C.m++;if(C.m>11){C.m=0;C.y++}calRender()};
  box.querySelector(".pcal-g").onclick=async function(e){
    var b=e.target.closest("button[data-d]");if(!b||b.disabled)return;var k=b.getAttribute("data-d");
    if(blocked[k]){
      var row=(bl||[]).find(function(x){return x.start_date<=k&&x.end_date>=k});if(!row)return;
      var r=await sb.from("availability_blocks").delete().eq("id",row.id);if(r.error)return pmsg("err",r.error.message);
      var prev=new Date(new Date(k+"T00:00:00Z").getTime()-864e5).toISOString().slice(0,10),next=new Date(new Date(k+"T00:00:00Z").getTime()+864e5).toISOString().slice(0,10);
      if(row.start_date<k)await sb.from("availability_blocks").insert({listing_id:C.id,start_date:row.start_date,end_date:prev});
      if(row.end_date>k)await sb.from("availability_blocks").insert({listing_id:C.id,start_date:next,end_date:row.end_date});
    }else{
      var r2=await sb.from("availability_blocks").insert({listing_id:C.id,start_date:k,end_date:k});if(r2.error)return pmsg("err",r2.error.message);
    }
    openAvail(C.id);
  };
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
  b.innerHTML=peHtml(data,pay,pend);
}
function peHtml(data,pay,pend){
  var live=data.filter(function(x){return x.order_status==="paid"&&(x.booking_status==="confirmed"||x.booking_status==="done")});
  var mo={};live.forEach(function(x){var k=(x.starts_at||"").slice(0,7)||"-",o=mo[k]||(mo[k]={n:0,g:0,f:0,net:0});o.n++;o.g+=+x.gross_usd;o.f+=+x.fee_usd;o.net+=+x.net_usd});
  var $2=function(v){return "$"+(+v).toFixed(2)},td='style="padding:10px 12px"';
  var ks=Object.keys(mo).sort().reverse();
  var next='<div class="card" style="padding:16px;margin:8px 0"><small>'+esc(t("pe_next"))+'</small><div style="font-size:26px;font-weight:700">'+$2(pay)+'</div><p class="hint">'+esc(pay>0?t("pe_next_h"):t("pe_next_none"))+'</p></div>';
  var kp='<div class="kpis" style="display:flex;gap:12px;flex-wrap:wrap;margin:8px 0"><div class="kpi"><b>'+$2(pay)+'</b><small>'+esc(L3("Earned from done bookings","أرباح الحجوزات المكتملة"))+'</small></div><div class="kpi"><b>'+$2(pend)+'</b><small>'+esc(t("pe_paid_wait"))+'</small></div></div>';
  var mt='<h3 class="mt">'+esc(t("pe_month"))+'</h3><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:14px"><tr><th '+td+'>'+esc(L3("Month","الشهر"))+'</th><th '+td+'>'+esc(t("pe_bk"))+'</th><th '+td+'>'+esc(t("pe_gross"))+'</th><th '+td+'>'+esc(t("pe_fee"))+'</th><th '+td+'>'+esc(t("pe_net"))+'</th></tr>'+(ks.map(function(k){var o=mo[k];return '<tr style="border-top:1px solid #eee"><td '+td+'>'+esc(k)+'</td><td '+td+'>'+o.n+'</td><td '+td+'>'+$2(o.g)+'</td><td '+td+'>-'+$2(o.f)+'</td><td '+td+'><b>'+$2(o.net)+'</b></td></tr>'}).join("")||'<tr><td '+td+' colspan="5" class="hint">-</td></tr>')+'</table></div>';
  var bd='<h3 class="mt">'+esc(t("pe_all"))+'</h3><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:14px"><tr><th '+td+'>'+esc(L3("Service","الخدمة"))+'</th><th '+td+'>'+esc(L3("Date","التاريخ"))+'</th><th '+td+'>'+esc(t("pe_gross"))+'</th><th '+td+'>'+esc(t("pe_fee"))+'</th><th '+td+'>'+esc(t("pe_net"))+'</th><th '+td+'>'+esc(L3("Status","الحالة"))+'</th></tr>'+data.map(function(x){var on=x.order_status==="paid"&&(x.booking_status==="confirmed"||x.booking_status==="done");return '<tr style="border-top:1px solid #eee"><td '+td+'>'+esc(x.title)+'</td><td '+td+'>'+esc((x.starts_at||"").slice(0,10))+'</td><td '+td+'>'+(on?$2(x.gross_usd):'-')+'</td><td '+td+'>'+(on?'-'+$2(x.fee_usd):'-')+'</td><td '+td+'>'+(on?$2(x.net_usd):'-')+'</td><td '+td+'>'+esc(t("st_"+x.booking_status)||x.booking_status)+(x.order_status==="paid"?' · '+esc(t("tl_paid")):'')+'</td></tr>'}).join("")+'</table></div>';
  return next+kp+mt+bd;
}
function L3(en,ar){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?ar:en}
document.addEventListener("DOMContentLoaded",function(){setTimeout(loadPayouts,900)});
