// ---- Partner dashboard extras: withdrawals (Earnings tab) and Reviews tab
(function(){
function X(en,ar){return T2(en,ar)}
function money(n){return "$"+Number(n||0).toFixed(2)}
const ML={vodafone_cash:["Vodafone Cash","فودافون كاش"],instapay:["InstaPay","إنستا باي"],bank:["Bank account","حساب بنكي"]};
const STL={requested:["In review","قيد المراجعة"],approved:["Approved","تمت الموافقة"],paid:["Paid","تم الدفع"],rejected:["Not approved","غير موافق عليه"]};
let BAL=null;
async function renderWd(){
  const er=document.getElementById("pane_er");if(!er||typeof sb==="undefined")return;
  let box=document.getElementById("pd-wd");
  if(!box){box=document.createElement("div");box.id="pd-wd";er.insertBefore(box,er.firstChild)}
  const [b,w]=await Promise.all([sb.rpc("my_balance"),sb.from("withdrawals").select("id,amount_usd,method,account_name,account_number,status,note,created_at").order("created_at",{ascending:false}).limit(20)]);
  BAL=b.data||{available:0,pending:0,withdrawn:0,requested:0,min:20};
  const can=Number(BAL.available)>=Number(BAL.min)&&!Number(BAL.requested);
  let h='<h2>'+esc(X("Balance and withdrawals","الرصيد والسحب"))+'</h2><div class="pdk" style="margin:8px 0">'+
   [[money(BAL.available),X("Available to withdraw","متاح للسحب")],[money(BAL.pending),X("Paid by guests, service not done yet","مدفوع والخدمة لم تكتمل بعد")],[money(BAL.requested),X("In review","قيد المراجعة")],[money(BAL.withdrawn),X("Withdrawn so far","تم سحبه")]].map(k=>'<div class="pdkc" style="cursor:default"><b>'+esc(k[0])+'</b><small>'+esc(k[1])+'</small></div>').join("")+'</div>'+
   '<p class="sub">'+esc(X("Money becomes available after a paid booking is marked done. Platform fee is deducted. Minimum withdrawal: ","يصبح الرصيد متاحا بعد تعليم الحجز المدفوع كمكتمل. تُخصم رسوم المنصة. الحد الأدنى للسحب: "))+money(BAL.min)+'</p>';
  if(Number(BAL.requested))h+='<div class="pw-banner"><b>'+esc(X("A withdrawal is in progress","يوجد طلب سحب قيد التنفيذ"))+'</b><p>'+esc(X("You can request another one after it is paid or declined.","يمكنك طلب سحب جديد بعد الدفع أو الرفض."))+'</p></div>';
  else if(!can)h+='<p class="hint">'+esc(X("Your available balance is below the minimum, so withdrawing is not open yet.","رصيدك المتاح أقل من الحد الأدنى، لذلك السحب غير متاح بعد."))+'</p>';
  else h+='<form id="wdf" class="lform" onsubmit="pxWithdraw(event)" style="display:grid;gap:10px;max-width:460px"><label>'+esc(X("Amount (USD)","المبلغ (دولار)"))+'<input name="amt" type="number" min="'+esc(BAL.min)+'" max="'+esc(BAL.available)+'" step="0.01" value="'+esc(Number(BAL.available).toFixed(2))+'" required></label>'+
   '<label>'+esc(X("Method","طريقة السحب"))+'<select name="method" onchange="pxMethod(this.value)">'+Object.keys(ML).map(k=>'<option value="'+k+'">'+esc(X(ML[k][0],ML[k][1]))+'</option>').join("")+'</select></label>'+
   '<label>'+esc(X("Account holder name","اسم صاحب الحساب"))+'<input name="aname" required maxlength="120"></label>'+
   '<label id="wd-nl">'+esc(X("Vodafone Cash number","رقم فودافون كاش"))+'<input name="anum" required dir="ltr" inputmode="tel" maxlength="40" placeholder="01XXXXXXXXX"></label>'+
   '<label id="wd-bk" class="hidden">'+esc(X("Bank name","اسم البنك"))+'<input name="bank" maxlength="120"></label>'+
   '<button class="btn" id="wdb">'+esc(X("Request withdrawal","اطلب السحب"))+'</button><div id="wdm" class="msg" role="status"></div></form>';
  const rows=w.data||[];
  h+='<h3 class="mt">'+esc(X("Withdrawal history","سجل السحب"))+'</h3>'+(rows.length?'<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:14px"><tr><th style="padding:10px 12px;text-align:start">'+esc(X("Date","التاريخ"))+'</th><th style="padding:10px 12px;text-align:start">'+esc(X("Amount","المبلغ"))+'</th><th style="padding:10px 12px;text-align:start">'+esc(X("Method","الطريقة"))+'</th><th style="padding:10px 12px;text-align:start">'+esc(X("Status","الحالة"))+'</th></tr>'+rows.map(r=>'<tr style="border-top:1px solid #eee"><td style="padding:10px 12px">'+esc((r.created_at||"").slice(0,10))+'</td><td style="padding:10px 12px">'+money(r.amount_usd)+'</td><td style="padding:10px 12px">'+esc(X(ML[r.method][0],ML[r.method][1]))+'<br><small dir="ltr">'+esc(r.account_number)+'</small></td><td style="padding:10px 12px"><b>'+esc(X(STL[r.status][0],STL[r.status][1]))+'</b>'+(r.note?'<br><small>'+esc(r.note)+'</small>':'')+'</td></tr>').join("")+'</table></div>':'<p class="hint">'+esc(X("No withdrawals yet.","لا توجد عمليات سحب بعد."))+'</p>');
  box.innerHTML=h;
}
window.pxMethod=function(m){
  const l=document.getElementById("wd-nl");if(!l)return;const inp=l.querySelector("input");
  const txt={vodafone_cash:X("Vodafone Cash number","رقم فودافون كاش"),instapay:X("InstaPay address or phone","عنوان إنستا باي أو الهاتف"),bank:X("Account number or IBAN","رقم الحساب أو الآيبان")}[m];
  l.firstChild.nodeValue=txt;inp.placeholder=m==="vodafone_cash"?"01XXXXXXXXX":"";inp.inputMode=m==="bank"?"text":"text";
  document.getElementById("wd-bk").classList.toggle("hidden",m!=="bank");
};
window.pxWithdraw=async function(e){
  e.preventDefault();const f=e.target,m=document.getElementById("wdm"),b=document.getElementById("wdb");
  b.disabled=true;m.className="msg";m.textContent=X("Sending...","جارٍ الإرسال...");
  const r=await sb.rpc("request_withdrawal",{p_amount:+f.amt.value,p_method:f.method.value,p_name:f.aname.value,p_number:f.anum.value,p_bank:f.bank.value||null});
  if(r.error){m.className="msg err";m.textContent=r.error.message;b.disabled=false;return}
  renderWd();setTimeout(function(){const mm=document.getElementById("pd-wd");if(mm)mm.insertAdjacentHTML("afterbegin",'<div class="msg ok" role="status">'+esc(X("Withdrawal requested. We will notify you when it is reviewed.","تم إرسال طلب السحب. سنخبرك عند مراجعته."))+'</div>')},600);
};

function stars(n){n=Math.round(+n||0);return "★★★★★".slice(0,n)+"☆☆☆☆☆".slice(0,5-n)}
async function renderRv(){
  const box=document.getElementById("pd-rv");if(!box||typeof P==="undefined"||!P)return;
  const [a,l]=await Promise.all([sb.rpc("partner_rating",{p_partner:P.id}),sb.rpc("partner_reviews",{p_partner:P.id})]);
  const av=a.data&&a.data[0]?a.data[0]:{avg:0,cnt:0},rows=l.data||[];
  let h='<div class="pdkc" style="cursor:default;max-width:260px;margin-bottom:12px"><b style="color:#c9a24b">'+(av.cnt?stars(av.avg)+" "+Number(av.avg).toFixed(1):"-")+'</b><small>'+esc(av.cnt+" "+X("reviews","تقييم"))+'</small></div>';
  h+=rows.length?rows.map(r=>'<article class="lrev-i" style="background:#fff;border-radius:14px;padding:14px;margin-bottom:10px"><b style="color:#c9a24b">'+stars(r.rating)+'</b> <small>'+esc((r.created_at||"").slice(0,10))+' · '+esc(r.reviewer)+' · '+esc(r.listing_title)+'</small><p>'+esc(r.body||X("(no comment)","(بدون تعليق)"))+'</p>'+
     (r.partner_reply?'<p style="background:#f7f1e5;border-radius:10px;padding:8px 12px"><b>'+esc(X("Your reply","ردك"))+':</b> '+esc(r.partner_reply)+'</p>':'')+
     '<form onsubmit="pxReply(event,\''+r.id+'\')" style="display:flex;gap:8px;flex-wrap:wrap"><input name="t" maxlength="800" style="flex:1;min-width:180px" placeholder="'+esc(X("Write a public reply","اكتب ردا علنيا"))+'" value="'+esc(r.partner_reply||"")+'"><button class="btn sm dark">'+esc(X("Reply","رد"))+'</button></form></article>').join(""):'<p class="hint">'+esc(X("No reviews yet. Guests can rate you after a service is done.","لا توجد تقييمات بعد. يمكن للضيوف تقييمك بعد انتهاء الخدمة."))+'</p>';
  box.innerHTML=h;
}
window.pxReply=async function(e,id){e.preventDefault();const r=await sb.rpc("reply_review",{p_review:id,p_text:e.target.t.value});if(r.error){alert(r.error.message);return}renderRv()};

function setup(){
  if(typeof PDT==="undefined"||!document.getElementById("pane_er")||!document.getElementById("pdtabs"))return false;
  if(!PDT.some(t=>t[0]==="rv")){
    PDT.splice(4,0,["rv",["Reviews","التقييمات"]]);
    const p=document.createElement("div");p.className="pdpane hidden";p.id="pane_rv";p.innerHTML='<h2>'+esc(X("Reviews","التقييمات"))+'</h2><p class="sub">'+esc(X("What guests say about your services.","ما يقوله الضيوف عن خدماتك."))+'</p><div id="pd-rv"></div>';
    document.getElementById("pane_er").parentNode.appendChild(p);
    const og=window.pdGo;window.pdGo=function(k){og(k);if(k==="er")renderWd();if(k==="rv")renderRv()};
    pdTabs();
    const h=(location.hash||"").slice(1);if(h==="er")renderWd();if(h==="rv"){PDCUR="rv";pdTabs();renderRv()}
  }
  return true;
}
let n=0;const iv=setInterval(function(){n++;if((window.P||typeof P!=="undefined")&&setup()){if(!window.__wdinit){window.__wdinit=1;if(PDCUR==="er")renderWd()}clearInterval(iv)}if(n>80)clearInterval(iv)},400);
const dl=setInterval(function(){const r=document.getElementById("pd-rv"),w=document.getElementById("pd-wd");if(typeof P!=="undefined"&&P&&window.__wdinit){if(PDCUR==="rv"&&r&&!r.innerHTML)renderRv();if(PDCUR==="er"&&!w)renderWd()}},1500);setTimeout(function(){clearInterval(dl)},30000);
const ok=setInterval(function(){const pp=document.getElementById("ppay");if(pp&&!document.getElementById("pd-wd")&&document.getElementById("pane_er")&&document.getElementById("pane_er").contains(pp)){renderWd();clearInterval(ok)}},800);setTimeout(function(){clearInterval(ok)},60000);
})();
