// =========================================================
// ORTAK ARAYÜZ YARDIMCILARI
// Bildirim, ekran geçişi, kart HTML'i ve koltuk yerleşimi.
// =========================================================
import { RANK_LABELS, SUIT_SYMBOLS } from "../rules.js";
import { state } from "../state.js";

export function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add("hidden"), 3200);
}

export function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

export function renderCardHTML(card, clickable = false, isSelected = false, isPremove = false) {
  const isRed = card.suit === "H" || card.suit === "D";
  const isCourt = card.rank === 11 || card.rank === 12 || card.rank === 13;
  const rLabel = RANK_LABELS[card.rank] || card.rank;
  const sSymbol = SUIT_SYMBOLS[card.suit];
  const centerContent = isCourt ? rLabel : sSymbol;

  return `
    <div class="card ${isRed ? "red" : "black"} ${isCourt ? "court-card" : ""} ${isSelected ? "selected" : ""} ${isPremove ? "premove" : ""}" ${clickable ? `data-card-id="${card.id}"` : ""}>
      <div class="card-corner">${rLabel}${sSymbol}</div>
      <div class="card-center">${centerContent}</div>
      <div class="card-corner" style="text-align:right">${rLabel}${sSymbol}</div>
    </div>
  `;
}

// Ceza kartlarını oyuncu kutusunda göstermek için küçük tam kart
export function renderMiniCardHTML(card) {
  const isRed = card.suit === "H" || card.suit === "D";
  const rLabel = RANK_LABELS[card.rank] || card.rank;
  const sSymbol = SUIT_SYMBOLS[card.suit];
  return `
    <div class="mini-card ${isRed ? "red" : "black"}" data-card-id="${card.id}">
      <div class="mini-card-corner">${rLabel}${sSymbol}</div>
      <div class="mini-card-center">${sSymbol}</div>
    </div>
  `;
}

export function getSeatMap() {
  return {
    bottom: state.mySeatIndex,
    right: (state.mySeatIndex + 1) % 4,
    top: (state.mySeatIndex + 2) % 4,
    left: (state.mySeatIndex + 3) % 4
  };
}

export function getSeatPosition(seat) {
  const map = getSeatMap();
  return Object.keys(map).find(pos => map[pos] === seat);
}

