// ---- Kemet partner onboarding wizard (one question per screen, autosave, private uploads)
const GOVS=[["Cairo","القاهرة"],["Giza","الجيزة"],["Alexandria","الإسكندرية"],["Qalyubia","القليوبية"],["Sharqia","الشرقية"],["Dakahlia","الدقهلية"],["Gharbia","الغربية"],["Monufia","المنوفية"],["Beheira","البحيرة"],["Kafr El Sheikh","كفر الشيخ"],["Damietta","دمياط"],["Port Said","بورسعيد"],["Ismailia","الإسماعيلية"],["Suez","السويس"],["North Sinai","شمال سيناء"],["South Sinai","جنوب سيناء"],["Red Sea","البحر الأحمر"],["Fayoum","الفيوم"],["Beni Suef","بني سويف"],["Minya","المنيا"],["Assiut","أسيوط"],["Sohag","سوهاج"],["Qena","قنا"],["Luxor","الأقصر"],["Aswan","أسوان"],["New Valley","الوادي الجديد"],["Matrouh","مطروح"]];
let W=null;
function wIsAr(){return T2("en","ar")==="ar"}
function wSplitPhone(p){p=String(p||"").replace(/\s/g,"");let hit=null;if(p[0]==="+"){const digits=p.slice(1);CC.forEach(c=>{if(digits.indexOf(c[1])===0&&(!hit||c[1].length>hit[1].length))hit=c})}
  return hit?{cc:hit[1]+"|"+hit[0],num:p.slice(1+hit[1].length)}:{cc:"20|EG",num:p.replace(/^\+/,"")}}
function wPhoneHtml(id,val){const s=wSplitPhone(val);return '<div class="phone"><select id="'+id+'_cc" aria-label="Country code">'+CC.map(c=>'<option value="'+c[1]+'|'+c[0]+'"'+((c[1]+"|"+c[0])===s.cc?" selected":"")+'>'+c[2]+' +'+c[1]+'</option>').join("")+'</select><input id="'+id+'" type="tel" inputmode="tel" autocomplete="tel-national" value="'+esc(s.num)+'"></div>'}
function wPhoneVal(id){const dial=(document.getElementById(id+"_cc").value||"20|EG").split("|")[0],n=document.getElementById(id).value.replace(/[^0-9]/g,"").replace(/^0+/,"");return n?("+"+dial+n):""}
function wPhoneOk(v){return /^\+\d{8,16}$/.test(v)}
function wUp(key,label,opts){opts=opts||{};const has=W.docs[key]&&W.docs[key].length;
  return '<div class="pw-up"><div class="pw-prev" id="pv_'+key+'">'+(has?'<span class="pw-ok">&#10003;</span>':'<span class="pw-ph">'+(opts.face?'&#128100;':'&#128196;')+'</span>')+'</div>'+
  '<label class="btn alt pw-pick"><input type="file" id="f_'+key+'" accept="'+(opts.img?'image/*':'image/*,application/pdf')+'" '+(opts.face?'capture="user"':'')+' onchange="wUpload(\''+key+'\',this,'+(opts.face?1:0)+')" class="pw-fi"><span>'+esc(has?T2("Replace file","استبدال الملف"):T2("Take a photo or choose a file","التقط صورة أو اختر ملفًا"))+'</span></label><p class="hint" id="us_'+key+'">'+(has?esc(T2("Uploaded and saved privately","تم الرفع والحفظ بشكل خاص")):"")+'</p></div>'}
