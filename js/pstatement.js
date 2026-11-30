// Partner calendar (bookings and blocked days) and earnings statement (table, CSV, print).
function pse(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function psl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
var PS={bk:[],bl:[],m:new Date(),rows:[],ls:{}};
function psIso(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function psCal(){
  var y=PS.m.getFullYear(),mo=PS.m.getMonth(),first=new Date(y,mo,1),days=new Date(y,mo+1,0).getDate(),off=(first.getDay()+6)%7,cells="";
  var names=[psl("Mon","الإثنين"),psl("Tue","الثلاثاء"),psl("Wed","الأربعاء"),psl("Thu","الخميس"),psl("Fri","الجمعة"),psl("Sat","السبت"),psl("Sun","الأحد")];
  for(var i=0;i<off;i++)cells+='<div class="pc-d pc-e"></div>';
  for(var d=1;d<=days;d++){
    var iso=y+"-"+String(mo+1).padStart(2,"0")+"-"+String(d).padStart(2,"0"),ev=[];
    PS.bk.forEach(function(b){if(!b.starts_at||!/^(requested|confirmed|done)$/.test(b.status))return;var s=b.starts_at.slice(0,10),e=(b.ends_at||b.starts_at).slice(0,10);if(iso>=s&&iso<=e)ev.push('<span class="pc-b pc-'+pse(b.status)+'" title="'+pse((b.listings&&b.listings.title)||"")+'">'+pse(((b.listings&&b.listings.title)||"").slice(0,18))+'</span>')});
    var blocked=PS.bl.filter(function(x){return iso>=x.start_date&&iso<=x.end_date});
    blocked.forEach(function(x){ev.push('<span class="pc-b pc-blocked" title="'+pse(x.reason||"")+'">'+pse(psl("Blocked","محجوز"))+'</span>')});
    cells+='<div class="pc-d'+(iso===psIso(new Date())?" pc-today":"")+'"><b>'+d+'</b>'+ev.join("")+'</div>'}
  document.getElementById("pcal").innerHTML='<div class="pc-h"><button class="btn sm alt" type="button" onclick="psMove(-1)" aria-label="'+pse(psl("Previous month","الشهر السابق"))+'">&lsaquo;</button><b>'+pse(PS.m.toLocaleDateString(undefined,{month:"long",year:"numeric"}))+'</b><button class="btn sm alt" type="button" onclick="psMove(1)" aria-label="'+pse(psl("Next month","الشهر التالي"))+'">&rsaquo;</button></div><div class="pc-g">'+names.map(function(n){return '<div class="pc-w">'+pse(n)+'</div>'}).join("")+cells+'</div><p class="hint">'+pse(psl("Blue: requested. Green: confirmed. Gold: done. Grey: days you blocked.","أزرق: مطلوب. أخضر: مؤكد. ذهبي: تم. رمادي: أيام حظرتها."))+'</p>';
}
function psMove(n){PS.m=new Date(PS.m.getFullYear(),PS.m.getMonth()+n,1);psCal()}
function psStmt(){
  var f=document.getElementById("pfrom").value,t=document.getElementById("pto").value;
  PS.rows=PS.bk.filter(function(b){var d=(b.starts_at||"").slice(0,10);return /^(confirmed|done)$/.test(b.status)&&(!f||d>=f)&&(!t||d<=t)}).sort(function(a,b){return String(a.starts_at).localeCompare(String(b.starts_at))});
  var tot={g:0,f:0,n:0,done:0};
  PS.rows.forEach(function(b){var g=+b.total_usd||0,fe=+b.platform_fee_usd||0;tot.g+=g;tot.f+=fe;tot.n+=g-fe;if(b.status==="done")tot.done+=g-fe});
  var m=function(x){return "$"+x.toFixed(2)};
  document.getElementById("pst").innerHTML=PS.rows.length?'<div class="tw"><table class="itab"><thead><tr><th>'+pse(psl("Date","التاريخ"))+'</th><th>'+pse(psl("Service","الخدمة"))+'</th><th>'+pse(psl("Status","الحالة"))+'</th><th>'+pse(psl("Booking","الحجز"))+'</th><th>'+pse(psl("Kemet fee","عمولة كيميت"))+'</th><th>'+pse(psl("Your share","نصيبك"))+'</th></tr></thead><tbody>'+PS.rows.map(function(b){var g=+b.total_usd||0,fe=+b.platform_fee_usd||0;return '<tr><td>'+pse((b.starts_at||"").slice(0,10))+'</td><td>'+pse((b.listings&&b.listings.title)||"")+'</td><td>'+pse(b.status==="done"?psl("Done","تم"):psl("Confirmed","مؤكد"))+'</td><td>'+m(g)+'</td><td>'+m(fe)+'</td><td>'+m(g-fe)+'</td></tr>'}).join("")+'</tbody><tfoot><tr><th colspan="3">'+pse(psl("Total","الإجمالي"))+'</th><th>'+m(tot.g)+'</th><th>'+m(tot.f)+'</th><th>'+m(tot.n)+'</th></tr></tfoot></table></div><p class="hint">'+pse(psl("Payable once a booking is done: ","المستحق بعد اكتمال الحجز: "))+'<b>'+m(tot.done)+'</b></p>':'<p class="hint">'+pse(psl("No confirmed or done bookings in this period.","لا توجد حجوزات مؤكدة أو مكتملة في هذه الفترة."))+'</p>'
}
function psCsv(){
  var q=function(v){return '"'+String(v==null?"":v).replace(/"/g,'""')+'"'},l=[["date","service","status","booking_usd","kemet_fee_usd","your_share_usd"].join(",")];
  PS.rows.forEach(function(b){var g=+b.total_usd||0,fe=+b.platform_fee_usd||0;l.push([q((b.starts_at||"").slice(0,10)),q((b.listings&&b.listings.title)||""),q(b.status),g.toFixed(2),fe.toFixed(2),(g-fe).toFixed(2)].join(","))});
  var a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+l.join("\n")],{type:"text/csv;charset=utf-8"}));a.download="kemet-statement-"+psIso(new Date())+".csv";document.body.appendChild(a);a.click();a.remove();
}
async function psLoad(){
  var box=document.getElementById("ps");if(!box||typeof sb==="undefined"||!sb)return;
  var u=(await sb.auth.getUser()).data.user;if(!u){location.href="login.html?next="+encodeURIComponent(location.pathname);return}
  var p=await sb.from("partners").select("id,business_name").eq("user_id",u.id).maybeSingle();
  if(!p.data){box.innerHTML='<h1>'+pse(psl("Calendar and statement","التقويم والكشف"))+'</h1><p class="hint">'+pse(psl("This page is for partner accounts.","الصفحة دي لحسابات الشركاء."))+'</p>';return}
  var r=await Promise.all([sb.from("bookings").select("id,status,starts_at,ends_at,total_usd,platform_fee_usd,listings(title)").order("starts_at",{ascending:false}).limit(500),sb.from("listings").select("id").eq("partner_id",p.data.id),sb.rpc("my_balance"),sb.from("withdrawals").select("amount_usd,status,method,created_at").order("created_at",{ascending:false}).limit(10)]);
  PS.bk=r[0].data||[];var ids=(r[1].data||[]).map(function(x){return x.id}),bal=r[2].data||{};
  if(ids.length){var bl=await sb.from("availability_blocks").select("start_date,end_date,reason,listing_id").in("listing_id",ids);PS.bl=bl.data||[]}
  var now=new Date(),first=psIso(new Date(now.getFullYear(),now.getMonth(),1)),last=psIso(new Date(now.getFullYear(),now.getMonth()+1,0)),m=function(x){return "$"+Number(x||0).toFixed(2)};
  box.innerHTML='<h1>'+pse(psl("Calendar and statement","التقويم والكشف"))+'</h1><p class="hint">'+pse(p.data.business_name)+' · <a href="partner-dashboard.html">'+pse(psl("Back to dashboard","العودة للوحة"))+'</a></p>'+
   '<div class="an-g"><div class="an-c"><small>'+pse(psl("Available","متاح"))+'</small><b>'+m(bal.available)+'</b></div><div class="an-c"><small>'+pse(psl("Pending (confirmed)","قيد الانتظار (مؤكد)"))+'</small><b>'+m(bal.pending)+'</b></div><div class="an-c"><small>'+pse(psl("Withdrawn","تم سحبه"))+'</small><b>'+m(bal.withdrawn)+'</b></div><div class="an-c"><small>'+pse(psl("Withdrawal requested","سحب مطلوب"))+'</small><b>'+m(bal.requested)+'</b></div></div>'+
   '<h2>'+pse(psl("Calendar","التقويم"))+'</h2><div id="pcal" class="pcal"></div>'+
   '<h2>'+pse(psl("Earnings statement","كشف الأرباح"))+'</h2><div class="ss-bar"><label>'+pse(psl("From","من"))+' <input id="pfrom" type="date" value="'+first+'" onchange="psStmt()"></label><label>'+pse(psl("To","إلى"))+' <input id="pto" type="date" value="'+last+'" onchange="psStmt()"></label><button class="btn sm" type="button" onclick="psCsv()">'+pse(psl("Download CSV","تحميل CSV"))+'</button><button class="btn sm alt" type="button" onclick="window.print()">'+pse(psl("Print / Save as PDF","طباعة / PDF"))+'</button></div><div id="pst"></div>';
  psCal();psStmt();
}
document.addEventListener("DOMContentLoaded",function(){var n=0,iv=setInterval(function(){if(typeof sb!=="undefined"&&sb||++n>40){clearInterval(iv);psLoad()}},150)});
