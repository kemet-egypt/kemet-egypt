// ---- Kemet partner flow: light signup, verification inside the dashboard, publishing after approval
function pmsg(kind,text){const m=$("msg");if(!m)return;m.className="msg "+kind;m.textContent=text}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function safeName(s){return String(s||"file").replace(/[^\w.\-]/g,"_")}

async function partnerSignupLight(e){
  e.preventDefault();if(!guard())return;
  const f=e.target,email=f.email.value.trim();
  try{
    const {data,error}=await sb.auth.signUp({email,password:f.password.value,options:{data:{
      full_name:f.full_name.value,phone:f.phone.value,country:f.country.value,role:"partner"}}});
    if(error)throw error;
    sessionStorage.setItem("pending_email",email);
    sessionStorage.setItem("pending_partner",JSON.stringify({phone:f.phone.value,country:f.country.value,full_name:f.full_name.value}));
    if(data.session){await ensurePartnerRow(data.user.id);location.href="partner-dashboard.html";return}
    $("signup").classList.add("hidden");$("step2").classList.remove("hidden");
  }catch(err){pmsg("err",err.message||t("e_gen"))}
}
async function partnerVerifyCode(e){
  e.preventDefault();if(!guard())return;
  const email=sessionStorage.getItem("pending_email");
  const {data,error}=await sb.auth.verifyOtp({email,token:e.target.code.value.trim(),type:"signup"});
  if(error)return pmsg("err",error.message);
  await ensurePartnerRow(data.user&&data.user.id);
  location.href="partner-dashboard.html";
}
async function ensurePartnerRow(uid){
  const {data:{user}}=await sb.auth.getUser();
  const id=uid||(user&&user.id);if(!id)return;
  const {data:ex}=await sb.from("partners").select("id").eq("user_id",id).maybeSingle();
  if(ex)return;
  let extra={};try{extra=JSON.parse(sessionStorage.getItem("pending_partner")||"{}")}catch(_){}
  await sb.from("partners").insert({user_id:id,phone:extra.phone||null,country:extra.country||null,status:"draft"});
}

