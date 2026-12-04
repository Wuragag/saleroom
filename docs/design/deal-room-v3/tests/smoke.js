const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:860}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('file://'+__dirname+'/../concept.html');await p.waitForTimeout(300);
const post=async t=>{await p.evaluate(t=>postMessage({theme:t},'*'),t);await p.waitForTimeout(150);};
const r={};
// state persistence
await p.click('.box[aria-checked=false]');r.focusAfterBox=await p.evaluate(()=>document.activeElement.className+' '+document.activeElement.dataset.k);
await p.fill('#seats','60').catch(()=>{});await p.evaluate(()=>{const s=document.getElementById('seats');s.value=60;s.dispatchEvent(new Event('input',{bubbles:true}))});
await p.click('#accept');r.accepted=await p.evaluate(()=>[document.activeElement.id,document.getElementById('total').textContent,document.getElementById('seats').disabled]);
await post({bg:'dark'});r.afterTheme=await p.evaluate(()=>[document.querySelectorAll('.box[aria-checked=true]').length,document.getElementById('total').textContent,!!document.getElementById('accept'),document.getElementById('tInv').textContent]);
await p.evaluate(()=>{const s=document.getElementById('seats');s.dispatchEvent(new Event('input',{bubbles:true}))});
// invalid message
await post({scenario:'__proto__',accent:'red;x',bg:'nope',font:{}});r.invalid=await p.evaluate(()=>document.querySelector('h1').textContent.slice(0,30));
// ask
await p.keyboard.press('/');await p.waitForTimeout(50);r.askOpen=await p.evaluate(()=>[document.getElementById('panel').classList.contains('open'),document.activeElement.id]);
await p.fill('#askq','<img src=x onerror=alert(1)>');await p.keyboard.press('Enter');r.esc=await p.evaluate(()=>document.getElementById('ans').innerHTML.slice(0,80));
await p.keyboard.press('Escape');r.afterEsc=await p.evaluate(()=>document.activeElement.className);
// tabs
await post({layout:'tabs',bg:'white'});await p.evaluate(()=>scrollTo(0,0));
await p.click('.tile.hl .btn');await p.waitForTimeout(300);r.tabPlan=await p.evaluate(()=>[document.querySelector('section.sec.cur')?.id,document.activeElement.id,document.querySelector('#nav a[aria-current]')?.dataset.s]);
await p.click('#act .btn.p');await p.waitForTimeout(300);r.tabMsg=await p.evaluate(()=>[document.querySelector('section.sec.cur')?.id]);
// scenarios
for(const sc of ['proposal','map','recap','onboarding','qbr','battle','onepager','kitchen','stress']){await post({scenario:sc,layout:'scroll'});r['qa_'+sc]=await p.evaluate(()=>[...document.querySelectorAll('#sugg button')].map(b=>b.textContent).join(' | ')+' || msg='+document.querySelector('#act .btn.p').getAttribute('href')+' next='+(document.querySelector('#nextbar .btn.p')?.getAttribute('href')));}
// gate
await post({scenario:'proposal',gate:'email'});r.gate=await p.evaluate(()=>[document.querySelector('main').inert,document.activeElement.id]);
await p.click('.gate .btn.p');r.gateEmpty=await p.evaluate(()=>document.body.classList.contains('gated'));
await p.fill('#ge','a@b.co');await p.click('.gate .btn.p');r.gateOk=await p.evaluate(()=>[document.body.classList.contains('gated'),document.querySelector('main').inert]);
// embed + form
await post({scenario:'kitchen'});await p.click('[data-embed]');r.emb=await p.evaluate(()=>document.activeElement.className);await p.click('[data-embed-fac]');r.fac=await p.evaluate(()=>document.activeElement.tagName);
await p.evaluate(()=>document.querySelector('[data-form]').requestSubmit());r.form=await p.evaluate(()=>document.activeElement.className);
await post({bg:'cream'});r.persist=await p.evaluate(()=>[document.querySelectorAll('.embed.loaded').length,document.querySelector('.ok').hidden]);
console.log(JSON.stringify(r,null,1));console.log('ERRS',errs);await b.close();})();
