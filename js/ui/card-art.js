// =========================================================
// KART ÇİZİMİ
// Tüm kartlar tek bir vektörel tasarımdan üretilir (viewBox 100×140, oran 5:7).
// Kart her boyutta aynı görünür; boyutu yalnızca CSS belirler.
// DOM kullanmaz: yalnızca SVG metni döndürür (bitiş animasyonu da kullanır).
// =========================================================

export const CARD_COLORS = {
  face: "#FBF8F1",   // fildişi kart yüzü
  edge: "#E2D8C3",   // kart kenarı
  red: "#A8142E",    // kupa, karo
  black: "#15171C",  // maça, sinek
  gold: "#C2A15A",   // çerçeve ve süsler
  skin: "#F2E6CF",
  panel: "#F5EEDF"
};

// Georgia eski usul (aşağı sarkan) rakam kullandığı için yedek olarak Times tercih edildi
const FONT = "'Playfair Display', 'Times New Roman', Times, serif";
const LINING = `style="font-variant-numeric: lining-nums"`;
const W = 100;
const H = 140;

// Simgeler 24×24 kutuda çizildi
const SUIT_PATHS = {
  H: ["M12 21.6C12 21.6 2 14.7 2 8.4C2 5.1 4.6 2.5 7.8 2.5C9.6 2.5 11.2 3.4 12 4.8C12.8 3.4 14.4 2.5 16.2 2.5C19.4 2.5 22 5.1 22 8.4C22 14.7 12 21.6 12 21.6Z"],
  D: ["M12 1.5Q15.6 7.3 20.6 12Q15.6 16.7 12 22.5Q8.4 16.7 3.4 12Q8.4 7.3 12 1.5Z"],
  S: ["M12 1.8C12 1.8 2.5 8.6 2.5 14.2C2.5 17.2 4.8 19.2 7.4 19.2C9.1 19.2 10.6 18.4 11.3 17.2C11 19.4 10.2 21 8.6 22.4H15.4C13.8 21 13 19.4 12.7 17.2C13.4 18.4 14.9 19.2 16.6 19.2C19.2 19.2 21.5 17.2 21.5 14.2C21.5 8.6 12 1.8 12 1.8Z"],
  C: ["M7.5 7a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0 -9 0Z", "M2.6 13.6a4.4 4.4 0 1 0 8.8 0a4.4 4.4 0 1 0 -8.8 0Z",
      "M12.6 13.6a4.4 4.4 0 1 0 8.8 0a4.4 4.4 0 1 0 -8.8 0Z", "M13 11.5h-2c0 4.3-.9 7.6-3.3 10.9h8.6C13.9 19.1 13 15.8 13 11.5ZM12 9.4L8.6 13.8h6.8Z"]
};

// 2–10 klasik simge dizilimi (kart genişliği/yüksekliği oranında)
const PIP_LAYOUTS = {
  2: [[.5, .2], [.5, .8]],
  3: [[.5, .2], [.5, .5], [.5, .8]],
  4: [[.3, .2], [.7, .2], [.3, .8], [.7, .8]],
  5: [[.3, .2], [.7, .2], [.5, .5], [.3, .8], [.7, .8]],
  6: [[.3, .2], [.7, .2], [.3, .5], [.7, .5], [.3, .8], [.7, .8]],
  7: [[.3, .2], [.7, .2], [.5, .35], [.3, .5], [.7, .5], [.3, .8], [.7, .8]],
  8: [[.3, .2], [.7, .2], [.5, .35], [.3, .5], [.7, .5], [.5, .65], [.3, .8], [.7, .8]],
  9: [[.3, .2], [.7, .2], [.3, .4], [.7, .4], [.5, .5], [.3, .6], [.7, .6], [.3, .8], [.7, .8]],
  10: [[.3, .2], [.7, .2], [.5, .3], [.3, .4], [.7, .4], [.3, .6], [.7, .6], [.5, .7], [.3, .8], [.7, .8]]
};

const LABELS = { 11: "J", 12: "Q", 13: "K", 14: "A" };

// Dış simge sütunları büyük köşe rakamına değmesin diye biraz içeride
function pipColumn(x) {
  return x === 0.3 ? 0.33 : x === 0.7 ? 0.67 : x;
}

export function cardInk(suit) {
  return suit === "H" || suit === "D" ? CARD_COLORS.red : CARD_COLORS.black;
}

export function cardLabel(rank) {
  return LABELS[rank] || String(rank);
}

// Simgeyi (x, y) sol üst köşesine, size boyutunda çizer; flip: 180° döndürülmüş
function pip(suit, x, y, size, ink, flip = false) {
  const s = size / 24;
  const rot = flip ? ` rotate(180 12 12)` : "";
  return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${r2(s, 4)})${rot}">${SUIT_PATHS[suit].map(d => `<path d="${d}" fill="${ink}"/>`).join("")}</g>`;
}

function r2(n, digits = 2) {
  return Number(n.toFixed(digits));
}

