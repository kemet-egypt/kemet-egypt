const cfgOk=()=>APP_CONFIG.SUPABASE_URL&&!APP_CONFIG.SUPABASE_URL.startsWith("__");
const sb=cfgOk()?supabase.createClient(APP_CONFIG.SUPABASE_URL,APP_CONFIG.SUPABASE_ANON_KEY):null;
const $=id=>document.getElementById(id);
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
  try{
    const {data,error}=await sb.auth.signUp({email,password:f.password.value,options:{data:{full_name:f.full_name.value,phone:f.phone.value,nationality:f.nationality.value,passport:f.passport.value,role:"tourist"}}});
    if(error)throw error;
    sessionStorage.setItem("pending_email",email);
    const file=f.photo.files[0];
    if(file&&data.session){const p=await upload("avatars",data.user.id+"/avatar",file);await sb.from("profiles").update({avatar_path:p}).eq("id",data.user.id)}
    if(data.session){location.href="account.html";return}
    $("step1").classList.add("hidden");$("step2").classList.remove("hidden");
  }catch(err){msg("err",err.message||t("e_gen"))}
}
async function verifyCode(e){
  e.preventDefault();if(!guard())return;
  const email=sessionStorage.getItem("pending_email");
  const {error}=await sb.auth.verifyOtp({email,token:e.target.code.value.trim(),type:"signup"});
  if(error)return msg("err",error.message);
  const f=document.getElementById("signup");const file=f&&f.photo.files[0];
  const {data:{user}}=await sb.auth.getUser();
  if(file&&user){try{const p=await upload("avatars",user.id+"/avatar",file);await sb.from("profiles").update({avatar_path:p}).eq("id",user.id)}catch(_){}}
  location.href="account.html";
}
async function resend(){if(!guard())return;const {error}=await sb.auth.resend({type:"signup",email:sessionStorage.getItem("pending_email")});msg(error?"err":"ok",error?error.message:"OK")}
// ---- login
async function login(e){
  e.preventDefault();if(!guard())return;
  const {error}=await sb.auth.signInWithPassword({email:e.target.email.value.trim(),password:e.target.password.value});
  if(error)return msg("err",error.message);location.href="account.html";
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
    const {data,error}=await sb.auth.signUp({email,password:f.password.value,options:{data:{full_name:f.full_name.value,phone:f.phone.value,role:"partner"}}});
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
  msg("ok",t("pf_ok"));setTimeout(()=>location.href="account.html",1800);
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
  if(p){f.full_name.value=p.full_name||"";f.phone.value=p.phone||"";f.nationality.value=p.nationality||"";f.passport.value=p.passport||"";
    if(p.avatar_path){const {data:u}=await sb.storage.from("avatars").createSignedUrl(p.avatar_path,3600);if(u)$("av").src=u.signedUrl}}
  $("em").textContent=user.email;
  const {data:pr}=await sb.from("partners").select("category,status").eq("user_id",user.id).maybeSingle();
  if(pr){$("pstat").classList.remove("hidden");$("pstat").textContent=t("a_status")+": "+pr.category+" / "+(pr.status==="pending"?t("a_pending"):pr.status)}
}
async function saveProfile(e){
  e.preventDefault();const f=e.target;const {data:{user}}=await sb.auth.getUser();
  const upd={full_name:f.full_name.value,phone:f.phone.value,nationality:f.nationality.value,passport:f.passport.value};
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
function dcard(d,i){return `<div class="pcard dest rv" style="--d:${(i%4)*.08}s"><img src="img/${d[0]}.webp" alt="" loading="lazy" width="800" height="500"><div class="in"><small>${d[3]}</small><h3>${LANG==="ar"?d[2]:d[1]}</h3><p>${DDESC[LANG][d[0]]}</p><button class="btn sm" onclick="openBook('${d[0]}')">${t("d_book")}</button></div></div>`}
function renderDest(){
  const g=$("dgrid"),r=$("drail");
  if(g)g.innerHTML=DEST.map(dcard).join("");
  if(r)r.innerHTML=DEST.slice(0,8).map(dcard).join("");
  if(window.fxObserve)window.fxObserve();
}
document.addEventListener("DOMContentLoaded",()=>{renderDest();const s=$("lang");if(s)s.addEventListener("change",renderDest)});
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
