// ---- Cloudflare Turnstile (free bot check). Resolves with a one-time token, or "" if it cannot load.
window.tsToken=function(form){return new Promise(function(res){
  var k=(window.APP_CONFIG||{}).TURNSTILE_SITE_KEY;if(!k)return res("");
  var box=form.querySelector(".ts-box");
  if(!box){box=document.createElement("div");box.className="ts-box";box.style.cssText="margin:12px 0;min-height:65px";form.appendChild(box)}
  var done=false;function fin(t){if(done)return;done=true;res(t||"")}
  function render(){if(box.dataset.wid){try{turnstile.reset(box.dataset.wid)}catch(e){}}else{box.dataset.wid=turnstile.render(box,{sitekey:k,callback:fin,"error-callback":function(){fin("")},"timeout-callback":function(){fin("")}})}}
  if(window.turnstile)render();else{var s=document.createElement("script");s.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";s.onload=render;s.onerror=function(){fin("")};document.head.appendChild(s)}
  setTimeout(function(){fin("")},20000)})};