// ---------------------------------------------------------
// J, Q, K figürleri (viewBox 100×162; üst yarı çizilir, alt yarı döndürülmüş kopyadır)
// ---------------------------------------------------------
const G = CARD_COLORS.gold;
const SK = CARD_COLORS.skin;
const FIGURES = {
  13: `<path d="M11 88.5V73Q11 61 35 57L50 66L65 57Q89 61 89 73V88.5Z" fill="INK"/>
<path d="M27 60L63 88.5H54L22 64Z" fill="${G}"/>
<path d="M35 57L50 66L65 57L61 54L50 61L39 54Z" fill="${G}"/>
<path d="M78.5 24L82 86" stroke="${G}" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="78" cy="20.5" r="3.4" fill="${G}" stroke="INK" stroke-width="0.6"/>
<circle cx="50" cy="41" r="10" fill="${SK}" stroke="INK" stroke-width="0.8"/>
<path d="M45 39.5h3M52 39.5h3" stroke="INK" stroke-width="1.1" stroke-linecap="round"/>
<path d="M40.5 43.5Q42 56 50 58.5Q58 56 59.5 43.5Q55 49.5 50 49.5Q45 49.5 40.5 43.5Z" fill="INK"/>
<path d="M33 31L31 15L40 23L50 11L60 23L69 15L67 31Z" fill="${G}" stroke="INK" stroke-width="0.8" stroke-linejoin="round"/>
<path d="M33 27.5h34v3.5H33Z" fill="INK" opacity="0.85"/>
<circle cx="31" cy="14.5" r="1.8" fill="INK"/><circle cx="50" cy="10.5" r="1.9" fill="INK"/><circle cx="69" cy="14.5" r="1.8" fill="INK"/>`,
  12: `<path d="M12 88.5V75Q12 64 36 60Q50 70 64 60Q88 64 88 75V88.5Z" fill="INK"/>
<path d="M40 61Q50 72 60 61" fill="none" stroke="${G}" stroke-width="1.6"/>
<circle cx="44" cy="66" r="1.2" fill="${G}"/><circle cx="47" cy="68.5" r="1.2" fill="${G}"/><circle cx="50" cy="69.4" r="1.2" fill="${G}"/><circle cx="53" cy="68.5" r="1.2" fill="${G}"/><circle cx="56" cy="66" r="1.2" fill="${G}"/>
<path d="M38 46Q36 28 50 27Q64 28 62 46Q62 56 57 60L57 47Q50 37 43 47L43 60Q38 56 38 46Z" fill="INK"/>
<circle cx="50" cy="44" r="8.6" fill="${SK}" stroke="INK" stroke-width="0.8"/>
<path d="M46 43h2.6M51.4 43h2.6" stroke="INK" stroke-width="1" stroke-linecap="round"/>
<path d="M48 48.2Q50 49.6 52 48.2" fill="none" stroke="INK" stroke-width="0.9" stroke-linecap="round"/>
<path d="M38 31Q39 21 44 26Q50 14 56 26Q61 21 62 31Z" fill="${G}" stroke="INK" stroke-width="0.8" stroke-linejoin="round"/>
<circle cx="50" cy="17.5" r="1.8" fill="INK"/>
<path d="M22 86Q20 60 26 41" fill="none" stroke="${G}" stroke-width="1.3"/>
<circle cx="26" cy="34.6" r="2.7" fill="${G}"/><circle cx="29.4" cy="37.2" r="2.7" fill="${G}"/><circle cx="28.1" cy="41.2" r="2.7" fill="${G}"/><circle cx="23.9" cy="41.2" r="2.7" fill="${G}"/><circle cx="22.6" cy="37.2" r="2.7" fill="${G}"/>
<circle cx="26" cy="38.3" r="1.7" fill="INK"/>`,
  11: `<path d="M12 88.5V75Q12 64 36 60L64 60Q88 64 88 75V88.5Z" fill="INK"/>
<circle cx="50" cy="69" r="1.4" fill="${G}"/><circle cx="50" cy="77" r="1.4" fill="${G}"/><circle cx="50" cy="85" r="1.4" fill="${G}"/>
<path d="M35 61L38.5 56.5L42 61L45.5 56.5L49 61L52.5 56.5L56 61L59.5 56.5L63 61L65 61L65 63H35Z" fill="${G}"/>
<path d="M21 86L24.2 17" stroke="${G}" stroke-width="2" stroke-linecap="round"/>
<path d="M24.2 18Q33 21 32 32Q27 27 23.8 27Z" fill="${G}" stroke="INK" stroke-width="0.5"/>
<path d="M24.2 17L25 9" stroke="${G}" stroke-width="1.4" stroke-linecap="round"/>
<path d="M39 37Q38 47 41.5 53L43.5 44ZM61 37Q62 47 58.5 53L56.5 44Z" fill="INK"/>
<circle cx="50" cy="44" r="9.2" fill="${SK}" stroke="INK" stroke-width="0.8"/>
<path d="M45.8 43h2.6M51.6 43h2.6" stroke="INK" stroke-width="1" stroke-linecap="round"/>
<path d="M48 48.4Q50 49.4 52 48.4" fill="none" stroke="INK" stroke-width="0.9" stroke-linecap="round"/>
<path d="M62 23Q75 7 84 10Q75 14 66 28Z" fill="${G}" stroke="INK" stroke-width="0.6"/>
<path d="M36 35Q36 21 52 20Q66 21 65 31L65 35Z" fill="INK"/>
<path d="M36 31.5h29v3.5H36Z" fill="${G}"/>`
};

