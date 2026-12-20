// ---- shared: booking chat, report dialog, notifications
function kcEsc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
var KC_TIMER=null,KC_PR=null,KC_PT=null;
function kcL(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
function kcSeen(ts){if(!ts)return "";var d=new Date(ts);if(isNaN(d))return "";var n=new Date(),hm=d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",hour12:false}),y=new Date(n);y.setDate(n.getDate()-1);
  if(d.toDateString()===n.toDateString())return kcL("today ","اليوم ")+hm;if(d.toDateString()===y.toDateString())return kcL("yesterday ","امبارح ")+hm;return d.toLocaleDateString([],{day:"numeric",month:"short"})+" "+hm}
function kcBeat(){if(typeof sb!=="undefined"&&sb&&document.visibilityState==="visible")sb.auth.getSession().then(function(r){if(r.data&&r.data.session)sb.rpc("touch_seen")})}
setTimeout(kcBeat,2500);setInterval(kcBeat,60000);
function kcTile(lat,lon,z){var n=Math.pow(2,z),x=Math.floor((lon+180)/360*n),la=lat*Math.PI/180,y=Math.floor((1-Math.log(Math.tan(la)+1/Math.cos(la))/Math.PI)/2*n);return {x:x,y:y,url:"https://tile.openstreetmap.org/"+z+"/"+x+"/"+y+".png"}}
function kcShrink(file,max){return new Promise(function(res,rej){var im=new Image(),u=URL.createObjectURL(file);im.onload=function(){var k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(function(b){b?res(b):rej(new Error("image"))},"image/jpeg",.82)};im.onerror=function(){rej(new Error("image"))};im.src=u})}
function kcClose(){if(window.kcStop)kcStop();if(KC_TIMER){clearInterval(KC_TIMER);KC_TIMER=null}var o=document.getElementById("kc-ov");if(o)o.remove()}
function kcOverlay(html,cls){
  kcClose();var o=document.createElement("div");o.id="kc-ov";o.className="kc-ov";
  o.innerHTML='<div class="kc-box '+(cls||"")+'" role="dialog" aria-modal="true">'+html+'</div>';
  o.addEventListener("click",function(e){if(e.target===o)kcClose()});
  document.body.appendChild(o);return o;
}
var KC_CH=null,KC_LANGS={ar:"العربية",en:"English",fr:"Français",de:"Deutsch",es:"Español",it:"Italiano",ru:"Русский",zh:"中文",ja:"日本語",ko:"한국어",tr:"Türkçe",pt:"Português",nl:"Nederlands",pl:"Polski",hi:"हिन्दी",uk:"Українська",sv:"Svenska",el:"Ελληνικά",he:"עברית",fa:"فارسی",id:"Indonesia",cs:"Čeština",ro:"Română"};
function kcTime(i){var d=new Date(i);return isNaN(d)?String(i).slice(11,16):d.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",hour12:false})}
function kcLang(){var l=localStorage.getItem("chat_lang")||(typeof LANG!=="undefined"?LANG:"en");l=String(l).toLowerCase().split("-")[0];return KC_LANGS[l]?l:"en"}
function kcStop(){if(KC_PR&&typeof sb!=="undefined"&&sb){try{sb.removeChannel(KC_PR)}catch(e){}}KC_PR=null;if(KC_PT){clearInterval(KC_PT);KC_PT=null}if(window.kcRecStop)kcRecStop(true);if(KC_CH&&typeof sb!=="undefined"&&sb){try{sb.removeChannel(KC_CH)}catch(e){}}KC_CH=null}
async function kcOpenChat(bookingId,title){
  return kcThread({tbl:"messages",col:"booking_id",val:bookingId,trTbl:"message_translations",kind:"",rich:true,title:title,sub:t("ch_sub"),ph:t("ch_ph"),
    mine:function(m,u){return m.sender_id===u.id},
    send:function(u,v,att,extra){return sb.from("messages").insert(Object.assign({booking_id:bookingId,sender_id:u.id,body:v||""},extra||{}))},
    markRead:function(){return sb.rpc("mark_chat_read",{b:bookingId})}});
}
async function kcThread(cfg){
  if(!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  if(cfg.val===null)cfg.val=user.id;
  var bookingId=cfg.val,title=cfg.title;
  var lang=kcLang(),tr={},busy={},fail=0,shown={};
  const opts=Object.keys(KC_LANGS).map(function(k){return '<option value="'+k+'"'+(k===lang?" selected":"")+'>'+kcEsc(KC_LANGS[k])+'</option>'}).join("");
  kcOverlay('<div class="kc-h">'+(cfg.rich?'<span id="kc-av" class="kc-av"></span>':'')+(cfg.back?'<button class="kc-x kc-back" onclick="kcOpenSupport()" aria-label="Back">‹</button>':'')+'<div><b>'+kcEsc(title||t("ch_title"))+'</b><small id="kc-sub">'+kcEsc(cfg.sub)+'</small></div>'+(cfg.rich?'<button class="kc-x kc-sos" title="'+kcEsc(kcL("Safety and emergency","الأمان والطوارئ"))+'" aria-label="'+kcEsc(kcL("Safety and emergency","الأمان والطوارئ"))+'" onclick="kcSafety(\''+bookingId+'\')">🛟</button>':'')+'<button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div>'+
    '<label class="kc-lg"><span>'+kcEsc(t("ch_lang"))+'</span><select id="kc-lang" aria-label="'+kcEsc(t("ch_lang"))+'">'+opts+'</select></label>'+
    '<div id="kc-list" class="kc-list"></div><div id="kc-bar"></div>'+(cfg.tbl==="messages"&&window.KC_QUICK?'<div class="kc-quick">'+window.KC_QUICK.map(function(q,i){return '<button type="button" data-q="'+i+'">'+kcEsc(q)+'</button>'}).join("")+'</div>':'')+'<div id="kc-rec" class="kc-rec" hidden></div><form id="kc-form" class="kc-f">'+(cfg.rich?'<label class="kc-clip" title="'+kcEsc(kcL("Photo","صورة"))+'">📷<input type="file" id="kc-img" accept="image/jpeg,image/png,image/webp" hidden></label><button type="button" class="kc-clip kc-ib" id="kc-loc" title="'+kcEsc(kcL("Share my location","مشاركة موقعي"))+'">📍</button><button type="button" class="kc-clip kc-ib" id="kc-mic" title="'+kcEsc(kcL("Voice note","رسالة صوتية"))+'">🎤</button>':'')+(cfg.attach?'<label class="kc-clip" title="'+kcEsc(t("sp_attach"))+'">📎<input type="file" id="kc-file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden></label>':'')+'<input id="kc-in" maxlength="2000" autocomplete="off" placeholder="'+kcEsc(cfg.ph)+'"><button class="kc-send">'+kcEsc(t("ch_send"))+'</button></form>',"kc-chat");
  var qk=document.querySelector('.kc-quick');if(qk)qk.onclick=function(e){var b=e.target.closest('button[data-q]');if(!b)return;var inp=document.getElementById('kc-in');inp.value=window.KC_QUICK[+b.getAttribute('data-q')];inp.focus()};
  var data=[],peer=null,peerOpen=false,peerTyping=false,media={},mbusy={},typT=null;
  function peerAv(sz){var a=peer&&peer.url?'<img class="kc-pa" alt="" src="'+kcEsc(peer.url)+'">':'<span class="kc-pa kc-pi">'+kcEsc(((peer&&peer.name)||"?").trim().charAt(0).toUpperCase())+'</span>';return a}
  function tickState(m){if(m.read_at)return "s";if(peer&&peer.last_seen&&new Date(peer.last_seen)>=new Date(m.created_at))return "d";return "n"}
  function tick(m){var k=tickState(m);return k==="s"?' <span class="kc-tk s" title="'+kcEsc(kcL("Seen","اتشافت"))+'">✓✓</span>':k==="d"?' <span class="kc-tk" title="'+kcEsc(kcL("Delivered","وصلت"))+'">✓✓</span>':' <span class="kc-tk" title="'+kcEsc(kcL("Sent","اتبعت"))+'">✓</span>'}
  var KC_PRES_ON=false,KC_ME_SHOW=true;
  function paintSub(){var el=document.getElementById("kc-sub");if(!el||!cfg.rich||!peer)return;var t2,cl="";if(!KC_PRES_ON){el.className="kc-sub";el.textContent=cfg.sub;var av0=document.getElementById("kc-av");if(av0){av0.innerHTML=peerAv();av0.className="kc-av"}return}
    if(peerTyping){t2=kcL("typing…","بيكتب…");cl="on"}else if(peerOpen){t2=kcL("Has this chat open now","فاتح المحادثة دلوقتي");cl="on"}else if(peer.online){t2=kcL("Online","أونلاين");cl="on"}else if(peer.last_seen){t2=kcL("Last seen ","آخر ظهور ")+kcSeen(peer.last_seen)}else t2=cfg.sub;
    el.className="kc-sub "+cl;el.textContent=t2;var av=document.getElementById("kc-av");if(av){av.innerHTML=peerAv();av.className="kc-av"+((peer.online||peerOpen)?" on":"")}}
  async function loadPeer(){if(!cfg.rich)return;var r=await sb.rpc("chat_peer",{b:bookingId});var p=r.data&&r.data[0];if(!p)return;
    if(!peer||peer.avatar!==p.avatar){p.url=null;if(p.avatar){if(p.bucket==="avatars"){var q=await sb.storage.from("avatars").createSignedUrl(p.avatar,3600);if(q.data)p.url=q.data.signedUrl}else p.url=apiStorageUrl(p.avatar)}}else p.url=peer.url;
    peer=p;paintSub();syncPres();render()}
  function syncPres(){if(!KC_PR)return;var stt=KC_PR.presenceState(),pk=peer&&peer.peer_id,ps=pk&&stt[pk];peerOpen=!!(ps&&ps.length);peerTyping=!!(ps&&ps.some(function(x){return x.typing}));paintSub();render()}
  function track(ty){if(KC_ME_SHOW&&KC_PR&&KC_PR.state==="joined"){try{KC_PR.track({typing:!!ty,at:Date.now()})}catch(e){}}}
  async function fetchTr(m){
    if(busy[m.id]||fail>=3)return;busy[m.id]=1;
    try{
      const s=(await sb.auth.getSession()).data.session;
      const r=await fetch(APP_CONFIG.SUPABASE_URL+"/functions/v1/translate-message",{method:"POST",headers:{"Content-Type":"application/json",apikey:APP_CONFIG.SUPABASE_ANON_KEY,Authorization:"Bearer "+s.access_token},body:JSON.stringify({message_id:m.id,lang:lang,kind:cfg.kind})});
      const j=await r.json();if(r.ok&&j.text){tr[m.id]=j.text;fail=0}else fail++;
    }catch(e){fail++}
    delete busy[m.id];render();
  }
  function render(){
    const l=document.getElementById("kc-list");if(!l)return;
    var pl=l.querySelector("audio");if(pl&&!pl.paused&&!pl.ended)return;
    if(!data.length){l.innerHTML='<p class="hint">'+kcEsc(cfg.empty||t("ch_empty"))+'</p>';return}
    const atEnd=l.scrollHeight-l.scrollTop-l.clientHeight<60;
    var pending=0;
    var lastMine=-1;if(cfg.rich)data.forEach(function(m,i){if(cfg.mine(m,user)&&!m.system)lastMine=i});
    var out=data.map(function(m,ix){return wrapTh(bubble(m,ix))}).join("");
    if(cfg.rich&&peerTyping)out+='<div class="kc-r th">'+peerAv()+'<span class="kc-typ"><i></i><i></i><i></i></span></div>';
    function wrapTh(h){return cfg.rich&&h.indexOf('<div class="kc-m th')===0?'<div class="kc-r th">'+peerAv()+h+'</div>':h}
    function bubble(m,ix){
      const mine=cfg.mine(m,user),tt=tr[m.id],time=kcEsc(kcTime(m.created_at));
      if(cfg.rich&&m.kind&&m.kind!=="text"){
        var inner="",tk=mine?tick(m)+(ix===lastMine?'<em class="kc-lbl">'+kcEsc(tickState(m)==="s"?kcL("Seen","اتشافت"):tickState(m)==="d"?kcL("Delivered","وصلت"):kcL("Sent","اتبعت"))+'</em>':''):'';
        if(m.kind==="image")inner='<a href="#" class="kc-img" data-p="'+kcEsc(m.attach_path)+'"><img alt="'+kcEsc(kcL("Photo","صورة"))+'" data-mp="'+kcEsc(m.attach_path)+'"></a>';
        else if(m.kind==="voice")inner='<div class="kc-vn"><audio controls preload="none" data-mp="'+kcEsc(m.attach_path)+'"></audio><span>'+kcEsc(m.duration_s?Math.floor(m.duration_s/60)+":"+String(m.duration_s%60).padStart(2,"0"):"")+'</span></div>';
        else if(m.kind==="location"){var tl=kcTile(m.lat,m.lon,15);inner='<a class="kc-loc" target="_blank" rel="noopener" href="https://www.openstreetmap.org/?mlat='+m.lat+'&mlon='+m.lon+'#map=16/'+m.lat+'/'+m.lon+'"><span class="kc-lt" style="background-image:url('+tl.url+')"></span><b>📍 '+kcEsc(kcL("Shared location","موقع مشترك"))+'</b><small>'+kcEsc(kcL("Tap to open the map","اضغط لفتح الخريطة"))+'</small></a>'}
        return '<div class="kc-m '+(mine?'me':'th')+' kc-rich">'+inner+'<small>'+time+tk+'</small></div>';
      }
      const att=cfg.rich?'':m.attach_path?'<a href="#" class="kc-att" data-p="'+kcEsc(m.attach_path)+'" data-img="'+(/^image\//.test(m.attach_type||"")?1:0)+'">📎 '+kcEsc(m.attach_name||"file")+'</a>':'';
      if(m.system)return '<div class="kc-sys">'+kcEsc(m.body)+'</div>';
      if(mine)return '<div class="kc-m me">'+(m.body?'<span dir="auto">'+kcEsc(m.body)+'</span>':'')+att+'<small>'+time+(cfg.rich?tick(m)+(ix===lastMine?'<em class="kc-lbl">'+kcEsc(tickState(m)==="s"?kcL("Seen","اتشافت"):tickState(m)==="d"?kcL("Delivered","وصلت"):kcL("Sent","اتبعت"))+'</em>':''):(m.read_at?' ✓✓':' ✓'))+'</small></div>';
      if(!m.body)return '<div class="kc-m th">'+att+'<small>'+time+'</small></div>';
      const same=tt&&tt.trim()===m.body.trim();
      if(!tt){pending++;return '<div class="kc-m th"><span dir="auto">'+kcEsc(m.body)+'</span>'+att+'<small>'+time+' · '+kcEsc(fail>=3?t("ch_unavail"):t("ch_translating"))+'</small></div>'}
      return '<div class="kc-m th"><span dir="auto">'+kcEsc(tt)+'</span>'+(same?'':'<a href="#" class="kc-orig" data-id="'+kcEsc(m.id)+'">'+kcEsc(shown[m.id]?t("ch_hide"):t("ch_show"))+'</a>'+(shown[m.id]?'<span class="kc-o" dir="auto">'+kcEsc(m.body)+'</span>':''))+att+'<small>'+time+'</small></div>';
    }
    l.innerHTML=out;
    l.querySelectorAll("[data-mp]").forEach(function(el){var p=el.getAttribute("data-mp");if(media[p]){el.src=media[p];return}if(mbusy[p])return;mbusy[p]=1;sb.storage.from("chat-files").createSignedUrl(p,3600).then(function(r){delete mbusy[p];if(r.data){media[p]=r.data.signedUrl;render()}})});
    l.querySelectorAll(".kc-img").forEach(function(a){a.onclick=function(e){e.preventDefault();var u=media[a.getAttribute("data-p")];if(u)window.open(u,"_blank")}});
    l.querySelectorAll(".kc-att").forEach(function(a){a.onclick=async function(e){e.preventDefault();var w=a.getAttribute("data-img")==="1"?window.open("","_blank"):null;const r=await sb.storage.from("support-files").createSignedUrl(a.getAttribute("data-p"),300);if(r.error){if(w)w.close();alert(r.error.message);return}if(w)w.location=r.data.signedUrl;else window.open(r.data.signedUrl,"_blank")}});
    l.querySelectorAll(".kc-orig").forEach(function(a){a.onclick=function(e){e.preventDefault();var i=a.getAttribute("data-id");shown[i]=!shown[i];render()}});
    if(atEnd)l.scrollTop=l.scrollHeight;
  }
  async function load(){
    const {data:d,error}=await sb.from(cfg.tbl).select("id,sender_id,body,created_at,read_at"+(cfg.kind?",from_support,system,attach_path,attach_name,attach_type":"")+(cfg.rich?",kind,attach_path,attach_name,attach_type,duration_s,lat,lon":"")).eq(cfg.col,cfg.val).order("created_at");
    const l=document.getElementById("kc-list");if(!l)return;
    if(error){l.innerHTML='<p class="hint">'+kcEsc(error.message)+'</p>';return}
    data=d;
    const ids=d.filter(function(m){return !cfg.mine(m,user)}).map(function(m){return m.id});
    if(ids.length){
      const {data:tt}=await sb.from(cfg.trTbl).select("message_id,body").eq("lang",lang).in("message_id",ids);
      (tt||[]).forEach(function(x){tr[x.message_id]=x.body});
    }
    render();
    d.forEach(function(m){if(m.body&&!m.system&&!cfg.mine(m,user)&&!tr[m.id])fetchTr(m)});
    if(cfg.afterLoad)cfg.afterLoad();
    if(d.some(function(m){return !cfg.mine(m,user)&&!m.read_at}))cfg.markRead().then(function(){if(window.kcBadges)kcBadges();if(window.kcSupportBadge)kcSupportBadge()});
  }
  var fin=document.getElementById("kc-file");if(fin)fin.onchange=function(){var i=document.getElementById("kc-in");i.placeholder=fin.files[0]?"📎 "+fin.files[0].name:cfg.ph};
  document.getElementById("kc-lang").onchange=function(e){
    lang=e.target.value;tr={};fail=0;localStorage.setItem("chat_lang",lang);
    sb.from("profiles").update({chat_lang:lang}).eq("id",user.id).then(function(){});
    load();
  };
  document.getElementById("kc-form").onsubmit=async function(e){
    e.preventDefault();const i=document.getElementById("kc-in"),v=i.value.trim(),fi=document.getElementById("kc-file"),f=fi&&fi.files[0];if(!v&&!f)return;
    var att=null;
    if(f){
      if(f.size>5242880){alert(t("sp_toobig"));fi.value="";return}
      var nm=f.name.replace(/[^A-Za-z0-9._-]/g,"_").slice(-60),path=cfg.owner+"/"+cfg.val+"-"+Date.now()+"-"+nm;
      const up=await sb.storage.from("support-files").upload(path,f,{contentType:f.type});
      if(up.error){alert(up.error.message);return}
      att={path:path,name:f.name,type:f.type};fi.value="";document.getElementById("kc-in").placeholder=cfg.ph;
    }
    i.value="";
    const {error}=await cfg.send(user,v,att);
    if(error){alert(error.message);return}
    await load();const l=document.getElementById("kc-list");l.scrollTop=l.scrollHeight;
  };
  async function sendRich(extra){var r=await cfg.send(user,"",null,extra);if(r.error){alert(r.error.message);return false}await load();var q=document.getElementById("kc-list");if(q)q.scrollTop=q.scrollHeight;return true}
  async function upFile(blob,ext,ct){var path=bookingId+"/"+user.id+"-"+Date.now()+"."+ext;var u=await sb.storage.from("chat-files").upload(path,blob,{contentType:ct});if(u.error){alert(u.error.message);return null}return path}
  if(cfg.rich){
    var im=document.getElementById("kc-img");
    im.onchange=async function(){var f=im.files[0];im.value="";if(!f)return;if(!/^image\//.test(f.type)){alert(kcL("Please choose a photo","اختار صورة"));return}
      try{var b=await kcShrink(f,1600);var p=await upFile(b,"jpg","image/jpeg");if(p)await sendRich({kind:"image",attach_path:p,attach_name:"photo.jpg",attach_type:"image/jpeg"})}catch(e){alert(kcL("Could not send the photo","مقدرناش نبعت الصورة"))}};
    document.getElementById("kc-loc").onclick=function(){if(!navigator.geolocation){alert(t("tk_nogeo"));return}
      navigator.geolocation.getCurrentPosition(function(p){sendRich({kind:"location",lat:p.coords.latitude,lon:p.coords.longitude})},function(e){alert(e.code===1?t("tk_denied"):t("tk_geoerr"))},{enableHighAccuracy:true,timeout:15000})};
    var rec=null;
    window.kcRecStop=function(cancel){if(!rec)return;var r=rec;rec=null;r.cancel=!!cancel;try{r.mr.state!=="inactive"&&r.mr.stop()}catch(e){}r.st.getTracks().forEach(function(x){x.stop()});clearInterval(r.iv);var bar=document.getElementById("kc-rec");if(bar){bar.hidden=true;bar.innerHTML=""}};
    document.getElementById("kc-mic").onclick=async function(){
      if(rec)return;if(!navigator.mediaDevices||!window.MediaRecorder){alert(kcL("Voice notes are not supported on this browser","الرسائل الصوتية مش متاحة على المتصفح ده"));return}
      var st;try{st=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){alert(kcL("Allow the microphone to record","اسمح بالميكروفون عشان تسجل"));return}
      var mt=["audio/webm;codecs=opus","audio/webm","audio/mp4","audio/ogg;codecs=opus"].find(function(x){return MediaRecorder.isTypeSupported(x)})||"";
      var mr=new MediaRecorder(st,mt?{mimeType:mt}:{}),chunks=[],t0=Date.now();
      rec={mr:mr,st:st,cancel:false};
      mr.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data)};
      var me=rec;
      mr.onstop=async function(){if(me.cancel)return;var secs=Math.max(1,Math.round((Date.now()-t0)/1000)),base=(mr.mimeType||mt||"audio/webm").split(";")[0],ext=base.indexOf("mp4")>=0?"m4a":base.indexOf("ogg")>=0?"ogg":"webm",blob=new Blob(chunks,{type:base});
        if(blob.size>5242880){alert(t("sp_toobig"));return}
        var p=await upFile(blob,ext,base);if(p)await sendRich({kind:"voice",attach_path:p,attach_name:"voice."+ext,attach_type:base,duration_s:secs})};
      mr.start();
      var bar=document.getElementById("kc-rec");bar.hidden=false;
      bar.innerHTML='<span class="kc-dot"></span><b id="kc-rt">0:00</b><span class="kc-sp"></span><button type="button" class="btn sm alt" id="kc-rc">'+kcEsc(kcL("Cancel","إلغاء"))+'</button><button type="button" class="btn sm" id="kc-rs">'+kcEsc(kcL("Send","إرسال"))+'</button>';
      me.iv=setInterval(function(){var s2=Math.round((Date.now()-t0)/1000),e=document.getElementById("kc-rt");if(e)e.textContent=Math.floor(s2/60)+":"+String(s2%60).padStart(2,"0");if(s2>=120)kcRecStop(false)},500);
      document.getElementById("kc-rc").onclick=function(){kcRecStop(true)};document.getElementById("kc-rs").onclick=function(){kcRecStop(false)};
    };
    document.getElementById("kc-in").addEventListener("input",function(){track(true);clearTimeout(typT);typT=setTimeout(function(){track(false)},2500)});
    document.getElementById("kc-form").addEventListener("submit",function(){clearTimeout(typT);track(false)});
    loadPeer();
  }
  await load();const l0=document.getElementById("kc-list");if(l0)l0.scrollTop=l0.scrollHeight;
  kcStop();
  if(cfg.rich)KC_PT=setInterval(loadPeer,20000);
  if(cfg.rich){try{kcBeat();
    var mp=await sb.from("profiles").select("show_presence").eq("id",user.id).maybeSingle();KC_ME_SHOW=!(mp.data&&mp.data.show_presence===false);
    await sb.realtime.setAuth();
    KC_PR=sb.channel("kcp-"+bookingId,{config:{private:true,presence:{key:user.id}}});
    KC_PR.on("presence",{event:"sync"},syncPres).subscribe(function(s2){
      if(s2==="SUBSCRIBED"){KC_PRES_ON=true;if(KC_ME_SHOW)track(false);paintSub()}
      else if(s2==="CHANNEL_ERROR"||s2==="TIMED_OUT"||s2==="CLOSED"){KC_PRES_ON=false;peerOpen=false;peerTyping=false;paintSub()}})}catch(e){KC_PRES_ON=false}}
  try{KC_CH=sb.channel("kc-"+cfg.tbl+bookingId).on("postgres_changes",{event:"*",schema:"public",table:cfg.tbl,filter:cfg.col+"=eq."+bookingId},load).on("postgres_changes",{event:"INSERT",schema:"public",table:cfg.trTbl},load).subscribe()}catch(e){}
  KC_TIMER=setInterval(load,10000);
}
// support unread badge: any element with data-kcsup gets a count
async function kcSupportBadge(){
  if(typeof sb==="undefined"||!sb)return;
  var r=await sb.rpc("support_unread");var n=Number(r.data||0);
  document.querySelectorAll("[data-kcsup]").forEach(function(b){
    var s=b.querySelector(".kc-badge");
    if(!n){if(s)s.remove();return}
    if(!s){s=document.createElement("span");s.className="kc-badge";b.appendChild(s)}
    s.textContent=n>9?"9+":n;
  });
}
setInterval(function(){if(document.querySelector("[data-kcsup]"))kcSupportBadge()},30000);
setTimeout(function(){if(document.querySelector("[data-kcsup]"))kcSupportBadge()},1500);
// unread badges on every chat button: <button data-kcb="BOOKING_ID">
async function kcBadges(){
  if(typeof sb==="undefined"||!sb)return;
  const {data}=await sb.rpc("chat_unread");if(!data)return;
  var m={};data.forEach(function(r){m[r.booking_id]=Number(r.n)});
  document.querySelectorAll("[data-kcb]").forEach(function(b){
    var n=m[b.getAttribute("data-kcb")]||0,s=b.querySelector(".kc-badge");
    if(!n){if(s)s.remove();return}
    if(!s){s=document.createElement("span");s.className="kc-badge";b.appendChild(s)}
    s.textContent=n>9?"9+":n;
  });
}
setInterval(function(){if(document.querySelector("[data-kcb]"))kcBadges()},30000);
// ---- live location: partner shares from the phone browser, tourist watches on an OpenStreetMap map
var KC_SHARE={};
function kcLeaflet(){
  return new Promise(function(res){
    if(window.L)return res();
    var c=document.createElement("link");c.rel="stylesheet";c.href="vendor/leaflet/leaflet.css";document.head.appendChild(c);
    var s=document.createElement("script");s.src="vendor/leaflet/leaflet.js";s.onload=res;document.head.appendChild(s);
  });
}
function kcKm(a,b,c,d){var R=6371,r=Math.PI/180,x=Math.sin((c-a)*r/2),y=Math.sin((d-b)*r/2),h=x*x+Math.cos(a*r)*Math.cos(c*r)*y*y;return 2*R*Math.asin(Math.sqrt(h))}
function kcPill(){
  var p=document.getElementById("kc-pill"),ids=Object.keys(KC_SHARE);
  if(!ids.length){if(p)p.remove();return}
  if(!p){p=document.createElement("div");p.id="kc-pill";p.className="kc-pill";document.body.appendChild(p)}
  p.innerHTML='<span class="dot"></span><span>'+kcEsc(t("tk_sharing"))+'</span><button class="btn sm alt" id="kc-pill-stop">'+kcEsc(t("tk_stop"))+'</button>';
  document.getElementById("kc-pill-stop").onclick=function(){ids.forEach(kcStopShare)};
}
async function kcStartShare(b){
  if(!navigator.geolocation){alert(t("tk_nogeo"));return false}
  var last=0;
  KC_SHARE[b]={id:navigator.geolocation.watchPosition(function(p){
    var n=Date.now();if(n-last<5000)return;last=n;
    sb.rpc("share_location",{b:b,p_lat:p.coords.latitude,p_lng:p.coords.longitude,p_acc:p.coords.accuracy,p_speed:p.coords.speed,p_head:p.coords.heading}).then(function(r){if(r.error){kcStopShare(b);alert(r.error.message)}});
  },function(e){kcStopShare(b);alert(e.code===1?t("tk_denied"):t("tk_geoerr"))},{enableHighAccuracy:true,maximumAge:5000,timeout:20000})};
  try{if(navigator.wakeLock){KC_SHARE[b].wl=await navigator.wakeLock.request("screen");document.addEventListener("visibilitychange",kcRelock)}}catch(e){}
  kcPill();return true;
}
function kcRelock(){var ids=Object.keys(KC_SHARE);if(document.visibilityState==="visible"&&ids.length&&navigator.wakeLock){navigator.wakeLock.request("screen").then(function(w){KC_SHARE[ids[0]]&&(KC_SHARE[ids[0]].wl=w)}).catch(function(){})}}
async function kcStopShare(b){
  var s=KC_SHARE[b];if(s){navigator.geolocation.clearWatch(s.id);try{s.wl&&s.wl.release()}catch(e){}delete KC_SHARE[b]}
  await sb.rpc("stop_sharing",{b:b});kcPill();
  var el=document.getElementById("kc-trk-st");if(el)kcTrackRefresh();
}
var kcTrackRefresh=function(){};
async function kcOpenTrack(bookingId,title,role){
  if(!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  if(role==="partner"){
    kcOverlay('<div class="kc-h"><div><b>'+kcEsc(title||t("tk_title"))+'</b><small>'+kcEsc(t("tk_title"))+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><div class="kc-body"><p class="hint">'+kcEsc(t("tk_p_info"))+'</p><p id="kc-trk-st" class="kc-st"></p><button class="btn" id="kc-trk-go"></button><p class="hint">'+kcEsc(t("tk_p_limit"))+'</p></div>',"kc-chat");
    kcTrackRefresh=function(){var on=!!KC_SHARE[bookingId],st=document.getElementById("kc-trk-st"),bt=document.getElementById("kc-trk-go");if(!st)return;st.textContent=on?t("tk_on"):t("tk_off");bt.textContent=on?t("tk_stop"):t("tk_start");bt.onclick=async function(){bt.disabled=true;if(KC_SHARE[bookingId])await kcStopShare(bookingId);else await kcStartShare(bookingId);bt.disabled=false;kcTrackRefresh()}};
    kcTrackRefresh();return;
  }
  kcOverlay('<div class="kc-h"><div><b>'+kcEsc(title||t("tk_title"))+'</b><small>'+kcEsc(t("tk_title"))+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><div class="kc-body"><p id="kc-trk-st" class="kc-st"></p><div id="kc-map" class="kc-map"></div><div class="kc-eta" id="kc-eta"></div><div class="kc-row"><button class="btn sm alt" id="kc-me">'+kcEsc(t("tk_useme"))+'</button><span class="hint">'+kcEsc(t("tk_tap"))+'</span></div></div>',"kc-chat");
  await kcLeaflet();
  var map=L.map("kc-map",{zoomControl:true}).setView([26.8,30.8],6),drv=null,me=null,loc=null,lastRoute=0,route=null;
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(map);
  var icD=L.divIcon({className:"",html:'<div class="kc-pin d">🚗</div>',iconSize:[34,34],iconAnchor:[17,17]}),icM=L.divIcon({className:"",html:'<div class="kc-pin m"></div>',iconSize:[18,18],iconAnchor:[9,9]});
  // Who to notify when the driver gets close, and what we already sent for this booking.
  var kcTouristId=null,kcNotified={};
  // The traveller to notify. Resolved on demand as well as at open, so a slow or failed
  // first lookup cannot silently switch the notifications off for the whole session.
  function kcTourist(){
    return Promise.resolve(sb.from("bookings").select("tourist_id").eq("id",bookingId).maybeSingle())
      .then(function(r){var d=r&&r.data;if(Array.isArray(d))d=d[0];kcTouristId=(d&&d.tourist_id)||kcTouristId;return kcTouristId})
      .catch(function(){return kcTouristId});
  }
  kcTourist();
  function kcProximity(km){
    if(km==null)return;
    var stage=km<0.15?"arrived":(km<1?"close":null);
    if(!stage)return;
    var key=bookingId+"-"+stage;if(kcNotified[key])return;
    var send=function(uid){
      if(!uid)return;
      Promise.resolve(sb.from("notifications").insert({user_id:uid,
        title:stage==="arrived"?t("tk_n_arrived"):t("tk_n_close"),
        body:stage==="arrived"?t("tk_n_arrived_b"):t("tk_n_close_b"),
        link:"app.html#bookings"})).then(function(r){if(!r||!r.error)kcNotified[key]=1}).catch(function(){});
    };
    if(kcTouristId)send(kcTouristId);else kcTourist().then(send);
  }
  map.on("click",function(e){setMe(e.latlng.lat,e.latlng.lng)});
  document.getElementById("kc-me").onclick=function(){if(!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(function(p){setMe(p.coords.latitude,p.coords.longitude)},function(){alert(t("tk_denied"))},{enableHighAccuracy:true,timeout:15000})};
  function setMe(a,b){if(me)me.setLatLng([a,b]);else me=L.marker([a,b],{icon:icM}).addTo(map);meLL=[a,b];upd(true)}
  var meLL=null,first=true;
  async function eta(){
    var el=document.getElementById("kc-eta");if(!el||!loc)return;
    if(!meLL){el.textContent=t("tk_setme");return}
    var km=kcKm(loc.lat,loc.lng,meLL[0],meLL[1]),txt=null;
    if(Date.now()-lastRoute>15000){
      lastRoute=Date.now();
      try{const r=await fetch("https://router.project-osrm.org/route/v1/driving/"+loc.lng+","+loc.lat+";"+meLL[1]+","+meLL[0]+"?overview=false");const j=await r.json();if(j.routes&&j.routes[0])route={km:j.routes[0].distance/1000,min:j.routes[0].duration/60}}catch(e){route=null}
    }
    if(route)txt=route.km.toFixed(1)+" km · ~"+Math.max(1,Math.round(route.min))+" "+t("tk_min");
    else txt="≈ "+km.toFixed(1)+" km · ~"+Math.max(1,Math.round(km*1.3/40*60))+" "+t("tk_min")+" ("+t("tk_approx")+")";
    el=document.getElementById("kc-eta");if(el)el.textContent=txt;
    // Road distance can be longer than the straight line; the nearer of the two decides the state.
    kcProximity(route&&route.km!=null?Math.min(route.km,km):km);
  }
  function upd(fit){
    var st=document.getElementById("kc-trk-st");if(!st)return;
    if(!loc){st.textContent=t("tk_none");var e=document.getElementById("kc-eta");if(e)e.textContent="";if(drv){map.removeLayer(drv);drv=null}return}
    var age=Math.round((Date.now()-new Date(loc.updated_at).getTime())/1000);
    st.textContent=age<90?t("tk_live")+" · "+age+"s":t("tk_stale").replace("{n}",Math.round(age/60));
    st.className="kc-st"+(age<90?" ok":" warn");
    if(drv)drv.setLatLng([loc.lat,loc.lng]);else drv=L.marker([loc.lat,loc.lng],{icon:icD}).addTo(map);
    if(first||fit){first=false;var pts=[[loc.lat,loc.lng]];if(meLL)pts.push(meLL);if(pts.length>1)map.fitBounds(pts,{padding:[40,40],maxZoom:16});else map.setView(pts[0],15)}
    eta();
  }
  async function load(){const {data}=await sb.from("live_locations").select("lat,lng,updated_at").eq("booking_id",bookingId).maybeSingle();loc=data;upd(false)}
  await load();
  kcStop();
  try{KC_CH=sb.channel("kt-"+bookingId).on("postgres_changes",{event:"*",schema:"public",table:"live_locations",filter:"booking_id=eq."+bookingId},load).subscribe()}catch(e){}
  KC_TIMER=setInterval(load,8000);
  setTimeout(function(){map.invalidateSize()},200);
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

;(function(){var r=document.documentElement,v=window.visualViewport;function f(){r.style.setProperty("--kb-h",(v?v.height:innerHeight)+"px");r.style.setProperty("--kb-t",(v?v.offsetTop:0)+"px")}f();if(v){v.addEventListener("resize",f);v.addEventListener("scroll",f)}addEventListener("resize",f)})();
// ---- Support: tickets (optionally linked to a booking), chat with translation, attachments, rating
var KC_SP_CATS=["general","booking","payment","complaint","report","dispute","other"];
function kcStatusPill(s){return '<span class="kc-pill-s s-'+kcEsc(s)+'">'+kcEsc(t(s==="requested"?"st_wait":"st_"+s)||s)+'</span>'}
async function kcOpenSupport(){
  if(typeof sb==="undefined"||!sb)return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  kcOverlay('<div class="kc-h"><div><b>'+kcEsc(t("sp_title"))+'</b><small>'+kcEsc(t("sp_sub"))+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div><div class="kc-body"><button class="btn" id="sp-new">'+kcEsc(t("sp_new"))+'</button><div id="sp-list"></div></div>',"kc-chat");
  document.getElementById("sp-new").onclick=function(){kcNewTicket()};
  async function load(){
    const r=await sb.rpc("support_list",{p_status:null});const l=document.getElementById("sp-list");if(!l)return;
    if(r.error){l.innerHTML='<p class="hint">'+kcEsc(r.error.message)+'</p>';return}
    var d=r.data||[];
    if(!d.length){l.innerHTML='<p class="hint">'+kcEsc(t("sp_none"))+'</p>';return}
    l.innerHTML=d.map(function(x,i){return '<button class="sp-row" data-i="'+i+'"><span class="sp-top"><b dir="auto">'+kcEsc(x.subject)+'</b>'+(Number(x.unread)?'<span class="kc-badge">'+Number(x.unread)+'</span>':'')+'</span>'+
      '<span class="sp-mid">'+kcStatusPill(x.status)+'<em>'+kcEsc(t("sp_c_"+x.category))+'</em>'+(x.booking_title?'<em dir="auto">· '+kcEsc(x.booking_title)+'</em>':'')+'</span>'+
      '<span class="sp-last" dir="auto">'+kcEsc((x.last_body||"").slice(0,90))+'</span></button>'}).join("");
    l.querySelectorAll(".sp-row").forEach(function(b){b.onclick=function(){kcOpenTicket(d[Number(b.getAttribute("data-i"))])}});
  }
  await load();
  KC_TIMER=setInterval(load,15000);
  if(window.kcSupportBadge)kcSupportBadge();
}
async function kcNewTicket(pre){
  pre=pre||{};
  const bk=await sb.rpc("support_my_bookings");const bl=bk.data||[];
  kcOverlay('<div class="kc-h"><button class="kc-x kc-back" onclick="kcOpenSupport()" aria-label="Back">‹</button><div><b>'+kcEsc(t("sp_new"))+'</b><small>'+kcEsc(t("sp_sub"))+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div>'+
   '<form id="sp-f" class="kc-body"><label class="sp-l">'+kcEsc(t("sp_subject"))+'<input name="subject" maxlength="120" required value="'+kcEsc(pre.subject||"")+'"></label>'+
   '<label class="sp-l">'+kcEsc(t("sp_cat"))+'<select name="category">'+KC_SP_CATS.map(function(c){return '<option value="'+c+'"'+(c===pre.category?" selected":"")+'>'+kcEsc(t("sp_c_"+c))+'</option>'}).join("")+'</select></label>'+
   '<label class="sp-l">'+kcEsc(t("sp_booking"))+'<select name="booking"><option value="">'+kcEsc(t("sp_nobooking"))+'</option>'+bl.map(function(b){return '<option value="'+b.id+'"'+(b.id===pre.booking?" selected":"")+'>'+kcEsc((b.title||"")+(b.starts_at?" · "+b.starts_at.slice(0,10):""))+'</option>'}).join("")+'</select></label>'+
   '<p class="hint" id="sp-dh" hidden>'+kcEsc(t("sp_dispute_hint"))+'</p>'+
   '<label class="sp-l">'+kcEsc(t("sp_msg"))+'<textarea name="body" rows="5" maxlength="2000" required></textarea></label><p id="sp-err" class="hint" style="color:#b3261e"></p><button class="btn">'+kcEsc(t("ch_send"))+'</button></form>',"kc-chat");
  var f=document.getElementById("sp-f");
  f.category.onchange=function(){document.getElementById("sp-dh").hidden=f.category.value!=="dispute"};f.category.onchange();
  f.onsubmit=async function(e){
    e.preventDefault();var er=document.getElementById("sp-err");er.textContent="";
    if(f.category.value==="dispute"&&!f.booking.value){er.textContent=t("sp_need_booking");return}
    const r=await sb.rpc("support_open_ticket",{p_subject:f.subject.value,p_category:f.category.value,p_booking:f.booking.value||null,p_body:f.body.value});
    if(r.error){er.textContent=r.error.message;return}
    const l=await sb.rpc("support_list",{p_status:null});const row=(l.data||[]).filter(function(x){return x.id===r.data})[0];
    if(row)kcOpenTicket(row);else kcOpenSupport();
  };
}
async function kcOpenTicket(row){
  const {data:{user}}=await sb.auth.getUser();
  var tk=row;
  return kcThread({tbl:"support_messages",col:"ticket_id",val:row.id,owner:user.id,trTbl:"support_translations",kind:"support",back:true,attach:true,
    title:row.subject,sub:t("sp_c_"+row.category)+(row.booking_title?" · "+row.booking_title:""),ph:t("sp_ph"),empty:t("sp_empty"),
    mine:function(m){return !m.from_support},
    send:function(u,v,a){return sb.rpc("support_send",{p_ticket:row.id,p_body:v,p_internal:false,p_path:a?a.path:null,p_name:a?a.name:null,p_type:a?a.type:null})},
    markRead:function(){return sb.rpc("support_mark_read",{p_ticket:row.id})},
    afterLoad:async function(){
      const r=await sb.from("support_tickets").select("status,csat,dispute_decision_pct").eq("id",row.id).maybeSingle();
      var bar=document.getElementById("kc-bar");if(!bar||!r.data)return;
      var s=r.data;
      var h='<div class="sp-state">'+kcStatusPill(s.status)+'</div>';
      if((s.status==="resolved"||s.status==="closed")&&!s.csat){
        h+='<div class="sp-rate"><span>'+kcEsc(t("sp_rate"))+'</span><span class="sp-stars">'+[1,2,3,4,5].map(function(n){return '<button type="button" data-n="'+n+'" aria-label="'+n+'">★</button>'}).join("")+'</span></div>';
      }else if(s.csat){h+='<div class="sp-rate done">'+kcEsc(t("sp_thanks"))+' '+"★".repeat(s.csat)+'</div>'}
      var key=h;if(bar.getAttribute("data-k")===key)return;bar.setAttribute("data-k",key);bar.innerHTML=h;
      bar.querySelectorAll(".sp-stars button").forEach(function(b){b.onclick=async function(){const x=await sb.rpc("support_rate",{p_ticket:row.id,p_score:Number(b.getAttribute("data-n"))});if(x.error){alert(x.error.message);return}bar.removeAttribute("data-k");cfg_after()}});
      function cfg_after(){sb.from("support_tickets").select("csat").eq("id",row.id).maybeSingle().then(function(){bar.innerHTML='<div class="sp-rate done">'+kcEsc(t("sp_thanks"))+'</div>'})}
    }});
}
if(location.hash==="#support"&&!document.querySelector(".ap-side")){setTimeout(function(){window.kcOpenSupport&&kcOpenSupport()},900)}

// ---- safety sheet: emergency numbers, share the trip with family, support
async function kcSafety(bid){
  var title="",when="";
  try{const r=await sb.from("bookings").select("starts_at,listings(title)").eq("id",bid).maybeSingle();if(r.data){title=(r.data.listings&&r.data.listings.title)||"";when=String(r.data.starts_at||"").slice(0,10)}}catch(e){}
  var nums=[["🚑",kcL("Ambulance","إسعاف"),"123"],["👮",kcL("Police","شرطة"),"122"],["🧭",kcL("Tourist police","شرطة السياحة"),"126"],["🔥",kcL("Civil defense / fire","الدفاع المدني / الحريق"),"180"]];
  kcOverlay('<div class="kc-h"><button class="kc-x kc-back" aria-label="Back" onclick="kcOpenChat(\''+bid+'\',\''+kcEsc(title).replace(/\'/g,"")+'\')">‹</button><div><b>'+kcEsc(kcL("Safety and emergency","الأمان والطوارئ"))+'</b><small>'+kcEsc(title)+'</small></div><button class="kc-x" onclick="kcClose()" aria-label="Close">×</button></div>'+
   '<div class="kc-body"><p class="hint">'+kcEsc(kcL("In danger? Call now. These are Egypt\'s official emergency numbers.","في خطر؟ اتصل فورًا. دي أرقام الطوارئ الرسمية في مصر."))+'</p>'+
   nums.map(function(n){return '<a class="kc-sosrow" href="tel:'+n[2]+'"><span>'+n[0]+' '+kcEsc(n[1])+'</span><b>'+n[2]+'</b></a>'}).join("")+
   '<button class="btn alt" id="kc-shtrip">'+kcEsc(kcL("Share this trip with family (WhatsApp)","شارك الرحلة مع أهلك (واتساب)"))+'</button>'+
   '<button class="btn alt" id="kc-shloc">'+kcEsc(kcL("Share my current location (WhatsApp)","شارك موقعي الحالي (واتساب)"))+'</button>'+
   '<button class="btn alt" onclick="kcClose();window.kcOpenSupport&&kcOpenSupport()">'+kcEsc(kcL("Report a problem to Kemet support","بلّغ دعم كيميت عن مشكلة"))+'</button></div>',"kc-chat");
  var wa=function(txt){window.open("https://wa.me/?text="+encodeURIComponent(txt),"_blank")};
  document.getElementById("kc-shtrip").onclick=function(){wa(kcL("I booked on Kemet: ","حجزت على كيميت: ")+title+(when?" ("+when+")":"")+" - https://kemet-egypt.onrender.com")};
  document.getElementById("kc-shloc").onclick=function(){if(!navigator.geolocation){alert(t("tk_nogeo"));return}navigator.geolocation.getCurrentPosition(function(p){wa(kcL("My location now: ","موقعي دلوقتي: ")+"https://www.openstreetmap.org/?mlat="+p.coords.latitude+"&mlon="+p.coords.longitude+"#map=17/"+p.coords.latitude+"/"+p.coords.longitude)},function(){alert(t("tk_denied"))},{enableHighAccuracy:true,timeout:15000})};
}
// ---- install as an app + device notifications while Kemet is open (no paid push service)
var KC_INST=null;
window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();KC_INST=e;document.querySelectorAll("[data-kcinstall]").forEach(function(b){b.hidden=false})});
async function kcInstall(){if(KC_INST){KC_INST.prompt();try{await KC_INST.userChoice}catch(e){}KC_INST=null;document.querySelectorAll("[data-kcinstall]").forEach(function(b){b.hidden=true})}else alert(kcL("On iPhone: tap Share, then Add to Home Screen. On Android: browser menu, then Install app.","على الآيفون: اضغط مشاركة ثم Add to Home Screen. على الأندرويد: قايمة المتصفح ثم Install app."))}
async function kcEnableNotify(){
  if(!("Notification" in window)){alert(kcL("This browser does not support notifications","المتصفح ده مش بيدعم الإشعارات"));return}
  var p=await Notification.requestPermission();if(p==="granted")kcNotifyStart(true);
  var el=document.getElementById("kc-nstate");if(el)el.textContent=p==="granted"?kcL("Notifications are on","الإشعارات شغالة"):kcL("Notifications are blocked in the browser settings","الإشعارات مقفولة من إعدادات المتصفح");
}
var KC_NCH=null;
async function kcNotifyStart(force){
  if(KC_NCH||typeof sb==="undefined"||!sb||!("Notification" in window)||Notification.permission!=="granted")return;
  const {data:{user}}=await sb.auth.getUser();if(!user)return;
  KC_NCH=sb.channel("kc-notif-"+user.id).on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"user_id=eq."+user.id},function(p){
    var n=p.new||{};if(document.visibilityState==="visible"&&!force)return;if(window.tfQuiet&&tfQuiet())return;
    var o={body:n.body||"",icon:"img/icon-192.png",tag:"kc-"+n.id,data:{link:n.link||"app.html"}};
    if(navigator.serviceWorker&&navigator.serviceWorker.ready)navigator.serviceWorker.ready.then(function(r){r.showNotification(n.title||"Kemet",o)}).catch(function(){try{new Notification(n.title||"Kemet",o)}catch(e){}});else try{new Notification(n.title||"Kemet",o)}catch(e){}
    if(window.kcBadges)kcBadges();
  }).subscribe();
}
setTimeout(function(){kcNotifyStart(false)},3000);
