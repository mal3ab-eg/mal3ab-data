import {makeDB,OWNER_UID,DEMO} from './db.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FEED='https://raw.githubusercontent.com/mal3ab-eg/mal3ab-data/main/data/data.json';
const HL='https://raw.githubusercontent.com/mal3ab-eg/mal3ab-data/main/data/highlights.json';
let db,me=null,role=null;
const TITLES={updates:'تحديثات التطبيق',overview:'نظرة عامة',matches:'الماتشات',content:'المحتوى',notify:'الإشعارات',users:'المستخدمين',reports:'الإبلاغات',analytics:'التحليلات',settings:'إعدادات التطبيق',admins:'المشرفين والأدوار',account:'حسابي وكلمة السر',audit:'سجل العمليات'};
const RANK={owner:3,editor:2,moderator:1};
function can(r){ if(!r) return true; if(role==='owner') return true; if(r==='editor') return role==='editor'; if(r==='mod') return role==='moderator'; return false; }
const when=v=>{const d=v&&v.toDate?v.toDate():v?new Date(v):null;return d&&!isNaN(d)?d.toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short',timeZone:'Africa/Cairo'}):'—'};
const toDate=v=>v&&v.toDate?v.toDate():v?new Date(v):null;
function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),3000)}
function modal(html){$('#mbox').innerHTML=html;$('#modal').classList.add('on')}
function closeModal(){$('#modal').classList.remove('on')}
function confirmBox(title,msg,danger=true){return new Promise(res=>{modal(`<h3 style="margin-top:0">${esc(title)}</h3><p>${esc(msg)}</p><div class="row" style="justify-content:flex-end"><button class="btn o" id="cn">إلغاء</button><button class="btn ${danger?'d':''}" id="cy">تأكيد</button></div>`);$('#cn').onclick=()=>{closeModal();res(false)};$('#cy').onclick=()=>{closeModal();res(true)}})}
async function audit(action){try{await db.add('audit',{by:me.email,action,at:db.now()})}catch(e){console.warn('audit',e)}}
const guard=async fn=>{try{await fn()}catch(e){console.error(e);toast('فشلت العملية: '+(e.code||e.message||e))}};
const tbl=(h,r)=>`<table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r||`<tr><td colspan="${h.length}" class="mut">لا يوجد</td></tr>`}</tbody></table>`;
const empty=(t)=>`<div class="card mut empty">${t}</div>`;
const slug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
const tvKey=m=>`${new Date(m.utc_date).toISOString().slice(0,10)}_${slug(m.home.name)}_${slug(m.away.name)}`;
const cairoDay=d=>new Date(d).toLocaleDateString('sv-SE',{timeZone:'Africa/Cairo'});
const isHttps=u=>/^https:\/\/[^\s]{4,500}$/.test(u);

/* ---------- الدخول ---------- */
async function boot(){
  db=await makeDB();
  $('#modeTxt').textContent=db.demo?'وضع المعاينة (بيانات تجريبية)':'متصل بـ Firebase';
  db.onUser(async u=>{
    if(!u){me=null;role=null;show('login');return}
    me=u;
    if(u.uid===OWNER_UID) role='owner';
    else{try{const a=await db.get('admins',u.uid);role=a&&['editor','moderator'].includes(a.role)?a.role:null}catch(e){role=null}}
    if(!role){ try{await db.set('admin_requests',u.uid,{email:u.email,at:db.now()},false)}catch(e){} show('denied');return}
    $('#who').textContent=u.email+' · '+({owner:'أدمن رئيسي',editor:'محرر',moderator:'مشرف تعليقات'}[role]);
    $$('#nav button[data-r]').forEach(b=>b.classList.toggle('hide',!can(b.dataset.r)));
    show('app');go(location.hash.slice(1)||'overview');
  });
}
function show(w){['login','denied','app'].forEach(i=>$('#'+i).classList.toggle('hide',i!==w))}
$('#lbtn').onclick=async()=>{$('#lerr').textContent='';try{await db.login($('#em').value.trim(),$('#pw').value)}catch(e){$('#lerr').textContent='بيانات الدخول غير صحيحة'}};
$('#pw').addEventListener('keydown',e=>{if(e.key==='Enter')$('#lbtn').click()});
$('#reg').onclick=async e=>{e.preventDefault();$('#lerr').textContent='';try{await db.register($('#em').value.trim(),$('#pw').value)}catch(er){$('#lerr').textContent='تعذر إنشاء الحساب: '+(er.code||'')}};
$('#out').onclick=$('#out2').onclick=()=>db.logout();
$('#menu').onclick=()=>$('#side').classList.toggle('open');
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
$$('#nav button').forEach(b=>b.onclick=()=>go(b.dataset.v));

