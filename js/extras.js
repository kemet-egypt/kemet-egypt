// ---- compare tray, compare page, recently viewed, add-to-calendar links
function kl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
function xe(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function lsGet(k){try{return JSON.parse(localStorage.getItem(k)||"[]")}catch(e){return[]}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
// compare (max 3, stored on this device)
function cmpList(){return lsGet("kc_cmp")}
function cmpToggle(id){var l=cmpList(),i=l.indexOf(id);if(i>=0)l.splice(i,1);else{if(l.length>=3){alert(kl("You can compare up to 3 services.","تقدر تقارن لحد 3 خدمات."));return}l.push(id)}lsSet("kc_cmp",l);cmpPaint()}
function cmpPaint(){
  var l=cmpList();
  document.querySelectorAll("[data-cmp]").forEach(function(b){var on=l.indexOf(b.dataset.cmp)>=0;b.classList.toggle("on",on);b.setAttribute("aria-pressed",String(on));b.textContent=on?kl("✓ Comparing","✓ في المقارنة"):kl("Compare","قارن")});
  var tr=document.getElementById("cmp-tray");
  if(!l.length){if(tr)tr.remove();return}
  if(!tr){tr=document.createElement("div");tr.id="cmp-tray";document.body.appendChild(tr)}
  tr.innerHTML='<span>'+kl("Compare","مقارنة")+' ('+l.length+'/3)</span><a class="btn sm" href="compare.html">'+kl("Compare now","قارن الآن")+'</a><button type="button" class="btn sm alt" onclick="lsSet(\'kc_cmp\',[]);cmpPaint()">'+kl("Clear","مسح")+'</button>';
}
function cmpDecorate(){
  document.querySelectorAll('a.ap-card[href*="listing.html?id="],a[href^="listing.html?id="].card,.lcard a[href*="listing.html?id="]').forEach(function(a){
    var card=a.closest(".ap-card,.card,.lcard")||a;if(card.querySelector("[data-cmp]"))return;
    var m=(a.getAttribute("href")||"").match(/id=([0-9a-f-]{36})/);if(!m)return;
    var b=document.createElement("button");b.type="button";b.className="cmp-btn";b.dataset.cmp=m[1];
    b.onclick=function(e){e.preventDefault();e.stopPropagation();cmpToggle(m[1])};
    (card.querySelector(".ap-ph")||card).appendChild(b);
  });
  var lid=/listing\.html$/.test(location.pathname)&&new URLSearchParams(location.search).get("id"),cr=document.querySelector(".crumb");
  if(lid&&cr&&!document.querySelector(".cmp-inline")){var b=document.createElement("button");b.type="button";b.className="cmp-btn cmp-inline";b.style.cssText="position:static;margin-inline-start:12px;border:1px solid #14213d";b.dataset.cmp=lid;b.onclick=function(){cmpToggle(lid)};cr.appendChild(b)}
  cmpPaint();
}
// recently viewed
function rvTrack(){var m=location.pathname.match(/listing\.html$/)&&new URLSearchParams(location.search).get("id");if(!m)return;var l=lsGet("kc_rv").filter(function(x){return x!==m});l.unshift(m);lsSet("kc_rv",l.slice(0,8))}
async function rvRender(){
  var host=document.getElementById("rv-row");if(!host||typeof sb==="undefined"||!sb)return;
  var ids=lsGet("kc_rv");if(!ids.length){host.innerHTML="";return}
  var r=await sb.from("listings_ranked").select("*").in("id",ids);var rows=(r.data||[]).sort(function(a,b){return ids.indexOf(a.id)-ids.indexOf(b.id)});
  if(!rows.length||typeof dCard!=="function"){host.innerHTML="";return}
  host.innerHTML='<div class="ap-row"><h2 class="ap-h">'+kl("Recently viewed","شاهدتها مؤخرًا")+'</h2></div><div class="ap-grid">'+rows.slice(0,4).map(dCard).join("")+'</div>';cmpDecorate();
}
// compare page
async function cmpInit(){
  var root=document.getElementById("cmp");if(!root)return;var ids=cmpList();
  if(ids.length<1){root.innerHTML='<p class="hint">'+kl("Nothing to compare yet. Tap Compare on 2 or 3 services.","لسه مفيش حاجة للمقارنة. اضغط قارن على خدمتين أو 3.")+' <a href="listings.html">'+kl("Browse services","تصفح الخدمات")+'</a></p>';return}
  var r=await sb.from("listings_ranked").select("*").in("id",ids);var rows=(r.data||[]).sort(function(a,b){return ids.indexOf(a.id)-ids.indexOf(b.id)});
  if(typeof loadSettings==="function")try{await loadSettings()}catch(e){}
  var price=function(l){return l.price_usd==null?kl("On request","عند الطلب"):(typeof moneyText==="function"?moneyText(l.price_usd):(typeof money==="function"?money(+l.price_usd):("$"+l.price_usd)))+(l.price_unit==="per_night"?" / "+kl("night","ليلة"):"")};
  var yes=kl("Yes","نعم"),no="-";
  var attrs={};rows.forEach(function(l){Object.keys(l.attributes||{}).forEach(function(k){if(["sample","Sample"].indexOf(k)<0&&typeof l.attributes[k]!=="object")attrs[k]=1})});
  var spec=[[kl("Type","النوع"),function(l){return t("kn_"+l.kind)||l.kind}],[kl("City","المدينة"),function(l){return l.city||no}],[kl("Price","السعر"),price],[kl("Rating","التقييم"),function(l){return l.rating_count?"★ "+(+l.rating_avg).toFixed(1)+" ("+l.rating_count+")":no}],[kl("Verified partner","شريك موثق"),function(l){return l.p_verified?yes:no}],[kl("Fast replies","رد سريع"),function(l){return l.fast_reply?yes:no}],[kl("Trips done","رحلات منفذة"),function(l){return l.trips_done||0}]];
  Object.keys(attrs).slice(0,12).forEach(function(k){spec.push([(typeof attrName==="function"?attrName(k):k),function(l){var v=(l.attributes||{})[k];if(v==null)return no;if(typeof attrVal==="function")return String(attrVal(v));return (v===true||v==="true"?yes:String(v))}])});
  var h='<div class="cmp-scroll"><table class="cmp"><thead><tr><th></th>'+rows.map(function(l){return '<th dir="auto"><a href="listing.html?id='+xe(l.id)+'"><span class="cmp-ph" style="background-image:url('+xe((l.photos&&l.photos[0])||"")+')"></span>'+xe(l.title)+'</a><br><button class="btn sm alt" onclick="cmpToggle(\''+xe(l.id)+'\');cmpInit()">'+kl("Remove","إزالة")+'</button></th>'}).join("")+'</tr></thead><tbody>'+
   spec.map(function(s){return '<tr><th scope="row">'+xe(s[0])+'</th>'+rows.map(function(l){return '<td>'+xe(s[1](l))+'</td>'}).join("")+'</tr>'}).join("")+'</tbody></table></div>';
  root.innerHTML=h;
}
// add to calendar: .ics file + Google Calendar link
function kcCalBtn(title,startIso,endIso,place,id){
  if(!startIso)return "";
  var d=function(s){return s.replace(/[-:]/g,"").slice(0,8)},s=d(startIso),e0=endIso||startIso,e=new Date(Date.UTC(+e0.slice(0,4),+e0.slice(5,7)-1,+e0.slice(8,10)+1)).toISOString().slice(0,10).replace(/-/g,"");
  var ics=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Kemet//EN","BEGIN:VEVENT","UID:"+id+"@kemet-egypt.onrender.com","DTSTAMP:"+new Date().toISOString().replace(/[-:]/g,"").slice(0,15)+"Z","DTSTART;VALUE=DATE:"+s,"DTEND;VALUE=DATE:"+e,"SUMMARY:"+String(title).replace(/[,;\n]/g," "),"LOCATION:"+String(place||"").replace(/[,;\n]/g," "),"END:VEVENT","END:VCALENDAR"].join("\r\n");
  var g="https://calendar.google.com/calendar/render?action=TEMPLATE&text="+encodeURIComponent("Kemet: "+title)+"&dates="+s+"/"+e+"&location="+encodeURIComponent(place||"");
  return '<a class="btn sm alt" download="kemet-booking.ics" href="data:text/calendar;charset=utf-8,'+encodeURIComponent(ics)+'">'+kl("Add to calendar (.ics)","أضف للتقويم (.ics)")+'</a><a class="btn sm alt" target="_blank" rel="noopener" href="'+xe(g)+'">Google Calendar</a>';
}
document.addEventListener("DOMContentLoaded",function(){
  rvTrack();cmpInit();setTimeout(rvRender,400);
  cmpDecorate();new MutationObserver(function(){clearTimeout(window.__cmpT);window.__cmpT=setTimeout(cmpDecorate,120)}).observe(document.body,{childList:true,subtree:true});
  var s=document.getElementById("lang");if(s)s.addEventListener("change",function(){setTimeout(function(){cmpPaint();cmpInit()},100)});
});
