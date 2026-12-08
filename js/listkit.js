/* Kemet list kit: one shared toolbar (search, filter chips, sort, count) for the
   signed-in lists. Additive only: pages that do not call it are unaffected. */
(function(){
  function lang(){return (localStorage.getItem("lang")||document.documentElement.lang||"en").slice(0,2)==="ar"?"ar":"en"}
  function L(en,ar){return lang()==="ar"?ar:en}
  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
  function fade(c){
    if(!c)return;
    var max=c.scrollWidth-c.clientWidth;
    var pos=Math.abs(c.scrollLeft);
    c.classList.toggle("fade-r",(max-pos)>4);
    c.classList.toggle("fade-l",pos>4);
  }
  function fadeAll(){
    var l=document.querySelectorAll(".lktools .lk-chips");
    for(var i=0;i<l.length;i++)fade(l[i]);
  }
  function chipsHtml(opts){
    return (opts.chips||[]).map(function(c){
      var on=opts.state.chip===c.k;
      return '<button type="button" class="lk-chip'+(on?" on":"")+'" data-k="'+esc(c.k)+'" aria-pressed="'+on+'">'+esc(c.label)+(c.n?' <b>'+c.n+'</b>':'')+'</button>';
    }).join("");
  }
  function paintCount(el,opts){
    var n=el.querySelector(".lk-n");if(!n)return;
    if(opts.shown==null){n.textContent="";return}
    var total=opts.total||0;
    var u=opts.unit||L("items","عنصر");if(total===1&&lang()==="en")u=u.replace(/s$/,"");
    n.textContent=(opts.shown===total)?(total+" "+u):(opts.shown+" / "+total+" "+u);
    n.className="lk-n"+(opts.shown===0?" zero":"");
  }
  function mount(el,opts,onChange){
    if(!el)return;
    if(el.getAttribute("data-lk")==="1"){
      el.querySelector(".lk-chips").innerHTML=chipsHtml(opts);
      var s=el.querySelector(".lk-s");if(s&&opts.state.sort)s.value=opts.state.sort;
      var q=el.querySelector(".lk-q");if(q&&document.activeElement!==q)q.value=opts.state.q||"";
      paintCount(el,opts);
      requestAnimationFrame(function(){fade(el.querySelector(".lk-chips"))});return;
    }
    el.setAttribute("data-lk","1");el.className="lktools";
    el.innerHTML='<div class="lk-top">'+
      '<label class="lk-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'+
      '<input type="search" class="lk-q" autocomplete="off" placeholder="'+esc(opts.ph||"")+'" aria-label="'+esc(opts.ph||"")+'"></label>'+
      (opts.sorts&&opts.sorts.length?'<label class="lk-sort"><span>'+esc(L("Sort","ترتيب"))+'</span><select class="lk-s" aria-label="'+esc(L("Sort","ترتيب"))+'">'+opts.sorts.map(function(s){return '<option value="'+esc(s.k)+'">'+esc(s.label)+'</option>'}).join("")+'</select></label>':'')+
      '<span class="lk-n" aria-live="polite"></span></div><div class="lk-chips" role="group" aria-label="'+esc(L("Filter","تصفية"))+'">'+chipsHtml(opts)+'</div>';
    el.querySelector(".lk-q").value=opts.state.q||"";
    if(opts.sorts&&opts.sorts.length&&el.querySelector(".lk-s"))el.querySelector(".lk-s").value=opts.state.sort||opts.sorts[0].k;
    var t=null;
    el.querySelector(".lk-q").addEventListener("input",function(e){
      var v=e.target.value;clearTimeout(t);t=setTimeout(function(){opts.state.q=v;onChange()},140);
    });
    el.querySelector(".lk-chips").addEventListener("click",function(e){
      var b=e.target.closest(".lk-chip");if(!b)return;opts.state.chip=b.getAttribute("data-k");onChange();
    });
    var sel=el.querySelector(".lk-s");if(sel)sel.addEventListener("change",function(e){opts.state.sort=e.target.value;onChange()});
    document.addEventListener("keydown",function(e){
      if(e.key!=="/"||e.ctrlKey||e.metaKey)return;
      var tag=(document.activeElement&&document.activeElement.tagName)||"";
      if(/INPUT|TEXTAREA|SELECT/.test(tag))return;
      var q=el.querySelector(".lk-q");if(q&&el.offsetParent!==null){e.preventDefault();q.focus()}
    });
    var chipsEl=el.querySelector(".lk-chips");
    if(chipsEl)chipsEl.addEventListener("scroll",function(){fade(chipsEl)},{passive:true});
    window.addEventListener("resize",fadeAll);
    window.addEventListener("load",fadeAll);
    requestAnimationFrame(function(){fade(el.querySelector(".lk-chips"))});
    paintCount(el,opts);
  }
  function ensure(hostId,opts,onChange){
    var host=document.getElementById(hostId);
    if(!host){var box=opts.before&&document.getElementById(opts.before);if(!box)return;host=document.createElement("div");host.id=hostId;box.parentNode.insertBefore(host,box)}
    mount(host,opts,onChange);
  }
  window.LK={mount:mount,ensure:ensure,esc:esc,L:L,lang:lang};
})();
