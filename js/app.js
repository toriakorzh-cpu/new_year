'use strict';
/*
 * Зимова пошта — статичний сайт новорічних привітань.
 * Сервера немає: кожне привітання стиснуте й закодоване прямо в посиланні (#/v/<код>).
 */

/* =========================================================
   Утиліти
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
const app = $('#app');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let uidN = 0;
const uid = () => 'u' + (++uidN);

let timers = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const every = (fn, ms) => { const t = setInterval(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; };

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватний режим */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function plural(n, forms) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return forms[0];
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return forms[1];
  return forms[2];
}
const now = new Date();
const NEXT_YEAR = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
function fmtDate(v, withTime = true) {
  const d = new Date(v);
  if (isNaN(d)) return '—';
  const o = { day: 'numeric', month: 'long', year: 'numeric' };
  if (withTime) { o.hour = '2-digit'; o.minute = '2-digit'; }
  return new Intl.DateTimeFormat('uk-UA', o).format(d);
}

/* =========================================================
   Кодування даних у посилання
   ========================================================= */
function toB64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function pipeBytes(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
async function encode(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream !== 'undefined') {
    try { return 'z' + toB64url(await pipeBytes(raw, new CompressionStream('deflate-raw'))); } catch { /* fallback */ }
  }
  return 'b' + toB64url(raw);
}
async function decode(str) {
  const kind = str[0];
  let bytes = fromB64url(str.slice(1));
  if (kind === 'z') bytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
  else if (kind !== 'b') throw new Error('unknown');
  return JSON.parse(new TextDecoder().decode(bytes));
}

/* =========================================================
   Контент
   ========================================================= */
const FORMATS = {
  card: {
    name: 'Листівка',
    title: 'Листівка в конверті',
    lead: 'Напиши кілька теплих рядків. Отримувач зламає сургучну печатку, а твої слова проявляться рукописом на зимовій сцені.',
    desc: 'Конверт із сургучем відкривається просто в браузері, а слова проявляються рукописом на зимовій сцені.',
    time: '2 хвилини',
    theme: 'night',
  },
  quest: {
    name: 'Квест',
    title: 'Новорічний квест',
    lead: 'Склади кілька загадок. Кожна правильна відповідь запалює вогник на гірлянді, а у фіналі на гравця чекає подарункова коробка з твоїм посланням.',
    desc: 'Загадки, що запалюють гірлянду. У фіналі — коробка з посланням або підказкою, де шукати справжній подарунок.',
    time: '5 хвилин',
    theme: 'tree',
  },
  capsule: {
    name: 'Капсула часу',
    title: 'Капсула часу',
    lead: 'Лист, що чекатиме свого моменту. До того часу отримувач бачитиме лише запечатану кулю і зворотний відлік.',
    desc: 'Лист, що відкриється лише в обраний момент, наприклад опівночі 1 січня. До того — тільки зворотний відлік.',
    time: '3 хвилини',
    theme: 'forest',
  },
  cracker: {
    name: 'Хлопавка',
    title: 'Хлопавка з передбаченням',
    lead: 'Потягни — бах! — а всередині передбачення на рік. Напиши своє для кожного або довірся нашій колекції.',
    desc: 'Тягнеш — бах! — і всередині передбачення на рік. Найвеселіше, коли вся компанія відкриває одночасно.',
    time: '1 хвилина',
    theme: 'cozy',
  },
};

const THEMES = { night: 'Зоряна ніч', tree: 'Ялинка', cozy: 'Затишок', forest: 'Світанок' };

const PERSONAL = {
  card: 'Особистий P.S. (необов’язково)',
  quest: 'Особисті слова у фіналі (необов’язково)',
  capsule: 'Особисті рядки (необов’язково)',
  cracker: 'Своє передбачення (інакше — випадкове)',
};
const PERSONAL_SHORT = {
  card: 'Особистий P.S.',
  quest: 'Особисте слово у фіналі',
  capsule: 'Особисті рядки',
  cracker: 'Своє передбачення',
};

const WISHES = [
  'Нехай цей рік буде м’яким, як перший сніг, і яскравим, як гірлянда на ялинці. Дякую, що ти є.',
  'Бажаю вечорів із какао, ранків без будильника і людей поруч, з якими тепло навіть у мороз.',
  'Хай кожен місяць приносить маленьке диво, а великі мрії нарешті перестануть бути лише мріями.',
  'З Різдвом і Новим роком! Миру, світла у вікнах і спокою в серці.',
  'Нехай удача знаходить тебе так само легко, як кіт — найтеплішу батарею в домі.',
  'Ти робиш цей світ кращим. Хай новий рік поверне тобі все добро, яке ти роздаєш.',
];

const PREDICTIONS = [
  'Цього року на тебе чекає несподівана подорож. Можливо, навіть далі, ніж до холодильника.',
  'Ти нарешті знайдеш ту річ, яку шукаєш ще з минулого року.',
  'Гроші прийдуть звідти, звідки не чекаєш. Перевір кишені зимової куртки.',
  'На тебе чекає зустріч, після якої ти ще довго усміхатимешся.',
  'Рік пройде під знаком смачної їжі та гарних людей.',
  'Хтось поруч давно хоче сказати тобі щось приємне. Дай йому шанс.',
  'Цей рік принесе нове хобі, яке затягне надовго.',
  'Ти виспишся. Принаймні один раз, але як слід.',
  'Влітку станеться щось, що ти згадуватимеш на наступний Новий рік.',
  'Усі зелені світлофори цього року — твої.',
  'Ідея, яку ти відкладаєш, нарешті вистрілить. Почни в січні.',
  'На тебе чекає підвищення — настрою, а може, й зарплати.',
  'Рік буде теплим, навіть якщо зима затягнеться.',
  'Ти навчишся чогось нового і здивуєш усіх, а найбільше — себе.',
  'Кава цього року буде міцною, а проблеми — слабкими.',
  'Хтось із цієї компанії подарує тобі найкращий день року.',
  'Щотижня на тебе чекатиме маленька перемога. Помічай їх.',
  'Новий рік принесе спокій, якого так бракувало.',
  'Удача вже пакує валізи і їде до тебе. Зустрічай з чаєм.',
  'Цього року ти скажеш «так» чомусь, що змінить усе на краще.',
  'Твій сміх буде найчастішим звуком у домі.',
  'Навесні тебе чекає приємний сюрприз у поштовій скриньці.',
  'Те, що здавалося складним, раптом стане легким. Ось побачиш.',
];

const RIDDLES = [
  { q: 'Росте догори корінням, а взимку найдовша. Що це?', a: 'бурулька/бурульки', h: 'Звисає з даху' },
  { q: 'Без рук і без олівця, а на вікнах малює візерунки. Хто це?', a: 'мороз/морозець', h: 'Від нього щипає щоки' },
  { q: 'І взимку, і влітку одного кольору. Що це?', a: 'ялинка/ялина/смерека/сосна', h: 'Її прикрашають на свята' },
  { q: 'Скільки місяців у році мають 28 днів?', a: '12/дванадцять/усі/всі', h: 'Подумай про кожен місяць, а не лише про лютий' },
  { q: 'Біла ковдра землю вкрила, а сонце пригріло — і ковдра втекла. Що це?', a: 'сніг', h: 'З нього ліплять сніговиків' },
  { q: 'Чим більше з неї береш, тим більшою вона стає. Що це?', a: 'яма', h: 'Її копають лопатою' },
  { q: 'Хто 6 грудня кладе подарунки під подушку слухняним дітям?', a: 'миколай/святий миколай/св миколай/николай', h: 'Святий із довгою білою бородою' },
  { q: 'Що можна побачити із заплющеними очима?', a: 'сон/сни/сновидіння', h: 'Буває кольоровим' },
];

const ORN_COLORS = ['#c4473b', '#e6b65c', '#5fa58a', '#7fa7d9', '#d98bb0', '#f3cf86', '#9b7fd9', '#e5875a', '#6cc3c9', '#ef6f6f'];

/* =========================================================
   Ілюстрації (SVG)
   ========================================================= */
