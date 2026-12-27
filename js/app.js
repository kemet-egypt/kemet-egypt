// ---- avatar fallback: an avatar with no picture would show a broken-image icon, so draw the initial instead.
function avatarFallback(img){
  if(!img||img.dataset&&img.dataset.fb)return;if(img.dataset)img.dataset.fb="1";
  var ch=(img.dataset&&img.dataset.initial||"").trim().charAt(0).toUpperCase()||"K";
  img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="#12213a"/><text x="32" y="41" font-family="system-ui,sans-serif" font-size="26" fill="#e3c05a" text-anchor="middle">'+ch+'</text></svg>');
}
document.addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="IMG"&&(t.classList.contains("avatar")||t.id==="av"))avatarFallback(t)},true);
document.addEventListener("DOMContentLoaded",function(){setTimeout(function(){[].forEach.call(document.querySelectorAll("img.avatar,img#av"),function(i){if(!i.getAttribute("src"))avatarFallback(i)})},1500)});
// ---- Cloudflare Turnstile (free bot check). Resolves with a one-time token, or "" if it cannot load.
window.tsToken=function(form){return new Promise(function(res){
  var k=(window.APP_CONFIG||{}).TURNSTILE_SITE_KEY;if(!k)return res("");
  var box=form.querySelector(".ts-box");
  if(!box){box=document.createElement("div");box.className="ts-box";box.style.cssText="margin:12px 0;min-height:65px";form.appendChild(box)}
  var done=false;function fin(t){if(done)return;done=true;res(t||"")}
  function render(){if(box.dataset.wid){try{turnstile.reset(box.dataset.wid)}catch(e){}}else{box.dataset.wid=turnstile.render(box,{sitekey:k,callback:fin,"error-callback":function(){fin("")},"timeout-callback":function(){fin("")}})}}
  if(window.turnstile)render();else{var s=document.createElement("script");s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";s.onload=render;s.onerror=function(){fin("")};document.head.appendChild(s)}
  setTimeout(function(){fin("")},20000)})};
// dial codes with flags; the country is taken from the code, never asked separately
const CC=[["EG","20","🇪🇬","Egypt"],["SA","966","🇸🇦","Saudi Arabia"],["AE","971","🇦🇪","UAE"],["KW","965","🇰🇼","Kuwait"],["QA","974","🇶🇦","Qatar"],["BH","973","🇧🇭","Bahrain"],["OM","968","🇴🇲","Oman"],["JO","962","🇯🇴","Jordan"],["LB","961","🇱🇧","Lebanon"],["MA","212","🇲🇦","Morocco"],["TN","216","🇹🇳","Tunisia"],["DZ","213","🇩🇿","Algeria"],["LY","218","🇱🇾","Libya"],["SD","249","🇸🇩","Sudan"],["IQ","964","🇮🇶","Iraq"],["TR","90","🇹🇷","Turkey"],["GB","44","🇬🇧","United Kingdom"],["US","1","🇺🇸","United States"],["CA","1","🇨🇦","Canada"],["FR","33","🇫🇷","France"],["DE","49","🇩🇪","Germany"],["IT","39","🇮🇹","Italy"],["ES","34","🇪🇸","Spain"],["NL","31","🇳🇱","Netherlands"],["BE","32","🇧🇪","Belgium"],["CH","41","🇨🇭","Switzerland"],["AT","43","🇦🇹","Austria"],["SE","46","🇸🇪","Sweden"],["NO","47","🇳🇴","Norway"],["DK","45","🇩🇰","Denmark"],["FI","358","🇫🇮","Finland"],["IE","353","🇮🇪","Ireland"],["PT","351","🇵🇹","Portugal"],["GR","30","🇬🇷","Greece"],["PL","48","🇵🇱","Poland"],["RU","7","🇷🇺","Russia"],["UA","380","🇺🇦","Ukraine"],["IN","91","🇮🇳","India"],["PK","92","🇵🇰","Pakistan"],["BD","880","🇧🇩","Bangladesh"],["CN","86","🇨🇳","China"],["JP","81","🇯🇵","Japan"],["KR","82","🇰🇷","South Korea"],["SG","65","🇸🇬","Singapore"],["MY","60","🇲🇾","Malaysia"],["ID","62","🇮🇩","Indonesia"],["TH","66","🇹🇭","Thailand"],["AU","61","🇦🇺","Australia"],["NZ","64","🇳🇿","New Zealand"],["ZA","27","🇿🇦","South Africa"],["NG","234","🇳🇬","Nigeria"],["KE","254","🇰🇪","Kenya"],["BR","55","🇧🇷","Brazil"],["AR","54","🇦🇷","Argentina"],["MX","52","🇲🇽","Mexico"]];
function fillCC(){
  const sel=document.getElementById("cc");if(!sel||sel.dataset.done)return;
  sel.innerHTML=CC.map(c=>`<option value="${c[1]}|${c[0]}">${c[2]} +${c[1]}</option>`).join("");
  const TZ={"Africa/Cairo":"EG","Africa/Alexandria":"EG","Asia/Riyadh":"SA","Asia/Dubai":"AE","Asia/Kuwait":"KW","Asia/Qatar":"QA","Asia/Bahrain":"BH","Asia/Muscat":"OM","Asia/Amman":"JO","Asia/Beirut":"LB","Africa/Casablanca":"MA","Africa/Tunis":"TN","Africa/Algiers":"DZ","Africa/Tripoli":"LY","Africa/Khartoum":"SD","Asia/Baghdad":"IQ","Europe/Istanbul":"TR","Europe/London":"GB","Europe/Paris":"FR","Europe/Berlin":"DE","Europe/Rome":"IT","Europe/Madrid":"ES","Europe/Amsterdam":"NL","America/New_York":"US","America/Chicago":"US","America/Denver":"US","America/Los_Angeles":"US","America/Toronto":"CA","Asia/Kolkata":"IN","Asia/Karachi":"PK","Asia/Dhaka":"BD","Asia/Shanghai":"CN","Asia/Tokyo":"JP","Asia/Seoul":"KR","Asia/Singapore":"SG","Asia/Kuala_Lumpur":"MY","Asia/Jakarta":"ID","Asia/Bangkok":"TH","Australia/Sydney":"AU","Australia/Melbourne":"AU","Pacific/Auckland":"NZ","Africa/Johannesburg":"ZA","Africa/Lagos":"NG","Africa/Nairobi":"KE","America/Sao_Paulo":"BR","America/Mexico_City":"MX","Europe/Moscow":"RU","Europe/Kyiv":"UA"};
  const tz=Intl.DateTimeFormat().resolvedOptions().timeZone||"";
  const region=TZ[tz]||(navigator.language.split("-")[1]||"").toUpperCase();
  const hit=CC.find(c=>c[0]===region)||CC[0];
  sel.value=hit[1]+"|"+hit[0];sel.dataset.done="1";
}
document.addEventListener("DOMContentLoaded",fillCC);
const cfgOk=()=>APP_CONFIG.SUPABASE_URL&&!APP_CONFIG.SUPABASE_URL.startsWith("__");
// The API client lives in js/api.js and is already on window.sb. Declared with var (not
// const) so any script that runs before this one does not hit a temporal dead zone.
var sb=window.sb||null;
const $=id=>document.getElementById(id);
// A code typed on an Arabic keyboard arrives as ٨٥٩٦٦٦, and autofill sometimes adds a space or a
// dash. The server stores the code as plain digits, so the page sends plain digits too.
function normCode(v){return String(v||"").replace(/[\u0660-\u0669]/g,function(d){return String(d.charCodeAt(0)-0x0660)}).replace(/[\u06F0-\u06F9]/g,function(d){return String(d.charCodeAt(0)-0x06F0)}).replace(/[^0-9]/g,"")}
function showEmailOnVerify(email){var f=document.querySelector("#step2 form input[name=email]");if(f)f.value=email||""}
function msg(kind,text){const m=$("msg");if(!m)return;m.className="msg "+kind;m.textContent=text}
function guard(){if(!sb){msg("err",t("e_cfg"));return false}return true}
async function upload(bucket,path,file){
  const {error}=await sb.storage.from(bucket).upload(path,file,{upsert:true});
  if(error)throw error;return path;
}
// ---- tourist signup
async function touristSignup(e){
  e.preventDefault();if(!guard())return;
  const f=e.target,email=f.email.value.trim();
  if(f.password.value!==f.password2.value)return msg("err",t("f_err_match"));
  try{
    const [dial,iso]=(f.cc.value||"20|EG").split("|");
    const local=f.phone.value.replace(/[^0-9]/g,"").replace(/^0+/,"");
    const phone="+"+dial+local;
    const captchaToken=await tsToken(f);const {data,error}=await sb.auth.signUp({email,password:f.password.value,options:{captchaToken,data:{full_name:(f.first.value.trim()+" "+f.last.value.trim()).trim(),first_name:f.first.value.trim(),last_name:f.last.value.trim(),phone:phone,country:iso,role:"tourist"}}});
    if(error)throw error;
    sessionStorage.setItem("pending_email",email);
    showEmailOnVerify(email);
    if(data.session){await sb.from("profiles").update({full_name:(f.first.value.trim()+" "+f.last.value.trim()).trim()}).eq("id",data.user.id);location.href="app.html";return}
    $("step1").classList.add("hidden");$("step2").classList.remove("hidden");
  }catch(err){msg("err",err.message||t("e_gen"))}
}
async function verifyCode(e){
  e.preventDefault();if(!guard())return;
  const f0=e.target;
  const email=(f0.email&&f0.email.value.trim())||sessionStorage.getItem("pending_email");
  const {error}=await sb.auth.verifyOtp({email,token:normCode(f0.code.value),type:"signup"});
  if(error)return msg("err",error.message);
  const f=document.getElementById("signup");const file=f&&f.photo.files[0];
  const {data:{user}}=await sb.auth.getUser();
  if(file&&user){try{const p=await upload("avatars",user.id+"/avatar",file);await sb.from("profiles").update({avatar_path:p}).eq("id",user.id)}catch(_){}}
  location.href="app.html";
}
async function resend(){if(!guard())return;const {error}=await sb.auth.resend({type:"signup",email:sessionStorage.getItem("pending_email")});msg(error?"err":"ok",error?error.message:"OK")}
// ---- login
async function login(e){
  e.preventDefault();if(!guard())return;
  const captchaToken=await tsToken(e.target);const {error}=await sb.auth.signInWithPassword({email:e.target.email.value.trim(),password:e.target.password.value,options:{captchaToken}});
  if(error)return msg("err",error.message);
  try{const {data:{user}}=await sb.auth.getUser();const r=await sb.from("profiles").select("role").eq("id",user.id).maybeSingle();
    if(r.data&&r.data.role==="admin"){await sb.auth.signOut();location.href="/admin/";return}}catch(_){}
  location.href="app.html";
}
// ---- partner signup
function partnerCat(){
  const c=$("category").value;
  document.querySelectorAll("[data-cat]").forEach(x=>x.classList.toggle("hidden",!x.dataset.cat.split(" ").includes(c)));
}
async function partnerSignup(e){
  e.preventDefault();if(!guard())return;
  const f=e.target,cat=f.category.value,email=f.email.value.trim();
  try{
    const captchaToken=await tsToken(f);const {data,error}=await sb.auth.signUp({email,password:f.password.value,options:{captchaToken,data:{full_name:f.full_name.value,phone:f.phone.value,role:"partner"}}});
    if(error)throw error;
    if(!data.session){ // email confirmation on: stash form for after verification
      sessionStorage.setItem("pending_email",email);
      $("step1").classList.add("hidden");$("step2").classList.remove("hidden");
      window._pf=f;return;
    }
    await finishPartner(f,data.user.id);
  }catch(err){msg("err",err.message||t("e_gen"))}
}
async function finishPartner(f,uid){
  const cat=f.category.value,docs={};
  for(const name of ["id_front","id_back","license_front","license_back","ownership","credentials","photos"]){
    const inp=f.elements[name];if(!inp||!inp.files||!inp.files.length||inp.closest(".hidden"))continue;
    const paths=[];for(const [i,file] of [...inp.files].entries()){paths.push(await upload("verification-docs",`${uid}/${name}-${i}-${file.name.replace(/[^\w.]/g,"_")}`,file))}
    docs[name]=paths;
  }
  const details={car:f.car.value,languages:f.languages.value,skills:f.skills.value};
  const {error}=await sb.from("partners").insert({user_id:uid,category:cat,business_name:f.business_name.value,city:f.city.value,details,documents:docs});
  if(error)throw error;
  msg("ok",t("pf_ok"));setTimeout(()=>location.href="app.html",1800);
}
async function partnerVerify(e){
  e.preventDefault();if(!guard())return;
  const email=sessionStorage.getItem("pending_email");
  const {data,error}=await sb.auth.verifyOtp({email,token:e.target.code.value.trim(),type:"signup"});
  if(error)return msg("err",error.message);
  try{await finishPartner(window._pf||document.getElementById("pform"),data.user.id)}catch(err){msg("err",err.message)}
}
// ---- account
async function loadAccount(){
  if(!sb){$("acc").classList.add("hidden");return msg("err",t("e_cfg"))}
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html";return}
  const {data:p}=await sb.from("profiles").select("*").eq("id",user.id).single();
  const f=$("profile");
  if(p){f.full_name.value=p.full_name||"";f.phone.value=p.phone||"";if(f.show_presence)f.show_presence.checked=p.show_presence!==false;if($("sp-l")&&typeof LANG!=="undefined"&&LANG==="ar"){$("sp-l").textContent="إظهار حالتي (أونلاين / آخر ظهور) في المحادثات";$("kc-n1").textContent="فعّل الإشعارات على الجهاز ده";$("kc-n2").textContent="ثبّت التطبيق";$("kc-n3").textContent="📲 إزاي أثبّت التطبيق"}if(f.nationality)f.nationality.value=p.nationality||"";if(f.passport)f.passport.value=p.passport||"";
    if(p.avatar_path){const {data:u}=await sb.storage.from("avatars").createSignedUrl(p.avatar_path,3600);if(u)$("av").src=u.signedUrl}else if($("av"))avatarFallback($("av"))}
  if($("em"))$("em").textContent=user.email;if($("pe"))$("pe").textContent=user.email;
  const {data:pr}=await sb.from("partners").select("category,status").eq("user_id",user.id).maybeSingle();
  if(pr&&$("pstat")){$("pstat").classList.remove("hidden");$("pstat").textContent=t("a_status")+": "+pr.category+" / "+(pr.status==="pending"?t("a_pending"):pr.status)}
}
async function saveProfile(e){
  e.preventDefault();const f=e.target;const {data:{user}}=await sb.auth.getUser();
  const upd={full_name:f.full_name.value,phone:f.phone.value};if(f.show_presence)upd.show_presence=f.show_presence.checked;
  try{const file=f.photo.files[0];if(file)upd.avatar_path=await upload("avatars",user.id+"/avatar",file);
    const {error}=await sb.from("profiles").update(upd).eq("id",user.id);if(error)throw error;msg("ok",t("a_saved"));loadAccount()}
  catch(err){msg("err",err.message)}
}
async function logout(){await sb.auth.signOut();location.href="index.html"}

// ---- destinations
const DEST=[
["giza","Pyramids of Giza","أهرامات الجيزة","Cairo / Giza","#c98a3b,#5a3912"],
["sharm","Sharm El Sheikh","شرم الشيخ","South Sinai","#0e6e8c,#0b1b33"],
["sinai","Sinai","سيناء","Sinai","#b5651d,#3b2a1a"],
["siwa","Siwa Oasis","واحة سيوة","Western Desert","#2e8b57,#14213d"],
["capital","New Administrative Capital","العاصمة الإدارية الجديدة","Cairo","#6b7a8f,#14213d"],
["alamein","New Alamein","العلمين الجديدة","North Coast","#19a7ce,#0b4560"],
["aswan","Aswan","أسوان","Upper Egypt","#d9a441,#7a4a12"],
["luxor","Luxor","الأقصر","Upper Egypt","#c8962e,#3b2a1a"],
["cairo","Cairo","القاهرة","Cairo","#8a5a1e,#14213d"],
["hurghada","Hurghada","الغردقة","Red Sea","#0e86a8,#0b1b33"],
["alex","Alexandria","الإسكندرية","Mediterranean","#4a7fb5,#14213d"],
["dahab","Dahab","دهب","South Sinai","#e07a5f,#14213d"]];
const DDESC={en:{giza:"The Great Pyramids, the Sphinx and the Grand Egyptian Museum.",sharm:"Red Sea reefs, diving and resorts.",sinai:"Mount Sinai, Saint Catherine and desert camps.",siwa:"Palm groves, salt lakes and desert springs.",capital:"Egypt's modern capital with the Iconic Tower and the Cathedral.",alamein:"White-sand beaches and a new Mediterranean promenade.",aswan:"Nile cruises, Philae Temple and Nubian villages.",luxor:"Karnak, Valley of the Kings and hot-air balloons.",cairo:"Islamic Cairo, Khan el-Khalili and the Egyptian Museum.",hurghada:"Diving, snorkelling and desert safaris.",alex:"Bibliotheca Alexandrina, Qaitbay Citadel and the Corniche.",dahab:"Blue Hole, windsurfing and a relaxed seaside town."},
ar:{giza:"الأهرامات وأبو الهول والمتحف المصري الكبير.",sharm:"شعاب البحر الأحمر والغوص والمنتجعات.",sinai:"جبل سيناء ودير سانت كاترين ومخيمات الصحراء.",siwa:"بساتين النخيل والبحيرات المالحة والعيون.",capital:"العاصمة الحديثة مع البرج الأيقوني والكاتدرائية.",alamein:"شواطئ بيضاء وممشى جديد على المتوسط.",aswan:"رحلات النيل ومعبد فيلة والقرى النوبية.",luxor:"الكرنك ووادي الملوك والبالون.",cairo:"القاهرة الإسلامية وخان الخليلي والمتحف المصري.",hurghada:"الغوص والسنوركلينج وسفاري الصحراء.",alex:"مكتبة الإسكندرية وقلعة قايتباي والكورنيش.",dahab:"البلو هول وركوب الأمواج وبلدة هادئة على البحر."}};
// per-destination guide: [months best, days suggested, city match for listings, region group]
const DINFO={giza:["Oct-Apr",1,"Giza","cairo"],cairo:["Oct-Apr",3,"Cairo","cairo"],capital:["Oct-Apr",1,"Capital","cairo"],luxor:["Oct-Apr",3,"Luxor","upper"],aswan:["Oct-Apr",3,"Aswan","upper"],alex:["Jun-Sep",2,"Alexandria","coast"],alamein:["Jun-Sep",3,"Alamein","coast"],sharm:["All year",4,"Sharm","sinai"],dahab:["Mar-Nov",3,"Dahab","sinai"],sinai:["Mar-May, Sep-Nov",2,"Sinai","sinai"],hurghada:["All year",4,"Hurghada","sea"],siwa:["Oct-Apr",3,"Siwa","desert"]};
const DGROUPS=[["all","All","الكل"],["cairo","Cairo & Giza","القاهرة والجيزة"],["upper","Upper Egypt","الصعيد"],["coast","Mediterranean","الساحل الشمالي"],["sinai","Sinai","سيناء"],["sea","Red Sea","البحر الأحمر"],["desert","Desert","الصحراء"]];
let DCOUNT={},DGRP="all",DQ="";
const AR_M={"Oct-Apr":"أكتوبر – أبريل","Jun-Sep":"يونيو – سبتمبر","All year":"طوال السنة","Mar-Nov":"مارس – نوفمبر","Mar-May, Sep-Nov":"مارس–مايو وسبتمبر–نوفمبر"};
function dReg(d){var g=(DINFO[d[0]]||[])[3],r=DGROUPS.find(x=>x[0]===g);return LANG==="ar"&&r?r[2]:d[3]}
function dcard(d,i,full){
  const x=DINFO[d[0]]||[],n=DCOUNT[d[0]]||0,ar=LANG==="ar";
  const info=full?`<ul class="dinfo"><li><b>${ar?"أفضل وقت":"Best time"}</b> ${ar?(AR_M[x[0]]||x[0]):x[0]}</li><li><b>${ar?"المدة المقترحة":"Suggested"}</b> ${x[1]} ${ar?(x[1]>2?"أيام":"يوم/يومان"):(x[1]>1?"days":"day")}</li></ul>`:"";
  const lk=full?`<a class="btn sm alt dlink" href="destination.html?d=${d[0]}#services">${n?(ar?(n===1?"تصفح خدمة واحدة":`تصفح ${n} خدمات`):(n===1?"Browse 1 service":`Browse ${n} services`)):(ar?"تصفح الخدمات":"Browse services")}</a>`:"";
  return `<div class="pcard dest rv" id="${d[0]}" data-g="${x[3]||""}" style="--d:${(i%4)*.08}s"><img src="img/${d[0]}.webp" alt="${ar?d[2]:d[1]}" loading="lazy" width="800" height="500"><div class="in"><small>${dReg(d)}</small><h3>${ar?d[2]:d[1]}</h3><p>${DDESC[LANG][d[0]]}</p>${info}<div class="dact"><a class="btn sm" href="destination.html?d=${d[0]}">${ar?"دليل الوجهة":"Guide"}</a><button class="btn sm alt dlink" onclick="openBook('${d[0]}')">${t("d_book")}</button>${lk}</div></div></div>`}
function dFiltered(){const q=DQ.trim().toLowerCase();return DEST.filter(d=>(DGRP==="all"||(DINFO[d[0]]||[])[3]===DGRP)&&(!q||(d[1]+" "+d[2]+" "+d[3]).toLowerCase().includes(q)))}
function renderDest(){
  const g=$("dgrid"),r=$("drail");
  if(g){const L=dFiltered();g.innerHTML=L.length?L.map((d,i)=>dcard(d,i,true)).join(""):`<p class="hint">${LANG==="ar"?"لا توجد وجهة مطابقة.":"No matching destination."}</p>`;
    const c=$("dchips");if(c)c.innerHTML=DGROUPS.map(x=>`<button type="button" class="chip${DGRP===x[0]?" on":""}" onclick="DGRP='${x[0]}';renderDest()">${LANG==="ar"?x[2]:x[1]}</button>`).join("")}
  if(r)r.innerHTML=DEST.slice(0,8).map(d=>dcard(d,0,false)).join("");
  if(window.fxObserve)window.fxObserve();
}
async function loadDCount(){try{if(typeof sb==="undefined"||!sb)return;const {data}=await sb.from("listings_ranked").select("city").limit(500);if(!data)return;
  DEST.forEach(d=>{const m=(DINFO[d[0]]||[])[2];if(!m)return;DCOUNT[d[0]]=data.filter(r=>(r.city||"").toLowerCase().includes(m.toLowerCase())).length});renderDest()}catch(e){}}
function dHash(){const h=location.hash.slice(1);if(!h)return;const e=document.getElementById(h);if(e){e.scrollIntoView({behavior:"smooth",block:"center"});e.classList.add("dhi");setTimeout(()=>e.classList.remove("dhi"),2600)}}
document.addEventListener("DOMContentLoaded",()=>{renderDest();dHash();loadDCount();const s=$("lang");if(s)s.addEventListener("change",renderDest);const q=$("dq");if(q)q.addEventListener("input",()=>{DQ=q.value;renderDest()})});
let curDest=null;
async function openBook(id){
  curDest=id;const d=DEST.find(x=>x[0]===id);$("mtitle").textContent=LANG==="ar"?d[2]:d[1];
  $("mimg").style.backgroundImage=`url(img/${id}.webp)`;$("bm").classList.remove("hidden");$("bdate").min=new Date().toISOString().slice(0,10);
  if(sb){const {data:{user}}=await sb.auth.getUser();$("bsubmit").textContent=user?t("d_confirm"):t("d_login");$("bsubmit").dataset.auth=user?"1":""}
}
async function submitBook(e){
  e.preventDefault();if(!guard())return;
  if(!e.target.querySelector("#bsubmit").dataset.auth){location.href="login.html";return}
  const {data:{user}}=await sb.auth.getUser();const f=e.target;
  const {error}=await sb.from("destination_bookings").insert({tourist_id:user.id,destination:curDest,visit_date:f.date.value,slot:f.slot.value,guests:+f.guests.value});
  if(error)return msg("err",error.message);msg("ok",t("d_ok"));
}

// header: show "My account" instead of Log in / Sign up when signed in
document.addEventListener("DOMContentLoaded",function(){
  setTimeout(async function(){
    if(typeof sb==="undefined"||!sb)return;
    const {data:{session}}=await sb.auth.getSession();if(!session)return;
    document.querySelectorAll('header a[href="login.html"]').forEach(function(a){a.setAttribute("href","app.html");a.setAttribute("data-i","a_title");a.textContent=t("a_title")});
    document.querySelectorAll('header a[href="signup.html"]').forEach(function(a){a.remove()});
  },200);
});

function kcVerifiedBadge(px){px=px||20;return '<svg class="vbadge" width="'+px+'" height="'+px+'" viewBox="0 0 24 24" role="img" aria-label="'+(document.documentElement.lang==='ar'?'موثّق':'Verified')+'"><title>'+(document.documentElement.lang==='ar'?'موثّق من كيميت':'Verified by Kemet')+'</title><path fill="#1d9bf0" d="M12 1.2l2.4 1.6 2.9-.2 1.2 2.6 2.6 1.2-.2 2.9L22.500 12l-1.600 2.400.2 2.900-2.600 1.200-1.200 2.600-2.900-.2L12 22.800l-2.400-1.600-2.900.2-1.200-2.600-2.600-1.200.2-2.900L1.500 12l1.600-2.400-.2-2.900 2.600-1.200 1.200-2.600 2.900.2z"/><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7.600 12.300l3 3 5.800-6"/></svg>'}

// ---- rating modal, shared by the listing page and My bookings
window.kcRate=async function(o){
  if(document.querySelector(".rvov"))return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  const {data:ex}=await sb.from("reviews").select("id,rating,body").eq("booking_id",o.booking).maybeSingle();
  let val=ex?ex.rating:0;
  const ov=document.createElement("div");ov.className="rvov";ov.setAttribute("role","dialog");ov.setAttribute("aria-modal","true");
  ov.innerHTML='<style>.rvov{position:fixed;inset:0;background:rgba(10,16,28,.6);z-index:200;display:flex;align-items:center;justify-content:center;padding:16px}.rvb{background:#fffaf0;border-radius:20px;padding:22px;max-width:440px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.35)}.rvs{display:flex;gap:6px;justify-content:center;margin:12px 0;direction:ltr}.rvs button{background:none;border:0;font-size:2.4rem;line-height:1;cursor:pointer;color:#cfc6b0;padding:2px 4px}.rvs button.on{color:#c9a24b}.rvb textarea{width:100%;border:1px solid #d9d0bb;border-radius:12px;padding:10px;font:inherit;margin:8px 0;min-height:96px}.rvb .row{display:flex;gap:8px;justify-content:flex-end}</style><div class="rvb"><h3>'+esc(t("rv_title"))+'</h3><p class="hint">'+esc(o.title||"")+'</p><div class="rvs" id="rvs">'+[1,2,3,4,5].map(function(n){return '<button type="button" data-n="'+n+'" aria-label="'+n+'">&#9733;</button>'}).join("")+'</div><textarea id="rvt" maxlength="1500" placeholder="'+esc(t("l_body_ph"))+'"></textarea><div id="rvm" class="msg" role="alert"></div><div class="row"><button type="button" class="btn alt" id="rvc" style="color:#10192b;border-color:#10192b">'+esc(t("ac_cancel"))+'</button><button type="button" class="btn" id="rvg">'+esc(t("rv_save"))+'</button></div></div>';
  document.body.appendChild(ov);const q=function(i){return ov.querySelector(i)};
  q("#rvt").value=ex&&ex.body||"";
  function paint(){ov.querySelectorAll("#rvs button").forEach(function(b){b.classList.toggle("on",+b.dataset.n<=val)})}paint();
  q("#rvs").onclick=function(e){const b=e.target.closest("button");if(b){val=+b.dataset.n;paint()}};
  q("#rvc").onclick=function(){ov.remove()};ov.addEventListener("click",function(e){if(e.target===ov)ov.remove()});
  q("#rvg").onclick=async function(){
    const m=q("#rvm");if(!val){m.className="msg err";m.textContent=t("rv_pick");return}
    const body=q("#rvt").value.trim()||null;let r;
    if(ex)r=await sb.from("reviews").update({rating:val,body:body}).eq("id",ex.id);
    else r=await sb.from("reviews").insert({listing_id:o.listing,booking_id:o.booking,tourist_id:user.id,rating:val,body:body});
    if(r.error){m.className="msg err";m.textContent=r.error.message;return}
    m.className="msg ok";m.textContent=t("rv_thanks");setTimeout(function(){ov.remove();if(o.done)o.done()},700);
  };
};
