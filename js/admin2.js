// ---- admin: orders, reports, settings
function a2money(n){return Number(n||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}
async function adminLoadOrders(){
  const w=document.getElementById("owrap");if(!w)return;
  const {data,error}=await sb.from("orders").select("id,tourist_id,invoice_no,status,currency,fx_rate,subtotal_usd,fee_usd,total_usd,payment_ref,created_at").order("created_at",{ascending:false}).limit(300);
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  const paid=data.filter(o=>o.status==="paid"),open=data.filter(o=>o.status==="awaiting_payment");
  const sum=(a,k)=>a.reduce((s,o)=>s+Number(o[k]||0),0);
  document.getElementById("okpi").innerHTML=[["ad_rev",sum(paid,"total_usd")],["ad_fees_earned",sum(paid,"fee_usd")],["ad_open_orders",open.length]].map(function(c){return '<div class="kpi"><b>'+esc(c[0]==="ad_open_orders"?c[1]:"$"+a2money(c[1]))+'</b><small>'+esc(t(c[0]))+'</small></div>'}).join("");
  if(!data.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  const pp=await people(data.map(o=>o.tourist_id));
  w.innerHTML='<table class="adm-t"><thead><tr><th>#</th><th>'+esc(t("ad_col_who"))+'</th><th>'+esc(t("tr_total"))+'</th><th>'+esc(t("ad_col_status"))+'</th><th>'+esc(t("ad_col_created"))+'</th><th>'+esc(t("ad_col_actions"))+'</th></tr></thead><tbody>'+data.map(function(o){
    const p=pp[o.tourist_id]||{},b=[];
    if(o.status==="awaiting_payment")b.push('<button class="btn sm" onclick="adminOrder(\''+o.id+'\',\'paid\')">'+esc(t("ad_mark_paid"))+'</button><button class="btn sm alt" onclick="adminOrder(\''+o.id+'\',\'cancelled\')">'+esc(t("ad_cancel"))+'</button>');
    if(o.status==="paid")b.push('<button class="btn sm alt" onclick="adminOrder(\''+o.id+'\',\'refunded\')">'+esc(t("ad_refund"))+'</button>');
    return '<tr><td><a href="invoice.html?id='+esc(o.id)+'">'+esc(o.invoice_no)+'</a></td><td>'+esc(p.full_name||"—")+'<br><small>'+esc(p.email||"")+'</small></td><td>$'+a2money(o.total_usd)+'<br><small>'+a2money(o.total_usd*o.fx_rate)+' '+esc(o.currency)+'</small></td><td>'+esc(t("os_"+o.status))+(o.payment_ref?'<br><small>'+esc(o.payment_ref)+'</small>':'')+'</td><td>'+esc(String(o.created_at).slice(0,10))+'</td><td class="acts">'+b.join("")+'</td></tr>'}).join("")+'</tbody></table>';
}
async function adminOrder(id,status){
  let ref=null;
  if(status==="paid"){ref=prompt(t("ad_ref"),"");if(ref===null)return}
  else if(!confirm(t("ad_cancel")+"?"))return;
  const {error}=await sb.rpc("admin_set_order",{p_order:id,p_status:status,p_ref:ref||null});
  if(error){alert(error.message);return}
  adminLoadOrders();
}
async function adminLoadReports(){
  const w=document.getElementById("rwrap");if(!w)return;
  const {data,error}=await sb.from("reports").select("id,reporter_id,target_type,target_id,reason,status,created_at").order("created_at",{ascending:false}).limit(200);
  if(error){w.innerHTML='<p class="msg err">'+esc(error.message)+'</p>';return}
  if(!data.length){w.innerHTML='<p class="hint">'+esc(t("ad_none"))+'</p>';return}
  w.innerHTML='<table class="adm-t"><thead><tr><th>'+esc(t("ad_col_status"))+'</th><th>Target</th><th>Reason</th><th>'+esc(t("ad_col_actions"))+'</th></tr></thead><tbody>'+data.map(function(r){
    const b=[];
    if(r.target_type==="listing")b.push('<a class="btn sm alt" href="listing.html?id='+esc(r.target_id)+'">'+esc(t("mk_open"))+'</a><button class="btn sm alt" onclick="adminUnlist(\''+esc(r.target_id)+'\')">'+esc(t("ad_unlist"))+'</button>');
    if(r.status==="open")b.push('<button class="btn sm" onclick="adminReport(\''+r.id+'\',\'reviewed\')">'+esc(t("ad_reviewed"))+'</button><button class="btn sm alt" onclick="adminReport(\''+r.id+'\',\'dismissed\')">'+esc(t("ad_dismiss"))+'</button>');
    return '<tr><td>'+esc(r.status)+'<br><small>'+esc(String(r.created_at).slice(0,10))+'</small></td><td>'+esc(r.target_type)+'<br><small>'+esc(r.target_id)+'</small></td><td>'+esc(r.reason)+'</td><td class="acts">'+b.join("")+'</td></tr>'}).join("")+'</tbody></table>';
}
async function adminReport(id,status){
  const {error}=await sb.from("reports").update({status:status}).eq("id",id);
  if(error){alert(error.message);return}adminLoadReports();
}
async function adminUnlist(id){
  const {error}=await sb.from("listings").update({active:false}).eq("id",id);
  if(error){alert(error.message);return}alert(t("ad_saved"));
}
async function adminLoadSettings(){
  const f=document.getElementById("sform");if(!f)return;
  const {data}=await sb.from("platform_settings").select("key,value");
  const m={};(data||[]).forEach(function(r){m[r.key]=r.value});
  const rates=(m.fx&&m.fx.rates)||{},pct=m.fees&&m.fees.platform_fee_pct;
  f.innerHTML='<label>'+esc(t("ad_fee_pct"))+'<input name="pct" type="number" min="0" max="50" step="0.1" value="'+esc(pct==null?10:pct)+'"></label><h3>'+esc(t("ad_fx_h"))+'</h3><div class="setgrid">'+
    Object.keys(rates).filter(function(k){return k!=="USD"}).map(function(k){return '<label>'+esc(k)+'<input name="fx_'+esc(k)+'" type="number" min="0.0001" step="any" value="'+esc(rates[k])+'"></label>'}).join("")+'</div><button class="btn">'+esc(t("ad_save"))+'</button>';
}
async function adminSaveSettings(e){
  e.preventDefault();const f=e.target,rates={USD:1};
  [...f.elements].forEach(function(el){if(el.name&&el.name.indexOf("fx_")===0)rates[el.name.slice(3)]=+el.value});
  const pct=+f.elements.pct.value;
  const m=document.getElementById("smsg");
  if(!(pct>=0&&pct<=50)||Object.values(rates).some(function(v){return !(v>0)})){m.className="msg err";m.textContent="Invalid value";return}
  const r1=await sb.from("platform_settings").upsert({key:"fx",value:{base:"USD",as_of:new Date().toISOString().slice(0,10),note:"Indicative rates, set by the admin",rates:rates},updated_at:new Date().toISOString()});
  const r2=await sb.from("platform_settings").upsert({key:"fees",value:{platform_fee_pct:pct},updated_at:new Date().toISOString()});
  const er=r1.error||r2.error;m.className="msg "+(er?"err":"ok");m.textContent=er?er.message:t("ad_saved");
}
