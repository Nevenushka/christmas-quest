import {QUESTIONS} from './questions.js';
import {GIFTS,giftSVG} from './gifts.js';
import {firebaseConfig} from './firebase-config.js';
const $=s=>document.querySelector(s), app=$('#app'), gift=$('#gift').innerHTML;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cats=[...new Set(QUESTIONS.map(q=>q.category))];
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){let j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const rand=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
const boxid=i=>String(i+1).padStart(2,'0');
let sdk,db,auth,session,code,ticket,bank=QUESTIONS,unsub=[],sound=false,mode='home',busy=false,boxes=[],demo=false,demoPrize=[],demoQ=null,active=true;
const stop=()=>{unsub.forEach(f=>f());unsub=[]};
const status=t=>{let el=$('#status');if(el)el.textContent=t};
const render=(html)=>{app.innerHTML=html;window.scrollTo({top:0,behavior:'instant'})};
const fail=e=>{console.error(e);status(e.code==='permission-denied'?'Достъпът е отказан. Провери кода, сесията и настройките.':e.message||'Възникна грешка. Опитай пак.')};
function tone(){if(!sound)return;try{const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.type='sine';o.frequency.setValueAtTime(523,a.currentTime);o.frequency.setValueAtTime(784,a.currentTime+.12);g.gain.setValueAtTime(.055,a.currentTime);g.gain.exponentialRampToValueAtTime(.001,a.currentTime+.35);o.start();o.stop(a.currentTime+.38);o.onended=()=>a.close()}catch{}}
$('#sound').onclick=()=>{sound=!sound;$('#sound').textContent='♬ Звук: '+(sound?'вкл.':'изкл.');tone()};
for(let i=0;i<32;i++){const f=document.createElement('span');f.className='flake';f.textContent=i%3?'·':'✦';f.style.cssText=`left:${(i*137)%100}%;font-size:${8+i%6*2}px;animation-duration:${8+i%10}s;animation-delay:-${i%13}s`;$('#snow').append(f)}
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;for(let i=0;i<45;i++){let p=document.createElement('i');p.className='confetti';p.style.cssText=`left:50%;top:40%;background:${['#e98ba1','#efd49a','#a7d8bd','#baa8ed'][i%4]};--dx:${Math.random()*800-400}px;--dy:${Math.random()*600-200}px`;document.body.append(p);setTimeout(()=>p.remove(),1900)}}
const panel=(html,cls='')=>`<section class="panel ${cls}">${html}</section>`;
const doc=(...p)=>sdk.doc(db,...p), col=(...p)=>sdk.collection(db,...p);
const td=()=>doc('sessions',session,'tickets',code);
async function init(){if(!firebaseConfig)return home();try{let [a,b,c]=await Promise.all(['app','auth','firestore'].map(m=>import('https://www.gstatic.com/firebasejs/10.14.1/firebase-'+m+'.js')));sdk={...a,...b,...c};db=sdk.getFirestore(sdk.initializeApp(firebaseConfig));auth=sdk.getAuth();await auth.authStateReady();if(!auth.currentUser)await sdk.signInAnonymously(auth);await home()}catch(e){render(panel('<h2>Неуспешна връзка с Firebase</h2><p id="status"></p><button id="demo">Отвори локална демонстрация</button>','narrow'));fail(e);$('#demo').onclick=startDemo}}
async function home(){stop();mode='home';demo=false;let ss=[];if(db){try{if(!auth.currentUser)await sdk.signInAnonymously(auth);let s=await sdk.getDocs(col('sessions'));ss=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.created||0)-(a.created||0))}catch(e){console.error(e)}}render(panel(`<div class="hero">${gift}</div><div class="eyebrow">Един въпрос · Един подарък</div><h1>Отключи своя<br>коледен подарък.</h1><p>Отговори на въпрос, избери мистериозна кутия и открий своя малък дигитален приятел.</p>${db?'<form id="enter"><label for="session">Избери клас</label><select id="session" required>'+ss.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.label)+(s.active?'':' (затворена)')+'</option>').join('')+'</select><label for="code">Индивидуален код</label><input id="code" placeholder="Код от учителя" autocomplete="off" required maxlength="32"><button class="wide" '+(!ss.length?'disabled':'')+'>Влез в играта →</button></form>':'<div class="notice">Демонстрационен режим: няма свързана обща база. Изборът не се синхронизира между устройства.</div>'}<button class="ghost wide" id="demo">Пробвай играта (демо)</button><p class="status" id="status"></p>`,'center narrow'));$('#demo').onclick=startDemo;if($('#enter'))$('#enter').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;try{session=$('#session').value;code=$('#code').value.trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(code))throw Error('Кодът трябва да е от 32 знака.');let s=await sdk.getDoc(td());if(!s.exists())throw Error('Невалиден код за този клас.');ticket=s.data();await sdk.setDoc(doc('sessions',session,'links',auth.currentUser.uid),{code});if(ticket.box)await reveal(false);else if(ticket.passed)board();else quiz()}catch(e){fail(e)}finally{busy=false}}}
function startDemo(){stop();demo=true;demoQ=shuffle(QUESTIONS)[0];ticket={question:{text:demoQ.text,category:demoQ.category,options:demoQ.options,hint:demoQ.hint},name:'',passed:false,box:''};boxes=Array.from({length:26},(_,i)=>({id:boxid(i),claimed:false}));demoPrize=shuffle(Array.from({length:26},(_,i)=>i));quiz()}
function quiz(){mode='quiz';let q=ticket.question;render(panel(`<div class="eyebrow">Стъпка 1 от 2 · ${esc(q.category)}</div><h2>${esc(q.text)}</h2><label for="name">Твоето малко име или прякор (за картичката)</label><input id="name" maxlength="40" placeholder="Например Алекс" value="${esc(ticket.name)}"><div style="margin-top:20px">${q.options.map((o,i)=>`<button class="choice" data-answer="${i}"><span class="letter">${'ABCD'[i]}</span>${esc(o)}</button>`).join('')}</div><p id="status" class="status"></p><button class="ghost" id="back">Назад</button>`,'narrow'));$('#back').onclick=home;document.querySelectorAll('[data-answer]').forEach(b=>b.onclick=async()=>{if(busy)return;let name=$('#name').value.trim(),a=Number(b.dataset.answer);if(!name){status('Въведи име или прякор.');return}busy=true;try{if(demo){if(a!==demoQ.correct)throw {code:'permission-denied'};ticket.passed=true;ticket.name=name}else{await sdk.updateDoc(td(),{passed:true,answer:a,name});ticket=(await sdk.getDoc(td())).data()}tone();confetti();board()}catch(e){if(e.code==='permission-denied')status('Опитай отново! Подсказка: '+q.hint+' (Ако не се получава, провери дали сесията е активна.)');else fail(e)}finally{busy=false}})}
function board(){stop();mode='board';active=demo;render(panel('<div class="row"><div><div class="eyebrow">Стъпка 2 от 2</div><h2>Избери своята кутия</h2></div><button id="back" class="ghost">Изход</button></div><p>Браво, '+esc(ticket.name)+'! Твоят подарък те очаква.</p><div class="row muted"><span id="count"></span><span>26 подаръка</span></div><div class="bar"><span id="progress"></span></div><div class="grid" id="boxes"></div><p class="status" id="status"></p>'));$('#back').onclick=home;if(demo)drawBoxes();else{unsub.push(sdk.onSnapshot(col('sessions',session,'boxes'),s=>{boxes=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.id.localeCompare(b.id));if(mode==='board')drawBoxes()},fail));unsub.push(sdk.onSnapshot(td(),s=>{if(s.exists()&&s.data().box&&mode==='board'&&!busy){ticket=s.data();reveal(false).catch(fail)}},fail));unsub.push(sdk.onSnapshot(doc('sessions',session),s=>{if(mode==='board'){active=!!s.data()?.active;drawBoxes();status(active?'':'Томболата в момента е спряна.')}},fail))}}
function drawBoxes(){let n=boxes.filter(b=>b.claimed).length;$('#count').textContent=n+' отворени · '+(26-n)+' свободни';$('#progress').style.width=n/26*100+'%';$('#boxes').innerHTML=boxes.map((b,i)=>`<button class="box ${b.claimed?'taken':''}" style="--wrap:${['#ae566d','#6ea89f','#b99357','#8393ba'][i%4]};--lid:${['#e7869c','#97cdc2','#e1b877','#a7b8e3'][i%4]}" data-box="${b.id}" ${b.claimed||!active?'disabled':''} aria-label="Кутия ${b.id}${b.claimed?', заета':''}">${gift}<small>${b.id} ${b.claimed?'✓':''}</small></button>`).join('');document.querySelectorAll('[data-box]').forEach(b=>b.onclick=()=>claim(b.dataset.box))}
async function claim(id){if(busy)return;busy=true;status('Разопаковаме…');try{if(demo){ticket.box=id;boxes.find(b=>b.id===id).claimed=true}else{await sdk.runTransaction(db,async tx=>{let br=doc('sessions',session,'boxes',id),tr=td(),t=await tx.get(tr),b=await tx.get(br),s=await tx.get(doc('sessions',session));if(t.data().box)return;if(!s.data().active)throw Error('Томболата е спряна.');if(!t.data().passed)throw Error('Първо отговори на въпроса.');if(b.data().claimed)throw Error('Някой избра тази кутия преди теб. Избери друга!');tx.update(br,{claimed:true,uid:auth.currentUser.uid});tx.update(tr,{box:id})});ticket=(await sdk.getDoc(td())).data()}await reveal(true)}catch(e){fail(e)}finally{busy=false}}
async function reveal(festive){let i=demo?demoPrize[Number(ticket.box)-1]:(await sdk.getDoc(doc('sessions',session,'prizes',ticket.box))).data().index;stop();mode='gift';let g=GIFTS[i];render(panel(`<div class="eyebrow">Твоят подарък · Кутия ${esc(ticket.box)}</div><h2>Честито, ${esc(ticket.name)}!</h2><div class="giftcard">${giftSVG(i,ticket.name)}</div><p>${esc(g.wish)}</p><div class="download"><button id="svg">↓ Анимиран SVG</button><button id="png" class="ghost">↓ PNG картичка</button></div><p class="muted">SVG анимацията работи при отваряне в съвместим браузър. Запази кода, за да изтеглиш подаръка повторно.</p><p id="status" class="status"></p><button id="back" class="ghost">Към началото</button>`,'center narrow'));if(festive){tone();confetti()}$('#back').onclick=home;$('#svg').onclick=()=>download(new Blob([giftSVG(i,ticket.name)],{type:'image/svg+xml'}),'little-friend-'+boxid(i)+'.svg');$('#png').onclick=()=>{let img=new Image(),url=URL.createObjectURL(new Blob([giftSVG(i,ticket.name,false)],{type:'image/svg+xml'}));img.onload=()=>{let c=document.createElement('canvas');c.width=800;c.height=1000;c.getContext('2d').drawImage(img,0,0);URL.revokeObjectURL(url);c.toBlob(b=>download(b,'little-friend-'+boxid(i)+'.png'),'image/png')};img.onerror=()=>{URL.revokeObjectURL(url);status('Неуспешно създаване на PNG. Изтегли SVG.')};img.src=url}}
function download(blob,name){let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
$('#teacher').onclick=async()=>{stop();mode='admin';if(!db){render(panel('<h2>Учителски панел</h2><p>Защитеният панел изисква Firebase. В момента сайтът е в демонстрационен режим.</p><button id="back">Назад</button>','narrow'));$('#back').onclick=home;return}try{if(auth.currentUser&&!auth.currentUser.isAnonymous&&(await sdk.getDoc(doc('admins',auth.currentUser.uid))).exists())return admin();}catch(e){console.error(e)}render(panel('<h2>Вход за учител</h2><form id="login"><label>Имейл</label><input id="email" type="email" required autocomplete="username"><label>Парола</label><input id="pass" type="password" required autocomplete="current-password"><button class="wide">Вход</button></form><p id="status" class="status"></p><button id="back" class="ghost">Назад</button>','narrow'));$('#back').onclick=home;$('#login').onsubmit=async e=>{e.preventDefault();try{await sdk.signInWithEmailAndPassword(auth,$('#email').value,$('#pass').value);if(!(await sdk.getDoc(doc('admins',auth.currentUser.uid))).exists()){await sdk.signOut(auth);await sdk.signInAnonymously(auth);throw Error('Този акаунт няма учителски права.')}await admin()}catch(e){fail(e)}}};
async function admin(){stop();mode='admin';let b=await sdk.getDoc(doc('settings','bank'));bank=b.exists()?b.data().questions:QUESTIONS;let ss=(await sdk.getDocs(col('sessions'))).docs.map(d=>({id:d.id,...d.data()}));render(panel(`<div class="row"><h2>Учителски панел</h2><button class="ghost" id="logout">Изход от акаунта</button></div><div class="admin-grid"><section class="sub"><h3>Нова сесия</h3><label>Клас</label><input id="label" placeholder="11А – Коледа" maxlength="60"><div class="checklist">${cats.map(c=>'<label><input type="checkbox" checked value="'+esc(c)+'">'+esc(c)+'</label>').join('')}</div><p class="muted">26 различни въпроса и подаръка. Кодовете са лични. Не ги публикувай общодостъпно.</p><button id="create">Създай сесия (26)</button></section><section class="sub"><h3>Банка с въпроси · ${bank.length}</h3><label>Избери въпрос</label><select id="qid">${bank.map((q,i)=>'<option value="'+i+'">'+esc(q.text)+'</option>').join('')}</select><label>Редакция във формат JSON</label><textarea id="qedit"></textarea><div class="row"><button id="saveq">Запази въпрос</button><button id="addq" class="ghost">Добави</button></div><p class="muted">Промените се прилагат към нови сесии.</p></section></div><h3>Сесии</h3><div id="sessions">${ss.map(s=>`<div class="row notice"><span><strong>${esc(s.label)}</strong> · ${s.active?'активна':'спряна'}</span><button class="ghost" data-view="${s.id}">Резултати / кодове</button><button class="ghost" data-toggle="${s.id}" data-active="${s.active}">${s.active?'Спри':'Активирай'}</button></div>`).join('')||'Все още няма сесии.'}</div><p id="status" class="status"></p><div id="results"></div>`));$('#logout').onclick=async()=>{await sdk.signOut(auth);await sdk.signInAnonymously(auth);home()};let fill=()=>$('#qedit').value=JSON.stringify(bank[Number($('#qid').value)],null,2);fill();$('#qid').onchange=fill;$('#addq').onclick=()=>{$('#qid').selectedIndex=-1;$('#qedit').value=JSON.stringify({id:rand(),category:cats[0],text:'',options:['','','',''],correct:0,hint:''},null,2)};$('#saveq').onclick=async()=>{try{let q=JSON.parse($('#qedit').value);if(!cats.includes(q.category)||typeof q.id!=='string'||typeof q.text!=='string'||!q.text.trim()||!Array.isArray(q.options)||q.options.length!==4||q.options.some(x=>typeof x!=='string'||!x.trim())||!Number.isInteger(q.correct)||q.correct<0||q.correct>3||typeof q.hint!=='string'||!q.hint.trim())throw Error('Невалиден въпрос. Необходими са четири отговора, correct от 0 до 3 и подсказка.');let idx=$('#qid').selectedIndex;let next=[...bank];if(idx<0)next.push(q);else next[idx]=q;if(new Set(next.map(q=>q.id)).size!==next.length)throw Error('ID трябва да е уникално.');await sdk.setDoc(doc('settings','bank'),{questions:next});await admin();status('Въпросът е запазен.')}catch(e){fail(e)}};$('#create').onclick=createSession;document.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=async()=>{try{await sdk.updateDoc(doc('sessions',b.dataset.toggle),{active:b.dataset.active!=='true'});await admin()}catch(e){fail(e)}});document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>results(b.dataset.view))}
async function createSession(){if(busy)return;busy=true;try{let label=$('#label').value.trim(),sel=[...document.querySelectorAll('.checklist input:checked')].map(x=>x.value),q=shuffle(bank.filter(x=>sel.includes(x.category)));if(!label||q.length<26)throw Error('Въведи име и избери категории с поне 26 въпроса.');let sid=rand(),batch=sdk.writeBatch(db),prizes=shuffle(Array.from({length:26},(_,i)=>i));batch.set(doc('sessions',sid),{label,active:true,created:Date.now()});for(let i=0;i<26;i++){let c=rand(),b=boxid(i),{text,category,options,hint,correct}=q[i];batch.set(doc('sessions',sid,'tickets',c),{slot:i+1,name:'',question:{text,category,options,hint},passed:false,box:''});batch.set(doc('sessions',sid,'answers',c),{correct});batch.set(doc('sessions',sid,'boxes',b),{claimed:false,uid:''});batch.set(doc('sessions',sid,'prizes',b),{index:prizes[i]})}await batch.commit();await admin();await results(sid);status('Сесията е създадена. Изтегли личните кодове.')}catch(e){fail(e)}finally{busy=false}}
async function results(sid){try{unsub.forEach(f=>f());unsub=[];let ref=col('sessions',sid,'tickets');unsub.push(sdk.onSnapshot(ref,s=>{if(mode!=='admin')return;let rows=s.docs.map(d=>({code:d.id,...d.data()})).sort((a,b)=>a.slot-b.slot);$('#results').innerHTML='<div class="row"><h3>Резултати · '+rows.filter(r=>r.box).length+'/26 подаръка</h3><button id="codes">Изтегли кодове (CSV)</button></div><div style="overflow:auto"><table><thead><tr><th>№</th><th>Име</th><th>Въпрос</th><th>Кутия</th><th>Личен код</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+r.slot+'</td><td>'+esc(r.name||'—')+'</td><td>'+(r.passed?'✓':'—')+'</td><td>'+esc(r.box||'—')+'</td><td><code>'+esc(r.code)+'</code></td></tr>').join('')+'</tbody></table></div>';$('#codes').onclick=()=>download(new Blob(['\ufeff№;Код\n'+rows.map(r=>r.slot+';'+r.code).join('\n')],{type:'text/csv;charset=utf-8'}),'private-codes.csv')},fail))}catch(e){fail(e)}}
init();

/* Teacher gallery: preview only, no session/ticket/box writes. */
const originalAdmin = admin;
admin = async function () {
  await originalAdmin();
  if (mode !== 'admin' || !$('#logout')) return;
  const button = document.createElement('button');
  button.className = 'ghost';
  button.textContent = '✦ Галерия с подаръци (26)';
  button.onclick = teacherGallery;
  $('#logout').before(button);
};
async function teacherGallery() {
  try {
    if (!auth.currentUser || auth.currentUser.isAnonymous ||
        !(await sdk.getDoc(doc('admins', auth.currentUser.uid))).exists())
      throw Error('Необходими са учителски права.');
    if (mode !== 'admin') return;
    stop();
    mode = 'gallery';
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cards = GIFTS.map((g,i) => {
      const svg = giftSVG(i,'',animate)
        .replace('id="bg"', 'id="gallery-bg-'+i+'"')
        .replace('url(#bg)', 'url(#gallery-bg-'+i+')')
        .replace('width="800" height="1000"', 'width="800" height="1000" style="display:block;width:100%;height:auto;border-radius:12px"');
      return '<article class="sub" style="padding:12px;min-width:0"><div role="img" aria-label="'+esc(g.name)+'">'+svg+'</div><h3 style="margin:12px 0 4px">'+esc(g.name)+'</h3><div class="row" style="justify-content:flex-start;gap:6px"><button class="ghost" data-gallery-svg="'+i+'">↓ SVG</button><button class="ghost" data-gallery-png="'+i+'">↓ PNG</button></div></article>';
    }).join('');
    render(panel('<div class="row"><h2>Галерия с подаръци · '+GIFTS.length+'</h2><button class="ghost" id="galleryback">← Учителски панел</button></div><p>Разгледай анимираните картички и ги изтегли. Прегледът не заема кутии и не използва ученически кодове.</p><p id="status" class="status" role="status"></p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:14px">'+cards+'</div>'));
    $('#galleryback').onclick = () => admin().catch(fail);
    document.querySelectorAll('[data-gallery-svg]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.gallerySvg);
      download(new Blob([giftSVG(i,'')],{type:'image/svg+xml'}),'little-friend-'+boxid(i)+'.svg');
    });
    document.querySelectorAll('[data-gallery-png]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.galleryPng);
      const img = new Image();
      const url = URL.createObjectURL(new Blob([giftSVG(i,'',false)],{type:'image/svg+xml'}));
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width=800; c.height=1000;
          c.getContext('2d').drawImage(img,0,0);
          c.toBlob(blob => {
            if(blob) download(blob,'little-friend-'+boxid(i)+'.png');
            else status('Неуспешно създаване на PNG. Изтегли SVG.');
          },'image/png');
        } catch(e) { fail(e); }
        finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); status('Неуспешно създаване на PNG. Изтегли SVG.'); };
      img.src = url;
    });
  } catch(e) { fail(e); }
}


