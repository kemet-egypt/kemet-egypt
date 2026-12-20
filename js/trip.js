// ---- trip builder, cart, currency and checkout
let FX={base:"USD",rates:{USD:1},as_of:""}, FEE=10, CCY="USD", ITEMS=[], TRIP=null;
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
async function loadSettings(){
  const {data}=await sb.from("platform_settings").select("key,value");
  (data||[]).forEach(function(r){if(r.key==="fx")FX=r.value;if(r.key==="fees")FEE=+r.value.platform_fee_pct||10});
  CCY=localStorage.getItem("cur")||"USD";if(!FX.rates[CCY])CCY="USD";
}
function money(usd){const r=FX.rates[CCY]||1;const v=usd*r;return v.toLocaleString(undefined,{maximumFractionDigits:2,minimumFractionDigits:2})+" "+CCY}
async function draftTrip(create){
  const {data:{user}}=await sb.auth.getUser();if(!user)return null;
  const {data}=await sb.from("trips").select("*").eq("user_id",user.id).eq("status","draft").order("created_at",{ascending:false}).limit(1);
  if(data&&data.length)return data[0];
  if(!create)return null;
  const r=await sb.from("trips").insert({user_id:user.id,title:"My trip"}).select().single();
  return r.data;
}
async function addToTrip(listingId,day,nights,guests){
  const tr=await draftTrip(true);if(!tr)throw new Error(t("e_login"));
  const {error}=await sb.from("trip_items").insert({trip_id:tr.id,listing_id:listingId,day:day,nights:nights||1,guests:guests||1});
  if(error)throw error;return tr;
}
function lineUsd(it){const l=it.listings||{};if(l.price_usd==null)return null;const n=(l.price_unit==="per_night")?(Number(it.nights)||1):1;return (it.__eff!=null?it.__eff:+l.price_usd)*n}
async function loadTrip(){
  const box=document.getElementById("tbox");if(!box||!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user){location.href="login.html?next=trip.html";return}
  await loadSettings();
  TRIP=await draftTrip(false);
  const sel=document.getElementById("cur");
  sel.innerHTML=Object.keys(FX.rates).map(function(c){return '<option '+(c===CCY?'selected':'')+'>'+c+'</option>'}).join("");
  if(!TRIP){ITEMS=[];return renderTrip()}
  const {data}=await sb.from("trip_items").select("*,listings(title,city,kind,price_usd,price_unit)").eq("trip_id",TRIP.id).order("day");
  ITEMS=data||[];
  await Promise.all(ITEMS.map(async function(it){const l=it.listings||{};if(l.price_usd==null)return;try{const r=await sb.rpc("eff_price",{p_listing:it.listing_id,p_day:it.day,p_base:l.price_usd});if(r.data!=null)it.__eff=+r.data}catch(e){}}));
  renderTrip();
}
function setCur(c){CCY=c;localStorage.setItem("cur",c);renderTrip()}
function renderTrip(){
  const box=document.getElementById("tbox"),sum=document.getElementById("tsum"),btn=document.getElementById("cbtn");
  if(!ITEMS.length){box.innerHTML='<div class="empty"><p class="hint">'+esc(t("tr_empty"))+'</p><a class="btn" href="listings.html">'+esc(t("nav_market"))+'</a></div>';sum.innerHTML="";btn.classList.add("hidden");return}
  let sub=0,unpriced=false;
  let lastDay="",dayNo=0;
  const dayName=function(d){if(!d)return L2("No date yet","بدون تاريخ");const t2=new Date(d+"T00:00:00");if(isNaN(t2.getTime()))return L2("No date yet","بدون تاريخ");return t2.toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"short"})};
  box.innerHTML=ITEMS.map(function(it){
    const l=it.listings||{},line=lineUsd(it);if(line==null)unpriced=true;else sub+=line;
    let head="";if(it.day!==lastDay){lastDay=it.day;dayNo++;head='<h3 class="dayh">'+esc(L2("Day","اليوم"))+' '+dayNo+' · '+esc(dayName(it.day))+'</h3>'}
    return head+'<article class="bk"><div><b>'+esc(l.title)+'</b><p class="hint">'+esc(l.city||"")+'</p>'+
      '<div class="trow"><label>'+esc(t("mk_from"))+'<input type="date" value="'+esc(it.day)+'" min="'+new Date().toISOString().slice(0,10)+'" onchange="upd(\''+it.id+'\',\'day\',this.value)"></label>'+
      (l.price_unit==="per_night"?'<label>'+esc(t("tr_nights"))+'<input type="number" min="1" max="60" value="'+it.nights+'" onchange="upd(\''+it.id+'\',\'nights\',+this.value)"></label>':'')+
      '<label>'+esc(t("d_guests"))+'<input type="number" min="1" max="50" value="'+it.guests+'" onchange="upd(\''+it.id+'\',\'guests\',+this.value)"></label>'+
      '<label>'+esc(L2("Note","ملاحظة"))+'<input type="text" maxlength="200" value="'+esc(it.note||"")+'" onchange="upd(\''+it.id+'\',\'note\',this.value)"></label>'+
      '<span class="mv"><button class="btn sm alt" title="'+esc(L2("One day earlier","يوم أبكر"))+'" onclick="shiftDay(\''+it.id+'\',-1)">&minus;1d</button><button class="btn sm alt" title="'+esc(L2("One day later","يوم أبعد"))+'" onclick="shiftDay(\''+it.id+'\',1)">+1d</button></span></div></div>'+
      '<div class="bkr"><b>'+(line==null?esc(t("mk_ask")):esc(money(line)))+'</b><button class="btn sm alt" onclick="rm(\''+it.id+'\')">'+esc(t("tr_remove"))+'</button></div></article>';
  }).join("");
  const fee=sub*FEE/100;
  sum.innerHTML='<div class="sumrow"><span>'+esc(t("tr_sub"))+'</span><b>'+esc(money(sub))+'</b></div><div class="sumrow"><span>'+esc(t("tr_fee"))+' ('+FEE+'%)</span><b>'+esc(money(fee))+'</b></div><div class="sumrow tot"><span>'+esc(t("tr_total"))+'</span><b>'+esc(money(sub+fee))+'</b></div><p class="hint">'+esc(t("tr_fx"))+' '+esc(FX.as_of||"")+'. '+esc(t("tr_pay_note"))+'</p>'+(unpriced?'<p class="msg err" style="display:block">'+esc(t("tr_unpriced"))+'</p>':'');
  btn.classList.toggle("hidden",unpriced);
}
async function upd(id,field,val){
  const patch={};patch[field]=val;
  const {error}=await sb.from("trip_items").update(patch).eq("id",id);
  if(error){alert(error.message)}
  loadTrip();
}
async function rm(id){await sb.from("trip_items").delete().eq("id",id);loadTrip()}
async function checkout(){
  const btn=document.getElementById("cbtn");btn.disabled=true;
  const {data,error}=await sb.rpc("checkout_trip",{p_trip:TRIP.id,p_currency:CCY});
  btn.disabled=false;
  const m=document.getElementById("msg");
  if(error){m.className="msg err";m.textContent=error.message;return}
  location.href="invoice.html?id="+data;
}
document.addEventListener("DOMContentLoaded",function(){if(document.getElementById("tbox"))setTimeout(loadTrip,80)});

