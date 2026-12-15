// ---- public provider profile: photo, badge, average rating, listings, reviews
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function stars(n){n=Math.round(+n||0);return "★★★★★".slice(0,n)+"☆☆☆☆☆".slice(0,5-n)}
function pvPrice(l){if(l.price_usd==null)return t("mk_ask");const u={per_booking:"mk_u_booking",per_night:"mk_u_night",per_hour:"mk_u_hour",per_trip:"mk_u_trip"}[l.price_unit||"per_booking"]||"mk_u_booking";return "$"+l.price_usd+" "+t(u)}
async function pvInit(){
  const d=document.getElementById("pv");const id=new URLSearchParams(location.search).get("id");
  if(!id||typeof sb==="undefined"||!sb){d.innerHTML='<p class="hint">'+esc(t("l_missing"))+'</p>';return}
  const {data:p}=await sb.from("public_partners").select("id,business_name,city,photo_path,verified").eq("id",id).maybeSingle();
  if(!p){d.innerHTML='<p class="msg err">'+esc(t("l_missing"))+'</p>';return}
  const [a,rv,ls]=await Promise.all([sb.rpc("partner_rating",{p_partner:id}),sb.rpc("partner_reviews",{p_partner:id}),sb.from("listings").select("id,title,kind,city,price_usd,price_unit,photos,rating_avg,rating_count").eq("partner_id",id).eq("active",true).order("sort_order",{ascending:false}).order("created_at",{ascending:false})]);
  const av=a.data&&a.data[0]?a.data[0]:{avg:0,cnt:0},R=rv.data||[],L=ls.data||[];
  document.title=(p.business_name||"")+" | Kemet";
  d.innerHTML='<div style="display:flex;align-items:center;gap:16px;margin:96px 0 8px;flex-wrap:wrap">'+(p.photo_path?'<img alt="" style="width:88px;height:88px;border-radius:50%;object-fit:cover" src="'+esc(APP_CONFIG.SUPABASE_URL+"/storage/v1/object/public/listing-photos/"+p.photo_path)+'">':'')+
   '<div><h1 dir="auto" style="margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap">'+esc(p.business_name||"")+(p.verified?kcVerifiedBadge(26):"")+'</h1><p class="hint">'+(p.verified?esc(t("verified"))+" · ":"")+esc(p.city||"")+'</p>'+
   '<p class="lrate">'+(av.cnt?stars(av.avg)+' <b>'+Number(av.avg).toFixed(1)+'</b> <small>('+av.cnt+')</small>':'<small>'+esc(t("l_norating"))+'</small>')+'</p></div></div>'+
   '<h2>'+esc(t("nav_market"))+'</h2>'+(L.length?'<div class="lgrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px">'+L.map(function(l){return '<a href="listing.html?id='+esc(l.id)+'" style="background:#fff;border-radius:16px;overflow:hidden;display:block">'+(l.photos&&l.photos[0]?'<img alt="" loading="lazy" style="width:100%;height:150px;object-fit:cover" src="'+esc(l.photos[0])+'">':'')+'<div style="padding:12px"><b>'+esc(l.title)+'</b><p class="hint">'+esc(t("kn_"+l.kind)||l.kind)+(l.city?" · "+esc(l.city):"")+'</p><p><b>'+esc(pvPrice(l))+'</b>'+(l.rating_count?' <span style="color:#c9a24b">'+stars(l.rating_avg)+'</span>':'')+'</p></div></a>'}).join("")+'</div>':'<p class="hint">'+"&mdash;"+'</p>')+
   '<section class="lrev"><h2>'+esc(t("l_reviews"))+'</h2>'+(R.length?R.map(function(r){return '<article><b>'+stars(r.rating)+'</b> <small>'+esc(r.reviewer)+' · '+esc((r.created_at||"").slice(0,10))+' · <a href="listing.html?id='+esc(r.listing_id)+'">'+esc(r.listing_title)+'</a></small><p>'+esc(r.body||"")+'</p>'+(r.partner_reply?'<p class="hint" style="background:#f7f1e5;border-radius:10px;padding:8px 12px"><b>'+esc(t("l_reply"))+':</b> '+esc(r.partner_reply)+'</p>':'')+'</article>'}).join(""):'<p class="hint">'+esc(t("l_noreviews"))+'</p>')+'</section>';
}
document.addEventListener("DOMContentLoaded",function(){setTimeout(pvInit,120)});
