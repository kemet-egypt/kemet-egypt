// ---- Kemet admin dashboard: destination bookings, listing bookings, partner applications
const ADM_LABEL={requested:"ad_st_requested",confirmed:"ad_st_confirmed",declined:"ad_st_declined",completed:"ad_st_done",pending:"ad_st_pending",approved:"ad_st_approved",rejected:"ad_st_rejected"};
let ADM_DEST=[],ADM_LIST=[],ADM_PART=[];
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function pill(s){return '<span class="spill '+esc(s)+'">'+esc(t(ADM_LABEL[s]||s))+'</span>'}
function fmtDate(ts){if(!ts)return "";try{return new Date(ts).toLocaleDateString(LANG==="ar"?"ar-EG":"en-GB",{day:"2-digit",month:"short",year:"numeric"})}catch(_){return String(ts)}}
function fmtTime(ts){if(!ts)return "";try{return new Date(ts).toLocaleString(LANG==="ar"?"ar-EG":"en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})}catch(_){return String(ts)}}
function slotName(s){const m={"08:00":"s_morning","12:00":"s_noon","17:00":"s_evening"};return m[s]?t(m[s]):s}
function destName(id){const d=(typeof DEST!=="undefined")&&DEST.find(x=>x[0]===id);return d?(LANG==="ar"?d[2]:d[1]):id}
async function people(ids){
  const out={};const list=[...new Set(ids.filter(Boolean))];
  if(!list.length)return out;
  const {data,error}=await sb.from("profiles").select("id,full_name,phone,email,nationality").in("id",list);
  if(error)return out;
  for(const p of data||[])out[p.id]=p;
  return out;
}
async function adminInit(){
  const m=$("msg");
  if(!sb){if(m){m.className="msg err";m.textContent=t("e_cfg")}return}
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html";return}
  const who=$("signedas");if(who)who.textContent=t("ad_signed_as")+" "+user.email;
  const {data:me,error}=await sb.from("profiles").select("role,full_name").eq("id",user.id).maybeSingle();
  if(error&&m){m.className="msg err";m.textContent=error.message}
  if(!me||me.role!=="admin"){const d=$("denied");if(d)d.classList.remove("hidden");return}
  $("panel").classList.remove("hidden");
  await adminLoad();
}
async function adminLoad(){
  const m=$("msg");if(m){m.className="msg";m.textContent=""}
  await Promise.all([adminLoadDest(),adminLoadList(),adminLoadPartners()]);
  adminStats();
}
async function adminLoadDest(){
  const {data,error}=await sb.from("destination_bookings").select("id,tourist_id,destination,visit_date,slot,guests,status,created_at").order("created_at",{ascending:false}).limit(500);
  if(error){const w=$("bwrap");if(w)w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  ADM_DEST=data||[];
  const pp=await people(ADM_DEST.map(b=>b.tourist_id));
  const w=$("bwrap");if(!w)return;
  if(!ADM_DEST.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  w.innerHTML='<table class="adm-t"><thead><tr>'+["ad_col_who","ad_col_contact","ad_col_dest","ad_col_date","ad_col_slot","ad_col_guests","ad_col_status","ad_col_created","ad_col_actions"].map(k=>'<th>'+esc(t(k))+'</th>').join("")+'</tr></thead><tbody>'+
    ADM_DEST.map(b=>{const p=pp[b.tourist_id]||{};
      return '<tr><td><b>'+esc(p.full_name||"—")+'</b><br><small>'+esc(p.nationality||"")+'</small></td>'+
        '<td>'+esc(p.phone||"—")+'<br><small>'+esc(p.email||"")+'</small></td>'+
        '<td>'+esc(destName(b.destination))+'</td>'+
        '<td>'+esc(b.visit_date)+'</td><td>'+esc(slotName(b.slot))+'</td><td>'+esc(b.guests)+'</td>'+
        '<td>'+pill(b.status)+'</td><td>'+esc(fmtTime(b.created_at))+'</td>'+
        '<td class="acts">'+actBtns("dest",b.id,b.status)+'</td></tr>'}).join("")+'</tbody></table>';
}
async function adminLoadList(){
  const {data,error}=await sb.from("bookings").select("id,tourist_id,listing_id,starts_at,ends_at,total_usd,status,created_at").order("created_at",{ascending:false}).limit(500);
  const w=$("lwrap");if(!w)return;
  if(error){w.innerHTML='<p class="hint">'+esc(error.message)+'</p>';return}
  ADM_LIST=data||[];
  if(!ADM_LIST.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  const pp=await people(ADM_LIST.map(b=>b.tourist_id));
  let titles={};
  const lids=[...new Set(ADM_LIST.map(b=>b.listing_id).filter(Boolean))];
  if(lids.length){const {data:ls}=await sb.from("listings").select("id,title,city").in("id",lids);for(const l of ls||[])titles[l.id]=l}
  w.innerHTML='<table class="adm-t"><thead><tr>'+["ad_col_who","ad_col_listing","ad_col_date","ad_col_total","ad_col_status","ad_col_actions"].map(k=>'<th>'+esc(t(k))+'</th>').join("")+'</tr></thead><tbody>'+
    ADM_LIST.map(b=>{const p=pp[b.tourist_id]||{},l=titles[b.listing_id]||{};
      return '<tr><td><b>'+esc(p.full_name||"—")+'</b><br><small>'+esc(p.phone||"")+'</small></td>'+
        '<td>'+esc(l.title||b.listing_id)+'<br><small>'+esc(l.city||"")+'</small></td>'+
        '<td>'+esc(fmtDate(b.starts_at))+(b.ends_at?' → '+esc(fmtDate(b.ends_at)):'')+'</td>'+
        '<td>'+(b.total_usd!=null?'$'+esc(b.total_usd):"—")+'</td><td>'+pill(b.status)+'</td>'+
        '<td class="acts">'+actBtns("book",b.id,b.status)+'</td></tr>'}).join("")+'</tbody></table>';
}
async function adminLoadPartners(){
  const {data,error}=await sb.from("partners").select("id,user_id,category,business_name,city,details,documents,status,created_at").order("created_at",{ascending:false}).limit(500);
  const w=$("pwrap");if(!w)return;
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  ADM_PART=data||[];
  if(!ADM_PART.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  const pp=await people(ADM_PART.map(b=>b.user_id));
  w.innerHTML='<table class="adm-t"><thead><tr>'+["ad_col_who","ad_col_contact","ad_col_cat","ad_col_biz","ad_col_city","ad_col_status","ad_col_docs","ad_col_actions"].map(k=>'<th>'+esc(t(k))+'</th>').join("")+'</tr></thead><tbody>'+
    ADM_PART.map(b=>{const p=pp[b.user_id]||{},d=b.details||{},docs=b.documents||{};
      const keys=Object.keys(docs).filter(k=>Array.isArray(docs[k])?docs[k].length:docs[k]);
      return '<tr><td><b>'+esc(p.full_name||"—")+'</b></td>'+
        '<td>'+esc(p.phone||"—")+'<br><small>'+esc(p.email||"")+'</small></td>'+
        '<td>'+esc(t("c_"+b.category)||b.category)+'</td><td>'+esc(b.business_name||"—")+'<br><small>'+esc([d.car,d.languages,d.skills,d.areas&&("Areas: "+d.areas),d.years&&(d.years+" yrs"),d.license_no&&("Lic. "+d.license_no)].filter(Boolean).join(" · "))+'</small></td>'+
        '<td>'+esc(b.city||"—")+'</td><td>'+pill(b.status)+'</td>'+
        '<td>'+(keys.length?'<button class="btn sm alt" onclick=\'openDocs("'+esc(b.id)+'")\'>'+esc(t("ad_docs"))+' ('+keys.length+')</button>':'—')+'</td>'+
        '<td class="acts">'+actBtns("partner",b.id,b.status)+'</td></tr>'}).join("")+'</tbody></table>';
}
function actBtns(kind,id,status){
  const c=(lbl,st,cls)=>'<button class="btn sm '+(cls||"")+'" onclick="admSet(\''+kind+'\',\''+id+'\',\''+st+'\')">'+esc(t(lbl))+'</button>';
  if(kind==="partner")return status==="approved"?c("ad_reject","rejected","alt"):(status==="rejected"?c("ad_approve","approved"):c("ad_approve","approved")+c("ad_reject","rejected","alt"));
  if(status==="confirmed")return c("ad_done","completed")+c("ad_decline","declined","alt");
  if(status==="declined"||status==="completed")return c("ad_confirm","confirmed");
  return c("ad_confirm","confirmed")+c("ad_decline","declined","alt");
}
async function admSet(kind,id,status){
  const m=$("msg");
  const table=kind==="partner"?"partners":(kind==="book"?"bookings":"destination_bookings");
  const {error}=await sb.from(table).update({status}).eq("id",id);
  if(error){if(m){m.className="msg err";m.textContent=error.message}return}
  if(m){m.className="msg ok";m.textContent=t("ad_saved")}
  await adminLoad();
}
async function openDocs(pid){
  const p=ADM_PART.find(x=>x.id===pid);if(!p)return;
  const docs=p.documents||{};const win=window.open("","_blank");
  if(win)win.document.write('<p style="font:14px system-ui;padding:20px">'+esc(t("ad_docs_loading"))+'</p>');
  const rows=[];
  for(const name of Object.keys(docs)){
    const paths=Array.isArray(docs[name])?docs[name]:(docs[name]?[docs[name]]:[]);
    for(const path of paths){
      const {data}=await sb.storage.from("verification-docs").createSignedUrl(path,3600);
      rows.push('<p style="margin:10px 0;font:14px system-ui"><b>'+esc(name)+'</b><br>'+
        (data&&data.signedUrl?'<a href="'+esc(data.signedUrl)+'" target="_blank" rel="noopener">'+esc(path.split("/").pop())+'</a>':'<span style="color:#b00">'+esc(t("ad_docs_fail"))+'</span>')+'</p>');
    }
  }
  if(win){win.document.body.innerHTML='<div style="font:14px system-ui;padding:20px;max-width:760px"><h3>'+esc(p.business_name||p.category)+'</h3>'+(rows.join("")||"<p>"+esc(t("ad_none"))+"</p>")+'</div>'}
}
function adminStats(){
  const s=$("stats");if(!s)return;
  const pend=ADM_DEST.filter(b=>b.status==="requested").length;
  const conf=ADM_DEST.filter(b=>b.status==="confirmed").length;
  const ppend=ADM_PART.filter(p=>p.status==="pending").length;
  const cells=[["ad_stat_total",ADM_DEST.length],["ad_stat_pending",pend],["ad_stat_confirmed",conf],["ad_stat_partners",ppend]];
  s.innerHTML=cells.map(([k,v])=>'<div class="stat"><span>'+esc(v)+'</span><small>'+esc(t(k))+'</small></div>').join("");
}
async function adminExport(){
  const pp=await people(ADM_DEST.map(b=>b.tourist_id));
  const head=[t("ad_col_who"),t("ad_col_contact"),t("ad_col_contact"),t("ad_col_dest"),t("ad_col_date"),t("ad_col_slot"),t("ad_col_guests"),t("ad_col_status"),t("ad_col_created")];
  const q=x=>'"'+String(x==null?"":x).replace(/"/g,'""')+'"';
  const lines=[head.map(q).join(",")].concat(ADM_DEST.map(b=>{
    const p=pp[b.tourist_id]||{};
    return [p.full_name||"",p.phone||"",p.email||"",destName(b.destination),b.visit_date,slotName(b.slot),b.guests,b.status,b.created_at].map(q).join(",");
  }));
  const blob=new Blob([lines.join("\n")],{type:"text/csv;charset=utf-8"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="kemet-bookings.csv";a.click();
}
document.addEventListener("DOMContentLoaded",()=>{
  const tabs=document.querySelectorAll("[data-tab]");
  tabs.forEach(b=>b.onclick=()=>{
    tabs.forEach(x=>x.classList.add("alt"));
    b.classList.remove("alt");
    const t2=b.dataset.tab;
    ["bookings","partners","orders","reports","settings"].forEach(function(k){var e=$(k);if(e)e.classList.toggle("hidden",t2!==k)});
    if(t2==="orders")adminLoadOrders();if(t2==="reports")adminLoadReports();if(t2==="settings")adminLoadSettings();
  });
  setTimeout(adminInit,60);
});
