// ---- Type-specific listing form for approved partners (partner sets the price unless the admin locks it)
const LT={
 car:{n:["Driver / car","سائق / سيارة"],unit:"per_trip",photos:3,ph:[["front",["Front of the car","واجهة السيارة"]],["back",["Back of the car","مؤخرة السيارة"]],["inside",["Inside the car","داخل السيارة"]]],
  am:["Air conditioning","Wi-Fi","Massage seats","Leather seats","Child seat","Bottled water","USB charging","TV / entertainment","Fridge","Panoramic roof","Phone holder","Luggage space"],
  f:[["make","t",["Make and model (e.g. Toyota Hiace 2022)","الماركة والموديل (مثال: تويوتا هايس 2022)"],1],["ctype","s",["Car type","نوع السيارة"],1,["Sedan","SUV","Minivan","Van / minibus","Luxury","Coach"]],["year","n",["Model year","سنة الصنع"],0],["seats","n",["Passenger seats","عدد الركاب"],1],["bags","n",["Luggage capacity (bags)","سعة الحقائب"],0],["trans","s",["Transmission","ناقل الحركة"],0,["Automatic","Manual"]],["exp","n",["Driver experience (years)","خبرة السائق (سنوات)"],0]]},
 guide_service:{n:["Tour guide service","خدمة مرشد سياحي"],unit:"per_booking",photos:1,am:["Transport included","Entrance tickets included","Lunch included","Hotel pickup","Photography","Private tour","Licensed Egyptologist","Kid friendly"],
  f:[["langs","t",["Languages","اللغات"],1],["areas","t",["Places you cover","الأماكن التي تغطيها"],1],["hours","n",["Tour duration (hours)","مدة الجولة (ساعات)"],1],["guests","n",["Maximum group size","أقصى حجم للمجموعة"],1]]},
 room:{n:["Hotel room","غرفة فندقية"],unit:"per_night",photos:3,am:["Wi-Fi","Breakfast","Pool","Beach","Gym","Spa","Air conditioning","TV","Minibar","Balcony","Sea view","Nile view","Airport shuttle","Parking","Room service"],
  f:[["rtype","s",["Room type","نوع الغرفة"],1,["Single","Double","Twin","Suite","Family room"]],["guests","n",["Maximum guests","أقصى عدد ضيوف"],1],["beds","n",["Number of beds","عدد الأسرّة"],1],["size","n",["Room size (m²)","مساحة الغرفة (م²)"],0],["stars","s",["Hotel stars","نجوم الفندق"],0,["1","2","3","4","5"]]]},
 property:{n:["Apartment or villa","شقة أو فيلا"],unit:"per_night",photos:3,am:["Wi-Fi","Kitchen","Air conditioning","Pool","Beach","Parking","Washer","TV","Balcony","Garden","Elevator","24h security"],
  f:[["ptype","s",["Property type","نوع العقار"],1,["Apartment","Villa","Chalet","Studio"]],["bedrooms","n",["Bedrooms","غرف النوم"],1],["baths","n",["Bathrooms","الحمامات"],1],["guests","n",["Maximum guests","أقصى عدد ضيوف"],1]]},
 restaurant:{n:["Restaurant","مطعم"],unit:"per_booking",photos:3,am:["Vegetarian options","Halal","Outdoor seating","Nile view","Live music","Kids menu","Reservations needed","Wi-Fi","Delivery"],
  f:[["cuisine","t",["Cuisine (e.g. Egyptian, Italian)","المطبخ (مثال: مصري، إيطالي)"],1],["avg","n",["Average price per person (USD)","متوسط السعر للفرد (دولار)"],0],["seats","n",["Seating capacity","سعة الجلوس"],1],["hours","t",["Opening hours","ساعات العمل"],1]]},
 activity:{n:["Activity or experience","نشاط أو تجربة"],unit:"per_booking",photos:2,am:["Transport included","Meals included","Equipment included","Guide included","Kid friendly","Hotel pickup"],
  f:[["hours","n",["Duration (hours)","المدة (ساعات)"],1],["guests","n",["Maximum group size","أقصى حجم للمجموعة"],1]]}
};
["car","guide_service","activity"].forEach(k=>{if(LT[k])LT[k].f.push(["meet","t",["Meeting point","نقطة اللقاء"],0])});
const LTU={per_booking:["Per booking","لكل حجز"],per_night:["Per night","لكل ليلة"],per_hour:["Per hour","لكل ساعة"],per_trip:["Per trip","لكل رحلة"]};
const LTK={"Air conditioning":"مكيف","Wi-Fi":"واي فاي","Massage seats":"مقاعد مساج","Leather seats":"مقاعد جلد","Child seat":"مقعد أطفال","Bottled water":"مياه","USB charging":"شحن USB","TV / entertainment":"تلفزيون / ترفيه","Fridge":"ثلاجة","Panoramic roof":"سقف بانورامي","Phone holder":"حامل هاتف","Luggage space":"مساحة حقائب","Transport included":"المواصلات مشمولة","Entrance tickets included":"التذاكر مشمولة","Lunch included":"الغداء مشمول","Hotel pickup":"الاستلام من الفندق","Photography":"تصوير","Private tour":"جولة خاصة","Licensed Egyptologist":"عالم مصريات مرخص","Kid friendly":"مناسب للأطفال","Breakfast":"إفطار","Pool":"مسبح","Beach":"شاطئ","Gym":"صالة رياضية","Spa":"سبا","TV":"تلفزيون","Minibar":"ميني بار","Balcony":"شرفة","Sea view":"إطلالة بحرية","Nile view":"إطلالة على النيل","Airport shuttle":"نقل من المطار","Parking":"موقف سيارات","Room service":"خدمة الغرف","Kitchen":"مطبخ","Washer":"غسالة","Garden":"حديقة","Elevator":"مصعد","24h security":"أمن 24 ساعة","Vegetarian options":"خيارات نباتية","Halal":"حلال","Outdoor seating":"جلسات خارجية","Live music":"موسيقى حية","Kids menu":"قائمة أطفال","Reservations needed":"يلزم الحجز","Delivery":"توصيل","Meals included":"وجبات مشمولة","Equipment included":"المعدات مشمولة","Guide included":"مرشد مشمول"};
let LF={kind:null,files:{},lock:{global:false,partner:false}};
function lfKey(x){return x[2][0].replace(/ \(.*\)/,"").replace(/\s*\(e\.g\..*$/,"")}
function lfL(a){return T2(a[0],a[1])}
async function listFormInit(){
  const host=document.getElementById("lf2");if(!host)return;
  try{const {data}=await sb.rpc("my_price_lock");if(data)LF.lock=data}catch(_){}
  LF.kind=null;LF.edit=null;LF.files={};lfRender()}
function lfRender(){
  const host=document.getElementById("lf2");if(!host)return;
  const locked=LF.lock.global||LF.lock.partner||!!(LF.edit&&LF.edit.price_locked);
  if(!LF.kind){host.innerHTML='<h3>'+esc(T2("Add a listing","أضف عرضًا"))+'</h3><p class="hint">'+esc(T2("What do you want to list?","ماذا تريد أن تعرض؟"))+'</p><div class="pw-cats">'+Object.keys(LT).map(k=>'<button type="button" class="pw-cat" onclick="lfPick(\''+k+'\')">'+esc(lfL(LT[k].n))+'</button>').join("")+'</div>';return}
  const T=LT[LF.kind];let h='<h3>'+(LF.edit?esc(T2("Edit listing: ","تعديل العرض: "))+esc(lfL(T.n))+' <button type="button" class="btn sm alt" onclick="lfCancel()">'+esc(T2("Cancel","إلغاء"))+'</button>':esc(lfL(T.n))+' <button type="button" class="btn sm alt" onclick="LF.kind=null;lfRender()">'+esc(T2("Change type","غيّر النوع"))+'</button>')+'</h3><form id="lfx" onsubmit="return lfSubmit(event)" class="lfx">';
  h+='<label>'+esc(T2("Title (what guests see)","العنوان (ما يراه الضيوف)"))+'</label><input name="title" type="text" maxlength="100" required><label>'+esc(T2("Description","الوصف"))+'</label><textarea name="description" rows="4" maxlength="1500" required></textarea><label>'+esc(T2("City","المدينة"))+'</label><input name="city" type="text" maxlength="80" required>';
  T.f.forEach(f=>{const nm="x_"+f[0],lab=lfL(f[2])+(f[3]?" *":"");
    h+='<label>'+esc(lab)+'</label>'+(f[1]==="s"?'<select name="'+nm+'"'+(f[3]?" required":"")+'><option value="">-</option>'+f[4].map(o=>'<option>'+esc(o)+'</option>').join("")+'</select>':'<input name="'+nm+'" type="'+(f[1]==="n"?'number" min="0" step="any':'text" maxlength="120')+'"'+(f[3]?" required":"")+'>')});
  h+='<label>'+esc(T2("Features and amenities","المزايا والخدمات"))+'</label><div class="lf-am">'+T.am.map((a,i)=>'<label class="lf-ck"><input type="checkbox" name="am" value="'+esc(a)+'"> <span>'+esc(T2(a,LTK[a]||a))+'</span></label>').join("")+'</div><label>'+esc(T2("Anything else guests should know (optional)","أي شيء آخر يجب أن يعرفه الضيوف (اختياري)"))+'</label><input name="extras" type="text" maxlength="200">';
  if(LF.edit){h+='<label>'+esc(T2("Current photos (tap x to remove)","الصور الحالية (اضغط x للحذف)"))+'</label><div class="lf-cur">'+(LF.keep||[]).map((u,i)=>'<div class="lf-c"><img alt="" src="'+esc(u)+'"><button type="button" aria-label="remove" onclick="lfDrop('+i+')">x</button></div>').join("")+'</div>'}
  else if(T.ph){h+='<label>'+esc(T2("Photos (required)","الصور (مطلوبة)"))+'</label><div class="lf-ph">'+T.ph.map(p=>'<div class="lf-p"><div class="pw-prev lf-pv" id="lp_'+p[0]+'"><span class="pw-ph">&#128247;</span></div><label class="btn alt pw-pick"><input type="file" accept="image/*" class="pw-fi" onchange="lfFile(\''+p[0]+'\',this)"><span>'+esc(lfL(p[1]))+'</span></label></div>').join("")+'</div>'}
  h+='<label>'+esc(T2("More photos","صور إضافية"))+((T.ph||LF.edit)?T2(" (optional)"," (اختياري)"):T2(" (at least "+T.photos+")"," ("+T.photos+" على الأقل)"))+'</label><input name="photos" type="file" accept="image/*" multiple onchange="lfMore(this)"><p class="hint" id="lp_more"></p>';
  h+='<label>'+esc(locked?T2("Price","السعر"):T2("Your price (USD) *","سعرك (دولار) *"))+'</label>';
  if(locked&&LF.edit)h+='<p class="pw-banner" style="margin:0 0 6px">'+esc(LF.edit.price_usd!=null?T2("Price: $"+LF.edit.price_usd+" (set by Kemet, you cannot change it).","السعر: $"+LF.edit.price_usd+" (تحدده كيميت ولا يمكنك تغييره)."):T2("Kemet sets the price for this listing.","تحدد كيميت سعر هذا العرض."))+'</p>';
  else if(locked)h+='<p class="pw-banner" style="margin:0 0 6px">'+esc(T2("Kemet sets the price for your listings. Submit the listing and the team will add the price and publish it.","تحدد كيميت أسعار عروضك. أرسل العرض وسيضيف الفريق السعر وينشره."))+'</p>';
  else h+='<div class="row"><div><input name="price_usd" type="number" min="1" step="0.01" required></div><div><select name="price_unit">'+Object.keys(LTU).map(u=>'<option value="'+u+'"'+(u===T.unit?" selected":"")+'>'+esc(lfL(LTU[u]))+'</option>').join("")+'</select></div></div><p class="hint">'+esc(T2("You decide the price based on your car, service and what you offer.","أنت تحدد السعر حسب سيارتك وخدمتك وما تقدمه."))+'</p>';
  h+='<div id="lf-err" class="msg" role="alert"></div><button class="btn" id="lf-go">'+esc(LF.edit?T2("Save changes","احفظ التعديلات"):T2("Publish listing","انشر العرض"))+'</button></form>';
  host.innerHTML=h;if(LF.edit)lfFill()}
function lfPick(k){LF.kind=k;LF.files={};LF.more=[];lfRender();window.scrollTo({top:document.getElementById("lf2").getBoundingClientRect().top+scrollY-90,behavior:"smooth"})}
function lfFile(k,inp){const f=inp.files[0];if(!f)return;LF.files[k]=f;const pv=document.getElementById("lp_"+k);pv.innerHTML='<img alt="" src="'+URL.createObjectURL(f)+'">'}
function lfMore(inp){LF.more=[...inp.files];document.getElementById("lp_more").textContent=LF.more.length+" "+T2("file(s) selected","ملف مختار")}
function lfErr(m){const e=document.getElementById("lf-err");e.className="msg err";e.textContent=m}
async function lfSubmit(e){
  e.preventDefault();const f=e.target,T=LT[LF.kind],locked=LF.lock.global||LF.lock.partner;
  const files=[];if(T.ph&&!LF.edit)for(const p of T.ph){if(!LF.files[p[0]])return lfErr(T2("Please add this photo: ","من فضلك أضف هذه الصورة: ")+lfL(p[1]));files.push(LF.files[p[0]])}
  (LF.more||[]).forEach(x=>files.push(x));
  if(files.length+(LF.edit?(LF.keep||[]).length:0)<T.photos)return lfErr(T2("Add at least "+T.photos+" photo(s)","أضف "+T.photos+" صور على الأقل"));
  if(f.description.value.trim().length<20)return lfErr(T2("Write a longer description (20 characters or more)","اكتب وصفًا أطول (20 حرفًا أو أكثر)"));
  let price=null;if(!locked){price=+f.price_usd.value;if(!(price>0))return lfErr(T2("Enter your price","أدخل سعرك"))}
  const btn=document.getElementById("lf-go");btn.disabled=true;btn.textContent=T2("Uploading photos...","جارٍ رفع الصور...");
  try{
    const photos=[];for(const fl of files){const r=await wShrink(fl,1600);const b=r.blob||fl;const path=UID+"/listing-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)+".jpg";const {error}=await sb.storage.from("listing-photos").upload(path,b,{contentType:"image/jpeg"});if(error)throw error;photos.push(sb.storage.from("listing-photos").getPublicUrl(path).data.publicUrl)}
    const A=LF.edit?Object.assign({},LF.edit.attributes||{}):{};if(LF.edit){T.f.forEach(x=>delete A[lfKey(x)]);T.am.forEach(a=>delete A[a]);["Extras","guests","Seats"].forEach(k=>delete A[k])}
    T.f.forEach(x=>{const v=f.elements["x_"+x[0]].value.trim();if(v!=="")A[lfKey(x)]=x[1]==="n"?+v:v});
    if(A["Maximum guests"]!=null)A.guests=A["Maximum guests"];if(A["Passenger seats"]!=null){A.guests=A["Passenger seats"];A.Seats=A["Passenger seats"]}if(A["Maximum group size"]!=null)A.guests=A["Maximum group size"];if(A["Bedrooms"]!=null&&A["Maximum guests"]==null){}
    f.querySelectorAll('input[name=am]:checked').forEach(c=>{A[c.value]=true});if(f.extras.value.trim())A["Extras"]=f.extras.value.trim();
    if(LF.edit){const u={title:f.title.value.trim(),description:f.description.value.trim(),city:f.city.value.trim(),attributes:A,photos:(LF.keep||[]).concat(photos)};if(!locked){u.price_usd=price;u.price_unit=f.price_unit.value}const r=await sb.from("listings").update(u).eq("id",LF.edit.id);if(r.error)throw r.error;pmsg("ok",T2("Listing updated","تم تحديث العرض"));LF.kind=null;LF.edit=null;lfRender();await renderListings();return false}
    const {error}=await sb.from("listings").insert({partner_id:P.id,kind:LF.kind,title:f.title.value.trim(),description:f.description.value.trim(),city:f.city.value.trim(),price_usd:price,price_unit:locked?T.unit:f.price_unit.value,attributes:A,photos:photos,active:!locked});
    if(error)throw error;
    pmsg("ok",locked?T2("Listing sent. Kemet will add the price and publish it.","تم إرسال العرض. ستضيف كيميت السعر وتنشره."):T2("Listing published","تم نشر العرض"));
    LF.kind=null;LF.files={};lfRender();await renderListings();window.scrollTo({top:document.getElementById("listings").getBoundingClientRect().top+scrollY-90,behavior:"smooth"})
  }catch(err){btn.disabled=false;btn.textContent=T2("Publish listing","انشر العرض");lfErr(err.message||T2("Could not save","تعذر الحفظ"))}
  return false}
document.addEventListener("DOMContentLoaded",()=>setTimeout(()=>{if(document.getElementById("lf2"))listFormInit()},700));

function lfDrop(i){LF.keep.splice(i,1);const k=document.querySelector(".lf-cur");if(k)k.innerHTML=LF.keep.map((u,j)=>'<div class="lf-c"><img alt="" src="'+esc(u)+'"><button type="button" aria-label="remove" onclick="lfDrop('+j+')">x</button></div>').join("")}
function lfCancel(){LF.kind=null;LF.edit=null;lfRender()}
async function lfEdit(id){
  const {data:l,error}=await sb.from("listings").select("*").eq("id",id).maybeSingle();if(error||!l)return pmsg("err",error?error.message:"Not found");
  try{const r=await sb.rpc("my_price_lock");if(r.data)LF.lock=r.data}catch(_){}
  LF.edit=l;LF.kind=l.kind;LF.files={};LF.more=[];LF.keep=(l.photos||[]).slice();lfRender();
  const h=document.getElementById("lf2");window.scrollTo({top:h.getBoundingClientRect().top+scrollY-90,behavior:"smooth"})}
function lfFill(){
  const l=LF.edit,f=document.getElementById("lfx");if(!l||!f)return;const T=LT[l.kind],A=l.attributes||{};
  f.title.value=l.title||"";f.description.value=l.description||"";f.city.value=l.city||"";
  T.f.forEach(x=>{const v=A[lfKey(x)];if(v!=null&&f.elements["x_"+x[0]])f.elements["x_"+x[0]].value=v});
  f.querySelectorAll("input[name=am]").forEach(c=>{c.checked=A[c.value]===true});
  if(A.Extras)f.extras.value=A.Extras;
  if(f.price_usd){f.price_usd.value=l.price_usd==null?"":l.price_usd;if(f.price_unit)f.price_unit.value=l.price_unit||T.unit}}
