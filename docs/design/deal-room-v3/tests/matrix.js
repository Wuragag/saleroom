// Exhaustive-ish settings matrix: every option of every seller setting, all scenarios, many widths.
const { chromium } = require('playwright');
const fs=require('fs');
const url='file://'+__dirname+'/../concept.html';
const SCEN=(process.env.SC||'proposal,map,recap,onboarding,qbr,battle,onepager,kitchen,stress').split(',');
const WIDTHS=(process.env.W||'1440,1280,1024,980,768,640,390,360,320').split(',').map(Number);
const FONTS=['inter','georgia','playfair','mono','lora','dmsans','instrument','syne','spacegrotesk','fraunces','sourceserif','ibmplex'];
const PRESETS={classic:{font:'inter',head:'',accent:'#64748b',bg:'white',radius:'default',depth:'default'},elegant:{font:'dmsans',head:'instrument',accent:'#0f172a',bg:'cream',radius:'soft',depth:'flat'},modern:{font:'inter',head:'syne',accent:'#2563eb',bg:'gray',radius:'soft',depth:'elevated'},bold:{font:'syne',head:'',accent:'#7c3aed',bg:'dark',radius:'default',depth:'elevated'},warm:{font:'lora',head:'',accent:'#d97706',bg:'warm',radius:'soft',depth:'default'},editorial:{font:'inter',head:'playfair',accent:'#0f172a',bg:'white',radius:'sharp',depth:'flat'},product:{font:'inter',head:'spacegrotesk',accent:'#2563eb',bg:'white',radius:'default',depth:'default'},literary:{font:'sourceserif',head:'fraunces',accent:'#1c1917',bg:'cream',radius:'sharp',depth:'flat'},studio:{font:'ibmplex',head:'fraunces',accent:'#0d9488',bg:'warm',radius:'soft',depth:'flat'}};
const BASE={font:'dmsans',head:'instrument',accent:'#0a6e8a',bg:'white',radius:'default',depth:'default',width:'default',hero:'left',cover:'none',coverH:'default',layout:'scroll',place:'top',logo:true,blogo:true,personal:true,branding:true,gate:'none',ask:true};
const V=[];const add=(n,o)=>V.push([n,{...BASE,...o}]);
add('base',{});
FONTS.forEach(f=>add('font='+f,{font:f,head:''}));
FONTS.forEach(f=>add('head='+f,{head:f}));
Object.entries(PRESETS).forEach(([k,o])=>add('preset='+k,o));
['white','cream','gray','warm','slate','dark','navy'].forEach(b=>add('bg='+b,{bg:b}));
['#64748b','#7c3aed','#e11d48','#d97706','#059669','#0284c7','#ffff00','#ffffff','#000000','#00ff00','#fbcfe8','#ff0000','nonsense'].forEach(a=>{add('accent='+a,{accent:a});add('accent='+a+'+dark',{accent:a,bg:'dark'});});
['sharp','soft'].forEach(r=>add('radius='+r,{radius:r}));
['flat','elevated'].forEach(r=>add('depth='+r,{depth:r}));
['narrow','wide'].forEach(r=>add('width='+r,{width:r}));
['centered','compact'].forEach(h=>{add('hero='+h,{hero:h});add('hero='+h+'+overlay',{hero:h,cover:'overlay'});add('hero='+h+'+cover',{hero:h,cover:'standard'});});
['standard','overlay'].forEach(c=>['compact','default','tall'].forEach(hh=>{add(`cover=${c}/${hh}`,{cover:c,coverH:hh});add(`cover=${c}/${hh}+dark`,{cover:c,coverH:hh,bg:'navy'});}));
add('tabs',{layout:'tabs'});add('tabs+left',{layout:'tabs',place:'left'});add('scroll+left',{place:'left'});add('left+wide',{place:'left',width:'wide'});add('left+narrow',{place:'left',width:'narrow'});
add('nologos',{logo:false,blogo:false});add('nopersonal',{personal:false});add('nobranding',{branding:false});add('recording',{rec:true});add('noask',{ask:false});
add('gate=email',{gate:'email'});add('gate=password',{gate:'password'});add('gate=password+dark',{gate:'password',bg:'dark'});
// random combos
let seed=7;const rnd=a=>a[(seed=(seed*16807)%2147483647)%a.length];
for(let i=0;i<+(process.env.R||24);i++)add('rand'+i,{font:rnd(FONTS),head:rnd(['',...FONTS]),bg:rnd(['white','cream','gray','warm','slate','dark','navy']),accent:rnd(['#64748b','#7c3aed','#e11d48','#d97706','#059669','#0284c7','#2563eb','#0f172a','#ffff00']),radius:rnd(['sharp','default','soft']),depth:rnd(['flat','default','elevated']),width:rnd(['narrow','default','wide']),hero:rnd(['left','centered','compact']),cover:rnd(['none','standard','overlay']),coverH:rnd(['compact','default','tall']),layout:rnd(['scroll','tabs']),place:rnd(['top','left']),logo:rnd([true,false]),blogo:rnd([true,false]),personal:rnd([true,false]),branding:rnd([true,false]),ask:rnd([true,false])});
const only=process.env.ONLY?new RegExp(process.env.ONLY):null;
const CHECK=()=>{const W=innerWidth,out=[];const nm=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(e.classList.length?'.'+[...e.classList].join('.'):'');
 const vis=e=>{if(e.closest('.skip'))return false;const r=e.getBoundingClientRect();if(!r.width||!r.height)return false;const cs=getComputedStyle(e);return cs.visibility!=='hidden'&&cs.display!=='none'&&e.offsetParent!==null||cs.position==='fixed';};
 if(document.scrollingElement.scrollWidth>W+1)out.push('page-hscroll '+document.scrollingElement.scrollWidth);
 const scrollers='.nav,.tbl';
 for(const e of document.querySelectorAll('body *')){if(!vis(e))continue;const r=e.getBoundingClientRect(),cs=getComputedStyle(e);
  if(r.right>W+1&&!e.closest(scrollers)&&!e.closest('.gate:not(:has(*))'))out.push('offscreen '+nm(e));
  if(cs.overflowX!=='visible'&&e.scrollWidth>e.clientWidth+1&&!e.matches(scrollers+',.sr')&&cs.textOverflow!=='ellipsis'&&!(e.closest('.prow .o')))out.push('clipped '+nm(e)+' '+e.scrollWidth+'>'+e.clientWidth);
  if(cs.overflowY==='hidden'&&e.scrollHeight>e.clientHeight+2&&!e.matches('.embed,figure.img,.meter,.hero,.lane span,.nav,.sr')&&!e.closest('.embed'))out.push('clippedY '+nm(e));}
 // children escaping containers
 for(const c of document.querySelectorAll('.tile,.rep,.cfg,.tot,.side,.prow,.btn,.callout,.quote,.form,.since,.panel,.gate .card,.docs li,.lens,.nextbar,.askbtn,.badge')){if(!vis(c))continue;const R=c.getBoundingClientRect();
  for(const k of c.querySelectorAll('*')){if(!vis(k)||k.closest('.stack')||k.matches('svg *'))continue;const r=k.getBoundingClientRect();if(r.left<R.left-1||r.right>R.right+1||r.bottom>R.bottom+1||r.top<R.top-1){out.push('escapes '+nm(c)+' > '+nm(k));break;}}}
 // overlaps among siblings that must never touch
 const ov=(a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return x.left<y.right-1&&y.left<x.right-1&&x.top<y.bottom-1&&y.top<x.bottom-1;};
 const pairs=[['#lock','#nav'],['#nav','#act'],['#lock','#act']];for(const [a,b] of pairs){const A=document.querySelector(a),B=document.querySelector(b);if(A&&B&&vis(A)&&vis(B)&&B.children.length&&ov(A,B))out.push('overlap '+a+' '+b);}
 for(const row of document.querySelectorAll('.prow')){const k=[...row.children].filter(vis);for(let i=0;i<k.length;i++)for(let j=i+1;j<k.length;j++)if(ov(k[i],k[j]))out.push('overlap prow '+nm(k[i])+' '+nm(k[j]));}
 const heroTxt=document.querySelector('#heroIn>div'),rep=document.querySelector('.rep');if(heroTxt&&rep&&ov(heroTxt,rep))out.push('overlap hero-text rep');
 const bento=document.querySelector('#bento'),hero=document.querySelector('.hero');
 if(bento&&heroTxt&&rep){if(rep.getBoundingClientRect().bottom>bento.getBoundingClientRect().top-8)out.push('overlap rep bento');if(heroTxt.getBoundingClientRect().bottom>bento.getBoundingClientRect().top-8)out.push('overlap herotext bento');}
 // bar overlapping hero text
 const bar=document.querySelector('#bar').getBoundingClientRect(),nav=document.querySelector('#nav'),barBottom=Math.max(bar.bottom,nav&&nav.children.length&&vis(nav)?nav.getBoundingClientRect().bottom:0);
 const first=document.querySelector('.kicker');if(first&&scrollY===0&&first.getBoundingClientRect().top<barBottom+8&&!document.body.classList.contains('gated'))out.push('bar covers kicker '+Math.round(first.getBoundingClientRect().top)+'<'+Math.round(barBottom));
 // bento holes
 if(bento&&vis(bento)){const tl=[...bento.children].filter(vis);const rows={};tl.forEach(t=>{const r=t.getBoundingClientRect();rows[Math.round(r.top)]=(rows[Math.round(r.top)]||0)+r.width;});const bw=bento.getBoundingClientRect().width;for(const k in rows){if(rows[k]<bw-60)out.push('bento-hole row@'+k);}}
 // wrapped buttons
 for(const b of document.querySelectorAll('.btn,.askbtn,.seg button')){if(!vis(b))continue;if(b.getBoundingClientRect().height>52)out.push('btn-wrap '+nm(b)+' "'+b.textContent.trim().slice(0,30)+'"');}
 // contrast (solid backgrounds only)
 const parse=c=>{if(!c)return null;if(c.startsWith('color(')){const m=c.match(/[\d.]+/g).map(Number);return [m[0]*255,m[1]*255,m[2]*255,m[3]];}if(c.startsWith('#')){const h=c.slice(1);return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16));}const m=c.match(/[\d.]+/g);return m?m.map(Number):null;};const L=c=>{const v=c.slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2];};
 const heroC=parse(getComputedStyle(document.documentElement).getPropertyValue('--hero').trim());const bgOf=e=>{const barT=document.body.classList.contains('dark-top')&&!document.querySelector('#bar').classList.contains('solid');if(barT&&e.closest('#bar')&&!e.closest('.btn.p'))return document.body.classList.contains('hero-overlay')?null:heroC;for(let n=e;n;n=n.parentElement){const cs=getComputedStyle(n);if(cs.backgroundImage!=='none'&&!n.matches('input[type=range]'))return null;const c=parse(cs.backgroundColor);if(c&&(c[3]===undefined||c[3]>0.95))return c;}return [255,255,255];};
 const seen=new Set();
 for(const e of document.querySelectorAll('body *')){if(!vis(e)||e.closest('.embed,.hero,svg,.prog'))continue;const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());if(!own)continue;const cs=getComputedStyle(e);if(+cs.opacity<1||e.closest('.dim'))continue;
  const fg=parse(cs.color),bg=bgOf(e);if(!bg||!fg)continue;if(fg[3]!==undefined&&fg[3]<1)continue;const r=(Math.max(L(fg),L(bg))+.05)/(Math.min(L(fg),L(bg))+.05),big=parseFloat(cs.fontSize)>=24||parseFloat(cs.fontSize)>=18.6&&+cs.fontWeight>=700;
  const need=e.closest('.logos,.no')?3:big?3:4.5;if(r<need){const k='contrast '+nm(e)+(window.DBG?' |'+e.textContent.trim().slice(0,24)+'| '+cs.color+' / '+bg.join(','):'')+' '+r.toFixed(2);if(!seen.has(nm(e))){seen.add(nm(e));out.push(k);}}}
 // hero text contrast against hero color
 const hc=parse(getComputedStyle(document.documentElement).getPropertyValue('--hero').trim().replace('#','').match(/../g).map(h=>parseInt(h,16)).join(','));

 {const run=()=>{const bad={};const px=v=>parseFloat(v);const nm=e=>e.tagName.toLowerCase()+(e.classList.length?'.'+[...e.classList].join('.'):'');
 const off=v=>{const n=px(v);return isFinite(n)&&n!==0&&Math.abs(n/4-Math.round(n/4))>0.01;};
 for(const e of document.querySelectorAll('body *')){const r=e.getBoundingClientRect();if(!r.width||e.closest('svg,.skip')||e.matches('.sr,svg'))continue;const cs=getComputedStyle(e);
  for(const p of ['paddingTop','paddingRight','paddingBottom','paddingLeft','marginTop','marginRight','marginBottom','marginLeft','rowGap','columnGap'])if(cs[p]!=='normal'&&off(cs[p]))(bad[p+' '+cs[p]]=bad[p+' '+cs[p]]||new Set()).add(nm(e));
  const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
  if(own&&cs.display!=='inline'){const lh=cs.lineHeight==='normal'?px(cs.fontSize)*1.2:px(cs.lineHeight);if(Math.abs(lh/4-Math.round(lh/4))>0.01)(bad['line-height '+lh.toFixed(1)+' @'+cs.fontSize]=bad['line-height '+lh.toFixed(1)+' @'+cs.fontSize]||new Set()).add(nm(e));}
  if(/block|flex|grid|list-item|table/.test(cs.display)&&!e.closest('.embed,figure.img,.nav,.ring,.hero::after')&&!e.matches('input[type=range],.meter,.meter i,.lane,.lane span,.steps-mini,.steps-mini i,.prog,hr,.now,.coverband,.hero,.track')){const h=r.height;if(Math.abs(h/4-Math.round(h/4))>0.05)(bad['H '+h.toFixed(1)]=bad['H '+h.toFixed(1)]||new Set()).add(nm(e));}
  if(e.matches('.btn,.badge,.av,input,textarea,.seg button,.box,.dot,.askbtn,.mono,.tile,.prow,.per,.docs li')){for(const d of ['height','width']){const v=r[d];if(Math.abs(v/4-Math.round(v/4))>0.05&&!(d==='width'&&!e.matches('.av,.box,.dot,.mono')))(bad[d+' '+v.toFixed(1)]=bad[d+' '+v.toFixed(1)]||new Set()).add(nm(e));}}}
 return bad;};const bad=run();for(const k in bad){if(/^margin(Left|Right)/.test(k))continue;if(/^marginBottom 39px/.test(k)&&[...bad[k]].every(x=>x==='hr.div'))continue;if(/^marginTop/.test(k)&&parseFloat(k.split(' ')[1])>96)continue;out.push('grid '+k.replace(/[\d.]+px$/,m=>m)+' <- '+[...bad[k]].slice(0,3).join(' '));}}
 return [...new Set(out)];};
