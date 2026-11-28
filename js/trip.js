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
function lineUsd(it){const l=it.listings||{};if(l.price_usd==null)return null;return +l.price_usd*(l.price_unit==="per_night"?it.nights:1)}
async function loadTrip(){
  const box=document.getElementById("tbox");if(!box||!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user){location.href="login.html?next=trip.html";return}
  await loadSettings();
  TRIP=await draftTrip(false);
  const sel=document.getElementById("cur");
  sel.innerHTML=Object.keys(FX.rates).map(function(c){return '<option '+(c===CCY?'selected':'')+'>'+c+'</option>'}).join("");
  if(!TRIP){ITEMS=[];return renderTrip()}
  const {data}=await sb.from("trip_items").select("*,listings(title,city,kind,price_usd,price_unit)").eq("trip_id",TRIP.id).order("day");
  ITEMS=data||[];renderTrip();
}
function setCur(c){CCY=c;localStorage.setItem("cur",c);renderTrip()}
function renderTrip(){
  const box=document.getElementById("tbox"),sum=document.getElementById("tsum"),btn=document.getElementById("cbtn");
  if(!ITEMS.length){box.innerHTML='<div class="empty"><p class="hint">'+esc(t("tr_empty"))+'</p><a class="btn" href="listings.html">'+esc(t("nav_market"))+'</a></div>';sum.innerHTML="";btn.classList.add("hidden");return}
  let sub=0,unpriced=false;
  let lastDay="",dayNo=0;
  const dayName=function(d){try{return new Date(d+"T00:00:00").toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"short"})}catch(e){return d}};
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
  const d=new Date(it.day+"T00:00:00");d.setDate(d.getDate()+delta);
  const nd=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  if(nd<new Date().toISOString().slice(0,10)){alert(L2("That date is in the past","هذا التاريخ في الماضي"));return}
  upd(id,"day",nd);
}
