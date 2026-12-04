(function () {
  'use strict';

  const W = 1280, H = 720, R = 72;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  canvas.width = W; canvas.height = H;

  function fit() {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
  }
  window.addEventListener('resize', fit); fit();

  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const PI2 = Math.PI * 2;

  // ---------- 资源 ----------
  const ASSETS = window.ASSETS || {};
  const IMG = {};
  const NEEDED = ['towers', 'enemies', 'boss', 'buffs', 'bg1', 'bg2', 'bg3', 'menu'];
  let loaded = 0, ready = false;
  NEEDED.forEach(function (k) {
    const im = new Image();
    im.onload = function () { IMG[k] = im; if (++loaded === NEEDED.length) ready = true; };
    im.onerror = function () { console.warn('资源加载失败', k); if (++loaded === NEEDED.length) ready = true; };
    im.src = ASSETS[k];
  });

  // ---------- 数据 ----------
  const TOWERS = [
    { name: '箭塔',   row: 0, cost: 50,  dmg: 8,  range: 3.0, interval: 0.60, speed: 900,  splash: 0,   color: '#ffd84d', up: 40 },
    { name: '弩炮',   row: 1, cost: 90,  dmg: 34, range: 3.2, interval: 1.50, speed: 520,  splash: 1.3, color: '#ff8a26', up: 75 },
    { name: '水晶塔', row: 2, cost: 80,  dmg: 20, range: 3.6, interval: 0.90, speed: 700,  splash: 0,   color: '#c266ff', up: 65 },
    { name: '冰霜塔', row: 3, cost: 70,  dmg: 6,  range: 3.2, interval: 0.75, speed: 1000, splash: 0.8, color: '#66d9ff', up: 55, slow: 0.55, slowDur: 1.6 },
    { name: '电击塔', row: 4, cost: 100, dmg: 14, range: 3.0, interval: 0.30, speed: 1400, splash: 0,   color: '#b380ff', up: 80 },
    { name: '烈焰塔', row: 5, cost: 85,  dmg: 8,  range: 3.0, interval: 0.90, speed: 620,  splash: 1.0, color: '#ff7a3c', up: 70, burn: 6, burnDur: 3 }
  ];

  const LEVELS = [
    { name: '第一章 · 初醒平原', bg: 'bg1', gold: 220, lives: 20,
      path: [[0.02,0.30],[0.20,0.30],[0.20,0.72],[0.40,0.72],[0.40,0.28],[0.60,0.28],[0.60,0.68],[0.80,0.68],[0.80,0.40],[0.98,0.40]] },
    { name: '第二章 · 苍风峡谷', bg: 'bg2', gold: 240, lives: 20,
      path: [[0.02,0.50],[0.18,0.50],[0.18,0.20],[0.35,0.20],[0.35,0.80],[0.52,0.80],[0.52,0.35],[0.68,0.35],[0.68,0.75],[0.85,0.75],[0.85,0.50],[0.98,0.50]] },
    { name: '第三章 · 熔岩之心', bg: 'bg3', gold: 260, lives: 20,
      path: [[0.02,0.20],[0.15,0.20],[0.15,0.60],[0.30,0.60],[0.30,0.35],[0.45,0.35],[0.45,0.80],[0.62,0.80],[0.62,0.45],[0.78,0.45],[0.78,0.70],[0.98,0.70]] }
  ];
  const MAXW = 12;
  const ULT_CD = 16;

  const META_DEFS = [
    { key: 'gold', name: '起始金币', desc: '开局金币 +40', max: 5, cost: function (l) { return 20 + l * 25; } },
    { key: 'dmg', name: '全局攻击', desc: '所有防御塔攻击 +8%', max: 5, cost: function (l) { return 30 + l * 30; } },
    { key: 'life', name: '初始生命', desc: '开局生命 +2', max: 5, cost: function (l) { return 25 + l * 25; } },
    { key: 'ult', name: '陨石强化', desc: '陨石伤害 +25%，冷却 -1 秒', max: 5, cost: function (l) { return 35 + l * 35; } }
  ];

  const BUFF_POOL = [
    { name: '锋利符文', desc: '所有防御塔攻击力 +25%', icon: 0, apply: function () { buffs.dmg *= 1.25; } },
    { name: '疾速齿轮', desc: '所有防御塔攻击速度 +20%', icon: 1, apply: function () { buffs.rate *= 1.2; } },
    { name: '鹰眼', desc: '所有防御塔射程 +15%', icon: 2, apply: function () { buffs.range *= 1.15; } },
    { name: '贪婪之手', desc: '金币收益 +30%', icon: 3, apply: function () { buffs.gold *= 1.3; } },
    { name: '幸运星', desc: '暴击率 +10%（暴击双倍伤害）', icon: 4, apply: function () { buffs.crit = Math.min(0.9, buffs.crit + 0.1); } },
    { name: '屠龙者', desc: '对 Boss 伤害 +60%', icon: 5, apply: function () { buffs.boss *= 1.6; } },
    { name: '坚壁', desc: '立即恢复 3 点生命', icon: 6, apply: function () { lives += 3; } },
    { name: '精打细算', desc: '建造费用 -10%', icon: 7, apply: function () { buffs.cost = Math.max(0.4, buffs.cost * 0.9); } }
  ];

  // ---------- 状态 ----------
  let state = 'menu';
  let levelIdx = 0;
  let gold = 0, lives = 20, wave = 0, score = 0;
  let buffs = {};
  let enemies = [], towers = [], spots = [], projs = [], fx = [];
  let pathPts = [], bgImg = null;
  let spawnQ = [], spawning = false, spawnT = 0;
  let selectedBuild = -1, selectedTower = null;
  let toast = '', toastT = 0;
  let buffChoices = [];
  let mouse = { x: -999, y: -999 };

  let speed = 1, paused = false, endless = false;
  let combo = 0, comboT = 0, shake = 0, ultCd = 0, ultCdMax = ULT_CD;
  let popups = [], parts = [], pendingChildren = [];
  let flash = 0, hitStop = 0;
  let banner = '', bannerT = 0;
  let muted = false, audioCtx = null, lastSfx = {};
  let highScore = 0, lastGain = 0;

  let crystals = 0;
  let meta = { gold: 0, dmg: 0, life: 0, ult: 0 };
  let showMeta = false;
  try { highScore = Number(localStorage.getItem('leyline_hs') || 0) || 0; } catch (e) { highScore = 0; }
  try {
    crystals = Number(localStorage.getItem('leyline_crystals') || 0) || 0;
    const m = JSON.parse(localStorage.getItem('leyline_meta') || '{}');
    meta = { gold: m.gold || 0, dmg: m.dmg || 0, life: m.life || 0, ult: m.ult || 0 };
  } catch (e) { crystals = 0; meta = { gold: 0, dmg: 0, life: 0, ult: 0 }; }

  function saveMeta() {
    try {
      localStorage.setItem('leyline_crystals', String(crystals));
      localStorage.setItem('leyline_meta', JSON.stringify(meta));
    } catch (e) {}
  }
  function resetBuffs() { buffs = { dmg: 1, rate: 1, range: 1, gold: 1, boss: 1, crit: 0, slow: 1, burn: 1, cost: 1 }; }

  // ---------- 音效 ----------
  function initAudio() {
    if (audioCtx) return;
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (!audioCtx || muted) return;
    try {
      const t = audioCtx.currentTime;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
      g.gain.setValueAtTime(vol || 0.07, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function sfx(name) {
    if (!audioCtx || muted) return;
    const now = performance.now();
    if (lastSfx[name] && now - lastSfx[name] < 45) return;
    lastSfx[name] = now;
    if (name === 'kill') tone(680, 0.09, 'square', 0.05, 320);
    else if (name === 'crit') tone(1150, 0.09, 'square', 0.06, 1600);
    else if (name === 'boom') tone(140, 0.45, 'sawtooth', 0.16, 48);
    else if (name === 'ult') tone(220, 0.55, 'sawtooth', 0.15, 1500);
    else if (name === 'ui') tone(520, 0.05, 'square', 0.05, 720);
    else if (name === 'wave') tone(440, 0.16, 'triangle', 0.07, 680);
    else if (name === 'hurt') tone(200, 0.22, 'sawtooth', 0.12, 80);
  }

  // ---------- 工具 ----------
  function distToPath(x, y) {
    let best = 1e9;
    for (let i = 0; i < pathPts.length - 1; i++) {
      const a = pathPts[i], b = pathPts[i + 1];
      const abx = b[0] - a[0], aby = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * abx + (y - a[1]) * aby) / (abx * abx + aby * aby || 1)));
      const dx = x - (a[0] + abx * t), dy = y - (a[1] + aby * t);
      const d = Math.hypot(dx, dy);
      if (d < best) best = d;
    }
    return best;
  }
  function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || '') + ' ' + size + 'px ' + FONT;
    ctx.fillStyle = color || '#fff';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }
  function addPopup(x, y, txt, color, size) { popups.push({ x: x, y: y, text: txt, color: color, size: size || 18, life: 0.9, t: 0 }); }
  function spawnParts(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * PI2, sp = 60 + Math.random() * 180;
      parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, life: 0.5 + Math.random() * 0.4, t: 0, color: color, size: 2 + Math.random() * 3 });
    }
  }
  function addFx(x, y, color, size, life) { fx.push({ x: x, y: y, color: color, size: size, life: life, t: 0 }); }
  function toastMsg(m) { toast = m; toastT = 1.2; }

  // ---------- 关卡 ----------
  function buildLevel(idx) {
    levelIdx = idx;
    const lv = LEVELS[idx];
    bgImg = IMG[lv.bg];
    pathPts = lv.path.map(function (p) { return [p[0] * W, (1 - p[1]) * H]; });
    gold = lv.gold + meta.gold * 40;
    lives = lv.lives + meta.life * 2;
    wave = 0; score = 0; endless = false;
    resetBuffs();
    buffs.dmg *= (1 + 0.08 * meta.dmg);
    enemies = []; towers = []; spots = []; projs = []; fx = [];
    popups = []; parts = []; pendingChildren = [];
    spawnQ = []; spawning = false; spawnT = 0;
    selectedBuild = -1; selectedTower = null; buffChoices = [];
    toast = ''; toastT = 0; combo = 0; comboT = 0; shake = 0; ultCd = 0; ultCdMax = ULT_CD;
    speed = 1; paused = false; flash = 0; hitStop = 0; banner = ''; bannerT = 0; showMeta = false;

    spots = [];
    const gx = 12, gy = 7, minD = 78, spacing = 80;
    for (let ix = 1; ix < gx; ix++) {
      for (let iy = 1; iy < gy; iy++) {
        const x = ix / gx * W, y = iy / gy * H;
        if (y < 92 || y > H - 160) continue;
        if (x > W - 340 && y < 315) continue;
        if (distToPath(x, y) < minD) continue;
        let near = false;
        for (let k = 0; k < spots.length; k++) if (Math.hypot(spots[k].x - x, spots[k].y - y) < spacing) { near = true; break; }
        if (near) continue;
        spots.push({ x: x, y: y, occupied: false, tower: null });
      }
    }
    state = 'playing';
    startWave(1);
  }

  function startWave(w) {
    wave = w; spawning = true; spawnT = 0.45; spawnQ = [];
    const hpMul = 1 + 0.16 * (w - 1);
    function push(kind, n) { for (let i = 0; i < n; i++) spawnQ.push({ kind: kind, row: i % 4, hpMul: hpMul }); }
    const isBoss = (w % 12 === 0);
    if (isBoss) { push('normal', 10); push('elite', 4); push('flying', 5); push('boss', 1); }
    else {
      push('normal', 8 + w * 2);
      if (w >= 3) push('armor', 1 + Math.floor(w / 3));
      if (w >= 5) push('healer', 1 + Math.floor(w / 6));
      if (w >= 6) push('splitter', 1 + Math.floor(w / 4));
      if (w % 4 === 0) push('elite', 2 + Math.floor(w / 2));
      if (w >= 8) push('flying', 3 + Math.floor(w / 2));
    }
    banner = isBoss ? 'BOSS 来袭！' : ('第 ' + w + ' 波');
    bannerT = 1.5; sfx(isBoss ? 'boom' : 'wave');
    state = 'playing';
  }

  function spawnEnemy(e) {
    const isBoss = e.kind === 'boss';
    let cfg;
    if (e.kind === 'normal') cfg = { sheet: 'enemies', row: e.row % 4, hp: 30, speed: 1.3, reward: 8, dmg: 1, height: 62 };
    else if (e.kind === 'elite') cfg = { sheet: 'enemies', row: e.row % 4, hp: 130, speed: 0.95, reward: 24, dmg: 2, height: 84 };
    else if (e.kind === 'flying') cfg = { sheet: 'enemies', row: e.row % 4, hp: 70, speed: 1.75, reward: 16, dmg: 1, height: 68 };
    else if (e.kind === 'armor') cfg = { sheet: 'enemies', row: (e.row + 1) % 4, hp: 100, speed: 0.9, reward: 22, dmg: 2, height: 84, armor: 0.45 };
    else if (e.kind === 'healer') cfg = { sheet: 'enemies', row: (e.row + 2) % 4, hp: 80, speed: 1.0, reward: 22, dmg: 1, height: 76, healer: true };
    else if (e.kind === 'splitter') cfg = { sheet: 'enemies', row: (e.row + 3) % 4, hp: 120, speed: 1.1, reward: 18, dmg: 1, height: 80, splitter: true };
    else cfg = { sheet: 'boss', row: 0, hp: 1600, speed: 0.7, reward: 300, dmg: 8, height: 172 };

    const p0 = pathPts[0];
    enemies.push({
      kind: e.kind, sheet: cfg.sheet, row: cfg.row,
      hp: cfg.hp * e.hpMul, maxHp: cfg.hp * e.hpMul,
      speed: cfg.speed * R, reward: cfg.reward, dmg: cfg.dmg, height: cfg.height,
      x: p0[0], y: p0[1], seg: 0, progress: 0, frame: 0, animT: 0,
      slowT: 0, slowMul: 1, burnT: 0, burnDps: 0, isBoss: isBoss, facing: 1, dead: false,
      armor: cfg.armor || 0, healer: !!cfg.healer, splitter: !!cfg.splitter, healT: 1.5
    });
  }

  function spawnChild(x, y, seg, hp) {
    enemies.push({
      kind: 'normal', sheet: 'enemies', row: 0, hp: hp, maxHp: hp, speed: 1.7 * R, reward: 4, dmg: 1, height: 46,
      x: x, y: y, seg: seg, progress: 0, frame: 0, animT: 0, slowT: 0, slowMul: 1, burnT: 0, burnDps: 0,
      isBoss: false, facing: 1, dead: false, armor: 0, healer: false, splitter: false, healT: 99
    });
  }

  // ---------- 塔数值 ----------
  function towerDmg(tw) { return tw.def.dmg * buffs.dmg * (1 + 0.55 * (tw.level - 1)); }
  function towerRange(tw) { return tw.def.range * R * buffs.range + 0.35 * R * (tw.level - 1); }
  function towerInterval(tw) { return tw.def.interval / (buffs.rate * (1 + 0.18 * (tw.level - 1))); }
  function buildCost(def) { return Math.round(def.cost * buffs.cost); }
  function upgradeCost(tw) { return tw.def.up * tw.level; }

  function findTarget(x, y, range) {
    let best = null, bp = -1;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.dead) continue;
      const d = Math.hypot(en.x - x, en.y - y);
      if (d <= range && en.progress > bp) { bp = en.progress; best = en; }
    }
    return best;
  }

  function healNearby(en) {
    for (let i = 0; i < enemies.length; i++) {
      const o = enemies[i];
      if (o === en || o.dead) continue;
      if (Math.hypot(o.x - en.x, o.y - en.y) < 130) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.10 + 12);
    }
    addFx(en.x, en.y - 30, '#7CFC9A', 1.5, 0.4);
  }

  function damageEnemy(en, dmg, def) {
    if (en.dead) return;
    let final = dmg, isCrit = false;
    if (buffs.crit > 0 && Math.random() < buffs.crit) { final *= 2; isCrit = true; }
    if (en.isBoss) final *= buffs.boss;
    if (en.armor > 0) final *= (1 - en.armor);
    en.hp -= final;
    if (def.slow) { en.slowMul = def.slow; en.slowT = def.slowDur * buffs.slow; }
    if (def.burn) { en.burnDps = def.burn * buffs.burn; en.burnT = def.burnDur; }
    if (isCrit) { addPopup(en.x, en.y - en.height * 0.6, Math.round(final), '#ffe14d', 24); sfx('crit'); shake = Math.min(0.6, shake + 0.08); }
    spawnParts(en.x, en.y - en.height * 0.4, 2, def.color);
    if (en.hp <= 0) killEnemy(en);
  }

  function areaDamage(x, y, radius, dmg, def) {
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.dead) continue;
      if (Math.hypot(en.x - x, en.y - y) <= radius) damageEnemy(en, dmg, def);
    }
  }

  function killEnemy(en) {
    if (en.dead) return;
    en.dead = true;
    combo++; comboT = 2.0;
    const bonus = 1 + Math.min(combo, 20) * 0.02;
    const g = Math.round(en.reward * buffs.gold * bonus);
    gold += g;
    score += Math.round(en.reward * (1 + Math.min(combo, 20) * 0.03));
    addPopup(en.x, en.y - en.height * 0.5, '+' + g, '#ffd24d', 20);
    spawnParts(en.x, en.y - en.height * 0.4, en.isBoss ? 22 : 9, en.isBoss ? '#ffb347' : '#ffe08a');
    shake = Math.min(1, shake + (en.isBoss ? 0.9 : 0.12));
    sfx(en.isBoss ? 'boom' : 'kill');
    if (en.splitter) {
      const hp = Math.max(25, en.maxHp * 0.35);
      for (let k = 0; k < 2; k++) pendingChildren.push({ x: en.x + (Math.random() - 0.5) * 34, y: en.y + (Math.random() - 0.5) * 20, seg: en.seg, hp: hp });
    }
    if (en.isBoss) { flash = Math.max(flash, 0.85); hitStop = 0.12; score += 500; toastMsg('Boss 被击败！'); }
  }

  function reachEnd(en) {
    if (en.dead) return;
    en.dead = true;
    lives -= en.dmg;
    combo = 0; comboT = 0;
    shake = Math.min(1, shake + 0.5); sfx('hurt');
    if (lives <= 0) { lives = 0; lastGain = awardCrystals(false); saveHigh(); state = 'lose'; }
  }

  function awardCrystals(isWin) {
    const gain = Math.floor(score / 200) + wave * 2 + (isWin ? 15 : 0);
    crystals += gain;
    saveMeta();
    return gain;
  }

  function castUltimate() {
    if (state !== 'playing' || paused || ultCd > 0) return;
    ultCdMax = Math.max(8, ULT_CD - meta.ult);
    ultCd = ultCdMax;
    sfx('ult'); shake = 1.2; flash = Math.max(flash, 0.7);
    const dmg = (120 + wave * 30) * (1 + 0.25 * meta.ult);
    const def = { color: '#ffcc33' };
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.dead) continue;
      damageEnemy(en, dmg, def);
      addPopup(en.x, en.y - en.height * 0.6, '陨石', '#ffb84d', 18);
    }
    addFx(W / 2, H / 2, '#ffd24d', 8, 0.5);
    for (let i = 0; i < 36; i++) addFx(Math.random() * W, Math.random() * H * 0.8, '#ff9a3c', 2.2, 0.5);
    toastMsg('陨石术！');
  }

  // ---------- 更新 ----------
  function updateEnemy(en, dt) {
    if (en.dead) return;
    if (en.slowT > 0) { en.slowT -= dt; if (en.slowT <= 0) en.slowMul = 1; }
    if (en.burnT > 0) { en.burnT -= dt; en.hp -= en.burnDps * dt; if (en.hp <= 0) { killEnemy(en); return; } }
    if (en.healer) { en.healT -= dt; if (en.healT <= 0) { en.healT = 2.0; healNearby(en); } }
    if (en.seg >= pathPts.length - 1) { reachEnd(en); return; }
    const tgt = pathPts[en.seg + 1];
    const dx = tgt[0] - en.x, dy = tgt[1] - en.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = en.speed * en.slowMul * dt;
    if (step >= d) { en.x = tgt[0]; en.y = tgt[1]; en.seg++; }
    else { en.x += dx / d * step; en.y += dy / d * step; }
    en.progress += step;
    if (dx > 0.5) en.facing = 1; else if (dx < -0.5) en.facing = -1;
    en.animT += dt;
    if (en.animT >= 0.125) { en.animT -= 0.125; en.frame = (en.frame + 1) % 4; }
  }

  function updateTower(tw, dt) {
    tw.cd -= dt;
    if (tw.cd > 0) return;
    const tgt = findTarget(tw.x, tw.y, towerRange(tw));
    if (!tgt) { tw.cd = 0.12; return; }
    tw.cd = towerInterval(tw);
    projs.push({
      x: tw.x, y: tw.y - 42, target: tgt, dmg: towerDmg(tw),
      speed: tw.def.speed, splash: tw.def.splash * R, def: tw.def, color: tw.def.color, dead: false
    });
    if (tw.level >= 3 && tw.def.row === 0) { // 满级箭塔双发
      projs.push({ x: tw.x, y: tw.y - 42, target: tgt, dmg: towerDmg(tw) * 0.7, speed: tw.def.speed, splash: 0, def: tw.def, color: tw.def.color, dead: false });
    }
  }

  function updateProj(p, dt) {
    const t = p.target;
    if (!t || t.dead) { p.dead = true; return; }
    const dx = t.x - p.x, dy = (t.y - t.height * 0.4) - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = p.speed * dt;
    if (d <= step + 12) {
      if (p.splash > 0) areaDamage(p.x, p.y, p.splash, p.dmg, p.def);
      else damageEnemy(t, p.dmg, p.def);
      addFx(p.x, p.y, p.color, 0.9, 0.22);
      p.dead = true; return;
    }
    p.x += dx / d * step; p.y += dy / d * step;
  }

  function saveHigh() { if (score > highScore) { highScore = score; try { localStorage.setItem('leyline_hs', String(highScore)); } catch (e) {} } }

  function onWaveCleared() {
    const bonus = 12 + wave * 3;
    gold += bonus;
    addPopup(W / 2, 130, '波次奖励 +' + bonus, '#9fe0ff', 22);
    if (!endless && wave >= MAXW) { score += 1000; lastGain = awardCrystals(true); saveHigh(); sfx('boom'); state = 'win'; return; }
    if (wave % 3 === 0) { enterBuff(); return; }
    startWave(wave + 1);
  }

  function enterBuff() {
    state = 'buff';
    const pool = BUFF_POOL.slice();
    buffChoices = [];
    for (let i = 0; i < 3 && pool.length; i++) {
      const k = Math.floor(Math.random() * pool.length);
      buffChoices.push(pool[k]); pool.splice(k, 1);
    }
  }

  function update(dt) {
    if (hitStop > 0) { hitStop = Math.max(0, hitStop - dt); return; }
    if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
    if (bannerT > 0) bannerT -= dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3.5);
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    for (let i = popups.length - 1; i >= 0; i--) { const p = popups[i]; p.t += dt; p.y -= 42 * dt; if (p.t >= p.life) popups.splice(i, 1); }
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; if (p.t >= p.life) parts.splice(i, 1); }

    if (state !== 'playing' || paused) return;
    const sdt = dt * speed;
    if (ultCd > 0) ultCd = Math.max(0, ultCd - sdt);

    if (spawning) {
      spawnT -= sdt;
      if (spawnT <= 0) { if (spawnQ.length) spawnEnemy(spawnQ.shift()); spawnT = 0.38; }
      if (spawnQ.length === 0) spawning = false;
    }
    for (let i = 0; i < towers.length; i++) updateTower(towers[i], sdt);
    for (let i = 0; i < enemies.length; i++) updateEnemy(enemies[i], sdt);
    for (let i = 0; i < projs.length; i++) updateProj(projs[i], sdt);
    for (let i = 0; i < fx.length; i++) fx[i].t += sdt;

    enemies = enemies.filter(function (e) { return !e.dead && e.hp > 0; });
    projs = projs.filter(function (p) { return !p.dead; });
    fx = fx.filter(function (f) { return f.t < f.life; });

    if (pendingChildren.length) {
      const arr = pendingChildren; pendingChildren = [];
      for (let i = 0; i < arr.length; i++) spawnChild(arr[i].x, arr[i].y, arr[i].seg, arr[i].hp);
    }

    if (!spawning && enemies.length === 0) onWaveCleared();
  }

  // ---------- 绘制 ----------
  function drawSprite(img, cols, rows, row, col, x, y, height, flip) {
    if (!img) return;
    const cw = img.width / cols, ch = img.height / rows, dw = height * cw / ch;
    if (flip) {
      ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, col * cw, row * ch, cw, ch, -dw / 2, y - height, dw, height); ctx.restore();
    } else {
      ctx.drawImage(img, col * cw, row * ch, cw, ch, x - dw / 2, y - height, dw, height);
    }
  }
  function drawContain(img, cols, rows, row, col, r) {
    if (!img) return;
    const cw = img.width / cols, ch = img.height / rows, s = Math.min(r.w / cw, r.h / ch);
    const dw = cw * s, dh = ch * s;
    ctx.drawImage(img, col * cw, row * ch, cw, ch, r.x + (r.w - dw) / 2, r.y + (r.h - dh) / 2, dw, dh);
  }
  function drawShadow(x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, PI2); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill(); }

  function drawPath() {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(52,34,16,0.45)'; ctx.lineWidth = 62;
    ctx.beginPath(); ctx.moveTo(pathPts[0][0], pathPts[0][1]);
    for (let i = 1; i < pathPts.length; i++) ctx.lineTo(pathPts[i][0], pathPts[i][1]);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,90,50,0.35)'; ctx.lineWidth = 40; ctx.stroke();
  }

  function drawSpots() {
    let hoverSpot = null;
    if (selectedBuild >= 0 && state === 'playing' && !paused) hoverSpot = nearestFreeSpot(mouse.x, mouse.y, 60);
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (s.occupied) continue;
      let col = 'rgba(90,210,255,0.45)', lw = 2.5;
      if (selectedBuild >= 0) col = 'rgba(90,255,130,0.65)';
      if (s === hoverSpot) { col = 'rgba(150,255,170,0.95)'; lw = 4; }
      ctx.beginPath(); ctx.arc(s.x, s.y, 22, 0, PI2); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
      ctx.beginPath(); ctx.arc(s.x, s.y, 22, 0, PI2); ctx.fillStyle = selectedBuild >= 0 ? 'rgba(90,255,130,0.10)' : 'rgba(90,210,255,0.06)'; ctx.fill();
    }
  }

  function drawTowers() {
    for (let i = 0; i < towers.length; i++) {
      const tw = towers[i];
      drawShadow(tw.x, tw.y + 4, 30, 12);
      drawSprite(IMG.towers, 3, 6, tw.def.row, tw.level - 1, tw.x, tw.y + 10, 112, false);
    }
    if (selectedTower) {
      ctx.beginPath(); ctx.arc(selectedTower.x, selectedTower.y, towerRange(selectedTower), 0, PI2);
      ctx.strokeStyle = selectedTower.def.color; ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  function drawEnemies() {
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      drawShadow(en.x, en.y, en.isBoss ? 42 : 18, en.isBoss ? 14 : 7);
      if (en.armor > 0) { ctx.beginPath(); ctx.arc(en.x, en.y - 4, 18, 0, PI2); ctx.strokeStyle = 'rgba(120,180,255,0.9)'; ctx.lineWidth = 3; ctx.stroke(); }
      else if (en.healer) { ctx.beginPath(); ctx.arc(en.x, en.y - 4, 18, 0, PI2); ctx.strokeStyle = 'rgba(90,240,140,0.9)'; ctx.lineWidth = 3; ctx.stroke(); }
      else if (en.splitter) { ctx.beginPath(); ctx.arc(en.x, en.y - 4, 18, 0, PI2); ctx.strokeStyle = 'rgba(200,120,255,0.9)'; ctx.lineWidth = 3; ctx.stroke(); }
      const rows = en.sheet === 'boss' ? 1 : 4;
      drawSprite(IMG[en.sheet], 4, rows, en.row, en.frame, en.x, en.y, en.height, en.facing < 0);
      const w = en.isBoss ? 110 : 44, h = en.isBoss ? 10 : 5;
      const bx = en.x - w / 2, by = en.y - en.height - 12;
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = en.isBoss ? '#f04242' : (en.armor > 0 ? '#7ab8ff' : '#4ce65a');
      ctx.fillRect(bx, by, w * Math.max(0, en.hp / en.maxHp), h);
    }
  }

  function drawProjs() {
    for (let i = 0; i < projs.length; i++) {
      const p = projs[i];
      ctx.beginPath(); ctx.arc(p.x, p.y, p.def.splash > 0 ? 8 : 5, 0, PI2);
      ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
    }
  }
  function drawFx() {
    for (let i = 0; i < fx.length; i++) {
      const f = fx[i], t = f.t / f.life, r = (0.3 + t * f.size) * 30;
      ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, PI2); ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - t; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  function drawPopups() {
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i], a = 1 - p.t / p.life;
      ctx.globalAlpha = Math.max(0, a);
      text(p.text, p.x, p.y, p.size, 'rgba(0,0,0,0.6)', 'center', 'bold');
      text(p.text, p.x, p.y - 1.5, p.size, p.color, 'center', 'bold');
      ctx.globalAlpha = 1;
    }
  }
  function drawParts() {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], a = 1 - p.t / p.life;
      ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = p.color; ctx.fillRect(p.x, p.y, p.size, p.size); ctx.globalAlpha = 1;
    }
  }

  function drawHUD() {
    ctx.fillStyle = 'rgba(10,12,20,0.85)'; ctx.fillRect(0, 0, W, 56);
    text('金币  ' + gold, 26, 28, 21, '#ffd24d');
    text('生命  ' + lives, 190, 28, 21, lives <= 5 ? '#ff6b6b' : '#e8ffe8');
    text('波次  ' + wave + (endless ? ' ∞' : (' / ' + MAXW)), 330, 28, 21, '#cfe4ff');
    text('分数  ' + score, 470, 28, 21, '#dfe7ff');
    text('灵晶  ' + crystals, 620, 28, 20, '#9fe0ff');
    const c = ctrlRects();
    drawBtn(c.speed, speed === 1 ? '1x' : '2x', speed === 2 ? '#d18c2a' : '#2e3a52');
    drawBtn(c.pause, paused ? '继续' : '暂停', paused ? '#d18c2a' : '#2e3a52');
    drawBtn(c.mute, muted ? '静音' : '音效', muted ? '#8a3a3a' : '#2e3a52');
  }
  function drawBtn(r, label, color) { ctx.fillStyle = color; roundRect(r.x, r.y, r.w, r.h, 8); ctx.fill(); text(label, r.x + r.w / 2, r.y + r.h / 2, 17, '#fff', 'center', 'bold'); }
  function ctrlRects() { const h = 34, y = 11; return { speed: { x: W - 236, y: y, w: 70, h: h }, pause: { x: W - 160, y: y, w: 64, h: h }, mute: { x: W - 90, y: y, w: 64, h: h } }; }
  function ultRect() { return { x: 24, y: H - 148 - 16 - 74, w: 176, h: 74 }; }

  function drawUlt() {
    if (state !== 'playing' && state !== 'buff') return;
    const r = ultRect(), ready = ultCd <= 0, hover = inRect(mouse.x, mouse.y, r);
    ctx.fillStyle = ready ? (hover ? 'rgba(230,150,50,1)' : 'rgba(200,120,40,0.95)') : 'rgba(50,54,66,0.9)';
    roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
    text('陨石术', r.x + 16, r.y + 26, 22, ready ? '#fff' : '#aab', 'left', 'bold');
    text(ready ? '空格 释放' : (Math.ceil(ultCd) + ' 秒'), r.x + 16, r.y + 52, 16, ready ? '#ffe6b0' : '#889', 'left');
    if (!ready) {
      ctx.beginPath();
      ctx.arc(r.x + r.w - 30, r.y + r.h / 2, 18, -Math.PI / 2, -Math.PI / 2 + PI2 * (1 - ultCd / ultCdMax));
      ctx.strokeStyle = '#ffb84d'; ctx.lineWidth = 4; ctx.stroke();
    }
  }

  function shopCardRect(i) {
    const h = 148, y = H - h, n = TOWERS.length, bw = 150, gap = 10;
    const total = n * bw + (n - 1) * gap, x0 = (W - total) / 2;
    return { x: x0 + i * (bw + gap), y: y + 12, w: bw, h: h - 24 };
  }
  function drawShop() {
    const h = 148, y = H - h;
    ctx.fillStyle = 'rgba(10,12,20,0.9)'; ctx.fillRect(0, y, W, h);
    for (let i = 0; i < TOWERS.length; i++) {
      const def = TOWERS[i], r = shopCardRect(i), cost = buildCost(def), afford = gold >= cost, sel = selectedBuild === i;
      const hover = inRect(mouse.x, mouse.y, r);
      let bg = sel ? 'rgba(200,140,40,0.95)' : 'rgba(35,48,72,0.95)';
      if (!afford && !sel) bg = 'rgba(28,30,38,0.9)';
      if (hover && afford) bg = sel ? 'rgba(230,170,60,1)' : 'rgba(52,72,104,1)';
      ctx.fillStyle = bg; roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill();
      drawContain(IMG.towers, 3, 6, def.row, 0, { x: r.x + 12, y: r.y + 6, w: r.w - 24, h: 64 });
      text(def.name, r.x + r.w / 2, r.y + 86, 18, '#eef4ff', 'center');
      text((afford ? '' : '✕ ') + cost + ' 金', r.x + r.w / 2, r.y + 110, 17, afford ? '#ffd24d' : '#ff7070', 'center');
    }
  }

  function panelRect() { return { x: W - 330, y: 70, w: 320, h: 230 }; }
  function upgradeRect() { const p = panelRect(); return { x: p.x + 16, y: p.y + 92, w: 288, h: 52 }; }
  function sellRect() { const p = panelRect(); return { x: p.x + 16, y: p.y + 154, w: 288, h: 52 }; }

  function drawSelectedPanel() {
    if (!selectedTower) return;
    const tw = selectedTower, p = panelRect();
    ctx.fillStyle = 'rgba(10,12,20,0.92)'; roundRect(p.x, p.y, p.w, p.h, 12); ctx.fill();
    text(tw.def.name + '   Lv.' + tw.level, p.x + 16, p.y + 26, 22, '#fff');
    text('攻击 ' + Math.round(towerDmg(tw)) + '   射程 ' + towerRange(tw).toFixed(0), p.x + 16, p.y + 62, 17, '#bcd0e8');
    if (tw.level < 3) {
      const ur = upgradeRect(), uc = upgradeCost(tw), afford = gold >= uc;
      ctx.fillStyle = afford ? 'rgba(45,150,80,0.95)' : 'rgba(60,66,80,0.9)';
      roundRect(ur.x, ur.y, ur.w, ur.h, 10); ctx.fill();
      text('升级  ( ' + uc + ' 金 )', ur.x + ur.w / 2, ur.y + ur.h / 2, 22, '#fff', 'center', 'bold');
    } else text('已 满 级', p.x + 160, p.y + 118, 22, '#ffd24d', 'center', 'bold');
    const sr = sellRect();
    ctx.fillStyle = 'rgba(160,52,52,0.95)'; roundRect(sr.x, sr.y, sr.w, sr.h, 10); ctx.fill();
    text('出售  ( +' + Math.round(tw.spent * 0.6) + ' 金 )', sr.x + sr.w / 2, sr.y + sr.h / 2, 22, '#fff', 'center', 'bold');
  }

  function drawCombo() {
    if (combo < 3 || comboT <= 0) return;
    ctx.globalAlpha = Math.min(1, comboT);
    text('连击 x' + combo, W / 2, 96, 30 + Math.min(combo, 20), '#ffcf4d', 'center', 'bold');
    ctx.globalAlpha = 1;
  }
  function drawBanner() {
    if (bannerT <= 0) return;
    ctx.globalAlpha = Math.min(1, bannerT);
    text(banner, W / 2, H * 0.34, banner.indexOf('BOSS') >= 0 ? 56 : 46, banner.indexOf('BOSS') >= 0 ? '#ff7a5a' : '#fff', 'center', 'bold');
    ctx.globalAlpha = 1;
  }

  // ---- 菜单 / 强化 ----
  function startBtnRect() { return { x: W / 2 - 170, y: H * 0.52, w: 340, h: 84 }; }
  function metaBtnRect() { return { x: W / 2 - 130, y: H * 0.52 + 100, w: 260, h: 56 }; }
  function metaPanelRect() { return { x: W / 2 - 340, y: 108, w: 680, h: 500 }; }
  function metaRowRect(i) { const p = metaPanelRect(); return { x: p.x + 28, y: p.y + 92 + i * 84, w: p.w - 56, h: 74 }; }
  function metaBuyRect(i) { const r = metaRowRect(i); return { x: r.x + r.w - 180, y: r.y + 14, w: 158, h: 46 }; }
  function metaCloseRect() { const p = metaPanelRect(); return { x: W / 2 - 100, y: p.y + p.h - 62, w: 200, h: 46 }; }

  function drawMenu() {
    if (IMG.menu) ctx.drawImage(IMG.menu, 0, 0, W, H);
    else { ctx.fillStyle = '#0a1020'; ctx.fillRect(0, 0, W, H); }
    const g = ctx.createLinearGradient(0, H - 340, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 340, W, 340);
    text('灵脉大陆 · 塔防传说', W / 2, H * 0.28, 56, '#fff', 'center', 'bold');
    text('LEYLINE  TOWER  DEFENSE', W / 2, H * 0.28 + 52, 24, '#d9c07a', 'center');

    if (showMeta) { drawMetaPanel(); return; }

    drawButton(startBtnRect(), '开 始 游 戏', '#d18c2a');
    drawButton(metaBtnRect(), '灵晶强化  ( ' + crystals + ' )', '#3a6ea5');
    text('最高分：' + highScore, W / 2, H - 96, 18, '#ffd24d', 'center', 'bold');
    text('肉鸽塔防 · 12 波 BOSS · 通关进无尽 · 空格=陨石  1/2=变速  P=暂停', W / 2, H - 62, 15, '#9fb0c8', 'center');
  }

  function drawMetaPanel() {
    ctx.fillStyle = 'rgba(6,8,14,0.75)'; ctx.fillRect(0, 0, W, H);
    const p = metaPanelRect();
    ctx.fillStyle = 'rgba(18,22,34,0.98)'; roundRect(p.x, p.y, p.w, p.h, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,210,0.5)'; ctx.lineWidth = 2; roundRect(p.x, p.y, p.w, p.h, 18); ctx.stroke();
    text('灵 晶 强 化', W / 2, p.y + 40, 34, '#9fe0ff', 'center', 'bold');
    text('灵晶：' + crystals, W / 2, p.y + 74, 18, '#ffd24d', 'center');

    for (let i = 0; i < META_DEFS.length; i++) {
      const def = META_DEFS[i], r = metaRowRect(i);
      ctx.fillStyle = 'rgba(30,38,58,0.95)'; roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill();
      text(def.name + '   Lv.' + meta[def.key] + ' / ' + def.max, r.x + 18, r.y + 24, 20, '#fff', 'left', 'bold');
      text(def.desc, r.x + 18, r.y + 50, 15, '#9fb0c8');
      const lvl = meta[def.key];
      if (lvl >= def.max) {
        text('已 满 级', r.x + r.w - 180 + 79, r.y + 37, 20, '#ffd24d', 'center', 'bold');
      } else {
        const c = def.cost(lvl), afford = crystals >= c, br = metaBuyRect(i);
        const hover = inRect(mouse.x, mouse.y, br);
        ctx.fillStyle = afford ? (hover ? 'rgba(60,180,100,1)' : 'rgba(45,150,80,0.95)') : 'rgba(60,66,80,0.9)';
        roundRect(br.x, br.y, br.w, br.h, 8); ctx.fill();
        text(c + ' 灵晶', br.x + br.w / 2, br.y + br.h / 2, 18, '#fff', 'center', 'bold');
      }
    }
    const cr = metaCloseRect(), hoverC = inRect(mouse.x, mouse.y, cr);
    ctx.fillStyle = hoverC ? 'rgba(90,110,150,1)' : 'rgba(70,86,120,0.95)';
    roundRect(cr.x, cr.y, cr.w, cr.h, 8); ctx.fill();
    text('关 闭', cr.x + cr.w / 2, cr.y + cr.h / 2, 20, '#fff', 'center', 'bold');
  }

  function drawButton(r, label, color) {
    const hover = inRect(mouse.x, mouse.y, r);
    ctx.fillStyle = hover ? lighten(color) : color;
    roundRect(r.x, r.y, r.w, r.h, 14); ctx.fill();
    text(label, r.x + r.w / 2, r.y + r.h / 2, r.h >= 80 ? 34 : 24, '#fff', 'center', 'bold');
  }
  function lighten(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) + 26), g = Math.min(255, ((n >> 8) & 255) + 26), b = Math.min(255, (n & 255) + 26);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function buffCardRect(i) { const cw = 300, ch = 380, gap = 40, total = 3 * cw + 2 * gap; return { x: (W - total) / 2 + i * (cw + gap), y: H * 0.30, w: cw, h: ch }; }
  function drawBuff() {
    ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, W, H);
    text('灵脉祝福 · 三选一', W / 2, H * 0.18, 46, '#fff', 'center', 'bold');
    for (let i = 0; i < buffChoices.length; i++) {
      const b = buffChoices[i], r = buffCardRect(i), hover = inRect(mouse.x, mouse.y, r);
      ctx.fillStyle = hover ? 'rgba(48,58,92,1)' : 'rgba(28,34,54,0.98)'; roundRect(r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.strokeStyle = hover ? '#ffd24d' : 'rgba(120,140,190,0.5)'; ctx.lineWidth = hover ? 3 : 1.5; roundRect(r.x, r.y, r.w, r.h, 16); ctx.stroke();
      const icon = { x: r.x + 45, y: r.y + 30, w: r.w - 90, h: 150 };
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; roundRect(icon.x, icon.y, icon.w, icon.h, 10); ctx.fill();
      drawContain(IMG.buffs, 4, 2, Math.floor(b.icon / 4), b.icon % 4, icon);
      text(b.name, r.x + r.w / 2, r.y + 210, 26, '#fff', 'center', 'bold');
      wrapText(b.desc, r.x + 24, r.y + 250, r.w - 48, 26, '#c6d2ea');
    }
  }
  function wrapText(str, x, y, maxW, lineH, color) {
    ctx.font = '20px ' + FONT; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const chars = str.split(''); let line = '', yy = y;
    for (let i = 0; i < chars.length; i++) {
      const test = line + chars[i];
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x + maxW / 2, yy); line = chars[i]; yy += lineH; }
      else line = test;
    }
    if (line) ctx.fillText(line, x + maxW / 2, yy);
  }

  function resultBtnRect(i) { const w = 300, gap = 40, total = 2 * w + gap; return { x: (W - total) / 2 + i * (w + gap), y: H * 0.58, w: w, h: 84 }; }
  function drawResult(win) {
    ctx.fillStyle = 'rgba(0,0,0,0.66)'; ctx.fillRect(0, 0, W, H);
    text(win ? '胜  利 ！' : '失  败', W / 2, H * 0.26, 60, win ? '#ffe08a' : '#ff8a8a', 'center', 'bold');
    const info = win
      ? '本关分数  ' + score + '　剩余生命  ' + lives + '　最高分  ' + highScore
      : '坚持到第 ' + wave + ' 波　分数  ' + score + '　最高分  ' + highScore;
    text(info, W / 2, H * 0.26 + 62, 22, '#d6dcec', 'center');
    text('灵晶 +' + lastGain + '　（当前 ' + crystals + '）', W / 2, H * 0.26 + 100, 20, '#9fe0ff', 'center', 'bold');
    const lastLevel = levelIdx + 1 >= LEVELS.length, b0 = resultBtnRect(0), b1 = resultBtnRect(1);
    if (win) {
      if (!lastLevel) drawButton(b0, '下 一 关', '#2e9a52');
      else drawButton(b0, '无 尽 挑 战', '#c0562a');
      drawButton(b1, '返回主菜单', '#4a5578');
    } else { drawButton(b0, '重  试', '#d18c2a'); drawButton(b1, '返回主菜单', '#4a5578'); }
  }

  function drawPaused() {
    if (!paused || state !== 'playing') return;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
    text('已 暂 停', W / 2, H * 0.44, 54, '#fff', 'center', 'bold');
    text('按 P 或点「继续」恢复', W / 2, H * 0.44 + 54, 22, '#cfd6e6', 'center');
  }
  function drawToast() {
    ctx.globalAlpha = Math.min(1, toastT * 2); ctx.fillStyle = 'rgba(0,0,0,0.72)';
    roundRect(W / 2 - 220, 66, 440, 42, 10); ctx.fill();
    text(toast, W / 2, 87, 21, '#fff', 'center'); ctx.globalAlpha = 1;
  }
  function drawLoading() { ctx.fillStyle = '#06080e'; ctx.fillRect(0, 0, W, H); text('加载素材中…', W / 2, H / 2, 28, '#9fb4d8', 'center'); }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!ready) { drawLoading(); return; }
    if (state === 'menu') { drawMenu(); return; }

    ctx.save();
    if (shake > 0) { const s = shake * 10; ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }
    if (bgImg) ctx.drawImage(bgImg, 0, 0, W, H);
    drawPath(); drawSpots(); drawTowers(); drawEnemies(); drawProjs(); drawFx(); drawParts(); drawPopups();
    ctx.restore();

    if (flash > 0) { ctx.fillStyle = 'rgba(255,245,210,' + (flash * 0.55) + ')'; ctx.fillRect(0, 0, W, H); }

    drawHUD();
    drawUlt();
    drawCombo();
    drawBanner();
    if (state === 'playing' || state === 'buff') { drawShop(); drawSelectedPanel(); }
    if (toastT > 0) drawToast();
    drawPaused();
    if (state === 'buff') drawBuff();
    else if (state === 'win') drawResult(true);
    else if (state === 'lose') drawResult(false);
  }

  // ---------- 交互 ----------
  function toDesign(e) { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
  function nearestFreeSpot(x, y, maxD) {
    let best = null, bd = maxD;
    for (let i = 0; i < spots.length; i++) { const s = spots[i]; if (s.occupied) continue; const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  function nearestTower(x, y, maxD) {
    let best = null, bd = maxD;
    for (let i = 0; i < towers.length; i++) { const t = towers[i], d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  function tryBuild(spot, ti) {
    const def = TOWERS[ti], cost = buildCost(def);
    if (gold < cost) { toastMsg('金币不足'); return; }
    gold -= cost; spot.occupied = true;
    const tw = { def: def, level: 1, x: spot.x, y: spot.y, cd: 0, spent: cost };
    spot.tower = tw; towers.push(tw); selectedTower = tw; selectedBuild = -1;
    addFx(spot.x, spot.y, def.color, 1.4, 0.3); sfx('ui');
  }

  function handleClick(p) {
    mouse = p; initAudio();
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    if (state === 'menu') {
      if (showMeta) {
        for (let i = 0; i < META_DEFS.length; i++) {
          const def = META_DEFS[i], lvl = meta[def.key];
          if (lvl >= def.max) continue;
          if (inRect(p.x, p.y, metaBuyRect(i))) {
            const c = def.cost(lvl);
            if (crystals >= c) { crystals -= c; meta[def.key] = lvl + 1; saveMeta(); sfx('ui'); }
            else toastMsg('灵晶不足');
            return;
          }
        }
        if (inRect(p.x, p.y, metaCloseRect())) { showMeta = false; sfx('ui'); return; }
        return;
      }
      if (inRect(p.x, p.y, startBtnRect())) { sfx('ui'); buildLevel(0); return; }
      if (inRect(p.x, p.y, metaBtnRect())) { showMeta = true; sfx('ui'); return; }
      return;
    }
    if (state === 'buff') {
      for (let i = 0; i < buffChoices.length; i++) {
        if (inRect(p.x, p.y, buffCardRect(i))) {
          buffChoices[i].apply(); sfx('ui'); toastMsg('获得祝福：' + buffChoices[i].name); startWave(wave + 1); return;
        }
      }
      return;
    }
    if (state === 'win' || state === 'lose') {
      const lastLevel = levelIdx + 1 >= LEVELS.length, b0 = resultBtnRect(0), b1 = resultBtnRect(1);
      if (state === 'win') {
        if (!lastLevel && inRect(p.x, p.y, b0)) { sfx('ui'); buildLevel(levelIdx + 1); return; }
        if (lastLevel && inRect(p.x, p.y, b0)) { sfx('ui'); endless = true; startWave(wave + 1); return; }
        if (inRect(p.x, p.y, b1)) { sfx('ui'); state = 'menu'; return; }
      } else {
        if (inRect(p.x, p.y, b0)) { sfx('ui'); buildLevel(levelIdx); return; }
        if (inRect(p.x, p.y, b1)) { sfx('ui'); state = 'menu'; return; }
      }
      return;
    }

    const c = ctrlRects();
    if (inRect(p.x, p.y, c.speed)) { speed = speed === 1 ? 2 : 1; sfx('ui'); return; }
    if (inRect(p.x, p.y, c.pause)) { paused = !paused; sfx('ui'); return; }
    if (inRect(p.x, p.y, c.mute)) { muted = !muted; if (!muted && audioCtx) audioCtx.resume(); sfx('ui'); return; }
    if (inRect(p.x, p.y, ultRect())) { castUltimate(); return; }

    if (p.y < 56) return;
    if (p.y > H - 148) {
      for (let i = 0; i < TOWERS.length; i++) {
        if (inRect(p.x, p.y, shopCardRect(i))) {
          if (gold >= buildCost(TOWERS[i])) selectedBuild = (selectedBuild === i ? -1 : i); else toastMsg('金币不足');
          sfx('ui'); return;
        }
      }
      return;
    }
    if (selectedTower) {
      if (inRect(p.x, p.y, upgradeRect())) {
        if (selectedTower.level < 3) {
          const cc = upgradeCost(selectedTower);
          if (gold >= cc) { gold -= cc; selectedTower.spent += cc; selectedTower.level++; addFx(selectedTower.x, selectedTower.y, '#ffe08a', 1.6, 0.3); sfx('ui'); }
          else toastMsg('金币不足');
        }
        return;
      }
      if (inRect(p.x, p.y, sellRect())) {
        gold += Math.round(selectedTower.spent * 0.6);
        for (let i = 0; i < spots.length; i++) if (spots[i].tower === selectedTower) { spots[i].occupied = false; spots[i].tower = null; }
        towers = towers.filter(function (t) { return t !== selectedTower; });
        selectedTower = null; sfx('ui'); return;
      }
      if (inRect(p.x, p.y, panelRect())) return;
    }
    if (selectedBuild >= 0) { const spot = nearestFreeSpot(p.x, p.y, 60); if (spot) tryBuild(spot, selectedBuild); }
    else selectedTower = nearestTower(p.x, p.y, 55);
  }

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('pointermove', function (e) { mouse = toDesign(e); });
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2) { selectedBuild = -1; selectedTower = null; return; }
    handleClick(toDesign(e));
  });
  window.addEventListener('keydown', function (e) {
    initAudio();
    if (e.code === 'Space') { e.preventDefault(); castUltimate(); }
    else if (e.code === 'KeyP') { paused = !paused; sfx('ui'); }
    else if (e.code === 'KeyM') { muted = !muted; if (!muted && audioCtx) audioCtx.resume(); }
    else if (e.code === 'Digit1') speed = 1;
    else if (e.code === 'Digit2') speed = 2;
    else if (e.code === 'Escape') { selectedBuild = -1; selectedTower = null; showMeta = false; }
  });

  // ---------- 主循环 ----------
  let last = performance.now();
  function loop(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.05) dt = 0.05;
    if (toastT > 0) toastT -= dt;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.__game = {
    debug: function () {
      return {
        state: state, ready: ready, loaded: loaded, level: levelIdx,
        gold: gold, lives: lives, wave: wave, score: score,
        enemies: enemies.length, towers: towers.length, spots: spots.length,
        speed: speed, paused: paused, ultCd: Math.round(ultCd * 10) / 10, combo: combo, endless: endless, highScore: highScore,
        crystals: crystals, meta: meta, showMeta: showMeta, lastGain: lastGain,
        spotsList: spots.map(function (s) { return { x: Math.round(s.x), y: Math.round(s.y), occ: s.occupied }; }),
        path: pathPts.map(function (p) { return [Math.round(p[0]), Math.round(p[1])]; })
      };
    },
    click: function (x, y) { mouse = { x: x, y: y }; handleClick({ x: x, y: y }); },
    ult: function () { castUltimate(); },
    cheatGold: function (n) { gold += n; },
    addCrystals: function (n) { crystals += n; saveMeta(); },
    resetMeta: function () { crystals = 0; meta = { gold: 0, dmg: 0, life: 0, ult: 0 }; saveMeta(); },
    restart: function (i) { buildLevel(i || 0); },
    sim: function (seconds) {
      var n = Math.floor(seconds / 0.05);
      for (var i = 0; i < n; i++) update(0.05);
      draw();
      return this.debug();
    }
  };
})();
