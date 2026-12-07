// Extra free competitions from ESPN's public soccer API (no key, no quota, no account).
// Same shape as scripts/caf.mjs so the app reads them like any other competition. Fails soft per league/day.
const LEAGUES = [
  { slug: 'uefa.europa', code: 'UEL', name: 'الدوري الأوروبي' },
  { slug: 'uefa.europa.conf', code: 'UECL', name: 'دوري المؤتمر الأوروبي' },
  { slug: 'conmebol.libertadores', code: 'LIBCL', name: 'كوبا ليبرتادوريس' },
  { slug: 'afc.champions', code: 'AFC', name: 'دوري أبطال آسيا' },
  { slug: 'caf.nations', code: 'AFCON', name: 'كأس أمم أفريقيا' },
  { slug: 'fifa.world', code: 'WC', name: 'كأس العالم' },
  { slug: 'fifa.intercontinental_cup', code: 'FICC', name: 'كأس الإنتركونتيننتال' },
  { slug: 'ksa.kings.cup', code: 'KSAKC', name: 'كأس الملك السعودي' },
  { slug: 'eng.fa', code: 'FA', name: 'كأس الاتحاد الإنجليزي' },
  { slug: 'eng.league_cup', code: 'EFL', name: 'كأس الرابطة الإنجليزية' },
  { slug: 'esp.copa_del_rey', code: 'CDR', name: 'كأس ملك إسبانيا' },
  { slug: 'ita.coppa_italia', code: 'CI', name: 'كأس إيطاليا' },
  { slug: 'ger.dfb_pokal', code: 'DFB', name: 'كأس ألمانيا' },
  { slug: 'fra.coupe_de_france', code: 'CDF', name: 'كأس فرنسا' },
];

export const ESPN_CODES = LEAGUES.map((l) => l.code);
export const ESPN_NAMES = Object.fromEntries(LEAGUES.map((l) => [l.code, l.name]));

// National teams: the clubs come from scripts/teams.json, these do not exist there.
const AR_NATIONS = {
  'egypt': 'مصر', 'morocco': 'المغرب', 'senegal': 'السنغال', 'nigeria': 'نيجيريا', 'algeria': 'الجزائر',
  'tunisia': 'تونس', 'south africa': 'جنوب أفريقيا', 'cameroon': 'الكاميرون', 'ivory coast': 'كوت ديفوار',
  'cote d ivoire': 'كوت ديفوار', 'ghana': 'غانا', 'mali': 'مالي', 'burkina faso': 'بوركينا فاسو',
  'dr congo': 'الكونغو الديمقراطية', 'congo dr': 'الكونغو الديمقراطية', 'congo': 'الكونغو', 'angola': 'أنغولا',
  'sudan': 'السودان', 'libya': 'ليبيا', 'zambia': 'زامبيا', 'uganda': 'أوغندا', 'kenya': 'كينيا',
  'tanzania': 'تنزانيا', 'mozambique': 'موزمبيق', 'guinea': 'غينيا', 'guinea-bissau': 'غينيا بيساو',
  'cape verde': 'الرأس الأخضر', 'gabon': 'الغابون', 'benin': 'بنين', 'gambia': 'غامبيا', 'zimbabwe': 'زيمبابوي',
  'ethiopia': 'إثيوبيا', 'niger': 'النيجر', 'togo': 'توجو', 'mauritania': 'موريتانيا',
  'equatorial guinea': 'غينيا الاستوائية', 'comoros': 'جزر القمر', 'madagascar': 'مدغشقر',
  'botswana': 'بوتسوانا', 'malawi': 'مالاوي', 'namibia': 'ناميبيا', 'rwanda': 'رواندا', 'burundi': 'بوروندي',
  'sierra leone': 'سيراليون', 'liberia': 'ليبيريا', 'south sudan': 'جنوب السودان', 'lesotho': 'ليسوتو',
  'eswatini': 'إسواتيني', 'chad': 'تشاد', 'central african republic': 'أفريقيا الوسطى', 'sao tome and principe': 'ساو تومي',
  'brazil': 'البرازيل', 'argentina': 'الأرجنتين', 'france': 'فرنسا', 'spain': 'إسبانيا', 'england': 'إنجلترا',
  'germany': 'ألمانيا', 'italy': 'إيطاليا', 'portugal': 'البرتغال', 'netherlands': 'هولندا', 'belgium': 'بلجيكا',
  'croatia': 'كرواتيا', 'uruguay': 'أوروجواي', 'colombia': 'كولومبيا', 'mexico': 'المكسيك',
  'united states': 'أمريكا', 'usa': 'أمريكا', 'japan': 'اليابان', 'south korea': 'كوريا الجنوبية',
  'korea republic': 'كوريا الجنوبية', 'australia': 'أستراليا', 'saudi arabia': 'السعودية', 'qatar': 'قطر',
  'iran': 'إيران', 'iraq': 'العراق', 'united arab emirates': 'الإمارات', 'uae': 'الإمارات', 'jordan': 'الأردن',
  'uzbekistan': 'أوزبكستان', 'china': 'الصين', 'china pr': 'الصين', 'canada': 'كندا', 'ecuador': 'الإكوادور',
  'peru': 'بيرو', 'chile': 'تشيلي', 'paraguay': 'باراجواي', 'bolivia': 'بوليفيا', 'venezuela': 'فنزويلا',
  'switzerland': 'سويسرا', 'denmark': 'الدنمارك', 'sweden': 'السويد', 'norway': 'النرويج', 'poland': 'بولندا',
  'serbia': 'صربيا', 'turkey': 'تركيا', 'greece': 'اليونان', 'austria': 'النمسا', 'scotland': 'اسكتلندا',
  'wales': 'ويلز', 'republic of ireland': 'أيرلندا', 'ireland': 'أيرلندا', 'ukraine': 'أوكرانيا',
  'russia': 'روسيا', 'czechia': 'التشيك', 'czech republic': 'التشيك', 'hungary': 'المجر', 'romania': 'رومانيا',
  'slovakia': 'سلوفاكيا', 'slovenia': 'سلوفينيا', 'albania': 'ألبانيا', 'bosnia and herzegovina': 'البوسنة',
  'finland': 'فنلندا', 'iceland': 'أيسلندا', 'israel': 'إسرائيل', 'new zealand': 'نيوزيلندا',
  'costa rica': 'كوستاريكا', 'panama': 'بنما', 'honduras': 'هندوراس', 'jamaica': 'جامايكا',
  'india': 'الهند', 'thailand': 'تايلاند', 'vietnam': 'فيتنام', 'indonesia': 'إندونيسيا', 'malaysia': 'ماليزيا',
};


