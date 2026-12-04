// Hover, cursor and focus-ring audit for every interactive element.
const { chromium } = require('playwright');const fs=require('fs');
const url='file://'+__dirname+'/../concept.html';
const SC=(process.env.SC||'proposal,kitchen,onboarding,stress,qbr').split(',');
const TH={base:{},dark:{bg:'dark',accent:'#7c3aed'},navy:{bg:'navy'},cover:{cover:'standard',bg:'cream',accent:'#1c1917'},overlay:{cover:'overlay'},yellow:{accent:'#ffff00'},left:{place:'left'},tabs:{layout:'tabs'}};
const SNAP=`(e)=>{const g=x=>{if(!x)return '';const c=getComputedStyle(x);return [c.backgroundColor,c.color,c.borderTopColor,c.textDecorationLine,c.textDecorationThickness,c.opacity,c.boxShadow,c.outlineStyle,c.backgroundImage].join('|');};return g(e)+'#'+g(e.querySelector('.play'))+'#'+[...e.querySelectorAll('kbd,span')].slice(0,2).map(g).join('#');}`;
(async()=>{const b=await chromium.launch();const issues={};const add=(k,v)=>(issues[k]=issues[k]||new Set()).add(v);let n=0;
 for(const [tn,th] of Object.entries(TH))for(const s of SC){const p=await b.newPage({viewport:{width:1280,height:860}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(url,{waitUntil:'networkidle'});await p.evaluate(t=>postMessage({theme:t},'*'),{scenario:s,...th});await p.waitForTimeout(300);await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
  const ids=await p.evaluate(()=>{let i=0;const out=[];for(const e of document.querySelectorAll('a[href],button,input,select,textarea')){const r=e.getBoundingClientRect();const cs=getComputedStyle(e);if(!r.width||!r.height||cs.visibility==='hidden'||e.closest('[hidden]')||e.closest('.panel:not(.open)')||e.closest('.nextbar')||e.matches('.skip')||e.closest('.gate')&&!document.body.classList.contains('gated'))continue;if(e.closest('section.sec')&&getComputedStyle(e.closest('section.sec')).display==='none')continue;e.dataset.hid=++i;out.push(i);}return out;});
  for(const id of ids){const sel=`[data-hid="${id}"]`;const el=p.locator(sel);
   try{await el.scrollIntoViewIfNeeded({timeout:1000});}catch{continue}
   await p.mouse.move(2,430);await p.waitForTimeout(30);
   const info=await p.$eval(sel,e=>{const nm=e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\s+/).join('.'):'')+' "'+(e.textContent||e.getAttribute('aria-label')||e.placeholder||'').trim().slice(0,22)+'"';const r=e.getBoundingClientRect();const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {pressed:e.getAttribute('aria-pressed')==='true',hasText:!!(e.textContent||'').trim()||['INPUT','TEXTAREA'].includes(e.tagName),nm,cursor:getComputedStyle(e).cursor,tag:e.tagName,type:e.type||'',covered:!(top===e||e.contains(top)),x:r.left+r.width/2,y:r.top+r.height/2,dis:e.disabled};});
   if(info.dis)continue;
   const before=await p.$eval(sel,eval(SNAP));
   await p.mouse.move(info.x,info.y);await p.waitForTimeout(220);
   const after=await p.$eval(sel,eval(SNAP));
   const textual=['text','email','tel','password','textarea',''].includes(info.type)&&['INPUT','TEXTAREA'].includes(info.tag);
   if(info.covered)add('covered by another element',info.nm+' @'+s+'/'+tn);
   if(before===after&&info.type!=='checkbox'&&info.type!=='range'&&!info.pressed)add('no hover change',info.nm+' @'+s+'/'+tn);
   if(!textual&&info.tag!=='SELECT'&&info.type!=='range'&&info.cursor!=='pointer')add('cursor not pointer',info.nm+' ('+info.cursor+') @'+s+'/'+tn);
   // contrast while hovered
   const cr=await p.$eval(sel,e=>{const P=c=>{if(c.startsWith('color(')){const m=c.match(/[\d.]+/g).map(Number);return [m[0]*255,m[1]*255,m[2]*255,m[3]];}return c.match(/[\d.]+/g).map(Number)};const L=c=>{const v=c.slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
     const hero=getComputedStyle(document.documentElement).getPropertyValue('--hero').trim();const hx=[1,3,5].map(i=>parseInt(hero.slice(i,i+2),16));
     let bg=null;for(let n=e;n;n=n.parentElement){const cs=getComputedStyle(n);if(cs.backgroundImage!=='none'&&!n.matches('input[type=range]'))return null;const c=P(cs.backgroundColor);if(c&&(c[3]===undefined||c[3]>0.9)){bg=c;break;}if(n.matches('.bar')&&document.body.classList.contains('dark-top')&&!n.classList.contains('solid')){if(document.body.classList.contains('hero-overlay'))return null;bg=hx;break;}if(n.matches('.hero')&&!document.body.classList.contains('hero-cover')){if(document.body.classList.contains('hero-overlay'))return null;bg=hx;break;}}
     if(!bg)bg=[255,255,255];const t=e.querySelector('.play')&&e.matches('.embed')?null:e;if(!t)return null;const fg=P(getComputedStyle(t).color);if(fg[3]!==undefined&&fg[3]<1)return null;return (Math.max(L(fg),L(bg))+.05)/(Math.min(L(fg),L(bg))+.05);});
   if(cr!==null&&cr<4.5&&info.hasText)add('hover contrast < 4.5',info.nm+' '+cr.toFixed(2)+' @'+s+'/'+tn);
   n++;}
  // keyboard focus ring on first 40 tab stops
  await p.mouse.move(2,2);await p.evaluate(()=>{scrollTo(0,0);document.activeElement&&document.activeElement.blur();});
  for(let i=0;i<40;i++){await p.keyboard.press('Tab');const f=await p.evaluate(()=>{const e=document.activeElement;if(!e||e===document.body)return null;const c=getComputedStyle(e);const nm=e.tagName.toLowerCase()+'.'+(typeof e.className==='string'?e.className.trim().split(/\s+/).join('.'):'')+' "'+(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,20)+'"';
    const ring=c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>=2;return {nm,ring,oc:c.outlineColor,vis:e.getBoundingClientRect().width>0};});
   if(!f)break;if(f.vis&&!f.ring)add('no focus ring',f.nm+' @'+s+'/'+tn);}
  if(errs.length)add('JS',errs.join('|')+' @'+s+'/'+tn);
  await p.close();}
 await b.close();let txt=`hover-tested ${n} element states\n`;for(const k in issues){txt+=`\n[${issues[k].size}] ${k}\n  `+[...issues[k]].slice(0,14).join('\n  ');}fs.writeFileSync('hover-out.txt',txt);console.log(txt);})();
