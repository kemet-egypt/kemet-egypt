// Saved searches on the marketplace: save the current filters, re-apply them, and get a notification when a new matching listing goes live.
function ssl(en,ar){return (typeof LANG!=="undefined"&&LANG==="ar")?ar:en}
function sse(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
var SSL=[];
async function ssLoad(){
  var box=document.getElementById("ss-list");if(!box)return;
  var u=(await sb.auth.getUser()).data.user;if(!u){box.innerHTML="";return}
  var r=await sb.from("saved_searches").select("*").order("created_at",{ascending:false}).limit(20);SSL=r.data||[];
  box.innerHTML=SSL.map(function(s,i){return '<span class="ss-chip"><button type="button" onclick="ssApply('+i+')">'+sse(s.name)+'</button><button type="button" class="x" aria-label="'+sse(ssl("Delete","حذف"))+'" onclick="ssDel(\''+sse(s.id)+'\')">&times;</button></span>'}).join("");
}
function ssApply(i){var s=SSL[i],f=document.getElementById("filters");if(!s||!f)return;f.kind.value=s.kind||"";f.city.value=s.city||"";f.q.value=s.q||"";f.min.value=s.min_usd==null?"":s.min_usd;f.max.value=s.max_usd==null?"":s.max_usd;if(typeof loadListings==="function")loadListings()}
async function ssDel(id){await sb.from("saved_searches").delete().eq("id",id);ssLoad()}
async function ssSave(e){
  e.preventDefault();var f=document.getElementById("filters"),m=document.getElementById("ss-msg"),nm=document.getElementById("ss-name").value.trim();
  var u=(await sb.auth.getUser()).data.user;if(!u){location.href="login.html?next="+encodeURIComponent(location.pathname);return}
  var row={user_id:u.id,name:nm||ssl("My search","بحثي"),kind:f.kind.value||null,city:f.city.value.trim()||null,q:f.q.value.trim()||null,min_usd:f.min.value?+f.min.value:null,max_usd:f.max.value?+f.max.value:null};
  if(!row.kind&&!row.city&&!row.q&&row.min_usd==null&&row.max_usd==null){m.textContent=ssl("Set at least one filter first.","اختار فلتر واحد على الأقل الأول.");return}
  var r=await sb.from("saved_searches").insert(row);
  m.textContent=r.error?r.error.message:ssl("Saved. You will get a notification when a new matching listing goes live.","تم الحفظ. هيجيلك إشعار لما تظهر خدمة جديدة مطابقة.");
  document.getElementById("ss-name").value="";ssLoad();
}
document.addEventListener("DOMContentLoaded",function(){var n=0,iv=setInterval(function(){var f=document.getElementById("filters");if(f&&typeof sb!=="undefined"&&sb){clearInterval(iv);
  if(document.getElementById("ss-bar"))return;
  f.insertAdjacentHTML("afterend",'<form id="ss-bar" class="ss-bar" onsubmit="ssSave(event)"><input id="ss-name" maxlength="60" aria-label="'+sse(ssl("Name for this search","اسم البحث"))+'" placeholder="'+sse(ssl("Name this search","اسم للبحث"))+'"><button class="btn sm alt" type="submit">'+sse(ssl("Save this search + alerts","احفظ البحث + تنبيهات"))+'</button><span id="ss-msg" class="hint"></span></form><div id="ss-list" class="ss-list"></div>');ssLoad()}else if(++n>40)clearInterval(iv)},200)});