function stars(r, n, h, color = '#fff') {
  let s = '';
  for (let i = 0; i < n; i++) {
    s += `<circle cx="${(r() * 400).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(r() * 1.2 + 0.3).toFixed(2)}" fill="${color}" opacity="${(r() * 0.6 + 0.4).toFixed(2)}"/>`;
  }
  return s;
}
function pine(x, y, h, c) {
  const w = h * 0.32;
  return `<path d="M${x} ${y - h}L${x + w * 0.55} ${y - h * 0.62}H${x + w * 0.3}L${x + w * 0.8} ${y - h * 0.3}H${x + w * 0.52}L${x + w} ${y}H${x - w}L${x - w * 0.52} ${y - h * 0.3}H${x - w * 0.8}L${x - w * 0.3} ${y - h * 0.62}H${x - w * 0.55}Z" fill="${c}"/>`;
}
function starShape(cx, cy, R, r, fill) {
  let p = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    p += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rad).toFixed(1)} ${(cy + Math.sin(a) * rad).toFixed(1)}`;
  }
  return `<path d="${p}Z" fill="${fill}"/>`;
}
const LIGHTS = ['#f3cf86', '#ef6f6f', '#6cc3c9', '#d98bb0', '#a8e07f'];

function scene(th) {
  const u = uid();
  const r = rng(hashStr(th));
  const open = '<svg class="scene" viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';

  if (th === 'tree') {
    const lights = [[178, 84], [192, 90], [208, 89], [222, 83], [160, 136], [178, 144], [196, 148], [214, 146], [232, 140], [140, 194], [160, 200], [182, 204], [204, 205], [226, 202], [248, 197], [266, 190]]
      .map(([x, y], i) => `<circle class="tw" cx="${x}" cy="${y}" r="3.4" fill="${LIGHTS[i % LIGHTS.length]}"/>`).join('');
    return open + `
      <defs><radialGradient id="g${u}" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#2a5a4b"/><stop offset="1" stop-color="#0d1c20"/></radialGradient>
      <radialGradient id="h${u}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f3cf86" stop-opacity=".55"/><stop offset="1" stop-color="#f3cf86" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="250" fill="url(#g${u})"/>${stars(r, 34, 150, '#f3cf86')}
      <circle cx="200" cy="34" r="40" fill="url(#h${u})"/>
      <path d="M0 214Q200 192 400 214V250H0Z" fill="#e9eef5"/>
      <path d="M200 40L238 92H222L262 146H244L290 206H110L156 146H138L178 92H162Z" fill="#1f5a45"/>
      <path d="M200 40L238 92H222L262 146H244L290 206H200Z" fill="#000" opacity=".16"/>
      <path d="M174 86Q200 100 228 82M152 138Q200 158 240 136M132 192Q200 216 272 186" stroke="#f3cf86" stroke-opacity=".45" stroke-width="1.2" fill="none"/>
      ${lights}
      <rect x="192" y="206" width="16" height="12" fill="#5b3a29"/>
      ${starShape(200, 34, 13, 5.5, '#f3cf86')}
      <rect x="138" y="200" width="30" height="22" rx="2" fill="#c4473b"/><rect x="150" y="200" width="6" height="22" fill="#f3cf86"/>
      <rect x="236" y="204" width="24" height="18" rx="2" fill="#e6b65c"/><rect x="246" y="204" width="5" height="18" fill="#c4473b"/>
      <rect x="168" y="208" width="20" height="14" rx="2" fill="#7fa7d9"/><rect x="176" y="208" width="4" height="14" fill="#f7f0e4"/>
    </svg>`;
  }

  if (th === 'cozy') {
    const bulbs = Array.from({ length: 11 }, (_, i) => {
      const x = 10 + i * 38; const t = x / 400; const y = 10 + 4 * t * (1 - t) * 26;
      return `<circle class="tw" cx="${x}" cy="${y.toFixed(1)}" r="4" fill="${LIGHTS[i % LIGHTS.length]}"/>`;
    }).join('');
    const flakes = Array.from({ length: 26 }, () => `<circle cx="${(128 + r() * 144).toFixed(1)}" cy="${(40 + r() * 110).toFixed(1)}" r="${(r() * 1.6 + 0.6).toFixed(1)}" fill="#fff" opacity=".85"/>`).join('');
    return open + `
      <defs><linearGradient id="w${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b2621"/><stop offset="1" stop-color="#2a1514"/></linearGradient>
      <linearGradient id="n${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101d3b"/><stop offset="1" stop-color="#2f4d7f"/></linearGradient>
      <radialGradient id="f${u}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffcf6b" stop-opacity=".6"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient></defs>
      <rect width="400" height="250" fill="url(#w${u})"/>
      <rect x="124" y="34" width="152" height="136" fill="url(#n${u})"/>${flakes}
      <path d="M124 150Q170 138 200 148T276 144V170H124Z" fill="#e9eef5"/>
      ${pine(160, 152, 34, '#17304a')}${pine(244, 150, 28, '#17304a')}
      <rect x="124" y="34" width="152" height="136" fill="none" stroke="#e9dcc6" stroke-width="8"/>
      <path d="M200 34V170M124 100H276" stroke="#e9dcc6" stroke-width="5"/>
      <rect x="100" y="170" width="200" height="12" rx="2" fill="#e9dcc6"/>
      <rect y="182" width="400" height="68" fill="#24110f"/>
      <circle cx="152" cy="122" r="46" fill="url(#f${u})"/>
      <rect x="144" y="130" width="16" height="40" rx="2" fill="#f7f0e4"/>
      <path d="M152 112Q158 121 152 128Q146 121 152 112Z" fill="#ffcf6b"/>
      <rect x="214" y="142" width="34" height="28" rx="5" fill="#c4473b"/>
      <path d="M248 148Q262 150 258 160T246 164" stroke="#c4473b" stroke-width="5" fill="none"/>
      <path d="M224 136Q218 128 224 120T224 106M236 136Q230 128 236 120T236 104" stroke="#fff" stroke-opacity=".45" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M0 10Q200 62 400 10" stroke="#1a0c0a" stroke-width="1.5" fill="none"/>${bulbs}
    </svg>`;
  }

  if (th === 'forest') {
    let far = '', mid = '', near = '';
    for (let x = -10; x < 420; x += 22) far += pine(x + r() * 10, 176, 40 + r() * 20, '#9a86b0');
    for (let x = -20; x < 420; x += 34) mid += pine(x + r() * 14, 200, 60 + r() * 26, '#5e5786');
    for (let x = -30; x < 430; x += 58) near += pine(x + r() * 20, 236, 90 + r() * 40, '#2c3358');
    return open + `
      <defs><linearGradient id="d${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27335e"/><stop offset=".55" stop-color="#b9839f"/><stop offset="1" stop-color="#f6c79c"/></linearGradient></defs>
      <rect width="400" height="250" fill="url(#d${u})"/>${stars(r, 24, 70)}
      <circle cx="290" cy="168" r="34" fill="#ffe3b0" opacity=".9"/>
      ${far}<path d="M0 178Q120 168 220 178T400 172V250H0Z" fill="#d8d2e6"/>
      ${mid}<path d="M0 204Q140 192 260 204T400 198V250H0Z" fill="#ebe7f2"/>
      ${near}<path d="M0 232Q200 218 400 232V250H0Z" fill="#f7f5fb"/>
    </svg>`;
  }

  // night (за замовчуванням)
  let trees = '';
  for (let x = 160; x < 410; x += 26) trees += pine(x + r() * 8, 204 + r() * 6, 30 + r() * 22, '#1b2c4d');
  return open + `
    <defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1330"/><stop offset="1" stop-color="#34497c"/></linearGradient>
    <radialGradient id="m${u}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#f6e7b8" stop-opacity=".35"/><stop offset="1" stop-color="#f6e7b8" stop-opacity="0"/></radialGradient>
    <radialGradient id="l${u}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffcf6b" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient></defs>
    <rect width="400" height="250" fill="url(#s${u})"/>${stars(r, 70, 170)}
    <circle cx="318" cy="58" r="56" fill="url(#m${u})"/>
    <mask id="c${u}"><rect width="400" height="250" fill="#fff"/><circle cx="328" cy="51" r="18" fill="#000"/></mask><circle cx="318" cy="58" r="20" fill="#f6e7b8" mask="url(#c${u})"/>
    ${trees}
    <path d="M0 196Q100 160 210 190T400 184V250H0Z" fill="#cfd9e8"/>
    <path d="M0 222Q130 196 270 218T400 210V250H0Z" fill="#f1f5fb"/>
    <circle cx="104" cy="176" r="34" fill="url(#l${u})"/>
    <rect x="80" y="160" width="48" height="36" fill="#3b2a33"/>
    <path d="M72 164L104 136L136 164Z" fill="#eef3fa"/>
    <rect x="96" y="170" width="13" height="13" fill="#ffcf6b"/><path d="M102.5 170V183M96 176.5H109" stroke="#3b2a33" stroke-width="1.5"/>
    <rect x="116" y="140" width="7" height="14" fill="#3b2a33"/>
  </svg>`;
}

function stampHtml(th, val = NEXT_YEAR) {
  return `<div class="stamp"><div class="stamp-in">${scene(th)}<span class="stamp-val">${esc(val)}</span></div></div>`;
}

function postmark(text, sub) {
  const u = uid();
  return `<svg class="postmark" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="pm${u}" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs>
    <circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="2.5"/>
    <circle cx="60" cy="60" r="33" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <text font-family="Manrope, sans-serif" font-size="10.5" font-weight="700" letter-spacing="2.2" fill="currentColor"><textPath href="#pm${u}">${esc(text)}</textPath></text>
    <text x="60" y="66" text-anchor="middle" font-family="Cormorant Garamond, serif" font-size="19" font-weight="700" fill="currentColor">${esc(sub)}</text></svg>`;
}

const ICONS = {
  card: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="12" width="36" height="26" rx="3"/><path d="M6 15l18 13 18-13"/></svg>',
  quest: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="15" cy="24" r="8"/><circle cx="15" cy="24" r="2.5"/><path d="M23 24h19M36 24v7M41 24v5"/></svg>',
  capsule: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 6h22M13 42h22M16 6c0 9 8 12 8 18s-8 9-8 18M32 6c0 9-8 12-8 18s8 9 8 18"/><path d="M19 38h10"/></svg>',
  cracker: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="16" y="17" width="16" height="14" rx="2"/><path d="M16 19L7 14v20l9-5M32 19l9-5v20l-9-5"/></svg>',
};

// Позиції кульок на ялинці (у % від розміру ялинки), у порядку заповнення
const ORN_POS = [[39, 36], [61, 36], [50, 57], [50, 21], [28, 57], [72, 57], [39, 81], [61, 81], [18, 81], [82, 81]];

function treeSvg() {
  const r = rng(42);
  const lights = Array.from({ length: 26 }, (_, i) => {
    const tier = i < 6 ? 0 : i < 14 ? 1 : 2;
    const [ay, by, hw] = [[40, 140, 70], [95, 220, 105], [170, 310, 140]][tier];
    const y = ay + 20 + r() * (by - ay - 26);
    const w = ((y - ay) / (by - ay)) * hw * 0.85;
    return `<circle class="tw" cx="${(150 + (r() * 2 - 1) * w).toFixed(1)}" cy="${y.toFixed(1)}" r="2.4" fill="${LIGHTS[i % LIGHTS.length]}"/>`;
  }).join('');
  return `<svg viewBox="0 0 300 360" aria-hidden="true">
    <defs><radialGradient id="tg" cx=".5" cy=".1" r=".5"><stop offset="0" stop-color="#f3cf86" stop-opacity=".5"/><stop offset="1" stop-color="#f3cf86" stop-opacity="0"/></radialGradient></defs>
    <circle cx="150" cy="36" r="70" fill="url(#tg)"/>
    <ellipse cx="150" cy="348" rx="140" ry="10" fill="#000" opacity=".25"/>
    <rect x="138" y="308" width="24" height="36" fill="#5b3a29"/>
    <path d="M150 170L290 310H10Z" fill="#1b5040"/>
    <path d="M150 95L255 220H45Z" fill="#22604c"/>
    <path d="M150 40L220 140H80Z" fill="#2a7058"/>
    <path d="M150 40L220 140H150ZM150 95L255 220H150ZM150 170L290 310H150Z" fill="#000" opacity=".14"/>
    <path d="M80 140Q115 150 150 140T220 140M45 220Q97 232 150 220T255 220M10 310Q80 324 150 310T290 310" stroke="#eef3fa" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85"/>
    ${lights}
    ${starShape(150, 34, 18, 7.5, '#f3cf86')}
  </svg>`;
}

/* =========================================================
   Ефекти: сніг, конфеті
   ========================================================= */
function initSnow() {
  const c = $('#snow');
  const btn = $('#snowToggle');
  const ctx = c.getContext('2d');
  let W = 0, H = 0, flakes = [], raf = null;
  const pref = store.get('zp-snow');
  let on = pref === null ? !reduced : !!pref;

  const mk = (anyY) => ({ x: Math.random() * W, y: anyY ? Math.random() * H : -6, r: Math.random() * 2.1 + 0.6, s: Math.random() * 0.6 + 0.25, w: Math.random() * 6.28, o: Math.random() * 0.5 + 0.3 });
  function resize() {
    const d = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    c.width = W * d; c.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    flakes = Array.from({ length: Math.min(220, Math.round((W * H) / 12000)) }, () => mk(true));
  }
  function loop() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const f of flakes) {
      f.y += f.s; f.w += 0.012; f.x += Math.sin(f.w) * 0.35;
      if (f.y > H + 6) Object.assign(f, mk(false));
      ctx.globalAlpha = f.o;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    raf = requestAnimationFrame(loop);
  }
  function set(v) {
    on = v; store.set('zp-snow', v);
    btn.setAttribute('aria-pressed', String(v));
    if (v && !raf) { c.hidden = false; loop(); }
    if (!v) { cancelAnimationFrame(raf); raf = null; ctx.clearRect(0, 0, W, H); c.hidden = true; }
  }
  addEventListener('resize', resize);
  resize();
  btn.addEventListener('click', () => set(!on));
  set(on);
}

function confetti(n = 150) {
  if (reduced) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.appendChild(c);
  const d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight;
  c.width = W * d; c.height = H * d;
  const x = c.getContext('2d'); x.scale(d, d);
  const cols = ['#e6b65c', '#c4473b', '#5fa58a', '#f7f0e4', '#7fa7d9', '#f3cf86', '#d98bb0'];
  const ps = Array.from({ length: n }, () => ({
    x: W / 2 + (Math.random() - 0.5) * 120, y: H * 0.42,
    vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 15 - 4,
    r: Math.random() * 7 + 4, c: cols[(Math.random() * cols.length) | 0],
    a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3,
  }));
  const t0 = performance.now();
  (function frame(t) {
    x.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); x.restore();
    }
    if (t - t0 < 3400) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
  }
  if (btn) {
    const old = btn.textContent;
    btn.textContent = 'Скопійовано ✓';
    setTimeout(() => { btn.textContent = old; }, 1600);
  }
}

/* =========================================================
   Роутер
   ========================================================= */
let pendingScroll = null;

async function route() {
  clearTimers();
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean);
  window.scrollTo(0, 0);
  if (parts[0] === 'create' && FORMATS[parts[1]]) {
    document.body.dataset.view = 'builder';
    document.title = `${FORMATS[parts[1]].title} — Зимова пошта`;
    renderBuilder(parts[1]);
  } else if (parts[0] === 'v' && parts[1]) {
    document.body.dataset.view = 'viewer';
    document.title = 'Тобі лист — Зимова пошта';
    await renderViewer(parts[1], parts[2]);
  } else {
    document.body.dataset.view = 'home';
    document.title = 'Зимова пошта — новорічні листівки, квести та капсули часу';
    renderHome();
    if (pendingScroll) {
      const el = document.getElementById(pendingScroll);
      pendingScroll = null;
      if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }));
    }
  }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-goto]');
  if (!b) return;
  const id = b.dataset.goto;
  if (document.body.dataset.view === 'home') {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  } else {
    pendingScroll = id;
    location.hash = '#/';
  }
});

/* =========================================================
   Головна
   ========================================================= */
function renderHome() {
  const fmtCards = Object.entries(FORMATS).map(([k, f]) => `
    <a class="fmt" href="#/create/${k}">
      <div class="fmt-scene">${scene(f.theme)}<span class="fmt-icon">${ICONS[k]}</span></div>
      <div class="fmt-body">
        <h3>${f.name}</h3>
        <p>${f.desc}</p>
        <div class="fmt-meta"><span>≈ ${f.time} · 1–10 людей</span><span class="fmt-go">Створити →</span></div>
      </div>
    </a>`).join('');

  const demoNames = ['Мама', 'Тато', 'Оля', 'Дід', 'Сашко', 'Ірина'];

  app.innerHTML = `
  <section class="hero wrap">
    <div class="hero-text">
      <div class="eyebrow">Різдво · Новий рік ${NEXT_YEAR}</div>
      <h1>Запечатай тепло <em>в конверт</em> і надішли тим, кого любиш</h1>
      <p class="lead">Листівки, квести із загадками, капсули часу та хлопавки з передбаченнями — для однієї людини або для всієї компанії до 10 осіб. Без реєстрації: ти отримуєш посилання, і диво вже в дорозі.</p>
      <div class="hero-cta">
        <a class="btn btn-gold btn-lg" href="#/create/card">Написати листівку</a>
        <a class="btn btn-ghost btn-lg" href="#/create/quest">Скласти квест</a>
      </div>
      <ul class="hero-facts">
        <li><b>4</b>формати</li>
        <li><b>до 10</b>людей в одному листі</li>
        <li><b>0</b>реєстрацій</li>
      </ul>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="ha-card ha-1">${scene('tree')}</div>
      <div class="ha-card ha-2">${stampHtml('night')}</div>
      <div class="ha-letter"><span class="hand">Мамо, тату, з Різдвом!<br>Цього року ви — моє найбільше диво…</span></div>
      <div class="ha-pm">${postmark('ЗИМОВА ПОШТА • УКРАЇНА • ', NEXT_YEAR)}</div>
    </div>
  </section>

  <section class="section wrap" id="formats">
    <div class="section-head">
      <div class="eyebrow">Чотири способи здивувати</div>
      <h2>Обери, що покласти в конверт</h2>
      <p>Кожен формат працює і для однієї людини, і для групи. Оформлення — на твій смак: зоряна ніч, ялинка, затишок біля вікна чи зимовий світанок.</p>
    </div>
    <div class="formats">${fmtCards}</div>
  </section>

  <section class="section wrap" id="how">
    <div class="section-head">
      <div class="eyebrow">Як це працює</div>
      <h2>Три кроки до чийогось усміху</h2>
    </div>
    <div class="steps">
      <div class="step"><div class="step-num">1</div><h3>Обери формат</h3><p>Листівка, квест, капсула часу чи хлопавка. Вирішуй, кому: одній людині чи цілій компанії.</p></div>
      <div class="step"><div class="step-num">2</div><h3>Напиши від серця</h3><p>Додай текст, загадки чи передбачення, обери оформлення. Праворуч одразу видно, як це виглядатиме.</p></div>
      <div class="step"><div class="step-num">3</div><h3>Надішли посилання</h3><p>Запечатай конверт і перешли посилання в месенджер. Отримувач відкриє його з будь-якого телефона.</p></div>
    </div>
  </section>

  <section class="section wrap">
    <div class="group-sec">
      <div>
        <div class="section-head" style="margin-bottom:28px">
          <div class="eyebrow">Одному чи всім</div>
          <h2>Одне посилання — кулька для кожного</h2>
          <p>Пишеш для родини, друзів чи колег? Додай до 10 імен. Усі отримають одне посилання, побачать ялинку з кульками і знайдуть свою — з особистими словами лише для себе.</p>
        </div>
        <div class="aud-cards">
          <div class="aud-card"><span class="ic">1</span><div><h3>Для однієї людини</h3><p>Особисте привітання, звернене на ім’я. Ідеально для мами, коханої людини чи найкращого друга.</p></div></div>
          <div class="aud-card"><span class="ic">10</span><div><h3>Для групи до 10 осіб</h3><p>Спільний текст плюс особистий P.S., загадка чи передбачення для кожного. Можна надіслати й окремі посилання.</p></div></div>
        </div>
      </div>
      <div class="mini-tree">
        <div class="xtree">${treeSvg()}${demoNames.map((n, i) => `<span class="orn" style="left:${ORN_POS[i][0]}%;top:${ORN_POS[i][1]}%;--c:${ORN_COLORS[i]};--d:${i}"><span class="orn-ball"></span><span class="orn-name">${esc(n)}</span></span>`).join('')}</div>
      </div>
    </div>
  </section>

  <section class="section wrap" id="faq">
    <div class="section-head"><div class="eyebrow">Питання</div><h2>Те, що зазвичай питають</h2></div>
    <div class="faq">
      <details><summary>Чи треба реєструватися?</summary><p>Ні. Ти просто заповнюєш форму й отримуєш посилання. Ні пароля, ні пошти, ні оплати.</p></details>
      <details><summary>Де зберігається мій текст?</summary><p>Ніде, окрім самого посилання. Привітання стискається і кодується прямо в адресі сторінки, тож на сервер нічого не потрапляє. Хто має посилання — той може прочитати лист, тому надсилай його лише адресатам.</p></details>
      <details><summary>Як працює режим для групи?</summary><p>Додай від 2 до 10 імен. Усі отримують одне спільне посилання: відкривається ялинка з кульками, підписаними іменами. Кожен натискає свою кульку і бачить особисте привітання. Також можна скопіювати окреме посилання для кожної людини.</p></details>
      <details><summary>Чи можна підглянути відповіді квесту чи відкрити капсулу раніше?</summary><p>Відповіді не показуються на сторінці, а капсула чесно чекає на свою дату. Але це святкова гра, а не сейф: технічно підкований отримувач теоретично може розкодувати посилання. Не клади туди паролі й секрети.</p></details>
      <details><summary>Посилання дуже довге. Це нормально?</summary><p>Так, у ньому живе весь твій лист. Месенджери спокійно передають такі посилання. Якщо хочеш коротше — скористайся будь-яким сервісом скорочення посилань.</p></details>
      <details><summary>Чи можна змінити привітання після відправлення?</summary><p>Посилання — це запечатаний конверт, його вміст не змінюється. Чернетка зберігається у твоєму браузері, тож можна відредагувати її та надіслати нове посилання.</p></details>
    </div>
  </section>

  <section class="section wrap">
    <div class="final-cta">
      <div class="eyebrow">Свята вже близько</div>
      <h2>Хтось чекає саме на твій лист</h2>
      <p>Одна хвилина — і в чиємусь телефоні відкриється маленьке диво.</p>
      <a class="btn btn-gold btn-lg" href="#/create/card">Почати</a>
    </div>
  </section>`;
}

/* =========================================================
   Конструктор
   ========================================================= */
function defaultDate() { return `${NEXT_YEAR}-01-01T00:00`; }

function defaultState(type) {
  return {
    aud: 'one', g: '', people: [{ n: '', x: '' }], from: '',
    th: FORMATS[type].theme, m: '',
    q: type === 'quest' ? RIDDLES.slice(0, 3).map((r) => ({ ...r })) : [],
    gift: '', d: defaultDate(),
  };
}

function quickDates() {
  const y = NEXT_YEAR;
  const inWeek = new Date(); inWeek.setDate(inWeek.getDate() + 7); inWeek.setHours(9, 0, 0, 0);
  const inYear = new Date(); inYear.setFullYear(inYear.getFullYear() + 1); inYear.setHours(9, 0, 0, 0);
  const list = [];
  const xmas = new Date(`${y - 1}-12-24T18:00`);
  if (xmas > Date.now()) list.push(['Святвечір, 24.12', toLocalInput(xmas)]);
  list.push(['Опівночі 1 січня', `${y}-01-01T00:00`]);
  list.push(['За тиждень', toLocalInput(inWeek)]);
  list.push(['Через рік', toLocalInput(inYear)]);
  return list;
}

function renderBuilder(type) {
  const F = FORMATS[type];
  const KEY = 'zp-draft-' + type;
  const saved = store.get(KEY);
  const st = Object.assign(defaultState(type), saved && typeof saved === 'object' ? saved : {});
  if (!Array.isArray(st.people) || !st.people.length) st.people = [{ n: '', x: '' }];
  if (!THEMES[st.th]) st.th = F.theme;
  const save = () => store.set(KEY, st);

  const typeFields = {
    card: `
      <fieldset>
        <legend>Текст листівки</legend>
        <label class="field"><span class="sr-only">Текст листівки</span>
          <textarea data-k="m" rows="6" maxlength="1200" placeholder="Напиши те, що давно хотілося сказати…">${esc(st.m)}</textarea></label>
        <button type="button" class="link-btn" data-suggest>✦ Підказати текст</button>
      </fieldset>`,
    quest: `
      <fieldset>
        <legend>Загадки</legend>
        <p class="note" style="margin:-6px 0 14px">Від 1 до 7 загадок. Кілька правильних варіантів відповіді пиши через «/», регістр не важливий.</p>
        <div id="steps"></div>
        <div class="row">
          <button type="button" class="btn btn-ghost btn-sm" data-add-step>+ Своя загадка</button>
          <select data-lib aria-label="Додати загадку з колекції"><option value="">+ Взяти з колекції…</option>${RIDDLES.map((r, i) => `<option value="${i}">${esc(r.q.length > 48 ? r.q.slice(0, 48) + '…' : r.q)}</option>`).join('')}</select>
        </div>
      </fieldset>
      <fieldset>
        <legend>Фінал</legend>
        <label class="field"><span>Послання в подарунковій коробці</span>
          <textarea data-k="m" rows="4" maxlength="1000" placeholder="Ти впорав(ла)ся! Це було просто, бо ти знаєш мене найкраще…">${esc(st.m)}</textarea></label>
        <label class="field"><span>Де шукати справжній подарунок (необов’язково)</span>
          <input data-k="gift" maxlength="200" value="${esc(st.gift)}" placeholder="Наприклад: зазирни за книжкову полицю у вітальні"></label>
      </fieldset>`,
    capsule: `
      <fieldset>
        <legend>Лист у капсулі</legend>
        <label class="field"><span class="sr-only">Текст листа</span>
          <textarea data-k="m" rows="7" maxlength="1500" placeholder="Привіт із минулого! Коли ти читатимеш це, вже буде ${NEXT_YEAR}-й…">${esc(st.m)}</textarea></label>
        <label class="field"><span>Коли відкрити</span>
          <input type="datetime-local" data-k="d" value="${esc(st.d)}"></label>
        <div class="chips">${quickDates().map(([l, v]) => `<button type="button" class="chip" data-date="${v}">${l}</button>`).join('')}</div>
        <p class="note">Час рахується за годинником отримувача: «опівночі» настане в кожного у його власну північ.</p>
      </fieldset>`,
    cracker: `
      <fieldset>
        <legend>Привітання після «бах!»</legend>
        <label class="field"><span class="sr-only">Привітання</span>
          <textarea data-k="m" rows="3" maxlength="600" placeholder="Коротке привітання, яке з’явиться після хлопавки (необов’язково)">${esc(st.m)}</textarea></label>
        <p class="note">Своє передбачення можна вписати вище, біля імені. Хто залишиться без нього, отримає випадкове з нашої колекції (${PREDICTIONS.length} штуки, жартівливі й теплі).</p>
      </fieldset>`,
  };

  app.innerHTML = `
  <section class="builder wrap">
    <a class="back" href="#/">← Усі формати</a>
    <header class="builder-head">
      <div class="eyebrow">${F.name}</div>
      <h1>${F.title}</h1>
      <p>${F.lead}</p>
    </header>
    <div class="builder-grid">
      <form class="panel form" id="form" novalidate>
        <fieldset>
          <legend>Кому</legend>
          <div class="seg" role="group" aria-label="Для кого">
            <button type="button" data-aud="one">Одній людині</button>
            <button type="button" data-aud="group">Групі (до 10)</button>
          </div>
          <div id="aud-box"></div>
        </fieldset>
        <fieldset>
          <legend>Від кого</legend>
          <label class="field"><span class="sr-only">Від кого</span>
            <input data-k="from" maxlength="60" value="${esc(st.from)}" placeholder="Твоє ім’я або «Твоя сестра Марта»"></label>
        </fieldset>
        <fieldset>
          <legend>Оформлення</legend>
          <div class="themes">${Object.entries(THEMES).map(([k, n]) => `<button type="button" class="theme-opt" data-theme="${k}" aria-label="${n}">${scene(k)}<span>${n}</span></button>`).join('')}</div>
        </fieldset>
        ${typeFields[type]}
        <div class="form-error" id="err" role="alert"></div>
        <div class="submit-row">
          <button class="btn btn-gold btn-lg" type="submit">Запечатати й отримати посилання</button>
          <button type="button" class="link-btn" data-reset>Почати з чистого аркуша</button>
        </div>
      </form>
      <aside>
        <div class="sticky">
          <div class="eyebrow">Так це побачить отримувач</div>
          <div id="preview"></div>
          <div id="result"></div>
        </div>
      </aside>
    </div>
  </section>`;

  const form = $('#form');
  const audBox = $('#aud-box');

  function renderAud() {
    $$('[data-aud]', form).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.aud === st.aud)));
    if (st.aud === 'one') {
      const p = st.people[0];
      audBox.innerHTML = `
        <label class="field"><span>Ім’я отримувача</span>
          <input data-p="0" data-f="n" maxlength="40" value="${esc(p.n)}" placeholder="Наприклад, бабуся Галя"></label>
        <label class="field"><span>${PERSONAL[type]}</span>
          <textarea data-p="0" data-f="x" rows="2" maxlength="300" placeholder="${type === 'cracker' ? 'Цього року ти нарешті…' : 'Кілька слів лише для цієї людини'}">${esc(p.x)}</textarea></label>`;
    } else {
      audBox.innerHTML = `
        <label class="field"><span>Звертання до групи</span>
          <input data-k="g" maxlength="60" value="${esc(st.g)}" placeholder="Наприклад, «Моя найкраща родино»"></label>
        <div class="people-head"><span>Учасники · ${st.people.length}/10</span><span>Ім’я · ${PERSONAL_SHORT[type].toLowerCase()}</span></div>
        <ol class="people">${st.people.map((p, i) => `
          <li class="person">
            <span class="pnum">${i + 1}</span>
            <input data-p="${i}" data-f="n" maxlength="30" value="${esc(p.n)}" placeholder="Ім’я" aria-label="Ім’я учасника ${i + 1}">
            <input data-p="${i}" data-f="x" maxlength="300" value="${esc(p.x)}" placeholder="${PERSONAL_SHORT[type]} (необов’язково)" aria-label="${PERSONAL_SHORT[type]} для учасника ${i + 1}">
            <button type="button" class="icon-btn sm" data-del-person="${i}" aria-label="Видалити учасника ${i + 1}" ${st.people.length <= 2 ? 'disabled' : ''}>×</button>
          </li>`).join('')}</ol>
        <button type="button" class="btn btn-ghost btn-sm" data-add-person ${st.people.length >= 10 ? 'disabled' : ''}>+ Додати людину</button>`;
    }
  }

  function renderThemes() {
    $$('[data-theme]', form).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.theme === st.th)));
  }

  function renderSteps() {
    const box = $('#steps');
    if (!box) return;
    box.innerHTML = st.q.map((s, i) => `
      <div class="step-ed">
        <div class="step-ed-head"><span class="eyebrow">Загадка ${i + 1}</span>
          <button type="button" class="icon-btn sm" data-del-step="${i}" aria-label="Видалити загадку ${i + 1}" ${st.q.length <= 1 ? 'disabled' : ''}>×</button></div>
        <textarea data-q="${i}" data-f="q" rows="2" maxlength="300" placeholder="Питання або загадка" aria-label="Текст загадки ${i + 1}">${esc(s.q)}</textarea>
        <div class="two">
          <input data-q="${i}" data-f="a" maxlength="120" value="${esc(s.a)}" placeholder="Відповідь (варіанти через /)" aria-label="Відповідь на загадку ${i + 1}">
          <input data-q="${i}" data-f="h" maxlength="160" value="${esc(s.h || '')}" placeholder="Підказка (необов’язково)" aria-label="Підказка до загадки ${i + 1}">
        </div>
      </div>`).join('');
    const full = st.q.length >= 7;
    $('[data-add-step]', form).disabled = full;
    $('[data-lib]', form).disabled = full;
  }

  function preview() {
    const name = st.aud === 'one' ? (st.people[0].n.trim() || 'Ім’я отримувача') + ',' : (st.g.trim() || 'Дорогі мої');
    const placeholder = { card: 'Тут з’явиться твій текст…', quest: 'Послання, що чекає у фіналі квесту…', capsule: 'Лист, який відкриється в обраний день…', cracker: 'Бах! І передбачення на рік…' }[type];
    const msg = st.m.trim() || placeholder;
    let meta = '';
    if (type === 'quest') { const n = st.q.length; meta = `${n} ${plural(n, ['загадка', 'загадки', 'загадок'])} · ${n} ${plural(n, ['вогник', 'вогники', 'вогників'])} на гірлянді`; }
    if (type === 'capsule') meta = 'Відкриється: ' + fmtDate(st.d);
    if (type === 'cracker') {
      const list = st.aud === 'one' ? st.people.slice(0, 1) : st.people;
      const own = list.filter((p) => p.x.trim()).length;
      meta = own ? `Власних передбачень: ${own} з ${list.length}, решта — з колекції` : 'Передбачення — випадкові з колекції';
    }
    if (st.aud === 'group') meta = (meta ? meta + ' · ' : '') + 'Кожен знайде свою кульку на ялинці';
    const chips = st.aud === 'group' ? `<div class="pv-chips">${st.people.map((p) => `<span>${esc(p.n.trim() || '…')}</span>`).join('')}</div>` : '';
    $('#preview').innerHTML = `
      <div class="pv">
        <div class="pv-scene">${scene(st.th)}<span class="pv-badge">${F.name}</span></div>
        <div class="pv-body">
          <div class="pv-to hand">${esc(name)}</div>
          <div class="pv-msg hand">${nl2br(msg.length > 240 ? msg.slice(0, 240) + '…' : msg)}</div>
          <div class="pv-from hand">— ${esc(st.from.trim() || 'Твоє ім’я')}</div>
          ${chips}
          ${meta ? `<div class="pv-meta">${esc(meta)}</div>` : ''}
        </div>
      </div>`;
  }

  const clearResult = () => { $('#result').innerHTML = ''; };
  const refresh = () => { save(); preview(); clearResult(); };

  function validate() {
    if (st.aud === 'one' && !st.people[0].n.trim()) return 'Вкажи ім’я отримувача.';
    if (st.aud === 'group') {
      const filled = st.people.filter((p) => p.n.trim()).length;
      if (filled < 2) return 'Для групи потрібно щонайменше два імені.';
      if (filled < st.people.length) return 'Заповни імена всіх учасників або видали порожні рядки.';
    }
    if (!st.from.trim()) return 'Підпишись — від кого це привітання?';
    if (type === 'card' && !st.m.trim()) return 'Напиши текст листівки.';
    if (type === 'capsule' && !st.m.trim()) return 'Напиши лист для капсули.';
    if (type === 'quest') {
      const bad = st.q.findIndex((s) => !s.q.trim() || !s.a.trim());
      if (bad >= 0) return `У загадці ${bad + 1} бракує питання або відповіді.`;
      if (!st.m.trim()) return 'Напиши послання для фіналу квесту.';
    }
    if (type === 'capsule') {
      const t = new Date(st.d);
      if (!st.d || isNaN(t)) return 'Обери дату відкриття капсули.';
      if (t <= Date.now()) return 'Дата відкриття має бути в майбутньому.';
    }
    return '';
  }

  function payload() {
    const list = (st.aud === 'one' ? st.people.slice(0, 1) : st.people)
      .map((p) => { const o = { n: p.n.trim() }; if (p.x.trim()) o.x = p.x.trim(); return o; });
    const d = { v: 1, t: type, f: st.from.trim(), th: st.th, p: list, c: toLocalInput(new Date()).slice(0, 10) };
    if (st.aud === 'group' && st.g.trim()) d.g = st.g.trim();
    if (st.m.trim()) d.m = st.m.trim();
    if (type === 'quest') {
      d.q = st.q.map((s) => { const o = { q: s.q.trim(), a: s.a.trim() }; if ((s.h || '').trim()) o.h = s.h.trim(); return o; });
      if (st.gift.trim()) d.gf = st.gift.trim();
    }
    if (type === 'capsule') d.d = st.d;
    return d;
  }

  async function submit() {
    const err = validate();
    $('#err').textContent = err;
    if (err) { $('#err').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); return; }
    const data = payload();
    const code = await encode(data);
    const base = location.href.split('#')[0];
    const url = `${base}#/v/${code}`;
    const group = data.p.length > 1;
    $('#result').innerHTML = `
      <div class="panel result">
        <h3>Конверт запечатано!</h3>
        <p>${group ? 'Надішли це посилання всій групі: кожен знайде на ялинці кульку зі своїм ім’ям.' : `Надішли це посилання — і ${esc(data.p[0].n)} отримає твій лист.`}</p>
        <div class="linkbox"><input readonly value="${esc(url)}" aria-label="Посилання на привітання"><button type="button" class="btn btn-gold btn-sm" data-copy="${esc(url)}">Копіювати</button></div>
        <div class="row">
          <a class="btn btn-ghost btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Переглянути як отримувач ↗</a>
          ${navigator.share ? `<button type="button" class="btn btn-ghost btn-sm" data-share="${esc(url)}">Поділитися…</button>` : ''}
        </div>
        ${group ? `<ul class="plinks"><li class="muted small">Або окреме посилання для кожного:</li>${data.p.map((p, i) => `<li><span>${esc(p.n)}</span><button type="button" class="btn btn-ghost" data-copy="${esc(url + '/' + i)}">Копіювати</button></li>`).join('')}</ul>` : ''}
        <p class="len-note">Довжина посилання: ${url.length} символів. Увесь лист — усередині нього, на сервері нічого не зберігається.</p>
      </div>`;
    $('#result').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }

  form.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.k) st[t.dataset.k] = t.value;
    else if (t.dataset.p !== undefined) st.people[+t.dataset.p][t.dataset.f] = t.value;
    else if (t.dataset.q !== undefined) st.q[+t.dataset.q][t.dataset.f] = t.value;
    else return;
    if (t.dataset.f === 'n' && st.aud === 'group') $('.people-head span', form).textContent = `Учасники · ${st.people.length}/10`;
    refresh();
  });

  form.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-lib]');
    if (!sel || sel.value === '') return;
    if (st.q.length < 7) st.q.push({ ...RIDDLES[+sel.value] });
    sel.value = '';
    renderSteps(); refresh();
  });

  let wishIdx = Math.floor(Math.random() * WISHES.length);
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.type === 'submit') return;
    const ds = b.dataset;
    if (ds.aud) {
      st.aud = ds.aud;
      if (st.aud === 'group' && st.people.length < 2) st.people.push({ n: '', x: '' });
      if (st.aud === 'one') st.people = st.people.slice(0, 1);
      renderAud();
    } else if (ds.addPerson !== undefined) {
      if (st.people.length < 10) st.people.push({ n: '', x: '' });
      renderAud();
      const inputs = $$('.person input[data-f="n"]', form);
      inputs[inputs.length - 1]?.focus();
    } else if (ds.delPerson !== undefined) {
      st.people.splice(+ds.delPerson, 1);
      renderAud();
    } else if (ds.theme) {
      st.th = ds.theme; renderThemes();
    } else if (ds.suggest !== undefined) {
      st.m = WISHES[wishIdx++ % WISHES.length];
      $('[data-k="m"]', form).value = st.m;
    } else if (ds.addStep !== undefined) {
      if (st.q.length < 7) st.q.push({ q: '', a: '', h: '' });
      renderSteps();
      $$('.step-ed textarea', form).pop()?.focus();
    } else if (ds.delStep !== undefined) {
      st.q.splice(+ds.delStep, 1); renderSteps();
    } else if (ds.date) {
      st.d = ds.date; $('[data-k="d"]', form).value = st.d;
    } else if (ds.reset !== undefined) {
      if (!confirm('Очистити всю форму?')) return;
      store.del(KEY);
      renderBuilder(type);
      return;
    } else return;
    refresh();
  });

  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  $('#result').addEventListener('click', (e) => {
    const c = e.target.closest('[data-copy]');
    if (c) return copyText(c.dataset.copy, c);
    const s = e.target.closest('[data-share]');
    if (s) navigator.share({ title: 'Тобі лист із Зимової пошти', text: 'Відкрий, у мене для тебе дещо є ✨', url: s.dataset.share }).catch(() => {});
  });

  renderAud(); renderThemes(); renderSteps(); preview();
}

