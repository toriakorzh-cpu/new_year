'use strict';
/*
 * Зимова пошта — статичний сайт новорічних привітань.
 * Сервера немає: кожне привітання стиснуте й закодоване прямо в посиланні (#/v/<код>).
 * Порядок скриптів: data.js → scenes.js → music.js → export.js → app.js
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

let timers = [];
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const every = (fn, ms) => { const t = setInterval(fn, ms); timers.push(t); return t; };
const clearTimers = () => { timers.forEach((t) => { clearTimeout(t); clearInterval(t); }); timers = []; };

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватний режим або переповнено */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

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
const songById = (id) => SONGS.find((s) => s.id === id) || null;
const themeName = (th) => THEMES[th] || (PHOTO_BY_ID[th] && PHOTO_BY_ID[th].name) || th;

function applyFont(el, fo) {
  const f = FONTS[fo] || FONTS.caveat;
  el.style.setProperty('--hand', f.css);
  el.style.setProperty('--hs', String(f.scale));
  el.style.setProperty('--hand-style', f.style || 'normal');
}

let toastT = null;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('shown');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('shown'), 3200);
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

const PERSONAL = {
  card: 'Особистий P.S. (необов’язково)',
  music: 'Особистий P.S. (необов’язково)',
  quest: 'Особисті слова у фіналі (необов’язково)',
  capsule: 'Особисті рядки (необов’язково)',
  cracker: 'Своє передбачення (інакше — випадкове)',
};
const PERSONAL_SHORT = {
  card: 'Особистий P.S.',
  music: 'Особистий P.S.',
  quest: 'Особисте слово у фіналі',
  capsule: 'Особисті рядки',
  cracker: 'Своє передбачення',
};

/* =========================================================
   Ефекти: сніг, конфеті, ноти
   ========================================================= */
function initSnow() {
  const c = $('#snow');
  const btn = $('#snowToggle');
  const ctx = c.getContext('2d');
  let W = 0, H = 0, flakesArr = [], raf = null;
  const pref = store.get('zp-snow');
  let on = pref === null ? !reduced : !!pref;

  const mk = (anyY) => ({ x: Math.random() * W, y: anyY ? Math.random() * H : -6, r: Math.random() * 2.1 + 0.6, s: Math.random() * 0.6 + 0.25, w: Math.random() * 6.28, o: Math.random() * 0.5 + 0.3 });
  function resize() {
    const d = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    c.width = W * d; c.height = H * d;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    flakesArr = Array.from({ length: Math.min(220, Math.round((W * H) / 12000)) }, () => mk(true));
  }
  function loop() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const f of flakesArr) {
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

/* Кнопка, що показує процес під час довгої дії (генерація файлу тощо). */
async function busy(btn, fn) {
  if (btn.disabled) return;
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Готую…';
  try { await fn(); } catch (e) { console.error(e); toast('Не вдалося створити файл. Спробуй ще раз.'); }
  btn.disabled = false;
  btn.innerHTML = old;
}

/* =========================================================
   Музика
   ========================================================= */
const box = createMusicBox();
let fab = null, musicCode = null, previewId = null;

function spawnNote(area) {
  if (reduced) return;
  const s = document.createElement('span');
  s.className = 'fnote';
  s.textContent = Math.random() < 0.5 ? '♪' : '♫';
  if (area && document.body.contains(area)) {
    const r = area.getBoundingClientRect();
    s.style.left = (r.left + Math.random() * r.width) + 'px';
    s.style.top = (r.top + r.height * (0.5 + Math.random() * 0.45)) + 'px';
  } else {
    s.style.right = (20 + Math.random() * 40) + 'px';
    s.style.bottom = (70 + Math.random() * 20) + 'px';
  }
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 2600);
}

function stopMusic() {
  box.stop();
  previewId = null;
  if (fab) { fab.remove(); fab = null; }
  musicCode = null;
}
function updateFab(on) {
  if (!fab) return;
  fab.innerHTML = on ? '<span aria-hidden="true">❚❚</span> Пауза' : '<span aria-hidden="true">♪</span> Мелодія';
  fab.setAttribute('aria-pressed', String(on));
}
function startViewerMusic(d, area) {
  const song = songById(d.s);
  const onNote = () => { if (Math.random() < 0.5) spawnNote(area); };
  if (isUrl(d.su)) {
    box.playUrl(d.su, onNote).catch(() => { if (song) box.playSong(song, onNote); else { toast('Не вдалося відтворити пісню за посиланням'); updateFab(false); } });
  } else if (song) playTrack(song, onNote).catch(() => { toast('Торкнися ще раз, щоб увімкнути музику'); updateFab(false); });
  updateFab(true);
}
function playTrack(song, onNote, loop = true) {
  if (song.src) return box.playUrl(song.src, onNote);
  box.playSong(song, onNote, loop);
  return Promise.resolve();
}
function hasMusic(d) { return !!(songById(d.s) || isUrl(d.su)); }
function setupFab(d, code, area) {
  if (!hasMusic(d)) return;
  if (fab && musicCode === code) return;
  stopMusic();
  musicCode = code;
  fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'music-fab';
  fab.addEventListener('click', (e) => {
    e.stopPropagation();
    if (box.playing) { box.stop(); updateFab(false); } else startViewerMusic(d, area);
  });
  document.body.appendChild(fab);
  updateFab(false);
}

/* =========================================================
   Роутер
   ========================================================= */
let pendingScroll = null;
let viewAbort = null;