const R={};
async function go(v){
  const btn=$(`#nav button[data-v=${v}]`);if(btn&&btn.dataset.r&&!can(btn.dataset.r))v='overview';
  $$('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+v));$$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
  $('#title').textContent=TITLES[v];$('#side').classList.remove('open');location.hash=v;
  const el=$('#v-'+v);el.innerHTML='<div class="card mut">جارٍ التحميل…</div>';
  try{await R[v](el)}catch(e){console.error(e);el.innerHTML=`<div class="warn">تعذر التحميل: ${esc(e.code||e.message)}. لو الرسالة permission-denied يبقى قواعد Firestore لسه ما اتنشرتش أو دورك مش بيسمح.</div>`}
}
const bars=d=>{const m=Math.max(1,...d.map(x=>x[1]));return `<div class="bars">${d.map(([l,v])=>`<div style="height:${Math.max(3,v/m*100)}%" title="${v}"><span>${esc(l)}</span></div>`).join('')}</div><div style="height:22px"></div>`};
const hbar=d=>{const m=Math.max(1,...d.map(x=>x[1]));return d.map(([l,v])=>`<div class="hb"><div class="t"><span>${esc(l)}</span><span>${v}</span></div><div class="b"><i style="width:${v/m*100}%"></i></div></div>`).join('')||'<div class="mut">لا بيانات بعد</div>'};
const SCREENS={today:'اليوم',leagues:'الدوريات',myteam:'فريقي',videos:'الفيديوهات',home:'الرئيسية',matches:'الماتشات',watch:'البث',news:'الأخبار',more:'حسابي',detail:'تفاصيل ماتش',predict:'التوقعات',standings:'الترتيب'};

/* ---------- نظرة عامة ---------- */
R.overview=async el=>{
  const today=new Date();today.setHours(0,0,0,0);
  const [users,active,comments,open]=await Promise.all([
    db.count('users').catch(()=>null),db.count('users',{where:[['last_seen','>=',today]]}).catch(()=>null),
    db.count('comments').catch(()=>null),db.count('reports',{where:[['status','==','open']]}).catch(()=>null)]);
  const bd=$('#repBadge');if(open){bd.textContent=open;bd.classList.remove('hide')}else bd.classList.add('hide');
  const k=(l,v,d='')=>`<div class="card kpi"><div class="lb">${l}</div><div class="v">${v??'—'}</div><div class="dl mut">${d}</div></div>`;
  let au='';if(role==='owner'){try{au=(await db.list('audit',{orderBy:'at',limit:6})).map(a=>`<tr><td>${when(a.at)}</td><td>${esc(a.by)}</td><td>${esc(a.action)}</td></tr>`).join('')}catch(e){}}
  el.innerHTML=`<div class="grid g4">${k('المستخدمين',users)}${k('نشطين اليوم',active)}${k('التعليقات',comments)}${k('إبلاغات معلّقة',open,open?'محتاجة مراجعة':'')}</div>
  <div class="grid g2e" style="margin-top:14px"><div class="card"><h3>آخر العمليات</h3>${tbl(['الوقت','المشرف','العملية'],au)}</div>
  <div class="card"><h3>اختصارات</h3><div class="row">${can('editor')?'<button class="btn" data-g="matches">إدارة ماتشات اليوم</button><button class="btn o" data-g="notify">رسالة للمستخدمين</button>':''}${can('mod')?'<button class="btn o" data-g="reports">الإبلاغات</button>':''}</div>
  <p class="sm mut">الأرقام من Firestore مباشرة. مستخدمو التطبيق بيظهروا بعد إصدار 2.6.</p></div></div>`;
  $$('[data-g]',el).forEach(b=>b.onclick=()=>go(b.dataset.g));
};
/* ---------- الماتشات ---------- */
let feedCache=null;
R.matches=async el=>{
  if(!feedCache){const r=await fetch(FEED+'?t='+Date.now());feedCache=await r.json()}
  const tvDocs=await db.list('match_tv').catch(()=>[]);const tv={};tvDocs.forEach(d=>tv[d.id]=d);
  const days=[...new Set(feedCache.matches.map(m=>cairoDay(m.utc_date)))].sort();
  const sel=el.dataset.day&&days.includes(el.dataset.day)?el.dataset.day:(days.includes(cairoDay(Date.now()))?cairoDay(Date.now()):days[0]);el.dataset.day=sel;
  const list=feedCache.matches.filter(m=>cairoDay(m.utc_date)===sel).sort((a,b)=>a.utc_date.localeCompare(b.utc_date));
  const rows=list.map(m=>{const k=tvKey(m),o=tv[k]||{},f=m.tv||{};const ch=o.channel||(Array.isArray(f.channels)?f.channels.join(' • '):f.channels)||'',cm=o.commentator||f.commentator||'';
    const sc=m.score&&m.score.home!=null?`${m.score.home} - ${m.score.away}`:'—';
    return `<tr><td>${new Date(m.utc_date).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Cairo'})}</td><td><b>${esc(m.home.name_ar||m.home.name)}</b> × <b>${esc(m.away.name_ar||m.away.name)}</b></td><td>${esc(m.competition.name)}</td><td>${sc}</td><td>${ch?esc(ch)+(o.channel?' <span class="tag t-b">يدوي</span>':''):'<span class="tag t-y">ناقصة</span>'}</td><td>${cm?esc(cm):'<span class="tag t-y">ناقص</span>'}</td><td>${o.watch_url?'<span class="tag t-g">رابط مشاهدة</span>':'—'}</td><td><button class="btn o s" data-k="${esc(k)}">تعديل</button></td></tr>`}).join('');
  el.innerHTML=`<div class="warn">التعديل بيتحفظ كـ override بيغلب الجدول التلقائي. حقل رابط المشاهدة للمصادر الرسمية أو المرخّصة فقط (يوتيوب لايف الرسمي أو بث تملكه/ليك ترخيصه). النظام ما بيدوّرش على روابط ولا بيقترحها.</div>
  <div class="card"><h3>ماتشات ${sel} <span class="sp"></span><select id="dsel" style="width:170px">${days.map(d=>`<option ${d===sel?'selected':''}>${d}</option>`).join('')}</select></h3>${tbl(['الوقت','الماتش','البطولة','السكور','القناة','المعلق','مشاهدة',''],rows)}</div>`;
  $('#dsel').onchange=e=>{el.dataset.day=e.target.value;R.matches(el)};
  $$('[data-k]',el).forEach(b=>b.onclick=()=>{const m=list.find(x=>tvKey(x)===b.dataset.k);editMatch(m,tv[b.dataset.k]||{},()=>R.matches(el))});
};
function editMatch(m,o,done){const k=tvKey(m);const f=m.tv||{};
  modal(`<h3 style="margin-top:0">${esc(m.home.name_ar||m.home.name)} × ${esc(m.away.name_ar||m.away.name)}</h3>
  <label>القناة الناقلة</label><input id="f-ch" value="${esc(o.channel||'')}" placeholder="${esc(Array.isArray(f.channels)?f.channels.join(' • '):f.channels||'من الجدول التلقائي')}">
  <label>المعلق</label><input id="f-cm" value="${esc(o.commentator||'')}" placeholder="${esc(f.commentator||'')}">
  <label>الملعب</label><input id="f-vn" value="${esc(o.venue||'')}" placeholder="${esc(f.venue||'')}">
  <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">
  <label>زر المشاهدة: العنوان (مثال: البث الرسمي على يوتيوب)</label><input id="f-wt" maxlength="80" value="${esc(o.watch_title||'')}">
  <label>الرابط https (مصدر رسمي أو مرخّص فقط)</label><input id="f-wu" dir="ltr" value="${esc(o.watch_url||'')}" placeholder="https://www.youtube.com/watch?v=...">
  <div class="err" id="f-er"></div>
  <div class="row" style="justify-content:space-between;margin-top:8px"><button class="btn d s" id="f-clr">مسح كل التعديلات</button><span><button class="btn o" id="f-no">إلغاء</button> <button class="btn" id="f-ok">حفظ</button></span></div>`);
  $('#f-no').onclick=closeModal;
  $('#f-ok').onclick=()=>guard(async()=>{const wu=$('#f-wu').value.trim(),wt=$('#f-wt').value.trim();
    if(wu&&!isHttps(wu)){$('#f-er').textContent='الرابط لازم يبدأ بـ https://';return}
    if(wu&&!wt){$('#f-er').textContent='اكتب عنوان للزر';return}
    await db.set('match_tv',k,{channel:$('#f-ch').value.trim(),commentator:$('#f-cm').value.trim(),venue:$('#f-vn').value.trim(),watch_title:wt,watch_url:wu,updated_at:db.now()});
    await audit(`تعديل ماتش ${m.home.name} × ${m.away.name}`+(wu?' (رابط مشاهدة)':''));closeModal();toast('اتحفظ');done()});
  $('#f-clr').onclick=async()=>{if(await confirmBox('مسح التعديلات','هيرجع الماتش للبيانات التلقائية.'))guard(async()=>{await db.del('match_tv',k);await audit('مسح تعديلات '+k);done()})};
}
/* ---------- المحتوى ---------- */
R.content=async el=>{
  const tab=el.dataset.tab||'news';el.dataset.tab=tab;
  const tabs=`<div class="tabs">${[['news','أخبار'],['banners','بنرات وإعلانات'],['videos','فيديوهات رسمية']].map(([k,l])=>`<button data-t="${k}" class="${k===tab?'on':''}">${l}</button>`).join('')}</div>`;
  let body='';
  if(tab==='news'){const a=await db.list('news',{orderBy:'published_at',limit:50});
    body=`<div class="grid g2"><div class="card"><h3>الأخبار</h3>${tbl(['العنوان','التصنيف','التاريخ',''],a.map(x=>`<tr><td class="ellip">${esc(x.title)}</td><td>${esc(x.category||'')}</td><td>${when(x.published_at)}</td><td><button class="btn d s" data-del="news:${esc(x.id)}:${esc(x.title)}">حذف</button></td></tr>`).join(''))}</div>
    <div class="card"><h3>خبر جديد</h3><label>العنوان</label><input id="n-t"><label>الملخص</label><textarea id="n-s"></textarea><label>التصنيف</label><input id="n-c" value="عام"><label>رابط المصدر (اختياري، https)</label><input id="n-u" dir="ltr"><div class="err" id="n-e"></div><button class="btn" id="n-ok">نشر</button></div></div>`}
  if(tab==='banners'){const a=await db.list('banners');
    body=`<div class="grid g2"><div class="card"><h3>البنرات والإعلانات</h3>${tbl(['العنوان','الحالة','ينتهي',''],a.map(x=>`<tr><td class="ellip">${esc(x.title)}</td><td><span class="tag ${x.active?'t-g':'t-m'}">${x.active?'نشط':'موقوف'}</span></td><td>${esc(x.expires||'—')}</td><td><button class="btn o s" data-tog="${esc(x.id)}:${x.active?0:1}">${x.active?'إيقاف':'تفعيل'}</button> <button class="btn d s" data-del="banners:${esc(x.id)}:${esc(x.title)}">حذف</button></td></tr>`).join(''))}</div>
    <div class="card"><h3>إعلان جديد</h3><div class="phone"><div class="ban"><div style="color:var(--gold);font-weight:700;font-size:12px">📢 إعلان</div><b id="pv-t">العنوان</b><div style="color:#9fb5a8;font-size:12px" id="pv-b">النص</div></div></div><label>العنوان</label><input id="b-t"><label>النص</label><textarea id="b-b"></textarea><label>رابط (اختياري، https)</label><input id="b-u" dir="ltr"><label>ينتهي في (اختياري)</label><input id="b-x" type="date"><div class="err" id="b-e"></div><button class="btn" id="b-ok">نشر</button><p class="sm mut">التطبيق بيعرض البنرات من إصدار 2.7.</p></div></div>`}
  if(tab==='videos'){let vids=[];try{vids=(await (await fetch(HL+'?t='+Date.now())).json()).videos.slice(0,40)}catch(e){}
    const pins={};(await db.list('video_pins').catch(()=>[])).forEach(p=>pins[p.id]=p);
    body=`<div class="card"><h3>الفيديوهات الرسمية (من قنوات يوتيوب الرسمية)</h3>${tbl(['الفيديو','القناة','الحالة',''],vids.map(v=>{const p=pins[v.id];return `<tr><td class="ellip">${esc(v.title)}</td><td>${esc(v.channel)}</td><td>${p?`<span class="tag ${p.mode==='pin'?'t-g':'t-r'}">${p.mode==='pin'?'مثبّت':'مخفي'}</span>`:'<span class="tag t-m">عادي</span>'}</td><td><button class="btn o s" data-vp="${esc(v.id)}:pin">تثبيت</button> <button class="btn o s" data-vp="${esc(v.id)}:hide">إخفاء</button> ${p?`<button class="btn o s" data-vp="${esc(v.id)}:none">إلغاء</button>`:''}</td></tr>`}).join(''))}<p class="sm mut">التثبيت والإخفاء بيتطبّقوا في التطبيق من إصدار 2.7.</p></div>`}
  el.innerHTML=tabs+body;
  $$('[data-t]',el).forEach(b=>b.onclick=()=>{el.dataset.tab=b.dataset.t;R.content(el)});
  $$('[data-del]',el).forEach(b=>b.onclick=async()=>{const [c,id,t]=b.dataset.del.split(':');if(await confirmBox('تأكيد الحذف',`حذف «${t}» نهائيًا؟`))guard(async()=>{await db.del(c,id);await audit(`حذف ${c}: ${t}`);R.content(el)})});
  $$('[data-tog]',el).forEach(b=>b.onclick=()=>guard(async()=>{const [id,v]=b.dataset.tog.split(':');await db.set('banners',id,{active:v==='1'});await audit('تغيير حالة بنر');R.content(el)}));
  $$('[data-vp]',el).forEach(b=>b.onclick=()=>guard(async()=>{const [id,m]=b.dataset.vp.split(':');if(m==='none')await db.del('video_pins',id);else await db.set('video_pins',id,{mode:m,at:db.now()});await audit(`فيديو ${id}: ${m}`);R.content(el)}));
  if($('#n-ok'))$('#n-ok').onclick=()=>guard(async()=>{const t=$('#n-t').value.trim(),u=$('#n-u').value.trim();if(!t){$('#n-e').textContent='اكتب العنوان';return}if(u&&!isHttps(u)){$('#n-e').textContent='الرابط لازم https';return}
    await db.add('news',{title:t,summary:$('#n-s').value.trim(),category:$('#n-c').value.trim(),source:'ملعب',url:u,published_at:db.now()});await audit('نشر خبر: '+t);toast('اتنشر');R.content(el)});
  if($('#b-ok')){$('#b-t').oninput=()=>$('#pv-t').textContent=$('#b-t').value||'العنوان';$('#b-b').oninput=()=>$('#pv-b').textContent=$('#b-b').value||'النص';
    $('#b-ok').onclick=()=>guard(async()=>{const t=$('#b-t').value.trim(),u=$('#b-u').value.trim();if(!t){$('#b-e').textContent='اكتب العنوان';return}if(u&&!isHttps(u)){$('#b-e').textContent='الرابط لازم https';return}
      await db.add('banners',{title:t,body:$('#b-b').value.trim(),url:u,expires:$('#b-x').value,active:true,created_at:db.now()});await audit('نشر بنر: '+t);toast('اتنشر');R.content(el)})}
};
/* ---------- الإشعارات ---------- */
R.notify=async el=>{
  const a=await db.list('notifications',{orderBy:'createdAt',limit:20});
  el.innerHTML=`<div class="warn">الإشعارات هنا داخل التطبيق: بتظهر لما المستخدم يفتح التطبيق أو وهو شغال. مفيش push لتطبيق مقفول.</div>
  <div class="grid g2e"><div class="card"><h3>رسالة جديدة لكل المستخدمين</h3><label>العنوان</label><input id="p-t" maxlength="80"><label>النص</label><textarea id="p-b" maxlength="300"></textarea><div class="err" id="p-e"></div><button class="btn" id="p-ok">معاينة وإرسال</button></div>
  <div class="card"><h3>الرسائل السابقة</h3>${tbl(['الرسالة','الوقت',''],a.map(x=>`<tr><td class="ellip">${esc(x.title)}</td><td>${when(x.createdAt)}</td><td><button class="btn d s" data-del="${esc(x.id)}:${esc(x.title)}">حذف</button></td></tr>`).join(''))}</div></div>`;
  $('#p-ok').onclick=async()=>{const t=$('#p-t').value.trim(),b=$('#p-b').value.trim();if(!t||!b){$('#p-e').textContent='اكتب العنوان والنص';return}
    if(await confirmBox('إرسال لكل المستخدمين',`«${t}» — ${b}`,false))guard(async()=>{await db.add('notifications',{title:t,body:b,createdAt:db.now()});await audit('إشعار لكل المستخدمين: '+t);toast('اتبعت');R.notify(el)})};
  $$('[data-del]',el).forEach(b=>b.onclick=async()=>{const [id,t]=b.dataset.del.split(':');if(await confirmBox('حذف',`حذف «${t}»؟`))guard(async()=>{await db.del('notifications',id);await audit('حذف إشعار: '+t);R.notify(el)})});
};
/* ---------- المستخدمين ---------- */
R.users=async el=>{
  const a=await db.list('users',{orderBy:'created_at',limit:200});
  el.innerHTML=`<div class="card"><h3>المستخدمين (${a.length}) <span class="sp"></span><input id="us" style="width:240px" placeholder="بحث بالاسم"></h3><div id="ut"></div><p class="sm mut">المستخدمون بيتسجلوا تلقائيًا باسم مستعار بعد إصدار 2.6. الحظر بيمنع التعليق والتوقع والتصويت على الـ uid ده، لكن المستخدم ممكن يمسح التطبيق ويرجع بهوية جديدة.</p></div>`;
  const draw=()=>{const q=$('#us').value.trim();$('#ut').innerHTML=tbl(['المستخدم','انضم','آخر ظهور','الحالة',''],a.filter(u=>!q||(u.nick||'').includes(q)).map(u=>`<tr><td><span class="av">${esc((u.nick||'?')[0])}</span>${esc(u.nick||u.id)}</td><td>${when(u.created_at)}</td><td>${when(u.last_seen)}</td><td><span class="tag ${u.banned?'t-r':'t-g'}">${u.banned?'محظور':'نشط'}</span></td><td>${u.banned?`<button class="btn o s" data-ub="${esc(u.id)}:0:${esc(u.nick||'')}">فك الحظر</button>`:`<button class="btn d s" data-ub="${esc(u.id)}:1:${esc(u.nick||'')}">حظر</button>`}</td></tr>`).join(''));
    $$('[data-ub]',el).forEach(b=>b.onclick=async()=>{const [id,v,n]=b.dataset.ub.split(':');if(await confirmBox(v==='1'?'حظر مستخدم':'فك الحظر',v==='1'?`${n}: مش هيقدر يكتب تعليقات أو توقعات أو يصوّت.`:`${n}: هيرجع يقدر يشارك.`,v==='1'))guard(async()=>{await db.set('users',id,{banned:v==='1',banned_at:db.now(),banned_by:me.email});await audit(`${v==='1'?'حظر':'فك حظر'} ${n}`);R.users(el)})})};
  draw();$('#us').oninput=draw;
};
/* ---------- الإبلاغات والتعليقات ---------- */
R.reports=async el=>{
  const tab=el.dataset.tab||'rep';el.dataset.tab=tab;
  const tabs=`<div class="tabs"><button data-t="rep" class="${tab==='rep'?'on':''}">إبلاغات معلّقة</button><button data-t="cm" class="${tab==='cm'?'on':''}">آخر التعليقات</button></div>`;
  let body='';
  if(tab==='rep'){const rs=await db.list('reports',{where:[['status','==','open']],limit:50});const rows=[];
    for(const r of rs){const c=await db.get('comments',r.comment_id).catch(()=>null);rows.push(`<tr><td class="ellip">${c?esc(c.text):'<span class="mut">اتمسح</span>'}</td><td>${c?esc(c.nick):''}</td><td><span class="tag t-y">${esc(r.reason)}</span></td><td>${when(r.created_at)}</td><td><button class="btn o s" data-dis="${esc(r.id)}">تجاهل</button> ${c?`<button class="btn d s" data-hide="${esc(r.id)}:${esc(c.id)}">إخفاء التعليق</button>`:''}</td></tr>`)}
    body=`<div class="card"><h3>إبلاغات التعليقات</h3>${tbl(['التعليق','الكاتب','السبب','الوقت',''],rows.join(''))}</div>`}
  else{const cs=await db.list('comments',{orderBy:'created_at',limit:50});
    body=`<div class="card"><h3>آخر التعليقات</h3>${tbl(['التعليق','الكاتب','الوقت','الحالة',''],cs.map(c=>`<tr><td class="ellip">${esc(c.text)}</td><td>${esc(c.nick)}</td><td>${when(c.created_at)}</td><td><span class="tag ${c.hidden?'t-r':'t-g'}">${c.hidden?'مخفي':'ظاهر'}</span></td><td><button class="btn o s" data-tg="${esc(c.id)}:${c.hidden?0:1}">${c.hidden?'إظهار':'إخفاء'}</button> <button class="btn d s" data-dc="${esc(c.id)}">حذف</button></td></tr>`).join(''))}</div>`}
  el.innerHTML=tabs+body+`<p class="sm mut">الحماية اللي بتنفذها القواعد: لا كتابة بدون تسجيل، حدود شكل وطول، والمستخدم يمسح تعليقه هو. مفيش فلترة ألفاظ تلقائية ولا rate limit حقيقي، فالمراجعة يدوية من هنا.</p>`;
  $$('[data-t]',el).forEach(b=>b.onclick=()=>{el.dataset.tab=b.dataset.t;R.reports(el)});
  $$('[data-dis]',el).forEach(b=>b.onclick=()=>guard(async()=>{await db.set('reports',b.dataset.dis,{status:'dismissed'});R.reports(el)}));
  $$('[data-hide]',el).forEach(b=>b.onclick=async()=>{const [r,c]=b.dataset.hide.split(':');if(await confirmBox('إخفاء التعليق','التعليق مش هيظهر للمستخدمين.'))guard(async()=>{await db.set('comments',c,{hidden:true});await db.set('reports',r,{status:'done'});await audit('إخفاء تعليق (إبلاغ)');R.reports(el)})});
  $$('[data-tg]',el).forEach(b=>b.onclick=()=>guard(async()=>{const [c,v]=b.dataset.tg.split(':');await db.set('comments',c,{hidden:v==='1'});await audit('تغيير ظهور تعليق');R.reports(el)}));
  $$('[data-dc]',el).forEach(b=>b.onclick=async()=>{if(await confirmBox('حذف التعليق','هيتمسح نهائيًا.'))guard(async()=>{await db.del('comments',b.dataset.dc);await audit('حذف تعليق');R.reports(el)})});
};
/* ---------- التحليلات ---------- */
R.analytics=async el=>{
  const days=[...Array(7)].map((_,i)=>cairoDay(Date.now()-(6-i)*864e5));
  const per=await Promise.all(days.map(d=>db.subList(['stats',d,'screens']).catch(()=>[])));
  const tot={};per.forEach(p=>p.forEach(s=>tot[s.id]=(tot[s.id]||0)+(s.n||0)));
  const dayTot=days.map((d,i)=>[d.slice(5),per[i].reduce((a,s)=>a+(s.n||0),0)]);
  const sc=Object.entries(tot).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[SCREENS[k]||k,v]);
  const users=await db.count('users').catch(()=>null);
  el.innerHTML=`<div class="grid g3"><div class="card kpi"><div class="lb">المستخدمين</div><div class="v">${users??'—'}</div></div><div class="card kpi"><div class="lb">مشاهدات الشاشات (٧ أيام)</div><div class="v">${dayTot.reduce((a,x)=>a+x[1],0)}</div></div><div class="card kpi"><div class="lb">أكتر شاشة</div><div class="v" style="font-size:20px">${esc(sc[0]?sc[0][0]:'—')}</div></div></div>
  <div class="grid g2e" style="margin-top:14px"><div class="card"><h3>الشاشات الأكثر استخدامًا</h3>${hbar(sc)}</div><div class="card"><h3>مشاهدات يومية</h3>${bars(dayTot)}</div></div>
  <p class="sm mut">أرقام تقريبية: التطبيق بيسجل أول فتحة لكل شاشة في الجلسة بس (عشان حصة الكتابة المجانية). بتبدأ تظهر بعد إصدار 2.6. مش بديل Google Analytics.</p>`;
};
/* ---------- الإعدادات ---------- */
const FEATS=[['leagues','الدوريات'],['videos','الفيديوهات الرسمية'],['predictions','التوقعات'],['comments','التعليقات والتصويت'],['banners','البنرات والإعلانات'],['playerPages','صفحة اللاعب'],['transfers','أخبار الانتقالات'],['fantasy','الفانتزي المصغّر'],['teamForm','حالة الفريق (آخر 5 نتائج)'],['prematchPoll','استفتاء قبل الماتش'],['googleLogin','تسجيل الدخول بجوجل']];
R.settings=async el=>{
  const g=(await db.get('settings','general'))||{};const f=g.features||{};
  el.innerHTML=`<div class="grid g2e"><div class="card"><h3>التشغيل</h3>
  <div class="sw"><div>وضع الصيانة<small>يقفل التطبيق برسالة للمستخدمين</small></div><div class="tg ${g.maintenance?'on':''}" id="s-m"></div></div>
  <label>رسالة الصيانة</label><input id="s-mm" value="${esc(g.maintenance_msg||'التطبيق في صيانة قصيرة، راجع بعد شوية')}">
  <label>الحد الأدنى للإصدار (versionCode). الأقل منه يتطلب تحديث</label><input id="s-v" type="number" value="${esc(g.min_version||0)}">
  <label>إعلان الرئيسية (اختياري)</label><textarea id="s-a">${esc(g.announcement||'')}</textarea></div>
  <div class="card"><h3>تشغيل/إيقاف الميزات</h3>${FEATS.map(([k,l])=>`<div class="sw"><div>${l}</div><div class="tg ${f[k]!==false?'on':''}" data-f="${k}"></div></div>`).join('')}<div style="margin-top:12px"><button class="btn" id="s-ok">حفظ الإعدادات</button></div></div></div>
  <p class="sm mut">الإعدادات دي بيقراها التطبيق من إصدار 2.7. الميزات الجديدة (اللاعب، الانتقالات، الفانتزي، حالة الفريق، الاستفتاء، جوجل) بتشتغل من الإصدار الجديد، وكلها بتتحدث لوحدها من غير شغل يدوي. الإصدارات الأقدم بتتجاهلها.</p>`;
  $$('.tg',el).forEach(t=>t.onclick=()=>t.classList.toggle('on'));
  $('#s-ok').onclick=async()=>{const m=$('#s-m').classList.contains('on');if(m&&!await confirmBox('تفعيل الصيانة','التطبيق هيتقفل عند كل المستخدمين لحد ما توقفها.'))return;
    guard(async()=>{const features={};$$('[data-f]',el).forEach(t=>features[t.dataset.f]=t.classList.contains('on'));
      await db.set('settings','general',{maintenance:m,maintenance_msg:$('#s-mm').value.trim(),min_version:parseInt($('#s-v').value)||0,announcement:$('#s-a').value.trim(),features});await audit('تعديل إعدادات التطبيق');toast('اتحفظ')})};
};

