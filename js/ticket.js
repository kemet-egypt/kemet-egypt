// E-ticket: booking reference, QR with the pickup code, exact cancellation deadlines. Print or save as PDF from the browser.
function tke(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function tkl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
function tkWhen(d){return d.toLocaleDateString(undefined,{weekday:"short",year:"numeric",month:"short",day:"numeric"})+" "+d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}
async function tkLoad(){
  var box=document.getElementById("tk");if(!box||typeof sb==="undefined"||!sb)return;
  var id=new URLSearchParams(location.search).get("id");
  var b=null,code=null,offline=false,CK="kc_tk_"+id;
  try{
    var u=(await sb.auth.getUser()).data.user;if(!u){location.href="login.html?next="+encodeURIComponent(location.pathname+location.search);return}
    var r=id?await sb.from("bookings").select("id,status,starts_at,ends_at,guests,total_usd,pickup_place,dropoff_place,pickup_time,driver_name,vehicle_label,order_id,listings(title,city,kind,attributes)").eq("id",id).eq("tourist_id",u.id).maybeSingle():{};
    if(r.error)throw new Error(r.error.message);
    b=r.data;
    if(b)code=b.status==="confirmed"?(await sb.rpc("my_pickup_code",{p_booking:b.id})).data:null;
    if(b)try{localStorage.setItem(CK,JSON.stringify({b:b,code:code,ts:Date.now()}))}catch(e){}
  }catch(e){
    try{var c=JSON.parse(localStorage.getItem(CK)||"null");if(c){b=c.b;code=c.code;offline=c.ts}}catch(e2){}
  }
  if(!b){box.innerHTML='<h1>'+tkl("Ticket not found","التذكرة غير موجودة")+'</h1><p class="hint">'+tkl("Open it from My bookings while signed in as the traveler.","افتحها من حجوزاتي وأنت مسجل دخول بحساب المسافر.")+'</p><a class="btn" href="app.html#bookings">'+tkl("My bookings","حجوزاتي")+'</a>';return}
  var L=b.listings||{},ref="KMT-"+b.id.slice(0,8).toUpperCase();
  var st=new Date(b.starts_at),free=new Date(st.getTime()-48*36e5),half=new Date(st.getTime()-24*36e5),live=b.status==="confirmed"||b.status==="done";
  var stl={requested:tkl("Waiting for the partner to accept","في انتظار قبول الشريك"),confirmed:tkl("Confirmed","مؤكدة"),done:tkl("Completed","تمت"),cancelled:tkl("Cancelled","ملغاة"),declined:tkl("Declined by the partner","رفضها الشريك"),expired:tkl("Expired","منتهية")}[b.status]||b.status;
  var qr="";
  if(code&&window.qrcode){var q=qrcode(0,"M");q.addData("KEMET:"+b.id+":"+code);q.make();qr='<div class="tk-qr">'+q.createSvgTag({cellSize:5,margin:2,scalable:true})+'</div>'}
  var meet=(L.attributes&&L.attributes["Meeting point"])||b.pickup_place||"";
  var rows=[[tkl("Date","التاريخ"),b.starts_at?(/T00:00:00/.test(b.starts_at)?st.toLocaleDateString(undefined,{weekday:"short",year:"numeric",month:"short",day:"numeric",timeZone:"UTC"}):tkWhen(st)):"-"],[tkl("Guests","الأشخاص"),b.guests||1],[tkl("Meeting point","نقطة اللقاء"),meet||tkl("Agreed in chat after confirmation","يتم الاتفاق عليها في الشات بعد التأكيد")],[tkl("Total","الإجمالي"),"$"+Number(b.total_usd||0).toFixed(2)]];
  if(b.driver_name)rows.splice(3,0,[tkl("Driver or guide","السائق أو المرشد"),b.driver_name+(b.vehicle_label?" · "+b.vehicle_label:"")]);
  box.innerHTML=(offline?'<p class="msg" style="display:block;max-width:760px;margin:0 auto 12px;background:#fff6dc;color:#6a4b00">'+tkl("Offline copy saved ","نسخة بدون إنترنت محفوظة ")+tke(new Date(offline).toLocaleString())+'</p>':'')+'<article class="tk"><div class="tk-h"><div><small>KEMET E-TICKET</small><h1>'+tke(L.title||"")+'</h1><p class="hint">'+tke(L.city||"")+'</p></div><div class="tk-ref"><small>'+tkl("Booking reference","رقم الحجز")+'</small><b>'+tke(ref)+'</b><span class="pill s-'+tke(b.status)+'">'+tke(stl)+'</span></div></div>'+
   '<div class="tk-b"><dl>'+rows.map(function(x){return '<div><dt>'+tke(x[0])+'</dt><dd>'+tke(x[1])+'</dd></div>'}).join("")+'</dl>'+
   (code?'<div class="tk-c">'+qr+'<p><small>'+tkl("Pickup code","كود الاستلام")+'</small><b class="tk-code">'+tke(code)+'</b><small>'+tkl("Show this to your driver or guide.","اعرضه على السائق أو المرشد.")+'</small></p></div>':'<div class="tk-c"><p class="hint">'+(b.status==="requested"?tkl("The pickup code and QR appear here once the partner accepts.","كود الاستلام والـQR يظهروا هنا بعد ما الشريك يقبل."):tkl("No pickup code for this booking.","مفيش كود استلام لهذا الحجز."))+'</p></div>')+'</div>'+
   (b.status==="requested"||b.status==="confirmed"?'<div class="tk-p"><b>'+tkl("Cancellation","الإلغاء")+'</b><ul><li>'+tkl("Full refund until ","استرداد كامل حتى ")+tke(tkWhen(free))+'</li><li>'+tkl("50% refund until ","استرداد 50% حتى ")+tke(tkWhen(half))+'</li><li>'+tkl("No refund after that.","لا استرداد بعد ذلك.")+'</li></ul><small>'+tkl("Kemet reviews and processes refunds. See the Refunds page.","كيميت بتراجع الاسترداد وتنفذه. راجع صفحة الاسترداد.")+'</small></div>':'')+
   '<p class="hint tk-f">'+tkl("Test mode: no real payment is taken on this site.","وضع تجريبي: لا يتم خصم أي أموال حقيقية على هذا الموقع.")+'</p></article>'+
   '<div class="payrow tk-a"><button class="btn" onclick="window.print()">'+tkl("Print / Save as PDF","طباعة / حفظ PDF")+'</button>'+(live&&window.kcCalBtn?kcCalBtn(L.title||"Kemet",b.starts_at,b.ends_at,meet,b.id):"")+'<a class="btn alt" href="app.html#bookings">'+tkl("My bookings","حجوزاتي")+'</a></div>';
}
document.addEventListener("DOMContentLoaded",function(){var n=0,iv=setInterval(function(){if((typeof sb!=="undefined"&&sb&&window.qrcode)||++n>40){clearInterval(iv);tkLoad()}},150)});
