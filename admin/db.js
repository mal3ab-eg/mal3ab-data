// طبقة البيانات: Firebase الحقيقي، أو وضع تجريبي (?demo=1) بذاكرة محلية للمعاينة فقط
const CFG={apiKey:'AIzaSyAxwu5dPX2fR1BEz9e3fTIR3E7dPFrH5f0',authDomain:'mal3ab-live-b023e.firebaseapp.com',projectId:'mal3ab-live-b023e',storageBucket:'mal3ab-live-b023e.firebasestorage.app',messagingSenderId:981398856408,appId:'1:981398856408:web:8cba40cc6af293159bedad'};
export const OWNER_UID='FjalRhdG3qg4NDS7JbA4Op4x9cI3';
export const DEMO=new URLSearchParams(location.search).has('demo');
const V='10.12.2',B=`https://www.gstatic.com/firebasejs/${V}/`;
export async function makeDB(){
  if(DEMO) return demoDB();
  const [A,Au,F]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-firestore.js')]);
  const app=A.initializeApp(CFG),auth=Au.getAuth(app),fs=F.getFirestore(app);
  const mapDoc=d=>({id:d.id,...d.data()});
  const cons=(o={})=>{const c=[];(o.where||[]).forEach(w=>c.push(F.where(...w)));if(o.orderBy)c.push(F.orderBy(o.orderBy,o.dir||'desc'));if(o.limit)c.push(F.limit(o.limit));return c};
  // جلسة تحقق مستقلة: بتتأكد إن إيميل/باسورد بيدخلوا فعلًا، من غير ما تلمس جلسة اللوحة
  const probe=async(email,password)=>{
    const name='probe'+Date.now()+Math.floor(Math.random()*1e4);
    const s=A.initializeApp(CFG,name);const sa=Au.getAuth(s);
    try{const c=await Au.signInWithEmailAndPassword(sa,email,password);return {ok:true,uid:c.user.uid}}
    finally{try{await Au.signOut(sa)}catch(x){}try{await A.deleteApp(s)}catch(x){}}
  };
  return {
    demo:false,
    onUser:cb=>Au.onAuthStateChanged(auth,cb),
    login:(e,p)=>Au.signInWithEmailAndPassword(auth,e,p),
    register:(e,p)=>Au.createUserWithEmailAndPassword(auth,e,p),
    createAccount:async(e,p)=>{const s=A.initializeApp(CFG,'sec'+Date.now()),sa=Au.getAuth(s);try{const c=await Au.createUserWithEmailAndPassword(sa,e,p);return c.user.uid}finally{try{await Au.signOut(sa)}catch(x){}try{await A.deleteApp(s)}catch(x){}}},
    resetEmail:(e,o)=>Au.sendPasswordResetEmail(auth,e,o),
    changePassword:async(cur,nw)=>{const u=auth.currentUser;await Au.reauthenticateWithCredential(u,Au.EmailAuthProvider.credential(u.email,cur));await Au.updatePassword(u,nw)},
    // تغيير إيميل الدخول للحساب الحالي: إعادة تحقق بالباسورد الحالي ثم تحديث الإيميل
    // Email Enumeration Protection مفعّل في المشروع، فالتحديث المباشر مرفوض (operation-not-allowed).
    // الطريق الرسمي: رابط تأكيد على الإيميل الجديد، والإيميل بيتغيّر بعد ما صاحبه يفتحه.
    changeEmail:async(cur,next)=>{const u=auth.currentUser;await Au.reauthenticateWithCredential(u,Au.EmailAuthProvider.credential(u.email,cur));await Au.verifyBeforeUpdateEmail(u,next);return next},
    probe,
    me:()=>{const u=auth.currentUser;if(!u)return null;return {uid:u.uid,email:u.email,lastSignIn:u.metadata&&u.metadata.lastSignInTime,created:u.metadata&&u.metadata.creationTime,verified:u.emailVerified}},
    logout:()=>Au.signOut(auth),
    list:async(col,o)=>(await F.getDocs(F.query(F.collection(fs,col),...cons(o)))).docs.map(mapDoc),
    get:async(col,id)=>{const d=await F.getDoc(F.doc(fs,col,id));return d.exists()?mapDoc(d):null},
    set:(col,id,data,merge=true)=>F.setDoc(F.doc(fs,col,id),data,{merge}),
    add:(col,data)=>F.addDoc(F.collection(fs,col),data),
    del:(col,id)=>F.deleteDoc(F.doc(fs,col,id)),
    count:async(col,o)=>(await F.getCountFromServer(F.query(F.collection(fs,col),...cons(o)))).data().count,
    now:()=>F.serverTimestamp(),
    subList:async(path,o)=>(await F.getDocs(F.query(F.collection(fs,...path),...cons(o)))).docs.map(mapDoc),
  };
}
function demoDB(){
  const day=n=>new Date(Date.now()-n*864e5);
  const T={
    users:[{id:'u1',nick:'محمد أحمد',created_at:day(3),last_seen:day(0)},{id:'u2',nick:'سارة علي',created_at:day(8),last_seen:day(0)},{id:'u3',nick:'كريم حسن',created_at:day(30),last_seen:day(2),banned:true},{id:'u4',nick:'نورا سمير',created_at:day(1),last_seen:day(0)}],
    comments:[{id:'c1',match_key:'2026-11-29_liverpool_everton',uid:'u3',nick:'كريم حسن',text:'ده كلام فاضي على الحكم',created_at:day(0),hidden:false},{id:'c2',match_key:'2026-11-29_liverpool_everton',uid:'u2',nick:'سارة علي',text:'ماتش حلو جدًا',created_at:day(0),hidden:false},{id:'c3',match_key:'x',uid:'u9',nick:'user9921',text:'اشترك مجاني من هنا',created_at:day(0),hidden:false}],
    reports:[{id:'r1',comment_id:'c1',uid:'u4',reason:'إساءة',status:'open',created_at:day(0)},{id:'r2',comment_id:'c3',uid:'u2',reason:'سبام',status:'open',created_at:day(0)}],
    notifications:[{id:'n1',title:'تحديث هدّاف 2.7.24 نزل',body:'إشعارات الماتشات المهمة وفرقك المفضلة',createdAt:day(0)}],
    news:[{id:'w1',title:'جدول الجولة الجاية',category:'عام',source:'هدّاف',published_at:day(0)}],banners:[{id:'b1',title:'تحديث هدّاف',body:'جرّب الدوريات',active:true,expires:''}],video_pins:[],match_tv:[],
    admins:[{id:'FjalRhdG3qg4NDS7JbA4Op4x9cI3',role:'owner',email:'admin@mal3ab.app',name:'محمد أشرف'},{id:'demo_ed',role:'editor',email:'editor@example.com',name:'محرر تجريبي'}],admin_requests:[{id:'u7',email:'mod1@example.com',at:day(0)}],audit:[{id:'a1',by:'admin@mal3ab.app',action:'نشر إشعار 2.7.24',at:day(0)}],
    settings:[{id:'general',maintenance:false,maintenance_msg:'التطبيق في صيانة قصيرة',min_version:10,features:{leagues:true,videos:true,predictions:true,comments:false,banners:true}},{id:'update',version_code:35,version_name:'2.7.24',notes:'إشعارات الماتشات المهمة',size:10993006,updated:day(0)}],
  };
  let n=100;const ts=v=>v&&v.toDate?v:v;
  return {demo:true,
    onUser:cb=>setTimeout(()=>cb({uid:OWNER_UID,email:'korashow90@gmail.com'}),50),
    login:async()=>{},register:async()=>{},logout:async()=>{},createAccount:async()=>'demo_'+Date.now(),resetEmail:async()=>{},changePassword:async()=>{},changeEmail:async(c,e)=>e,
    probe:async()=>({ok:true,uid:'demo'}),
    me:()=>({uid:OWNER_UID,email:'korashow90@gmail.com',lastSignIn:new Date().toISOString(),created:'2026-11-29T14:00:00Z',verified:false}),
    list:async(c,o={})=>{let a=(T[c]||[]).slice();(o.where||[]).forEach(([f,op,v])=>{a=a.filter(x=>op=='=='?x[f]===v:true)});return o.limit?a.slice(0,o.limit):a},
    get:async(c,id)=>(T[c]||[]).find(x=>x.id===id)||null,
    set:async(c,id,d)=>{T[c]=T[c]||[];const i=T[c].findIndex(x=>x.id===id);if(i<0)T[c].push({id,...d});else Object.assign(T[c][i],d)},
    add:async(c,d)=>{T[c]=T[c]||[];T[c].unshift({id:'d'+(n++),...d})},
    del:async(c,id)=>{T[c]=(T[c]||[]).filter(x=>x.id!==id)},
    count:async(c,o={})=>(T[c]||[]).filter(x=>!(o.where||[]).some(([f,op,v])=>op=='=='&&x[f]!==v)).length,
    now:()=>new Date(),
    subList:async(p)=>p[0]=='stats'?[{id:'today',n:92},{id:'leagues',n:71},{id:'myteam',n:54},{id:'videos',n:41},{id:'news',n:33}]:[],
  };
}
