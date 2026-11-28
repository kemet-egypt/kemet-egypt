// ---- shared: booking chat, report dialog, notifications
function kcEsc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
var KC_TIMER=null;
function kcClose(){if(KC_TIMER){clearInterval(KC_TIMER);KC_TIMER=null}var o=document.getElementById("kc-ov");if(o)o.remove()}
function kcOverlay(html){
  kcClose();var o=document.createElement("div");o.id="kc-ov";o.className="kc-ov";
  o.innerHTML='<div class="kc-box" role="dialog" aria-modal="true">'+html+'</div>';
  o.addEventListener("click",function(e){if(e.target===o)kcClose()});
  document.body.appendChild(o);return o;
}
async function kcOpenChat(bookingId,title){
  if(!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  kcOverlay('<div class="kc-h"><b>'+kcEsc(title||t("ch_title"))+'</b><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><div id="kc-list" class="kc-list"></div><form id="kc-form" class="kc-f"><input id="kc-in" maxlength="2000" autocomplete="off" placeholder="'+kcEsc(t("ch_ph"))+'"><button class="btn sm">'+kcEsc(t("ch_send"))+'</button></form>');
  async function load(){
    const {data,error}=await sb.from("messages").select("id,sender_id,body,created_at").eq("booking_id",bookingId).order("created_at");
    const l=document.getElementById("kc-list");if(!l)return;
    if(error){l.innerHTML='<p class="hint">'+kcEsc(error.message)+'</p>';return}
    if(!data.length){l.innerHTML='<p class="hint">'+kcEsc(t("ch_empty"))+'</p>';return}
    const atEnd=l.scrollHeight-l.scrollTop-l.clientHeight<40;
    l.innerHTML=data.map(function(m){return '<div class="kc-m '+(m.sender_id===user.id?"me":"th")+'"><span>'+kcEsc(m.body)+'</span><small>'+kcEsc(m.created_at.slice(11,16))+'</small></div>'}).join("");
    if(atEnd)l.scrollTop=l.scrollHeight;
  }
  document.getElementById("kc-form").onsubmit=async function(e){
    e.preventDefault();const i=document.getElementById("kc-in"),v=i.value.trim();if(!v)return;
    i.value="";
    const {error}=await sb.from("messages").insert({booking_id:bookingId,sender_id:user.id,body:v});
    if(error){alert(error.message);return}
    await load();const l=document.getElementById("kc-list");l.scrollTop=l.scrollHeight;
  };
  await load();const l=document.getElementById("kc-list");if(l)l.scrollTop=l.scrollHeight;
  KC_TIMER=setInterval(load,6000);
}
async function kcReport(type,id){
  if(!sb)return;
  const {data:{user}}=await sb.auth.getUser();
  if(!user){location.href="login.html";return}
  kcOverlay('<div class="kc-h"><b>'+kcEsc(t("rp_title"))+'</b><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><p class="hint">'+kcEsc(t("rp_sub"))+'</p><form id="kc-rf"><textarea id="kc-rr" rows="4" minlength="3" maxlength="1000" required></textarea><p id="kc-rm" class="hint"></p><button class="btn">'+kcEsc(t("rp_send"))+'</button></form>');
  document.getElementById("kc-rf").onsubmit=async function(e){
    e.preventDefault();
    const {error}=await sb.from("reports").insert({reporter_id:user.id,target_type:type,target_id:String(id),reason:document.getElementById("kc-rr").value.trim()});
    const m=document.getElementById("kc-rm");
    if(error){m.textContent=error.message;return}
    m.textContent=t("rp_done");setTimeout(kcClose,1200);
  };
}
async function kcLoadNotifs(boxId,badgeId){
  const box=document.getElementById(boxId);if(!box||!sb)return;
  const {data,error}=await sb.from("notifications").select("id,title,body,link,read,created_at").order("created_at",{ascending:false}).limit(50);
  if(error){box.innerHTML='<p class="hint">'+kcEsc(error.message)+'</p>';return}
  const unread=(data||[]).filter(function(n){return !n.read}).length;
  const b=badgeId&&document.getElementById(badgeId);if(b)b.textContent=unread?String(unread):"";
  if(!data.length){box.innerHTML='<p class="hint">'+kcEsc(t("nt_none"))+'</p>';return}
  box.innerHTML=data.map(function(n){return '<article class="bk"><div><b>'+kcEsc(n.title)+(n.read?"":' <span class="dot"></span>')+'</b><p class="hint">'+kcEsc(n.body||"")+' '+kcEsc(n.created_at.slice(0,16).replace("T"," "))+'</p></div>'+(n.link&&/^[\w\-.]+\.html$/.test(n.link)?'<a class="btn sm alt" href="'+kcEsc(n.link)+'">'+kcEsc(t("mk_open"))+'</a>':"")+'</article>'}).join("");
}
async function kcMarkAllRead(boxId,badgeId){
  await sb.from("notifications").update({read:true}).eq("read",false);
  kcLoadNotifs(boxId,badgeId);
}
document.addEventListener("keydown",function(e){if(e.key==="Escape")kcClose()});