(async()=>{const b=await chromium.launch();const issues={};let n=0;const t0=Date.now();
 for(const w of WIDTHS){const p=await b.newPage({viewport:{width:w,height:860}});if(process.env.DBG)await p.addInitScript(()=>{window.DBG=1});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(url,{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
  for(const s of SCEN)for(const [vn,th] of V){if(only&&!only.test(vn))continue;
   await p.evaluate(t=>{postMessage({theme:t},'*');},{...th,scenario:s});await p.waitForTimeout(40);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
   await p.evaluate(()=>scrollTo(0,0));
   let res=await p.evaluate(CHECK);
   if(th.layout==='tabs'){const ids=await p.$$eval('#nav a,#rail a[data-s]',a=>[...new Set(a.map(x=>x.dataset.s))]);for(const id of ids){await p.evaluate(id=>{const a=document.querySelector(`[data-s="${id}"]`);a&&a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));},id);await p.waitForTimeout(30);await p.evaluate(()=>new Promise(r=>{let y=-1,n=0;const f=()=>{if(scrollY===y){if(++n>5)return r();}else{n=0;y=scrollY;}requestAnimationFrame(f);};f();}));await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));const r2=await p.evaluate(CHECK);res=res.concat(r2.map(x=>'['+id+'] '+x));
     const shown=await p.$$eval('section.sec',s=>s.filter(x=>getComputedStyle(x).display!=='none').length);if(shown!==1)res.push('tabs shows '+shown+' sections');}}
   if(errs.length){res.push('JS '+errs.join('|'));errs.length=0;}
   n++;for(const r of res){const key=r.replace(/\d+>\d+/,'').replace(/ [\d.]+$/,'');(issues[key]=issues[key]||[]).push(`${s}@${w}:${vn}`);}
  }
  // interactions at this width
  for(const s of SCEN){await p.evaluate(t=>postMessage({theme:t},'*'),{...BASE,scenario:s});await p.waitForTimeout(60);
   await p.evaluate(async()=>{const c=(sel)=>{const e=document.querySelector(sel);e&&e.click();};c('.box');c('.box');c('.seg [data-l="fin"]');c('.seg [data-l="all"]');const r=document.querySelector('#seats');if(r){for(const v of [r.min,r.max,55]){r.value=v;r.dispatchEvent(new Event('input',{bubbles:true}));}}
     [...document.querySelectorAll('.askbtn')].find(b=>b.offsetParent)?.click();c('#sugg [data-q="2"]');document.querySelector('#askq')&&(document.querySelector('#askq').value='<b>x</b> some very long question about the data processing agreement and residency');document.querySelector('#askin')?.requestSubmit();
     c('[data-embed]');document.querySelector('[data-form]')?.requestSubmit();c('#accept');for(let i=0;i<20;i++){const b=document.querySelector('.box[aria-checked=false]');if(!b)break;b.click();}});
   await p.waitForTimeout(60);await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));const res=(await p.evaluate(CHECK)).map(x=>'interact '+x);if(errs.length){res.push('JS '+errs.join('|'));errs.length=0;}
   const allDone=await p.evaluate(()=>document.querySelector('.tile.hl .v')?.textContent);if(!['onepager','qbr','battle','kitchen'].includes(s)&&allDone!=='Every step is done')res.push('interact all-done tile missing: '+allDone);
   for(const r of res){const key=r.replace(/\d+>\d+/,'').replace(/ [\d.]+$/,'');(issues[key]=issues[key]||[]).push(`${s}@${w}:interact`);}}
  await p.close();console.error('width',w,'done',((Date.now()-t0)/1000|0)+'s');}
 await b.close();
 const keys=Object.keys(issues).sort((a,b)=>issues[b].length-issues[a].length);
 let txt=`checked ${n} renders, ${V.length} variants x ${SCEN.length} scenarios x ${WIDTHS.length} widths (+ tab-by-tab + interactions)\n${keys.length} issue kinds\n`;
 for(const k of keys)txt+=`\n[${issues[k].length}] ${k}\n   e.g. ${[...new Set(issues[k])].slice(0,6).join(', ')}`;
 fs.writeFileSync(process.env.OUT||'matrix-out.txt',txt);console.log(txt.slice(0,6000));
})();
