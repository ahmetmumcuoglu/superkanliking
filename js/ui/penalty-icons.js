// =========================================================
// CEZA İMGELERİ
// Her ceza oyunu için küçük bir kart çizimi (puan tablosundaki Kalan Cezalar).
// =========================================================
const HEART = "M0 4.6C-4.4 1.4-5.6-.6-5.6-2.4A2.8 2.8 0 0 1 0-3.4 2.8 2.8 0 0 1 5.6-2.4C5.6-.6 4.4 1.4 0 4.6Z";
const RED = "var(--card-red)";
const BLACK = "var(--card-black)";

const card = content => `<rect x=".5" y=".5" width="23" height="32" rx="3" fill="var(--card-bg)" stroke="var(--card-edge)"/>${content}`;
const letter = (text, y, size, color, x = 12) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="middle" font-family="Georgia, serif" font-weight="700">${text}</text>`;
const heart = (y, scale) => `<path transform="translate(12 ${y}) scale(${scale})" d="${HEART}" fill="${RED}"/>`;
const back = (x, y) => `<rect x="${x}" y="${y}" width="9" height="13" rx="1.5" fill="#3f5c94" stroke="#fff" stroke-width="1"/>`;

const DRAWINGS = {
  no_hearts: card(heart(17, 1.5)),
  no_men: card(letter("K", 15, 14, BLACK) + letter("J", 29, 14, BLACK)),
  no_queens: card(letter("Q", 23, 20, BLACK)),
  rifki: card(letter("K", 16, 16, RED) + heart(24, 0.95)),
  // Son iki el: üst üste iki kapalı el
  last_two: card(back(4.5, 5.5) + back(10.5, 14.5)),
  // El almaz: üstü çizili kapalı el
  no_tricks: card(back(7.5, 10) + `<path d="M4 28 20 5" stroke="${RED}" stroke-width="2.6" stroke-linecap="round"/>`)
};

export const penaltyIconSVG = (type, extraClass = "") =>
  `<svg class="penalty-icon ${extraClass}" viewBox="0 0 24 33" aria-hidden="true">${DRAWINGS[type]}</svg>`;
