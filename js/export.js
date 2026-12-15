'use strict';
/* Завантаження: листівка-картинка (PNG, з QR-кодом) і самодостатня HTML-візитівка з музикою. */

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function loadImage(src, cors) {
  return new Promise((res, rej) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

function sceneSvgSized(th) {
  return scene(SCENES[th] ? th : 'night').replace('<svg class="scene"', '<svg width="1600" height="1000"');
}

async function loadBgImage(th, img) {
  const src = bgSrc(th, img);
  if (src) {
    try { return await loadImage(src, isUrl(src)); } catch { /* падаємо на ілюстрацію */ }
  }
  const url = URL.createObjectURL(new Blob([sceneSvgSized(th)], { type: 'image/svg+xml' }));
  try { return await loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

function drawCover(ctx, im, x, y, w, h) {
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  const s = Math.max(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  String(text).split('\n').forEach((para) => {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); return; }
    let line = '';
    words.forEach((w) => {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
    });
    out.push(line);
  });
  return out;
}

let qrLoading = null;
function loadQrLib() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (!qrLoading) {
    qrLoading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js';
      s.onload = () => res(window.qrcode);
      s.onerror = rej;
      document.head.appendChild(s);
    }).catch(() => { qrLoading = null; return null; });
  }
  return qrLoading;
}

