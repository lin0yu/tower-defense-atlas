(function () {
  'use strict';

  const W = 1280, H = 720, R = 72; // R: 1 世界单位 = 72 像素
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

  // ---------- 资源加载 ----------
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
    { name: '箭塔',   row: 0, cost: 50,  dmg: 8,  range: 3.0, interval: 0.70, speed: 900,  splash: 0,   color: '#ffd84d', up: 40 },
    { name: '弩炮',   row: 1, cost: 90,  dmg: 34, range: 3.2, interval: 1.60, speed: 520,  splash: 1.3, color: '#ff8a26', up: 75 },
    { name: '水晶塔', row: 2, cost: 80,  dmg: 20, range: 3.6, interval: 1.00, speed: 700,  splash: 0,   color: '#c266ff', up: 65 },
    { name: '冰霜塔', row: 3, cost: 70,  dmg: 6,  range: 3.2, interval: 0.80, speed: 1000, splash: 0.8, color: '#66d9ff', up: 55, slow: 0.55, slowDur: 1.6 },
    { name: '电击塔', row: 4, cost: 100, dmg: 14, range: 3.0, interval: 0.35, speed: 1400, splash: 0,   color: '#b380ff', up: 80 },
    { name: '烈焰塔', row: 5, cost: 85,  dmg: 8,  range: 3.0, interval: 1.00, speed: 620,  splash: 1.0, color: '#ff7a3c', up: 70, burn: 6, burnDur: 3 }
  ];

  const LEVELS = [
    { name: '第一章 · 初醒平原', bg: 'bg1', gold: 160, lives: 20,
      path: [[0.02,0.30],[0.20,0.30],[0.20,0.72],[0.40,0.72],[0.40,0.28],[0.60,0.28],[0.60,0.68],[0.80,0.68],[0.80,0.40],[0.98,0.40]] },
    { name: '第二章 · 苍风峡谷', bg: 'bg2', gold: 180, lives: 20,
      path: [[0.02,0.50],[0.18,0.50],[0.18,0.20],[0.35,0.20],[0.35,0.80],[0.52,0.80],[0.52,0.35],[0.68,0.35],[0.68,0.75],[0.85,0.75],[0.85,0.50],[0.98,0.50]] },
    { name: '第三章 · 熔岩之心', bg: 'bg3', gold: 200, lives: 20,
      path: [[0.02,0.20],[0.15,0.20],[0.15,0.60],[0.30,0.60],[0.30,0.35],[0.45,0.35],[0.45,0.80],[0.62,0.80],[0.62,0.45],[0.78,0.45],[0.78,0.70],[0.98,0.70]] }
  ];
  const MAXW = 12;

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

  function resetBuffs() { buffs = { dmg: 1, rate: 1, range: 1, gold: 1, boss: 1, crit: 0, slow: 1, burn: 1, cost: 1 }; }

  // ---------- 工具 ----------
  function distToPath(x, y) {
    let best = 1e9;
    for (let i = 0; i < pathPts.length - 1; i++) {
      const a = pathPts[i], b = pathPts[i + 1];
      const abx = b[0] - a[0], aby = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * abx + (y - a[1]) * aby) / (abx * abx + aby * aby || 1)));
      const px = a[0] + abx * t, py = a[1] + aby * t;
      const d = Math.hypot(x - px, y - py);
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

  // ---------- 关卡 ----------
  function buildLevel(idx) {
    levelIdx = idx;
    const lv = LEVELS[idx];
    bgImg = IMG[lv.bg];
    pathPts = lv.path.map(function (p) { return [p[0] * W, (1 - p[1]) * H]; });
    gold = lv.gold; lives = lv.lives; wave = 0; score = 0;
    resetBuffs();
    enemies = []; towers = []; spots = []; projs = []; fx = [];
    spawnQ = []; spawning = false; spawnT = 0;
    selectedBuild = -1; selectedTower = null; buffChoices = [];
    toast = ''; toastT = 0;

    spots = [];
    const gx = 12, gy = 7, minD = 78, spacing = 80;
    for (let ix = 1; ix < gx; ix++) {
      for (let iy = 1; iy < gy; iy++) {
        const x = ix / gx * W, y = iy / gy * H;
        if (y < 92 || y > H - 160) continue;      // 避开顶部 HUD 与底部商店
        if (x > W - 340 && y < 315) continue;     // 避开右上角已选塔面板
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
    wave = w; spawning = true; spawnT = 0.6; spawnQ = [];
    const hpMul = 1 + 0.16 * (w - 1);
    function push(kind, n) { for (let i = 0; i < n; i++) spawnQ.push({ kind: kind, row: i % 4, hpMul: hpMul }); }
    if (w >= MAXW) { push('normal', 10); push('elite', 4); push('flying', 5); push('boss', 1); }
    else {
      push('normal', 6 + w * 2);
      if (w % 4 === 0) push('elite', 2 + Math.floor(w / 2));
      if (w >= 8) push('flying', 3 + Math.floor(w / 2));
    }
    state = 'playing';
  }

  function spawnEnemy(e) {
    const isBoss = e.kind === 'boss';
    let cfg;
    if (e.kind === 'normal') cfg = { sheet: 'enemies', row: e.row % 4, hp: 30, speed: 1.3, reward: 8, dmg: 1, height: 62 };
    else if (e.kind === 'elite') cfg = { sheet: 'enemies', row: e.row % 4, hp: 120, speed: 0.95, reward: 22, dmg: 2, height: 84 };
    else if (e.kind === 'flying') cfg = { sheet: 'enemies', row: e.row % 4, hp: 70, speed: 1.7, reward: 15, dmg: 1, height: 68 };
    else cfg = { sheet: 'boss', row: 0, hp: 1500, speed: 0.7, reward: 250, dmg: 8, height: 172 };

    const p0 = pathPts[0];
    enemies.push({
      kind: e.kind, sheet: cfg.sheet, row: cfg.row,
      hp: cfg.hp * e.hpMul, maxHp: cfg.hp * e.hpMul,
      speed: cfg.speed * R, reward: cfg.reward, dmg: cfg.dmg, height: cfg.height,
      x: p0[0], y: p0[1], seg: 0, progress: 0, frame: 0, animT: 0,
      slowT: 0, slowMul: 1, burnT: 0, burnDps: 0, isBoss: isBoss, facing: 1, dead: false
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

  function addFx(x, y, color, size, life) { fx.push({ x: x, y: y, color: color, size: size, life: life, t: 0 }); }
  function toastMsg(m) { toast = m; toastT = 1.2; }

  function damageEnemy(en, dmg, def) {
    if (en.dead) return;
    let final = dmg;
    if (buffs.crit > 0 && Math.random() < buffs.crit) final *= 2;
    if (en.isBoss) final *= buffs.boss;
    en.hp -= final;
    if (def.slow) { en.slowMul = def.slow; en.slowT = def.slowDur * buffs.slow; }
    if (def.burn) { en.burnDps = def.burn * buffs.burn; en.burnT = def.burnDur; }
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
    gold += Math.round(en.reward * buffs.gold);
    score += Math.round(en.reward);
    addFx(en.x, en.y - en.height * 0.4, en.isBoss ? '#ffd24d' : '#ffcf4d', en.isBoss ? 3.2 : 0.9, 0.35);
    if (en.isBoss) { score += 500; toastMsg('Boss 被击败！'); }
  }

  function reachEnd(en) {
    if (en.dead) return;
    en.dead = true;
    lives -= en.dmg;
    if (lives <= 0) { lives = 0; state = 'lose'; }
  }

  // ---------- 更新 ----------
  function updateEnemy(en, dt) {
    if (en.dead) return;
    if (en.slowT > 0) { en.slowT -= dt; if (en.slowT <= 0) en.slowMul = 1; }
    if (en.burnT > 0) { en.burnT -= dt; en.hp -= en.burnDps * dt; if (en.hp <= 0) { killEnemy(en); return; } }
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
      p.dead = true;
      return;
    }
    p.x += dx / d * step; p.y += dy / d * step;
  }

  function onWaveCleared() {
    if (wave >= MAXW) { state = 'win'; score += 1000; return; }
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
    if (state !== 'playing') return;
    if (spawning) {
      spawnT -= dt;
      if (spawnT <= 0) { if (spawnQ.length) spawnEnemy(spawnQ.shift()); spawnT = 0.55; }
      if (spawnQ.length === 0) spawning = false;
    }
    for (let i = 0; i < towers.length; i++) updateTower(towers[i], dt);
    for (let i = 0; i < enemies.length; i++) updateEnemy(enemies[i], dt);
    for (let i = 0; i < projs.length; i++) updateProj(projs[i], dt);
    for (let i = 0; i < fx.length; i++) fx[i].t += dt;

    enemies = enemies.filter(function (e) { return !e.dead && e.hp > 0; });
    projs = projs.filter(function (p) { return !p.dead; });
    fx = fx.filter(function (f) { return f.t < f.life; });

    if (!spawning && enemies.length === 0) onWaveCleared();
  }

  // ---------- 绘制 ----------
  function drawSprite(img, cols, rows, row, col, x, y, height, flip) {
    if (!img) return;
    const cw = img.width / cols, ch = img.height / rows;
    const dw = height * cw / ch;
    if (flip) {
      ctx.save();
      ctx.translate(x, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, col * cw, row * ch, cw, ch, -dw / 2, y - height, dw, height);
      ctx.restore();
    } else {
      ctx.drawImage(img, col * cw, row * ch, cw, ch, x - dw / 2, y - height, dw, height);
    }
  }

  function drawContain(img, cols, rows, row, col, r) {
    if (!img) return;
    const cw = img.width / cols, ch = img.height / rows;
    const s = Math.min(r.w / cw, r.h / ch);
    const dw = cw * s, dh = ch * s;
    ctx.drawImage(img, col * cw, row * ch, cw, ch, r.x + (r.w - dw) / 2, r.y + (r.h - dh) / 2, dw, dh);
  }

  function drawShadow(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();
  }

  function drawPath() {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(52,34,16,0.45)';
    ctx.lineWidth = 62;
    ctx.beginPath();
    ctx.moveTo(pathPts[0][0], pathPts[0][1]);
    for (let i = 1; i < pathPts.length; i++) ctx.lineTo(pathPts[i][0], pathPts[i][1]);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(120,90,50,0.35)';
    ctx.lineWidth = 40;
    ctx.stroke();
  }

  function drawSpots() {
    let hoverSpot = null;
    if (selectedBuild >= 0 && state === 'playing') {
      hoverSpot = nearestFreeSpot(mouse.x, mouse.y, 60);
    }
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (s.occupied) continue;
      let col = 'rgba(90,210,255,0.45)';
      let lw = 2.5;
      if (selectedBuild >= 0) { col = 'rgba(90,255,130,0.65)'; }
      if (s === hoverSpot) { col = 'rgba(150,255,170,0.95)'; lw = 4; }
      ctx.beginPath();
      ctx.arc(s.x, s.y, 22, 0, Math.PI * 2);
      ctx.strokeStyle = col; ctx.lineWidth = lw;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s.x, s.y, 22, 0, Math.PI * 2);
      ctx.fillStyle = selectedBuild >= 0 ? 'rgba(90,255,130,0.10)' : 'rgba(90,210,255,0.06)';
      ctx.fill();
    }
  }

  function drawTowers() {
    for (let i = 0; i < towers.length; i++) {
      const tw = towers[i];
      drawShadow(tw.x, tw.y + 4, 30, 12);
      drawSprite(IMG.towers, 3, 6, tw.def.row, tw.level - 1, tw.x, tw.y + 10, 112, false);
    }
    if (selectedTower) {
      ctx.beginPath();
      ctx.arc(selectedTower.x, selectedTower.y, towerRange(selectedTower), 0, Math.PI * 2);
      ctx.strokeStyle = selectedTower.def.color;
      ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  function drawEnemies() {
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      drawShadow(en.x, en.y, en.isBoss ? 42 : 18, en.isBoss ? 14 : 7);
      const cols = en.sheet === 'boss' ? 4 : 4;
      const rows = en.sheet === 'boss' ? 1 : 4;
      drawSprite(IMG[en.sheet], cols, rows, en.row, en.frame, en.x, en.y, en.height, en.facing < 0);
      // 血条
      const w = en.isBoss ? 110 : 44, h = en.isBoss ? 10 : 5;
      const bx = en.x - w / 2, by = en.y - en.height - 12;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(bx, by, w, h);
      ctx.fillStyle = en.isBoss ? '#f04242' : '#4ce65a';
      ctx.fillRect(bx, by, w * Math.max(0, en.hp / en.maxHp), h);
    }
  }

  function drawProjs() {
    for (let i = 0; i < projs.length; i++) {
      const p = projs[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.def.splash > 0 ? 8 : 5, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color; ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function drawFx() {
    for (let i = 0; i < fx.length; i++) {
      const f = fx[i];
      const t = f.t / f.life;
      const r = (0.3 + t * f.size) * 30;
      ctx.beginPath();
      ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = f.color;
      ctx.globalAlpha = 1 - t; ctx.lineWidth = 3; ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  function drawHUD() {
    ctx.fillStyle = 'rgba(10,12,20,0.85)';
    ctx.fillRect(0, 0, W, 56);
    text('金币  ' + gold, 26, 28, 22, '#ffd24d');
    text('生命  ' + lives, 240, 28, 22, lives <= 5 ? '#ff6b6b' : '#e8ffe8');
    text('波次  ' + wave + ' / ' + MAXW, 420, 28, 22, '#cfe4ff');
    text('分数  ' + score, 660, 28, 22, '#dfe7ff');
    text(LEVELS[levelIdx].name, W - 26, 28, 20, '#bfe0c0', 'right');
  }

  function shopCardRect(i) {
    const h = 148, y = H - h, n = TOWERS.length, bw = 150, gap = 10;
    const total = n * bw + (n - 1) * gap, x0 = (W - total) / 2;
    return { x: x0 + i * (bw + gap), y: y + 12, w: bw, h: h - 24 };
  }

  function drawShop() {
    const h = 148, y = H - h;
    ctx.fillStyle = 'rgba(10,12,20,0.9)';
    ctx.fillRect(0, y, W, h);
    for (let i = 0; i < TOWERS.length; i++) {
      const def = TOWERS[i];
      const r = shopCardRect(i);
      const cost = buildCost(def);
      const afford = gold >= cost;
      const sel = selectedBuild === i;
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
    } else {
      text('已 满 级', p.x + 160, p.y + 118, 22, '#ffd24d', 'center', 'bold');
    }
    const sr = sellRect();
    ctx.fillStyle = 'rgba(160,52,52,0.95)';
    roundRect(sr.x, sr.y, sr.w, sr.h, 10); ctx.fill();
    text('出售  ( +' + Math.round(tw.spent * 0.6) + ' 金 )', sr.x + sr.w / 2, sr.y + sr.h / 2, 22, '#fff', 'center', 'bold');
  }

  function drawMenu() {
    if (IMG.menu) ctx.drawImage(IMG.menu, 0, 0, W, H);
    else { ctx.fillStyle = '#0a1020'; ctx.fillRect(0, 0, W, H); }
    const g = ctx.createLinearGradient(0, H - 340, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = g; ctx.fillRect(0, H - 340, W, 340);

    text('灵脉大陆 · 塔防传说', W / 2, H * 0.32, 56, '#fff', 'center', 'bold');
    text('LEYLINE  TOWER  DEFENSE', W / 2, H * 0.32 + 56, 24, '#d9c07a', 'center');
    const b = startBtnRect();
    drawButton(b, '开 始 游 戏', '#d18c2a');
    text('肉鸽塔防 · 12 波 · 3 章节', W / 2, H - 46, 18, '#cfd6e6', 'center');
  }

  function startBtnRect() { return { x: W / 2 - 170, y: H * 0.60, w: 340, h: 90 }; }

  function drawButton(r, label, color) {
    const hover = inRect(mouse.x, mouse.y, r);
    ctx.fillStyle = hover ? lighten(color) : color;
    roundRect(r.x, r.y, r.w, r.h, 14); ctx.fill();
    text(label, r.x + r.w / 2, r.y + r.h / 2, 34, '#fff', 'center', 'bold');
  }
  function lighten(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) + 26);
    const g = Math.min(255, ((n >> 8) & 255) + 26);
    const b = Math.min(255, (n & 255) + 26);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function buffCardRect(i) {
    const cw = 300, ch = 380, gap = 40, total = 3 * cw + 2 * gap;
    const x0 = (W - total) / 2, y = H * 0.32;
    return { x: x0 + i * (cw + gap), y: y, w: cw, h: ch };
  }

  function drawBuff() {
    ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, W, H);
    text('灵脉祝福 · 三选一', W / 2, H * 0.2, 46, '#fff', 'center', 'bold');
    for (let i = 0; i < buffChoices.length; i++) {
      const b = buffChoices[i], r = buffCardRect(i);
      const hover = inRect(mouse.x, mouse.y, r);
      ctx.fillStyle = hover ? 'rgba(48,58,92,1)' : 'rgba(28,34,54,0.98)';
      roundRect(r.x, r.y, r.w, r.h, 16); ctx.fill();
      ctx.strokeStyle = hover ? '#ffd24d' : 'rgba(120,140,190,0.5)';
      ctx.lineWidth = hover ? 3 : 1.5; roundRect(r.x, r.y, r.w, r.h, 16); ctx.stroke();

      const icon = { x: r.x + 45, y: r.y + 30, w: r.w - 90, h: 150 };
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; roundRect(icon.x, icon.y, icon.w, icon.h, 10); ctx.fill();
      drawContain(IMG.buffs, 4, 2, Math.floor(b.icon / 4), b.icon % 4, icon);

      text(b.name, r.x + r.w / 2, r.y + 210, 26, '#fff', 'center', 'bold');
      wrapText(b.desc, r.x + 24, r.y + 250, r.w - 48, 26, '#c6d2ea');
    }
  }

  function wrapText(str, x, y, maxW, lineH, color) {
    ctx.font = '20px ' + FONT; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const chars = str.split('');
    let line = '', yy = y;
    for (let i = 0; i < chars.length; i++) {
      const test = line + chars[i];
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x + maxW / 2, yy); line = chars[i]; yy += lineH; }
      else line = test;
    }
    if (line) ctx.fillText(line, x + maxW / 2, yy);
  }

  function resultBtnRect(i) {
    const w = 300, gap = 40, total = 2 * w + gap;
    const x0 = (W - total) / 2, y = H * 0.56;
    return { x: x0 + i * (w + gap), y: y, w: w, h: 84 };
  }

  function drawResult(win) {
    ctx.fillStyle = 'rgba(0,0,0,0.66)'; ctx.fillRect(0, 0, W, H);
    text(win ? '胜  利 ！' : '失  败', W / 2, H * 0.28, 60, win ? '#ffe08a' : '#ff8a8a', 'center', 'bold');
    const info = win
      ? '本关分数  ' + score + '　剩余生命  ' + lives
      : '坚持到第 ' + wave + ' 波　分数  ' + score;
    text(info, W / 2, H * 0.28 + 62, 24, '#d6dcec', 'center');

    const lastLevel = levelIdx + 1 >= LEVELS.length;
    const b0 = resultBtnRect(0), b1 = resultBtnRect(1);
    if (win) {
      if (!lastLevel) drawButton(b0, '下 一 关', '#2e9a52');
      else text('恭喜通关全部章节！', W / 2, H * 0.48, 26, '#ffe08a', 'center', 'bold');
      drawButton(b1, '返回主菜单', '#4a5578');
    } else {
      drawButton(b0, '重  试', '#d18c2a');
      drawButton(b1, '返回主菜单', '#4a5578');
    }
  }

  function drawToast() {
    ctx.globalAlpha = Math.min(1, toastT * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.72)';
    roundRect(W / 2 - 220, 72, 440, 44, 10); ctx.fill();
    text(toast, W / 2, 94, 22, '#fff', 'center');
    ctx.globalAlpha = 1;
  }

  function drawLoading() {
    ctx.fillStyle = '#06080e'; ctx.fillRect(0, 0, W, H);
    text('加载素材中…', W / 2, H / 2, 28, '#9fb4d8', 'center');
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (!ready) { drawLoading(); return; }
    if (state === 'menu') { drawMenu(); return; }

    if (bgImg) ctx.drawImage(bgImg, 0, 0, W, H);
    drawPath();
    drawSpots();
    drawTowers();
    drawEnemies();
    drawProjs();
    drawFx();
    drawHUD();

    if (state === 'playing' || state === 'buff') { drawShop(); drawSelectedPanel(); }
    if (toastT > 0) drawToast();
    if (state === 'buff') drawBuff();
    else if (state === 'win') drawResult(true);
    else if (state === 'lose') drawResult(false);
  }

  // ---------- 交互 ----------
  function toDesign(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }

  function nearestFreeSpot(x, y, maxD) {
    let best = null, bd = maxD;
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (s.occupied) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function nearestTower(x, y, maxD) {
    let best = null, bd = maxD;
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      const d = Math.hypot(t.x - x, t.y - y);
      if (d < bd) { bd = d; best = t; }
    }
    return best;
  }

  function tryBuild(spot, ti) {
    const def = TOWERS[ti];
    const cost = buildCost(def);
    if (gold < cost) { toastMsg('金币不足'); return; }
    gold -= cost;
    spot.occupied = true;
    const tw = { def: def, level: 1, x: spot.x, y: spot.y, cd: 0, spent: cost };
    spot.tower = tw;
    towers.push(tw);
    selectedTower = tw;
    selectedBuild = -1;
    addFx(spot.x, spot.y, def.color, 1.4, 0.3);
  }

  function handleClick(p) {
    mouse = p;
    if (state === 'menu') {
      if (inRect(p.x, p.y, startBtnRect())) buildLevel(0);
      return;
    }
    if (state === 'buff') {
      for (let i = 0; i < buffChoices.length; i++) {
        if (inRect(p.x, p.y, buffCardRect(i))) {
          buffChoices[i].apply();
          toastMsg('获得祝福：' + buffChoices[i].name);
          startWave(wave + 1);
          return;
        }
      }
      return;
    }
    if (state === 'win' || state === 'lose') {
      const lastLevel = levelIdx + 1 >= LEVELS.length;
      const b0 = resultBtnRect(0), b1 = resultBtnRect(1);
      if (state === 'win') {
        if (!lastLevel && inRect(p.x, p.y, b0)) { buildLevel(levelIdx + 1); return; }
        if (inRect(p.x, p.y, b1)) { state = 'menu'; return; }
      } else {
        if (inRect(p.x, p.y, b0)) { buildLevel(levelIdx); return; }
        if (inRect(p.x, p.y, b1)) { state = 'menu'; return; }
      }
      return;
    }

    // playing
    if (p.y < 56) return;                       // 顶部 HUD 不响应地图点击
    if (p.y > H - 148) {
      for (let i = 0; i < TOWERS.length; i++) {
        if (inRect(p.x, p.y, shopCardRect(i))) {
          if (gold >= buildCost(TOWERS[i])) selectedBuild = (selectedBuild === i ? -1 : i);
          else toastMsg('金币不足');
          return;
        }
      }
      return;
    }
    if (selectedTower) {
      if (inRect(p.x, p.y, upgradeRect())) {
        if (selectedTower.level < 3) {
          const c = upgradeCost(selectedTower);
          if (gold >= c) { gold -= c; selectedTower.spent += c; selectedTower.level++; addFx(selectedTower.x, selectedTower.y, '#ffe08a', 1.6, 0.3); }
          else toastMsg('金币不足');
        }
        return;
      }
      if (inRect(p.x, p.y, sellRect())) {
        gold += Math.round(selectedTower.spent * 0.6);
        for (let i = 0; i < spots.length; i++) if (spots[i].tower === selectedTower) { spots[i].occupied = false; spots[i].tower = null; }
        towers = towers.filter(function (t) { return t !== selectedTower; });
        selectedTower = null;
        return;
      }
      if (inRect(p.x, p.y, panelRect())) return;  // 面板空白处不透点
    }

    if (selectedBuild >= 0) {
      const spot = nearestFreeSpot(p.x, p.y, 60);
      if (spot) tryBuild(spot, selectedBuild);
    } else {
      selectedTower = nearestTower(p.x, p.y, 55);
    }
  }

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('pointermove', function (e) { mouse = toDesign(e); });
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2) { selectedBuild = -1; selectedTower = null; return; }
    handleClick(toDesign(e));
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

  // 调试/自测钩子（也可用于自动化验证）
  window.__game = {
    debug: function () {
      return {
        state: state, ready: ready, loaded: loaded, level: levelIdx,
        gold: gold, lives: lives, wave: wave, score: score,
        enemies: enemies.length, towers: towers.length, spots: spots.length,
        spotsList: spots.map(function (s) { return { x: Math.round(s.x), y: Math.round(s.y), occ: s.occupied }; }),
        path: pathPts.map(function (p) { return [Math.round(p[0]), Math.round(p[1])]; })
      };
    },
    cheatGold: function (n) { gold += n; },
    restart: function (i) { buildLevel(i || 0); },
    click: function (x, y) { mouse = { x: x, y: y }; handleClick({ x: x, y: y }); },
    sim: function (seconds) {
      var n = Math.floor(seconds / 0.05);
      for (var i = 0; i < n; i++) update(0.05);
      draw();
      return this.debug();
    }
  };
})();
