// CAF club competitions (CAF Champions League + CAF Confederation Cup) from ESPN's public soccer API.
// Free, no key, no quota. Fails soft: returns [] on any problem so the job keeps the old data.
const LEAGUES = [
  { code: 'CAFCL', slug: 'caf.champions', name: 'دوري أبطال أفريقيا' },
  { code: 'CAFCONF', slug: 'caf.confed', name: 'كأس الكونفدرالية الأفريقية' },
];

// Arabic names for the clubs people actually follow. Anything missing keeps its Latin name.
const AR = {
  'al ahly': 'الأهلي', 'zamalek': 'الزمالك', 'pyramids fc': 'بيراميدز', 'pyramids': 'بيراميدز', 'zed fc': 'زد',
  'esperance sportive de tunis': 'الترجي التونسي', 'es tunis': 'الترجي التونسي', 'club africain': 'النادي الإفريقي',
  'club sportif sfaxien': 'النادي الصفاقسي', 'etoile sportive du sahel': 'النجم الساحلي',
  'raja casablanca': 'الرجاء البيضاوي', 'raja': 'الرجاء البيضاوي', 'as far': 'الجيش الملكي',
  'wydad casablanca': 'الوداد البيضاوي', 'rsb berkane': 'النهضة البركانية', 'maghreb as de fes': 'المغرب الفاسي',
  'mc alger': 'مولودية الجزائر', 'usm alger': 'اتحاد الجزائر', 'cr belouizdad': 'شباب بلوزداد',
  'js saoura': 'شبيبة الساورة', 'js kabylie': 'شبيبة القبائل',
  'al hilal omdurman': 'الهلال السوداني', 'al hilal': 'الهلال السوداني', 'al-merrikh': 'المريخ السوداني',
  'al merrikh': 'المريخ السوداني', 'el merriekh bentiu': 'المريخ بنتيو', 'al hilal port sudan': 'هلال بورتسودان',
  'al ahli tripoli': 'الأهلي طرابلس', 'al ahli wad medani': 'الأهلي ودمدني', 'asswehly sc': 'السويحلي',
  'mamelodi sundowns': 'صن داونز', 'm sundowns': 'صن داونز', 'orlando pirates': 'أورلاندو بيراتس',
  'kaizer chiefs': 'كايزر تشيفز', 'durban city': 'ديربان سيتي',
  'simba sc': 'سيمبا', 'simba': 'سيمبا', 'young africans': 'يانج أفريكانز', 'yasc': 'يانج أفريكانز',
  'azam fc': 'أزام', 'singida black stars': 'سينجيدا بلاك ستارز', 'namungo': 'نامونجو',
  'tp mazembe': 'تي بي مازيمبي', 'as maniema union': 'مانيما يونيون', 'dc virunga': 'فيرونجا',
  'as vita club': 'فيتا كلوب', 'dc motema pembe': 'موتيما بيمبي',
  'petro de luanda': 'بترو أتلتيكو', 'cd primeiro de agosto': 'بريميرو دي أغوستو', '15 de agosto': 'أغوستو',
  'sagrada esperanca': 'ساجرادا', 'kabuscorp': 'كابوسكورب', 'wiliete sc': 'ويليتي',
  'asec mimosas': 'أسيك ميموزا', 'stade malien': 'ستاد مالي', 'djoliba': 'جوليبا', 'real bamako': 'ريال باماكو',
  'réal bamako': 'ريال باماكو', 'onze createurs': 'أونز كرياتور',
  'gor mahia': 'غور ماهيا', 'tusker fc': 'تاسكر', 'bandari': 'بنداري', 'kakamega homeboyz': 'كاكاميجا',
  'rangers international': 'رينجرز إنترناشيونال', 'rivers united fc': 'ريفرز يونايتد', 'enyimba': 'إنييمبا',
  'el kanemi warriors': 'إل كانيمي واريورز', 'shooting stars sc': 'شوتنج ستارز', 'kwara united': 'كوارا يونايتد',
  'horoya': 'هورويا', 'hafia': 'هافيا', 'as kaloum': 'كالوم',
  'fc nouadhibou': 'نواذيبو', 'teungueth': 'تيونجيث', 'jwaneng galaxy': 'جوانينج جالاكسي',
  'red arrows': 'الأسهم الحمراء', 'power dynamos': 'باور ديناموز', 'zESCO united': 'زيسكو يونايتد',
  'medeama': 'ميدياما', 'hearts of oak': 'هارتس أوف أوك', 'asante kotoko': 'أسانتي كوتوكو',
  'vipers sc': 'فايبرز', 'kitara fc': 'كيتارا', 'aprt fc': 'أبريل', 'april fc': 'أبريل',
  'rayon sport': 'رايون سبورت', 'apk': 'أبك', 'as kigali': 'كيغالي',
  'black bulls': 'بلاك بولز', 'associacao black bulls': 'بلاك بولز', 'ferroviario da beira': 'فيروفياريو', 'ud songo': 'سونجو',
  'east end lions': 'إيست إند ليونز', 'bo rangers': 'بو رينجرز', 'fc kallon': 'كالون',
  'saint eloi lupopo': 'سانت إيلوي لوبوبو', 'fc saint eloi lupopo': 'سانت إيلوي لوبوبو',
  'coton sport': 'كوتون سبورت', 'canon yaounde': 'كانون ياوندي', 'panthere fc': 'بانثير',
  'colombe sportiv du dja et lobo': 'كولومب', 'as mangasport': 'مانغاسبورت', 'as port': 'أس بورت',
  'as sobemap': 'سوبيماپ', 'asc kara': 'كارا', 'asko kara': 'أسكو كارا', 'as zam': 'أ زام',
  'afad plateau': 'أفاد بلاتو', 'as psi': 'بي إس آي', 'aspac': 'أسباك', 'aspl 2000': 'أسبل 2000',
  'atomic ngome': 'أتوميك نغومي', 'co korhogo': 'كوروغو', 'douanes': 'الجمرك', 'diambars de saly': 'ديامبارس',
  'diarra': 'ديارا', 'cffa': 'سيفا', 'canchungo': 'كانشونغو', 'gaborone united': 'غابورون يونايتد',
  'african stars': 'أفريكان ستارز', 'aigle noir makamba': 'إيغل نوار', 'aiglons fc': 'إيغلون',
  'foresters': 'فوريسترز', 'mighty wanderers': 'مايتي واندررز', 'nsingizini hotspurs': 'هوتسبيرز',
  'la cure waves': 'لا كير', 'lijabatho': 'ليجاباثو', 'heegan': 'هيغان', 'mogadishu city club': 'مقديشو سيتي',
  'kmkm fc': 'كمكم', 'nigelec': 'نيجيلك', 'rahimo fc': 'راهيمو', 'as police': 'الشرطة',
  'stade d abidjan': 'ستاد أبيدجان', 'scottland mabvuku': 'سكوتلاند', 'sidama coffee': 'سيداما كوفي',
  'welwalo adigrat': 'ويلوالو', 'fasil kenema': 'فاسيل كينيما', 'st george': 'سانت جورج',
  'simba': 'سيمبا', 'nation': 'ناشيونز', 'nations': 'ناشيونز', 'vitesse': 'فيتيس', 'unam': 'يونام',
  'the panthers fc': 'بانثرز', 'as osa': 'أوسا', 'elgeco plus': 'إلجيكو',
};