/* =========================================================
   Перегляд (отримувач)
   ========================================================= */
async function renderViewer(code, idxStr) {
  let d;
  try { d = await decode(code); } catch { d = null; }
  if (!d || !FORMATS[d.t] || !Array.isArray(d.p) || !d.p.length) return renderBroken();

  const group = d.p.length > 1;
  if (group && idxStr === undefined) return renderPicker(d, code);

  const i = Math.max(0, Math.min(d.p.length - 1, parseInt(idxStr, 10) || 0));
  const ctx = {
    code, i, group,
    person: d.p[i],
    back: group ? `<a class="back" href="#/v/${code}">← До ялинки</a>` : '',
    key: `zp-${d.t}-${hashStr(code)}-${i}`,
  };
  VIEWS[d.t](d, ctx);
}

function renderBroken() {
  app.innerHTML = `
    <section class="stage broken">
      <div class="eyebrow">Ой</div>
      <h1 class="stage-title">Цей конверт пошкодився в дорозі</h1>
      <p class="stage-sub">Схоже, посилання скопіювалося не повністю. Попроси відправника надіслати його ще раз — або створи власне привітання.</p>
      <a class="btn btn-gold" href="#/">На головну</a>
    </section>`;
}

const ctaHtml = () => `
  <div class="cta-mini">
    <p>Захотілося й собі когось порадувати?</p>
    <a class="btn btn-ghost" href="#/">Створити своє привітання</a>
  </div>`;

