// =========================================================
// GERİ ALMA
// Her turun (4 kartlık) ilk kartı atılırken odanın o anki hali undo/<anahtar> altına
// küçük bir kayıt olarak yazılır. Geri alınca oda o kayda döner; sonraki kayıtlar silinir.
// Oynanan el ile bir önceki elin kayıtları tutulur. Biten oyun geri alınamaz
// (sonuç geçmişe yazılmıştır, ikinci kez sayılırdı).
// =========================================================
import { getFirstTrumpHand, getMode } from "./rules.js";
import { state } from "./state.js";
import { resetTrickAnimations } from "./ui/animations.js";
import { showToast } from "./ui/common.js";

// ---------------------------------------------------------
// KAYIT & GERİ DÖNÜŞ (saf fonksiyonlar)
// ---------------------------------------------------------
const pad = n => String(n).padStart(2, "0");
const packCards = cards => (cards || []).map(c => c.id);
const unpackCard = id => {
  const [suit, rank] = id.split("_");
  return { suit, rank: Number(rank), id };
};
const packTrick = trick => (trick || []).map(t => [t.seat, t.card.id]);
const unpackTrick = trick => trick.map(([seat, id]) => ({ seat, card: unpackCard(id) }));
const mapSeats = fn => Object.fromEntries([0, 1, 2, 3].map(seat => [seat, fn(seat)]));

// Anahtarlar alfabetik sırada = zaman sırasında. "x": el, tur ortasında bitirildi (Eli Bitir / Eli Aç)
export function getUndoKey(room, early = false) {
  return `h${pad(room.handNumber)}t${pad(room.trickNumber)}${early ? "x" : ""}`;
}

export const getUndoKeys = room => Object.keys(room.undo || {}).sort();

export function packSnapshot(room) {
  return JSON.stringify({
    handNumber: room.handNumber,
    trickNumber: room.trickNumber,
    turnIndex: room.turnIndex,
    selectorIndex: room.selectorIndex ?? 0,
    currentGame: room.currentGame,
    hands: mapSeats(seat => packCards(room.hands?.[seat])),
    trick: packTrick(room.trick),
    lastTrick: packTrick(room.lastTrick),
    heartBroken: Boolean(room.heartBroken),
    trumpBroken: Boolean(room.trumpBroken),
    handPoints: room.handPoints || [0, 0, 0, 0],
    handPenaltyCards: mapSeats(seat => packCards(room.handPenaltyCards?.[seat])),
    tricksWon: room.tricksWon || [0, 0, 0, 0],
    remainingToPositive: room.remainingToPositive || [0, 0, 0, 0],
    openHands: room.openHands || null,
    boardLength: (room.scoreboard || []).length
  });
}

// Tur başlarken yazılacak alanlar: yeni kayıt + iki elden eski kayıtların silinmesi
export function buildUndoFields(room) {
  const oldest = `h${pad(room.handNumber - 1)}`;
  const fields = { [`undo/${getUndoKey(room)}`]: packSnapshot(room) };
  getUndoKeys(room).filter(key => key < oldest).forEach(key => { fields[`undo/${key}`] = null; });
  return fields;
}

// El erken bitirilirken (transaction içinde) kayıt ekler. 4 kart toplanırken eklenmez:
// o durumda turun başındaki kayıt yeterlidir.
export function addEarlyFinishSnapshot(room) {
  if ((room.trick || []).length >= 4 || room.turnIndex == null) return;
  room.undo = { ...(room.undo || {}), [getUndoKey(room, true)]: packSnapshot(room) };
}

// Geri dönülebilecek yerler: son kayıt ve o elin başı
export function getUndoTargets(room) {
  const keys = getUndoKeys(room);
  if (keys.length === 0 || room.status === "finished" || room.status === "waiting") return null;
  const last = keys.at(-1);
  const handStart = `${last.slice(0, 3)}t01`;
  return { last, handStart: handStart !== last && keys.includes(handStart) ? handStart : null };
}

