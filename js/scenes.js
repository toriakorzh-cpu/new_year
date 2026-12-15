'use strict';
/* Ілюстрації (SVG): заставки, ялинка, штемпель, іконки. */

let uidN = 0;
const uid = () => 'u' + (++uidN);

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

function stars(r, n, h, color = '#fff') {
  let s = '';
  for (let i = 0; i < n; i++) {
    s += `<circle cx="${(r() * 400).toFixed(1)}" cy="${(r() * h).toFixed(1)}" r="${(r() * 1.2 + 0.3).toFixed(2)}" fill="${color}" opacity="${(r() * 0.6 + 0.4).toFixed(2)}"/>`;
  }
  return s;
}
function flakes(r, n, x0, x1, y0, y1, max = 2.2) {
  let s = '';
  for (let i = 0; i < n; i++) {
    s += `<circle cx="${(x0 + r() * (x1 - x0)).toFixed(1)}" cy="${(y0 + r() * (y1 - y0)).toFixed(1)}" r="${(r() * max + 0.6).toFixed(1)}" fill="#fff" opacity="${(r() * 0.5 + 0.5).toFixed(2)}"/>`;
  }
  return s;
}
function pine(x, y, h, c) {
  const w = h * 0.32;
  return `<path d="M${x} ${y - h}L${x + w * 0.55} ${y - h * 0.62}H${x + w * 0.3}L${x + w * 0.8} ${y - h * 0.3}H${x + w * 0.52}L${x + w} ${y}H${x - w}L${x - w * 0.52} ${y - h * 0.3}H${x - w * 0.8}L${x - w * 0.3} ${y - h * 0.62}H${x - w * 0.55}Z" fill="${c}"/>`;
}
function starN(cx, cy, R, r, n, fill, extra = '') {
  let p = '';
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 ? r : R;
    p += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rad).toFixed(1)} ${(cy + Math.sin(a) * rad).toFixed(1)}`;
  }
  return `<path d="${p}Z" fill="${fill}" ${extra}/>`;
}
const starShape = (cx, cy, R, r, fill) => starN(cx, cy, R, r, 5, fill);
const LIGHTS = ['#f3cf86', '#ef6f6f', '#6cc3c9', '#d98bb0', '#a8e07f'];
const glow = (id, color, op = 0.55) => `<radialGradient id="${id}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${color}" stop-opacity="${op}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
function gift(x, y, w, h, box, ribbon) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${box}"/>
    <rect x="${x - 3}" y="${y}" width="${w + 6}" height="${h * 0.22}" rx="3" fill="${box}" style="filter:brightness(.88)"/>
    <rect x="${x + w / 2 - w * 0.07}" y="${y}" width="${w * 0.14}" height="${h}" fill="${ribbon}"/>
    <path d="M${x + w / 2} ${y}c-${w * 0.25} -${h * 0.35} -${w * 0.42} -${h * 0.05} 0 0c${w * 0.42} -${h * 0.05} ${w * 0.25} -${h * 0.35} 0 0" fill="none" stroke="${ribbon}" stroke-width="${Math.max(3, w * 0.07)}" stroke-linejoin="round"/>`;
}

const SVG_OPEN = '<svg class="scene" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">';

const SCENES = {
  tree(u, r) {
    const lights = [[178, 84], [192, 90], [208, 89], [222, 83], [160, 136], [178, 144], [196, 148], [214, 146], [232, 140], [140, 194], [160, 200], [182, 204], [204, 205], [226, 202], [248, 197], [266, 190]]
      .map(([x, y], i) => `<circle class="tw" cx="${x}" cy="${y}" r="3.4" fill="${LIGHTS[i % LIGHTS.length]}"/>`).join('');
    return `<defs><radialGradient id="g${u}" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#2a5a4b"/><stop offset="1" stop-color="#0d1c20"/></radialGradient>${glow('h' + u, '#f3cf86')}</defs>
      <rect width="400" height="250" fill="url(#g${u})"/>${stars(r, 34, 150, '#f3cf86')}
      <circle cx="200" cy="34" r="40" fill="url(#h${u})"/>
      <path d="M0 214Q200 192 400 214V250H0Z" fill="#e9eef5"/>
      <path d="M200 40L238 92H222L262 146H244L290 206H110L156 146H138L178 92H162Z" fill="#1f5a45"/>
      <path d="M200 40L238 92H222L262 146H244L290 206H200Z" fill="#000" opacity=".16"/>
      <path d="M174 86Q200 100 228 82M152 138Q200 158 240 136M132 192Q200 216 272 186" stroke="#f3cf86" stroke-opacity=".45" stroke-width="1.2" fill="none"/>
      ${lights}
      <rect x="192" y="206" width="16" height="12" fill="#5b3a29"/>
      ${starShape(200, 34, 13, 5.5, '#f3cf86')}
      ${gift(138, 200, 30, 22, '#c4473b', '#f3cf86')}${gift(236, 204, 24, 18, '#e6b65c', '#c4473b')}${gift(168, 208, 20, 14, '#7fa7d9', '#f7f0e4')}`;
  },

  cozy(u, r) {
    const bulbs = Array.from({ length: 11 }, (_, i) => {
      const x = 10 + i * 38; const t = x / 400; const y = 10 + 4 * t * (1 - t) * 26;
      return `<circle class="tw" cx="${x}" cy="${y.toFixed(1)}" r="4" fill="${LIGHTS[i % LIGHTS.length]}"/>`;
    }).join('');
    return `<defs><linearGradient id="w${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b2621"/><stop offset="1" stop-color="#2a1514"/></linearGradient>
      <linearGradient id="n${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101d3b"/><stop offset="1" stop-color="#2f4d7f"/></linearGradient>${glow('f' + u, '#ffcf6b', 0.6)}</defs>
      <rect width="400" height="250" fill="url(#w${u})"/>
      <rect x="124" y="34" width="152" height="136" fill="url(#n${u})"/>${flakes(r, 26, 128, 272, 40, 150, 1.6)}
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
      <path d="M0 10Q200 62 400 10" stroke="#1a0c0a" stroke-width="1.5" fill="none"/>${bulbs}`;
  },

  forest(u, r) {
    let far = '', mid = '', near = '';
    for (let x = -10; x < 420; x += 22) far += pine(x + r() * 10, 176, 40 + r() * 20, '#9a86b0');
    for (let x = -20; x < 420; x += 34) mid += pine(x + r() * 14, 200, 60 + r() * 26, '#5e5786');
    for (let x = -30; x < 430; x += 58) near += pine(x + r() * 20, 236, 90 + r() * 40, '#2c3358');
    return `<defs><linearGradient id="d${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27335e"/><stop offset=".55" stop-color="#b9839f"/><stop offset="1" stop-color="#f6c79c"/></linearGradient></defs>
      <rect width="400" height="250" fill="url(#d${u})"/>${stars(r, 24, 70)}
      <circle cx="290" cy="168" r="34" fill="#ffe3b0" opacity=".9"/>
      ${far}<path d="M0 178Q120 168 220 178T400 172V250H0Z" fill="#d8d2e6"/>
      ${mid}<path d="M0 204Q140 192 260 204T400 198V250H0Z" fill="#ebe7f2"/>
      ${near}<path d="M0 232Q200 218 400 232V250H0Z" fill="#f7f5fb"/>`;
  },

  night(u, r) {
    let trees = '';
    for (let x = 160; x < 410; x += 26) trees += pine(x + r() * 8, 204 + r() * 6, 30 + r() * 22, '#1b2c4d');
    return `<defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1330"/><stop offset="1" stop-color="#34497c"/></linearGradient>
      ${glow('m' + u, '#f6e7b8', 0.35)}${glow('l' + u, '#ffcf6b')}
      <mask id="c${u}"><rect width="400" height="250" fill="#fff"/><circle cx="328" cy="51" r="18" fill="#000"/></mask></defs>
      <rect width="400" height="250" fill="url(#s${u})"/>${stars(r, 70, 170)}
      <circle cx="318" cy="58" r="56" fill="url(#m${u})"/>
      <circle cx="318" cy="58" r="20" fill="#f6e7b8" mask="url(#c${u})"/>
      ${trees}
      <path d="M0 196Q100 160 210 190T400 184V250H0Z" fill="#cfd9e8"/>
      <path d="M0 222Q130 196 270 218T400 210V250H0Z" fill="#f1f5fb"/>
      <circle cx="104" cy="176" r="34" fill="url(#l${u})"/>
      <rect x="80" y="160" width="48" height="36" fill="#3b2a33"/>
      <path d="M72 164L104 136L136 164Z" fill="#eef3fa"/>
      <rect x="96" y="170" width="13" height="13" fill="#ffcf6b"/><path d="M102.5 170V183M96 176.5H109" stroke="#3b2a33" stroke-width="1.5"/>
      <rect x="116" y="140" width="7" height="14" fill="#3b2a33"/>`;
  },

  village(u, r) {
    let fence = '';
    for (let x = 18; x <= 128; x += 10) fence += `<rect x="${x}" y="${192 + (x % 20 ? 2 : 0)}" width="3" height="22" rx="1" fill="#6b4a2e"/>`;
    return `<defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1538"/><stop offset="1" stop-color="#3a3f7a"/></linearGradient>
      ${glow('b' + u, '#fff3c4', 0.6)}${glow('w' + u, '#ffcf6b', 0.7)}</defs>
      <rect width="400" height="250" fill="url(#s${u})"/>${stars(r, 60, 160)}
      <circle cx="74" cy="48" r="44" fill="url(#b${u})"/>
      <path d="M74 14V82M40 48H108" stroke="#fff3c4" stroke-width="1.2" opacity=".7"/>
      ${starN(74, 48, 14, 4, 4, '#fff8dc')}
      ${pine(36, 196, 52, '#16264a')}${pine(368, 190, 60, '#16264a')}${pine(392, 196, 40, '#16264a')}
      <path d="M0 192Q110 170 220 186T400 180V250H0Z" fill="#dce5f2"/>
      <circle cx="210" cy="176" r="70" fill="url(#w${u})"/>
      <rect x="150" y="146" width="122" height="52" fill="#f4efe6"/>
      <rect x="146" y="196" width="130" height="8" fill="#3e5a8a"/>
      <path d="M134 150L170 106H252L288 150Z" fill="#8a6a3e"/>
      <path d="M134 150L170 106H252L288 150" fill="none" stroke="#6b4f2c" stroke-width="2"/>
      <path d="M166 110H256L266 122Q214 114 156 122Z" fill="#f6f9fd"/>
      <path d="M134 150L140 142Q210 134 282 142L288 150Z" fill="#f6f9fd" opacity=".9"/>
      <rect x="164" y="160" width="22" height="22" fill="#ffcf6b"/><path d="M175 160V182M164 171H186" stroke="#3e5a8a" stroke-width="2.5"/>
      <rect x="236" y="160" width="22" height="22" fill="#ffcf6b"/><path d="M247 160V182M236 171H258" stroke="#3e5a8a" stroke-width="2.5"/>
      <rect x="203" y="164" width="18" height="34" fill="#6b4a2e"/>
      <path d="M160 156h30M232 156h30" stroke="#c4473b" stroke-width="2"/>
      ${fence}<path d="M14 198Q70 194 134 200M14 206Q70 202 134 208" stroke="#8a6a3e" stroke-width="2.5" fill="none"/>
      <path d="M322 128V214" stroke="#5b3a29" stroke-width="3"/>
      ${starN(322, 120, 20, 10, 8, '#e6b65c')}${starN(322, 120, 9, 5, 8, '#c4473b')}
      <path d="M314 134Q308 150 312 160M330 134Q336 150 332 160" stroke="#c4473b" stroke-width="2" fill="none"/>
      <path d="M0 222Q140 206 280 222T400 216V250H0Z" fill="#f4f7fb"/>`;
  },

  star(u, r) {
    return `<defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#080d2a"/><stop offset=".65" stop-color="#2d2a62"/><stop offset="1" stop-color="#8a5a7e"/></linearGradient>
      ${glow('g' + u, '#fff6d8', 0.75)}
      <linearGradient id="beam${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8" stop-opacity=".35"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></linearGradient></defs>
      <rect width="400" height="250" fill="url(#s${u})"/>${stars(r, 90, 200)}
      <path d="M200 70L150 214H250Z" fill="url(#beam${u})"/>
      <circle cx="200" cy="70" r="70" fill="url(#g${u})"/>
      <path d="M200 10L205 64L260 70L205 76L200 150L195 76L140 70L195 64Z" fill="#fffbe8"/>
      <path d="M200 40L203 67L230 70L203 73L200 100L197 73L170 70L197 67Z" fill="#fff" opacity=".9" transform="rotate(45 200 70)"/>
      <path d="M0 200Q60 176 130 194T260 188T400 196V250H0Z" fill="#241d45"/>
      <path d="M0 222Q100 204 200 218T400 214V250H0Z" fill="#17122f"/>
      <path d="M176 214V186L200 168L224 186V214Z" fill="#100c22"/>
      <rect x="193" y="196" width="14" height="18" fill="#ffcf6b" opacity=".9"/>
      <path d="M60 206q4-10 10-10t6 6v12M312 204q4-10 10-10t6 6v12" stroke="#100c22" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  },

  aurora(u, r) {
    let trees = '';
    for (let x = -10; x < 420; x += 20) trees += pine(x + r() * 8, 232, 34 + r() * 26, '#0a1b24');
    return `<defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#041320"/><stop offset="1" stop-color="#0c3346"/></linearGradient>
      <linearGradient id="a${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cf5b8" stop-opacity="0"/><stop offset=".6" stop-color="#5ee6a6" stop-opacity=".75"/><stop offset="1" stop-color="#5ee6a6" stop-opacity="0"/></linearGradient>
      <linearGradient id="p${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b48cff" stop-opacity="0"/><stop offset=".6" stop-color="#b48cff" stop-opacity=".6"/><stop offset="1" stop-color="#b48cff" stop-opacity="0"/></linearGradient>
      <filter id="f${u}" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="6"/></filter></defs>
      <rect width="400" height="250" fill="url(#s${u})"/>${stars(r, 80, 180)}
      <g filter="url(#f${u})">
        <path d="M-20 60Q60 20 130 70T270 50T420 70L420 130Q330 110 270 120T130 130T-20 120Z" fill="url(#a${u})"/>
        <path d="M40 30Q120 0 200 40T380 20L380 80Q300 70 200 90T40 80Z" fill="url(#p${u})"/>
      </g>
      <path d="M0 190L60 140L96 170L150 118L210 178L260 132L320 176L360 150L400 172V250H0Z" fill="#1d3550"/>
      <path d="M60 140L74 152L66 156L50 150ZM150 118L170 140L158 142L146 134L134 140ZM260 132L280 152L268 150L254 140Z" fill="#eaf4ff"/>
      <path d="M0 208Q200 196 400 210V250H0Z" fill="#cfe2ef"/>
      ${trees}
      <path d="M0 234Q200 224 400 236V250H0Z" fill="#eef6fb"/>`;
  },

  snowman(u, r) {
    return `<defs><linearGradient id="s${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fb0df"/><stop offset="1" stop-color="#dcebf8"/></linearGradient></defs>
      <rect width="400" height="250" fill="url(#s${u})"/>
      ${pine(52, 196, 90, '#2f6b57')}${pine(104, 190, 60, '#3b7d67')}${pine(352, 194, 74, '#2f6b57')}
      <path d="M0 190Q120 172 240 186T400 182V250H0Z" fill="#f3f8fd"/>
      <path d="M0 222Q160 206 400 224V250H0Z" fill="#ffffff"/>
      <ellipse cx="232" cy="222" rx="52" ry="8" fill="#b8cde0" opacity=".6"/>
      <circle cx="232" cy="190" r="36" fill="#fff" stroke="#d5e3f0" stroke-width="2"/>
      <circle cx="232" cy="136" r="27" fill="#fff" stroke="#d5e3f0" stroke-width="2"/>
      <circle cx="232" cy="92" r="21" fill="#fff" stroke="#d5e3f0" stroke-width="2"/>
      <path d="M206 132L168 108M171 112L160 108M171 112L166 100M258 132L294 112M291 116L302 114M291 116L296 104" stroke="#6b4a2e" stroke-width="3" stroke-linecap="round" fill="none"/>
      <circle cx="232" cy="128" r="2.6" fill="#2b2620"/><circle cx="232" cy="142" r="2.6" fill="#2b2620"/><circle cx="232" cy="178" r="3" fill="#2b2620"/><circle cx="232" cy="194" r="3" fill="#2b2620"/>
      <circle cx="225" cy="88" r="2.4" fill="#2b2620"/><circle cx="239" cy="88" r="2.4" fill="#2b2620"/>
      <path d="M232 94L254 99L232 99Z" fill="#e5875a"/>
      <path d="M223 103Q232 108 241 103" stroke="#2b2620" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-dasharray="1 3"/>
      <path d="M208 112Q232 122 256 112L256 120Q232 130 208 120Z" fill="#c4473b"/>
      <path d="M244 118L250 146L240 146L236 120Z" fill="#c4473b"/>
      <rect x="212" y="66" width="40" height="7" rx="2" fill="#2b2620"/>
      <rect x="218" y="44" width="28" height="24" rx="2" fill="#2b2620"/>
      <rect x="218" y="62" width="28" height="5" fill="#c4473b"/>
      ${flakes(r, 46, 0, 400, 0, 220, 2.4)}`;
  },

  gifts(u, r) {
    let dots = '';
    for (let y = 14; y < 160; y += 30) for (let x = (y / 30) % 2 ? 10 : 25; x < 400; x += 30) dots += starN(x, y, 4, 1.6, 4, '#fff', 'opacity=".22"');
    return `<defs><radialGradient id="g${u}" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#d04a3d"/><stop offset="1" stop-color="#7a1f1a"/></radialGradient></defs>
      <rect width="400" height="250" fill="url(#g${u})"/>${dots}
      <rect y="214" width="400" height="36" fill="#5a1713"/>
      <path d="M0 214H400" stroke="#e6b65c" stroke-width="2" opacity=".6"/>
      ${gift(100, 150, 80, 66, '#e6b65c', '#c4473b')}
      ${gift(200, 120, 96, 96, '#2f6b57', '#f3cf86')}
      ${gift(150, 182, 58, 34, '#7fa7d9', '#f7f0e4')}
      ${gift(290, 176, 48, 40, '#f7f0e4', '#c4473b')}
      ${gift(222, 80, 52, 40, '#d98bb0', '#f7f0e4')}`;
  },

  toys(u, r) {
    let boughs = '';
    for (let x = -20; x < 420; x += 26) boughs += `<path d="M${x} 0L${x + 18 + r() * 8} ${30 + r() * 18}L${x + 36} 0Z" fill="${r() > 0.5 ? '#173f31' : '#1f5040'}"/>`;
    const ball = (x, y, R, c, s) => `<path d="M${x} 0V${y - R - 6}" stroke="#e6b65c" stroke-width="1.2"/>
      <rect x="${x - 6}" y="${y - R - 8}" width="12" height="9" rx="2" fill="#d8b46a"/>
      <circle cx="${x}" cy="${y}" r="${R}" fill="${c}"/>
      <path d="M${x - R} ${y}Q${x} ${y + R * 0.35} ${x + R} ${y}" stroke="${s}" stroke-width="3" fill="none" opacity=".8"/>
      <path d="M${x - R * 0.9} ${y - R * 0.35}Q${x} ${y - R * 0.05} ${x + R * 0.9} ${y - R * 0.35}" stroke="${s}" stroke-width="1.5" fill="none" opacity=".6" stroke-dasharray="3 4"/>
      <ellipse cx="${x - R * 0.38}" cy="${y - R * 0.4}" rx="${R * 0.22}" ry="${R * 0.12}" fill="#fff" opacity=".55" transform="rotate(-35 ${x - R * 0.38} ${y - R * 0.4})"/>`;
    return `<defs><radialGradient id="g${u}" cx=".5" cy=".55" r=".8"><stop offset="0" stop-color="#204a3d"/><stop offset="1" stop-color="#08171a"/></radialGradient></defs>
      <rect width="400" height="250" fill="url(#g${u})"/>${stars(r, 30, 250, '#f3cf86')}
      ${ball(118, 150, 36, '#c4473b', '#f3cf86')}${ball(214, 112, 28, '#e6b65c', '#fff')}${ball(304, 168, 40, '#3e6fb0', '#f7f0e4')}
      ${starN(66, 196, 10, 3, 4, '#f3cf86', 'class="tw"')}${starN(356, 70, 8, 2.5, 4, '#f3cf86', 'class="tw"')}${starN(250, 214, 6, 2, 4, '#fff', 'class="tw"')}
      ${boughs}`;
  },
};