function renderPicker(d, code) {
  app.innerHTML = `
    <section class="stage picker">
      <div class="eyebrow">${esc(FORMATS[d.t].name)} від ${esc(d.f)}</div>
      <h1 class="stage-title">${esc(d.g || 'Для всіх, хто поруч')}</h1>
      <p class="stage-sub">На ялинці висить кулька для кожного з вас. Знайди свою і натисни на неї.</p>
      <div class="xtree">
        ${treeSvg()}
        ${d.p.map((p, i) => `<a class="orn" href="#/v/${code}/${i}" style="left:${ORN_POS[i][0]}%;top:${ORN_POS[i][1]}%;--c:${ORN_COLORS[i]};--d:${i}"><span class="orn-ball"></span><span class="orn-name">${esc(p.n)}</span></a>`).join('')}
      </div>
    </section>`;
}

function typeText(el, text, done) {
  if (reduced || !text) { el.textContent = text; done && done(); return; }
  const stepN = Math.max(1, Math.ceil(text.length / 170));
  let i = 0;
  const skip = () => { i = text.length; };
  el.closest('.card-full, .paper-card')?.addEventListener('click', skip, { once: true });
  const t = every(() => {
    i = Math.min(text.length, i + stepN);
    el.textContent = text.slice(0, i);
    if (i >= text.length) { clearInterval(t); done && done(); }
  }, 30);
}
const showLater = (root = app) => $$('.later', root).forEach((el, k) => later(() => el.classList.add('shown'), 150 + k * 350));

