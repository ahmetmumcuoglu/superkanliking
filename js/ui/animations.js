// BİTEN EL: ŞEFFAFLAŞMA & KARTLARIN ALANA UÇMASI (ceza kartları / kozda tüm el)
// =========================================================
import { getMode, getTrickPenaltyCards, getTrickPenaltyHits, getTrickWinner } from "../rules.js";
import { state } from "../state.js";
import { getSeatPosition } from "./common.js";
import { getRifkiScenario, playPenaltyBurst, playRifkiFinale, reserveRifkiFinale } from "./penalty-effects.js";
import { playSound } from "./sound.js";
import { renderGameUI } from "./table.js";

export const TRICK_SHOW_MS = 500;   // 4. kart atıldıktan sonra kartların net göründüğü süre
export const PENALTY_FLY_MS = 700;  // Ceza kartlarının oyuncuya uçuş süresi
let completedTrickKey = null;
let completedTrickAt = 0;
export const flyingPenaltyIds = new Set();
// Koz oyununda kartları eli alana doğru uçan el: uçuş bitene kadar alınan el destesinde sayılmaz
export const flyingTrick = { key: null, seat: null };


// 4 kart tamamlanınca: kısa süre net göster, sonra şeffaflaştır ve ceza kartlarını uçur.
// Dönüş: tamamlanmış el şu an şeffaf mı gösterilmeli
export function trackCompletedTrick(room) {
  const trick = room.trick || [];
  if (room.status !== "playing" || trick.length < 4) return false;

  const key = `${room.handNumber}#${room.trickNumber}#` + trick.map(t => `${t.seat}:${t.card.id}`).join("|");
  if (key === completedTrickKey) {
    return Date.now() - completedTrickAt >= TRICK_SHOW_MS;
  }

  completedTrickKey = key;
  completedTrickAt = Date.now();

  const winner = getTrickWinner(trick, room.currentGame);
  // Koz oyununda elin 4 kartı da alana uçar; ceza oyunlarında yalnız ceza kartları
  const isTrump = Boolean(room.currentGame?.isTrump);
  const penaltyCards = isTrump
    ? trick.map(t => t.card)
    : getTrickPenaltyCards(trick, room.currentGame, room.trickNumber, getMode(room));
  if (isTrump) Object.assign(flyingTrick, { key, seat: winner.seat });
  else penaltyCards.forEach(c => flyingPenaltyIds.add(c.id));

  const hits = getTrickPenaltyHits(trick, room.currentGame, room.trickNumber, getMode(room));

  const rifki = getRifkiScenario(room, trick);
  if (rifki) reserveRifkiFinale(TRICK_SHOW_MS);

  setTimeout(() => {
    if (completedTrickKey !== key) {
      if (flyingTrick.key === key) Object.assign(flyingTrick, { key: null, seat: null });
      return;
    }
    document.querySelectorAll(".center-felt .trick-slot").forEach(slot => {
      if (slot.querySelector(".card")) slot.classList.add("finished");
    });
    if (!document.hidden) playSound("take");
    animatePenaltyCards(penaltyCards, trick, winner.seat, hits, rifki);
  }, TRICK_SHOW_MS);

  return false;
}

// Geri almada: bekleyen uçuş/efekt iptal olur, aynı kartlar yeniden atılırsa baştan oynar
export function resetTrickAnimations() {
  completedTrickKey = null;
  flyingPenaltyIds.clear();
  Object.assign(flyingTrick, { key: null, seat: null });
}

export function animatePenaltyCards(penaltyCards, trick, winnerSeat, hits = [], rifki = null) {
  const done = () => {
    penaltyCards.forEach(c => flyingPenaltyIds.delete(c.id));
    Object.assign(flyingTrick, { key: null, seat: null });
    if (state.currentRoomData && document.getElementById("game-screen").classList.contains("active")) {
      renderGameUI(state.currentRoomData);
    }
  };
  if (penaltyCards.length === 0) return;

  const winnerPos = getSeatPosition(winnerSeat);
  // Ceza kartları, kazananın kartlarının önündeki alana uçar
  const seatEl = document.getElementById(`seat-${winnerPos}`);
  const target = seatEl?.querySelector(".taken-pile") || seatEl?.querySelector(".player-badge");
  const badge = seatEl?.querySelector(".player-badge");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (target && rifki) {
    const r = target.getBoundingClientRect();
    return playRifkiFinale(rifki, trick, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, done);
  }
  if (!target || reduceMotion) return done();

  const tRect = target.getBoundingClientRect();
  const tx = tRect.left + tRect.width / 2;
  const ty = tRect.top + tRect.height / 2;

  const animations = penaltyCards.map((card, i) => {
    const play = trick.find(t => t.card.id === card.id);
    const source = play && document.querySelector(`#trick-${getSeatPosition(play.seat)} .card`);
    if (!source) return Promise.resolve();

    const sRect = source.getBoundingClientRect();
    const clone = source.cloneNode(true);
    clone.classList.add("flying-card");
    Object.assign(clone.style, {
      left: `${sRect.left}px`,
      top: `${sRect.top}px`,
      width: `${sRect.width}px`,
      height: `${sRect.height}px`
    });
    document.body.appendChild(clone);

    const dx = tx - (sRect.left + sRect.width / 2);
    const dy = ty - (sRect.top + sRect.height / 2);
    const anim = clone.animate([
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) scale(0.55)`, opacity: 1, offset: 0.8 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0 }
    ], { duration: PENALTY_FLY_MS, delay: i * 70, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" });

    return anim.finished.catch(() => {}).finally(() => clone.remove());
  });

  Promise.all(animations).then(() => {
    done();
    hits.forEach(hit => playPenaltyBurst(hit, { x: tx, y: ty }));
    // Kutu yeniden çizildiği için güncel öğe aranır
    const hit = document.getElementById(`seat-${winnerPos}`)?.querySelector(".player-badge") || badge;
    if (!hit) return;
    hit.classList.add("penalty-hit");
    setTimeout(() => hit.classList.remove("penalty-hit"), 450);
  });
}