/* ---------- تحديثات التطبيق: رفع APK من اللوحة (بيتقسم لأجزاء داخل Firestore: settings/update + settings/apk_N) ---------- */
const CHUNK=600*1024, MAX_APK=24*1024*1024;
const b64Of=u8=>{let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return btoa(s)};
const hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
R.updates=async el=>{
  const u=(await db.get('settings','update'))||{};
  const cur=u.version_code?`<div class="card"><h3>المنشور حاليًا</h3><div>الإصدار <b>${esc(u.version_name||'')}</b> (كود ${esc(u.version_code)})${u.chunks?` · ملف APK ${(u.size/1048576).toFixed(1)} ميجا`:u.url?' · رابط خارجي':''}</div><div class="sm mut">${esc(when(u.updated))}</div><pre style="white-space:pre-wrap">${esc(u.notes||'')}</pre><button class="btn o" id="u-rm">إلغاء نشر التحديث</button></div>`:'<div class="card mut">مفيش تحديث منشور دلوقتي.</div>';
  el.innerHTML=cur+`<div class="card"><h3>نشر تحديث جديد</h3>
  <label>رقم الإصدار (versionCode) لازم يكون أكبر من الحالي</label><input id="u-vc" type="number" value="${esc((u.version_code||0)+1)}">
  <label>اسم الإصدار (مثال 2.7.4)</label><input id="u-vn" value="">
  <label>إيه الجديد (بيظهر للمستخدم)</label><textarea id="u-n"></textarea>
  <label>ملف التحديث APK (لحد 24 ميجا)</label><input id="u-f" type="file" accept=".apk,application/vnd.android.package-archive">
  <label>أو رابط تنزيل https بدل الرفع (اختياري)</label><input id="u-url" placeholder="https://...">
  <div id="u-p" class="sm mut" style="margin:8px 0"></div>
  <button class="btn" id="u-go">نشر التحديث</button></div>
  <p class="sm mut">التطبيق بيعرض "تحديثات" للمستخدمين اللي إصدارهم أقل. أندرويد بيسأل المستخدم يؤكد التثبيت، وبيرفض أي ملف مش موقّع بنفس مفتاح ملعب.</p>`;
  const rm=$('#u-rm');if(rm)rm.onclick=()=>guard(async()=>{if(!await confirmBox('إلغاء النشر','المستخدمين مش هيشوفوا التحديث تاني.'))return;await db.set('settings','update',{version_code:0,chunks:0,url:'',updated:db.now()});await audit('إلغاء نشر تحديث التطبيق');toast('اتلغى');R.updates(el)});
  $('#u-go').onclick=()=>guard(async()=>{
    const vc=parseInt($('#u-vc').value)||0,vn=$('#u-vn').value.trim(),notes=$('#u-n').value.trim(),file=$('#u-f').files[0],url=$('#u-url').value.trim();
    if(!vc||!vn)return toast('اكتب رقم واسم الإصدار');
    if(!file&&!isHttps(url))return toast('ارفع ملف APK أو حط رابط https');
    if(file&&file.size>MAX_APK)return toast('الملف أكبر من 24 ميجا');
    if(!await confirmBox('نشر التحديث',`الإصدار ${vn} هيظهر لكل المستخدمين. متأكد؟`,false))return;
    const P=$('#u-p'),btn=$('#u-go');btn.disabled=true;
    try{
      let meta={version_code:vc,version_name:vn,notes,chunks:0,size:0,sha256:'',url:file?'':url};
      if(file){
        const buf=await file.arrayBuffer(),u8=new Uint8Array(buf);
        if(u8[0]!==0x50||u8[1]!==0x4B)throw new Error('الملف مش APK صالح');
        meta.sha256=hex(await crypto.subtle.digest('SHA-256',buf));meta.size=u8.length;
        const n=Math.ceil(u8.length/CHUNK);meta.chunks=n;
        for(let i=0;i<n;i++){P.textContent=`بيرفع الجزء ${i+1} من ${n}…`;await db.set('settings','apk_'+i,{i,v:vc,b64:b64Of(u8.subarray(i*CHUNK,(i+1)*CHUNK))},false)}
        for(let i=n;i<(u.chunks||0);i++){try{await db.del('settings','apk_'+i)}catch(e){}}
      }
      meta.updated=db.now();
      await db.set('settings','update',meta,false);
      await audit('نشر تحديث التطبيق '+vn);toast('اتنشر التحديث');R.updates(el);
    }finally{btn.disabled=false}
  });
};
/* ---------- المشرفين ---------- */
const ROLES={owner:'أدمن رئيسي',editor:'محرر محتوى',moderator:'مشرف تعليقات'};
const genPw=()=>{const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';const r=crypto.getRandomValues(new Uint32Array(14));return Array.from(r,x=>c[x%c.length]).join('')+'!7'};
const okEmail=s=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
R.admins=async el=>{
  const [ad,rq]=await Promise.all([db.list('admins'),db.list('admin_requests')]);
  const own=ad.find(a=>a.id===OWNER_UID)||{};
  el.innerHTML=`<div class="card"><h3>المشرفين <span class="sp"></span><button class="btn s" id="ad-new">+ إضافة مشرف</button></h3>${tbl(['الاسم','الإيميل','الدور',''],`<tr><td>${esc(own.name||'—')}</td><td>admin@mal3ab.app</td><td><span class="tag t-g">أدمن رئيسي</span></td><td><button class="btn o s" data-ed="${OWNER_UID}">تعديل الاسم</button></td></tr>`+ad.filter(a=>a.id!==OWNER_UID).map(a=>`<tr><td>${esc(a.name||'—')}</td><td>${esc(a.email||a.id)}</td><td><span class="tag t-b">${esc(ROLES[a.role]||a.role)}</span></td><td><button class="btn o s" data-ed="${esc(a.id)}">تعديل</button> <button class="btn o s" data-rs="${esc(a.email||'')}">إرسال رابط كلمة السر</button> <button class="btn d s" data-rm="${esc(a.id)}">إزالة</button></td></tr>`).join(''))}
  <p class="sm mut">الإضافة بتعمل حساب دخول جديد بكلمة سر مؤقتة بتظهرلك مرة واحدة. الإزالة بتسحب كل الصلاحيات فورًا (حساب الدخول نفسه بيفضل موجود كمستخدم عادي بلا أي صلاحية لأن مسحه محتاج سيرفر). تغيير كلمة سر مشرف آخر مباشرة مش ممكن من غير سيرفر، فالبديل المجاني إرسال رابط تغيير كلمة السر على إيميله.</p></div>
  <div class="card" style="margin-top:14px"><h3>طلبات الانضمام</h3>${tbl(['الإيميل','الوقت',''],rq.filter(r=>!ad.find(a=>a.id===r.id)).map(r=>`<tr><td>${esc(r.email)}</td><td>${when(r.at)}</td><td><button class="btn s" data-ok="${esc(r.id)}:${esc(r.email)}:moderator">مشرف تعليقات</button> <button class="btn o s" data-ok="${esc(r.id)}:${esc(r.email)}:editor">محرر محتوى</button> <button class="btn d s" data-no="${esc(r.id)}">رفض</button></td></tr>`).join(''))}<p class="sm mut">لو حد عنده حساب بالفعل: يدخل اللوحة مرة بإيميله فيظهر هنا، وبعدين تمنحه دور.</p></div>`;
  const roleSel=(v)=>`<select id="m-r"><option value="editor" ${v==='editor'?'selected':''}>محرر محتوى (ماتشات ومحتوى وإشعارات وتحليلات)</option><option value="moderator" ${v==='moderator'?'selected':''}>مشرف تعليقات (مستخدمين وإبلاغات)</option></select>`;
  $('#ad-new').onclick=()=>{modal(`<h3 style="margin-top:0">إضافة مشرف جديد</h3><label>الاسم</label><input id="m-n" maxlength="60"><label>الإيميل</label><input id="m-e" dir="ltr" type="email"><label>الدور</label>${roleSel('moderator')}<label>كلمة سر مؤقتة (٨ حروف أو أكتر)</label><div class="row"><input id="m-p" dir="ltr" style="flex:1" value="${genPw()}"><button class="btn o s" id="m-g">توليد</button></div><div class="err" id="m-er"></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn o" id="m-c">إلغاء</button><button class="btn" id="m-ok">إنشاء</button></div>`);
    $('#m-g').onclick=()=>$('#m-p').value=genPw();$('#m-c').onclick=closeModal;
    $('#m-ok').onclick=async()=>{const n=$('#m-n').value.trim(),em=$('#m-e').value.trim().toLowerCase(),pw=$('#m-p').value,r=$('#m-r').value;
      if(!n||!okEmail(em)||pw.length<8){$('#m-er').textContent='اكتب الاسم وإيميل صحيح وكلمة سر ٨ حروف على الأقل';return}
      try{const uid=await db.createAccount(em,pw);await db.set('admins',uid,{role:r,email:em,name:n,at:db.now()});await audit(`إضافة مشرف ${em} (${r})`);
        modal(`<h3 style="margin-top:0">اتعمل الحساب ✅</h3><p>${esc(n)} · ${esc(em)} · ${esc(ROLES[r])}</p><p>كلمة السر المؤقتة (بتظهر مرة واحدة، ابعتها له بطريقة آمنة وخليه يغيّرها من «حسابي»):</p><div class="row"><input id="m-pw" dir="ltr" readonly style="flex:1" value="${esc(pw)}"><button class="btn o s" id="m-cp">نسخ</button></div><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" id="m-d">تم</button></div>`);
        $('#m-cp').onclick=()=>{navigator.clipboard&&navigator.clipboard.writeText(pw);toast('اتنسخ')};$('#m-d').onclick=()=>{closeModal();R.admins(el)}}
      catch(e){$('#m-er').textContent=e.code==='auth/email-already-in-use'?'الإيميل ده ليه حساب بالفعل: خليه يدخل اللوحة مرة فيظهر في «طلبات الانضمام» وبعدها امنحه دور.':('فشل: '+(e.code||e.message))}}};
  $$('[data-ed]',el).forEach(b=>b.onclick=()=>{const id=b.dataset.ed,a=ad.find(x=>x.id===id)||{},isO=id===OWNER_UID;
    modal(`<h3 style="margin-top:0">تعديل ${esc(a.email||'الأدمن الرئيسي')}</h3><label>الاسم</label><input id="m-n" maxlength="60" value="${esc(a.name||'')}">${isO?'':'<label>الدور</label>'+roleSel(a.role)}<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn o" id="m-c">إلغاء</button><button class="btn" id="m-ok">حفظ</button></div>`);
    $('#m-c').onclick=closeModal;$('#m-ok').onclick=()=>guard(async()=>{const d={name:$('#m-n').value.trim()};if(!isO)d.role=$('#m-r').value;if(isO)d.role='owner',d.email='admin@mal3ab.app';await db.set('admins',id,d);await audit(`تعديل مشرف ${a.email||id}`);closeModal();R.admins(el)})});
  $$('[data-rs]',el).forEach(b=>b.onclick=async()=>{const em=b.dataset.rs;if(!em)return;if(await confirmBox('رابط كلمة السر',`هيتبعت إيميل لـ ${em} فيه رابط يختار منه كلمة سر جديدة.`,false))guard(async()=>{await db.resetEmail(em);await audit('إرسال رابط تغيير كلمة السر لـ '+em);toast('اتبعت الإيميل')})});
  $$('[data-ok]',el).forEach(b=>b.onclick=async()=>{const [id,em,r]=b.dataset.ok.split(':');if(await confirmBox('منح صلاحية',`${em} هيبقى ${r==='editor'?'محرر محتوى':'مشرف تعليقات'}.`,false))guard(async()=>{await db.set('admins',id,{role:r,email:em,at:db.now()});await db.del('admin_requests',id);await audit(`منح دور ${r} لـ ${em}`);R.admins(el)})});
  $$('[data-no]',el).forEach(b=>b.onclick=()=>guard(async()=>{await db.del('admin_requests',b.dataset.no);R.admins(el)}));
  $$('[data-rm]',el).forEach(b=>b.onclick=async()=>{if(await confirmBox('إزالة مشرف','هيفقد كل الصلاحيات فورًا.'))guard(async()=>{await db.del('admins',b.dataset.rm);await audit('إزالة مشرف');R.admins(el)})});
};
R.account=async el=>{
  el.innerHTML=`<div class="card" style="max-width:520px"><h3>حسابي</h3><p>${esc(me.email)} · ${esc(ROLES[role]||'')}</p>
  <h3 style="margin-top:18px">تغيير كلمة السر</h3><label>كلمة السر الحالية</label><input id="a-c" type="password" autocomplete="current-password"><label>كلمة السر الجديدة (٨ حروف أو أكتر)</label><input id="a-n" type="password" autocomplete="new-password"><div class="err" id="a-e"></div><div class="row" style="margin-top:10px"><button class="btn" id="a-ok">حفظ كلمة السر</button><button class="btn o" id="a-rs">أو ابعتلي رابط على إيميلي</button></div>
  <p class="sm mut">لو نسيت كلمة السر الحالية استخدم الرابط على الإيميل.</p></div>`;
  $('#a-ok').onclick=async()=>{const c=$('#a-c').value,n=$('#a-n').value;if(n.length<8){$('#a-e').textContent='كلمة السر الجديدة أقل من ٨ حروف';return}
    try{await db.changePassword(c,n);await audit('تغيير كلمة السر');$('#a-c').value=$('#a-n').value='';$('#a-e').textContent='';toast('اتغيّرت كلمة السر ✅')}catch(e){$('#a-e').textContent=(e.code==='auth/invalid-credential'||e.code==='auth/wrong-password')?'كلمة السر الحالية غلط':('فشل: '+(e.code||e.message))}};
  $('#a-rs').onclick=()=>guard(async()=>{await db.resetEmail(me.email);toast('اتبعت الإيميل')});
};
R.audit=async el=>{const a=await db.list('audit',{orderBy:'at',limit:100});el.innerHTML=`<div class="card"><h3>سجل العمليات</h3>${tbl(['الوقت','المشرف','العملية'],a.map(x=>`<tr><td>${when(x.at)}</td><td>${esc(x.by)}</td><td>${esc(x.action)}</td></tr>`).join(''))}</div>`};
boot();
