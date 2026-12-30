// =========================================================
// KART HAREKETLERİ
// Dağıtma: kartlar masanın ortasından oyunculara gider.
// Kart atma: kart, atan oyuncunun elinden masadaki yerine kayar.
// Yalnız görüntüdür: oyun beklemez, hareket sürerken de kart atılabilir.
// =========================================================
import { state } from "../state.js";
import { getSeatPosition } from "./common.js";
import { prefersReducedMotion } from "./penalty-effects.js";
import { playSound } from "./sound.js";

const PLAY_MS = 240;     // Atılan kartın masaya kayması
const DEAL_MS = 260;     // Dağıtılan bir kartın yolu
const DEAL_STEP = 28;    // Aynı oyuncunun kartları arasındaki gecikme
const HAND_SIZE = 13;
const DEAL_TOTAL = DEAL_MS + DEAL_STEP * HAND_SIZE;

let seenTrick = null;    // Son çizimdeki masa: { hand, ids }
let arriving = [];       // Bu çizimde masaya gelen kartlar: { pos, from }
let dealKey = null;
let dealtAt = 0;

const handKey = room => `${room.code}|${room.gameNo || 1}|${room.handNumber}`;

// Önceki çizimden bu yana atılan kartlar. İlk çizimde (sayfa yenilendi) hiçbiri yeni sayılmaz.
export function getNewPlays(seen, room) {
  if (!seen || room.status !== "playing") return [];
  const known = seen.hand === handKey(room) ? seen.ids : [];
  return (room.trick || []).filter(t => !known.includes(t.card.id));
}

// Masa yeniden çizilmeden önce: atılan kartın elde durduğu yer ancak şimdi ölçülebilir
export function beforeTableRender(room) {
  const plays = getNewPlays(seenTrick, room);
  seenTrick = { hand: handKey(room), ids: (room.trick || []).map(t => t.card.id) };
  arriving = [];
  if (!plays.length || document.hidden) return;
  playSound("card");
  if (prefersReducedMotion()) return;
  arriving = plays.map(({ seat, card }) => {
    const pos = getSeatPosition(seat);
    const source = document.querySelector(pos === "bottom" ? `#my-hand [data-card-id="${card.id}"]` : `#seat-${pos} .opp-hand`);
    return { pos, from: source?.getBoundingClientRect() };
  }).filter(a => a.from?.width);
}

export function afterTableRender(room) {
  arriving.forEach(flyToTable);
  arriving = [];
  animateDeal(room);
}

const center = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

function flyToTable({ pos, from }) {
  const slot = document.getElementById(`trick-${pos}`);
  const card = slot?.querySelector(".card");
  if (!card || slot.classList.contains("slam-pending")) return; // K♥'in kendi inişi var
  const to = card.getBoundingClientRect();
  // Orta alan taşan kartları kestiği için yolda bir kopyası görünür
  const clone = card.cloneNode(true);
  clone.classList.add("flying-card");
  Object.assign(clone.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
  document.body.appendChild(clone);
  slot.classList.add("arriving");
  slot.flight = clone;

  const a = center(from), b = center(to);
  // Rakip eli birden çok kart genişliğinde: kart boyu elin kısa kenarından bulunur
  const scale = pos === "bottom" ? from.width / to.width : Math.min(1, Math.min(from.width, from.height) / to.height);
  clone.animate([
    { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${scale})` },
    { transform: "none" }
  ], { duration: PLAY_MS, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)", fill: "forwards" });
  setTimeout(() => {
    clone.remove();
    if (slot.flight === clone) slot.classList.remove("arriving"); // bu arada yeni kart geldiyse o sürdürür
  }, PLAY_MS);
}

function animateDeal(room) {
  const mine = room.hands?.[state.mySeatIndex] || [];
  if (mine.length === HAND_SIZE) {
    const key = `${handKey(room)}|${mine.map(c => c.id)}`;
    if (key !== dealKey) {
      dealKey = key;
      dealtAt = document.hidden || prefersReducedMotion() ? 0 : Date.now();
    }
  }
  const elapsed = Date.now() - dealtAt;
  const felt = document.querySelector(".center-felt");
  if (elapsed >= DEAL_TOTAL || !felt) return;

  const start = center(felt.getBoundingClientRect());
  const myHand = document.getElementById("my-hand");
  // Elim taşan kartları keser; dağıtım boyunca ortadan gelen kartlar görünsün
  myHand.classList.add("dealing");
  setTimeout(() => {
    if (Date.now() - dealtAt >= DEAL_TOTAL) myHand.classList.remove("dealing");
  }, DEAL_TOTAL - elapsed + 20);

  const groups = [
    [...document.querySelectorAll("#seat-left .opp-slot")],
    [...document.querySelectorAll("#seat-top .opp-slot")],
    [...document.querySelectorAll("#seat-right .opp-slot")],
    [...myHand.querySelectorAll(".card")]
  ];
  // Önce hepsi ölçülür, sonra oynatılır
  const moves = groups.flatMap((cards, g) => cards.map((el, i) => {
    const at = center(el.getBoundingClientRect());
    return { el, x: start.x - at.x, y: start.y - at.y, delay: i * DEAL_STEP + g * 7 };
  }));
  moves.forEach(({ el, x, y, delay }) => {
    // translate/scale, kartın kendi transform'unu (dönüş, öne çıkma) bozmaz
    const anim = el.animate([
      { translate: `${x}px ${y}px`, scale: "0.7", opacity: 0 },
      { opacity: 1, offset: 0.25 },
      { translate: "0 0", scale: "1", opacity: 1 }
    ], { duration: DEAL_MS, delay, easing: "ease-out", fill: "backwards" });
    anim.currentTime = elapsed; // yeniden çizimde kaldığı yerden sürer
  });
}
