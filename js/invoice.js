function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
async function loadInvoice(){
  const box=document.getElementById("inv");if(!box||!sb)return;
  const id=new URLSearchParams(location.search).get("id");
  const {data:{user}}=await sb.auth.getUser();if(!user){location.href="login.html";return}
  const {data:o}=await sb.from("orders").select("*").eq("id",id).maybeSingle();
  if(!o){box.innerHTML='<p class="msg err" style="display:block">'+esc(t("l_missing"))+'</p>';return}
  const {data:bk}=await sb.from("bookings").select("starts_at,ends_at,guests,total_usd,status,listings(title,city)").eq("order_id",id).order("starts_at");
  const r=+o.fx_rate,fmt=function(u){return (u*r).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})+" "+o.currency};
  box.innerHTML='<h1>'+esc(t("inv_title"))+' '+esc(o.invoice_no)+'</h1><p class="hint">'+esc(o.created_at.slice(0,10))+' · '+esc(t("os_"+o.status))+'</p>'+
   '<table class="itab"><thead><tr><th>'+esc(t("inv_item"))+'</th><th>'+esc(t("inv_dates"))+'</th><th>'+esc(t("d_guests"))+'</th><th>'+esc(o.currency)+'</th></tr></thead><tbody>'+
   (bk||[]).map(function(b){return '<tr><td>'+esc(b.listings&&b.listings.title)+'<br><small>'+esc(b.listings&&b.listings.city||"")+'</small></td><td>'+esc((b.starts_at||"").slice(0,10))+(b.ends_at&&b.ends_at!==b.starts_at?' → '+esc(b.ends_at.slice(0,10)):'')+'</td><td>'+b.guests+'</td><td>'+esc(fmt(+b.total_usd))+'</td></tr>'}).join("")+
   '</tbody></table><div class="sumrow"><span>'+esc(t("tr_sub"))+'</span><b>'+esc(fmt(+o.subtotal_usd))+'</b></div><div class="sumrow"><span>'+esc(t("tr_fee"))+'</span><b>'+esc(fmt(+o.fee_usd))+'</b></div><div class="sumrow tot"><span>'+esc(t("tr_total"))+'</span><b>'+esc(fmt(+o.total_usd))+'</b></div>'+
   '<p class="hint">'+esc(t("tr_fx_rate"))+' 1 USD = '+r+' '+esc(o.currency)+'. '+esc(t("tr_pay_note"))+'</p>'+
   '<p><button class="btn" onclick="window.print()">'+esc(t("inv_print"))+'</button> <a class="btn alt" href="app.html#orders">'+esc(t("ac_bookings"))+'</a></p>';
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(loadInvoice,80)});