export function applyUndo(room, key) {
  const snap = JSON.parse(room.undo[key]);
  const { boardLength, ...fields } = snap;
  const kept = getUndoKeys(room).filter(k => k < key);
  return {
    ...room,
    ...fields,
    status: "playing",
    hands: mapSeats(seat => snap.hands[seat].map(unpackCard)),
    trick: unpackTrick(snap.trick),
    lastTrick: snap.lastTrick.length ? unpackTrick(snap.lastTrick) : null,
    handPenaltyCards: mapSeats(seat => snap.handPenaltyCards[seat].map(unpackCard)),
    scoreboard: (room.scoreboard || []).slice(0, boardLength),
    // Ceza ellerine dönülürse koz seçimi, cezalar bitince baştan yapılır
    plannedTrumps: snap.handNumber < getFirstTrumpHand(getMode(room)) ? null : (room.plannedTrumps || null),
    nextHandNo: null,
    summaryUntil: null,
    claim: null,
    undo: kept.length ? Object.fromEntries(kept.map(k => [k, room.undo[k]])) : null
  };
}

// ---------------------------------------------------------
// ARAYÜZ
// ---------------------------------------------------------
let openedFor = null;   // Pencere açıldığındaki son kayıt
let lastNoticeId;       // undefined: henüz hiç oda verisi görülmedi

const closeModal = () => document.getElementById("undo-modal").classList.add("hidden");

export function updateUndoUI(room) {
  const targets = getUndoTargets(room);
  document.getElementById("btn-open-undo").classList.toggle("hidden", !targets);
  // Pencere açıkken oyun ilerlediyse seçenekler eskimiştir
  if (openedFor && targets?.last !== openedFor) {
    openedFor = null;
    closeModal();
  }
}

// Biri geri aldığında her tarayıcıda bir kez: yarım kalan seçim ve animasyonlar temizlenir
export function handleUndoNotice(room) {
  const id = room.undoNotice?.id || null;
  const isNew = lastNoticeId !== undefined && id && id !== lastNoticeId;
  lastNoticeId = id;
  if (!isNew) return;
  state.selectedCardId = null;
  state.premoveCardId = null;
  resetTrickAnimations();
  document.getElementById("scoreboard-modal").classList.add("hidden");
  showToast(`${room.undoNotice.name} geri aldı: ${room.handNumber}. elin ${room.trickNumber}. turu`);
}

function describe(room, key) {
  const snap = JSON.parse(room.undo[key]);
  return `${snap.handNumber}. el (${snap.currentGame?.label || "?"}), ${snap.trickNumber}. tur`;
}

function openUndoModal() {
  const room = state.currentRoomData;
  const targets = room && getUndoTargets(room);
  if (!targets) return;
  openedFor = targets.last;

  const options = document.getElementById("undo-options");
  options.innerHTML = "";
  const addOption = (title, key) => {
    const btn = document.createElement("button");
    btn.className = "option-btn undo-option";
    btn.innerHTML = `<span></span><small></small>`;
    btn.querySelector("span").textContent = title;
    btn.querySelector("small").textContent = `Dönülecek yer: ${describe(room, key)}`;
    btn.onclick = () => confirmUndo(key, targets.last);
    options.appendChild(btn);
  };
  addOption("Son turu geri al", targets.last);
  if (targets.handStart) addOption("Eli baştan oyna (aynı kartlarla)", targets.handStart);
  document.getElementById("undo-modal").classList.remove("hidden");
}

export async function confirmUndo(key, expectedLast) {
  openedFor = null;
  closeModal();
  try {
    // Transaction: iki oyuncu aynı anda geri alırsa yalnızca biri uygulanır
    const result = await state.roomRef.transaction(room => {
      if (!room) return room;
      if (getUndoTargets(room)?.last !== expectedLast || !room.undo[key]) return; // iptal
      return { ...applyUndo(room, key), undoNotice: { id: `${state.mySeatIndex}-${Date.now()}`, name: state.myName } };
    });
    if (!result.committed) showToast("Oyun bu arada değişti, geri alınmadı. Tekrar dene.");
  } catch (err) {
    console.error(err);
    showToast("Geri alınamadı, bağlantını kontrol edip tekrar dene.");
  }
}

export function initUndo() {
  document.getElementById("btn-open-undo").addEventListener("click", openUndoModal);
  document.getElementById("btn-close-undo").addEventListener("click", () => {
    openedFor = null;
    closeModal();
  });
}
