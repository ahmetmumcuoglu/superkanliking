// =========================================================
// GERİ ALMA
// "Geri Al"a basan oyuncu, attığı son karttan hemen öncesine döner: kendi kartı ve ondan
// sonra atılan tüm kartlar ellere geri gelir, sıra yine ona geçer. Yeniden basınca bir
// önceki kartına döner. Oynanan el ile bir önceki el geri alınabilir.
//
// Kayıtlar undo/ altında, alfabetik sırası zaman sırası olan anahtarlarla tutulur:
//   h03t05    3. elin 5. turu başlarken odanın hali
//   h03t05p0  o turda atılan ilk kart, "koltuk:kart" (p1, p2, p3 sonrakiler)
//   h03t05x   el tur ortasında bitirildi (Eli Bitir / Eli Aç): bitmeden önceki hal
// Biten oyun geri alınamaz (sonuç geçmişe yazılmıştır, ikinci kez sayılırdı).
// =========================================================
import { getFirstTrumpHand, getMode, isHeart, isTrumpPlayed } from "./rules.js";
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

const getTurnKey = room => `h${pad(room.handNumber)}t${pad(room.trickNumber)}`;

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
    handLog: room.handLog || null,
    handCards: room.handCards || null,
    handBluffs: room.handBluffs || null,
    boardLength: (room.scoreboard || []).length
  });
}

// Kart atılırken yazılacak alanlar: atılan kart; turun ilk kartıysa turun başı da yazılır
// ve iki elden eski kayıtlar silinir
export function buildUndoFields(room, seat, card) {
  const turnKey = getTurnKey(room);
  const position = (room.trick || []).length;
  const fields = { [`undo/${turnKey}p${position}`]: `${seat}:${card.id}` };
  if (position === 0) {
    fields[`undo/${turnKey}`] = packSnapshot(room);
    const oldest = `h${pad(room.handNumber - 1)}`;
    getUndoKeys(room).filter(key => key < oldest).forEach(key => { fields[`undo/${key}`] = null; });
  }
  return fields;
}

// El erken bitirilirken (transaction içinde) kayıt ekler. 4 kart toplanırken eklenmez:
// o durumda kart kayıtları yeterlidir.
export function addEarlyFinishSnapshot(room) {
  if ((room.trick || []).length >= 4 || room.turnIndex == null) return;
  room.undo = { ...(room.undo || {}), [`${getTurnKey(room)}x`]: packSnapshot(room) };
}

// Bu oyuncu basarsa geri alınacak kayıt: son kartı veya ondan sonra erken bitirilen el
export function getUndoTarget(room, seat) {
  if (room.status === "finished" || room.status === "waiting") return null;
  return getUndoKeys(room).reverse().find(key => {
    if (key.endsWith("x")) return true;
    if (key.length === 6 || Number(room.undo[key].split(":")[0]) !== seat) return false;
    // Turun başı ve önceki kartları eksikse (tur eski sürümle başladıysa) dönülemez
    const turnKey = key.slice(0, 6);
    const earlier = Array.from({ length: Number(key.slice(7)) }, (_, i) => `${turnKey}p${i}`);
    return [turnKey, ...earlier].every(k => room.undo[k]);
  }) || null;
}

// Kaydın odası: tur başı + o turda bu karttan önce atılan kartlar
function restoreSnapshot(room, key) {
  if (key.endsWith("x")) return JSON.parse(room.undo[key]);
  const turnKey = key.slice(0, 6);
  const snap = JSON.parse(room.undo[turnKey]);
  for (let i = 0; i < Number(key.slice(7)); i++) {
    const [seat, id] = room.undo[`${turnKey}p${i}`].split(":");
    const card = unpackCard(id);
    snap.hands[seat] = snap.hands[seat].filter(c => c !== id);
    snap.trick.push([Number(seat), id]);
    snap.heartBroken = snap.heartBroken || isHeart(card);
    snap.trumpBroken = snap.trumpBroken || isTrumpPlayed(snap.currentGame, [{ card }]);
  }
  snap.turnIndex = Number(room.undo[key].split(":")[0]);
  return snap;
}

export function applyUndo(room, key) {
  const snap = restoreSnapshot(room, key);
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
    handLog: snap.handLog || null,
    handCards: snap.handCards || null,
    handBluffs: snap.handBluffs || null,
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
const COOLDOWN_MS = 800; // Çift dokunuş iki kart birden geri almasın
let lastNoticeId;        // undefined: henüz hiç oda verisi görülmedi

export function updateUndoUI(room) {
  document.getElementById("btn-undo").classList.toggle("hidden", !getUndoTarget(room, state.mySeatIndex));
}

// Biri geri aldığında her tarayıcıda bir kez: yarım kalan seçim ve animasyonlar temizlenir
export function handleUndoNotice(room) {
  const notice = room.undoNotice;
  const id = notice?.id || null;
  const isNew = lastNoticeId !== undefined && id && id !== lastNoticeId;
  lastNoticeId = id;
  if (!isNew) return;
  state.selectedCardId = null;
  state.premoveCardId = null;
  resetTrickAnimations();
  document.getElementById("scoreboard-modal").classList.add("hidden");
  showToast(notice.early ? `${notice.name} elin bitirilmesini geri aldı.` : `${notice.name} kartını geri aldı, yeniden atacak.`);
}

export async function undoMyLastCard() {
  const seat = state.mySeatIndex;
  const target = state.currentRoomData && getUndoTarget(state.currentRoomData, seat);
  if (!target) return;
  try {
    // Transaction: bu arada başkası kart attıysa o kart da geri alınır; hedef değiştiyse
    // (örn. başka biri de geri aldıysa) hiçbir şey yapılmaz
    const result = await state.roomRef.transaction(room => {
      if (!room) return room;
      if (getUndoTarget(room, seat) !== target) return; // iptal
      return {
        ...applyUndo(room, target),
        undoNotice: { id: `${seat}-${Date.now()}`, name: state.myName, early: target.endsWith("x") }
      };
    });
    if (!result.committed) showToast("Oyun bu arada değişti, geri alınmadı. Tekrar dene.");
  } catch (err) {
    console.error(err);
    showToast("Geri alınamadı, bağlantını kontrol edip tekrar dene.");
  }
}

export function initUndo() {
  const btn = document.getElementById("btn-undo");
  btn.addEventListener("click", () => {
    btn.disabled = true;
    setTimeout(() => { btn.disabled = false; }, COOLDOWN_MS);
    undoMyLastCard();
  });
}