async function route() {
  clearTimers();
  if (viewAbort) viewAbort.abort();
  viewAbort = new AbortController();
  const h = location.hash.replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean);
  const isViewer = parts[0] === 'v' && parts[1];
  if (!isViewer || parts[1] !== musicCode) stopMusic();
  else if (previewId) { box.stop(); previewId = null; }
  app.removeAttribute('style');
  window.scrollTo(0, 0);
  if (parts[0] === 'create' && FORMATS[parts[1]]) {
    document.body.dataset.view = 'builder';
    document.title = `${FORMATS[parts[1]].title} — Зимова пошта`;
    renderBuilder(parts[1]);
  } else if (isViewer) {
    document.body.dataset.view = 'viewer';
    document.title = 'Тобі лист — Зимова пошта';
    await renderViewer(parts[1], parts[2]);
  } else {
    document.body.dataset.view = 'home';
    document.title = 'Зимова пошта — новорічні листівки, квести та музичні візитівки';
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

/* Прослуховування мелодій у конструкторі та на головній */
function togglePreview(id, root) {
  const mark = (pid) => $$('[data-preview]', root).forEach((b) => {
    const on = b.dataset.preview === pid;
    b.classList.toggle('playing', on);
    b.textContent = on ? '❚❚' : '▶';
    b.setAttribute('aria-pressed', String(on));
  });
  if (previewId === id) { box.stop(); previewId = null; mark(null); return; }
  const song = songById(id);
  if (!song) return;
  playTrack(song, null, false).catch(() => toast('Не вдалося відтворити запис'));
  previewId = id;
  mark(id);
}

/* =========================================================
   Головна
   ========================================================= */
function quickSend(text, type) {
  const key = 'zp-draft-' + type;
  const dr = store.get(key) || {};
  dr.m = text;
  store.set(key, dr);
  location.hash = '#/create/' + type;
}

function wishCardsHtml(catId) {
  const cat = WISH_CATS.find((c) => c.id === catId) || WISH_CATS[0];
  return cat.items.map((t, i) => `
    <article class="wish-card">
      <p>${esc(t)}</p>
      <div class="wish-actions">
        <button type="button" class="btn btn-gold btn-sm" data-send="card" data-cat="${cat.id}" data-i="${i}">Листівкою</button>
        <button type="button" class="btn btn-ghost btn-sm" data-send="music" data-cat="${cat.id}" data-i="${i}">З мелодією ♪</button>
        <button type="button" class="icon-btn sm" data-copywish="${cat.id}:${i}" aria-label="Скопіювати текст" title="Скопіювати текст">⧉</button>
      </div>
    </article>`).join('');
}

function renderHome() {
  const fmtCards = Object.entries(FORMATS).map(([k, f]) => `
    <a class="fmt" href="#/create/${k}">
      <div class="fmt-scene">${scene(f.theme)}<span class="fmt-icon">${ICONS[k]}</span></div>
      <div class="fmt-body">
        <h3>${f.name}</h3>
        <p>${f.desc}</p>
        <div class="fmt-meta"><span>≈ ${f.time}</span><span class="fmt-go">Створити →</span></div>
      </div>
    </a>`).join('');

  const demoNames = ['Мама', 'Тато', 'Оля', 'Дід', 'Сашко', 'Ірина'];
  const photoStrip = PHOTOS.slice(0, 8).map((p) => `<img src="${p.file}" alt="${esc(p.name)}" loading="lazy">`).join('');
  const themeCount = Object.keys(THEMES).length + PHOTOS.length;

  app.innerHTML = `
  <section class="hero wrap">
    <div class="hero-text">
      <div class="eyebrow">Різдво · Новий рік ${NEXT_YEAR}</div>
      <h1>Запечатай тепло <em>в конверт</em> і надішли тим, кого любиш</h1>
      <p class="lead">Листівки, музичні візитівки з колядками, квести із загадками, капсули часу та хлопавки з передбаченнями — для однієї людини або для всієї компанії до 10 осіб. Без реєстрації: ти отримуєш посилання, а ще можеш завантажити листівку картинкою.</p>
      <div class="hero-cta">
        <a class="btn btn-gold btn-lg" href="#/create/card">Написати листівку</a>
        <a class="btn btn-ghost btn-lg" href="#/create/music">♪ Візитівка з мелодією</a>
      </div>
      <ul class="hero-facts">
        <li><b>${themeCount}</b>заставок</li>
        <li><b>${SONGS.length}</b>мелодій</li>
        <li><b>${WISH_CATS.reduce((n, c) => n + c.items.length, 0)}</b>готових побажань</li>
      </ul>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="ha-card ha-1">${bgHtml('tram')}</div>
      <div class="ha-card ha-2">${stampHtml('village', NEXT_YEAR)}</div>
      <div class="ha-letter"><span class="hand">Мамо, тату, з Різдвом!<br>Цього року ви — моє найбільше диво…</span></div>
      <div class="ha-pm">${postmark('ЗИМОВА ПОШТА • УКРАЇНА • ', NEXT_YEAR)}</div>
    </div>
  </section>

  <section class="section wrap" id="formats">
    <div class="section-head">
      <div class="eyebrow">П’ять способів здивувати</div>
      <h2>Обери, що покласти в конверт</h2>
      <p>Кожен формат працює і для однієї людини, і для групи. До будь-якого можна додати мелодію, обрати одну з ${themeCount} заставок або завантажити своє фото.</p>
    </div>
    <div class="formats">${fmtCards}</div>
  </section>

  <section class="section wrap" id="wishes">
    <div class="section-head">
      <div class="eyebrow">Немає часу писати?</div>
      <h2>Готові побажання</h2>
      <p>Обери текст — і за хвилину надішли його листівкою чи музичною візитівкою. Ім’я та підпис додаси на наступному кроці, а текст за бажанням підправиш.</p>
    </div>
    <div class="chips cat-chips" role="tablist">${WISH_CATS.map((c, i) => `<button type="button" class="chip" role="tab" data-wcat="${c.id}" aria-selected="${i === 0}">${esc(c.name)}</button>`).join('')}</div>
    <div class="wish-grid" id="wishGrid">${wishCardsHtml(WISH_CATS[0].id)}</div>
  </section>

  <section class="section wrap" id="music">
    <div class="music-sec">
      <div>
        <div class="section-head" style="margin-bottom:24px">
          <div class="eyebrow">Візитівка, що звучить</div>
          <h2>${SONGS.length} різдвяних мелодій</h2>
          <p>Класичні колядки, зіграні музичною скринькою, і святкові аудіозаписи. Додай одну до листівки — вона заграє, щойно отримувач відкриє привітання. Або завантаж свою пісню.</p>
        </div>
        <a class="btn btn-gold btn-lg" href="#/create/music">Створити музичну візитівку</a>
      </div>
      <ol class="song-list">${SONGS.map((s, i) => `
        <li><button type="button" class="song-play" data-preview="${s.id}" aria-label="Прослухати ${esc(s.title)}">▶</button>
          <span class="song-n">${pad(i + 1)}</span><span class="song-t"><b>${esc(s.title)}</b><small>${esc(s.sub)}</small></span></li>`).join('')}
      </ol>
    </div>
  </section>

  <section class="section wrap">
    <div class="section-head">
      <div class="eyebrow">Заставки</div>
      <h2>Ілюстрації, святкові фото або твоє власне</h2>
      <p>${Object.keys(THEMES).length} намальованих сцен — від української різдвяної хати до північного сяйва — і ${PHOTOS.length} затишних святкових фото. А можна завантажити своє.</p>
    </div>
    <div class="photo-strip">${photoStrip}</div>
  </section>

  <section class="section wrap" id="how">
    <div class="section-head">
      <div class="eyebrow">Як це працює</div>
      <h2>Три кроки до чийогось усміху</h2>
    </div>
    <div class="steps">
      <div class="step"><div class="step-num">1</div><h3>Обери формат</h3><p>Листівка, візитівка з мелодією, квест, капсула часу чи хлопавка. Вирішуй, кому: одній людині чи цілій компанії.</p></div>
      <div class="step"><div class="step-num">2</div><h3>Напиши або обери</h3><p>Свій текст чи готове побажання, заставка, шрифт і мелодія. Праворуч одразу видно, як це виглядатиме.</p></div>
      <div class="step"><div class="step-num">3</div><h3>Надішли чи завантаж</h3><p>Перешли посилання в месенджер або завантаж листівку картинкою з QR-кодом — хоч друкуй і клади під ялинку.</p></div>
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
      <details><summary>Можна додати своє фото чи свою пісню?</summary><p>Так. Файли з телефона чи комп’ютера потрапляють у завантажені листівку (PNG) та візитівку (HTML-файл) — їх можна переслати в будь-якому месенджері. Щоб фото чи пісня були й у звичайному посиланні, встав пряме посилання на файл в інтернеті: сам сайт файлів не зберігає.</p></details>
      <details><summary>Що можна завантажити?</summary><p>Картинку-листівку PNG з QR-кодом, що веде на онлайн-версію з анімацією, — її можна роздрукувати. Для листівки та музичної візитівки ще й HTML-файл, який відкривається в будь-якому браузері разом із музикою.</p></details>
      <details><summary>Які мелодії є?</summary><p>Десять класичних різдвяних творів у суспільному надбанні (звучать як музична скринька прямо в браузері) і кілька святкових аудіозаписів. Серед класики: «Щедрик» Леонтовича, «Тиха ніч», Jingle Bells. А ще можна завантажити свою пісню.</p></details>
      <details><summary>Як працює режим для групи?</summary><p>Додай від 2 до 10 імен. Усі отримують одне спільне посилання: відкривається ялинка з кульками, підписаними іменами. Кожен натискає свою кульку і бачить особисте привітання. Також можна скопіювати окреме посилання для кожної людини.</p></details>
      <details><summary>Чи можна підглянути відповіді квесту чи відкрити капсулу раніше?</summary><p>Відповіді не показуються на сторінці, а капсула чесно чекає на свою дату. Але це святкова гра, а не сейф: технічно підкований отримувач теоретично може розкодувати посилання. Не клади туди паролі й секрети.</p></details>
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

  app.addEventListener('click', (e) => {
    const c = e.target.closest('[data-wcat]');
    if (c) {
      $$('[data-wcat]', app).forEach((b) => b.setAttribute('aria-selected', String(b === c)));
      $('#wishGrid').innerHTML = wishCardsHtml(c.dataset.wcat);
      return;
    }
    const s = e.target.closest('[data-send]');
    if (s) { const cat = WISH_CATS.find((x) => x.id === s.dataset.cat); quickSend(cat.items[+s.dataset.i], s.dataset.send); return; }
    const cp = e.target.closest('[data-copywish]');
    if (cp) { const [cid, i] = cp.dataset.copywish.split(':'); copyText(WISH_CATS.find((x) => x.id === cid).items[+i]); toast('Текст скопійовано'); return; }
    const p = e.target.closest('[data-preview]');
    if (p) togglePreview(p.dataset.preview, app);
  }, { signal: viewAbort.signal });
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
    fo: 'caveat',
    h: type === 'card' || type === 'music' ? HEADLINES[0] : '',
    song: type === 'music' ? 'shchedryk' : '',
    bgMode: 'theme', imgUrl: '', audioUrl: '',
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

const fileToDataUrl = (f) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(f); });
async function fileToImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = await loadImage(url);
    const max = 1600;
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s);
    c.height = Math.round(im.naturalHeight * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.86);
  } finally { URL.revokeObjectURL(url); }
}

const WISH_DEFAULT_CAT = { card: 'parents', music: 'faith', quest: 'friends', capsule: 'future', cracker: 'short' };

function renderBuilder(type) {
  const F = FORMATS[type];
  const KEY = 'zp-draft-' + type;
  const saved = store.get(KEY);
  const st = Object.assign(defaultState(type), saved && typeof saved === 'object' ? saved : {});
  st.img = ''; st.audio = null; // файли не зберігаємо в чернетці
  if (!Array.isArray(st.people) || !st.people.length) st.people = [{ n: '', x: '' }];
  if (!THEMES[st.th] && !PHOTO_BY_ID[st.th]) st.th = F.theme;
  if (!FONTS[st.fo]) st.fo = 'caveat';
  if (typeof st.h !== 'string') st.h = '';
  if (st.bgMode === 'own' && !st.imgUrl) st.bgMode = 'theme';
  if (st.song === 'own' && !st.audioUrl) st.song = type === 'music' ? 'shchedryk' : '';
  if (st.song && st.song !== 'own' && !songById(st.song)) st.song = type === 'music' ? 'shchedryk' : '';
  if (type === 'music' && !st.song) st.song = 'shchedryk';
  let tab = st.bgMode === 'own' ? 'own' : PHOTO_BY_ID[st.th] ? 'photo' : 'art';
  const save = () => { const { img, audio, ...rest } = st; store.set(KEY, rest); };
  const ownImg = () => (st.bgMode === 'own' ? (st.img || (isUrl(st.imgUrl.trim()) ? st.imgUrl.trim() : '')) : '');
  const hasHead = type === 'card' || type === 'music';

  const wishBlock = `
    <div class="wish-tools">
      <button type="button" class="btn btn-ghost btn-sm" data-wishes aria-expanded="false">✦ Готові побажання</button>
    </div>
    <div class="wishlib" id="wishlib" hidden></div>`;

  const headField = hasHead ? `
    <fieldset>
      <legend>Заголовок</legend>
      <div class="chips">${HEADLINES.map((h) => `<button type="button" class="chip" data-head="${esc(h)}">${h ? esc(h) : 'Без заголовка'}</button>`).join('')}</div>
      <label class="field" style="margin-top:12px"><span class="sr-only">Свій заголовок</span>
        <input data-k="h" maxlength="40" value="${esc(st.h)}" placeholder="Або напиши свій заголовок"></label>
    </fieldset>` : '';

  const typeFields = {
    card: `
      ${headField}
      <fieldset>
        <legend>Текст листівки</legend>
        <label class="field"><span class="sr-only">Текст листівки</span>
          <textarea data-k="m" rows="6" maxlength="1200" placeholder="Напиши те, що давно хотілося сказати, або обери готове побажання…">${esc(st.m)}</textarea></label>
        ${wishBlock}
      </fieldset>`,
    music: `
      ${headField}
      <fieldset>
        <legend>Текст візитівки</legend>
        <label class="field"><span class="sr-only">Текст візитівки</span>
          <textarea data-k="m" rows="5" maxlength="800" placeholder="Кілька теплих слів, які з’являться під музику…">${esc(st.m)}</textarea></label>
        ${wishBlock}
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
        ${wishBlock}
        <label class="field" style="margin-top:14px"><span>Де шукати справжній подарунок (необов’язково)</span>
          <input data-k="gift" maxlength="200" value="${esc(st.gift)}" placeholder="Наприклад: зазирни за книжкову полицю у вітальні"></label>
      </fieldset>`,
    capsule: `
      <fieldset>
        <legend>Лист у капсулі</legend>
        <label class="field"><span class="sr-only">Текст листа</span>
          <textarea data-k="m" rows="7" maxlength="1500" placeholder="Привіт із минулого! Коли ти читатимеш це, вже буде ${NEXT_YEAR}-й…">${esc(st.m)}</textarea></label>
        ${wishBlock}
        <label class="field" style="margin-top:14px"><span>Коли відкрити</span>
          <input type="datetime-local" data-k="d" value="${esc(st.d)}"></label>
        <div class="chips">${quickDates().map(([l, v]) => `<button type="button" class="chip" data-date="${v}">${l}</button>`).join('')}</div>
        <p class="note">Час рахується за годинником отримувача: «опівночі» настане в кожного у його власну північ.</p>
      </fieldset>`,
    cracker: `
      <fieldset>
        <legend>Привітання після «бах!»</legend>
        <label class="field"><span class="sr-only">Привітання</span>
          <textarea data-k="m" rows="3" maxlength="600" placeholder="Коротке привітання, яке з’явиться після хлопавки (необов’язково)">${esc(st.m)}</textarea></label>
        ${wishBlock}
        <p class="note">Своє передбачення можна вписати вище, біля імені. Хто залишиться без нього, отримає випадкове з нашої колекції (${PREDICTIONS.length} штуки, жартівливі й теплі).</p>
      </fieldset>`,
  };

  const songRows = [
    ...(type === 'music' ? [] : ['<div class="song" data-row=""><span class="song-play muted" aria-hidden="true">—</span><button type="button" class="song-t" data-pick=""><b>Без мелодії</b><small>Тиша теж буває святковою</small></button></div>']),
    ...SONGS.map((s) => `<div class="song" data-row="${s.id}"><button type="button" class="song-play" data-preview="${s.id}" aria-label="Прослухати ${esc(s.title)}">▶</button><button type="button" class="song-t" data-pick="${s.id}"><b>${esc(s.title)}</b><small>${esc(s.sub)}</small></button></div>`),
    '<div class="song" data-row="own"><span class="song-play muted" aria-hidden="true">★</span><button type="button" class="song-t" data-pick="own"><b>Своя пісня</b><small>Завантаж файл або встав посилання</small></button></div>',
  ].join('');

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
        ${typeFields[type]}
        <fieldset>
          <legend>Заставка</legend>
          <div class="tabs" role="tablist">
            <button type="button" role="tab" data-tab="art">Ілюстрації · ${Object.keys(THEMES).length}</button>
            <button type="button" role="tab" data-tab="photo">Фото · ${PHOTOS.length}</button>
            <button type="button" role="tab" data-tab="own">Своє фото</button>
          </div>
          <div class="themes" data-pane="art">${Object.entries(THEMES).map(([k, n]) => `<button type="button" class="theme-opt" data-theme="${k}" aria-label="${esc(n)}">${scene(k)}<span>${esc(n)}</span></button>`).join('')}</div>
          <div class="themes" data-pane="photo">${PHOTOS.map((p) => `<button type="button" class="theme-opt" data-theme="${p.id}" aria-label="${esc(p.name)}"><img src="${p.file}" alt="" loading="lazy"><span>${esc(p.name)}</span></button>`).join('')}</div>
          <div class="own-pane" data-pane="own">
            <label class="upload"><input type="file" accept="image/*" data-file="img"><span>📷 Обрати фото з пристрою</span></label>
            <div class="note" id="imgInfo"></div>
            <label class="field" style="margin-top:12px"><span>або посилання на зображення в інтернеті</span>
              <input data-k="imgUrl" inputmode="url" maxlength="600" value="${esc(st.imgUrl)}" placeholder="https://…/foto.jpg"></label>
            <p class="note">Фото з пристрою потрапить у завантажені листівку та візитівку. Щоб воно було видно й за посиланням, встав пряме посилання на зображення.</p>
          </div>
        </fieldset>
        <fieldset>
          <legend>Шрифт тексту</legend>
          <div class="fonts">${Object.entries(FONTS).map(([k, f]) => `<button type="button" class="font-opt" data-font="${k}" style="font-family:${f.css};font-style:${f.style || 'normal'}"><b style="font-size:${Math.round(30 * f.scale)}px">З Різдвом!</b><span>${f.name}</span></button>`).join('')}</div>
        </fieldset>
        <fieldset>
          <legend>Мелодія</legend>
          <p class="note" style="margin:-6px 0 12px">${type === 'music' ? 'Обери колядку — вона зазвучить, щойно отримувач відкриє візитівку. Натисни ▶, щоб прослухати.' : 'Необов’язково: мелодія заграє, коли отримувач торкнеться екрана. Натисни ▶, щоб прослухати.'}</p>
          <div class="songs">${songRows}</div>
          <div class="own-audio" id="ownAudio">
            <label class="upload"><input type="file" accept="audio/*" data-file="audio"><span>🎵 Обрати аудіофайл (mp3, m4a…)</span></label>
            <div class="note" id="audioInfo"></div>
            <label class="field" style="margin-top:12px"><span>або пряме посилання на аудіофайл</span>
              <input data-k="audioUrl" inputmode="url" maxlength="600" value="${esc(st.audioUrl)}" placeholder="https://…/song.mp3"></label>
            <p class="note">Файл із пристрою звучатиме в завантаженій HTML-візитівці. Щоб пісня грала й за посиланням, встав пряме посилання на аудіофайл.</p>
          </div>
        </fieldset>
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
  let wishCat = WISH_DEFAULT_CAT[type];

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

  function renderLook() {
    $$('[data-tab]', form).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    $$('[data-pane]', form).forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    $$('[data-theme]', form).forEach((b) => b.setAttribute('aria-pressed', String(st.bgMode === 'theme' && b.dataset.theme === st.th)));
    $$('[data-font]', form).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.font === st.fo)));
    $$('[data-head]', form).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.head === st.h)));
    $$('[data-row]', form).forEach((r) => r.setAttribute('aria-selected', String(r.dataset.row === st.song)));
    $('#ownAudio').hidden = st.song !== 'own';
    $('#imgInfo').innerHTML = st.img ? '✓ Фото додано. <button type="button" class="link-btn" data-clear="img">Прибрати</button>' : '';
    $('#audioInfo').innerHTML = st.audio ? `✓ ${esc(st.audio.name)} <button type="button" class="link-btn" data-preview-own>▶ Прослухати</button> <button type="button" class="link-btn" data-clear="audio">Прибрати</button>` : '';
  }

  function renderSteps() {
    const boxEl = $('#steps');
    if (!boxEl) return;
    boxEl.innerHTML = st.q.map((s, i) => `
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

  function renderWishLib() {
    const lib = $('#wishlib');
    const cat = WISH_CATS.find((c) => c.id === wishCat) || WISH_CATS[0];
    lib.innerHTML = `
      <div class="chips">${WISH_CATS.map((c) => `<button type="button" class="chip" data-wishcat="${c.id}" aria-pressed="${c.id === cat.id}">${esc(c.name)}</button>`).join('')}</div>
      <div class="wish-list">${cat.items.map((t, i) => `<button type="button" class="wish-item${t === st.m ? ' chosen' : ''}" data-wish="${i}">${esc(t)}</button>`).join('')}</div>`;
  }

  function preview() {
    const name = st.aud === 'one' ? (st.people[0].n.trim() || 'Ім’я отримувача') + ',' : (st.g.trim() || 'Дорогі мої');
    const placeholder = { card: 'Тут з’явиться твій текст…', music: 'Тут з’явиться твій текст під музику…', quest: 'Послання, що чекає у фіналі квесту…', capsule: 'Лист, який відкриється в обраний день…', cracker: 'Бах! І передбачення на рік…' }[type];
    const msg = st.m.trim() || placeholder;
    const meta = [];
    if (type === 'quest') { const n = st.q.length; meta.push(`${n} ${plural(n, ['загадка', 'загадки', 'загадок'])} · ${n} ${plural(n, ['вогник', 'вогники', 'вогників'])} на гірлянді`); }
    if (type === 'capsule') meta.push('Відкриється: ' + fmtDate(st.d));
    if (type === 'cracker') {
      const list = st.aud === 'one' ? st.people.slice(0, 1) : st.people;
      const own = list.filter((p) => p.x.trim()).length;
      meta.push(own ? `Власних передбачень: ${own} з ${list.length}, решта — з колекції` : 'Передбачення — випадкові з колекції');
    }
    if (st.song === 'own') meta.push('♪ Своя пісня' + (st.audio ? `: ${st.audio.name}` : ''));
    else if (st.song) meta.push('♪ ' + songById(st.song).title);
    if (st.aud === 'group') meta.push('Кожен знайде свою кульку на ялинці');
    const chips = st.aud === 'group' ? `<div class="pv-chips">${st.people.map((p) => `<span>${esc(p.n.trim() || '…')}</span>`).join('')}</div>` : '';
    const pv = $('#preview');
    applyFont(pv, st.fo);
    pv.innerHTML = `
      <div class="pv">
        <div class="pv-scene">${bgHtml(st.th, ownImg())}<span class="pv-badge">${F.name}</span>${hasHead && st.h.trim() ? `<div class="scene-head">${esc(st.h.trim())}</div>` : ''}</div>
        <div class="pv-body">
          <div class="pv-to hand">${esc(name)}</div>
          <div class="pv-msg hand">${nl2br(msg.length > 240 ? msg.slice(0, 240) + '…' : msg)}</div>
          <div class="pv-from hand">— ${esc(st.from.trim() || 'Твоє ім’я')}</div>
          ${chips}
          ${meta.length ? `<div class="pv-meta">${esc(meta.join(' · '))}</div>` : ''}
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
    if ((type === 'card' || type === 'music') && !st.m.trim()) return 'Напиши текст або обери готове побажання.';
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
    if (st.bgMode === 'own') {
      if (st.imgUrl.trim() && !isUrl(st.imgUrl.trim())) return 'Посилання на зображення має починатися з https://';
      if (!st.img && !st.imgUrl.trim()) return 'Обери своє фото або встав посилання на зображення.';
    }
    if (st.song === 'own') {
      if (st.audioUrl.trim() && !isUrl(st.audioUrl.trim())) return 'Посилання на аудіо має починатися з https://';
      if (!st.audio && !st.audioUrl.trim()) return 'Обери свій аудіофайл або встав посилання на пісню.';
    }
    return '';
  }

  function payload() {
    const list = (st.aud === 'one' ? st.people.slice(0, 1) : st.people)
      .map((p) => { const o = { n: p.n.trim() }; if (p.x.trim()) o.x = p.x.trim(); return o; });
    const d = { v: 1, t: type, f: st.from.trim(), th: st.th, p: list, c: toLocalInput(new Date()).slice(0, 10) };
    if (st.aud === 'group' && st.g.trim()) d.g = st.g.trim();
    if (st.m.trim()) d.m = st.m.trim();
    if (st.fo !== 'caveat') d.fo = st.fo;
    if (hasHead && st.h.trim()) d.h = st.h.trim();
    if (st.song && st.song !== 'own') d.s = st.song;
    if (st.song === 'own' && isUrl(st.audioUrl.trim())) d.su = st.audioUrl.trim();
    if (st.bgMode === 'own' && isUrl(st.imgUrl.trim())) d.bg = st.imgUrl.trim();
    if (type === 'quest') {
      d.q = st.q.map((s) => { const o = { q: s.q.trim(), a: s.a.trim() }; if ((s.h || '').trim()) o.h = s.h.trim(); return o; });
      if (st.gift.trim()) d.gf = st.gift.trim();
    }
    if (type === 'capsule') d.d = st.d;
    return d;
  }

  let last = null; // { data, url }

  async function submit() {
    const err = validate();
    $('#err').textContent = err;
    if (err) { $('#err').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' }); return; }
    const data = payload();
    const code = await encode(data);
    const base = location.href.split('#')[0];
    const url = `${base}#/v/${code}`;
    last = { data, url };
    const group = data.p.length > 1;
    const both = type === 'card' || type === 'music';
    const warn = [];
    if (st.bgMode === 'own' && st.img && !data.bg) warn.push(`Твоє фото є лише в завантажених файлах. За посиланням буде заставка «${esc(themeName(st.th))}».`);
    if (st.song === 'own' && st.audio && !data.su) warn.push('Твоя пісня звучить лише в завантаженій HTML-візитівці. За посиланням мелодії не буде.');
    $('#result').innerHTML = `
      <div class="panel result">
        <h3>Конверт запечатано!</h3>
        <p>${group ? 'Надішли це посилання всій групі: кожен знайде на ялинці кульку зі своїм ім’ям.' : `Надішли це посилання — і ${esc(data.p[0].n)} отримає твій лист.`}</p>
        <div class="linkbox"><input readonly value="${esc(url)}" aria-label="Посилання на привітання"><button type="button" class="btn btn-gold btn-sm" data-copy="${esc(url)}">Копіювати</button></div>
        <div class="row">
          <a class="btn btn-ghost btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Переглянути як отримувач ↗</a>
          ${navigator.share ? `<button type="button" class="btn btn-ghost btn-sm" data-share="${esc(url)}">Поділитися…</button>` : ''}
        </div>
        <div class="dl-box">
          <div class="dl-title">Завантажити</div>
          <div class="row">
            <button type="button" class="btn btn-gold btn-sm" data-dl="png">⬇ Листівка-картинка (PNG)</button>
            ${both ? '<button type="button" class="btn btn-ghost btn-sm" data-dl="html">⬇ Візитівка з музикою (HTML)</button>' : ''}
          </div>
          <p class="len-note">${both ? 'PNG можна роздрукувати: на ній є QR-код онлайн-версії. HTML-файл відкривається в будь-якому браузері разом із музикою.' : 'Картинка-запрошення з QR-кодом, без спойлерів: її можна роздрукувати й покласти під ялинку.'}</p>
        </div>
        ${warn.length ? `<div class="warn">${warn.map((w) => `<p>⚠ ${w}</p>`).join('')}</div>` : ''}
        ${group ? `<ul class="plinks"><li class="muted small">Або окремо для кожного:</li>${data.p.map((p, i) => `<li><span>${esc(p.n)}</span><span class="row"><button type="button" class="btn btn-ghost" data-copy="${esc(url + '/' + i)}">Посилання</button><button type="button" class="btn btn-ghost" data-dl="png" data-person="${i}" aria-label="Завантажити картинку для ${esc(p.n)}">PNG</button>${both ? `<button type="button" class="btn btn-ghost" data-dl="html" data-person="${i}" aria-label="Завантажити візитівку для ${esc(p.n)}">HTML</button>` : ''}</span></li>`).join('')}</ul>` : ''}
        <p class="len-note">Довжина посилання: ${url.length} символів. Увесь лист — усередині нього, на сервері нічого не зберігається.</p>
      </div>`;
    $('#result').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }

  function exportData() {
    const d = { ...last.data };
    const img = ownImg();
    if (img) d.bg = img;
    return d;
  }

  form.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.k) st[t.dataset.k] = t.value;
    else if (t.dataset.p !== undefined) st.people[+t.dataset.p][t.dataset.f] = t.value;
    else if (t.dataset.q !== undefined) st.q[+t.dataset.q][t.dataset.f] = t.value;
    else return;
    if (t.dataset.k === 'imgUrl') { st.bgMode = t.value.trim() || st.img ? 'own' : 'theme'; renderLook(); }
    if (t.dataset.k === 'h') renderLook();
    refresh();
  });

  form.addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-lib]');
    if (sel && sel.value !== '') {
      if (st.q.length < 7) st.q.push({ ...RIDDLES[+sel.value] });
      sel.value = '';
      renderSteps(); refresh();
      return;
    }
    const inp = e.target.closest('[data-file]');
    if (!inp || !inp.files || !inp.files[0]) return;
    const file = inp.files[0];
    inp.value = '';
    if (inp.dataset.file === 'img') {
      if (!/^image\//.test(file.type)) { toast('Це не схоже на зображення'); return; }
      try { st.img = await fileToImage(file); st.bgMode = 'own'; } catch { toast('Не вдалося прочитати фото'); return; }
    } else {
      if (file.size > 15 * 1024 * 1024) { toast('Файл завеликий: до 15 МБ'); return; }
      st.audio = { data: await fileToDataUrl(file), name: file.name };
      st.song = 'own';
    }
    renderLook(); refresh();
  });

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
    } else if (ds.tab) {
      tab = ds.tab; renderLook(); return;
    } else if (ds.theme) {
      st.th = ds.theme; st.bgMode = 'theme'; renderLook();
    } else if (ds.font) {
      st.fo = ds.font; renderLook();
    } else if (ds.head !== undefined) {
      st.h = ds.head; const hi = $('[data-k="h"]', form); if (hi) hi.value = st.h; renderLook();
    } else if (ds.pick !== undefined) {
      st.song = ds.pick; renderLook();
    } else if (ds.preview) {
      togglePreview(ds.preview, form); return;
    } else if (ds.previewOwn !== undefined) {
      if (previewId === 'own') { box.stop(); previewId = null; } else { box.playUrl(st.audio.data).catch(() => toast('Браузер не може відтворити цей файл')); previewId = 'own'; }
      return;
    } else if (ds.clear) {
      if (ds.clear === 'img') { st.img = ''; if (!st.imgUrl.trim()) st.bgMode = 'theme'; }
      else { st.audio = null; if (previewId === 'own') { box.stop(); previewId = null; } }
      renderLook();
    } else if (ds.wishes !== undefined) {
      const lib = $('#wishlib');
      lib.hidden = !lib.hidden;
      b.setAttribute('aria-expanded', String(!lib.hidden));
      if (!lib.hidden) renderWishLib();
      return;
    } else if (ds.wishcat) {
      wishCat = ds.wishcat; renderWishLib(); return;
    } else if (ds.wish !== undefined) {
      const cat = WISH_CATS.find((c) => c.id === wishCat) || WISH_CATS[0];
      st.m = cat.items[+ds.wish];
      const ta = $('[data-k="m"]', form);
      ta.value = st.m;
      ta.classList.remove('flash'); void ta.offsetWidth; ta.classList.add('flash');
      $$('.wish-item', form).forEach((w) => w.classList.toggle('chosen', w === b));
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
    if (c) { copyText(c.dataset.copy, c); return; }
    const s = e.target.closest('[data-share]');
    if (s) { navigator.share({ title: 'Тобі лист із Зимової пошти', text: 'Відкрий, у мене для тебе дещо є ✨', url: s.dataset.share }).catch(() => {}); return; }
    const dl = e.target.closest('[data-dl]');
    if (!dl || !last) return;
    const d = exportData();
    const idx = dl.dataset.person;
    const group = d.p.length > 1;
    const person = idx !== undefined ? d.p[+idx] : group ? null : d.p[0];
    const url = idx !== undefined ? `${last.url}/${idx}` : last.url;
    const fname = (person ? person.n : 'grupa').replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase();
    if (dl.dataset.dl === 'png') busy(dl, () => exportPng(d, person, url, `lystivka-${fname}.png`));
    else busy(dl, () => exportHtml(d, person, {
      imgData: st.bgMode === 'own' ? st.img : null,
      audioData: st.song === 'own' && st.audio ? st.audio.data : null,
      audioName: st.audio ? st.audio.name : '',
      fileName: `vizytivka-${fname}.html`,
    }));
  });

  renderAud(); renderLook(); renderSteps(); preview();
}

