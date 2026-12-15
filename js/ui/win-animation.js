// =========================================================
// OYUN SONU ANİMASYONU
// Eski masaüstü kart oyunlarındaki gibi: kartlar üstteki destelerden tek tek
// fırlar, yerçekimiyle düşüp alt kenardan sekerek ekrandan çıkar. Tuval hiç
// temizlenmediği için her kart arkasında kendi izini bırakır.
// =========================================================
import { RANK_LABELS, SUIT_SYMBOLS, SUITS, getTotalScoreboardPoints } from "../rules.js";

const PLAYED_KEY_PREFIX = "king.winAnimationPlayed.";
const LAUNCH_EVERY_MS = 170;   // Yeni kartın fırlama aralığı
const MAX_CARDS = 156;         // Toplam fırlayan kart (3 deste)
const GRAVITY = 0.55;          // Kare başına aşağı ivme (px)
const BOUNCE = 0.78;           // Sekmede korunan hız oranı

let running = null; // Çalışan animasyonun durumu

// Oyun bittiğinde çağrılır; aynı oyun için bu tarayıcı oturumunda bir kez oynar
export function maybePlayWinAnimation(room) {
  const key = PLAYED_KEY_PREFIX + room.code + "." + (room.scoreboard || []).length;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch (e) { /* gizli sekme vb.: yine de oyna */ }
  playWinAnimation(room);
}

export function playWinAnimation(room) {
  stopWinAnimation();

  const overlay = document.createElement("div");
  overlay.className = "win-overlay";
  overlay.innerHTML = `
    <canvas class="win-canvas"></canvas>
    <div class="win-banner">
      <div class="win-trophy">🏆</div>
      <div class="win-title"></div>
      <div class="win-sub"></div>
      <div class="win-hint">Kapatmak için dokun</div>
    </div>
  `;
  document.body.appendChild(overlay);

  const { title, sub } = getWinnerText(room);
  overlay.querySelector(".win-title").textContent = title;
  overlay.querySelector(".win-sub").textContent = sub;

  const canvas = overlay.querySelector(".win-canvas");
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.scale(dpr, dpr);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const cardW = Math.round(Math.min(88, Math.max(52, width / 9)));
  const cardH = Math.round(cardW * 124 / 88);

  const state = {
    overlay, ctx, width, height, cardW, cardH,
    sprites: buildCardSprites(cardW, cardH, dpr),
    order: buildLaunchOrder(),
    launched: 0, cards: [], lastLaunch: 0, lastFrame: 0, raf: 0
  };
  running = state;

  overlay.addEventListener("click", () => closeWinAnimation());

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return; // Sadece kazanan gösterilir

  state.raf = requestAnimationFrame(t => frame(state, t));
}

export function stopWinAnimation() {
  if (!running) return;
  cancelAnimationFrame(running.raf);
  running.overlay.remove();
  running = null;
}

function closeWinAnimation() {
  if (!running) return;
  const st = running;
  cancelAnimationFrame(st.raf);
  st.overlay.classList.add("closing");
  setTimeout(() => {
    st.overlay.remove();
    if (running === st) running = null;
  }, 350);
}

// En yüksek toplam puanı alan oyuncu(lar)
function getWinnerText(room) {
  const players = room.players || {};
  const totals = getTotalScoreboardPoints(room);
  const best = Math.max(...totals);
  const winners = [0, 1, 2, 3].filter(i => totals[i] === best).map(i => players[i]?.name || `Oyuncu ${i + 1}`);
  return {
    title: winners.length > 1 ? `Berabere: ${winners.join(", ")}` : `Kazanan: ${winners[0]}`,
    sub: `${best} puan`
  };
}

// Kart sırası: her turda dört renkten K'den A'ya (desteler 4 noktadan sırayla)
function buildLaunchOrder() {
  const ranks = [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 14];
  const order = [];
  for (const rank of ranks) for (let s = 0; s < SUITS.length; s++) order.push({ suit: SUITS[s], rank, pile: s });
  return order;
}

function frame(st, now) {
  // Kare süresinden bağımsız hareket (60 fps'e göre ölçeklenir)
  const dt = st.lastFrame ? Math.min(3, (now - st.lastFrame) / (1000 / 60)) : 1;
  st.lastFrame = now;

  if (st.launched < MAX_CARDS && now - st.lastLaunch >= LAUNCH_EVERY_MS) {
    launchCard(st);
    st.lastLaunch = now;
  }

  const floor = st.height - st.cardH;
  for (const card of st.cards) {
    card.vy += GRAVITY * dt;
    card.x += card.vx * dt;
    card.y += card.vy * dt;
    if (card.y > floor) {
      card.y = floor;
      card.vy = -card.vy * BOUNCE;
    }
    // Ekran temizlenmez: her karede kartın yeni konumu üstüne çizilir → iz kalır
    st.ctx.drawImage(card.sprite, card.x, card.y, st.cardW, st.cardH);
  }
  st.cards = st.cards.filter(c => c.x > -st.cardW && c.x < st.width);

  if (st.launched < MAX_CARDS || st.cards.length > 0) {
    st.raf = requestAnimationFrame(t => frame(st, t));
  }
}

function launchCard(st) {
  const spec = st.order[st.launched % st.order.length];
  st.launched++;

  // Desteler üstte, ekranın sağ yarısında yan yana (eski oyunlardaki gibi)
  const gap = st.cardW * 0.25;
  const pilesWidth = 4 * st.cardW + 3 * gap;
  const startX = Math.max(8, st.width - pilesWidth - 16);
  const x = startX + spec.pile * (st.cardW + gap);

  const speed = 2.5 + Math.random() * 4.5;
  const direction = Math.random() < 0.5 ? -1 : 1;
  st.cards.push({
    sprite: st.sprites[`${spec.suit}_${spec.rank}`],
    x,
    y: 16,
    vx: speed * direction,
    vy: -Math.random() * 8
  });
}

// Her kartı bir kez küçük bir tuvale çizer; animasyonda bu görüntüler kopyalanır
function buildCardSprites(w, h, dpr) {
  const styles = getComputedStyle(document.documentElement);
  const red = styles.getPropertyValue("--card-red").trim() || "#dc2626";
  const black = styles.getPropertyValue("--card-black").trim() || "#0f172a";
  const bg = styles.getPropertyValue("--card-bg").trim() || "#ffffff";
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";

  const sprites = {};
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) {
      const c = document.createElement("canvas");
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const g = c.getContext("2d");
      g.scale(dpr, dpr);

      const r = Math.round(w * 0.11);
      g.fillStyle = bg;
      g.strokeStyle = "#94a3b8";
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(0.5, 0.5, w - 1, h - 1, r);
      g.fill();
      g.stroke();

      const color = suit === "H" || suit === "D" ? red : black;
      const label = RANK_LABELS[rank] || String(rank);
      const symbol = SUIT_SYMBOLS[suit];
      const isCourt = rank >= 11 && rank <= 13;
      g.fillStyle = color;
      g.textBaseline = "top";

      const corner = Math.round(w * 0.17);
      g.font = `800 ${corner}px ${font}`;
      g.textAlign = "left";
      g.fillText(label + symbol, w * 0.08, h * 0.05);
      g.save();
      g.translate(w, h);
      g.rotate(Math.PI);
      g.fillText(label + symbol, w * 0.08, h * 0.05);
      g.restore();

      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `800 ${Math.round(w * (isCourt ? 0.5 : 0.42))}px ${font}`;
      g.fillText(isCourt ? label : symbol, w / 2, h / 2);

      sprites[`${suit}_${rank}`] = c;
    }
  }
  return sprites;
}
