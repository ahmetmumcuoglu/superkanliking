// =========================================================
// ORTAK ARAYÜZ YARDIMCILARI
// Bildirim, ekran geçişi, kart HTML'i ve koltuk yerleşimi.
// =========================================================
import { getPlayer } from "../players.js";
import { RANK_LABELS, SUIT_SYMBOLS } from "../rules.js";
import { state } from "../state.js";
import { cardFaceSVG } from "./card-art.js";

export const escapeHTML = text => String(text).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

// Fotoğraf, yoksa baş harf (js/players.js). Kutunun boyutunu çevresindeki stil belirler
export function renderAvatarHTML(name) {
  const { name: shown, photo } = getPlayer(name);
  return photo
    ? `<img class="avatar" src="${escapeHTML(photo)}" alt="" />`
    : `<span class="avatar" aria-hidden="true">${escapeHTML([...shown][0]?.toLocaleUpperCase("tr") || "?")}</span>`;
}

// Tıklanınca oyuncunun profilini açan isim (js/ui/profile.js)
export const renderPlayerLink = name => `<button type="button" class="player-link" data-player="${escapeHTML(name)}" title="Profili aç">${escapeHTML(name)}</button>`;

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


// Klasik King takip işaretleri: ceza üçgenleri ve koz daireleri. Kullanılan haklar dolu,
// kullanılmayanlar silik çizgili görünür.
export function renderSelectionMarksHTML(mark, penaltyPerPlayer, trumpPerPlayer) {
  const tri = used => `<svg class="mark mark-penalty ${used ? "used" : ""}" viewBox="0 0 12 12" aria-hidden="true"><polygon points="6,1.2 11.2,10.6 0.8,10.6"/></svg>`;
  const dot = used => `<svg class="mark mark-trump ${used ? "used" : ""}" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.9"/></svg>`;
  const penalties = Array.from({ length: penaltyPerPlayer }, (_, i) => tri(i < mark.penalty)).join("");
  const trumps = Array.from({ length: trumpPerPlayer }, (_, i) => dot(i < mark.trump)).join("");
  return `<div class="selection-marks" role="img" aria-label="Ceza ${mark.penalty}/${penaltyPerPlayer}, Koz ${mark.trump}/${trumpPerPlayer}">` +
    `<span class="mark-group">${penalties}</span><span class="mark-group">${trumps}</span></div>`;
}
