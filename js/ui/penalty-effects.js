// =========================================================
// CEZA EFEKTLERİ
// - Rıfkı: K♥ masaya düşünce çarpma; el bitince ceza yiyen oyuncuda büyük final.
//   Final çeşitleri: ateş, yıldırım, kırılan cam. Oyuncu kendi Rıfkı'sını yerse: bumerang.
// - Diğer ceza elleri: kartlar oyuncuya ulaşınca küçük, oyuna özel parçacıklar.
// Çeşit oda verisinden hesaplanır: herkes aynı efekti görür, veritabanına bir şey yazılmaz.
// =========================================================
import { getMode, getPenaltyTypes, getTrickWinner, isRifki, splitGameType } from "../rules.js";
import { state } from "../state.js";
import { getSeatPosition, renderCardHTML } from "./common.js";

export const RIFKI_VARIANTS = ["fire", "lightning", "shatter"];
export const RIFKI_FINALE_MS = 2300; // Finalin toplam süresi
const SLAM_MS = 260;                 // K♥'in masaya düşme süresi
const HIT_AT_MS = 850;               // Finalde kartın oyuncuya çarptığı an

// Kartlar oyuncuya ulaşınca çıkan parçacıklar (oyun türüne göre)
const BURSTS = {
  no_hearts: { glyph: "♥", colors: ["#f43f5e", "#be123c", "#fda4af"] },
  no_queens: { glyph: "♛", colors: ["#f472b6", "#fbbf24", "#fbcfe8"] },
  no_men:    { glyph: "♚", colors: ["#93c5fd", "#fbbf24", "#e2e8f0"] },
  last_two:  { glyph: null, colors: ["#f59e0b", "#ef4444", "#fde68a"] },
  no_tricks: { glyph: null, colors: ["#94a3b8", "#cbd5e1", "#64748b"] }
};

// ---------------------------------------------------------
// SENARYO (saf fonksiyonlar)
// ---------------------------------------------------------
export function hasRifki(room, trick = room.trick || []) {
  return getPenaltyTypes(room.currentGame).includes("rifki") && trick.some(t => isRifki(t.card));
}

