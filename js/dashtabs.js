// ---- Partner dashboard tabs: Overview, Listings, Bookings, Earnings, Messages, Profile
const PDT=[["ov",["Overview","نظرة عامة"]],["ls",["Listings","العروض"]],["bk",["Bookings","الحجوزات"]],["er",["Earnings","الأرباح"]],["ms",["Messages","الرسائل"]],["pr",["Profile","الملف"]]];
let PDCUR="ov";
function pdTabs(){
  const nav=document.getElementById("pdtabs");if(!nav)return;
  nav.innerHTML=PDT.map(t=>'<button type="button" role="tab" class="pdt'+(t[0]===PDCUR?" on":"")+'" aria-selected="'+(t[0]===PDCUR)+'" onclick="pdGo(\''+t[0]+'\')">'+esc(T2(t[1][0],t[1][1]))+(t[0]==="ms"?'<span class="kc-badge hidden" id="pdt-ms-b"></span>':'')+(t[0]==="bk"&&window.__reqN?'<span class="nb" aria-label="new requests">'+window.__reqN+'</span>':'')+'</button>').join("");
  PDT.forEach(t=>{const p=document.getElementById("pane_"+t[0]);if(p)p.classList.toggle("hidden",t[0]!==PDCUR)})}
function pdGo(k){PDCUR=k;history.replaceState(null,"","#"+k);pdTabs();if(k==="ov")pdOverview();if(k==="ms")pdMessages();if(k==="pr")pdProfile();window.scrollTo({top:Math.max(0,document.getElementById("pdtabs").getBoundingClientRect().top+scrollY-80),behavior:"smooth"})}
async function pdOverview(){
  const box=document.getElementById("pd-kpis");if(!box||!P)return;
  const [l,b,n,pay]=await Promise.all([sb.from("listings").select("id",{count:"exact",head:true}).eq("partner_id",P.id).eq("active",true),
    sb.from("bookings").select("id",{count:"exact",head:true}).eq("status","requested"),
    sb.from("notifications").select("id",{count:"exact",head:true}).eq("read",false),sb.rpc("my_partner_payouts")]);
  let due=0;(pay.data||[]).forEach(x=>{if(x.order_status==="paid"&&x.booking_status==="done")due+=Number(x.net_usd)});
  const K=[[l.count||0,T2("Live listings","عروض منشورة"),"ls"],[b.count||0,T2("New booking requests","طلبات حجز جديدة"),"bk"],["$"+due.toFixed(2),T2("Payable now","مستحق الآن"),"er"],[n.count||0,T2("Unread notifications","إشعارات غير مقروءة"),"pr"]];
  box.innerHTML=K.map(k=>'<button type="button" class="pdkc" onclick="pdGo(\''+k[2]+'\')"><b>'+esc(k[0])+'</b><small>'+esc(k[1])+'</small></button>').join("");
  const nt=document.getElementById("pd-ovnote");if(nt)nt.innerHTML=(l.count?'':'<div class="pw-banner"><b>'+esc(T2("Next step","الخطوة التالية"))+'</b><p>'+esc(T2("Add your first listing so guests can book you. Choose the Listings tab.","أضف أول عرض ليتمكن الضيوف من حجزك. افتح تبويب العروض."))+'</p></div>')}
async function pdMessages(){
  const box=document.getElementById("pd-msgs");if(!box)return;
  const {data}=await sb.from("bookings").select("id,status,starts_at,listings(title)").in("status",["confirmed","done"]).order("created_at",{ascending:false}).limit(60);
  let h='<button type="button" class="sp-row" data-kcsup="1" onclick="kcOpenSupport()"><div class="sp-top"><b>'+esc(T2("Kemet Support","دعم كيميت"))+'</b></div><div class="sp-last">'+esc(T2("Ask us anything, report a problem or a dispute","اسألنا أو أبلغ عن مشكلة أو نزاع"))+'</div></button>';
  h+=(data||[]).map(b=>{const tt=(b.listings&&b.listings.title)||"";return '<button type="button" class="sp-row" data-kcb="'+b.id+'" onclick="kcOpenChat(\''+b.id+'\',\''+esc(tt.replace(/[\x27"]/g,""))+'\')"><div class="sp-top"><b>'+esc(tt)+'</b><span class="kc-pill-s">'+esc(t(b.status==="requested"?"st_wait":"st_"+b.status)||b.status)+'</span></div><div class="sp-last">'+esc((b.starts_at||"").slice(0,10))+' · '+esc(T2("Open the chat with this guest","افتح المحادثة مع هذا الضيف"))+'</div></button>'}).join("")||'<p class="hint">'+esc(T2("No bookings yet. Guest chats open here once you accept a booking.","لا توجد حجوزات بعد. تظهر محادثات الضيوف هنا عند وصول حجز."))+'</p>';
  box.innerHTML=h;if(window.kcBadges)kcBadges();if(window.kcSupportBadge)kcSupportBadge()}
function pdProfile(){
  const b=document.getElementById("pd-prof");if(!b||!P)return;const ok=P.status==="approved",A=P.address||{};
  b.innerHTML='<div class="pw-rv" style="cursor:default"><small>'+esc(T2("Verification","التوثيق"))+'</small><span>'+(ok?kcVerifiedBadge(20)+' '+esc(T2("Verified by Kemet","موثّق من كيميت")):esc(t("st_"+P.status)||P.status))+'</span></div><div class="pw-rv" style="cursor:default"><small>'+esc(T2("Business","النشاط"))+'</small><span>'+esc((P.business_name||"")+" · "+(P.city||""))+'</span></div><div class="pw-rv" style="cursor:default"><small>'+esc(T2("Phone","الهاتف"))+'</small><span dir="ltr">'+esc(P.phone||"-")+'</span></div><div class="pw-rv" style="cursor:default"><small>'+esc(T2("Address","العنوان"))+'</small><span>'+esc([A.governorate,A.city,A.area,A.building].filter(Boolean).join(", ")||"-")+'</span></div><p class="hint">&#128274; '+esc(T2("Your ID number and documents are private. Only you and the Kemet review team can see them.","رقم بطاقتك ومستنداتك خاصة. لا يراها إلا أنت وفريق المراجعة."))+'</p>'}
function pdInitTabs(){
  const pub=document.getElementById("publish");if(!pub||pub.classList.contains("hidden")||!document.getElementById("pdtabs"))return false;
  const h=(location.hash||"").slice(1);if(PDT.some(t=>t[0]===h))PDCUR=h;
  pdTabs();if(PDCUR==="ov")pdOverview();if(PDCUR==="ms")pdMessages();if(PDCUR==="pr")pdProfile();
  const o=window.applyI18n;if(o&&!o.__d){const n=function(){o.apply(this,arguments);pdTabs();if(PDCUR==="ov")pdOverview();if(PDCUR==="pr")pdProfile()};n.__d=1;window.applyI18n=n}
  return true}
let pdTry=0;const pdIv=setInterval(()=>{pdTry++;
  const pp=document.getElementById("ppay"),er=document.getElementById("pane_er");if(pp&&er&&pp.parentNode&&pp.parentNode.parentNode!==er){er.appendChild(pp.parentNode)}
  if(!window.__pdt&&pdInitTabs())window.__pdt=1;
  if(pdTry>60||(window.__pdt&&pp&&er&&er.contains(pp)))clearInterval(pdIv)},500);