function L2(en,ar){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?ar:en}
async function shiftDay(id,delta){
  const it=ITEMS.find(function(x){return x.id===id});if(!it)return;
  // An item added without a date starts from today, so the first tap gives a real date
  // instead of Invalid Date.
  const base=it.day?new Date(it.day+"T00:00:00"):new Date();
  const d=isNaN(base.getTime())?new Date():base;
  if(!it.day&&delta>0)d.setDate(d.getDate()+1);else d.setDate(d.getDate()+delta);
  const nd=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  if(nd<new Date().toISOString().slice(0,10)){alert(L2("That date is in the past","هذا التاريخ في الماضي"));return}
  upd(id,"day",nd);
}

// ---- smart planner: city, dates, people and budget in, a full plan out (room + car + guide) from real approved listings
var PLAN=null;
async function plannerInit(){
  var box=document.getElementById("planner");if(!box||!sb)return;
  const {data:cs}=await sb.from("listings_ranked").select("city").not("city","is",null).limit(300);
  var cities=Array.from(new Set((cs||[]).map(function(x){return x.city}).filter(Boolean))).sort();
  var today=new Date().toISOString().slice(0,10);
  box.innerHTML='<h2>'+esc(L2("Plan it for me","خطّطلي الرحلة"))+'</h2><p class="hint">'+esc(L2("Tell us where, when and your budget. We pick the best-rated available room, car and guide for you.","قولنا فين ومتى وميزانيتك. هنختارلك أحسن أوضة وعربية ومرشد متاحين."))+'</p>'+
   '<form id="pf" class="pf" onsubmit="buildPlan(event)"><label>'+esc(L2("City","المدينة"))+'<input name="city" list="pcities" required placeholder="Cairo"><datalist id="pcities">'+cities.map(function(c){return '<option value="'+esc(c)+'">'}).join("")+'</datalist></label>'+
   '<label>'+esc(L2("Arrive","الوصول"))+'<input name="from" type="date" min="'+today+'" required></label><label>'+esc(L2("Nights","الليالي"))+'<input name="nights" type="number" min="1" max="14" value="3"></label>'+
   '<label>'+esc(L2("People","الأشخاص"))+'<input name="guests" type="number" min="1" max="20" value="2"></label><label>'+esc(L2("Budget (USD, total)","الميزانية (دولار، إجمالي)"))+'<input name="budget" type="number" min="20" step="10" value="400" required></label>'+
   '<div class="pk"><label><input type="checkbox" name="room" checked> '+esc(L2("Stay","إقامة"))+'</label><label><input type="checkbox" name="car" checked> '+esc(L2("Car","عربية"))+'</label><label><input type="checkbox" name="guide" checked> '+esc(L2("Guide","مرشد"))+'</label></div>'+
   '<button class="btn">'+esc(L2("Build my plan","اعمللي الخطة"))+'</button></form><div id="pout"></div>';
}
async function buildPlan(e){
  e.preventDefault();var f=e.target,out=document.getElementById("pout");out.innerHTML='<p class="hint">…</p>';
  var city=f.city.value.trim(),from=f.from.value,nights=Math.max(1,+f.nights.value||1),guests=Math.max(1,+f.guests.value||1),budget=+f.budget.value;
  var to=new Date(from+"T00:00:00");to.setDate(to.getDate()+nights);var toS=to.getFullYear()+"-"+String(to.getMonth()+1).padStart(2,"0")+"-"+String(to.getDate()).padStart(2,"0");
  const {data}=await sb.from("listings_ranked").select("id,title,kind,city,price_usd,price_unit,attributes,rank_score,rating_avg,rating_count,p_verified").ilike("city","%"+city+"%").not("price_usd","is",null).order("rank_score",{ascending:false}).limit(80);
  var av=null;try{const r=await sb.rpc("available_listing_ids",{p_from:from,p_to:toS});if(Array.isArray(r.data))av=new Set(r.data.map(function(x){return typeof x==="string"?x:Object.values(x)[0]}))}catch(er){}
  var pool=(data||[]).filter(function(l){return !av||av.has(l.id)}).filter(function(l){var g=l.attributes&&+l.attributes.guests;return !g||g>=guests||l.kind==="guide_service"});
  var groups=[];
  if(f.room.checked)groups.push(pool.filter(function(l){return l.kind==="room"||l.kind==="property"}).slice(0,5));
  if(f.car.checked)groups.push(pool.filter(function(l){return l.kind==="car"}).slice(0,5));
  if(f.guide.checked)groups.push(pool.filter(function(l){return l.kind==="guide_service"}).slice(0,5));
  groups=groups.filter(function(g){return g.length});
  if(!groups.length){out.innerHTML='<p class="msg err">'+esc(L2("No available services found for that city and dates. Try other dates or another city.","مفيش خدمات متاحة للمدينة والتواريخ دي. جرّب تواريخ تانية أو مدينة تانية."))+'</p>';return}
  var all=[].concat.apply([],groups);
  await Promise.all(all.map(async function(l){l.__d=1;try{const r=await sb.rpc("eff_price",{p_listing:l.id,p_day:from,p_base:l.price_usd});l.__p=r.data!=null?+r.data:+l.price_usd}catch(er){l.__p=+l.price_usd}l.__c=l.__p*(l.price_unit==="per_night"?nights:1)}));
  var cap=budget/(1+FEE/100),best=null,cheap=null;
  (function rec(i,pick,cost,score){
    if(i===groups.length){if(!cheap||cost<cheap.cost)cheap={pick:pick.slice(),cost:cost};if(cost<=cap&&(!best||score>best.score))best={pick:pick.slice(),cost:cost,score:score};return}
    groups[i].forEach(function(l){pick.push(l);rec(i+1,pick,cost+l.__c,score+(+l.rank_score||0));pick.pop()})
  })(0,[],0,0);
  var pick=best||cheap,over=!best;PLAN={pick:pick.pick,from:from,nights:nights,guests:guests};
  var sub=pick.cost,fee=sub*FEE/100;
  out.innerHTML=(over?'<p class="msg err">'+esc(L2("Nothing fits that budget. This is the cheapest option we found.","مفيش حاجة داخلة في الميزانية دي. ده أرخص اختيار لقيناه."))+'</p>':'')+
   '<div class="plan">'+pick.pick.map(function(l){var k=l.kind==="guide_service"?L2("Guide","مرشد"):l.kind==="car"?L2("Car","عربية"):L2("Stay","إقامة");return '<article class="bk"><div><small class="hint">'+esc(k)+'</small><br><a href="listing.html?id='+esc(l.id)+'"><b>'+esc(l.title)+'</b></a><p class="hint">'+(l.rating_count?'★ '+(+l.rating_avg).toFixed(1)+' · ':'')+esc(l.city||"")+'</p></div><div class="bkr"><b>'+esc(money(l.__c))+'</b></div></article>'}).join("")+'</div>'+
   '<div class="sumrow"><span>'+esc(t("tr_sub"))+'</span><b>'+esc(money(sub))+'</b></div><div class="sumrow"><span>'+esc(t("tr_fee"))+' ('+FEE+'%)</span><b>'+esc(money(fee))+'</b></div><div class="sumrow tot"><span>'+esc(t("tr_total"))+'</span><b>'+esc(money(sub+fee))+'</b></div>'+
   '<button class="btn" onclick="applyPlan()">'+esc(L2("Add this plan to my trip","ضيف الخطة لرحلتي"))+'</button>';
}
async function applyPlan(){
  if(!PLAN)return;var out=document.getElementById("pout");
  try{for(var i=0;i<PLAN.pick.length;i++){var l=PLAN.pick[i],d=new Date(PLAN.from+"T00:00:00");if(l.kind==="guide_service"&&PLAN.nights>1)d.setDate(d.getDate()+1);var day=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
      await addToTrip(l.id,day,l.price_unit==="per_night"?PLAN.nights:1,PLAN.guests)}}
  catch(er){out.insertAdjacentHTML("afterbegin",'<p class="msg err">'+esc(er.message)+'</p>');return}
  PLAN=null;out.innerHTML='<p class="msg ok">'+esc(L2("Added. Review your trip below and send the request.","اتضافت. راجع رحلتك تحت وابعت الطلب."))+'</p>';loadTrip();
}
document.addEventListener("DOMContentLoaded",function(){if(document.getElementById("planner"))setTimeout(plannerInit,200)});
