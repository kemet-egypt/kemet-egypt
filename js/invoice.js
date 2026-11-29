function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
var INV_ID=null;
// Paymob appends its own id= (transaction id) to the return URL, so the order is found via oid, or via the payment attempt it echoes back
async function invId(){
  if(INV_ID)return INV_ID;
  var q=new URLSearchParams(location.search),id=q.get("oid")||q.get("id");
  if(q.get("merchant_order_id")&&!q.get("oid")){var r=await sb.from("payment_attempts").select("order_id").eq("id",q.get("merchant_order_id")).maybeSingle();if(r.data&&r.data.order_id)id=r.data.order_id}
  INV_ID=id;return id;
}
async function loadInvoice(){
  const box=document.getElementById("inv");if(!box||!sb)return;
  const id=await invId();
  const {data:{user}}=await sb.auth.getUser();if(!user){location.href="login.html";return}
  const {data:o}=await sb.from("orders").select("*").eq("id",id).maybeSingle();
  if(!o){box.innerHTML='<p class="msg err" style="display:block">'+esc(t("l_missing"))+'</p>';return}
  const {data:bk}=await sb.from("bookings").select("starts_at,ends_at,guests,total_usd,status,listings(title,city)").eq("order_id",id).order("starts_at");
  const {data:ps}=await sb.rpc("order_pay_state",{p_order:o.id});const payable=!!(ps&&ps.payable),waiting=!!(ps&&ps.pending>0);const r=+o.fx_rate,fmt=function(u){return (u*r).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+" "+o.currency};
  box.innerHTML='<h1>'+esc(t("inv_title"))+' '+esc(o.invoice_no)+'</h1><p class="hint">'+esc(o.created_at.slice(0,10))+' · '+esc(t("os_"+o.status))+'</p>'+
   '<table class="itab"><thead><tr><th>'+esc(t("inv_item"))+'</th><th>'+esc(t("inv_dates"))+'</th><th>'+esc(t("d_guests"))+'</th><th>'+esc(o.currency)+'</th></tr></thead><tbody>'+
   (bk||[]).map(function(b){return '<tr><td>'+esc(b.listings&&b.listings.title)+'<br><small>'+esc(b.listings&&b.listings.city||"")+'</small></td><td>'+esc((b.starts_at||"").slice(0,10))+(b.ends_at&&b.ends_at!==b.starts_at?' → '+esc(b.ends_at.slice(0,10)):'')+'</td><td>'+b.guests+'</td><td>'+esc(fmt(+b.total_usd))+'</td></tr>'}).join("")+
   '</tbody></table><div class="sumrow"><span>'+esc(t("tr_sub"))+'</span><b>'+esc(fmt(+o.subtotal_usd))+'</b></div><div class="sumrow"><span>'+esc(t("tr_fee"))+'</span><b>'+esc(fmt(+o.fee_usd))+'</b></div><div class="sumrow tot"><span>'+esc(t("tr_total"))+'</span><b>'+esc(fmt(+o.total_usd))+'</b></div>'+
   '<p class="hint">'+esc(t("tr_fx_rate"))+' 1 USD = '+r+' '+esc(o.currency)+'.'+(o.status==="awaiting_payment"?' '+esc(t("tr_pay_note")):'')+'</p>'+
   (o.status==="awaiting_payment"&&waiting?'<p class="msg" style="display:block;background:#fff6dc;color:#6a4b00">'+esc(t("ap_wait_pay"))+(ps&&ps.respond_by?' '+esc(t("ap_resp_by"))+' '+esc(new Date(ps.respond_by).toLocaleString()):'')+'</p>':o.status==="awaiting_payment"&&!payable?'<p class="hint">'+esc(t("ap_nothing"))+'</p>':o.status==="awaiting_payment"?(ps&&ps.pay_by?'<p class="msg" style="display:block;background:#fff6dc;color:#6a4b00"><b>'+esc(t("ap_payby"))+' '+esc(new Date(ps.pay_by).toLocaleString())+'</b>. '+esc(t("ap_payby_h"))+'</p>':'')+'<div class="payrow"><button class="btn" id="paybtn">'+esc(t("pay_card"))+'</button></div><p class="hint">'+esc(t("pay_secure"))+'</p><p class="msg" id="paymsg"></p>':o.status==="paid"?'<p class="msg ok" style="display:block">'+esc(t("pay_done"))+'</p>':'')+
   '<div class="payrow"><button class="btn" onclick="window.print()">'+esc(t("inv_print"))+'</button><a class="btn alt" href="app.html#orders">'+esc(t("ac_bookings"))+'</a></div>';
}
function payMsg(k,err){var m=document.getElementById("paymsg");if(!m)return;m.textContent=t(k);m.className="msg "+(err?"err":"ok");m.style.display="block"}
async function startPay(id){
  var b=document.getElementById("paybtn");b.disabled=true;payMsg("pay_wait");
  try{
    var {data:{session}}=await sb.auth.getSession(),C=window.APP_CONFIG;
    var r=await fetch(C.SUPABASE_URL+"/functions/v1/paymob",{method:"POST",headers:{"Content-Type":"application/json",apikey:C.SUPABASE_ANON_KEY,Authorization:"Bearer "+session.access_token},body:JSON.stringify({order_id:id})});
    var j=await r.json();
    if(j.configured===false){b.disabled=false;payMsg("pay_off");return}
    if(j.checkout_url){location.href=j.checkout_url;return}
    b.disabled=false;payMsg("pay_err",true);
  }catch(e){b.disabled=false;payMsg("pay_err",true)}
}
async function afterPay(id){
  payMsg("pay_check");
  for(var i=0;i<12;i++){
    var {data:o}=await sb.from("orders").select("status").eq("id",id).maybeSingle();
    if(o&&o.status==="paid"){location.href="invoice.html?id="+id;return}
    await new Promise(function(r){setTimeout(r,2500)});
  }
  payMsg("pay_pending",true);
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(function(){loadInvoice().then(function(){
  var id=INV_ID,b=document.getElementById("paybtn");
  if(b){b.addEventListener("click",function(){startPay(id)});if(new URLSearchParams(location.search).get("paid"))afterPay(id)}
})},80)});
