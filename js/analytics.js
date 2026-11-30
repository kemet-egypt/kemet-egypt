// Admin analytics: all numbers come from the admin_stats() function (admins only).
function ane(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function anl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
function anBars(rows,key,color,label){
  var W=720,H=170,P=26,mx=Math.max.apply(null,rows.map(function(r){return +r[key]}).concat([1])),bw=(W-P*2)/rows.length;
  var bars=rows.map(function(r,i){var h=Math.round((+r[key]/mx)*(H-P*2)),x=P+i*bw;return '<rect x="'+(x+1).toFixed(1)+'" y="'+(H-P-h)+'" width="'+Math.max(bw-2,1).toFixed(1)+'" height="'+h+'" rx="2" fill="'+color+'"><title>'+ane(r.day+": "+r[key])+'</title></rect>'}).join("");
  return '<figure class="an-ch"><figcaption>'+ane(label)+' <small>(max '+Math.round(mx*100)/100+')</small></figcaption><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+ane(label)+'"><line x1="'+P+'" y1="'+(H-P)+'" x2="'+(W-P)+'" y2="'+(H-P)+'" stroke="#999"/>'+bars+'<text x="'+P+'" y="'+(H-6)+'" font-size="11" fill="#555">'+ane(rows[0].day)+'</text><text x="'+(W-P)+'" y="'+(H-6)+'" font-size="11" text-anchor="end" fill="#555">'+ane(rows[rows.length-1].day)+'</text></svg></figure>';
}
async function anLoad(days,boxId){
  var box=document.getElementById(boxId||"an");if(!box||typeof sb==="undefined"||!sb)return;
  if(!boxId){var u=(await sb.auth.getUser()).data.user;if(!u){location.href="login.html?next="+encodeURIComponent(location.pathname);return}}
  var r=await sb.rpc("admin_stats",{p_days:days||30});
  if(r.error){box.innerHTML='<h1>'+anl("Analytics","التحليلات")+'</h1><p class="msg err" style="display:block">'+anl("Admins only.","للأدمن فقط.")+'</p>';return}
  var s=r.data,f=s.funnel,pct=function(a,b){return b?Math.round(a/b*100)+"%":"-"},money=function(x){return "$"+Number(x||0).toFixed(2)};
  var card=function(k,v,sub){return '<div class="an-c"><small>'+ane(k)+'</small><b>'+ane(v)+'</b>'+(sub?'<span>'+ane(sub)+'</span>':'')+'</div>'};
  var list=function(rows,a,b){return rows.length?'<ol>'+rows.map(function(x){return '<li>'+ane(x[a])+(x.city&&a==="title"?' <small>'+ane(x.city)+'</small>':'')+' <b>'+x.bookings+'</b></li>'}).join("")+'</ol>':'<p class="hint">'+anl("No data yet.","لا توجد بيانات بعد.")+'</p>'};
  box.innerHTML=(boxId?'':'<h1>'+anl("Analytics","التحليلات")+'</h1>')+'<div class="tabs" role="group" aria-label="'+anl("Period","الفترة")+'">'+[7,30,90].map(function(d){return '<button type="button" class="'+(d===s.days?"on":"")+'" onclick="anLoad('+d+','+(boxId?"\'"+boxId+"\'":"null")+')">'+d+' '+anl("days","يوم")+'</button>'}).join("")+'</div>'+
   '<div class="an-g">'+card(anl("Booking requests","طلبات الحجز"),f.requested)+card(anl("Accepted","المقبولة"),f.accepted,pct(f.accepted,f.requested)+" "+anl("of requests","من الطلبات"))+card(anl("Paid","المدفوعة"),f.paid,pct(f.paid,f.accepted)+" "+anl("of accepted","من المقبولة"))+card(anl("Completed","المكتملة"),f.done)+card(anl("Booking value","قيمة الحجوزات"),money(s.revenue.gross))+card(anl("Platform fees","عمولة المنصة"),money(s.revenue.fees))+card(anl("Refund requests","طلبات الاسترداد"),s.refunds.requests,money(s.refunds.usd))+card(anl("Declined or expired","مرفوضة أو منتهية"),f.declined+f.expired)+card(anl("Users","المستخدمون"),s.users.total,"+"+s.users.new+" "+anl("new","جديد"))+card(anl("Partners","الشركاء"),s.partners.approved+"/"+s.partners.total,anl("approved","موافق عليهم"))+card(anl("Active listings","العروض النشطة"),s.listings.active+"/"+s.listings.total)+'</div>'+
   anBars(s.daily,"bookings","#126f8c",anl("Booking requests per day","طلبات الحجز يوميًا"))+anBars(s.daily,"revenue","#c9a24b",anl("Booking value per day (USD)","قيمة الحجوزات يوميًا (دولار)"))+
   '<div class="an-two"><div><h2>'+anl("Top services","أعلى الخدمات")+'</h2>'+list(s.top_listings,"title")+'</div><div><h2>'+anl("Top destinations","أعلى الوجهات")+'</h2>'+list(s.top_cities,"city")+'</div></div><p class="hint">'+anl("Counts use booking creation dates. Test bookings are included until removed.","الأرقام حسب تاريخ إنشاء الحجز. حجوزات الاختبار محسوبة حتى تُحذف.")+'</p>';
}
document.addEventListener("DOMContentLoaded",function(){var n=0,iv=setInterval(function(){if(typeof sb!=="undefined"&&sb||++n>40){clearInterval(iv);anLoad(30)}},150)});