/* ---------- Листівка ---------- */
function viewCard(d, ctx) {
  const p = ctx.person;
  app.innerHTML = `
    <section class="stage">
      ${ctx.back}
      <div class="env-wrap">
        <div class="env" id="env">
          <div class="env-back"></div>
          <div class="env-letter">${scene(d.th)}</div>
          <div class="env-front">
            <div class="env-addr"><span class="small">Кому</span><span class="hand big">${esc(p.n)}</span><span class="small">Від: ${esc(d.f)}</span></div>
            <div class="env-pm">${postmark('ЗИМОВА ПОШТА • УКРАЇНА • ', NEXT_YEAR)}</div>
            <div class="env-stamp">${stampHtml(d.th)}</div>
          </div>
          <div class="env-flap"></div>
          <button class="seal" id="seal" aria-label="Зламати печатку й відкрити конверт">З</button>
        </div>
        <p class="hint-text">Натисни на печатку, щоб відкрити</p>
      </div>
    </section>`;
  $('#seal').addEventListener('click', () => {
    $('#env').classList.add('open');
    $('.hint-text').style.visibility = 'hidden';
    later(() => showCard(d, ctx), reduced ? 50 : 1600);
  });
}

function showCard(d, ctx) {
  const p = ctx.person;
  app.innerHTML = `
    <section class="stage">
      ${ctx.back}
      <article class="card-full reveal">
        <div class="card-scene">${scene(d.th)}</div>
        <div class="card-paper">
          ${d.g ? `<div class="card-sub">${esc(d.g)}</div>` : ''}
          <div class="card-to hand">${esc(p.n)},</div>
          <div class="card-msg hand" id="typed"></div>
          ${p.x ? `<div class="card-ps hand later">P.S. ${nl2br(p.x)}</div>` : ''}
          <div class="card-from hand later">— ${esc(d.f)}</div>
        </div>
      </article>
      <div class="later">${ctaHtml()}</div>
    </section>`;
  later(() => confetti(), 400);
  typeText($('#typed'), d.m || '', () => showLater());
}