/* Character exports and shared party room. No changes to claims or tickets. */
function characterSVG(i,animated=true){
  const docSVG=new DOMParser().parseFromString(giftSVG(i,'',animated),'image/svg+xml');
  const root=docSVG.documentElement;
  const stage=[...root.children].find(n=>n.localName==='g'&&n.hasAttribute('font-family'));
  const figures=[...stage.children].filter(n=>n.localName==='g');
  const stars=[...root.children].filter(n=>n.localName==='g'&&n.hasAttribute('opacity')).filter((_,j)=>j%4===0);
  const ser=new XMLSerializer();
  return '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 400 400"><title>'+esc(GIFTS[i].name)+'</title><g transform="translate(0 10)">'+[...stars,...figures].map(n=>ser.serializeToString(n)).join('')+'</g></svg>';
}
async function rasterSVG(svg,w,h,filename,outline=false){
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const img=new Image();
    await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error('Неуспешно зареждане на SVG.'));img.src=url});
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d');
    if(outline){
      const inset=10,s=w-2*inset;
      for(let j=0;j<20;j++){const a=j*Math.PI/10;ctx.drawImage(img,inset+5*Math.cos(a),inset+5*Math.sin(a),s,s)}
      ctx.globalCompositeOperation='source-in';ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';ctx.drawImage(img,inset,inset,s,s);
    }else ctx.drawImage(img,0,0,w,h);
    const blob=await new Promise(ok=>c.toBlob(ok,'image/png'));
    if(!blob)throw Error('PNG не можа да бъде създаден.');
    download(blob,filename);
  }finally{URL.revokeObjectURL(url)}
}
const saveHero=i=>download(new Blob([characterSVG(i)],{type:'image/svg+xml;charset=utf-8'}),'little-friend-'+boxid(i)+'.svg');
const saveSticker=i=>rasterSVG(characterSVG(i,false),512,512,'sticker-'+boxid(i)+'.png',true).catch(fail);
function makeStickerButton(i){
 const b=document.createElement('button');b.className='ghost';b.textContent='↓ Стикер за Viber (PNG)';b.onclick=()=>saveSticker(i);return b;
}
const oldRevealForParty=reveal;
reveal=async function(festive){
  await oldRevealForParty(festive);
  if(mode!=='gift')return;
  const i=demo?demoPrize[Number(ticket.box)-1]:(await sdk.getDoc(doc('sessions',session,'prizes',ticket.box))).data().index;
  if(mode!=='gift')return;
  $('#svg').textContent='↓ Анимиран герой (SVG)';$('#svg').onclick=()=>saveHero(i);
  $('#png').textContent='↓ Цяла картичка (PNG)';
  $('#png').after(makeStickerButton(i));
  const party=document.createElement('button');party.className='wide';party.textContent='🎉 Влез в коледната парти стая';
  party.onclick=async()=>{try{const label=demo?'Демо':(await sdk.getDoc(doc('sessions',session))).data().label;partyRoom(session,label,()=>reveal(false),demo?[i]:null)}catch(e){fail(e)}};
  $('#back').before(party);
  const note=app.querySelector('.download + p');
  if(note)note.textContent='SVG е само анимираният герой с прозрачен фон. PNG стикерът е 512 × 512 — добави го във Viber през „Създаване на стикер“. Запази личния код за повторно изтегляне.';
};
const oldGalleryForParty=teacherGallery;
teacherGallery=async function(){
 await oldGalleryForParty();
 if(mode!=='gallery')return;
 document.querySelectorAll('[data-gallery-svg]').forEach(b=>{const i=Number(b.dataset.gallerySvg);b.textContent='↓ Герой SVG';b.onclick=()=>saveHero(i)});
 document.querySelectorAll('[data-gallery-png]').forEach(b=>{const i=Number(b.dataset.galleryPng);b.textContent='↓ Картичка PNG';b.after(makeStickerButton(i))});
};
const oldAdminForParty=admin;
admin=async function(){
 await oldAdminForParty();if(mode!=='admin')return;
 document.querySelectorAll('[data-view]').forEach(b=>{
   const sid=b.dataset.view,label=b.parentElement.querySelector('strong').textContent;
   const p=document.createElement('button');p.className='ghost';p.textContent='🎉 Парти стая';
   p.onclick=()=>partyRoom(sid,label,()=>admin(),null);b.after(p);
 });
};
/* A festive scene shared by the live room and the exported class photo. */
function partySVG(ids,label,animated=true){
 const sorted=[...new Set(ids)].sort((a,b)=>a-b), colors=['#ffd08d','#f69fbe','#8fe0cc','#a9befa','#ffe8b6'];
 const pulse=(j)=>animated?'<animate attributeName="opacity" values=".4;1;.4" dur="'+(1.7+j%5*.38)+'s" begin="-'+(j%7)*.21+'s" repeatCount="indefinite"/>':'';
 const star=(x,y,r,c)=>'<path d="M'+x+' '+(y-r)+' '+(x+r*.25)+' '+(y-r*.25)+' '+(x+r)+' '+y+' '+(x+r*.25)+' '+(y+r*.25)+' '+x+' '+(y+r)+' '+(x-r*.25)+' '+(y+r*.25)+' '+(x-r)+' '+y+' '+(x-r*.25)+' '+(y-r*.25)+'Z" fill="'+c+'"/>';
 const garland=Array.from({length:38},(_,j)=>{let x=35+j*30.5,y=90+Math.sin(j*.42)*10;return '<g><circle cx="'+x+'" cy="'+y+'" r="13" fill="#6ba68c"/><circle cx="'+(x-5)+'" cy="'+(y-5)+'" r="7" fill="#387a69"/><circle cx="'+(x+3)+'" cy="'+(y+12)+'" r="5" fill="'+colors[j%5]+'">'+pulse(j)+'</circle></g>'}).join('');
 const snow=Array.from({length:32},(_,j)=>'<circle cx="'+(53+j*47%294)+'" cy="'+(133+j*31%106)+'" r="'+(1.5+j%3)+'" fill="#eefaff" opacity=".8">'+pulse(j)+'</circle>').join('');
 const floor=Array.from({length:5},(_,r)=>Array.from({length:12},(_,c)=>'<rect x="'+(30+c*95)+'" y="'+(390+r*87)+'" width="93" height="85" rx="9" fill="'+colors[(r+c*3)%colors.length]+'" opacity="'+((r+c)%3===0?.12:.045)+'"/>').join('')).join('');
 const treeLights=Array.from({length:30},(_,j)=>{let y=167+j*6.8,w=(y-127)*.39,x=1008+Math.sin(j*2.7)*w;return '<g><circle cx="'+x+'" cy="'+y+'" r="9" fill="'+colors[j%5]+'" opacity=".22"/><circle cx="'+x+'" cy="'+y+'" r="'+(3+j%3)+'" fill="'+colors[j%5]+'">'+pulse(j)+'</circle></g>'}).join('');
 const wallStars=Array.from({length:26},(_,j)=>'<g opacity=".65">'+star(380+j*59%445,112+j*83%112,3+j%5,colors[j%5])+pulse(j)+'</g>').join('');
 const boxed=(x,y,w,h,c,r)=>'<g><rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="6" fill="'+c+'"/><rect x="'+(x-3)+'" y="'+y+'" width="'+(w+6)+'" height="'+Math.max(9,h*.2)+'" rx="4" fill="'+c+'" stroke="'+r+'" stroke-opacity=".5"/><path d="M'+(x+w/2)+' '+y+'v'+h+'M'+x+' '+(y+h*.35)+'h'+w+'" stroke="'+r+'" stroke-width="5"/><path d="M'+(x+w/2)+' '+y+'q-18-22-21-9 5 10 21 9q18-22 21-9-5 10-21 9" stroke="'+r+'" stroke-width="3" fill="none"/></g>';
 const chars=sorted.map((i,j)=>{
   const row=Math.floor(j/9),count=Math.min(9,sorted.length-row*9),col=j%9,x=600+(col-(count-1)/2)*119-75,y=358+row*137;
   return '<ellipse cx="'+(x+75)+'" cy="'+(y+120)+'" rx="48" ry="9" fill="#102535" opacity=".5"/>'+characterSVG(i,animated).replace('width="512" height="512"','x="'+x+'" y="'+y+'" width="150" height="150"')+'<text x="'+(x+75)+'" y="'+(y+132)+'" font-size="12" font-weight="700" fill="#fff6e6" text-anchor="middle" paint-order="stroke" stroke="#1b3444" stroke-width="3">'+esc(GIFTS[i].name)+'</text>';
 }).join('');
 const tree='<g><rect x="989" y="350" width="37" height="45" rx="8" fill="#b98f5f"/><path d="M1008 135 932 245H958L901 320H939L884 383H1132L1077 320H1115L1058 245H1084Z" fill="#287c67" stroke="#8ac4a2" stroke-opacity=".35" stroke-width="2"/><path d="M1008 135 932 245H958L901 320H939L884 383H1008Z" fill="#3c9c7d"/><path d="M963 229q40 23 90 2M938 297q70 32 141 0M913 357q97 36 190 0" fill="none" stroke="#f6d79a" stroke-width="5" stroke-dasharray="2 7" stroke-linecap="round"/>'+star(1008,125,24,'#ffe7a0')+treeLights+boxed(874,365,57,38,'#d66885','#ffd9ad')+boxed(1057,376,65,41,'#77c5b7','#ffe1a3')+boxed(946,386,48,30,'#a391da','#f7d8a1')+'</g>';
 const fireplace='<g><rect x="57" y="250" width="276" height="132" rx="13" fill="#b17167"/><path d="M67 269h256M67 295h256M67 321h256M67 347h256M67 373h256" stroke="#e4a494" stroke-width="2" opacity=".6"/><path d="M121 372v-58a74 74 0 0 1 148 0v58Z" fill="#27243c"/><ellipse cx="195" cy="359" rx="50" ry="17" fill="#f3a362" opacity=".35"/><path d="M166 353q-14-26 13-48-2 21 11 22 17-28 15-46 30 22 22 50 14-13 16-23 13 34-8 48-40 20-69-3Z" fill="#ffc16c">'+(animated?'<animate attributeName="opacity" values=".65;1;.8;1;.65" dur="1.8s" repeatCount="indefinite"/>':'')+'</path><path d="M183 355q-9-14 10-30 3 12 12 5 13 16 6 24Z" fill="#fff0ad"/><path d="M154 368l81-8m-73-9 70 17" stroke="#9c674c" stroke-width="9" stroke-linecap="round"/><rect x="47" y="240" width="296" height="16" rx="6" fill="#e1ae8d"/><g fill="#e8879d"><path d="M101 258h33v31q18 4 15 18-11 13-45 0Z"/><path d="M251 258h33v31q18 4 15 18-11 13-45 0Z"/></g><path d="M101 259h33m117 0h33" stroke="#fff1d2" stroke-width="9"/><rect x="45" y="381" width="300" height="12" rx="4" fill="#d2a27d"/></g>';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="850" viewBox="0 0 1200 850"><defs><linearGradient id="partywall" x2="0" y2="1"><stop stop-color="#173d4d"/><stop offset="1" stop-color="#315f61"/></linearGradient><linearGradient id="partyfloor" x2="0" y2="1"><stop stop-color="#654354"/><stop offset="1" stop-color="#26384a"/></linearGradient><radialGradient id="partyglow"><stop stop-color="#ffd59e" stop-opacity=".65"/><stop offset="1" stop-color="#ffd59e" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="850" rx="24" fill="url(#partywall)"/><rect x="17" y="17" width="1166" height="816" rx="18" fill="none" stroke="#ecc78e" stroke-width="2"/><circle cx="200" cy="300" r="218" fill="url(#partyglow)"/><circle cx="1008" cy="285" r="208" fill="url(#partyglow)"/><path d="M18 380H1182V832H18Z" fill="url(#partyfloor)"/>'+floor+'<ellipse cx="600" cy="589" rx="554" ry="224" fill="#fce8aa" opacity=".04" stroke="#eac59c" stroke-opacity=".2" stroke-width="3"/><g font-family="system-ui,sans-serif"><text x="600" y="54" font-size="31" fill="#ffe5a4" font-weight="800" text-anchor="middle">LITTLE DIGITAL FRIENDS · CHRISTMAS PARTY</text>'+garland+wallStars+'<rect x="43" y="120" width="310" height="130" rx="20" fill="#142d48" stroke="#c6e4dd" stroke-width="4"/>'+snow+'<path d="M198 120v130M43 185h310" stroke="#c6e4dd" stroke-width="4"/><path d="M48 225Q110 200 198 226T348 220V245H48Z" fill="#d4e6f4"/><path d="M43 122Q101 140 70 220L41 249m312-127q-58 18-27 98l29 29" fill="#df9caa" stroke="#f1c0c6" stroke-width="2"/>'+fireplace+'<g><path d="M600 104v27" stroke="#ffe6cb" stroke-width="3"/><circle cx="600" cy="169" r="42" fill="#afc7dc" stroke="#fff0df" stroke-width="3"/><path d="M560 169h80m-72-23h64m-64 46h64m-32-65v84m0-84q-59 42 0 84m0-84q59 42 0 84" fill="none" stroke="#fff3de" stroke-width="2"/><g fill="#fef0ce" opacity=".35"><path d="M573 132 470 110 540 170ZM627 132 730 110 660 170ZM570 181 459 226 565 205ZM630 181 741 226 635 205Z"/></g>'+star(647,136,9,'#fff2c4')+'</g>'+tree+'<rect x="376" y="237" width="448" height="87" rx="20" fill="#173541" stroke="#efd09a" stroke-width="1.5"/><rect x="384" y="245" width="432" height="71" rx="15" fill="none" stroke="#efd09a" stroke-opacity=".3"/><text x="600" y="274" font-size="24" font-weight="800" fill="#fff0d3" text-anchor="middle">'+esc(label)+'</text><text x="600" y="301" font-size="15" fill="#acdcd1" text-anchor="middle">'+sorted.length+' / 26 дигитални приятели · 2026</text>'+chars+'<text x="600" y="815" font-size="17" font-weight="700" fill="#f3d9a1" text-anchor="middle">✦ ВЕСЕЛА КОЛЕДА ✦</text></g></svg>';
}
/* Jingle Bells (J. Pierpont, 1857), original synthesized festive pop arrangement. */
function attachPartyMusic(){
  const b=document.createElement('button');b.className='ghost';b.type='button';b.textContent='♫ Музика: пусни';b.setAttribute('aria-pressed','false');
  $('#partyphoto').before(b);
  let audio=null,timer=null,playing=false,disposed=false,next=0,step=0,master=null,noise=null;
  const bpm=126,beat=60/bpm;
  /* 16-bar chorus; eighth-note subdivisions, 0 means no new note. */
  const bars=[
    [76,0,76,0,76,0,0,0],[76,0,76,0,76,0,0,0],
    [76,0,79,0,72,0,74,0],[76,0,0,0,0,0,0,0],
    [77,0,77,0,77,77,77,0],[77,0,76,0,76,76,76,0],
    [76,0,74,0,74,0,76,0],[74,0,0,0,79,0,0,0],
    [76,0,76,0,76,0,0,0],[76,0,76,0,76,0,0,0],
    [76,0,79,0,72,0,74,0],[76,0,0,0,0,0,0,0],
    [77,0,77,0,77,77,77,0],[77,0,76,0,76,76,76,0],
    [79,0,79,0,77,0,74,0],[72,0,0,0,0,0,0,0]
  ];
  const chords=[[48,52,55],[48,52,55],[48,52,55],[48,52,55],[53,57,60],[48,52,55],[50,54,57],[55,59,62],[48,52,55],[48,52,55],[48,52,55],[48,52,55],[53,57,60],[48,52,55],[55,59,62],[48,52,55]];
  const hz=n=>440*2**((n-69)/12);
  function pluck(note,when,level,duration,type='triangle',ratio=1){
    const osc=audio.createOscillator(),gain=audio.createGain();osc.type=type;osc.frequency.value=hz(note)*ratio;
    gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(level,when+.012);gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
    osc.connect(gain);gain.connect(master);osc.start(when);osc.stop(when+duration+.02);
  }
  function bell(note,when,level=.14,duration=.32){
    pluck(note,when,level,duration,'triangle');pluck(note,when,level*.27,duration*.72,'sine',2);pluck(note,when,level*.12,.21,'sine',3.01);
  }
  function kick(when){
    const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(130,when);o.frequency.exponentialRampToValueAtTime(52,when+.13);
    g.gain.setValueAtTime(.12,when);g.gain.exponentialRampToValueAtTime(.0001,when+.19);o.connect(g);g.connect(master);o.start(when);o.stop(when+.2);
  }
  function tick(when,clap=false){
    if(!noise)return;
    const s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();s.buffer=noise;f.type='highpass';f.frequency.value=clap?1400:6200;
    g.gain.setValueAtTime(clap?.045:.024,when);g.gain.exponentialRampToValueAtTime(.0001,when+(clap?.11:.055));s.connect(f);f.connect(g);g.connect(master);s.start(when);s.stop(when+(clap?.12:.065));
  }
  function schedule(){
    if(!playing||!audio)return;
    if(next<audio.currentTime)next=audio.currentTime+.04;
    while(next<audio.currentTime+.32){
      const ix=step%(bars.length*8),bar=Math.floor(ix/8),sub=ix%8,note=bars[bar][sub],chord=chords[bar];
      if(note)bell(note,next,.135,sub===4&&bars[bar][6]===0?.68:.33);
      // Soft disco-pop beat, bass movement and offbeat chord stabs.
      if(sub===0||sub===4)kick(next);
      if(sub===2||sub===6){kick(next);tick(next,true)}
      if(sub%2===1){
        tick(next);
        for(const n of chord)pluck(n+12,next,.033,.15,'triangle');
        if(sub===3||sub===7){pluck(88+(bar%3)*2,next,.028,.22,'sine',1);pluck(88+(bar%3)*2,next,.009,.15,'sine',1.52)}
      }
      if(sub%2===0)pluck(chord[0]-(sub===4?5:12),next,.10,.27,'triangle');
      if(sub===7&&(bar%4===3))bell(84,next,.055,.22);
      step++;next+=beat/2;
    }
  }
  function update(){b.textContent=playing?'♫ Музика: спри':'♫ Музика: пусни';b.setAttribute('aria-pressed',String(playing))}
  function halt(){
    playing=false;if(timer!==null){clearInterval(timer);timer=null}
    if(audio){const a=audio;audio=null;master=null;noise=null;a.close().catch(()=>{})}update();
  }
  async function begin(){
    if(disposed||playing)return;
    try{
      const ctx=new (window.AudioContext||window.webkitAudioContext)();audio=ctx;master=ctx.createGain();master.gain.value=.23;
      const compressor=ctx.createDynamicsCompressor();compressor.threshold.value=-16;compressor.ratio.value=3;master.connect(compressor);compressor.connect(ctx.destination);
      noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.15),ctx.sampleRate);const data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      await ctx.resume();
      if(disposed||audio!==ctx){ctx.close().catch(()=>{});return}
      if(ctx.state!=='running'){halt();return}
      playing=true;next=ctx.currentTime+.05;step=0;schedule();timer=setInterval(schedule,80);update();
    }catch{halt()}
  }
  b.onclick=()=>playing?halt():begin();
  unsub.push(()=>{disposed=true;halt()});
  begin();
}
let partyGeneration=0;
function partyRoom(sid,label,goBack,demoIds){
 stop();mode='party';const token=++partyGeneration;
 let ids=[],busyPhoto=false,revision=0;
 const current=()=>mode==='party'&&token===partyGeneration;
 render(panel('<div class="row"><div><div class="eyebrow">Christmas Party Room</div><h2>Коледно парти · '+esc(label)+'</h2></div><button class="ghost" id="partyback">← Назад</button></div><p>Всеки спечелен герой се появява тук автоматично. Снимката не включва ученически имена или лични кодове.</p><div class="row"><strong id="partycount">Зареждаме…</strong><button id="partyphoto" disabled>📸 Направи обща снимка</button></div><p id="status" class="status" role="status"></p><div id="partyscene" style="border-radius:16px;overflow:hidden;background:#1a3b46"></div>'));
 attachPartyMusic();
 const draw=()=>{if(!current())return;$('#partycount').textContent=ids.length+' от 26 героя';$('#partyphoto').disabled=busyPhoto||!ids.length;$('#partyscene').innerHTML=partySVG(ids,label,!matchMedia('(prefers-reduced-motion: reduce)').matches).replace('width="1200" height="850"','width="1200" height="850" style="width:100%;height:auto;display:block"')};
 $('#partyback').onclick=()=>{stop();partyGeneration++;Promise.resolve(goBack()).catch(fail)};
 $('#partyphoto').onclick=async()=>{if(busyPhoto||!ids.length)return;busyPhoto=true;draw();try{for(let n=3;n>0;n--){if(!current())return;status('Усмивка! '+n+'…');await new Promise(r=>setTimeout(r,700))}if(!current())return;tone();confetti();status('Весела Коледа! Снимката е готова.');await rasterSVG(partySVG(ids,label,false),1800,1275,'christmas-party-'+label.replace(/[^\p{L}\p{N}-]+/gu,'-').slice(0,70)+'.png')}catch(e){if(current())fail(e)}finally{busyPhoto=false;if(current())draw()}};
 if(demoIds){ids=demoIds;draw();return}
 draw();
 const cache=new Map();
 unsub.push(sdk.onSnapshot(col('sessions',sid,'boxes'),async snap=>{
   const n=++revision;
   try{
     const claimed=snap.docs.filter(d=>d.data().claimed).map(d=>d.id);
     await Promise.all(claimed.filter(b=>!cache.has(b)).map(async b=>{const p=await sdk.getDoc(doc('sessions',sid,'prizes',b));if(!p.exists())throw Error('Липсва подарък.');const i=p.data().index;if(!Number.isInteger(i)||i<0||i>=GIFTS.length)throw Error('Невалиден подарък.');cache.set(b,i)}));
     if(!current()||n!==revision)return;ids=claimed.map(b=>cache.get(b));draw();if(!busyPhoto)status('');
   }catch(e){if(current()&&n===revision)fail(e)}
 },e=>{if(current())fail(e)}));
}
