// =========================================================
// ORTAK ARAYÜZ YARDIMCILARI
// Bildirim, ekran geçişi, kart HTML'i ve koltuk yerleşimi.
// =========================================================
import { RANK_LABELS, SUIT_SYMBOLS } from "../rules.js";
import { state } from "../state.js";
import { cardFaceSVG, miniCardFaceSVG } from "./card-art.js";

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

export function renderCardHTML(card, clickable = false, isSelected = false, isPremove = false, extraClass = "") {
  const isRed = card.suit === "H" || card.suit === "D";
  const label = `${RANK_LABELS[card.rank] || card.rank}${SUIT_SYMBOLS[card.suit]}`;
  return `
    <div class="card ${isRed ? "red" : "black"} ${isSelected ? "selected" : ""} ${isPremove ? "premove" : ""} ${extraClass}" ${clickable ? `data-card-id="${card.id}"` : ""} role="img" aria-label="${label}">${cardFaceSVG(card)}</div>
  `;
}

// Ceza kartlarını oyuncu kutusunda göstermek için küçük tam kart
export function renderMiniCardHTML(card) {
  const isRed = card.suit === "H" || card.suit === "D";
  const label = `${RANK_LABELS[card.rank] || card.rank}${SUIT_SYMBOLS[card.suit]}`;
  return `
    <div class="mini-card ${isRed ? "red" : "black"}" data-card-id="${card.id}" role="img" aria-label="${label}">${miniCardFaceSVG(card)}</div>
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