// Asian and Arab clubs the app's teams.json does not carry yet (names only; crests fall back to initials).
const AR_CLUBS = {
  'pakhtakor': 'باختاكور', 'tractor': 'تراكتور', 'al shamal': 'الشمال', 'al wasl': 'الوصل', 'al ain': 'العين',
  'al sadd': 'السد', 'al-quwa al-jawiya': 'القوة الجوية', 'al quwa al jawiya': 'القوة الجوية',
  'esteghlal fc': 'استقلال', 'esteghlal': 'استقلال', 'neftchi fergana': 'نيفتشي فرغانة',
  'al gharafa': 'الغرافة', 'al wakrah': 'الوكرة', 'persepolis': 'بيرسبوليس', 'sepahan': 'سباهان',
  'al shorta': 'الشرطة', 'al duhail': 'الدحيل', 'al rayyan': 'الريان', 'al nasr dubai': 'النصر الإماراتي',
  'shabab al ahli': 'شباب الأهلي', 'al fayha': 'الفيحاء', 'al fateh': 'الفتح', 'al taawoun': 'التعاون',
  'al ettifaq': 'الاتفاق', 'damac': 'ضمك', 'al riyadh': 'الرياض', 'al khaleej': 'الخليج',
  'al okhdood': 'الأخدود', 'al hazem': 'الحزم', 'al qadsiah': 'القادسية', 'al kholood': 'الخلود',
  'al ahli saudi': 'الأهلي السعودي', 'al nassr': 'النصر', 'al ittihad': 'الاتحاد', 'al hilal': 'الهلال',
  'al ahli': 'الأهلي', 'shabab': 'الشباب', 'al shabab': 'الشباب', 'al wehda': 'الوحدة',
  'al-quwa': 'القوة', 'al zulfi': 'الزلفي', 'al bukidair': 'البكيرية',
  'al jazeera': 'الجزيرة', 'al wehdat': 'الوحدات', 'al faisaly': 'الفيصلي', 'al ramtha': 'الرمثا',
  'al nasr sc': 'النصر', 'al nahda': 'النهضة', 'al suwaiq': 'السويق', 'al nasr salalah': 'النصر صلالة',
  'mumbai city': 'مومباي سيتي', 'shandong taishan': 'شاندونغ تايشان', 'shanghai port': 'شنغهاي بورت',
  'buriram united': 'بوريرام يونايتد', 'jeonbuk hyundai motors': 'جيونبوك', 'ulsan hd': 'أولسان',
  'kawasaki frontale': 'كاواساكي', 'vissel kobe': 'فيسيل كوبي', 'yokohama f marinos': 'يوكوهاما',
  'melbourne city': 'ملبورن سيتي', 'central coast mariners': 'سنترال كوست',
};