/* ---------- Квест ---------- */
const norm = (s) => String(s).toLowerCase().replace(/[’'`ʼ]/g, '').replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
function checkAnswer(input, answers) {
  const inp = ' ' + norm(input) + ' ';
  return String(answers).split('/').map(norm).filter(Boolean).some((a) => inp.includes(' ' + a + ' '));
}

function garlandHtml(n, lit, justLit = -1) {
  const bulbs = Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : 0.06 + (0.88 * i) / (n - 1);
    const y = (1 - t) ** 2 * 6 + 2 * (1 - t) * t * 62 + t ** 2 * 6; // точка на кривій дроту (у px з 96)
    return `<span class="bulb ${i < lit ? 'on' : ''} ${i === justLit ? 'just' : ''}" style="left:${(t * 100).toFixed(2)}%;top:${(y + 4).toFixed(1)}px;--c:${LIGHTS[i % LIGHTS.length]};--i:${i}"></span>`;
  }).join('');
  return `<div class="garland" aria-label="Запалено ${lit} з ${n} вогників" role="img"><svg viewBox="0 0 100 96" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6Q50 62 100 6" stroke="#48536a" stroke-width="1.5" fill="none" vector-effect="non-scaling-stroke"/></svg>${bulbs}</div>`;
}

function viewQuest(d, ctx) {
  const steps = Array.isArray(d.q) ? d.q : [];
  const n = steps.length;
  const p = ctx.person;
  let prog = store.get(ctx.key) || { s: 0, started: false, done: false };
  const persist = () => store.set(ctx.key, prog);

  function intro() {
    app.innerHTML = `
      <section class="stage">
        ${ctx.back}
        <div class="eyebrow">Новорічний квест від ${esc(d.f)}</div>
        <h1 class="stage-title">${esc(p.n)}, у тебе ${n} ${plural(n, ['загадка', 'загадки', 'загадок'])}</h1>
        <p class="stage-sub">Кожна правильна відповідь запалює вогник на гірлянді. Запали всі — і відкриєш подарунок.</p>
        ${garlandHtml(n, 0)}
        <button class="btn btn-gold btn-lg" id="go">Почати квест</button>
      </section>`;
    $('#go').addEventListener('click', () => { prog.started = true; persist(); step(); });
  }

  function step(justLit = -1) {
    const s = steps[prog.s];
    let wrong = 0;
    const msgs = ['Майже! Спробуй ще раз.', 'Ні, але ти вже близько…', 'Холодно, як у Карпатах у січні. Ще спроба?', 'Не здавайся, все вийде!'];
    app.innerHTML = `
      <section class="stage">
        ${ctx.back}
        ${garlandHtml(n, prog.s, justLit)}
        <div class="paper-card" id="qc">
          <div class="eyebrow">Загадка ${prog.s + 1} з ${n}</div>
          <p class="riddle">${nl2br(s.q)}</p>
          <form class="qa" id="qa" autocomplete="off">
            <input id="ans" placeholder="Твоя відповідь" aria-label="Твоя відповідь" maxlength="120">
            <button class="btn btn-red" type="submit">Перевірити</button>
          </form>
          <div class="q-feedback" id="fb" aria-live="polite"></div>
          <div class="q-tools">
            <button type="button" class="link-btn" id="hintBtn" hidden>Показати підказку</button>
            <button type="button" class="link-btn" id="giveUp" hidden>Здатися й подивитися відповідь</button>
          </div>
          <p class="q-hint" id="hint" hidden></p>
        </div>
      </section>`;
    const ans = $('#ans'), fb = $('#fb'), card = $('#qc');
    if (!matchMedia('(pointer: coarse)').matches) ans.focus();

    function success() {
      fb.className = 'q-feedback good';
      fb.textContent = 'Правильно! Вогник запалено ✨';
      $('#qa button').disabled = true; ans.disabled = true;
      prog.s += 1; persist();
      later(() => (prog.s >= n ? finale(true) : step(prog.s - 1)), 1000);
    }

    $('#qa').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!ans.value.trim()) return;
      if (checkAnswer(ans.value, s.a)) return success();
      wrong += 1;
      fb.className = 'q-feedback bad';
      fb.textContent = msgs[(wrong - 1) % msgs.length];
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      ans.select();
      if (wrong >= 2 && s.h) $('#hintBtn').hidden = false;
      if (wrong >= 4) $('#giveUp').hidden = false;
    });
    $('#hintBtn').addEventListener('click', () => { $('#hint').hidden = false; $('#hint').textContent = 'Підказка: ' + s.h; $('#hintBtn').hidden = true; });
    $('#giveUp').addEventListener('click', () => {
      $('#hint').hidden = false;
      $('#hint').textContent = 'Відповідь: ' + String(s.a).split('/')[0];
      $('#giveUp').hidden = true;
      later(success, 1400);
    });
  }

  function finale(fresh) {
    prog.done = true; persist();
    app.innerHTML = `
      <section class="stage">
        ${ctx.back}
        ${garlandHtml(n, n, fresh ? n - 1 : -1)}
        <h1 class="stage-title">Усі вогники горять!</h1>
        <p class="stage-sub" id="giftSub">Залишилося останнє — відкрий подарунок.</p>
        <button class="gift" id="gift" aria-label="Відкрити подарунок"><span class="gift-box"></span><span class="gift-lid"><span class="gift-bow"></span></span></button>
        <div id="giftOut"></div>
      </section>`;
    $('#gift').addEventListener('click', function open() {
      const g = $('#gift');
      if (g.classList.contains('opened')) return;
      g.classList.add('opened');
      $('#giftSub').textContent = '';
      confetti();
      later(() => {
        $('#giftOut').innerHTML = `
          <div class="paper-card reveal">
            <div class="eyebrow">Послання від ${esc(d.f)}</div>
            <div class="card-msg hand" style="margin-top:10px" id="typed"></div>
            ${p.x ? `<div class="card-ps hand later">${nl2br(p.x)}</div>` : ''}
            ${d.gf ? `<div class="gift-where later"><b>Де шукати подарунок</b>${nl2br(d.gf)}</div>` : ''}
            <div class="card-from hand later">— ${esc(d.f)}</div>
          </div>
          <div class="later"><button type="button" class="link-btn" id="again" style="margin-top:18px">Пройти квест ще раз</button>${ctaHtml()}</div>`;
        typeText($('#typed'), d.m || '', () => showLater());
        $('#again').addEventListener('click', () => { prog = { s: 0, started: false, done: false }; persist(); clearTimers(); intro(); });
      }, reduced ? 0 : 700);
    });
  }

  if (!n) return finale(false);
  if (prog.done || prog.s >= n) finale(false);
  else if (prog.started) step();
  else intro();
}

