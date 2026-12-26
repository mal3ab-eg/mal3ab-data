import {makeDB,OWNER_UID,DEMO} from './db.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FEED='https://raw.githubusercontent.com/mal3ab-eg/mal3ab-data/main/data/data.json';
const HL='https://raw.githubusercontent.com/mal3ab-eg/mal3ab-data/main/data/highlights.json';
let db,me=null,role=null;
const TITLES={updates:'تحديثات التطبيق',overview:'نظرة عامة',matches:'الماتشات',content:'المحتوى',notify:'الإشعارات',users:'المستخدمين',reports:'الإبلاغات',analytics:'التحليلات',settings:'إعدادات التطبيق',admins:'المشرفين والأدوار',account:'حسابي والأمان',audit:'سجل العمليات'};
const SUBS={overview:'حالة التطبيق في لمحة',matches:'القنوات والمعلقين وروابط المشاهدة',content:'الأخبار والبنرات والفيديوهات',notify:'رسائل لكل المستخدمين',users:'الحسابات والحظر',reports:'التعليقات والإبلاغات',analytics:'استخدام الشاشات',updates:'رفع نسخة جديدة من التطبيق',settings:'الصيانة والميزات',admins:'الأدوار وكلمات السر والإيميلات',account:'إيميل الدخول وكلمة السر',audit:'كل تعديل ووقته ومين عمله'};
const RANK={owner:3,editor:2,moderator:1};
const ROLES={owner:'أدمن رئيسي',editor:'محرر محتوى',moderator:'مشرف تعليقات'};
function can(r){ if(!r) return true; if(role==='owner') return true; if(r==='editor') return role==='editor'; if(r==='mod') return role==='moderator'; return false; }
const when=v=>{const d=v&&v.toDate?v.toDate():v?new Date(v):null;return d&&!isNaN(d)?d.toLocaleString('ar-EG',{dateStyle:'short',timeStyle:'short',timeZone:'Africa/Cairo'}):'—'};
const toDate=v=>v&&v.toDate?v.toDate():v?new Date(v):null;
const ago=v=>{const d=toDate(v);if(!d||isNaN(d))return '—';const s=(Date.now()-d.getTime())/1000;if(s<60)return 'الآن';if(s<3600)return `قبل ${Math.floor(s/60)} دقيقة`;if(s<86400)return `قبل ${Math.floor(s/3600)} ساعة`;if(s<2592000)return `قبل ${Math.floor(s/86400)} يوم`;return when(d)};

const ICON={ok:'#i-check',err:'#i-alert',info:'#i-info'};
function toast(t,type='ok'){const e=document.createElement('div');e.className='toast '+type;e.innerHTML=`<svg class="i"><use href="${ICON[type]||ICON.info}"/></svg><span>${esc(t)}</span>`;document.body.appendChild(e);setTimeout(()=>e.remove(),4200)}
function modal(title,body,foot=''){$('#mbox').innerHTML=`<div class="mh"><h3>${title}</h3><button class="x" id="mx" aria-label="إغلاق"><svg class="i"><use href="#i-x"/></svg></button></div><div class="mb">${body}</div>${foot?`<div class="mf">${foot}</div>`:''}`;$('#modal').classList.add('on');$('#mx').onclick=closeModal}
function closeModal(){$('#modal').classList.remove('on')}
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
function confirmBox(title,msg,danger=true,okLabel='تأكيد'){return new Promise(res=>{modal(esc(title),`<p class="sm2 mut" style="margin:0 0 6px">${esc(msg)}</p>`,`<button class="btn o" id="cn">إلغاء</button><button class="btn ${danger?'d':''}" id="cy">${esc(okLabel)}</button>`);$('#cn').onclick=()=>{closeModal();res(false)};$('#cy').onclick=()=>{closeModal();res(true)}})}
async function audit(action){try{await db.add('audit',{by:(me&&me.email)||'—',action,at:db.now()})}catch(e){console.warn('audit',e)}}
const guard=async fn=>{try{await fn()}catch(e){console.error(e);toast('فشلت العملية: '+(e.code||e.message||e),'err')}};
const busy=(btn,on,label)=>{if(!btn)return;if(on){btn.dataset.t=btn.textContent;btn.disabled=true;btn.textContent=label||'لحظة…'}else{btn.disabled=false;if(btn.dataset.t)btn.textContent=btn.dataset.t}};
const tbl=(h,r)=>`<table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r||`<tr><td colspan="${h.length}" class="mut">لا يوجد</td></tr>`}</tbody></table>`;
const empty=(t,sub='',icon='#i-info')=>`<div class="card empty"><div class="ic"><svg class="i" style="width:22px;height:22px"><use href="${icon}"/></svg></div><b>${esc(t)}</b>${sub?`<span class="sm">${esc(sub)}</span>`:''}</div>`;
const loading=(n=3)=>`<div class="card"><div class="loading">${Array.from({length:n},()=>'<div class="skel" style="width:'+(50+Math.random()*45).toFixed(0)+'%"></div>').join('')}</div></div>`;
const slug=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'');
const tvKey=m=>`${new Date(m.utc_date).toISOString().slice(0,10)}_${slug(m.home.name)}_${slug(m.away.name)}`;
const cairoDay=d=>new Date(d).toLocaleDateString('sv-SE',{timeZone:'Africa/Cairo'});
const isHttps=u=>/^https:\/\/[^\s]{4,500}$/.test(u);
const okEmail=s=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);
const genPw=()=>{const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';const r=crypto.getRandomValues(new Uint32Array(14));return Array.from(r,x=>c[x%c.length]).join('')+'!7'};
const copyText=t=>{if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(()=>toast('اتنسخ')).catch(()=>toast('مقدرتش أنسخ، انسخه يدوي','err'))}else toast('النسخ مش متاح هنا','err')};