// Rıfkı'lı biten elin özeti; Rıfkı yoksa null
export function getRifkiScenario(room, trick) {
  if (!hasRifki(room, trick)) return null;
  const game = room.currentGame;
  const mode = getMode(room);
  const from = trick.find(t => isRifki(t.card)).seat;
  const to = getTrickWinner(trick, game).seat;
  // Aynı oyundaki Rıfkı elleri farklı çeşit alsın diye önceki Rıfkı elleri sayılır
  const played = (room.scoreboard || []).filter(row =>
    row.gameType ? splitGameType(row.gameType).includes("rifki") : row.gameLabel === game.label).length;
  const seed = [...String(room.code)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return {
    from,
    to,
    discarded: trick[0].card.suit !== "H", // başka renge çakıldı mı
    points: mode.points.rifki * (to === game.selectorIndex ? mode.selectorMultiplier : 1),
    variant: from === to ? "boomerang" : RIFKI_VARIANTS[(seed + played) % RIFKI_VARIANTS.length]
  };
}

// Başlık, bakan oyuncuya göre değişir
export function getRifkiTitle(scenario, viewerSeat) {
  const { from, to, discarded } = scenario;
  if (from === to) return viewerSeat === to ? "Kendi Rıfkı'nı yedin!" : "Kendi Rıfkı'sını yedi!";
  if (viewerSeat === to) return "Rıfkı'yı yedin!";
  if (!discarded) return "Rıfkı düştü!";
  return viewerSeat === from ? "Rıfkı'yı çaktın!" : "Rıfkı çakıldı!";
}

// ---------------------------------------------------------
// ORTAK ARAÇLAR
// ---------------------------------------------------------
export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const rand = (min, max) => min + Math.random() * (max - min);
const pick = list => list[Math.floor(Math.random() * list.length)];

function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

function shakeTable(power, duration) {
  const table = document.querySelector(".table-area");
  if (!table?.animate) return;
  const steps = 9;
  const frames = Array.from({ length: steps + 1 }, (_, i) => {
    const left = power * (1 - i / steps); // sarsıntı sönerek biter
    return { transform: i === steps ? "none" : `translate(${rand(-left, left)}px, ${rand(-left, left)}px)` };
  });
  table.animate(frames, { duration });
}

// Parçacıklar ve çizimler tek bir tuvalde; hepsi bitince tuval kaldırılır
let stage = null;

function getStage() {
  if (stage) return stage;
  const canvas = document.createElement("canvas");
  canvas.className = "fx-canvas";
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  stage = { canvas, ctx, particles: [], drawings: [], last: performance.now() };
  requestAnimationFrame(drawStage);
  return stage;
}

function drawStage(now) {
  if (!stage) return;
  const { canvas, ctx } = stage;
  const dt = Math.min(0.05, Math.max(0, (now - stage.last) / 1000));
  stage.last = now;
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  stage.drawings = stage.drawings.filter(d => now < d.start + d.duration);
  for (const d of stage.drawings) {
    ctx.save();
    d.draw(ctx, Math.max(0, (now - d.start) / d.duration));
    ctx.restore();
  }

  stage.particles = stage.particles.filter(p => (p.age += dt) < p.life);
  for (const p of stage.particles) {
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
    ctx.save();
    ctx.globalAlpha = 1 - p.age / p.life;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.color;
    if (p.glyph) {
      ctx.font = `${p.size * 2.4}px serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.glyph, 0, 0);
    } else if (p.shard) {
      ctx.beginPath();
      ctx.moveTo(-p.size, p.size * 0.6);
      ctx.lineTo(p.size * 0.8, p.size);
      ctx.lineTo(p.size * 0.2, -p.size);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (stage.particles.length || stage.drawings.length) return requestAnimationFrame(drawStage);
  canvas.remove();
  stage = null;
}

function burst({ x, y }, { count, colors, speed = 260, gravity = 420, size = 4, life = 0.9, glyph = null, shard = false }) {
  const { particles } = getStage();
  for (let i = 0; i < count; i++) {
    const angle = rand(0, Math.PI * 2);
    const v = speed * rand(0.25, 1);
    particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, gravity, glyph, shard,
      size: size * rand(0.5, 1.4), color: pick(colors), life: life * rand(0.6, 1.2), age: 0,
      angle: glyph ? rand(-0.4, 0.4) : angle, spin: glyph ? rand(-2, 2) : rand(-6, 6)
    });
  }
}

function addDrawing(duration, draw) {
  getStage().drawings.push({ start: performance.now(), duration, draw });
}

function shockwave({ x, y }, color, radius) {
  addDrawing(500, (ctx, t) => {
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = color;
    ctx.lineWidth = 10 * (1 - t) + 1;
    ctx.beginPath();
    ctx.arc(x, y, radius * (1 - (1 - t) ** 3), 0, Math.PI * 2);
    ctx.stroke();
  });
}

function strokePath(ctx, points) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

// Yukarıdan hedefe inen kırıklı yıldırım
function lightningBolt(target) {
  const steps = 12;
  const startX = target.x + rand(-160, 160);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const jitter = i === steps ? 0 : rand(-28, 28);
    return { x: startX + (target.x - startX) * t + jitter, y: target.y * t };
  });
  addDrawing(550, (ctx, t) => {
    ctx.globalAlpha = 1 - t;
    ctx.lineJoin = "round";
    ctx.shadowColor = "#60a5fa";
    ctx.shadowBlur = 24;
    ctx.strokeStyle = "#93c5fd";
    ctx.lineWidth = 9;
    strokePath(ctx, points);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    strokePath(ctx, points);
  });
}

// Çarpma noktasından ekrana yayılan cam çatlakları
function glassCracks({ x, y }, duration) {
  const reach = Math.max(window.innerWidth, window.innerHeight) * 0.6;
  const rayCount = 13;
  const rays = Array.from({ length: rayCount }, (_, i) => {
    const angle = (i / rayCount) * Math.PI * 2 + rand(-0.15, 0.15);
    const length = reach * rand(0.45, 1);
    return Array.from({ length: 7 }, (_, k) => {
      const a = angle + (k ? rand(-0.07, 0.07) : 0);
      const d = (length * k) / 6;
      return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
    });
  });
  addDrawing(duration, (ctx, t) => {
    ctx.globalAlpha = Math.min(1, (1 - t) * 2) * 0.85;
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 1.8;
    rays.forEach(ray => strokePath(ctx, ray));
    ctx.lineWidth = 1;
    [1, 2, 3].forEach(k => strokePath(ctx, [...rays.map(ray => ray[k]), rays[0][k]]));
  });
}

// ---------------------------------------------------------
// DİĞER CEZA ELLERİ
// ---------------------------------------------------------
// Efektin büyüklüğü alınan ceza kartı sayısıyla artar (hit: { type, count })
export function playPenaltyBurst({ type, count }, point) {
  const theme = BURSTS[type];
  if (!theme || prefersReducedMotion()) return;
  // El Almaz / Son İki'de elin 4 kartı da gider: kart sayısı büyüklük göstermez
  const level = type === "last_two" ? 3 : type === "no_tricks" ? 1 : count;
  burst(point, { ...theme, count: 6 + level * 7, size: theme.glyph ? 7 : 4, speed: 150 + level * 40 });
  if (level >= 2) shakeTable(2 * level, 260);
}

// ---------------------------------------------------------
// RIFKI: MASAYA DÜŞÜŞ
// ---------------------------------------------------------
let lastSlamKey = null;

// Her çizimde çağrılır; K♥ masada ilk görüldüğünde bir kez oynar
export function trackRifkiSlam(room) {
  if (room.status !== "playing" || !hasRifki(room)) {
    lastSlamKey = null; // aynı odadaki sonraki oyunda aynı el numarası yeniden oynayabilsin
    return;
  }
  const key = `${room.code}#${room.handNumber}`;
  if (key === lastSlamKey) return;
  lastSlamKey = key;
  if (prefersReducedMotion()) return;

  const play = room.trick.find(t => isRifki(t.card));
  const slot = document.getElementById(`trick-${getSeatPosition(play.seat)}`);
  const source = slot?.querySelector(".card");
  if (!source) return;

  const clone = makeFloatingCard(play.card, source.getBoundingClientRect());
  // Asıl kart, kopyası masaya çarpana kadar gizli (sınıf kutuda durur, yeniden çizimde kaybolmaz)
  slot.classList.add("slam-pending");
  clone.animate([
    { transform: "translateY(-60px) scale(3.2) rotate(-14deg)", opacity: 0 },
    { transform: "translateY(-40px) scale(2.8) rotate(-9deg)", opacity: 1, offset: 0.35 },
    { transform: "none", opacity: 1 }
  ], { duration: SLAM_MS, easing: "cubic-bezier(0.7, 0, 1, 0.6)", fill: "forwards" });

  setTimeout(() => {
    slot.classList.remove("slam-pending");
    clone.remove();
    const point = centerOf(slot);
    shockwave(point, "#fca5a5", 190);
    burst(point, { count: 34, colors: ["#fbbf24", "#f43f5e", "#fff7ed"], speed: 420, size: 3 });
    shakeTable(9, 380);
  }, SLAM_MS);
}

function makeFloatingCard(card, rect) {
  const holder = document.createElement("div");
  holder.innerHTML = renderCardHTML(card, false, false, false, "flying-card rifki-card");
  const el = holder.firstElementChild;
  Object.assign(el.style, {
    left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`
  });
  document.body.appendChild(el);
  return el;
}

// ---------------------------------------------------------
// RIFKI: FİNAL
// ---------------------------------------------------------
let finaleUntil = 0;

// Final bitene kadar puan tablosu açılmaz (js/ui/table.js)
export function isRifkiFinaleActive() {
  return Date.now() < finaleUntil;
}

// El tamamlandığı an çağrılır: final biraz sonra başlayacak
export function reserveRifkiFinale(delay) {
  finaleUntil = Date.now() + delay + RIFKI_FINALE_MS;
}

export function playRifkiFinale(scenario, trick, target, onDone) {
  finaleUntil = Date.now() + RIFKI_FINALE_MS;
  const calm = prefersReducedMotion();
  const overlay = document.createElement("div");
  overlay.className = `rifki-overlay rifki-${scenario.variant}`;
  document.body.appendChild(overlay);

  let card = null;
  setTimeout(() => {
    finaleUntil = 0;
    overlay.remove();
    card?.remove();
    onDone();
  }, RIFKI_FINALE_MS);

  if (calm) return showRifkiBanner(overlay, scenario); // Hareketsiz: yalnızca sonuç yazısı

  const play = trick.find(t => isRifki(t.card));
  const slot = document.getElementById(`trick-${getSeatPosition(play.seat)}`);
  const from = slot.getBoundingClientRect();
  card = makeFloatingCard(play.card, from);

  const start = centerOf(slot);
  const felt = centerOf(document.querySelector(".center-felt"));
  const mid = { x: felt.x - start.x, y: felt.y - start.y };
  const end = { x: target.x - start.x, y: target.y - start.y };
  const move = (p, rest) => `translate(${p.x}px, ${p.y}px) ${rest}`;

  // Önce ortada yükselip bekler (gerilim), sonra hızla oyuncuya gider
  const rise = { transform: move(mid, "scale(1.7) rotate(0deg)"), offset: 0.42, easing: "ease-in-out" };
  const hold = { transform: move(mid, "scale(1.85) rotate(-4deg)"), offset: 0.7, easing: "cubic-bezier(0.7, 0, 1, 0.5)" };
  const paths = {
    fire: [rise, hold, { transform: move(end, "scale(0.7) rotate(380deg)") }],
    lightning: [rise, hold, { transform: move(end, "scale(0.7) rotate(0deg)") }],
    shatter: [rise, hold, { transform: move(end, "scale(0.7) rotate(18deg)") }],
    // Bumerang: karşı tarafa gidip sahibine döner
    boomerang: [
      { transform: move({ x: 2 * mid.x - end.x * 0.5, y: 2 * mid.y - end.y * 0.5 }, "scale(1.5) rotate(720deg)"), offset: 0.55, easing: "ease-in" },
      { transform: move(end, "scale(0.7) rotate(1440deg)") }
    ]
  };
  card.animate([{ transform: "none", easing: "ease-out" }, ...paths[scenario.variant]],
    { duration: HIT_AT_MS, fill: "forwards" });

  if (scenario.variant === "fire") trailFire(card);

  setTimeout(() => {
    card.classList.add("landed");
    hitTarget(scenario.variant, target, overlay);
    showRifkiBanner(overlay, scenario);
  }, HIT_AT_MS);
}

// Uçan kartın arkasında bıraktığı alevler
function trailFire(card) {
  const until = performance.now() + HIT_AT_MS;
  const tick = now => {
    if (now > until || !card.isConnected) return;
    burst(centerOf(card), { count: 5, colors: ["#f97316", "#fbbf24", "#ef4444"], speed: 90, gravity: -260, size: 8, life: 0.5 });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function hitTarget(variant, point, overlay) {
  if (variant === "fire") {
    burst(point, { count: 110, colors: ["#f97316", "#fbbf24", "#ef4444", "#7f1d1d"], speed: 620, gravity: 260, size: 7, life: 1.2 });
    shockwave(point, "#fb923c", 320);
    shakeTable(16, 620);
  } else if (variant === "lightning") {
    overlay.classList.add("flash"); // tek parlama; yanıp sönme yok
    lightningBolt(point);
    lightningBolt(point);
    setTimeout(() => lightningBolt(point), 170);
    burst(point, { count: 70, colors: ["#e0f2fe", "#93c5fd", "#fde68a"], speed: 560, size: 3, life: 0.9 });
    shakeTable(13, 520);
  } else if (variant === "shatter") {
    glassCracks(point, RIFKI_FINALE_MS - HIT_AT_MS);
    burst(point, { count: 80, colors: ["#e0f2fecc", "#bae6fd99", "#ffffffcc"], speed: 540, gravity: 900, size: 11, life: 1.3, shard: true });
    shakeTable(18, 480);
  } else {
    burst(point, { count: 60, colors: ["#c084fc", "#f43f5e", "#fbbf24"], speed: 420, size: 9, life: 1.2, glyph: "♥" });
    shockwave(point, "#c084fc", 260);
    shakeTable(12, 520);
  }
}

function showRifkiBanner(overlay, scenario) {
  const nameOf = seat => state.currentRoomData?.players?.[seat]?.name || "?";
  const banner = document.createElement("div");
  banner.className = "rifki-banner";
  banner.innerHTML = `<div class="rifki-title"></div><div class="rifki-names"></div><div class="rifki-points"></div>`;
  banner.querySelector(".rifki-title").textContent = getRifkiTitle(scenario, state.mySeatIndex);
  banner.querySelector(".rifki-names").textContent = scenario.from === scenario.to
    ? nameOf(scenario.to) : `${nameOf(scenario.from)} → ${nameOf(scenario.to)}`;
  banner.querySelector(".rifki-points").textContent = String(scenario.points).replace("-", "−");
  overlay.appendChild(banner);
}