/* ---------- Капсула часу ---------- */
function globeSvg(locked) {
  const r = rng(7);
  const flakes = Array.from({ length: 18 }, () => `<circle cx="${(62 + r() * 106).toFixed(0)}" cy="${(40 + r() * 70).toFixed(0)}" r="${(r() * 1.8 + 0.8).toFixed(1)}" fill="#fff" style="animation-delay:-${(r() * 5).toFixed(1)}s"/>`).join('');
  return `<svg class="globe" viewBox="0 0 230 250" aria-hidden="true">
    <defs><radialGradient id="gl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#9fc0ea" stop-opacity=".45"/><stop offset="1" stop-color="#1c2a45" stop-opacity=".85"/></radialGradient>
    <clipPath id="gc"><circle cx="115" cy="104" r="84"/></clipPath></defs>
    <circle cx="115" cy="104" r="84" fill="url(#gl)"/>
    <g clip-path="url(#gc)">
      <path d="M30 150Q115 130 200 150V200H30Z" fill="#eef3fa"/>
      ${pine(84, 150, 46, '#2a7058')}${pine(150, 148, 36, '#22604c')}
      <g transform="translate(96 108) rotate(-6)"><rect width="46" height="30" rx="2" fill="#f7f0e4"/><path d="M0 2l23 15 23-15" stroke="#c4473b" stroke-width="2" fill="none"/><circle cx="23" cy="17" r="5" fill="#c4473b"/></g>
      <g class="glass-snow">${flakes}</g>
    </g>
    <ellipse cx="86" cy="62" rx="22" ry="12" fill="#fff" opacity=".22" transform="rotate(-30 86 62)"/>
    <path d="M44 178h142l14 46H30Z" fill="#7a4b33"/><rect x="24" y="220" width="182" height="16" rx="4" fill="#5b3a29"/>
    <path d="M60 196h110" stroke="#e6b65c" stroke-width="3" stroke-dasharray="2 6" stroke-linecap="round"/>
    ${locked ? '<g transform="translate(97 186)"><rect x="0" y="12" width="36" height="28" rx="5" fill="#e6b65c"/><path d="M7 12V8a11 11 0 0 1 22 0v4" stroke="#e6b65c" stroke-width="5" fill="none"/><circle cx="18" cy="25" r="4" fill="#5b3a29"/></g>' : ''}
  </svg>`;
}

