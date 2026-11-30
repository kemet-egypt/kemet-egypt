// ---- public shared-trip page: stage and live position only
var SH={map:null,mk:null,fit:false};
function she(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function shl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
async function shLoad(){
  var tk=new URLSearchParams(location.search).get("t"),w=document.getElementById("shw");if(!w)return;
  var r=tk?await sb.rpc("shared_trip",{p_token:tk}):{data:null};
  if(!r.data){w.innerHTML='<h2>'+shl("This link is not active","الرابط ده مش شغال")+'</h2><p class="hint">'+shl("The trip ended or sharing was stopped.","الرحلة انتهت أو تم إيقاف المشاركة.")+'</p>';document.getElementById("shmap").classList.add("hidden");return}
  var d=r.data,stg={on_way:shl("Driver on the way","السائق في الطريق"),arrived:shl("Driver arrived","السائق وصل"),started:shl("Trip started","الرحلة بدأت"),finished:shl("Trip finished","الرحلة انتهت")}[d.stage]||shl("Confirmed, not started yet","مؤكدة ولسه مابدأتش");
  var age=d.updated_at?Math.round((Date.now()-new Date(d.updated_at).getTime())/1000):null;
  w.innerHTML='<h2>'+she(d.title)+'</h2><p class="hint">'+she(d.city||"")+'</p><div class="dgfacts"><div><b>'+shl("Status","الحالة")+'</b>'+she(stg)+'</div><div><b>'+shl("Live location","الموقع المباشر")+'</b>'+(age==null?shl("Not shared right now","غير مشارك حاليًا"):shl("Approximate, updated ","تقريبي، آخر تحديث ")+age+"s")+'</div></div><p class="hint">'+shl("Shared by the traveler. Updates every 10 seconds.","مشاركة من المسافر. يتحدث كل 10 ثواني.")+'</p>';
  var mb=document.getElementById("shmap");
  if(d.lat!=null){mb.classList.remove("hidden");if(!window.L){await new Promise(function(res){var c=document.createElement("link");c.rel="stylesheet";c.href="vendor/leaflet/leaflet.css";document.head.appendChild(c);var s=document.createElement("script");s.src="vendor/leaflet/leaflet.js";s.onload=res;document.head.appendChild(s)})}
    if(!SH.map){SH.map=L.map("shmap").setView([d.lat,d.lng],14);L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(SH.map);SH.mk=L.marker([d.lat,d.lng]).addTo(SH.map)}else{SH.mk.setLatLng([d.lat,d.lng]);SH.map.panTo([d.lat,d.lng])}}
  else mb.classList.add("hidden");
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(function(){shLoad();setInterval(shLoad,10000)},200)});