function scene(th) {
  const fn = SCENES[th] || SCENES.night;
  return SVG_OPEN + fn(uid(), rng(hashStr(th))) + '</svg>';
}

const isUrl = (s) => typeof s === 'string' && /^https?:\/\/\S+$/i.test(s);

/* Фон: власне зображення (за посиланням або з файлу) чи вбудована заставка. */
/* Адреса картинки фону або null, якщо фон — намальована заставка. */
function bgSrc(th, img) {
  if (img && (isUrl(img) || /^data:image\//.test(img))) return img;
  if (PHOTO_BY_ID[th]) return PHOTO_BY_ID[th].file;
  return null;
}
function bgHtml(th, img) {
  const src = bgSrc(th, img);
  return src ? `<img class="scene scene-img" src="${esc(src)}" alt="" referrerpolicy="no-referrer" loading="lazy">` : scene(th);
}

function stampHtml(th, val, img) {
  return `<div class="stamp"><div class="stamp-in">${bgHtml(th, img)}<span class="stamp-val">${esc(val)}</span></div></div>`;
}

function postmark(text, sub) {
  const u = uid();
  return `<svg class="postmark" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="pm${u}" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs>
    <circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="2.5"/>
    <circle cx="60" cy="60" r="33" fill="none" stroke="currentColor" stroke-width="1.5"/>
    <text font-family="Nunito, sans-serif" font-size="10.5" font-weight="800" letter-spacing="2.2" fill="currentColor"><textPath href="#pm${u}">${esc(text)}</textPath></text>
    <text x="60" y="66" text-anchor="middle" font-family="Playfair Display, serif" font-size="18" font-weight="700" fill="currentColor">${esc(sub)}</text></svg>`;
}

const ICONS = {
  card: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="12" width="36" height="26" rx="3"/><path d="M6 15l18 13 18-13"/></svg>',
  music: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 34V10l22-4v24"/><circle cx="13" cy="34" r="5"/><circle cx="35" cy="30" r="5"/></svg>',
  quest: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="15" cy="24" r="8"/><circle cx="15" cy="24" r="2.5"/><path d="M23 24h19M36 24v7M41 24v5"/></svg>',
  capsule: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M13 6h22M13 42h22M16 6c0 9 8 12 8 18s-8 9-8 18M32 6c0 9-8 12-8 18s8 9 8 18"/><path d="M19 38h10"/></svg>',
  cracker: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="16" y="17" width="16" height="14" rx="2"/><path d="M16 19L7 14v20l9-5M32 19l9-5v20l-9-5"/></svg>',
};

// Позиції кульок на ялинці (у % від розміру ялинки), у порядку заповнення
const ORN_POS = [[39, 36], [61, 36], [50, 57], [50, 21], [28, 57], [72, 57], [39, 81], [61, 81], [18, 81], [82, 81]];
const ORN_COLORS = ['#c4473b', '#e6b65c', '#5fa58a', '#7fa7d9', '#d98bb0', '#f3cf86', '#9b7fd9', '#e5875a', '#6cc3c9', '#ef6f6f'];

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

function globeSvg(locked) {
  const r = rng(7);
  const fl = Array.from({ length: 18 }, () => `<circle cx="${(62 + r() * 106).toFixed(0)}" cy="${(40 + r() * 70).toFixed(0)}" r="${(r() * 1.8 + 0.8).toFixed(1)}" fill="#fff" style="animation-delay:-${(r() * 5).toFixed(1)}s"/>`).join('');
  return `<svg class="globe" viewBox="0 0 230 250" aria-hidden="true">
    <defs><radialGradient id="gl" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#9fc0ea" stop-opacity=".45"/><stop offset="1" stop-color="#1c2a45" stop-opacity=".85"/></radialGradient>
    <clipPath id="gc"><circle cx="115" cy="104" r="84"/></clipPath></defs>
    <circle cx="115" cy="104" r="84" fill="url(#gl)"/>
    <g clip-path="url(#gc)">
      <path d="M30 150Q115 130 200 150V200H30Z" fill="#eef3fa"/>
      ${pine(84, 150, 46, '#2a7058')}${pine(150, 148, 36, '#22604c')}
      <g transform="translate(96 108) rotate(-6)"><rect width="46" height="30" rx="2" fill="#f7f0e4"/><path d="M0 2l23 15 23-15" stroke="#c4473b" stroke-width="2" fill="none"/><circle cx="23" cy="17" r="5" fill="#c4473b"/></g>
      <g class="glass-snow">${fl}</g>
    </g>
    <ellipse cx="86" cy="62" rx="22" ry="12" fill="#fff" opacity=".22" transform="rotate(-30 86 62)"/>
    <path d="M44 178h142l14 46H30Z" fill="#7a4b33"/><rect x="24" y="220" width="182" height="16" rx="4" fill="#5b3a29"/>
    <path d="M60 196h110" stroke="#e6b65c" stroke-width="3" stroke-dasharray="2 6" stroke-linecap="round"/>
    ${locked ? '<g transform="translate(97 186)"><rect x="0" y="12" width="36" height="28" rx="5" fill="#e6b65c"/><path d="M7 12V8a11 11 0 0 1 22 0v4" stroke="#e6b65c" stroke-width="5" fill="none"/><circle cx="18" cy="25" r="4" fill="#5b3a29"/></g>' : ''}
  </svg>`;
}
