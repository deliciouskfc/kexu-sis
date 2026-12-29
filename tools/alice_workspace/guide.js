
const navLinks=[...document.querySelectorAll("nav a")],blocks=[...document.querySelectorAll('main section')];
function mark(){
 const bottom=innerHeight+scrollY>=document.documentElement.scrollHeight-2
 const n=bottom?blocks.length-1:blocks.reduce((i,e,k)=>e.getBoundingClientRect().top<=145?k:i,0)
 navLinks.forEach((l,k)=>{l.classList.toggle('on',k===n);if(k===n)l.setAttribute('aria-current','location');else l.removeAttribute('aria-current')})
 const link=navLinks[n],nav=link.parentElement
 if(nav.scrollWidth>nav.clientWidth && (link.offsetLeft<nav.scrollLeft || link.offsetLeft+link.offsetWidth>nav.scrollLeft+nav.clientWidth))nav.scrollLeft=link.offsetLeft-8
}
mark();document.addEventListener('scroll',mark,{passive:true})
const dialog=document.querySelector('dialog'),view=dialog.querySelector('img')
document.querySelectorAll('.shot').forEach(btn=>btn.onclick=()=>{
 const img=btn.querySelector('img');view.src=img.src;view.alt=img.alt
 dialog.querySelector('span').textContent=img.alt
 dialog.showModal();dialog.scrollTo(0,0)
})
dialog.querySelector('button').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
addEventListener('resize',mark)
document.querySelectorAll('details').forEach(el=>el.addEventListener('toggle',mark))
let restore=[]
addEventListener('beforeprint',()=>{restore=Array.from(document.querySelectorAll('details:not([open])'));restore.forEach(d=>d.open=true)})
addEventListener('afterprint',()=>restore.forEach(d=>d.open=false))
