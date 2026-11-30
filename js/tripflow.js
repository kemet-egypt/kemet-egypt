// ---- trip stages, pickup code, share link, reschedule, buffer, notification settings
function tl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
function te(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
var TF_STAGES=["on_way","arrived","started","finished"];
function tfStageName(s){return {on_way:tl("Driver on the way","السائق في الطريق"),arrived:tl("Arrived","وصل"),started:tl("Trip started","الرحلة بدأت"),finished:tl("Finished","انتهت")}[s]||tl("Confirmed","مؤكد")}
function tfModal(html){var m=document.createElement("div");m.className="modal";m.innerHTML='<div class="form" style="padding:22px;max-width:420px;width:100%">'+html+'</div>';document.body.appendChild(m);m.addEventListener("click",function(e){if(e.target===m)m.remove()});return m}
// tourist box inside each booking card
function tfTouristBox(x){
  if(x.t!=="b"||!x.pk||x.status!=="confirmed")return "";
  var cur=x.pk.trip_stage,idx=TF_STAGES.indexOf(cur),dots=["confirmed"].concat(TF_STAGES).map(function(s,i){var on=i<=idx+1;return '<span class="tf-dot'+(on?" on":"")+'">'+te(s==="confirmed"?tl("Confirmed","مؤكد"):tfStageName(s))+'</span>'}).join("");
  return '<div class="tf-box" data-tfb="'+te(x.id)+'"><div class="tf-steps">'+dots+'</div>'+
   '<p class="tf-code"><b>'+tl("Pickup code","كود الاستلام")+':</b> <span data-tfcode="'+te(x.id)+'">…</span> <small>'+(x.pk.code_verified?tl("Confirmed by your driver","تم التأكيد من السائق"):tl("Show it to your driver at pickup","اعرضه على السائق عند الاستلام"))+'</small></p>'+
   '<div class="tf-act"><button class="btn sm alt" onclick="tfShare(\''+te(x.id)+'\')">'+tl("Share my trip","شارك رحلتي")+'</button><button class="btn sm alt" onclick="tfResched(\''+te(x.id)+'\')">'+tl("Change date","غيّر الموعد")+'</button></div><div data-tfrr="'+te(x.id)+'"></div><div class="msg" data-tfm="'+te(x.id)+'"></div></div>';
}
async function tfHydrate(){
  if(typeof sb==="undefined"||!sb)return;
  var els=document.querySelectorAll("[data-tfcode]:not(.tf-c)");
  els.forEach(async function(e){e.classList.add("tf-c");var r=await sb.rpc("my_pickup_code",{p_booking:e.dataset.tfcode});e.textContent=r.data||"-"});
  if(document.querySelector("[data-tfrr]:not([data-done])")){document.querySelectorAll("[data-tfrr]").forEach(function(e){e.dataset.done=1});var q=await sb.from("reschedule_requests").select("booking_id,new_starts_at,status,reason,created_at").order("created_at",{ascending:false});var seen={};(q.data||[]).forEach(function(r){if(seen[r.booking_id])return;seen[r.booking_id]=1;var h=document.querySelector('[data-tfrr="'+r.booking_id+'"]');if(!h)return;
    h.innerHTML=r.status==="pending"?'<p class="hint">'+tl("Date change requested: ","طلب تغيير الموعد: ")+te(r.new_starts_at.slice(0,10))+' · '+tl("waiting for the partner","في انتظار الشريك")+'</p>':(r.status==="declined"?'<p class="hint">'+tl("Date change declined. ","تم رفض تغيير الموعد. ")+te(r.reason||"")+'</p>':"")})}
}
async function tfShare(b){
  var loc=confirm(tl("Also show your approximate live location (about 100 m) on the link? Cancel = status only.","تعرض موقعك التقريبي المباشر (حوالي 100 متر) على الرابط؟ إلغاء = الحالة فقط.")),r=await sb.rpc("create_trip_share",{p_booking:b,p_location:loc}),m=document.querySelector('[data-tfm="'+b+'"]');
  if(r.error){if(m){m.className="msg err";m.textContent=r.error.message}return}
  var url=location.origin+location.pathname.replace(/[^\/]*$/,"")+"share.html?t="+r.data;
  try{navigator.clipboard.writeText(url).catch(function(){})}catch(e){}
  if(m){m.className="msg ok";m.innerHTML=tl("Link copied. Anyone with it can see your trip status until a few hours after it ends. ","تم نسخ الرابط. أي شخص معه الرابط يشوف حالة رحلتك لحد ساعات بعد ما تنتهي. ")+'<a href="'+te(url)+'" target="_blank" rel="noopener">'+tl("Open","فتح")+'</a> · <a href="#" onclick="tfStopShare(\''+b+'\');return false">'+tl("Stop sharing","إيقاف المشاركة")+'</a>'}
}
async function tfStopShare(b){await sb.rpc("stop_trip_share",{p_booking:b});var m=document.querySelector('[data-tfm="'+b+'"]');if(m){m.className="msg ok";m.textContent=tl("Sharing stopped.","تم إيقاف المشاركة.")}}
function tfResched(b){
  var m=tfModal('<h3>'+tl("Change the date","تغيير الموعد")+'</h3><p class="hint">'+tl("Pick the new start date. The partner must accept. Same price and same length. Allowed until 24 hours before the start.","اختر تاريخ البداية الجديد. لازم الشريك يوافق. نفس السعر ونفس المدة. متاح لحد 24 ساعة قبل البداية.")+'</p><input id="tf-d" type="date" style="width:100%;padding:10px;border-radius:12px;border:1px solid rgba(16,25,43,.2)" min="'+new Date(Date.now()+864e5*2).toISOString().slice(0,10)+'"><div class="msg" id="tf-dm"></div><p><button class="btn" id="tf-go">'+tl("Send request","إرسال الطلب")+'</button> <button class="btn alt" id="tf-no">'+tl("Cancel","إلغاء")+'</button></p>');
  m.querySelector("#tf-no").onclick=function(){m.remove()};
  m.querySelector("#tf-go").onclick=async function(){var d=m.querySelector("#tf-d").value,o=m.querySelector("#tf-dm");if(!d){o.className="msg err";o.textContent=tl("Pick a date","اختر تاريخ");return}
    var r=await sb.rpc("request_reschedule",{p_booking:b,p_start:d});if(r.error){o.className="msg err";o.textContent=r.error.message;return}o.className="msg ok";o.textContent=tl("Request sent.","تم إرسال الطلب.");setTimeout(function(){m.remove();tfHydrate()},900)};
}
// partner buttons + reschedule requests
function tfPartnerBtns(b){
  var s=b.trip_stage,h=[],id=te(b.id);
  if(!s)h.push('<button class="btn sm" onclick="tfStage(\''+id+'\',\'on_way\')">'+tl("On my way","في الطريق")+'</button>');
  if(!s||s==="on_way")h.push('<button class="btn sm alt" onclick="tfStage(\''+id+'\',\'arrived\')">'+tl("Arrived","وصلت")+'</button>');
  if(s!=="started"&&s!=="finished")h.push('<button class="btn sm alt" onclick="tfCode(\''+id+'\')">'+tl("Enter pickup code","أدخل كود الاستلام")+'</button>');
  if(s==="arrived")h.push('<button class="btn sm alt" onclick="if(confirm(\''+tl("Start without the customer code?","تبدأ بدون كود العميل؟")+'\'))tfStage(\''+id+'\',\'started\')">'+tl("Start without code","ابدأ بدون كود")+'</button>');
  if(s==="started")h.push('<button class="btn sm" onclick="tfStage(\''+id+'\',\'finished\')">'+tl("Finish trip","إنهاء الرحلة")+'</button>');
  return (s?'<span class="pill">'+te(tfStageName(s))+(b.code_verified?" ✓":"")+'</span>':"")+h.join("");
}
async function tfStage(id,s){var r=await sb.rpc("set_trip_stage",{p_booking:id,p_stage:s});if(r.error){alert(r.error.message);return}if(typeof renderPartnerBookings==="function")renderPartnerBookings()}
function tfCode(id){
  var m=tfModal('<h3>'+tl("Pickup code","كود الاستلام")+'</h3><p class="hint">'+tl("Ask the customer for the 4-digit code in their Kemet app.","اطلب من العميل الكود المكوّن من 4 أرقام من تطبيق كيميت.")+'</p><input id="tf-c" inputmode="numeric" maxlength="4" style="width:100%;padding:12px;font-size:1.4rem;letter-spacing:.4em;text-align:center;border-radius:12px;border:1px solid rgba(16,25,43,.2)"><div class="msg" id="tf-cm"></div><p><button class="btn" id="tf-go">'+tl("Confirm","تأكيد")+'</button> <button class="btn alt" id="tf-no">'+tl("Cancel","إلغاء")+'</button></p>');
  m.querySelector("#tf-no").onclick=function(){m.remove()};
  m.querySelector("#tf-go").onclick=async function(){var o=m.querySelector("#tf-cm"),r=await sb.rpc("verify_pickup_code",{p_booking:id,p_code:m.querySelector("#tf-c").value});if(r.error){o.className="msg err";o.textContent=r.error.message;return}
    if(!r.data){o.className="msg err";o.textContent=tl("Wrong code","الكود غلط");return}m.remove();if(typeof renderPartnerBookings==="function")renderPartnerBookings()}
}
async function tfPartnerRR(){
  var w=document.getElementById("pbook");if(!w||typeof sb==="undefined"||!w.querySelector("[data-tfp]:not([data-rrq])"))return;
  w.querySelectorAll("[data-tfp]").forEach(function(a){a.dataset.rrq=1});
  var q=await sb.from("reschedule_requests").select("id,booking_id,new_starts_at,created_at").eq("status","pending");
  (q.data||[]).forEach(function(r){var art=w.querySelector('[data-tfp="'+r.booking_id+'"]');if(!art||art.querySelector('[data-rr="'+r.id+'"]'))return;
    var d=document.createElement("div");d.className="tf-rr";d.dataset.rr=r.id;d.innerHTML='<b>'+tl("Date change request","طلب تغيير موعد")+':</b> '+te(r.new_starts_at.slice(0,10))+' <button class="btn sm" onclick="tfRR(\''+r.id+'\',true)">'+tl("Accept","قبول")+'</button> <button class="btn sm alt" onclick="tfRR(\''+r.id+'\',false)">'+tl("Decline","رفض")+'</button>';art.appendChild(d)});
}
async function tfRR(id,ok){var reason=null;if(!ok){reason=prompt(tl("Reason for declining","سبب الرفض"));if(!reason)return}
  var r=await sb.rpc("respond_reschedule",{p_request:id,p_accept:ok,p_reason:reason});if(r.error){alert(r.error.message);return}if(typeof renderPartnerBookings==="function")renderPartnerBookings()}
function tfBufferForm(l){return '<form class="asg" onsubmit="return tfBuf(event,\''+te(l.id)+'\')"><label>'+tl("Buffer between bookings (hours)","فاصل بين الحجوزات (ساعات)")+'</label><input name="h" type="number" min="0" max="48" value="'+te(l.buffer_hours||0)+'"><button class="btn sm">'+tl("Save","حفظ")+'</button></form>'}
async function tfBuf(e,id){e.preventDefault();var r=await sb.rpc("set_buffer",{p_listing:id,p_hours:+e.target.h.value});alert(r.error?r.error.message:tl("Saved","تم الحفظ"));return false}
// notification settings (account > notifications)
async function tfPrefs(){
  var host=document.getElementById("v-alerts");if(!host||typeof sb==="undefined"||!sb||document.getElementById("tf-prefs")||window.__tfpBusy)return;window.__tfpBusy=1;
  var u=(await sb.auth.getUser()).data.user;if(!u){window.__tfpBusy=0;return}
  var r=await sb.from("notif_prefs").select("*").eq("user_id",u.id).maybeSingle(),p=r.data||{email_enabled:true,push_enabled:true,quiet_from:null,quiet_to:null};window.__np=p;
  var hrs=function(sel){var o='<option value="">'+tl("Off","بدون")+'</option>';for(var i=0;i<24;i++)o+='<option value="'+i+'"'+(sel===i?" selected":"")+'>'+(i<10?"0":"")+i+':00</option>';return o};
  var d=document.createElement("div");d.id="tf-prefs";d.className="tf-prefs";
  d.innerHTML='<h3>'+tl("Notification settings","إعدادات الإشعارات")+'</h3><label><input type="checkbox" id="np-e"'+(p.email_enabled?" checked":"")+'> '+tl("Email me about my bookings","ابعتلي إيميل عن حجوزاتي")+'</label><label><input type="checkbox" id="np-p"'+(p.push_enabled?" checked":"")+'> '+tl("Device pop-ups while Kemet is open","إشعارات الجهاز أثناء فتح كيميت")+'</label><p class="hint">'+tl("Quiet hours (Cairo time) for device pop-ups","ساعات الهدوء (توقيت القاهرة) لإشعارات الجهاز")+'</p><div class="tf-q"><select id="np-f">'+hrs(p.quiet_from)+'</select><span>→</span><select id="np-t">'+hrs(p.quiet_to)+'</select></div><button class="btn sm" id="np-s">'+tl("Save","حفظ")+'</button> <span id="np-m" class="hint"></span>';
  var first=host.querySelector(".ap-row");(first||host).insertAdjacentElement(first?"afterend":"afterbegin",d);
  d.querySelector("#np-s").onclick=async function(){var f=d.querySelector("#np-f").value,t2=d.querySelector("#np-t").value,row={user_id:u.id,email_enabled:d.querySelector("#np-e").checked,push_enabled:d.querySelector("#np-p").checked,quiet_from:f===""?null:+f,quiet_to:t2===""?null:+t2,updated_at:new Date().toISOString()};
    var s=await sb.from("notif_prefs").upsert(row);window.__np=row;d.querySelector("#np-m").textContent=s.error?s.error.message:tl("Saved","تم الحفظ")};
}
async function tfLoadPrefs(){if(window.__np||typeof sb==="undefined"||!sb)return;try{var u=(await sb.auth.getUser()).data.user;if(!u)return;var r=await sb.from("notif_prefs").select("*").eq("user_id",u.id).maybeSingle();window.__np=r.data||{}}catch(e){}}
function tfQuiet(){var p=window.__np;if(!p)return false;if(p.push_enabled===false)return true;if(p.quiet_from==null||p.quiet_to==null)return false;var h=+new Date().toLocaleString("en-GB",{hour:"2-digit",hour12:false,timeZone:"Africa/Cairo"}),a=p.quiet_from,b=p.quiet_to;return a<=b?(h>=a&&h<b):(h>=a||h<b)}
document.addEventListener("DOMContentLoaded",function(){tfLoadPrefs();setTimeout(tfPrefs,900);
  new MutationObserver(function(){clearTimeout(window.__tfT);window.__tfT=setTimeout(function(){tfHydrate();tfPartnerRR();tfPrefs()},200)}).observe(document.body,{childList:true,subtree:true})});