function icsDownload(d) {
  const dt = new Date(d.d);
  const f = (x) => `${x.getUTCFullYear()}${pad(x.getUTCMonth() + 1)}${pad(x.getUTCDate())}T${pad(x.getUTCHours())}${pad(x.getUTCMinutes())}00Z`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zymova Poshta//UK', 'BEGIN:VEVENT',
    `UID:${Date.now()}@zymova-poshta`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(dt)}`, `DTEND:${f(new Date(dt.getTime() + 15 * 60000))}`,
    `SUMMARY:Відкрити капсулу часу від ${String(d.f).replace(/[,;\\]/g, ' ')}`, `URL:${location.href}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Капсула часу відкрилася', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'kapsula-chasu.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function viewCapsule(d, ctx) {
  const target = new Date(d.d);
  const p = ctx.person;
  if (isNaN(target) || target <= Date.now()) return openCapsule(d, ctx, false);

  app.innerHTML = `
    <section class="stage">
      ${ctx.back}
      <div class="eyebrow">Капсула часу від ${esc(d.f)}</div>
      <h1 class="stage-title">${esc(p.n)}, ще трохи терпіння</h1>
      <p class="stage-sub">Цей лист запечатано до <b>${esc(fmtDate(d.d))}</b>. Повертайся за цим самим посиланням, коли настане час.</p>
      ${globeSvg(true)}
      <div class="countdown" role="timer" aria-live="off">
        <div class="cd"><b id="cdD">0</b><span>днів</span></div>
        <div class="cd"><b id="cdH">00</b><span>годин</span></div>
        <div class="cd"><b id="cdM">00</b><span>хвилин</span></div>
        <div class="cd"><b id="cdS">00</b><span>секунд</span></div>
      </div>
      <div class="row" style="justify-content:center;margin-top:22px">
        <button type="button" class="btn btn-ghost" id="ics">Нагадати мені в календарі</button>
      </div>
    </section>`;
  $('#ics').addEventListener('click', () => icsDownload(d));

  const tick = () => {
    const ms = target - Date.now();
    if (ms <= 0) { clearTimers(); openCapsule(d, ctx, true); return; }
    const s = Math.floor(ms / 1000);
    $('#cdD').textContent = Math.floor(s / 86400);
    $('#cdH').textContent = pad(Math.floor((s % 86400) / 3600));
    $('#cdM').textContent = pad(Math.floor((s % 3600) / 60));
    $('#cdS').textContent = pad(s % 60);
  };
  tick();
  every(tick, 1000);
}

function openCapsule(d, ctx, live) {
  const p = ctx.person;
  app.innerHTML = `
    <section class="stage">
      ${ctx.back}
      <div class="eyebrow">Капсулу відкрито</div>
      <h1 class="stage-title">Лист із минулого</h1>
      <p class="stage-sub">${d.c ? `Написано ${esc(fmtDate(d.c, false))}. ` : ''}Він чекав саме на цей момент.</p>
      <article class="card-full reveal">
        <div class="card-scene">${scene(d.th)}</div>
        <div class="card-paper">
          <div class="card-to hand">${esc(p.n)},</div>
          <div class="card-msg hand" id="typed"></div>
          ${p.x ? `<div class="card-ps hand later">${nl2br(p.x)}</div>` : ''}
          <div class="card-from hand later">— ${esc(d.f)}</div>
        </div>
      </article>
      <div class="later">${ctaHtml()}</div>
    </section>`;
  if (live || !store.get(ctx.key)) { later(() => confetti(), 300); store.set(ctx.key, 1); }
  typeText($('#typed'), d.m || '', () => showLater());
}

/* ---------- Хлопавка ---------- */
function viewCracker(d, ctx) {
  const p = ctx.person;
  const pred = p.x || PREDICTIONS[(hashStr(String(d.f) + (d.c || '')) + ctx.i * 7) % PREDICTIONS.length];
  const opened = !!store.get(ctx.key);

  app.innerHTML = `
    <section class="stage">
      ${ctx.back}
      <div class="eyebrow">Хлопавка від ${esc(d.f)}</div>
      <h1 class="stage-title">${esc(p.n)}, тягни!</h1>
      <p class="stage-sub" id="crSub">Усередині — передбачення на ${NEXT_YEAR} рік. Потягни хлопавку за кінці або натисни кнопку.</p>
      <div class="cracker-zone">
        <div class="cracker" id="cr" role="button" tabindex="0" aria-label="Розірвати хлопавку">
          <div class="cr-half cr-left"><div class="cr-tail"></div><div class="cr-band"></div><div class="cr-body"></div></div>
          <div class="cr-half cr-right"><div class="cr-tail"></div><div class="cr-band"></div><div class="cr-body"></div></div>
        </div>
        <div class="bang" aria-hidden="true">БАХ!</div>
      </div>
      <button class="btn btn-gold btn-lg" id="pull">Тягни!</button>
      <div id="crOut"></div>
    </section>`;

  const cr = $('#cr');
  let popped = false;
  function pop(instant) {
    if (popped) return;
    popped = true;
    cr.style.setProperty('--pull', '0px');
    cr.classList.add('popped');
    $('#pull').hidden = true;
    $('#crSub').textContent = '';
    if (!instant) confetti(180);
    store.set(ctx.key, 1);
    later(() => {
      $('#crOut').innerHTML = `
        <div class="slip reveal">
          <div class="eyebrow">Передбачення на ${NEXT_YEAR}</div>
          <p>${nl2br(pred)}</p>
        </div>
        ${d.m ? `<div class="paper-card later" style="margin-top:28px"><div class="card-msg hand">${nl2br(d.m)}</div><div class="card-from hand">— ${esc(d.f)}</div></div>` : ''}
        <div class="later">${ctaHtml()}</div>`;
      showLater();
    }, instant || reduced ? 0 : 650);
  }

  // Перетягування за кінці
  let startX = null, pulled = 0;
  cr.addEventListener('pointerdown', (e) => { if (popped) return; startX = e.clientX; cr.setPointerCapture(e.pointerId); cr.querySelectorAll('.cr-half').forEach((h) => { h.style.transition = 'none'; }); });
  cr.addEventListener('pointermove', (e) => {
    if (startX === null) return;
    pulled = Math.min(70, Math.abs(e.clientX - startX) / 2);
    cr.style.setProperty('--pull', pulled + 'px');
    if (pulled >= 60) { startX = null; cr.querySelectorAll('.cr-half').forEach((h) => { h.style.transition = ''; }); pop(false); }
  });
  const release = () => {
    if (startX === null) return;
    const wasTap = pulled < 4;
    startX = null; pulled = 0;
    cr.querySelectorAll('.cr-half').forEach((h) => { h.style.transition = ''; });
    cr.style.setProperty('--pull', '0px');
    if (wasTap) { cr.style.setProperty('--pull', '6px'); later(() => cr.style.setProperty('--pull', '0px'), 160); }
  };
  cr.addEventListener('pointerup', release);
  cr.addEventListener('pointercancel', release);
  cr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pop(false); } });
  $('#pull').addEventListener('click', () => pop(false));

  if (opened) pop(true);
}

const VIEWS = { card: viewCard, quest: viewQuest, capsule: viewCapsule, cracker: viewCracker };

/* =========================================================
   Старт
   ========================================================= */
initSnow();
addEventListener('hashchange', route);
route();
