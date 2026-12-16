// =========================================================
// RAKİP ELLERİ
// Diğer oyuncuların elindeki kartlar, kendi kartlarımızla aynı boyutta ve ters
// çevrilmiş olarak masada durur; elde tutulur gibi yalnızca köşedeki değer
// şeridi kadar aralıkla dizilir ve oynandıkça eksilir. Doğu ve batıdaki
// oyuncuların kartları yan durur. Oyuncu elini açtığında kartlar sırayla döner.
// =========================================================
import { RANK_LABELS, SUIT_SYMBOLS, sortHand } from "../rules.js";
import { cardFaceSVG } from "./card-art.js";

const FLIP_MS = 520;      // Bir kartın dönme süresi
const FLIP_STAGGER = 70;  // Kartlar arası gecikme

// Koltuk → elin açıldığı an (animasyon, ekran yeniden çizilse de kaldığı yerden sürer)
const flipStartedAt = new Map();
let flipRoundKey = null;

export function isHandOpen(room, seatIdx) {
  return Boolean(room.openHands?.[seatIdx]) && room.status === "playing";
}

// pos: "top" | "left" | "right" — kartların yönü ve diziliş yönü buna göre CSS'ten gelir
export function renderOpponentHand(room, seatIdx, pos) {
  const cards = room.hands?.[seatIdx] || [];
  if (cards.length === 0 || room.status === "waiting" || room.status === "finished") return "";

  // Yeni elde açık el kayıtları sıfırlanır
  const roundKey = `${room.code}|${room.handNumber}`;
  if (roundKey !== flipRoundKey) {
    flipRoundKey = roundKey;
    flipStartedAt.clear();
  }

  const isOpen = isHandOpen(room, seatIdx);
  const shown = isOpen ? sortHand(cards) : cards;

  let elapsed = Infinity;
  if (isOpen) {
    if (!flipStartedAt.has(seatIdx)) flipStartedAt.set(seatIdx, performance.now());
    elapsed = performance.now() - flipStartedAt.get(seatIdx);
  } else {
    flipStartedAt.delete(seatIdx);
  }
  const animating = isOpen && elapsed < FLIP_MS + FLIP_STAGGER * shown.length;

  const items = shown.map((card, i) => {
    if (!isOpen) {
      return `<div class="opp-slot"><div class="opp-rot"><div class="fan-card"><div class="fan-back"></div></div></div></div>`;
    }
    const label = `${RANK_LABELS[card.rank] || card.rank}${SUIT_SYMBOLS[card.suit]}`;
    // Negatif gecikme: yeniden çizimde animasyon kaldığı yerden devam eder
    const style = animating ? ` style="animation-delay:${Math.round(i * FLIP_STAGGER - elapsed)}ms"` : "";
    return `<div class="opp-slot"><div class="opp-rot">
        <div class="fan-card open${animating ? " flipping" : ""}"${style} role="img" aria-label="${label}">
          <div class="fan-face">${cardFaceSVG(card)}</div><div class="fan-back"></div>
        </div>
      </div></div>`;
  }).join("");

  const ariaLabel = isOpen ? "Açık el" : `${cards.length} kart`;
  return `<div class="opp-hand opp-hand-${pos} ${isOpen ? "is-open" : ""}" role="group" aria-label="${ariaLabel}">${items}</div>`;
}