async function drawQr(ctx, text, x, y, size) {
  if (!text || text.length > 1800) return false;
  try {
    const lib = await loadQrLib();
    if (!lib) return false;
    const qr = lib(0, 'L');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const pad = size * 0.06;
    const cell = (size - pad * 2) / n;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = '#1b1610';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(x + pad + c * cell, y + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
    return true;
  } catch { return false; }
}

const fontOf = (d) => FONTS[d.fo] || FONTS.caveat;
const handFont = (d, px, weight = '') => { const f = fontOf(d); return `${f.style || ''} ${weight} ${Math.round(px * f.scale)}px ${f.css}`.trim(); };

async function ensureFonts(d) {
  const f = fontOf(d);
  try {
    await Promise.all([
      document.fonts.load(`${f.style || ''} 40px ${f.css}`, 'Абвґ'),
      document.fonts.load('italic 600 40px "Playfair Display"', 'Абв'),
      document.fonts.load('700 20px "Nunito"', 'Абв'),
    ]);
  } catch { /* без шрифтів теж намалюємо */ }
}

/* PNG-листівка 1080×1350. Для квесту, хлопавки й капсули — «запрошення» з великим QR-кодом, без спойлерів. */
async function renderCardPng(d, person, url) {
  await ensureFonts(d);
  const W = 1080, H = 1350, TOP = 700;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const year = (typeof NEXT_YEAR !== 'undefined') ? NEXT_YEAR : new Date().getFullYear() + 1;

  const bg = await loadBgImage(d.th, d.bg);
  drawCover(x, bg, 0, 0, W, TOP + 20);
  const gr = x.createLinearGradient(0, TOP - 280, 0, TOP);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(0,0,0,.5)');
  x.fillStyle = gr; x.fillRect(0, TOP - 280, W, 300);

  const teaser = d.t === 'quest' || d.t === 'cracker' || d.t === 'capsule';
  const head = d.h || (teaser ? { quest: 'Новорічний квест', cracker: 'Хлопавка з передбаченням', capsule: 'Капсула часу' }[d.t] : '');
  if (head) {
    let size = 84;
    do { x.font = `italic 600 ${size}px "Playfair Display", serif`; size -= 4; } while (x.measureText(head).width > W - 120 && size > 40);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 24;
    x.fillStyle = '#fff8e8';
    x.fillText(head, W / 2, TOP - 56);
    x.shadowBlur = 0;
  }

  // папір із фестончастим краєм
  x.fillStyle = '#f7f0e4';
  x.fillRect(0, TOP, W, H - TOP);
  for (let i = 0; i <= W + 30; i += 36) { x.beginPath(); x.arc(i, TOP, 18, Math.PI, 0); x.fill(); }
  x.strokeStyle = 'rgba(122,111,96,.16)'; x.lineWidth = 2;
  for (let ly = TOP + 120; ly < H - 90; ly += 62) { x.beginPath(); x.moveTo(80, ly); x.lineTo(W - 80, ly); x.stroke(); }

  const name = person && person.n ? person.n : (d.g || '');
  const L = 90, R = W - 90, maxW = R - L;
  x.textAlign = 'left';

  if (teaser) {
    x.fillStyle = '#9e3027';
    x.font = handFont(d, 72, '700');
    x.fillText(name ? `${name},` : 'Тобі лист!', L, TOP + 120);
    const sub = {
      quest: `на тебе чекає квест: ${(d.q || []).length} ${(d.q || []).length === 1 ? 'загадка' : 'загадки'}, гірлянда і подарунок у фіналі.`,
      cracker: `усередині хлопавка з передбаченням на ${year} рік. Потягни й дізнайся!`,
      capsule: `цей лист відкриється ${fmtDateSafe(d.d)}.`,
    }[d.t];
    x.fillStyle = '#2b2620';
    x.font = handFont(d, 52);
    wrapLines(x, sub, maxW).slice(0, 3).forEach((ln, i) => x.fillText(ln, L, TOP + 200 + i * 62));
    const qs = 300, qx = (W - qs) / 2, qy = TOP + 400;
    const ok = await drawQr(x, url, qx, qy, qs);
    x.textAlign = 'center';
    x.font = '700 26px "Nunito", sans-serif';
    x.fillStyle = '#7a6f60';
    x.fillText(ok ? 'Скануй, щоб відкрити' : 'Відкрий за посиланням із повідомлення', W / 2, ok ? qy + qs + 46 : qy + 60);
    x.textAlign = 'right';
    x.fillStyle = '#9e3027';
    x.font = handFont(d, 56);
    x.fillText(`— ${d.f}`, R, H - 70);
  } else {
    const nameY = TOP + 112;
    if (name) {
      x.fillStyle = '#9e3027';
      x.font = handFont(d, 70, '700');
      x.fillText(`${name},`, L, nameY);
    }
    const msg = d.m || '';
    const ps = person && person.x ? `P.S. ${person.x}` : '';
    const qrSize = 150;
    const areaTop = name ? nameY + 30 : TOP + 70;
    const areaBottom = H - 200;
    let size = 58, lines = [], psLines = [], lh = 0;
    for (; size >= 28; size -= 2) {
      x.font = handFont(d, size);
      lh = Math.round(size * fontOf(d).scale * 1.32);
      lines = wrapLines(x, msg, maxW);
      x.font = handFont(d, size * 0.85);
      psLines = ps ? wrapLines(x, ps, maxW) : [];
      if ((lines.length + psLines.length) * lh + (ps ? lh * 0.5 : 0) <= areaBottom - areaTop) break;
    }
    let y = areaTop + lh;
    x.fillStyle = '#2b2620';
    x.font = handFont(d, size);
    lines.forEach((ln) => { x.fillText(ln, L, y); y += lh; });
    if (ps) {
      y += lh * 0.5;
      x.fillStyle = '#4d453b';
      x.font = handFont(d, size * 0.85);
      psLines.forEach((ln) => { x.fillText(ln, L, y); y += lh; });
    }
    x.textAlign = 'right';
    x.fillStyle = '#9e3027';
    x.font = handFont(d, 60);
    x.fillText(`— ${d.f}`, R, H - 96);
    const ok = await drawQr(x, url, L, H - 60 - qrSize, qrSize);
    if (ok) {
      x.textAlign = 'left';
      x.font = '700 20px "Nunito", sans-serif';
      x.fillStyle = '#7a6f60';
      x.fillText('Відкрий онлайн', L + qrSize + 18, H - 60 - qrSize / 2);
      x.fillText(d.s || d.su ? 'з мелодією ♪' : 'з анімацією', L + qrSize + 18, H - 60 - qrSize / 2 + 28);
    }
  }

  x.textAlign = 'right';
  x.font = '700 20px "Nunito", sans-serif';
  x.fillStyle = 'rgba(122,111,96,.7)';
  x.fillText(`Зимова пошта · ${year}`, R, H - 28);
  return c;
}

function fmtDateSafe(v) {
  const d = new Date(v);
  if (isNaN(d)) return 'в обраний день';
  return new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
}

async function exportPng(d, person, url, fileName = 'lystivka.png') {
  const c = await renderCardPng(d, person, url);
  const blob = await new Promise((res, rej) => {
    try { c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'); } catch (e) { rej(e); }
  });
  downloadBlob(blob, fileName);
}

async function toDataUrl(src) {
  const blob = await (await fetch(src)).blob();
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
}

/* Самодостатня HTML-візитівка: фон, текст, шрифт і музика — все в одному файлі. */
async function exportHtml(d, person, opts = {}) {
  const f = fontOf(d);
  let bg = opts.imgData || null;
  if (!bg) {
    const src = bgSrc(d.th, d.bg);
    if (src) { try { bg = await toDataUrl(src); } catch { bg = src; } }
  }
  if (!bg) bg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sceneSvgSized(d.th));
  const song = SONGS.find((s) => s.id === d.s) || null;
  let audio = opts.audioData || (isUrl(d.su) ? d.su : null);
  if (!audio && song && song.src) {
    try { audio = await toDataUrl(song.src); } catch { audio = new URL(song.src, location.href).href; }
  }
  const name = person && person.n ? person.n : (d.g || '');
  const fontsHref = 'https://fonts.googleapis.com/css2?family=Bad+Script&family=Caveat:wght@500;700&family=Lobster&family=Marck+Script&family=Nunito:wght@400;700;800&family=Playfair+Display:ital,wght@0,600;1,500;1,600&display=swap';

  const html = `<!doctype html>
<html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(d.h || 'Святкова листівка')} — від ${esc(d.f)}</title>
<link rel="stylesheet" href="${fontsHref}">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#0d1524;color:#eef2f8;font:16px/1.5 'Nunito',system-ui,sans-serif;display:grid;place-items:center;padding:24px 16px}
#snow{position:fixed;inset:0;pointer-events:none}
.card{position:relative;width:min(480px,100%);margin:0 auto;background:#f7f0e4;color:#2b2620;border-radius:10px;overflow:hidden;box-shadow:0 30px 70px -20px rgba(0,0,0,.7)}
.bg{position:relative;aspect-ratio:4/3}.bg img{width:100%;height:100%;object-fit:cover;display:block}
.bg h1{position:absolute;left:0;right:0;bottom:0;margin:0;padding:40px 20px 18px;text-align:center;font:italic 600 clamp(28px,7vw,40px)/1.1 'Playfair Display',serif;color:#fff8e8;background:linear-gradient(transparent,rgba(0,0,0,.55));text-shadow:0 2px 12px rgba(0,0,0,.5)}
.paper{padding:26px 28px 30px;font-family:${f.css};font-style:${f.style || 'normal'}}
.to{font-size:${Math.round(40 * f.scale)}px;color:#9e3027;line-height:1.1;margin-bottom:8px}
.msg{font-size:${Math.round(28 * f.scale)}px;line-height:1.35;white-space:pre-line}
.ps{font-size:${Math.round(24 * f.scale)}px;margin-top:14px;color:#4d453b}
.from{font-size:${Math.round(32 * f.scale)}px;text-align:right;margin-top:16px;color:#9e3027}
.start{position:fixed;inset:0;display:grid;place-items:center;background:rgba(13,21,36,.82);z-index:5;cursor:pointer;text-align:center}
.start b{display:grid;place-items:center;width:96px;height:96px;margin:0 auto 16px;border-radius:50%;background:#e6b65c;color:#2a1d05;font-size:38px;box-shadow:0 0 0 12px rgba(230,182,92,.2)}
.fab{position:fixed;right:16px;bottom:16px;z-index:4;border:0;border-radius:999px;padding:10px 16px;background:#e6b65c;color:#2a1d05;font:800 14px 'Nunito',sans-serif;cursor:pointer}
.note{position:fixed;font-size:26px;color:#f3cf86;pointer-events:none;animation:up 2.4s ease-out forwards;z-index:3}
@keyframes up{to{transform:translateY(-160px) rotate(20deg);opacity:0}}
.foot{margin-top:18px;text-align:center;color:#9fb0c9;font-size:13px}
</style></head><body>
<canvas id="snow"></canvas>
<main>
<article class="card">
  <div class="bg"><img src="${bg}" alt="">${d.h ? `<h1>${esc(d.h)}</h1>` : ''}</div>
  <div class="paper">
    ${name ? `<div class="to">${esc(name)},</div>` : ''}
    <div class="msg">${esc(d.m || '')}</div>
    ${person && person.x ? `<div class="ps">P.S. ${esc(person.x)}</div>` : ''}
    <div class="from">— ${esc(d.f)}</div>
  </div>
</article>
<div class="foot">Зимова пошта · ${new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0)}</div>
</main>
${song || audio ? `<div class="start" id="start"><div><b>▶</b>Натисни, щоб відкрити листівку<br><small>♪ ${esc(song ? song.title : (opts.audioName || 'мелодія'))}</small></div></div><button class="fab" id="fab" hidden>♪ Пауза</button>` : ''}
${audio ? `<audio id="au" loop preload="auto" src="${audio}"></audio>` : ''}
<script>
${createMusicBox.toString()}
(function(){
  var SONG=${JSON.stringify(song && !song.src ? song : null)}, au=document.getElementById('au'), box=createMusicBox(), on=false;
  function note(){var s=document.createElement('span');s.className='note';s.textContent=Math.random()<.5?'\\u266A':'\\u266B';s.style.left=(10+Math.random()*80)+'vw';s.style.top=(60+Math.random()*30)+'vh';document.body.appendChild(s);setTimeout(function(){s.remove()},2500)}
  function play(){on=true;if(au){au.play();}else if(SONG){box.playSong(SONG,function(){if(Math.random()<.5)note()});}fab.textContent='\\u266A Пауза'}
  function pause(){on=false;if(au)au.pause();box.stop();fab.textContent='\\u25B6 Мелодія'}
  var st=document.getElementById('start'),fab=document.getElementById('fab');
  if(st){st.onclick=function(){st.remove();fab.hidden=false;play()};fab.onclick=function(){on?pause():play()}}
  var c=document.getElementById('snow'),x=c.getContext('2d'),W,H,F=[];
  function rs(){W=c.width=innerWidth;H=c.height=innerHeight;F=[];for(var i=0;i<Math.min(160,W*H/12000);i++)F.push({x:Math.random()*W,y:Math.random()*H,r:Math.random()*2+.6,s:Math.random()*.6+.3,w:Math.random()*6})}
  rs();addEventListener('resize',rs);
  (function l(){x.clearRect(0,0,W,H);x.fillStyle='rgba(255,255,255,.75)';F.forEach(function(f){f.y+=f.s;f.w+=.01;f.x+=Math.sin(f.w)*.3;if(f.y>H){f.y=-5;f.x=Math.random()*W}x.beginPath();x.arc(f.x,f.y,f.r,0,7);x.fill()});requestAnimationFrame(l)})();
})();
</script>
</body></html>`;
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), opts.fileName || 'vizytivka.html');
}
