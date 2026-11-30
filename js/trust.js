// Listing page: "At a glance" (what is included, meeting point, cancellation) and a free-cancellation badge that follows the chosen date.
var TRK={"Air conditioning":"مكيف","Wi-Fi":"واي فاي","Massage seats":"مقاعد مساج","Leather seats":"مقاعد جلد","Child seat":"مقعد أطفال","Bottled water":"مياه","USB charging":"شحن USB","TV / entertainment":"تلفزيون / ترفيه","Fridge":"ثلاجة","Panoramic roof":"سقف بانورامي","Phone holder":"حامل هاتف","Luggage space":"مساحة حقائب","Transport included":"المواصلات مشمولة","Entrance tickets included":"التذاكر مشمولة","Lunch included":"الغداء مشمول","Hotel pickup":"الاستلام من الفندق","Photography":"تصوير","Private tour":"جولة خاصة","Licensed Egyptologist":"عالم مصريات مرخص","Kid friendly":"مناسب للأطفال","Breakfast":"إفطار","Pool":"مسبح","Beach":"شاطئ","Gym":"صالة رياضية","Spa":"سبا","TV":"تلفزيون","Minibar":"ميني بار","Balcony":"شرفة","Sea view":"إطلالة بحرية","Nile view":"إطلالة على النيل","Airport shuttle":"نقل من المطار","Parking":"موقف سيارات","Room service":"خدمة الغرف","Kitchen":"مطبخ","Washer":"غسالة","Garden":"حديقة","Elevator":"مصعد","24h security":"أمن 24 ساعة","Vegetarian options":"خيارات نباتية","Halal":"حلال","Outdoor seating":"جلسات خارجية","Live music":"موسيقى حية","Kids menu":"قائمة أطفال","Reservations needed":"يلزم الحجز","Delivery":"توصيل","Meals included":"وجبات مشمولة","Equipment included":"المعدات مشمولة","Guide included":"مرشد مشمول"};
function trl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
function tre(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function trFreeUntil(day){
  var el=document.getElementById("trfree");if(!el)return;
  if(!day){el.innerHTML="&#10003; "+tre(trl("Free cancellation up to 48 hours before the start","إلغاء مجاني حتى 48 ساعة قبل البدء"));el.className="tr-free";return}
  var st=new Date(day+"T00:00:00Z"),fu=new Date(st.getTime()-48*36e5);
  if(fu.getTime()>Date.now()){el.className="tr-free";el.innerHTML="&#10003; "+tre(trl("Free cancellation until ","إلغاء مجاني حتى "))+"<b>"+tre(fu.toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}))+"</b>"}
  else{el.className="tr-free late";el.textContent=trl("This date is within 48 hours: 50% refund from 24 to 48 hours, none under 24 hours.","التاريخ ده خلال 48 ساعة: استرداد 50% من 24 لـ 48 ساعة، ولا استرداد أقل من 24 ساعة.")}
}
function trGlance(){
  if(typeof CUR==="undefined"||!CUR||document.getElementById("tr-glance"))return false;
  var anchor=document.getElementById("ltrust");if(!anchor)return false;
  var A=CUR.attributes||{},inc=Object.keys(A).filter(function(k){return A[k]===true}).map(function(k){return trl(k,TRK[k]||k)}),meet=A["Meeting point"];
  var h='<div id="tr-glance" class="tr-glance"><h3>'+tre(trl("At a glance","نظرة سريعة"))+'</h3><div id="trfree" class="tr-free"></div><dl>'+
   (inc.length?'<div><dt>'+tre(trl("Included and features","المشمول والمزايا"))+'</dt><dd>'+inc.map(function(x){return '<span class="tr-chip">'+tre(x)+'</span>'}).join("")+'</dd></div>':'')+
   '<div><dt>'+tre(trl("Meeting point","نقطة اللقاء"))+'</dt><dd>'+tre(meet||trl("Agreed in chat once the partner accepts. You can also set a pickup place on your booking.","يتم الاتفاق عليها في الشات بعد قبول الشريك. وتقدر تحدد مكان الاستلام من حجزك."))+'</dd></div>'+
   '<div><dt>'+tre(trl("Cancellation","الإلغاء"))+'</dt><dd>'+tre(trl("48 hours or more before: full refund. 24 to 48 hours: 50%. Under 24 hours: no refund.","قبل 48 ساعة أو أكتر: استرداد كامل. من 24 لـ 48 ساعة: 50%. أقل من 24 ساعة: لا استرداد."))+' <a href="refund.html">'+tre(trl("Refund policy","سياسة الاسترداد"))+'</a></dd></div>'+
   '<div><dt>'+tre(trl("Booking","الحجز"))+'</dt><dd>'+tre(trl("The partner accepts or declines first. You pay only after they accept.","الشريك يقبل أو يرفض الأول. بتدفع بعد ما يقبل."))+'</dd></div></dl></div>';
  anchor.insertAdjacentHTML("beforebegin",h);
  var f=document.getElementById("bf");trFreeUntil(f&&f.from&&f.from.value);
  if(f&&f.from)f.from.addEventListener("change",function(){trFreeUntil(f.from.value)});
  return true;
}
document.addEventListener("DOMContentLoaded",function(){if(!document.getElementById("detail"))return;var n=0,iv=setInterval(function(){if(trGlance()||++n>40)clearInterval(iv)},250)});
// Test-mode notice (bottom bar, dismissible per session)
document.addEventListener("DOMContentLoaded",function(){
  if(sessionStorage.getItem("trdemo")||/\/(admin|share)/.test(location.pathname))return;
  var d=document.createElement("div");d.className="tr-demo";d.innerHTML=tre(trl("Test mode: payments are simulated, no real money is taken. ","وضع تجريبي: الدفع تجريبي ولا يتم خصم أي أموال حقيقية. "))+'<a href="howto.html">'+tre(trl("How to test Kemet","إزاي تجرّب كيميت"))+'</a><button aria-label="close">&times;</button>';
  d.querySelector("button").onclick=function(){sessionStorage.setItem("trdemo","1");d.remove()};var ft=document.querySelector("footer");if(ft)ft.parentNode.insertBefore(d,ft);else document.body.appendChild(d);
});
// Accessibility fixes applied on every page: names for unlabeled controls, a main landmark, a skip link.
function trA11y(){
  document.querySelectorAll("select#lang").forEach(function(s){if(!s.getAttribute("aria-label"))s.setAttribute("aria-label",trl("Language","اللغة"))});
  document.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]),textarea,select").forEach(function(e){
    if(e.getAttribute("aria-label")||e.getAttribute("aria-labelledby")||(e.id&&document.querySelector('label[for="'+e.id+'"]'))||e.closest("label"))return;
    var p=e.previousElementSibling;if(p&&p.tagName==="LABEL"&&p.textContent.trim()){e.setAttribute("aria-label",p.textContent.trim());return}
    e.setAttribute("aria-label",e.getAttribute("placeholder")||e.getAttribute("title")||({email:"Email",password:"Password",tel:"Phone",date:"Date",search:"Search"}[e.type])||e.name||"Field")});
  document.querySelectorAll("a").forEach(function(a){
    if(a.getAttribute("aria-label")||a.textContent.trim()||a.querySelector("img[alt]:not([alt=''])"))return;
    var c=a.closest("article,li,.card,div"),h=c&&c.querySelector("h1,h2,h3,h4,b");a.setAttribute("aria-label",(h&&h.textContent.trim())||trl("Open","فتح"))});
  document.querySelectorAll("button").forEach(function(b){if(!b.textContent.trim()&&!b.getAttribute("aria-label")&&!b.getAttribute("title"))b.setAttribute("aria-label",trl("Button","زر"))});
  var m=document.querySelector("main,[role=main]");
  if(!m){var h=document.querySelector("header"),n=h&&h.nextElementSibling;while(n&&/^(SCRIPT|STYLE|NAV)$/.test(n.tagName))n=n.nextElementSibling;if(n&&n.tagName!=="FOOTER"){n.setAttribute("role","main");m=n}}
  if(m&&!m.id)m.id="main-content";
  if(m&&!document.querySelector(".skip-link")){var s=document.createElement("a");s.className="skip-link";s.href="#"+m.id;s.textContent=trl("Skip to content","تخطى إلى المحتوى");s.addEventListener("click",function(){m.setAttribute("tabindex","-1");m.focus()});document.body.insertBefore(s,document.body.firstChild)}
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(trA11y,900);setTimeout(trA11y,3500)});
// Offline ticket copies are removed when the user signs out.
document.addEventListener("DOMContentLoaded",function(){var n=0,iv=setInterval(function(){if(typeof sb!=="undefined"&&sb&&sb.auth){clearInterval(iv);sb.auth.onAuthStateChange(function(ev){if(ev==="SIGNED_OUT")Object.keys(localStorage).filter(function(k){return k.indexOf("kc_tk_")===0}).forEach(function(k){localStorage.removeItem(k)})})}else if(++n>40)clearInterval(iv)},250)});
// Partner dashboard: link to calendar and statement
document.addEventListener("DOMContentLoaded",function(){if(!/partner-dashboard/.test(location.pathname))return;var n=0,iv=setInterval(function(){var t=document.getElementById("pdtabs");if(t&&!document.getElementById("ps-link")){clearInterval(iv);t.insertAdjacentHTML("beforeend",'<a id="ps-link" class="pdt" role="link" style="text-decoration:none;display:inline-block" href="partner-statement.html">'+tre(trl("Calendar and statement","التقويم والكشف"))+'</a>')}else if(++n>60)clearInterval(iv)},400)});
