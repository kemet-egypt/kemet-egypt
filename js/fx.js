(function(){
var io=("IntersectionObserver" in window)?new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}})},{threshold:.12,rootMargin:"0px 0px -6% 0px"}):null;
window.fxObserve=function(){document.querySelectorAll(".rv:not(.in)").forEach(function(el){if(io)io.observe(el);else el.classList.add("in")})};
function rvc(){document.querySelectorAll('.rv:not(.in)').forEach(function(e){var r=e.getBoundingClientRect();if(r.top<window.innerHeight*.92&&r.bottom>0)e.classList.add('in')})}
function hd(){var h=document.getElementById("hd");if(h)h.classList.toggle("solid",window.scrollY>40||!document.querySelector(".hero"))}
function par(){document.querySelectorAll(".photoband").forEach(function(p){var r=p.getBoundingClientRect(),v=window.innerHeight;if(r.bottom>0&&r.top<v){p.style.setProperty("--py",((r.top-v/2)*-.08)+"px")}})}
var tk=false;function sc(){if(!tk){tk=true;requestAnimationFrame(function(){hd();par();rvc();tk=false})}}
window.addEventListener("scroll",sc,{passive:true});window.addEventListener("resize",sc);
document.addEventListener("DOMContentLoaded",function(){window.fxObserve();hd();par();setTimeout(window.fxObserve,300)});
window.addEventListener("load",window.fxObserve);
setTimeout(function(){document.querySelectorAll(".rv").forEach(function(e){var r=e.getBoundingClientRect();if(r.top<window.innerHeight)e.classList.add("in")})},1500);
})();