async function wPreview(key){if(!W.docs[key]||!W.docs[key].length)return;const {data}=await sb.storage.from("verification-docs").createSignedUrl(W.docs[key][0],600);const el=document.getElementById("pv_"+key);if(el&&data&&data.signedUrl&&!/\.pdf$/i.test(W.docs[key][0]))el.innerHTML='<img alt="" src="'+esc(data.signedUrl)+'">'}
function wShrink(file,max){return new Promise((res,rej)=>{if(!/^image\//.test(file.type))return res(file);const img=new Image(),u=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(u);const r=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*r);c.height=Math.round(img.height*r);c.getContext("2d").drawImage(img,0,0,c.width,c.height);c.toBlob(b=>b?res({blob:b,w:c.width,h:c.height}):rej(new Error("x")),"image/jpeg",.85)};img.onerror=()=>{URL.revokeObjectURL(u);rej(new Error("unreadable"))};img.src=u})}
async function wUpload(key,inp,face){const f=inp.files&&inp.files[0];if(!f)return;const st=document.getElementById("us_"+key),pv=document.getElementById("pv_"+key);
  try{
    if(f.size>25*1024*1024)throw new Error(T2("File is too large (max 25 MB)","الملف كبير جدًا (الحد 25 ميجابايت)"));
    st.className="hint";st.textContent=T2("Uploading...","جارٍ الرفع...");
    let body=f,ext=(f.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");
    if(/^image\//.test(f.type)){const r=await wShrink(f,1600);if(face&&Math.min(r.w,r.h)<300)throw new Error(T2("The photo is too small. Use a clearer, closer photo.","الصورة صغيرة جدًا. استخدم صورة أوضح وأقرب."));body=r.blob;ext="jpg"}
    else if(f.type!=="application/pdf")throw new Error(T2("Use a JPG, PNG or PDF file","استخدم ملف JPG أو PNG أو PDF"));
    if(body.size>8*1024*1024)throw new Error(T2("File is too large after compression (max 8 MB)","الملف كبير (الحد 8 ميجابايت)"));
    const path=UID+"/"+key+"-"+Date.now()+"."+ext;
    const {error}=await sb.storage.from("verification-docs").upload(path,body,{contentType:body.type||f.type});if(error)throw error;
    if(face){const p2=UID+"/profile-"+Date.now()+".jpg";const {error:e2}=await sb.storage.from("listing-photos").upload(p2,body,{contentType:"image/jpeg"});if(!e2)W.avatar=p2}
    W.docs[key]=[path];
    if(pv&&/^image\//.test(f.type)){pv.innerHTML='<img alt="" src="'+URL.createObjectURL(body)+'">'}else if(pv)pv.innerHTML='<span class="pw-ok">&#10003;</span>';
    st.className="hint pw-good";st.textContent=T2("Uploaded and saved privately","تم الرفع والحفظ بشكل خاص");
    await wSave();
  }catch(e){st.className="hint pw-bad";st.textContent=e.message||T2("Upload failed, try again","فشل الرفع، حاول مرة أخرى");inp.value=""}
}
function wV(id){const e=document.getElementById(id);return e?e.value.trim():""}
function wSteps(){
  const D=W.d,A=W.d.address||{},ar=wIsAr(),cat=D.category;
  const S=[
   {id:"photo",t:T2("Your profile photo","صورتك الشخصية"),h:T2("A clear photo of your face, looking at the camera, good light, no sunglasses. Guests see this photo.","صورة واضحة لوجهك تنظر فيها للكاميرا، إضاءة جيدة، بدون نظارة شمسية. سيرى الضيوف هذه الصورة."),
    html:()=>wUp("photo","",{face:1,img:1}),chk:()=>W.docs.photo&&W.docs.photo.length?null:T2("Please add your photo","من فضلك أضف صورتك")},
   {id:"phones",t:T2("Your phone numbers","أرقام هاتفك"),h:T2("We call you on the primary number about bookings. A second number is optional but helpful.","نتصل بك على الرقم الأساسي بخصوص الحجوزات. الرقم الثاني اختياري لكنه مفيد."),
    html:()=>'<label>'+esc(T2("Primary phone","الهاتف الأساسي"))+'</label>'+wPhoneHtml("w_phone",D.phone)+'<label>'+esc(T2("Second phone (optional)","هاتف ثانٍ (اختياري)"))+'</label>'+wPhoneHtml("w_phone2",D.phone2),
    take:()=>{D.phone=wPhoneVal("w_phone");D.phone2=wV("w_phone2")?wPhoneVal("w_phone2"):""},
    chk:()=>!wPhoneOk(D.phone)?T2("Enter a valid primary phone number","أدخل رقم هاتف أساسي صحيح"):(D.phone2&&!wPhoneOk(D.phone2)?T2("The second phone number is not valid","رقم الهاتف الثاني غير صحيح"):null)},
   {id:"name",t:T2("Full name as on your national ID","الاسم الكامل كما في بطاقة الرقم القومي"),h:T2("Write it exactly as printed on your ID card.","اكتبه تمامًا كما هو مطبوع على البطاقة."),
    html:()=>'<input id="w_idname" type="text" autocomplete="name" maxlength="120" value="'+esc(D.id_name||"")+'">',take:()=>{D.id_name=wV("w_idname")},
    chk:()=>D.id_name.split(/\s+/).filter(Boolean).length<3?T2("Enter your full name (at least three names)","أدخل اسمك الكامل (ثلاثة أسماء على الأقل)"):null},
   {id:"nid",t:T2("National ID number","رقم البطاقة القومية"),h:T2("14 digits. It is stored privately and only you and the Kemet review team can see it.","14 رقمًا. يُحفظ بشكل خاص ولا يراه إلا أنت وفريق المراجعة."),
    html:()=>'<input id="w_nid" type="text" inputmode="numeric" maxlength="14" autocomplete="off" value="'+esc(D.national_id||"")+'" style="letter-spacing:.12em">',take:()=>{D.national_id=wV("w_nid").replace(/[^0-9]/g,"")},
    chk:()=>/^[23]\d{13}$/.test(D.national_id)?null:T2("The national ID must be 14 digits","الرقم القومي يجب أن يكون 14 رقمًا")},
   {id:"addr",t:T2("Your address","عنوانك"),h:T2("Where you live, in detail.","مكان سكنك بالتفصيل."),
    html:()=>'<label>'+esc(T2("Governorate","المحافظة"))+'</label><select id="w_gov"><option value="">-</option>'+GOVS.map(g=>'<option value="'+g[0]+'"'+(A.governorate===g[0]?" selected":"")+'>'+esc(ar?g[1]:g[0])+'</option>').join("")+'</select>'+
      '<label>'+esc(T2("City or district","المدينة أو المركز"))+'</label><input id="w_city" type="text" maxlength="80" value="'+esc(A.city||"")+'"><label>'+esc(T2("Area or neighbourhood","المنطقة أو الحي"))+'</label><input id="w_area" type="text" maxlength="80" value="'+esc(A.area||"")+'"><label>'+esc(T2("Street, building and apartment","الشارع والعقار والشقة"))+'</label><input id="w_bld" type="text" maxlength="160" value="'+esc(A.building||"")+'">',
    take:()=>{D.address={governorate:wV("w_gov"),city:wV("w_city"),area:wV("w_area"),building:wV("w_bld")}},
    chk:()=>{const a=D.address;return !a.governorate||!a.city||!a.area||!a.building?T2("Please fill in every address field","من فضلك املأ كل خانات العنوان"):null}},
   {id:"idf",t:T2("National ID card, front","بطاقة الرقم القومي، الوجه الأمامي"),h:T2("Flat on a table, all four corners visible, no glare, text readable.","على سطح مستوٍ، الأركان الأربعة ظاهرة، بدون انعكاس، والنص مقروء."),html:()=>wUp("id_front"),chk:()=>W.docs.id_front&&W.docs.id_front.length?null:T2("Please add the front of your ID","أضف الوجه الأمامي للبطاقة")},
   {id:"idb",t:T2("National ID card, back","بطاقة الرقم القومي، الوجه الخلفي"),h:T2("Same as the front: all corners, readable.","مثل الأمامي: كل الأركان والنص مقروء."),html:()=>wUp("id_back"),chk:()=>W.docs.id_back&&W.docs.id_back.length?null:T2("Please add the back of your ID","أضف الوجه الخلفي للبطاقة")},
   {id:"cat",t:T2("What will you offer on Kemet?","ماذا ستقدم على كيميت؟"),h:T2("Pick the one that fits you best.","اختر الأنسب لك."),
    html:()=>'<div class="pw-cats">'+[["driver",T2("Driver / car","سائق / سيارة")],["guide",T2("Tour guide","مرشد سياحي")],["hotel",T2("Hotel or rooms","فندق أو غرف")],["property",T2("Apartment or villa","شقة أو فيلا")],["restaurant",T2("Restaurant","مطعم")]].map(c=>'<button type="button" class="pw-cat'+(D.category===c[0]?" on":"")+'" onclick="wPickCat(\''+c[0]+'\')">'+esc(c[1])+'</button>').join("")+'</div>',
    chk:()=>D.category?null:T2("Please choose one","من فضلك اختر واحدًا"),nobtn:0}];
  if(cat==="driver")S.push(
   {id:"lf",t:T2("Driving licence, front","رخصة القيادة، الوجه الأمامي"),h:T2("A valid professional licence. All corners visible, readable.","رخصة سارية. الأركان ظاهرة والنص مقروء."),html:()=>wUp("license_front"),chk:()=>W.docs.license_front&&W.docs.license_front.length?null:T2("Please add the licence front","أضف الوجه الأمامي للرخصة")},
   {id:"lb",t:T2("Driving licence, back","رخصة القيادة، الوجه الخلفي"),h:"",html:()=>wUp("license_back"),chk:()=>W.docs.license_back&&W.docs.license_back.length?null:T2("Please add the licence back","أضف الوجه الخلفي للرخصة")},
   {id:"dy",t:T2("Driving experience","خبرة القيادة"),h:"",html:()=>'<label>'+esc(T2("Years of driving","سنوات القيادة"))+'</label><input id="w_dy" type="number" min="0" max="60" value="'+esc((D.details||{}).driving_years||"")+'">',take:()=>{D.details=Object.assign({},D.details,{driving_years:wV("w_dy")})},chk:()=>null});
  S.push(
   {id:"biz",t:T2("About your service","عن خدمتك"),h:T2("This is what guests will see.","هذا ما سيراه الضيوف."),
    html:()=>'<label>'+esc(T2("Business or display name","اسم النشاط أو الاسم المعروض"))+'</label><input id="w_biz" type="text" maxlength="100" value="'+esc(D.business_name||"")+'"><label>'+esc(T2("City you work in","المدينة التي تعمل بها"))+'</label><input id="w_bcity" type="text" maxlength="80" value="'+esc(D.city||"")+'"><label>'+esc(T2("Describe your service","صف خدمتك"))+'</label><textarea id="w_desc" rows="4" maxlength="1200">'+esc(D.description||"")+'</textarea><label>'+esc(T2("What do you offer? One per line (optional)","ماذا تقدم؟ سطر لكل خدمة (اختياري)"))+'</label><textarea id="w_serv" rows="3">'+esc((D.services||[]).join("\n"))+'</textarea>'+
     (cat==="guide"?'<label>'+esc(T2("Languages","اللغات"))+'</label><input id="w_gl" type="text" maxlength="120" value="'+esc((D.details||{}).languages||"")+'"><label>'+esc(T2("Areas you cover","المناطق التي تغطيها"))+'</label><input id="w_ga" type="text" maxlength="160" value="'+esc((D.details||{}).areas||"")+'"><label>'+esc(T2("Years of experience","سنوات الخبرة"))+'</label><input id="w_gy" type="number" min="0" max="60" value="'+esc((D.details||{}).years||"")+'"><label>'+esc(T2("Guide licence number","رقم رخصة المرشد"))+'</label><input id="w_gn" type="text" maxlength="60" value="'+esc((D.details||{}).license_no||"")+'">':""),
    take:()=>{D.business_name=wV("w_biz");D.city=wV("w_bcity");D.description=wV("w_desc");D.services=wV("w_serv").split("\n").map(s=>s.trim()).filter(Boolean);if(cat==="guide")D.details=Object.assign({},D.details,{languages:wV("w_gl"),areas:wV("w_ga"),years:wV("w_gy"),license_no:wV("w_gn")})},
    chk:()=>!D.business_name||!D.city||D.description.length<20?T2("Add a name, a city and a short description (20 characters or more)","أضف اسمًا ومدينة ووصفًا قصيرًا (20 حرفًا أو أكثر)"):null},
   {id:"extra",t:cat==="hotel"||cat==="property"?T2("Ownership proof and photos","إثبات الملكية وصور"):T2("Extra documents (optional)","مستندات إضافية (اختيارية)"),h:cat==="hotel"||cat==="property"?T2("A contract, licence or utility bill that shows you run this place. Optional but speeds up approval.","عقد أو ترخيص أو فاتورة تثبت أنك تدير المكان. اختياري لكنه يسرّع الموافقة."):T2("A business licence or certificate if you have one.","ترخيص نشاط أو شهادة إن وجدت."),
    html:()=>'<label>'+esc(T2("Licence or ownership proof","ترخيص أو إثبات ملكية"))+'</label>'+wUp("ownership"),chk:()=>null},
   {id:"review",t:T2("Check and send","راجع وأرسل"),h:T2("Check your details. Tap a line to change it.","راجع بياناتك. اضغط على أي سطر لتعديله."),review:1});
  return S}
function wPickCat(c){W.d.category=c;document.querySelectorAll(".pw-cat").forEach(b=>b.classList.remove("on"));event.target.classList.add("on");W.d.details=Object.assign({},W.d.details);wSave()}
async function wSave(extra){
  const D=W.d;const row=Object.assign({phone:D.phone||null,phone2:D.phone2||null,id_name:D.id_name||null,national_id:D.national_id||null,address:D.address||{},category:D.category||null,business_name:D.business_name||null,city:D.city||null,description:D.description||null,services:D.services||[],details:D.details||{},documents:Object.assign({},(P&&P.documents)||{},W.docs),wizard_step:W.step},extra||{});
  if(W.avatar)row.photo_path=W.avatar;
  const {error}=await sb.from("partners").update(row).eq("user_id",UID);if(error)throw error;
  P=Object.assign(P||{},row);const el=document.getElementById("pw-saved");if(el){el.textContent=T2("Saved","تم الحفظ");setTimeout(()=>{if(el)el.textContent=""},1800)}
}
function wMask(n){return n?n.slice(0,3)+"********"+n.slice(-3):"-"}
function wRender(){
  const host=document.getElementById("wiz");if(!host)return;const S=W.steps=wSteps();if(W.step>=S.length)W.step=S.length-1;const s=S[W.step],last=W.step===S.length-1;
  const pct=Math.round((W.step+1)/S.length*100);
  let b='';
  if(P&&P.review_note&&(P.status==="changes_requested"||P.status==="rejected"))b+='<div class="pw-banner"><b>'+esc(P.status==="rejected"?T2("Application not approved","لم يتم قبول الطلب"):T2("Changes requested by the Kemet team","تعديلات مطلوبة من فريق كيميت"))+'</b><p>'+esc(P.review_note)+'</p><p class="hint">'+esc(T2("Update what was asked, then send it again.","عدّل المطلوب ثم أرسله مرة أخرى."))+'</p></div>';
  b+='<div class="pw-top"><span>'+esc(T2("Step","الخطوة"))+' '+(W.step+1)+' / '+S.length+'</span><span id="pw-saved" class="pw-sv"></span></div><div class="pw-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div>';
  b+='<div class="pw-card"><h2>'+esc(s.t)+'</h2>'+(s.h?'<p class="sub">'+esc(s.h)+'</p>':'');
  if(s.review){
    const D=W.d,A=D.address||{},row=(i,l,v)=>'<button type="button" class="pw-rv" onclick="wGo('+i+')"><small>'+esc(l)+'</small><span>'+esc(v||"-")+'</span><em>'+esc(T2("Edit","تعديل"))+'</em></button>';
    const idx=id=>S.findIndex(x=>x.id===id);const docOk=k=>W.docs[k]&&W.docs[k].length?"\u2713":T2("missing","ناقص");
    b+=row(idx("photo"),T2("Profile photo","الصورة الشخصية"),docOk("photo"))+row(idx("phones"),T2("Phones","الهواتف"),D.phone+(D.phone2?" · "+D.phone2:""))+row(idx("name"),T2("Name on ID","الاسم في البطاقة"),D.id_name)+row(idx("nid"),T2("National ID number","الرقم القومي"),wMask(D.national_id))+row(idx("addr"),T2("Address","العنوان"),[A.governorate,A.city,A.area,A.building].filter(Boolean).join(", "))+row(idx("idf"),T2("ID front","البطاقة أمامي"),docOk("id_front"))+row(idx("idb"),T2("ID back","البطاقة خلفي"),docOk("id_back"))+row(idx("cat"),T2("Type","النوع"),D.category)+
      (D.category==="driver"?row(idx("lf"),T2("Licence front","الرخصة أمامي"),docOk("license_front"))+row(idx("lb"),T2("Licence back","الرخصة خلفي"),docOk("license_back")):"")+row(idx("biz"),T2("Service","الخدمة"),D.business_name+" · "+D.city);
    b+='<p class="hint">&#128274; '+esc(T2("Your ID number and ID photos are private. Only you and the Kemet review team can open them.","رقم بطاقتك وصورها خاصة. لا يفتحها إلا أنت وفريق المراجعة."))+'</p>';
  }else b+=s.html();
  b+='<div id="pw-err" class="msg" role="alert"></div></div><div class="pw-nav">'+(W.step>0?'<button type="button" class="btn alt" onclick="wBack()">'+esc(T2("Back","رجوع"))+'</button>':'<span></span>')+
    (last?'<button type="button" class="btn" id="pw-send" onclick="wSend()">'+esc(T2("Send for review","إرسال للمراجعة"))+'</button>':'<button type="button" class="btn" onclick="wNext()">'+esc(T2("Next","التالي"))+'</button>')+'</div>';
  host.innerHTML=b;S[W.step].id&&["photo","idf","idb","lf","lb","extra"].indexOf(s.id)>-1&&wPreview({photo:"photo",idf:"id_front",idb:"id_back",lf:"license_front",lb:"license_back",extra:"ownership"}[s.id]);
  const f=host.querySelector("input[type=text],input[type=tel],select"),inp=host.querySelector("#w_phone");if(inp&&!inp.value)inp.focus();
  window.scrollTo({top:Math.max(0,host.getBoundingClientRect().top+scrollY-90),behavior:"smooth"});
}
function wErr(m){const e=document.getElementById("pw-err");if(e){e.className="msg err";e.textContent=m}}
async function wNext(){const s=W.steps[W.step];if(s.take)s.take();const m=s.chk&&s.chk();if(m)return wErr(m);
  try{W.step++;await wSave()}catch(e){W.step--;return wErr(e.message)}wRender()}
function wBack(){const s=W.steps[W.step];if(s.take)s.take();W.step=Math.max(0,W.step-1);wRender()}
function wGo(i){W.step=i;wRender()}
async function wSend(){
  const S=W.steps;for(let i=0;i<S.length-1;i++){const s=S[i];const m=s.chk&&s.chk();if(m){W.step=i;wRender();wErr(m);return}}
  const btn=document.getElementById("pw-send");btn.disabled=true;btn.textContent=T2("Sending...","جارٍ الإرسال...");
  try{
    W.step=S.length-1;await wSave({status:"under_review"});
    const {data:{user}}=await sb.auth.getUser();
    document.getElementById("wiz").innerHTML='<div class="pw-card pw-done"><div class="pw-big">&#10003;</div><h2>'+esc(T2("Sent for review","تم الإرسال للمراجعة"))+'</h2><p>'+esc(T2("Your data and documents were sent to the Kemet team. We also emailed a confirmation to","تم إرسال بياناتك ومستنداتك إلى فريق كيميت. أرسلنا أيضًا رسالة تأكيد إلى"))+' <b dir="ltr">'+esc(user&&user.email||"")+'</b>.</p><p class="hint">'+esc(T2("If the email does not arrive, check your spam folder. The same updates also appear here in your account.","إن لم تصل الرسالة، راجع البريد المزعج. تظهر نفس التحديثات هنا في حسابك."))+'</p><button class="btn" onclick="location.reload()">'+esc(T2("Continue","متابعة"))+'</button></div>';
    window.scrollTo({top:0,behavior:"smooth"});
  }catch(e){btn.disabled=false;btn.textContent=T2("Send for review","إرسال للمراجعة");wErr(e.message||T2("Could not send, try again","تعذر الإرسال، حاول مرة أخرى"))}
}
function wizInit(){
  const host=document.getElementById("wiz");if(!host||!P)return;
  const docs=Object.assign({},P.documents||{});
  W={step:0,docs:docs,avatar:null,d:{phone:P.phone||"",phone2:P.phone2||"",id_name:P.id_name||"",national_id:P.national_id||"",address:P.address||{},category:P.category||"",business_name:P.business_name||"",city:P.city||"",description:P.description||"",services:Array.isArray(P.services)?P.services:[],details:P.details||{}}};
  W.steps=wSteps();
  W.step=(P.status==="changes_requested"||P.status==="rejected")?W.steps.length-1:Math.min(P.wizard_step||0,W.steps.length-1);
  wRender();
  const o=window.applyI18n;if(o&&!o.__w){const n=function(){o.apply(this,arguments);if(W&&document.getElementById("wiz")&&!document.querySelector(".pw-done")){const s=W.steps[W.step];if(s&&s.take)try{s.take()}catch(_){}wRender()}};n.__w=1;window.applyI18n=n}
}