// ---- dashboard
let P=null,UID=null;
async function pdInit(){
  if(!sb){pmsg("err",t("e_cfg"));return}
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html";return}
  UID=user.id;const who=$("who");if(who)who.textContent=user.email;
  await ensurePartnerRow(UID);
  const {data,error}=await sb.from("partners").select("*").eq("user_id",UID).maybeSingle();
  if(error){pmsg("err",error.message);return}
  P=data;
  const st=$("statuscard"),vt=$("verify"),pub=$("publish");
  st.classList.remove("hidden");
  const status=P?P.status:"draft";
  $("stitle").textContent=t("pd_status")+": "+t("ad_st_"+status);
  $("stext").textContent=t("pd_status_"+status);
  $("snote").textContent=P&&P.review_note?P.review_note:"";
  vt.classList.toggle("hidden",!(status==="draft"||status==="rejected"));
  pub.classList.toggle("hidden",status!=="approved");
  if(status==="approved")await renderListings();
  if(status==="draft"||status==="rejected"){
    const vf=$("vform");
    if(P){vf.category.value=P.category||"";vf.business_name.value=P.business_name||"";vf.city.value=P.city||"";
      vf.description.value=P.description||"";vf.services.value=Array.isArray(P.services)?P.services.join("\n"):""}
  }
}
function parseLines(txt){
  return String(txt||"").split("\n").map(s=>s.trim()).filter(Boolean);
}
function parseAttrs(txt){
  const o={};parseLines(txt).forEach(line=>{const i=line.indexOf(":");if(i>0)o[line.slice(0,i).trim()]=line.slice(i+1).trim();else o[line]=true});return o;
}
async function uploadTo(bucket,file,prefix){
  const path=UID+"/"+prefix+"-"+Date.now()+"-"+safeName(file.name);
  const {error}=await sb.storage.from(bucket).upload(path,file,{upsert:true});
  if(error)throw error;return path;
}
async function submitVerification(e){
  e.preventDefault();const f=e.target;
  try{
    pmsg("ok",t("pd_uploading"));
    const docs={};
    for(const name of ["id_front","id_back","license","ownership","photos"]){
      const inp=f.elements[name];
      if(!inp||!inp.files||!inp.files.length)continue;
      const paths=[];
      for(const file of inp.files)paths.push(await uploadTo("verification-docs",file,name));
      docs[name]=paths;
    }
    const upd={
      category:f.category.value,business_name:f.business_name.value,city:f.city.value,
      description:f.description.value,services:parseLines(f.services.value),
      documents:Object.assign({},(P&&P.documents)||{},docs),
      status:"under_review",submitted_at:new Date().toISOString()
    };
    const {error}=await sb.from("partners").update(upd).eq("user_id",UID);
    if(error)throw error;
    pmsg("ok",t("pd_submitted"));
    setTimeout(()=>location.reload(),1200);
  }catch(err){pmsg("err",err.message||t("e_gen"))}
}
async function addListing(e){
  e.preventDefault();const f=e.target;
  try{
    const photos=[];
    const inp=f.elements.photos;
    if(inp&&inp.files&&inp.files.length)for(const file of inp.files)photos.push(await uploadTo("listing-photos",file,"listing"));
    const {error}=await sb.from("listings").insert({
      partner_id:P.id,kind:f.kind.value,title:f.title.value,description:f.description.value,
      city:f.city.value,price_usd:f.price_usd.value?+f.price_usd.value:null,price_unit:f.price_unit.value,
      attributes:parseAttrs(f.attributes.value),photos:photos,active:true
    });
    if(error)throw error;
    pmsg("ok",t("pd_added"));f.reset();await renderListings();
  }catch(err){pmsg("err",err.message||t("e_gen"))}
}
async function renderListings(){
  const w=$("listings");if(!w||!P)return;
  const {data,error}=await sb.from("listings").select("id,kind,title,city,price_usd,price_unit,active,photos,attributes").eq("partner_id",P.id).order("created_at",{ascending:false});
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  if(!data||!data.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  w.innerHTML='<table class="adm-t"><thead><tr><th>'+esc(t("pd_ltitle"))+'</th><th>'+esc(t("pd_kind"))+'</th><th>'+esc(t("pf_city"))+'</th><th>'+esc(t("pd_price"))+'</th><th>'+esc(t("ad_col_status"))+'</th><th>'+esc(t("ad_col_actions"))+'</th></tr></thead><tbody>'+
    data.map(l=>'<tr><td><b>'+esc(l.title)+'</b></td><td>'+esc(t("kn_"+l.kind)||l.kind)+'</td><td>'+esc(l.city||"")+'</td><td>'+(l.price_usd!=null?'$'+esc(l.price_usd)+' '+esc(l.price_unit||""):"—")+'</td>'+
      '<td><span class="spill '+(l.active?"approved":"declined")+'">'+esc(l.active?t("pd_live"):t("pd_off"))+'</span></td>'+
      '<td class="acts"><button class="btn sm alt" onclick="toggleListing(\''+l.id+'\','+(!l.active)+')">'+esc(l.active?t("pd_unpublish"):t("pd_publish"))+'</button>'+
      '<button class="btn sm alt" onclick="deleteListing(\''+l.id+'\')">'+esc(t("pd_delete"))+'</button></td></tr>').join("")+'</tbody></table>';
}
async function toggleListing(id,active){
  const {error}=await sb.from("listings").update({active:active}).eq("id",id);
  if(error)return pmsg("err",error.message);await renderListings();
}
async function deleteListing(id){
  const {error}=await sb.from("listings").delete().eq("id",id);
  if(error)return pmsg("err",error.message);await renderListings();
}
document.addEventListener("DOMContentLoaded",()=>{
  if(document.getElementById("vform")||document.getElementById("listings"))setTimeout(pdInit,60);
});

async function renderPartnerBookings(){
  const w=$("pbook");if(!w||!P)return;
  const {data,error}=await sb.from("bookings").select("id,status,starts_at,ends_at,total_usd,platform_fee_usd,guests,created_at,listings(title,kind)").order("created_at",{ascending:false}).limit(200);
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  if(!data.length){w.innerHTML='<p class="hint">'+esc(t("pb_none"))+'</p>';return}
  w.innerHTML=data.map(function(b){
    const st=b.status,btn=[];
    if(st==="requested")btn.push('<button class="btn sm" onclick="pRespond(\''+b.id+'\',\'confirm\')">'+esc(t("pb_confirm"))+'</button>');
    if(st==="requested"||st==="confirmed")btn.push('<button class="btn sm alt" onclick="pRespond(\''+b.id+'\',\'decline\')">'+esc(t("pb_decline"))+'</button>');
    if(st==="confirmed"&&b.starts_at&&b.starts_at.slice(0,10)<=new Date().toISOString().slice(0,10))btn.push('<button class="btn sm alt" onclick="pRespond(\''+b.id+'\',\'complete\')">'+esc(t("pb_complete"))+'</button>');
    btn.push('<button class="btn sm alt" onclick="kcOpenChat(\''+b.id+'\',\''+esc(((b.listings&&b.listings.title)||"").replace(/'/g,""))+'\')">'+esc(t("ch_title"))+'</button>');
    const net=(b.total_usd||0)-(b.platform_fee_usd||0);
    return '<article class="bk"><div><b>'+esc(b.listings&&b.listings.title||"")+'</b><p class="hint">'+esc((b.starts_at||"").slice(0,10))+(b.ends_at&&b.ends_at!==b.starts_at?' → '+esc(b.ends_at.slice(0,10)):'')+' · '+esc(b.guests||1)+' '+esc(t("d_guests"))+'</p><p class="hint">$'+esc(b.total_usd)+' · '+esc(t("pb_net"))+' $'+net.toFixed(2)+'</p></div><div class="bkr"><span class="pill s-'+esc(st)+'">'+esc(t("st_"+st)||st)+'</span>'+btn.join("")+'</div></article>';
  }).join("");
}
async function pRespond(id,action){
  if(action==="decline"&&!confirm(t("pb_confirm_decline")))return;
  const {error}=await sb.rpc("partner_respond",{p_booking:id,p_action:action});
  if(error)return pmsg("err",error.message);
  pmsg("ok",t("pb_done"));renderPartnerBookings();
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(function(){if(document.getElementById("pbook")&&typeof P!=="undefined"&&P&&P.status==="approved"){renderPartnerBookings();if(window.kcLoadNotifs)kcLoadNotifs("pnotif")}},900)});