/* ---------- الدخول ---------- */
async function boot(){
  db=await makeDB();
  const mode=$('#modeTxt');
  mode.textContent=db.demo?'وضع المعاينة (بيانات تجريبية)':'متصل بـ Firebase';
  mode.className='pill '+(db.demo?'off':'live');
  mode.innerHTML=`<span class="dot"></span>${db.demo?'وضع المعاينة':'متصل بـ Firebase'}`;
  db.onUser(async u=>{
    if(!u){me=null;role=null;show('login');return}
    me=u;
    let ad=null;
    try{ad=await db.get('admins',u.uid)}catch(e){}
    if(u.uid===OWNER_UID) role='owner';
    else role=ad&&['owner','editor','moderator'].includes(ad.role)?ad.role:null;
    if(!role){ try{await db.set('admin_requests',u.uid,{email:u.email,at:db.now()},false)}catch(e){} show('denied');return}
    if(!ad&&role==='owner'){ try{await db.set('admins',u.uid,{role:'owner',email:u.email,name:ad&&ad.name||''},true)}catch(e){} }
    else if(ad&&u.email&&ad.email!==u.email){ try{await db.set('admins',u.uid,{email:u.email},true)}catch(e){} }
    const name=(ad&&ad.name)||(u.email||'').split('@')[0];
    $('#sideEm').textContent=u.email||'—';
    $('#sideAv').textContent=(name||'م').trim().charAt(0);
    $('#sideRole').textContent=ROLES[role];
    $('#who').innerHTML=`<span class="av" style="width:20px;height:20px;border-radius:6px;font-size:10px">${esc((name||'م').trim().charAt(0))}</span>${esc(ROLES[role])}`;
    $$('#nav button[data-r]').forEach(b=>b.classList.toggle('hide',!can(b.dataset.r)));
    show('app');go(location.hash.slice(1)||'overview');
  });
}
function show(w){['login','denied','app'].forEach(i=>$('#'+i).classList.toggle('hide',i!==w))}
function loginErr(m){$('#lerr').textContent=m||''}
$('#lbtn').onclick=async()=>{loginErr('');const b=$('#lbtn');busy(b,true,'بيدخل…');try{await db.login($('#em').value.trim(),$('#pw').value)}catch(e){loginErr(/invalid|credential|not-found|wrong/.test(e.code||'')?'الإيميل أو كلمة المرور غير صحيحة':'تعذر الدخول: '+(e.code||e.message))}finally{busy(b,false)}};
$('#pw').addEventListener('keydown',e=>{if(e.key==='Enter')$('#lbtn').click()});
$('#eye').onclick=()=>{const p=$('#pw');p.type=p.type==='password'?'text':'password'};
$('#forgot').onclick=()=>{
  const em=$('#em').value.trim();
  modal('استرجاع كلمة السر',`<p class="sm2 mut" style="margin:0 0 4px">هنبعت رابط على إيميل الحساب تختار منه كلمة سر جديدة. الرابط صالح لمرة واحدة.</p><label>إيميل المشرف</label><input id="fg-e" dir="ltr" value="${esc(em)}" placeholder="name@example.com"><div class="err" id="fg-er"></div>`,`<button class="btn o" id="fg-c">إلغاء</button><button class="btn" id="fg-ok">ابعت الرابط</button>`);
  $('#fg-c').onclick=closeModal;
  $('#fg-ok').onclick=async()=>{const v=$('#fg-e').value.trim();if(!okEmail(v)){$('#fg-er').textContent='اكتب إيميل صحيح';return}
    const b=$('#fg-ok');busy(b,true,'بيبعت…');
    try{await db.resetEmail(v);closeModal();toast('لو الإيميل مسجل عندنا، الرابط في طريقه على صندوقه');loginErr('')}
    catch(e){$('#fg-er').textContent=(e.code==='auth/too-many-requests')?'محاولات كتير، استنى شوية وجرب تاني':('تعذر الإرسال: '+(e.code||e.message));busy(b,false)}};
};
$('#reg').onclick=async()=>{
  const em=$('#em').value.trim(),pw=$('#pw').value;
  if(!okEmail(em)||pw.length<8){loginErr('اكتب إيميل صحيح وكلمة سر ٨ حروف على الأقل الأول، وبعدها اضغط «طلب انضمام»');return}
  try{await db.register(em,pw);toast('اتعمل الحساب — اطلب من الأدمن الرئيسي يفعّل دورك')}catch(e){loginErr('تعذر إنشاء الحساب: '+(e.code||e.message))}
};
$('#out').onclick=$('#out2').onclick=()=>db.logout();
$('#menu').onclick=()=>$('#side').classList.toggle('open');
$('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
$$('#nav button').forEach(b=>b.onclick=()=>go(b.dataset.v));

const R={};
async function go(v){
  const btn=$(`#nav button[data-v=${v}]`);if(btn&&btn.dataset.r&&!can(btn.dataset.r))v='overview';
  $$('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+v));$$('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
  $('#title').textContent=TITLES[v];$('#subtitle').textContent=SUBS[v]||'';
  $('#side').classList.remove('open');location.hash=v;
  const el=$('#v-'+v);el.innerHTML=loading();
  try{await R[v](el)}catch(e){console.error(e);el.innerHTML=`<div class="warn"><svg class="i"><use href="#i-alert"/></svg><div>تعذر التحميل: ${esc(e.code||e.message)}. لو الرسالة permission-denied يبقى قواعد Firestore مش بتسمح لدورك بالقراءة.</div></div>`}
}
const bars=d=>{const m=Math.max(1,...d.map(x=>x[1]));return `<div class="bars">${d.map(([l,v])=>`<div style="height:${Math.max(3,v/m*100)}%" title="${v}"><span>${esc(l)}</span></div>`).join('')}</div><div style="height:22px"></div>`};
const hbar=d=>{const m=Math.max(1,...d.map(x=>x[1]));return d.map(([l,v])=>`<div class="hb"><div class="t"><span>${esc(l)}</span><span class="num">${v}</span></div><div class="b"><i style="width:${v/m*100}%"></i></div></div>`).join('')||'<div class="mut sm">لا بيانات بعد</div>'};
const SCREENS={today:'اليوم',leagues:'الدوريات',myteam:'فريقي',videos:'الفيديوهات',home:'الرئيسية',matches:'الماتشات',watch:'البث',news:'الأخبار',more:'حسابي',detail:'تفاصيل ماتش',predict:'التوقعات',standings:'الترتيب'};

/* ---------- نظرة عامة ---------- */
R.overview=async el=>{
  const today=new Date();today.setHours(0,0,0,0);
  const [users,active,comments,open,gen,upd]=await Promise.all([
    db.count('users').catch(()=>null),db.count('users',{where:[['last_seen','>=',today]]}).catch(()=>null),
    db.count('comments').catch(()=>null),db.count('reports',{where:[['status','==','open']]}).catch(()=>null),
    db.get('settings','general').catch(()=>null),db.get('settings','update').catch(()=>null)]);
  const bd=$('#repBadge');if(open){bd.textContent=open;bd.classList.remove('hide')}else bd.classList.add('hide');
  const k=(l,v,d,ic,cl='')=>`<div class="card kpi"><div class="top-row"><div class="ic ${cl}"><svg class="i"><use href="${ic}"/></svg></div></div><div class="lb">${l}</div><div class="v num">${v??'—'}</div><div class="dl">${d}</div></div>`;
  let au='';if(role==='owner'){try{au=(await db.list('audit',{orderBy:'at',limit:7})).map(a=>`<tr><td class="dim sm">${when(a.at)}</td><td>${esc(a.by||'—')}</td><td>${esc(a.action)}</td></tr>`).join('')}catch(e){}}
  const maint=gen&&gen.maintenance;
  el.innerHTML=`<div class="grid g4">
    ${k('المستخدمين',users,'إجمالي الحسابات','#i-users')}
    ${k('نشطين النهاردة',active,'فتحوا التطبيق','#i-chart','g')}
    ${k('التعليقات',comments,'كل التعليقات','#i-doc','b')}
    ${k('إبلاغات معلّقة',open,open?'محتاجة مراجعة':'مفيش حاجة مفتوحة','#i-flag',open?'y':'g')}</div>
  <div class="grid g2e">
    <div class="card"><h3><svg class="i"><use href="#i-shield"/></svg>حالة النظام</h3>
      <div class="sw"><div class="t">وضع الصيانة<small>${maint?'التطبيق مقفول دلوقتي للمستخدمين':'التطبيق شغال عادي'}</small></div><span class="tag ${maint?'t-y':'t-g'}">${maint?'مفعّل':'مقفول'}</span></div>
      <div class="sw"><div class="t">النسخة المنشورة<small>${upd&&upd.version_name?('كود '+esc(upd.version_code)+' · '+esc(when(upd.updated))):'مفيش تحديث منشور'}</small></div><span class="tag ${upd&&upd.version_name?'t-o':'t-m'}">${upd&&upd.version_name?esc(upd.version_name):'—'}</span></div>
      <div class="sw"><div class="t">أقل نسخة مسموحة<small>الأقل من كده بيتطلب منه تحديث</small></div><span class="tag t-m num">${esc(gen&&gen.min_version||0)}</span></div>
      <div class="sw"><div class="t">الاتصال<small>Firestore · مشروع mal3ab-live-b023e</small></div><span class="tag t-g">متصل</span></div>
      <div class="row" style="margin-top:14px">${can('editor')?`<button class="btn s" data-g="matches">إدارة الماتشات</button><button class="btn o s" data-g="notify">إرسال إشعار</button>`:''}${can('mod')?'<button class="btn o s" data-g="reports">الإبلاغات</button>':''}</div>
    </div>
    <div class="card"><h3><svg class="i"><use href="#i-log"/></svg>آخر العمليات<span class="sp"></span>${role==='owner'?'<button class="btn o xs" data-g="audit">الكل</button>':''}</h3>${role==='owner'?tbl(['الوقت','المشرف','العملية'],au):'<p class="sm dim" style="margin:0">سجل العمليات متاح للأدمن الرئيسي بس.</p>'}</div>
  </div>
  <p class="sm dim">الأرقام دي من Firestore مباشرة، من غير تخمين ولا أرقام تجريبية.</p>`;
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
    return `<tr><td class="num dim sm">${new Date(m.utc_date).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Cairo'})}</td><td><b>${esc(m.home.name_ar||m.home.name)}</b> <span class="dim">×</span> <b>${esc(m.away.name_ar||m.away.name)}</b></td><td class="sm mut">${esc(m.competition.name)}</td><td class="num">${sc}</td><td class="sm">${ch?esc(ch)+(o.channel?' <span class="tag t-b">يدوي</span>':''):'<span class="tag t-y">ناقصة</span>'}</td><td class="sm">${cm?esc(cm):'<span class="tag t-y">ناقص</span>'}</td><td>${o.watch_url?'<span class="tag t-g">رابط</span>':'<span class="dim">—</span>'}</td><td><button class="btn o xs" data-k="${esc(k)}">تعديل</button></td></tr>`}).join('');
  el.innerHTML=`<div class="warn"><svg class="i"><use href="#i-alert"/></svg><div>التعديل بيتحفظ كـ override بيغلب الجدول التلقائي. رابط المشاهدة للمصادر الرسمية أو المرخّصة فقط (يوتيوب لايف رسمي أو بث تملكه). النظام ما بيدوّرش على روابط ولا بيقترحها.</div></div>
  <div class="card tbl"><h3><svg class="i"><use href="#i-ball"/></svg>ماتشات ${esc(sel)}<span class="sp"></span><select id="dsel" style="width:180px">${days.map(d=>`<option ${d===sel?'selected':''}>${d}</option>`).join('')}</select></h3>${tbl(['الوقت','الماتش','البطولة','السكور','القناة','المعلق','مشاهدة',''],rows)}</div>`;
  $('#dsel').onchange=e=>{el.dataset.day=e.target.value;R.matches(el)};
  $$('[data-k]',el).forEach(b=>b.onclick=()=>{const m=list.find(x=>tvKey(x)===b.dataset.k);editMatch(m,tv[b.dataset.k]||{},()=>R.matches(el))});
};
function editMatch(m,o,done){const k=tvKey(m);const f=m.tv||{};
  modal(`${esc(m.home.name_ar||m.home.name)} <span class="dim">×</span> ${esc(m.away.name_ar||m.away.name)}`,
  `<div class="f2"><div><label>القناة الناقلة</label><input id="f-ch" value="${esc(o.channel||'')}" placeholder="${esc(Array.isArray(f.channels)?f.channels.join(' • '):f.channels||'من الجدول التلقائي')}"></div>
  <div><label>المعلق</label><input id="f-cm" value="${esc(o.commentator||'')}" placeholder="${esc(f.commentator||'')}"></div></div>
  <label>الملعب</label><input id="f-vn" value="${esc(o.venue||'')}" placeholder="${esc(f.venue||'')}">
  <h4>زر المشاهدة</h4>
  <label>العنوان<span class="hint">مثال: البث الرسمي على يوتيوب</span></label><input id="f-wt" maxlength="80" value="${esc(o.watch_title||'')}">
  <label>الرابط<span class="hint">لازم يبدأ بـ https ومصدر رسمي أو مرخّص</span></label><input id="f-wu" dir="ltr" value="${esc(o.watch_url||'')}" placeholder="https://www.youtube.com/watch?v=...">
  <div class="err" id="f-er"></div>`,
  `<button class="btn d s" id="f-clr">مسح كل التعديلات</button><span class="sp" style="flex:1"></span><button class="btn o" id="f-no">إلغاء</button><button class="btn" id="f-ok">حفظ</button>`);
  $('#f-no').onclick=closeModal;
  $('#f-ok').onclick=()=>guard(async()=>{const wu=$('#f-wu').value.trim(),wt=$('#f-wt').value.trim();
    if(wu&&!isHttps(wu)){$('#f-er').textContent='الرابط لازم يبدأ بـ https://';return}
    if(wu&&!wt){$('#f-er').textContent='اكتب عنوان للزر';return}
    await db.set('match_tv',k,{channel:$('#f-ch').value.trim(),commentator:$('#f-cm').value.trim(),venue:$('#f-vn').value.trim(),watch_title:wt,watch_url:wu,updated_at:db.now()});
    await audit(`تعديل ماتش ${m.home.name} × ${m.away.name}`+(wu?' (رابط مشاهدة)':''));closeModal();toast('اتحفظ');done()});
  $('#f-clr').onclick=async()=>{if(await confirmBox('مسح التعديلات','هيرجع الماتش للبيانات التلقائية.',true,'مسح'))guard(async()=>{await db.del('match_tv',k);await audit('مسح تعديلات '+k);closeModal();done()})};
}
/* ---------- المحتوى ---------- */
R.content=async el=>{
  const tab=el.dataset.tab||'news';el.dataset.tab=tab;
  const tabs=`<div class="tabs">${[['news','الأخبار'],['banners','البنرات والإعلانات'],['videos','الفيديوهات الرسمية']].map(([k,l])=>`<button data-t="${k}" class="${k===tab?'on':''}">${l}</button>`).join('')}</div>`;
  let body='';
  if(tab==='news'){const a=await db.list('news',{orderBy:'published_at',limit:50});
    body=`<div class="grid g2"><div class="card tbl"><h3><svg class="i"><use href="#i-doc"/></svg>الأخبار المنشورة<span class="sp"></span><span class="tag t-m num">${a.length}</span></h3>${tbl(['العنوان','التصنيف','التاريخ',''],a.map(x=>`<tr><td class="ellip">${esc(x.title)}</td><td><span class="tag t-m">${esc(x.category||'—')}</span></td><td class="dim sm">${when(x.published_at)}</td><td><button class="btn d xs" data-del="news:${esc(x.id)}:${esc(x.title)}">حذف</button></td></tr>`).join(''))}</div>
    <div class="card"><h3><svg class="i"><use href="#i-plus"/></svg>خبر جديد</h3><label>العنوان</label><input id="n-t"><label>الملخص</label><textarea id="n-s"></textarea><div class="f2"><div><label>التصنيف</label><input id="n-c" value="عام"></div><div><label>رابط المصدر (اختياري)</label><input id="n-u" dir="ltr" placeholder="https://"></div></div><div class="err" id="n-e"></div><button class="btn wide" id="n-ok" style="margin-top:6px">نشر الخبر</button></div></div>`}
  if(tab==='banners'){const a=await db.list('banners');
    body=`<div class="grid g2"><div class="card tbl"><h3><svg class="i"><use href="#i-flag"/></svg>البنرات والإعلانات</h3>${tbl(['العنوان','الحالة','ينتهي',''],a.map(x=>`<tr><td class="ellip">${esc(x.title)}</td><td><span class="tag ${x.active?'t-g':'t-m'}">${x.active?'نشط':'موقوف'}</span></td><td class="dim sm">${esc(x.expires||'—')}</td><td><button class="btn o xs" data-tog="${esc(x.id)}:${x.active?0:1}">${x.active?'إيقاف':'تفعيل'}</button> <button class="btn d xs" data-del="banners:${esc(x.id)}:${esc(x.title)}">حذف</button></td></tr>`).join(''))}</div>
    <div class="card"><h3><svg class="i"><use href="#i-plus"/></svg>إعلان جديد</h3><div class="phone"><div class="ban"><div class="ttl">📢 إعلان</div><b id="pv-t">العنوان</b><div class="bd" id="pv-b">النص</div></div></div><label>العنوان</label><input id="b-t"><label>النص</label><textarea id="b-b"></textarea><div class="f2"><div><label>رابط (اختياري)</label><input id="b-u" dir="ltr" placeholder="https://"></div><div><label>ينتهي في</label><input id="b-x" type="date"></div></div><div class="err" id="b-e"></div><button class="btn wide" id="b-ok" style="margin-top:6px">نشر البنر</button></div></div>`}
  if(tab==='videos'){let vids=[];try{vids=(await (await fetch(HL+'?t='+Date.now())).json()).videos.slice(0,40)}catch(e){}
    const pins={};(await db.list('video_pins').catch(()=>[])).forEach(p=>pins[p.id]=p);
    body=`<div class="card tbl"><h3><svg class="i"><use href="#i-doc"/></svg>الفيديوهات الرسمية<span class="sp"></span><span class="tag t-m num">${vids.length}</span></h3>${tbl(['الفيديو','القناة','الحالة',''],vids.map(v=>{const p=pins[v.id];return `<tr><td class="ellip">${esc(v.title)}</td><td class="sm mut">${esc(v.channel)}</td><td>${p?`<span class="tag ${p.mode==='pin'?'t-g':'t-r'}">${p.mode==='pin'?'مثبّت':'مخفي'}</span>`:'<span class="tag t-m">عادي</span>'}</td><td><button class="btn o xs" data-vp="${esc(v.id)}:pin">تثبيت</button> <button class="btn o xs" data-vp="${esc(v.id)}:hide">إخفاء</button> ${p?`<button class="btn o xs" data-vp="${esc(v.id)}:none">إلغاء</button>`:''}</td></tr>`}).join(''))}<p class="sm dim" style="margin-bottom:0">الفيديوهات بتيجي من القنوات الرسمية على يوتيوب أوتوماتيك.</p></div>`}
  el.innerHTML=tabs+body;
  $$('[data-t]',el).forEach(b=>b.onclick=()=>{el.dataset.tab=b.dataset.t;R.content(el)});
  $$('[data-del]',el).forEach(b=>b.onclick=async()=>{const i=b.dataset.del.indexOf(':'),j=b.dataset.del.indexOf(':',i+1);const c=b.dataset.del.slice(0,i),id=b.dataset.del.slice(i+1,j),t=b.dataset.del.slice(j+1);if(await confirmBox('تأكيد الحذف',`حذف «${t}» نهائيًا؟`,true,'حذف'))guard(async()=>{await db.del(c,id);await audit(`حذف ${c}: ${t}`);toast('اتحذف');R.content(el)})});
  $$('[data-tog]',el).forEach(b=>b.onclick=()=>guard(async()=>{const [id,v]=b.dataset.tog.split(':');await db.set('banners',id,{active:v==='1'});await audit('تغيير حالة بنر');R.content(el)}));
  $$('[data-vp]',el).forEach(b=>b.onclick=()=>guard(async()=>{const [id,m]=b.dataset.vp.split(':');if(m==='none')await db.del('video_pins',id);else await db.set('video_pins',id,{mode:m,at:db.now()});await audit(`فيديو ${id}: ${m}`);R.content(el)}));
  if($('#n-ok'))$('#n-ok').onclick=()=>guard(async()=>{const t=$('#n-t').value.trim(),u=$('#n-u').value.trim();if(!t){$('#n-e').textContent='اكتب العنوان';return}if(u&&!isHttps(u)){$('#n-e').textContent='الرابط لازم https';return}
    await db.add('news',{title:t,summary:$('#n-s').value.trim(),category:$('#n-c').value.trim(),source:'هدّاف',url:u,published_at:db.now()});await audit('نشر خبر: '+t);toast('اتنشر');R.content(el)});
  if($('#b-ok')){$('#b-t').oninput=()=>$('#pv-t').textContent=$('#b-t').value||'العنوان';$('#b-b').oninput=()=>$('#pv-b').textContent=$('#b-b').value||'النص';
    $('#b-ok').onclick=()=>guard(async()=>{const t=$('#b-t').value.trim(),u=$('#b-u').value.trim();if(!t){$('#b-e').textContent='اكتب العنوان';return}if(u&&!isHttps(u)){$('#b-e').textContent='الرابط لازم https';return}
      await db.add('banners',{title:t,body:$('#b-b').value.trim(),url:u,expires:$('#b-x').value,active:true,created_at:db.now()});await audit('نشر بنر: '+t);toast('اتنشر');R.content(el)})}
};
/* ---------- الإشعارات ---------- */
R.notify=async el=>{
  const a=await db.list('notifications',{orderBy:'createdAt',limit:25});
  el.innerHTML=`<div class="grid g2e" style="margin-bottom:16px">
    <div class="card"><h3><svg class="i"><use href="#i-bell"/></svg>رسالة جديدة لكل المستخدمين</h3>
      <label>العنوان<span class="hint">حتى ٨٠ حرف — بيظهر بارز في الإشعار</span></label><input id="p-t" maxlength="80" placeholder="مثال: نسخة جديدة 2.7.25 نزلت">
      <label>النص<span class="hint">حتى ٣٠٠ حرف — جملة أو جملتين بس</span></label><textarea id="p-b" maxlength="300" placeholder="إيه الجديد وإيه اللي محتاج يعمله"></textarea>
      <div class="row between sm dim" style="margin-top:4px"><span class="num" id="p-c1">0/80</span><span class="num" id="p-c2">0/300</span></div>
      <div class="sw" style="margin-top:10px"><div class="t">إشعار على الموبايل كمان<small>بيوصل للشاشة حتى لو التطبيق مقفول — خلال نص ساعة تقريبًا</small></div><div class="tg on" id="p-push" role="switch" aria-checked="true"></div></div>
      <div class="err" id="p-e"></div>
      <button class="btn wide" id="p-ok" style="margin-top:8px">معاينة وإرسال</button>
    </div>
    <div class="card"><h3><svg class="i"><use href="#i-info"/></svg>إيه اللي بيوصل للمستخدم فعلًا</h3>
      <div class="sw"><div class="t">داخل التطبيق<small>فوري: بيظهر في قائمة إشعارات التطبيق أول ما يفتحه أو وهو شغال.</small></div><span class="tag t-g">مضمون</span></div>
      <div class="sw"><div class="t">إشعار على الموبايل<small>بيتبعت من الـ GitHub Action المجاني اللي بيشتغل كل ٣٠ دقيقة، للأجهزة اللي مفعّلة الإشعارات. ممكن يتأخر لحد نص ساعة.</small></div><span class="tag t-y">حسب الجهاز</span></div>
      <div class="sw"><div class="t">إشعارات الماتشات<small>تلقائية للماتشات المهمة وفرق المستخدم المفضلة — مش من اللوحة، من نفس الـ Action.</small></div><span class="tag t-b">تلقائي</span></div>
      <div class="phone" style="margin-top:14px"><div class="ban"><div class="ttl"><svg class="i" style="width:13px;height:13px"><use href="#i-flame"/></svg> هدّاف</div><b id="pv2-t">عنوان الإشعار</b><div class="bd" id="pv2-b">نص الإشعار</div><div class="mt">دلوقتي</div></div></div>
    </div></div>
  <div class="card tbl"><h3><svg class="i"><use href="#i-log"/></svg>الرسائل السابقة<span class="sp"></span><span class="tag t-m num">${a.length}</span></h3>${tbl(['الرسالة','النص','الوقت',''],a.map(x=>`<tr><td><b>${esc(x.title)}</b></td><td class="sm mut ellip">${esc(x.body||'')}</td><td class="dim sm">${when(x.createdAt)}</td><td><button class="btn d xs" data-del="${esc(x.id)}:${esc(x.title)}">حذف</button></td></tr>`).join(''))}</div>`;
  const sync=()=>{$('#p-c1').textContent=$('#p-t').value.length+'/80';$('#p-c2').textContent=$('#p-b').value.length+'/300';$('#pv2-t').textContent=$('#p-t').value||'عنوان الإشعار';$('#pv2-b').textContent=$('#p-b').value||'نص الإشعار'};
  $('#p-t').oninput=sync;$('#p-b').oninput=sync;$('#p-push').onclick=()=>{const t=$('#p-push');t.classList.toggle('on');t.setAttribute('aria-checked',t.classList.contains('on'))};
  $('#p-ok').onclick=async()=>{const t=$('#p-t').value.trim(),b=$('#p-b').value.trim();if(!t||!b){$('#p-e').textContent='اكتب العنوان والنص';return}
    const push=$('#p-push').classList.contains('on');
    if(!await confirmBox('إرسال لكل المستخدمين',`«${t}» — ${b}${push?' · هيتبعت كمان إشعار على الموبايل':''}`,false,'إرسال'))return;
    const btn=$('#p-ok');busy(btn,true,'بيبعت…');
    try{
      await db.add('notifications',{title:t,body:b,createdAt:db.now()});
      let pushOk=false,pushErr='';
      if(push){try{await db.set('settings','push_'+Date.now(),{kind:'push',title:t,body:b,status:'pending',createdAt:db.now(),by:me.email},false);pushOk=true}catch(e){pushErr=e.code||e.message}}
      const tag=push?(pushOk?' (+push)':' (push فشل)'):'';
      await audit('إشعار لكل المستخدمين: '+t+tag);
      if(push&&!pushOk) toast('الإشعار داخل التطبيق اتبعت. إشعار الموبايل مش اتبعت: '+pushErr,'err');
      else toast(push?'اتبعت داخل التطبيق وعلى الموبايل':'اتبعت داخل التطبيق');
      R.notify(el);
    }finally{busy(btn,false)}
  };
  $$('[data-del]',el).forEach(b=>b.onclick=async()=>{const i=b.dataset.del.indexOf(':');const id=b.dataset.del.slice(0,i),t=b.dataset.del.slice(i+1);if(await confirmBox('حذف الإشعار',`حذف «${t}» من قائمة إشعارات المستخدمين؟`,true,'حذف'))guard(async()=>{await db.del('notifications',id);await audit('حذف إشعار: '+t);R.notify(el)})});
};
/* ---------- المستخدمين ---------- */
R.users=async el=>{
  const a=await db.list('users',{orderBy:'created_at',limit:200});
  el.innerHTML=`<div class="card tbl"><h3><svg class="i"><use href="#i-users"/></svg>المستخدمين<span class="sp"></span><input id="us" style="width:220px" placeholder="بحث بالاسم"></h3><div id="ut"></div>
  <p class="sm dim">الحظر بيمنع التعليق والتوقع والتصويت على الـ uid ده. المستخدم ممكن يمسح التطبيق ويرجع بهوية جديدة، فالحظر مش نهائي ١٠٠٪.</p></div>`;
  const draw=()=>{const q=$('#us').value.trim();$('#ut').innerHTML=tbl(['المستخدم','انضم','آخر ظهور','الحالة',''],a.filter(u=>!q||(u.nick||'').includes(q)).map(u=>`<tr><td><div class="cell-main"><span class="av">${esc((u.nick||'?')[0])}</span><b>${esc(u.nick||u.id)}</b></div></td><td class="dim sm">${when(u.created_at)}</td><td class="dim sm">${ago(u.last_seen)}</td><td><span class="tag ${u.banned?'t-r':'t-g'}">${u.banned?'محظور':'نشط'}</span></td><td>${u.banned?`<button class="btn o xs" data-ub="${esc(u.id)}:0:${esc(u.nick||'')}">فك الحظر</button>`:`<button class="btn d xs" data-ub="${esc(u.id)}:1:${esc(u.nick||'')}">حظر</button>`}</td></tr>`).join(''));
    $$('[data-ub]',el).forEach(b=>b.onclick=async()=>{const [id,v,n]=b.dataset.ub.split(':');if(await confirmBox(v==='1'?'حظر مستخدم':'فك الحظر',v==='1'?`${n}: مش هيقدر يكتب تعليقات أو توقعات أو يصوّت.`:`${n}: هيرجع يقدر يشارك.`,v==='1',v==='1'?'حظر':'فك الحظر'))guard(async()=>{await db.set('users',id,{banned:v==='1',banned_at:db.now(),banned_by:me.email});await audit(`${v==='1'?'حظر':'فك حظر'} ${n}`);toast(v==='1'?'اتحظر':'اتفك الحظر');R.users(el)})})};
  draw();$('#us').oninput=draw;
};
/* ---------- الإبلاغات والتعليقات ---------- */
R.reports=async el=>{
  const tab=el.dataset.tab||'rep';el.dataset.tab=tab;
  const tabs=`<div class="tabs"><button data-t="rep" class="${tab==='rep'?'on':''}">إبلاغات معلّقة</button><button data-t="cm" class="${tab==='cm'?'on':''}">آخر التعليقات</button></div>`;
  let body='';
  if(tab==='rep'){const rs=await db.list('reports',{where:[['status','==','open']],limit:50});const rows=[];
    for(const r of rs){const c=await db.get('comments',r.comment_id).catch(()=>null);rows.push(`<tr><td class="ellip">${c?esc(c.text):'<span class="dim">اتمسح</span>'}</td><td class="sm mut">${c?esc(c.nick):''}</td><td><span class="tag t-y">${esc(r.reason)}</span></td><td class="dim sm">${when(r.created_at)}</td><td><button class="btn o xs" data-dis="${esc(r.id)}">تجاهل</button> ${c?`<button class="btn d xs" data-hide="${esc(r.id)}:${esc(c.id)}">إخفاء التعليق</button>`:''}</td></tr>`)}
    body=rs.length?`<div class="card tbl"><h3><svg class="i"><use href="#i-flag"/></svg>إبلاغات التعليقات<span class="sp"></span><span class="tag t-y num">${rs.length}</span></h3>${tbl(['التعليق','الكاتب','السبب','الوقت',''],rows.join(''))}</div>`:empty('مفيش إبلاغات معلّقة','كل حاجة اتراجعت','#i-check')}
  else{const cs=await db.list('comments',{orderBy:'created_at',limit:50});
    body=`<div class="card tbl"><h3><svg class="i"><use href="#i-doc"/></svg>آخر التعليقات</h3>${tbl(['التعليق','الكاتب','الوقت','الحالة',''],cs.map(c=>`<tr><td class="ellip">${esc(c.text)}</td><td class="sm mut">${esc(c.nick)}</td><td class="dim sm">${when(c.created_at)}</td><td><span class="tag ${c.hidden?'t-r':'t-g'}">${c.hidden?'مخفي':'ظاهر'}</span></td><td><button class="btn o xs" data-tg="${esc(c.id)}:${c.hidden?0:1}">${c.hidden?'إظهار':'إخفاء'}</button> <button class="btn d xs" data-dc="${esc(c.id)}">حذف</button></td></tr>`).join(''))}</div>`}
  el.innerHTML=tabs+body+`<p class="sm dim">القواعد بتنفذ: مفيش كتابة بدون تسجيل، حدود في الشكل والطول، والمستخدم يمسح تعليقه هو. مفيش فلترة ألفاظ تلقائية ولا rate limit حقيقي، فالمراجعة يدوية من هنا.</p>`;
  $$('[data-t]',el).forEach(b=>b.onclick=()=>{el.dataset.tab=b.dataset.t;R.reports(el)});
  $$('[data-dis]',el).forEach(b=>b.onclick=()=>guard(async()=>{await db.set('reports',b.dataset.dis,{status:'dismissed'});toast('اتجاهل');R.reports(el)}));
  $$('[data-hide]',el).forEach(b=>b.onclick=async()=>{const [r,c]=b.dataset.hide.split(':');if(await confirmBox('إخفاء التعليق','التعليق مش هيظهر للمستخدمين.',true,'إخفاء'))guard(async()=>{await db.set('comments',c,{hidden:true});await db.set('reports',r,{status:'done'});await audit('إخفاء تعليق (إبلاغ)');R.reports(el)})});
  $$('[data-tg]',el).forEach(b=>b.onclick=()=>guard(async()=>{const [c,v]=b.dataset.tg.split(':');await db.set('comments',c,{hidden:v==='1'});await audit('تغيير ظهور تعليق');R.reports(el)}));
  $$('[data-dc]',el).forEach(b=>b.onclick=async()=>{if(await confirmBox('حذف التعليق','هيتمسح نهائيًا.',true,'حذف'))guard(async()=>{await db.del('comments',b.dataset.dc);await audit('حذف تعليق');R.reports(el)})});
};
/* ---------- التحليلات ---------- */
R.analytics=async el=>{
  const days=[...Array(7)].map((_,i)=>cairoDay(Date.now()-(6-i)*864e5));
  const per=await Promise.all(days.map(d=>db.subList(['stats',d,'screens']).catch(()=>[])));
  const tot={};per.forEach(p=>p.forEach(s=>tot[s.id]=(tot[s.id]||0)+(s.n||0)));
  const dayTot=days.map((d,i)=>[d.slice(5),per[i].reduce((a,s)=>a+(s.n||0),0)]);
  const sc=Object.entries(tot).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[SCREENS[k]||k,v]);
  const users=await db.count('users').catch(()=>null);
  const total=dayTot.reduce((a,x)=>a+x[1],0);
  el.innerHTML=`<div class="grid g3">
    <div class="card kpi"><div class="top-row"><div class="ic"><svg class="i"><use href="#i-users"/></svg></div></div><div class="lb">المستخدمين</div><div class="v num">${users??'—'}</div><div class="dl">إجمالي الحسابات</div></div>
    <div class="card kpi"><div class="top-row"><div class="ic g"><svg class="i"><use href="#i-chart"/></svg></div></div><div class="lb">مشاهدات الشاشات (٧ أيام)</div><div class="v num">${total}</div><div class="dl">آخر ٧ أيام</div></div>
    <div class="card kpi"><div class="top-row"><div class="ic y"><svg class="i"><use href="#i-ball"/></svg></div></div><div class="lb">أكتر شاشة</div><div class="v" style="font-size:21px">${esc(sc[0]?sc[0][0]:'—')}</div><div class="dl">${sc[0]?sc[0][1]+' مشاهدة':'لا بيانات'}</div></div></div>
  <div class="grid g2e"><div class="card"><h3><svg class="i"><use href="#i-chart"/></svg>الشاشات الأكثر استخدامًا</h3>${hbar(sc)}</div><div class="card"><h3><svg class="i"><use href="#i-up"/></svg>مشاهدات يومية</h3>${bars(dayTot)}</div></div>
  <p class="sm dim">أرقام تقريبية: التطبيق بيسجل أول فتحة لكل شاشة في الجلسة بس (عشان حصة الكتابة المجانية). مش بديل Google Analytics.</p>`;
};
/* ---------- الإعدادات ---------- */
const FEATS=[['leagues','الدوريات'],['videos','الفيديوهات الرسمية'],['predictions','التوقعات'],['comments','التعليقات والتصويت'],['banners','البنرات والإعلانات'],['playerPages','صفحة اللاعب'],['transfers','أخبار الانتقالات'],['fantasy','الفانتزي المصغّر'],['teamForm','حالة الفريق (آخر 5 نتائج)'],['prematchPoll','استفتاء قبل الماتش'],['googleLogin','تسجيل الدخول بجوجل']];
const THEMES_DEF=[['newyear','رأس السنة ✨','2026-12-31','2027-01-02'],['christmas','كريسماس 🎄','2026-12-20','2027-01-07'],['ramadan','رمضان 🌙','',''],['eid','العيد 🎉','','']];
function themeCard(th){
  const t=th||{},themes=t.themes||{};
  return `<div class="card" style="grid-column:1/-1"><h3><svg class="i"><use href="#i-bell"/></svg>الثيمات الموسمية</h3>
  <div class="sw"><div class="t">تشغيل الثيمات<small>لو مقفول، التطبيق بيرجع للشكل العادي فورًا</small></div><div class="tg ${t.enabled!==false?'on':''}" id="th-on" role="switch"></div></div>
  <label>الثيم الشغّال<span class="hint">«تلقائي» بيفعّل الثيم اللي تاريخ النهاردة جوه نافذته</span></label>
  <select id="th-active">${[['auto','تلقائي — حسب التاريخ'],['christmas','كريسماس 🎄'],['ramadan','رمضان 🌙'],['eid','العيد 🎉'],['newyear','رأس السنة ✨']].map(([k,l])=>`<option value="${k}" ${((t.active||'auto')===k)?'selected':''}>${l}</option>`).join('')}</select>
  ${THEMES_DEF.map(([k,l,df,dt])=>{const w=themes[k]||{};return `<div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--line)">
    <div class="sw"><div class="t">${l}</div><div class="tg ${w.enabled!==false?'on':''}" data-th="${k}" role="switch"></div></div>
    <div class="f2"><div><label>من تاريخ</label><input type="date" id="th-from-${k}" value="${esc(w.from||df)}"></div>
    <div><label>لحد تاريخ</label><input type="date" id="th-to-${k}" value="${esc(w.to||dt)}"></div></div></div>`}).join('')}
  <div class="sw"><div class="t">ثلج في الخلفية</div><div class="tg ${t.snow!==false?'on':''}" id="th-snow" role="switch"></div></div>
  <div class="sw"><div class="t">كروت الماتشات بشكل كروت هدايا</div><div class="tg ${t.gift!==false?'on':''}" id="th-gift" role="switch"></div></div>
  <div class="sw"><div class="t">قسم ماتشات الأعياد في الرئيسية</div><div class="tg ${t.section!==false?'on':''}" id="th-sec" role="switch"></div></div>
  <div style="margin-top:16px"><button class="btn wide" id="th-ok">حفظ الثيمات</button></div>
  <p class="sm dim" style="margin-top:8px">التطبيق بيقرا الإعداد ده لحظيًا: الثيم بيتغيّر عند المستخدمين من غير تحديث، وبيقف لوحده بعد آخر يوم. الثيم من غير تاريخين مش هيتفعّل تلقائي — لازم تختاره يدوي.</p></div>`;
}
R.settings=async el=>{
  const g=(await db.get('settings','general'))||{};const f=g.features||{};const th=(await db.get('settings','theme'))||{};
  el.innerHTML=`<div class="grid g2e"><div class="card"><h3><svg class="i"><use href="#i-gear"/></svg>التشغيل</h3>
  <div class="sw"><div class="t">وضع الصيانة<small>يقفل التطبيق برسالة للمستخدمين</small></div><div class="tg ${g.maintenance?'on':''}" id="s-m" role="switch"></div></div>
  <label>رسالة الصيانة</label><input id="s-mm" value="${esc(g.maintenance_msg||'التطبيق في صيانة قصيرة، راجع بعد شوية')}">
  <label>الحد الأدنى للإصدار (versionCode)<span class="hint">أي إصدار أقل من كده التطبيق بيطلب منه تحديث — ومينفعش تكون أكبر من آخر إصدار منشور</span></label><input id="s-v" type="number" value="${esc(g.min_version||0)}">
  <label>إعلان الرئيسية (اختياري)</label><textarea id="s-a">${esc(g.announcement||'')}</textarea></div>
  <div class="card"><h3><svg class="i"><use href="#i-check"/></svg>تشغيل/إيقاف الميزات</h3>${FEATS.map(([k,l])=>`<div class="sw"><div class="t">${l}</div><div class="tg ${f[k]!==false?'on':''}" data-f="${k}" role="switch"></div></div>`).join('')}<div style="margin-top:16px"><button class="btn wide" id="s-ok">حفظ الإعدادات</button></div></div>${themeCard(th)}</div>
  <p class="sm dim">الإعدادات دي بيقراها التطبيق. الميزات اللي لسه مش في إصدار المستخدم بتتجاهلها نسخته لحد ما يحدّث.</p>`;
  $$('.tg',el).forEach(t=>t.onclick=()=>t.classList.toggle('on'));
  $('#s-ok').onclick=async()=>{const m=$('#s-m').classList.contains('on');if(m&&!await confirmBox('تفعيل الصيانة','التطبيق هيتقفل عند كل المستخدمين لحد ما توقفها.',true,'تفعيل'))return;
    guard(async()=>{const features={};$$('[data-f]',el).forEach(t=>features[t.dataset.f]=t.classList.contains('on'));
      let mv=parseInt($('#s-v').value)||0;let note='';
      const up=(await db.get('settings','update'))||{};const pub=parseInt(up.version_code,10)||0;
      if(mv>0&&pub>0&&mv>pub){mv=pub;$('#s-v').value=String(pub);note=' • أقل نسخة مسموحة اتظبطت على آخر إصدار منشور ('+pub+')'}else if(mv>0&&!pub){mv=0;$('#s-v').value='0';note=' • مفيش إصدار منشور لسه، فالأقل نسخة مسموحة رجعت صفر'}
      await db.set('settings','general',{maintenance:m,maintenance_msg:$('#s-mm').value.trim(),min_version:mv,announcement:$('#s-a').value.trim(),features});await audit('تعديل إعدادات التطبيق');toast('اتحفظ'+note)})};
  $('#th-ok').onclick=()=>guard(async()=>{
    const themes={};
    THEMES_DEF.forEach(([k])=>{const tg=$('[data-th="'+k+'"]',el);themes[k]={enabled:!!(tg&&tg.classList.contains('on')),from:($('#th-from-'+k).value||''),to:($('#th-to-'+k).value||'')}});
    const active=$('#th-active').value;
    await db.set('settings','theme',{enabled:$('#th-on').classList.contains('on'),active,themes,snow:$('#th-snow').classList.contains('on'),gift:$('#th-gift').classList.contains('on'),section:$('#th-sec').classList.contains('on'),updated:db.now(),by:(me&&me.email)||'—'});
    await audit('تعديل الثيمات الموسمية');toast('الثيمات اتحفظت');
  });
};
/* ---------- تحديثات التطبيق ---------- */
const CHUNK=600*1024, MAX_APK=24*1024*1024;
const b64Of=u8=>{let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return btoa(s)};
const hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
R.updates=async el=>{
  const u=(await db.get('settings','update'))||{};
  const cur=u.version_code?`<div class="card"><h3><svg class="i"><use href="#i-up"/></svg>المنشور حاليًا<span class="sp"></span><span class="tag t-g">منشور</span></h3>
    <div class="row" style="gap:18px"><div><div class="sm dim">الإصدار</div><div style="font-weight:800;font-size:19px">${esc(u.version_name||'')}</div></div><div><div class="sm dim">كود</div><div class="num" style="font-weight:700">${esc(u.version_code)}</div></div><div><div class="sm dim">الحجم</div><div class="num">${u.chunks?(u.size/1048576).toFixed(1)+' ميجا':(u.url?'رابط خارجي':'—')}</div></div><div><div class="sm dim">آخر تحديث</div><div class="sm">${when(u.updated)}</div></div></div>
    <pre style="white-space:pre-wrap;background:#100A0D;border:1px solid var(--line);border-radius:12px;padding:12px;margin-top:14px;font-family:inherit;font-size:12.5px;color:var(--muted)">${esc(u.notes||'')}</pre>
    <button class="btn d s" id="u-rm">إلغاء نشر التحديث</button></div>`:empty('مفيش تحديث منشور دلوقتي','المستخدمين مش هيشوفوا إشعار تحديث','#i-up');
  el.innerHTML=cur+`<div class="card"><h3><svg class="i"><use href="#i-plus"/></svg>نشر تحديث جديد</h3>
  <div class="f2"><div><label>رقم الإصدار (versionCode)<span class="hint">لازم يكون أكبر من الحالي</span></label><input id="u-vc" type="number" value="${esc((u.version_code||0)+1)}"></div>
  <div><label>اسم الإصدار</label><input id="u-vn" placeholder="2.7.25"></div></div>
  <label>إيه الجديد<span class="hint">بيظهر للمستخدم في التطبيق</span></label><textarea id="u-n"></textarea>
  <label>ملف التحديث APK<span class="hint">لحد ٢٤ ميجا — لازم موقّع بنفس مفتاح هدّاف</span></label><input id="u-f" type="file" accept=".apk,application/vnd.android.package-archive">
  <label>أو رابط تنزيل https بدل الرفع</label><input id="u-url" dir="ltr" placeholder="https://">
  <div id="u-p" class="sm mut" style="margin:8px 0"></div>
  <button class="btn wide" id="u-go">نشر التحديث</button></div>
  <p class="sm dim">التطبيق بيعرض «تحديثات» للمستخدمين اللي إصدارهم أقل. أندرويد بيسأل المستخدم يؤكد التثبيت، وبيرفض أي ملف مش موقّع بنفس المفتاح.</p>`;
  const rm=$('#u-rm');if(rm)rm.onclick=()=>guard(async()=>{if(!await confirmBox('إلغاء النشر','المستخدمين مش هيشوفوا التحديث تاني.',true,'إلغاء النشر'))return;await db.set('settings','update',{version_code:0,chunks:0,url:'',updated:db.now()});await audit('إلغاء نشر تحديث التطبيق');toast('اتلغى');R.updates(el)});
  $('#u-go').onclick=()=>guard(async()=>{
    const vc=parseInt($('#u-vc').value)||0,vn=$('#u-vn').value.trim(),notes=$('#u-n').value.trim(),file=$('#u-f').files[0],url=$('#u-url').value.trim();
    if(!vc||!vn)return toast('اكتب رقم واسم الإصدار','err');
    if(!file&&!isHttps(url))return toast('ارفع ملف APK أو حط رابط https','err');
    if(file&&file.size>MAX_APK)return toast('الملف أكبر من 24 ميجا','err');
    if(!await confirmBox('نشر التحديث',`الإصدار ${vn} هيظهر لكل المستخدمين. متأكد؟`,false,'نشر'))return;
    const P=$('#u-p'),btn=$('#u-go');busy(btn,true,'بيرفع…');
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
    }finally{busy(btn,false)}
  });
};
/* ---------- المشرفين ---------- */
const roleOptions=v=>`<option value="editor" ${v==='editor'?'selected':''}>محرر محتوى — ماتشات ومحتوى وإشعارات وتحليلات</option><option value="moderator" ${v==='moderator'?'selected':''}>مشرف تعليقات — مستخدمين وإبلاغات</option>`;
const roleTag=r=>`<span class="tag ${r==='owner'?'t-o':r==='editor'?'t-b':'t-m'}">${esc(ROLES[r]||r)}</span>`;
R.admins=async el=>{
  const [ad,rq]=await Promise.all([db.list('admins'),db.list('admin_requests')]);
  const own=ad.find(a=>a.id===OWNER_UID)||{};
  const others=ad.filter(a=>a.id!==OWNER_UID);
  const rows=`<tr><td><div class="cell-main"><span class="av">${esc((own.name||me.email||'م').charAt(0))}</span><div><b>${esc(own.name||'الأدمن الرئيسي')}</b><div class="sm dim" dir="ltr">${esc(me.email||own.email||'')}</div></div></div></td><td>${roleTag('owner')}</td><td class="dim sm">${own.at?when(own.at):'—'}</td><td><button class="btn o xs" data-ed="${OWNER_UID}">تعديل الاسم</button> <button class="btn o xs" data-self="1">الإيميل وكلمة السر</button></td></tr>`+
  others.map(a=>`<tr><td><div class="cell-main"><span class="av">${esc((a.name||a.email||'?').charAt(0))}</span><div><b>${esc(a.name||'—')}</b><div class="sm dim" dir="ltr">${esc(a.email||a.id)}</div></div></div></td><td>${roleTag(a.role)}</td><td class="dim sm">${a.at?when(a.at):'—'}</td><td><button class="btn o xs" data-ed="${esc(a.id)}">تعديل</button> <button class="btn o xs" data-mail="${esc(a.id)}">تغيير الإيميل</button> <button class="btn o xs" data-rs="${esc(a.email||'')}">رابط كلمة السر</button> <button class="btn d xs" data-rm="${esc(a.id)}:${esc(a.email||'')}">إزالة</button></td></tr>`).join('');
  el.innerHTML=`<div class="card tbl"><h3><svg class="i"><use href="#i-lock"/></svg>المشرفين<span class="sp"></span><button class="btn s" id="ad-new"><svg class="i" style="width:15px;height:15px"><use href="#i-plus"/></svg>إضافة مشرف</button></h3>
    ${tbl(['المشرف','الدور','اتضاف',''],rows)}</div>
  <div class="grid g2e">
    <div class="card"><h3><svg class="i"><use href="#i-info"/></svg>إيه اللي ممكن يتعمل من غير سيرفر</h3>
      <div class="sw"><div class="t">إيميل حسابك انت<small>من «حسابي والأمان»: بتبعت رابط تأكيد على الإيميل الجديد، وبعد ما تفتحه الإيميل بيتغيّر.</small></div><span class="tag t-g">رابط تأكيد</span></div>
      <div class="sw"><div class="t">إيميل مشرف تاني<small>اللوحة بتعمل حساب دخول جديد بالإيميل الجديد وتنقل الدور له، والحساب القديم بيفقد الصلاحية فورًا.</small></div><span class="tag t-y">حساب جديد</span></div>
      <div class="sw"><div class="t">كلمة سر مشرف تاني<small>بتتبعتله رسالة رسمية من Firebase فيها رابط يختار منه كلمة سر جديدة.</small></div><span class="tag t-y">رابط إيميل</span></div>
      <div class="sw"><div class="t">كلمة سرك انت<small>بتتغير فورًا من «حسابي والأمان» بكلمة السر الحالية.</small></div><span class="tag t-g">مباشر</span></div>
      <p class="sm dim" style="margin:10px 0 0">ده مش تقصير في اللوحة: تعديل إيميل أو كلمة سر حساب تاني محتاج مفتاح سيرفر، وانت طالب مفيش سيرفر مدفوع. الطرق اللي فوق كلها مجانية وبتشتغل من المتصفح.</p></div>
    <div class="card"><h3><svg class="i"><use href="#i-users"/></svg>طلبات الانضمام<span class="sp"></span>${rq.filter(r=>!ad.find(a=>a.id===r.id)).length?`<span class="tag t-y num">${rq.filter(r=>!ad.find(a=>a.id===r.id)).length}</span>`:''}</h3>
      ${rq.filter(r=>!ad.find(a=>a.id===r.id)).length?tbl(['الإيميل','الوقت',''],rq.filter(r=>!ad.find(a=>a.id===r.id)).map(r=>`<tr><td dir="ltr" class="ellip">${esc(r.email)}</td><td class="dim sm">${when(r.at)}</td><td><button class="btn xs" data-ok="${esc(r.id)}:${esc(r.email)}:moderator">مشرف تعليقات</button> <button class="btn o xs" data-ok="${esc(r.id)}:${esc(r.email)}:editor">محرر</button> <button class="btn d xs" data-no="${esc(r.id)}">رفض</button></td></tr>`).join('')):empty('مفيش طلبات جديدة','أي حد يعمل حساب ويحاول يدخل هيظهر هنا','#i-check')}
      <p class="sm dim" style="margin:10px 0 0">لو حد عنده حساب بالفعل: يدخل اللوحة مرة بإيميله، يظهر هنا، وبعدها تمنحه دور.</p></div>
  </div>`;

  const addBtn=$('#ad-new');
  addBtn.onclick=()=>{
    const pw=genPw();
    modal('إضافة مشرف جديد',`<label>الاسم</label><input id="m-n" maxlength="60" placeholder="اسم المشرف">
      <label>الإيميل<span class="hint">هو اللي هيستخدمه في الدخول، ولازم صندوق بريد حقيقي عشان الاسترجاع</span></label><input id="m-e" dir="ltr" type="email" placeholder="name@example.com">
      <label>الدور</label><select id="m-r">${roleOptions('moderator')}</select>
      <label>كلمة سر مؤقتة<span class="hint">بتظهر مرة واحدة — ابعتها له وهو يغيّرها من «حسابي»</span></label>
      <div class="row"><input id="m-p" dir="ltr" style="flex:1" value="${esc(pw)}"><button class="btn o s" id="m-g">توليد</button></div>
      <div class="err" id="m-er"></div>`,
      `<button class="btn o" id="m-c">إلغاء</button><button class="btn" id="m-ok">إنشاء الحساب</button>`);
    $('#m-g').onclick=()=>$('#m-p').value=genPw();$('#m-c').onclick=closeModal;
    $('#m-ok').onclick=async()=>{const n=$('#m-n').value.trim(),em=$('#m-e').value.trim().toLowerCase(),pw2=$('#m-p').value,r=$('#m-r').value;
      if(!n||!okEmail(em)||pw2.length<8){$('#m-er').textContent='اكتب الاسم وإيميل صحيح وكلمة سر ٨ حروف على الأقل';return}
      const b=$('#m-ok');busy(b,true,'بيعمل الحساب…');
      try{const uid=await db.createAccount(em,pw2);await db.set('admins',uid,{role:r,email:em,name:n,at:db.now()});await audit(`إضافة مشرف ${em} (${r})`);
        modal('اتعمل الحساب',`<p class="sm2 mut" style="margin:0 0 10px">${esc(n)} · <span dir="ltr">${esc(em)}</span> · ${esc(ROLES[r])}</p><p class="sm2">كلمة السر المؤقتة بتظهر مرة واحدة بس:</p><div class="row"><input id="m-pw" dir="ltr" readonly style="flex:1" value="${esc(pw2)}"><button class="btn o s" id="m-cp">نسخ</button></div><div class="warn info" style="margin-top:14px"><svg class="i"><use href="#i-info"/></svg><div>قول له يدخل ويغيّرها من «حسابي والأمان». لو ضاعت، ابعتله رابط استرجاع على إيميله.</div></div>`,`<button class="btn" id="m-d">تم</button>`);
        $('#m-cp').onclick=()=>copyText(pw2);$('#m-d').onclick=()=>{closeModal();R.admins(el)}}
      catch(e){$('#m-er').textContent=e.code==='auth/email-already-in-use'?'الإيميل ده ليه حساب بالفعل: خليه يدخل اللوحة مرة فيظهر في «طلبات الانضمام» وبعدها امنحه دور.':('فشل: '+(e.code||e.message));busy(b,false)}};
  };
  $$('[data-self]',el).forEach(b=>b.onclick=()=>go('account'));
  $$('[data-ed]',el).forEach(b=>b.onclick=()=>{const id=b.dataset.ed,a=ad.find(x=>x.id===id)||{},isO=id===OWNER_UID;
    modal('تعديل مشرف',`<label>الاسم</label><input id="m-n" maxlength="60" value="${esc(a.name||'')}">${isO?'<div class="warn info" style="margin-top:12px"><svg class="i"><use href="#i-info"/></svg><div>إيميل الأدمن الرئيسي وكلمة سرّه بيتغيّروا من «حسابي والأمان» — لأن ده الحساب اللي انت داخل بيه.</div></div>':`<label>الدور</label><select id="m-r">${roleOptions(a.role)}</select>`}<div class="err" id="m-er"></div>`,
      `<button class="btn o" id="m-c">إلغاء</button><button class="btn" id="m-ok">حفظ</button>`);
    $('#m-c').onclick=closeModal;$('#m-ok').onclick=()=>guard(async()=>{const d={name:$('#m-n').value.trim()};if(!isO)d.role=$('#m-r').value;await db.set('admins',id,d);await audit(`تعديل مشرف ${a.email||id}`);closeModal();toast('اتحفظ');R.admins(el)})});
  $$('[data-mail]',el).forEach(b=>b.onclick=()=>{const id=b.dataset.mail,a=ad.find(x=>x.id===id)||{};
    modal('تغيير إيميل المشرف',`<p class="sm2 mut" style="margin:0 0 8px">الحساب الحالي: <b dir="ltr">${esc(a.email||id)}</b></p>
      <label>الإيميل الجديد</label><input id="em-new" dir="ltr" type="email" placeholder="new@example.com">
      <label>كلمة سر مؤقتة للحساب الجديد</label><div class="row"><input id="em-pw" dir="ltr" style="flex:1" value="${esc(genPw())}"><button class="btn o s" id="em-g">توليد</button></div>
      <div class="warn" style="margin-top:14px"><svg class="i"><use href="#i-alert"/></svg><div>من غير سيرفر، Firebase مش بيسمح بتغيير إيميل حساب تاني. اللي هيحصل: يتعمل <b>حساب دخول جديد</b> بالإيميل الجديد، الدور يتنقل له، والحساب القديم يفقد كل صلاحياته فورًا (بيفضل موجود كمستخدم عادي).</div></div><div class="err" id="em-er"></div>`,
      `<button class="btn o" id="em-c">إلغاء</button><button class="btn" id="em-ok">تنفيذ النقل</button>`);
    $('#em-g').onclick=()=>$('#em-pw').value=genPw();$('#em-c').onclick=closeModal;
    $('#em-ok').onclick=async()=>{const em=$('#em-new').value.trim().toLowerCase(),pw=$('#em-pw').value;
      if(!okEmail(em)||pw.length<8){$('#em-er').textContent='اكتب إيميل صحيح وكلمة سر ٨ حروف على الأقل';return}
      if(em===(a.email||'').toLowerCase()){$('#em-er').textContent='ده نفس الإيميل الحالي';return}
      if(!await confirmBox('نقل المشرف لإيميل جديد',`${a.email||id} → ${em}. الحساب القديم هيفقد الصلاحية فورًا.`,true,'تنفيذ'))return;
      const bt=$('#em-ok');busy(bt,true,'بينفذ…');
      try{
        const uid=await db.createAccount(em,pw);
        await db.set('admins',uid,{role:a.role,email:em,name:a.name||'',at:db.now()});
        await db.del('admins',id);
        await audit(`نقل مشرف من ${a.email||id} لإيميل ${em} (${a.role})`);
        modal('تم النقل',`<p class="sm2">الإيميل الجديد <b dir="ltr">${esc(em)}</b> بقى هو حساب الدخول بدور ${esc(ROLES[a.role]||a.role)}، والحساب القديم فقد الصلاحية.</p><p class="sm2 mut">كلمة السر المؤقتة:</p><div class="row"><input dir="ltr" readonly style="flex:1" value="${esc(pw)}" id="em-pw2"><button class="btn o s" id="em-cp">نسخ</button></div><p class="sm dim" style="margin-top:12px">خلّيه يدخل ويغيّرها، أو ابعتله رابط استرجاع على الإيميل الجديد.</p>`,`<button class="btn" id="em-d">تم</button>`);
        $('#em-cp').onclick=()=>copyText(pw);$('#em-d').onclick=()=>{closeModal();R.admins(el)};
      }catch(e){$('#em-er').textContent=e.code==='auth/email-already-in-use'?'الإيميل الجديد مستخدم في حساب تاني.':('فشل: '+(e.code||e.message));busy(bt,false)}};
  });
  $$('[data-rs]',el).forEach(b=>b.onclick=async()=>{const em=b.dataset.rs;if(!em)return;
    if(/@mal3ab\.app$/i.test(em)){toast('الإيميل ده مش صندوق بريد حقيقي — غيّره لإيميل المشرف الفعلي الأول','err');return}
    if(await confirmBox('رابط كلمة السر',`هيتبعت إيميل لـ ${em} فيه رابط يختار منه كلمة سر جديدة.`,false,'ابعت'))guard(async()=>{await db.resetEmail(em);await audit('إرسال رابط كلمة السر لـ '+em);toast('لو الإيميل مسجل، الرسالة في طريقه')})});
  $$('[data-ok]',el).forEach(b=>b.onclick=async()=>{const [id,em,r]=b.dataset.ok.split(':');if(await confirmBox('منح صلاحية',`${em} هيبقى ${r==='editor'?'محرر محتوى':'مشرف تعليقات'}.`,false,'منح'))guard(async()=>{await db.set('admins',id,{role:r,email:em,at:db.now()});await db.del('admin_requests',id);await audit(`منح دور ${r} لـ ${em}`);toast('اتمنح الدور');R.admins(el)})});
  $$('[data-no]',el).forEach(b=>b.onclick=()=>guard(async()=>{await db.del('admin_requests',b.dataset.no);toast('اترفض');R.admins(el)}));
  $$('[data-rm]',el).forEach(b=>b.onclick=async()=>{const i=b.dataset.rm.indexOf(':');const id=b.dataset.rm.slice(0,i),em=b.dataset.rm.slice(i+1);
    if(await confirmBox('إزالة مشرف',`${em||id} هيفقد كل الصلاحيات فورًا. حساب الدخول نفسه بيفضل موجود كمستخدم عادي لأن مسحه محتاج سيرفر.`,true,'إزالة'))guard(async()=>{await db.del('admins',id);await audit('إزالة مشرف '+(em||id));toast('اتشالت الصلاحيات');R.admins(el)})});
};
/* ---------- حسابي والأمان ---------- */
R.account=async el=>{
  const info=(db.me&&db.me())||{};
  const email=me.email||info.email||'';
  const fake=/@mal3ab\.app$/i.test(email);
  const ad=await db.get('admins',me.uid).catch(()=>null);
  el.innerHTML=`${fake?`<div class="warn"><svg class="i"><use href="#i-alert"/></svg><div><b>الإيميل الحالي مش صندوق بريد حقيقي.</b> أي رسالة استرجاع بتروح له مش هتوصلك. غيّره لإيميلك الحقيقي من الكارت اللي تحت عشان تقدر تسترجع كلمة السر لو نسيتها.</div></div>`:''}
  <div class="grid g2e">
    <div class="card"><h3><svg class="i"><use href="#i-user"/></svg>بيانات الحساب</h3>
      <div class="sw"><div class="t">إيميل الدخول</div><span class="sm" dir="ltr">${esc(email)}</span></div>
      <div class="sw"><div class="t">الدور</div>${roleTag(role)}</div>
      <div class="sw"><div class="t">الاسم</div><span class="sm">${esc((ad&&ad.name)||'—')}</span></div>
      <div class="sw"><div class="t">آخر دخول</div><span class="sm dim">${info.lastSignIn?when(info.lastSignIn):'—'}</span></div>
      <div class="sw"><div class="t">الحساب اتعمل</div><span class="sm dim">${info.created?when(info.created):'—'}</span></div>
      <div class="sw"><div class="t">UID</div><span class="sm dim" dir="ltr" style="font-size:11px">${esc(me.uid)}</span></div>
      <div class="row" style="margin-top:14px"><button class="btn o s" id="a-rs">ابعت رابط استرجاع على إيميلي</button></div>
      <p class="sm dim" style="margin:10px 0 0">لو نسيت كلمة السر، الرابط ده هو طريق الرجوع الوحيد — فخلّي الإيميل اللي فوق حقيقي.</p></div>
    <div class="card"><h3><svg class="i"><use href="#i-mail"/></svg>تغيير إيميل الدخول</h3>
      <div class="warn info" style="margin-bottom:6px"><svg class="i"><use href="#i-info"/></svg><div>الإيميل الجديد هو اللي هتدخل بيه من المرة الجاية. كلمة السر بتفضل زي ما هي. اكتب إيميل بتقراه فعلًا عشان رسائل الاسترجاع توصلك.</div></div>
      <label>الإيميل الجديد</label><input id="ce-e" dir="ltr" type="email" placeholder="you@example.com">
      <label>كلمة السر الحالية<span class="hint">لازم للتأكد إنك صاحب الحساب</span></label><input id="ce-p" type="password" dir="ltr" autocomplete="current-password">
      <div class="err" id="ce-er"></div>
      <button class="btn wide" id="ce-ok" style="margin-top:6px">حفظ الإيميل الجديد</button>
    </div>
  </div>
  <div class="card" style="max-width:640px"><h3><svg class="i"><use href="#i-key"/></svg>تغيير كلمة السر</h3>
    <div class="f2"><div><label>كلمة السر الحالية</label><input id="a-c" type="password" dir="ltr" autocomplete="current-password"></div>
    <div><label>كلمة السر الجديدة<span class="hint">٨ حروف أو أكتر</span></label><input id="a-n" type="password" dir="ltr" autocomplete="new-password"></div></div>
    <label>تأكيد كلمة السر الجديدة</label><input id="a-n2" type="password" dir="ltr" autocomplete="new-password">
    <div class="err" id="a-e"></div>
    <button class="btn" id="a-ok" style="margin-top:6px">حفظ كلمة السر</button>
    <p class="sm dim" style="margin:12px 0 0">لو غيّرت كلمة السر هنا، أي جهاز تاني فاتح اللوحة ممكن يطلب منه يدخل تاني.</p></div>`;

  $('#a-rs').onclick=async()=>{
    if(fake){toast('الإيميل ده مش صندوق بريد — غيّره الأول','err');return}
    if(await confirmBox('رابط استرجاع',`هيتبعت على ${email} رسالة فيها رابط تختار منه كلمة سر جديدة.`,false,'ابعت'))guard(async()=>{await db.resetEmail(email);await audit('إرسال رابط استرجاع لحسابي');toast('لو الإيميل مسجل، الرسالة في طريقه')});
  };
  $('#ce-ok').onclick=async()=>{
    const next=$('#ce-e').value.trim().toLowerCase(),pw=$('#ce-p').value,err=$('#ce-er');
    err.textContent='';
    if(!okEmail(next)){err.textContent='اكتب إيميل صحيح';return}
    if(next===email.toLowerCase()){err.textContent='ده نفس الإيميل الحالي';return}
    if(!pw){err.textContent='اكتب كلمة السر الحالية';return}
    if(!await confirmBox('تغيير إيميل الدخول',`هنبعت رابط تأكيد على ${next}. الإيميل بيتغيّر بعد ما تفتح الرابط من صندوقه، وكلمة السر بتفضل زي ما هي.`,false,'ابعت الرابط'))return;
    const b=$('#ce-ok');busy(b,true,'بيبعت…');
    try{
      await db.changeEmail(pw,next);
      await audit(`طلب تغيير إيميل الدخول من ${email} إلى ${next} (رابط تأكيد)`);
      modal('الرابط في طريقه',`<p class="sm2">بعتنالك رابط تأكيد على <b dir="ltr">${esc(next)}</b>. افتحه من صندوق الإيميل، والإيميل بيتغيّر بعدها فورًا. كلمة السر بتفضل زي ما هي.</p>
        <div class="warn info"><svg class="i"><use href="#i-info"/></svg><div>لو مش لاقيه، بص في «الرسائل غير المرغوب فيها». الرسالة بتيجي من Firebase باسم مشروع mal3ab-live.</div></div>
        <p class="sm dim" style="margin-bottom:0">بعد ما تفتح الرابط، اعمل تحديث للصفحة وهتلاقي إيميل الدخول الجديد في «بيانات الحساب».</p>`,`<button class="btn" id="ce-d">تمام</button>`);
      $('#ce-d').onclick=()=>{closeModal();R.account(el)};
      busy(b,false);
    }catch(e){
      err.textContent=/email-already-in-use/.test(e.code||'')?'الإيميل الجديد مستخدم في حساب تاني.':/wrong-password|invalid-credential/.test(e.code||'')?'كلمة السر الحالية غلط.':/requires-recent-login/.test(e.code||'')?'محتاج تسجل دخول تاني وبعدها جرب.':/operation-not-allowed/.test(e.code||'')?'المشروع بيمنع تغيير الإيميل مباشرة — جرّب تاني، أو غيّره من Firebase Console.':('فشل: '+(e.code||e.message));
      busy(b,false);
    }
  };
  $('#a-ok').onclick=async()=>{const c=$('#a-c').value,n=$('#a-n').value,n2=$('#a-n2').value,e=$('#a-e');e.textContent='';
    if(n.length<8){e.textContent='كلمة السر الجديدة أقل من ٨ حروف';return}
    if(n!==n2){e.textContent='التأكيد مش مطابق';return}
    const b=$('#a-ok');busy(b,true,'بيحفظ…');
    try{await db.changePassword(c,n);await audit('تغيير كلمة السر');$('#a-c').value=$('#a-n').value=$('#a-n2').value='';toast('اتغيّرت كلمة السر')}
    catch(er){e.textContent=/wrong-password|invalid-credential/.test(er.code||'')?'كلمة السر الحالية غلط':('فشل: '+(er.code||er.message))}
    finally{busy(b,false)}};
};
R.audit=async el=>{const a=await db.list('audit',{orderBy:'at',limit:100});
  el.innerHTML=`<div class="card tbl"><h3><svg class="i"><use href="#i-log"/></svg>سجل العمليات<span class="sp"></span><span class="tag t-m num">${a.length}</span></h3>${tbl(['الوقت','المشرف','العملية'],a.map(x=>`<tr><td class="dim sm">${when(x.at)}</td><td class="sm">${esc(x.by)}</td><td>${esc(x.action)}</td></tr>`).join(''))}</div>
  <p class="sm dim">آخر ١٠٠ عملية. السجل بيضاف بس، ومفيش طريقة تمسح منه من اللوحة.</p>`};
boot();