// Çerçeve: referans kartlardaki gibi kartın büyük kısmını kaplar;
// köşe harfleri çerçevenin dışındaki dar kenarlarda kalır.
// Çerçeve köşe harflerine yer açacak kadar dar; köşe harfleri çerçevenin solundaki
// boşlukta, sayılı kartlardaki rakamlarla aynı boyutta durur.
const FRAME = { x: 18, y: 13.3, w: 64, h: 113.4 }; // 64/113.4 ≈ 100/177

function faceArt(rank, suit, ink) {
  const half = FIGURES[rank];
  const inner =
    `<rect x="1" y="1" width="98" height="175" rx="3" fill="${CARD_COLORS.panel}" stroke="${G}" stroke-width="1.2"/>` +
    `<rect x="4" y="4" width="92" height="169" rx="2" fill="none" stroke="${G}" stroke-width="0.5"/>` +
    half +
    `<g transform="rotate(180 50 88.5)">${half}</g>` +
    `<path d="M4 88.5H96" stroke="${G}" stroke-width="0.8"/>` +
    pip(suit, 6, 6, 16, ink) +
    pip(suit, 78, 155, 16, ink, true);
  return `<svg x="${FRAME.x}" y="${FRAME.y}" width="${FRAME.w}" height="${FRAME.h}" viewBox="0 0 100 177">${inner.replace(/INK/g, ink)}</svg>`;
}

// Köşe: sayılı kartlarda ve As'ta klasik kartlardaki gibi büyük rakam;
// J/Q/K'de harf neredeyse aynı boyutta, çerçevenin solundaki boşlukta durur.
function cornerIndex(rank, suit, ink) {
  const label = cardLabel(rank);
  if (rank >= 11 && rank <= 13) {
    return `<text x="9.5" y="21" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="19" fill="${ink}">${label}</text>` +
      pip(suit, 4.5, 24.5, 11, ink);
  }
  const ten = rank === 10;
  const text = `<text x="${ten ? 10.5 : 10}" y="21" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${ten ? 18 : 21}"${ten ? ` letter-spacing="-1.4"` : ""} ${LINING} fill="${ink}">${label}</text>`;
  return text + pip(suit, 4.5, 24.5, 11, ink);
}

// Kartın yüzü (arka plan ve kenar CSS'ten gelir)
export function cardFaceSVG(card) {
  const { rank, suit } = card;
  const ink = cardInk(suit);
  const corner = cornerIndex(rank, suit, ink);
  let body = "";

  if (rank <= 10) {
    const size = 17;
    body = PIP_LAYOUTS[rank].map(([x, y]) =>
      pip(suit, pipColumn(x) * W - size / 2, y * H - size / 2, size, ink, y > 0.5)).join("");
  } else if (rank === 14) {
    body = `<circle cx="50" cy="70" r="30.5" fill="none" stroke="${G}" stroke-width="0.9"/>` +
      pip(suit, 29, 49, 42, ink);
  } else {
    body = faceArt(rank, suit, ink);
  }

  return `<svg class="card-art" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">` +
    corner + body + `<g transform="rotate(180 50 70)">${corner}</g></svg>`;
}

// Ceza kartları için küçük kart: ortada değer ve simge
export function miniCardFaceSVG(card) {
  const ink = cardInk(card.suit);
  const ten = card.rank === 10;
  return `<svg class="card-art" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">` +
    `<text x="50" y="66" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${ten ? 42 : 56}"${ten ? ` letter-spacing="-7"` : ""} ${LINING} fill="${ink}">${cardLabel(card.rank)}</text>` +
    pip(card.suit, 29, 76, 42, ink) + `</svg>`;
}

// Bitiş animasyonu için kenarı ve zemini dahil tam kart (resim olarak kullanılır)
export function standaloneCardSVG(card) {
  const face = cardFaceSVG(card).replace(/^<svg class="card-art"/, `<svg x="0" y="0" width="${W}" height="${H}"`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="0 0 ${W} ${H}">` +
    `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="6" fill="${CARD_COLORS.face}" stroke="${CARD_COLORS.edge}" stroke-width="1"/>` +
    face + `</svg>`;
}

// Rakiplerin elindeki yelpaze için yüz: kartlar üst üste bindiğinden değer ve
// simge yalnızca görünen sol şeritte, sol üstte durur.
export function fanCardFaceSVG(card) {
  const ink = cardInk(card.suit);
  const ten = card.rank === 10;
  return `<svg class="card-art" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">` +
    `<text x="17" y="46" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${ten ? 34 : 42}"${ten ? ` letter-spacing="-5"` : ""} ${LINING} fill="${ink}">${cardLabel(card.rank)}</text>` +
    pip(card.suit, 3, 54, 28, ink) + `</svg>`;
}