const STATUS = {
  STATUS_SCHEDULED: 'SCHEDULED', STATUS_TIMED: 'SCHEDULED', STATUS_DELAYED: 'SCHEDULED',
  STATUS_IN_PROGRESS: 'LIVE', STATUS_HALFTIME: 'LIVE', STATUS_END_PERIOD: 'LIVE', STATUS_SHOOTOUT: 'LIVE',
  STATUS_FULL_TIME: 'FINISHED', STATUS_FINAL: 'FINISHED', STATUS_FULL_PEN: 'FINISHED',
  STATUS_POSTPONED: 'POSTPONED', STATUS_SUSPENDED: 'POSTPONED', STATUS_CANCELED: 'CANCELLED',
  STATUS_CANCELLED: 'CANCELLED', STATUS_ABANDONED: 'CANCELLED', STATUS_AWARDED: 'FINISHED',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[caf]', ...a);
const key = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

async function espn(path) {
  const res = await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/' + path, {
    headers: { 'User-Agent': 'Hadaf/2.8', Accept: 'application/json' }, signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`espn ${path.split('?')[0]} -> ${res.status}`);
  return res.json();
}

// id -> crest, from the league team lists (ESPN only has crests for some African clubs; the app falls back to initials)
async function getCrests() {
  const crest = new Map();
  for (const L of LEAGUES) {
    try {
      const j = await espn(`${L.slug}/teams`);
      for (const t of j.sports?.[0]?.leagues?.[0]?.teams || []) {
        const href = t.team?.logos?.[0]?.href;
        if (href) crest.set(String(t.team.id), href);
      }
    } catch (e) { log('crest list failed', L.code, e.message); }
    await sleep(300);
  }
  return crest;
}

export async function getCafMatches() {
  const crest = await getCrests();
  const days = [];
  for (let i = -1; i <= 5; i++) days.push(ymd(new Date(Date.now() + i * 86400000)));
  const out = [];
  for (const L of LEAGUES) {
    for (const d of days) {
      let j;
      try { j = await espn(`${L.slug}/scoreboard?dates=${d}`); } catch (e) { log('scoreboard failed', L.code, d, e.message); continue; }
      for (const e of j.events || []) {
        const comp = e.competitions?.[0]?.competitors || [];
        const h = comp.find((x) => x.homeAway === 'home'), a = comp.find((x) => x.homeAway === 'away');
        if (!h || !a) continue;
        const st = STATUS[e.status?.type?.name] || 'SCHEDULED';
        const side = (t) => {
          const o = {
            name: t.team?.displayName || t.team?.name || '',
            short: t.team?.shortDisplayName || t.team?.displayName || '',
            tla: (t.team?.abbreviation || '').slice(0, 3),
          };
          const ar = AR[key(t.team?.displayName)] || AR[key(t.team?.name)] || AR[key(t.team?.shortDisplayName)];
          if (ar) o.name_ar = ar;
          const c = crest.get(String(t.team?.id));
          if (c) o.crest = c;
          return o;
        };
        out.push({
          id: 'caf-' + e.id,
          competition: { code: L.code, name: L.name },
          utc_date: new Date(e.date).toISOString(),
          status: st,
          home: side(h), away: side(a),
          score: { home: st === 'SCHEDULED' ? null : num(h.score), away: st === 'SCHEDULED' ? null : num(a.score) },
          venue: e.competitions?.[0]?.venue?.fullName || '',
        });
      }
      await sleep(250);
    }
  }
  log(`matches ${out.length}`);
  return out;
}