const STATUS = {
  STATUS_SCHEDULED: 'SCHEDULED', STATUS_TIMED: 'SCHEDULED', STATUS_DELAYED: 'SCHEDULED',
  STATUS_IN_PROGRESS: 'LIVE', STATUS_HALFTIME: 'LIVE', STATUS_END_PERIOD: 'LIVE', STATUS_SHOOTOUT: 'LIVE',
  STATUS_FULL_TIME: 'FINISHED', STATUS_FINAL: 'FINISHED', STATUS_FULL_PEN: 'FINISHED',
  STATUS_POSTPONED: 'POSTPONED', STATUS_SUSPENDED: 'POSTPONED', STATUS_CANCELED: 'CANCELLED',
  STATUS_CANCELLED: 'CANCELLED', STATUS_ABANDONED: 'CANCELLED', STATUS_AWARDED: 'FINISHED',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[espn]', ...a);
const key = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

async function espn(path) {
  const res = await fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/' + path, {
    headers: { 'User-Agent': 'Hadaf/2.8', Accept: 'application/json' }, signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`espn ${path.split('?')[0]} -> ${res.status}`);
  return res.json();
}

// Per league: the current/next round (no dates) plus today and tomorrow. ESPN has no date-range support for soccer,
// so anything further out comes from the no-dates call. Events are kept within [-7d, +21d] of now.
export async function getEspnMatches(days) {
  const out = [];
  const now = Date.now(), from = now - 7 * 86400000, to = now + 21 * 86400000;
  const seen = new Set();
  for (const L of LEAGUES) {
    for (const q of ['', ...days.map((d) => '?dates=' + d)]) {
      let j;
      try { j = await espn(`${L.slug}/scoreboard${q}`); } catch (e) { log('fail', L.code, q || 'default', e.message); continue; }
      for (const e of j.events || []) {
        const t = Date.parse(e.date);
        if (!Number.isFinite(t) || t < from || t > to) continue;
        const id = 'espn-' + e.id;
        if (seen.has(id)) continue;
        seen.add(id);
        const comp = e.competitions?.[0]?.competitors || [];
        const h = comp.find((x) => x.homeAway === 'home'), a = comp.find((x) => x.homeAway === 'away');
        if (!h || !a) continue;
        const st = STATUS[e.status?.type?.name] || 'SCHEDULED';
        const side = (t2) => {
          const o = {
            name: t2.team?.displayName || t2.team?.name || '',
            short: t2.team?.shortDisplayName || t2.team?.displayName || '',
            tla: (t2.team?.abbreviation || '').slice(0, 3),
          };
          const k1 = key(t2.team?.displayName), k2 = key(t2.team?.name), k3 = key(t2.team?.shortDisplayName);
          const ar = AR_NATIONS[k1] || AR_NATIONS[k2] || AR_CLUBS[k1] || AR_CLUBS[k2] || AR_CLUBS[k3];
          if (ar) o.name_ar = ar;
          return o;
        };
        out.push({
          id,
          competition: { code: L.code, name: L.name },
          utc_date: new Date(e.date).toISOString(),
          status: st,
          home: side(h), away: side(a),
          score: { home: st === 'SCHEDULED' ? null : num(h.score), away: st === 'SCHEDULED' ? null : num(a.score) },
          venue: e.competitions?.[0]?.venue?.fullName || '',
        });
      }
      await sleep(200);
    }
  }
  log(`matches ${out.length} (next round + ${days.length} day(s))`);
  return out;
}