/* =========================================================
   Перегляд (отримувач)
   ========================================================= */
async function renderViewer(code, idxStr) {
  let d;
  try { d = await decode(code); } catch { d = null; }
  if (!d || !FORMATS[d.t] || !Array.isArray(d.p) || !d.p.length) return renderBroken();
  if (d.bg && !isUrl(d.bg)) delete d.bg;
  applyFont(app, d.fo);

  const group = d.p.length > 1;
  if (group && idxStr === undefined) {
    renderPicker(d, code);
    if (d.t !== 'music') armMusic(d, code);
    return;
  }

  const i = Math.max(0, Math.min(d.p.length - 1, parseInt(idxStr, 10) || 0));
  const ctx = {
    code, i, group,
    person: d.p[i],
    back: group ? `<a class="back" href="#/v/${code}">← До ялинки</a>` : '',
    key: `zp-${d.t}-${hashStr(code)}-${i}`,
  };
  VIEWS[d.t](d, ctx);
  if (d.t !== 'music') armMusic(d, code);
}

/* Мелодія для звичайних форматів: кнопка внизу + старт від першого дотику (браузери не дозволяють автоплей). */
function armMusic(d, code) {
  if (!hasMusic(d)) return;
  setupFab(d, code, null);
  if (!box.playing) {
    app.addEventListener('pointerdown', () => { if (!box.playing && fab) startViewerMusic(d, null); }, { once: true, signal: viewAbort.signal });
  }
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

const saveBtnHtml = () => '<button type="button" class="btn btn-ghost btn-sm" data-save>⬇ Зберегти листівку (PNG)</button>';
function wireSave(d, person) {
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-save]');
    if (b) busy(b, () => exportPng(d, person, location.href, 'lystivka.png'));
  }, { signal: viewAbort.signal });
}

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
  el.closest('.card-full, .paper-card, .vcard')?.addEventListener('click', skip, { once: true });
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
          <div class="env-letter">${bgHtml(d.th, d.bg)}</div>
          <div class="env-front">
            <div class="env-addr"><span class="small">Кому</span><span class="hand big">${esc(p.n)}</span><span class="small">Від: ${esc(d.f)}</span></div>
            <div class="env-pm">${postmark('ЗИМОВА ПОШТА • УКРАЇНА • ', NEXT_YEAR)}</div>
            <div class="env-stamp">${stampHtml(d.th, NEXT_YEAR, d.bg)}</div>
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
        <div class="card-scene">${bgHtml(d.th, d.bg)}${d.h ? `<div class="scene-head">${esc(d.h)}</div>` : ''}</div>
        <div class="card-paper">
          ${d.g ? `<div class="card-sub">${esc(d.g)}</div>` : ''}
          <div class="card-to hand">${esc(p.n)},</div>
          <div class="card-msg hand" id="typed"></div>
          ${p.x ? `<div class="card-ps hand later">P.S. ${nl2br(p.x)}</div>` : ''}
          <div class="card-from hand later">— ${esc(d.f)}</div>
        </div>
      </article>
      <div class="later actions">${saveBtnHtml()}</div>
      <div class="later">${ctaHtml()}</div>
    </section>`;
  wireSave(d, p);
  later(() => confetti(), 400);
  typeText($('#typed'), d.m || '', () => showLater());
}

/* ---------- Музична візитівка ---------- */
function viewMusic(d, ctx) {
  const p = ctx.person;
  const song = songById(d.s);
  const label = song ? `${song.title} · ${song.sub}` : isUrl(d.su) ? 'Мелодія від відправника' : '';
  app.innerHTML = `
    <section class="stage">
      ${ctx.back}
      <article class="vcard" id="vcard">
        <div class="vcard-bg">${bgHtml(d.th, d.bg)}</div>
        <div class="vcard-shade"></div>
        <div class="vcard-content">
          ${d.h ? `<h1 class="vcard-head later">${esc(d.h)}</h1>` : ''}
          <div class="vcard-paper later">
            ${d.g ? `<div class="card-sub">${esc(d.g)}</div>` : ''}
            <div class="card-to hand">${esc(p.n)},</div>
            <div class="card-msg hand" id="typed"></div>
            ${p.x ? `<div class="card-ps hand">P.S. ${nl2br(p.x)}</div>` : ''}
            <div class="card-from hand">— ${esc(d.f)}</div>
          </div>
        </div>
        <button type="button" class="vcard-start" id="vstart">
          <span class="play-big" aria-hidden="true">▶</span>
          <span class="vs-t">${esc(d.f)} надсилає тобі візитівку</span>
          ${label ? `<small>♪ ${esc(label)}</small>` : ''}
        </button>
      </article>
      <div class="actions later">${saveBtnHtml()}</div>
      <div class="later">${ctaHtml()}</div>
    </section>`;
  wireSave(d, p);
  const card = $('#vcard');
  $('#vstart').addEventListener('click', () => {
    $('#vstart').classList.add('gone');
    card.classList.add('playing');
    if (hasMusic(d)) { setupFab(d, ctx.code, card); startViewerMusic(d, card); }
    later(() => confetti(90), 300);
    showLater(card);
    later(() => typeText($('#typed'), d.m || '', () => showLater()), reduced ? 0 : 1100);
  });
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
    const y = (1 - t) ** 2 * 6 + 2 * (1 - t) * t * 62 + t ** 2 * 6;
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
    $('#gift').addEventListener('click', () => {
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
function icsDownload(d) {
  const dt = new Date(d.d);
  const f = (x) => `${x.getUTCFullYear()}${pad(x.getUTCMonth() + 1)}${pad(x.getUTCDate())}T${pad(x.getUTCHours())}${pad(x.getUTCMinutes())}00Z`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zymova Poshta//UK', 'BEGIN:VEVENT',
    `UID:${Date.now()}@zymova-poshta`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(dt)}`, `DTEND:${f(new Date(dt.getTime() + 15 * 60000))}`,
    `SUMMARY:Відкрити капсулу часу від ${String(d.f).replace(/[,;\\]/g, ' ')}`, `URL:${location.href}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Капсула часу відкрилася', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  downloadBlob(new Blob([ics], { type: 'text/calendar' }), 'kapsula-chasu.ics');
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
        <div class="card-scene">${bgHtml(d.th, d.bg)}</div>
        <div class="card-paper">
          <div class="card-to hand">${esc(p.n)},</div>
          <div class="card-msg hand" id="typed"></div>
          ${p.x ? `<div class="card-ps hand later">${nl2br(p.x)}</div>` : ''}
          <div class="card-from hand later">— ${esc(d.f)}</div>
        </div>
      </article>
      <div class="later actions">${saveBtnHtml()}</div>
      <div class="later">${ctaHtml()}</div>
    </section>`;
  wireSave({ ...d, t: 'card' }, p);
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
          <p class="hand">${nl2br(pred)}</p>
        </div>
        ${d.m ? `<div class="paper-card later" style="margin-top:28px"><div class="card-msg hand">${nl2br(d.m)}</div><div class="card-from hand">— ${esc(d.f)}</div></div>` : ''}
        <div class="later">${ctaHtml()}</div>`;
      showLater();
    }, instant || reduced ? 0 : 650);
  }

  let startX = null, pulled = 0;
  const halves = () => cr.querySelectorAll('.cr-half');
  cr.addEventListener('pointerdown', (e) => { if (popped) return; startX = e.clientX; cr.setPointerCapture(e.pointerId); halves().forEach((h) => { h.style.transition = 'none'; }); });
  cr.addEventListener('pointermove', (e) => {
    if (startX === null) return;
    pulled = Math.min(70, Math.abs(e.clientX - startX) / 2);
    cr.style.setProperty('--pull', pulled + 'px');
    if (pulled >= 60) { startX = null; halves().forEach((h) => { h.style.transition = ''; }); pop(false); }
  });
  const release = () => {
    if (startX === null) return;
    const wasTap = pulled < 4;
    startX = null; pulled = 0;
    halves().forEach((h) => { h.style.transition = ''; });
    cr.style.setProperty('--pull', '0px');
    if (wasTap) { cr.style.setProperty('--pull', '6px'); later(() => cr.style.setProperty('--pull', '0px'), 160); }
  };
  cr.addEventListener('pointerup', release);
  cr.addEventListener('pointercancel', release);
  cr.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pop(false); } });
  $('#pull').addEventListener('click', () => pop(false));

  if (opened) pop(true);
}

const VIEWS = { card: viewCard, music: viewMusic, quest: viewQuest, capsule: viewCapsule, cracker: viewCracker };

/* =========================================================
   Старт
   ========================================================= */
initSnow();
addEventListener('hashchange', route);
route();
