// =========================================================
// RAKİP ELLERİ
// Diğer oyuncuların elindeki kartlar ters çevrilmiş küçük bir yelpaze olarak
// görünür; kart sayısı bir bakışta anlaşılır. Oyuncu elini açtığında kartlar
// soldan sağa sırayla dönerek yüzü açık hale gelir.
// =========================================================
import { RANK_LABELS, SUIT_SYMBOLS, sortHand } from "../rules.js";
import { fanCardFaceSVG } from "./card-art.js";

const FLIP_MS = 520;      // Bir kartın dönme süresi
const FLIP_STAGGER = 70;  // Kartlar arası gecikme

// Koltuk → elin açıldığı an (animasyon, ekran yeniden çizilse de kaldığı yerden sürer)
const flipStartedAt = new Map();
let flipRoundKey = null;

export function renderHandFan(room, seatIdx) {
  const cards = room.hands?.[seatIdx] || [];
  if (cards.length === 0 || room.status === "waiting" || room.status === "finished") return "";

  // Yeni elde açık el kayıtları sıfırlanır
  const roundKey = `${room.code}|${room.handNumber}`;
  if (roundKey !== flipRoundKey) {
    flipRoundKey = roundKey;
    flipStartedAt.clear();
  }

  const isOpen = Boolean(room.openHands?.[seatIdx]) && room.status === "playing";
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
      return `<div class="fan-card"><div class="fan-back"></div></div>`;
    }
    const label = `${RANK_LABELS[card.rank] || card.rank}${SUIT_SYMBOLS[card.suit]}`;
    // Negatif gecikme: yeniden çizimde animasyon kaldığı yerden devam eder
    const style = animating ? ` style="animation-delay:${Math.round(i * FLIP_STAGGER - elapsed)}ms"` : "";
    return `<div class="fan-card open${animating ? " flipping" : ""}"${style} role="img" aria-label="${label}">
        <div class="fan-face">${fanCardFaceSVG(card)}</div><div class="fan-back"></div>
      </div>`;
  }).join("");

  const count = cards.length;
  return `<div class="hand-fan ${isOpen ? "is-open" : ""}" ${isOpen ? "" : `role="img" aria-label="${count} kart"`}>
      ${isOpen ? `<div class="open-hand-label">Açık El</div>` : ""}
      <div class="fan-cards">${items}</div>
      ${isOpen ? "" : `<span class="fan-count" aria-hidden="true">${count}</span>`}
    </div>`;
}
