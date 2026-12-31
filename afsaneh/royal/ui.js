/* Render-only assets. Keep stage data and unit keys intact. */
const enemyPortrait={4:'flame',5:'mirage',7:'asp',13:'shade',15:'olad',18:'arzhang',22:'maz',23:'archer',24:'scout',26:'horn',28:'lioness',30:'asp',31:'ocean',39:'ice',40:'snow',41:'ice',42:'river',43:'archer',44:'scout',45:'arjasp'};
function foeArt(st){return enemyPortrait[st.idx]?'royal/'+enemyPortrait[st.idx]+'.webp':'img/'+st.av+'.webp'}
const symbols={'☄':'meteor','⏳':'calendar','⏱':'calendar','💧':'mana','🔄':'refresh','🔁':'refresh','📊':'bars','💡':'tip','✅':'tick','💬':'chat','📤':'share','🎬':'movie','👻':'ghost','🔮':'orb','🥇':'first','🥈':'second','🥉':'third','🎉':'win','🏅':'first','🏆':'@league','🪙':'@coin','🌐':'@online','❤️':'heart','❤':'heart','💔':'heart','💚':'heart','🎯':'target','🐺':'wolf-crest','🦁':'lion-crest','🛡':'shield','⚔':'sword','🪽':'wing','🪶':'wing','👹':'demon-mask','😈':'demon-mask','✨':'spark','⭐':'star','👑':'crown','🧪':'potion','🎲':'dice','🥁':'drum','🔥':'meteor','📅':'calendar','🪞':'mirror','📨':'chat','🏺':'@chest','🔵':'mana','🔴':'heart','☠':'demon-mask','➕':'＋','🌑':'shade','🌪':'ice','🌊':'ocean','🗿':'fortress','🧛':'shade','❄':'ice','⚡':'spark','❌':'close','✔':'tick','📜':'@missions','🔊':'@settings','🔇':'@settings'};
function jewel(n){
 const s=n[0]==='@'?'img/hk/'+n.slice(1):'heart target shield sword wing demon-mask spark star crown potion dice drum meteor calendar mirror wolf-crest lion-crest fortress'.split(' ').includes(n)?'img/hk/ui/'+n:'royal/'+n;
 return '<img class="jwl" aria-hidden="true" alt="" src="'+s+'.webp">'
}
const symbolRE=new RegExp('('+Object.keys(symbols).join('|')+')\\uFE0F?','gu');
function gild(root){
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];
 for(let t;t=walk.nextNode();)if(!t.parentElement.closest('script,style,textarea,option,[contenteditable],.hkName,.bigCode')&&t.data.match(symbolRE))nodes.push(t);
 for(const t of nodes){const f=document.createDocumentFragment();let z=0;
 for(const m of t.data.matchAll(symbolRE)){f.append(t.data.slice(z,m.index));const k=symbols[m[1]];if(k==='＋')f.append(k);else{const i=document.createElement('template');i.innerHTML=jewel(k);f.append(i.content)}z=m.index+m[0].length}
 f.append(t.data.slice(z));t.replaceWith(f)}
}
document.addEventListener('DOMContentLoaded',()=>{
 const el=id=>document.getElementById(id);
 for(const id of ['draft','modal','banner','synBar','coach','arrangeBox']){
 const root=el(id);gild(root);new MutationObserver(ms=>{if(ms.some(m=>[...m.addedNodes].some(n=>n.nodeType===3?n.data.match(symbolRE):n.textContent?.match(symbolRE))))gild(root)}).observe(root,{childList:true,subtree:true})}
 const fold=el('foldShop'),box=el('draft');
 fold.onclick=()=>{let v=box.classList.toggle('fold');fold.setAttribute('aria-expanded',!v);fold.textContent=v?'نمایش کارت‌ها  ▴':'انتخاب نیروها  ▾'};
 el('coach').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el('coach').click()}};
});
