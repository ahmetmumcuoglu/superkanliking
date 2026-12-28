// =========================================================
// OYUN AKIŞI
// Oda durumuna tepki, dağıtım, kart atma, el toplama ve ön hamle.
// =========================================================
import { buildHandFinishFields, computeTrickResult, dealHands, getFirstTrumpHand, getInitialTricksToPositive, findSeatByName, getMode, isTrumpHand, isTrumpPlayed, shuffleSeats, validateCardPlay } from "./rules.js";
import { saveFinishedGame } from "./history.js";
import { state } from "./state.js";
import { buildUndoFields, handleUndoNotice } from "./undo.js";
import { showScreen, showToast } from "./ui/common.js";
import { renderGameUI } from "./ui/table.js";

// Kendi koltuğumun online bayrağını bağlantı kopunca false yapacak şekilde ayarlar
export function watchOnline(seatIndex) {
  if (state.onlineRef) state.onlineRef.onDisconnect().cancel();
  state.onlineRef = state.roomRef.child(`players/${seatIndex}/online`);
  state.onlineRef.onDisconnect().set(false);
}

// Oyun başında koltuklar karıştırıldıysa kendi yeni koltuğuma geçerim
export function syncMySeat(room) {
  const players = room.players || {};
  const current = players[state.mySeatIndex];
  if (current && current.name.toLowerCase() === state.myName.toLowerCase()) return;

  const seat = findSeatByName(players, state.myName);
  if (seat === -1) return;
  state.mySeatIndex = seat;
  state.selectedCardId = null;
  state.premoveCardId = null;
  watchOnline(seat);
  if (!players[seat].online) state.onlineRef.set(true);
}

export async function handleRoomUpdate(room) {
  syncMySeat(room);
  handleUndoNotice(room);
  // El sonu beklerken geri alındıysa bekleyen "sonraki el" zamanlayıcısı iptal edilir
  if (room.status !== "round_summary" && window._roundSummaryTimer) {
    clearTimeout(window._roundSummaryTimer);
    window._roundSummaryTimer = null;
  }
  const players = room.players || {};
  const playerCount = Object.keys(players).length;

  if (room.status === "waiting") {
    showScreen("waiting-screen");
    document.getElementById("display-room-code").textContent = room.code;
    document.getElementById("display-room-mode").textContent = getMode(room).label;

    const slotsEl = document.getElementById("waiting-players");
    slotsEl.innerHTML = "";
    for (let i = 0; i < 4; i++) {
      const p = players[i];
      slotsEl.innerHTML += `<div class="slot-item ${p ? "filled" : ""}">
        ${p ? `${i + 1}. ${p.name}` : `${i + 1}. Koltuk Bekleniyor...`}
      </div>`;
    }

    if (playerCount === 4 && state.mySeatIndex === 0) {
      const hands = dealHands();
      // Oturma düzeni lobiye giriş sırasına göre değil, rastgele belirlenir
      await state.roomRef.transaction(r => {
        if (!r) return r;
        if (r.status !== "waiting" || Object.keys(r.players || {}).length !== 4) return;
        return {
          ...r,
          players: shuffleSeats(r.players),
          status: "draft_penalties",
          selectorIndex: 0,
          hands,
          trick: [],
          lastTrick: null,
          handPoints: [0, 0, 0, 0],
          handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
          tricksWon: [0, 0, 0, 0],
          remainingToPositive: [0, 0, 0, 0]
        };
      });
    }
    return;
  }

  if (room.status === "round_summary") {
    showScreen("game-screen");
    renderGameUI(room);

    if (state.mySeatIndex === 0 && !window._roundSummaryTimer) {
      const remaining = Math.max(0, (room.summaryUntil || Date.now()) - Date.now());
      window._roundSummaryTimer = setTimeout(async () => {
        window._roundSummaryTimer = null;
        const latestSnap = await state.roomRef.once("value");
        const latest = latestSnap.val();
        if (!latest || latest.status !== "round_summary") return;

        const targetHandNo = latest.nextHandNo;
        const firstTrumpHand = getFirstTrumpHand(getMode(latest));

        if (targetHandNo === firstTrumpHand) {
          await state.roomRef.update({
            handNumber: firstTrumpHand,
            status: "draft_trumps",
            selectorIndex: 0,
            nextHandNo: null,
            summaryUntil: null
          });
          return;
        }

        const nextSelector = (latest.selectorIndex + 1) % 4;
        await state.roomRef.update({ nextHandNo: null, summaryUntil: null });
        await dealCardsAndStartSelection(latest, targetHandNo, nextSelector);
      }, remaining);
    }
    return;
  }

  showScreen("game-screen");
  renderGameUI(room);
  tryPlayPremove(room);
  saveFinishedGame(room);
}

export async function dealCardsAndStartSelection(room, handNumber, selectorIndex) {
  state.selectedCardId = null;
  state.premoveCardId = null;
  state.isPlayingCard = false;
  document.getElementById("scoreboard-modal").classList.add("hidden");

  const mode = getMode(room);
  const hands = dealHands();

  if (!isTrumpHand(mode, handNumber)) {
    const planned = (room.plannedPenalties || [])[handNumber - 1];
    await state.roomRef.update({
      status: "playing",
      handNumber,
      selectorIndex: planned.selectorIndex,
      turnIndex: planned.selectorIndex,
      currentGame: {
        type: planned.type,
        label: planned.label,
        selectorIndex: planned.selectorIndex,
        isTrump: false,
        trumpSuit: null
      },
      hands,
      trick: [],
      lastTrick: null,
      trickNumber: 1,
      heartBroken: false,
      trumpBroken: false,
      handPoints: [0, 0, 0, 0],
      handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
      tricksWon: [0, 0, 0, 0],
      remainingToPositive: [0, 0, 0, 0],
      nextHandNo: null,
      summaryUntil: null,
      claim: null,
      openHands: null
    });
    return;
  }

  const firstTrumpHand = getFirstTrumpHand(mode);
  const planned = (room.plannedTrumps || [])[handNumber - firstTrumpHand];
  // "+ için koz" her koz elinin başında puan tablosundan yeniden hesaplanır; el içinde alınan
  // her elle düşer. Böylece elle bitirilen (Eli Bitir) eller de bir sonraki elde doğru yansır.
  const initialRemaining = [0, 1, 2, 3].map(idx => getInitialTricksToPositive(room, idx));

  await state.roomRef.update({
    status: "playing",
    handNumber,
    selectorIndex: planned.selectorIndex,
    turnIndex: planned.selectorIndex,
    currentGame: {
      type: planned.type,
      label: planned.label,
      selectorIndex: planned.selectorIndex,
      isTrump: true,
      trumpSuit: planned.suit
    },
    hands,
    trick: [],
    lastTrick: null,
    trickNumber: 1,
    heartBroken: false,
    trumpBroken: false,
    handPoints: [0, 0, 0, 0],
    handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
    tricksWon: [0, 0, 0, 0],
    remainingToPositive: initialRemaining,
    nextHandNo: null,
    summaryUntil: null,
    claim: null,
    openHands: null
  });
}


const TABLE_CHANGED = "Masa bu arada değişti, kartın elinde kaldı.";

export function handleCardClick(cardId) {
  if (state.isPlayingCard) return;
  const room = state.currentRoomData;
  if (!room) return;

  if (room.status !== "playing") {
    state.selectedCardId = null;
    playCard(cardId);
    return;
  }

  // Sıra bende değilse (veya el toplanıyorsa) kartı ön hamle olarak işaretle
  const trickFull = (room.trick || []).length >= 4;
  if (room.turnIndex !== state.mySeatIndex || trickFull) {
    state.selectedCardId = null;
    state.premoveCardId = state.premoveCardId === cardId ? null : cardId;
    renderGameUI(room);
    return;
  }

  // Sıra bendeyse tek tıkla kartı at
  playCard(cardId);
}

// Alanları yalnızca masa hâlâ `expected` ile aynıysa yazar. Bu arada biri geri aldıysa, el
// manuel bitirildiyse veya kart atıldıysa hiçbir şey yazmaz. "hands/2" gibi yollar desteklenir.
async function commitIfTableUnchanged(expected, fields) {
  const signature = r => JSON.stringify([r.status, r.handNumber, r.trickNumber, r.turnIndex ?? null, r.claim?.status === "pending", (r.trick || []).map(t => t.card.id)]);
  const before = signature(expected);
  const result = await state.roomRef.transaction(room => {
    if (!room) return room;
    if (signature(room) !== before) return; // iptal
    const next = { ...room };
    for (const [path, value] of Object.entries(fields)) {
      const [key, child] = path.split("/");
      next[key] = child ? { ...next[key], [child]: value } : value;
    }
    return next;
  });
  return result.committed;
}

export async function playCard(cardId) {
  if (state.isPlayingCard) return;
  const room = state.currentRoomData;
  if (!room) return;

  const myCards = (room.hands && room.hands[state.mySeatIndex]) || [];
  const card = myCards.find(c => c.id === cardId);
  if (!card) return;

  const error = validateCardPlay(room, state.mySeatIndex, card);
  if (error) {
    showToast(error);
    return;
  }

  state.isPlayingCard = true;
  try {
    const updatedHand = myCards.filter(c => c.id !== cardId);
    const currentTrick = room.trick || [];
    const updatedTrick = [...currentTrick, { seat: state.mySeatIndex, card }];
    const nextHeartBroken = Boolean(room.heartBroken) || card.suit === "H";
    const nextTrumpBroken = Boolean(room.trumpBroken) || isTrumpPlayed(room.currentGame, [{ card }]);

    if (updatedTrick.length < 4) {
      const committed = await commitIfTableUnchanged(room, {
        [`hands/${state.mySeatIndex}`]: updatedHand,
        trick: updatedTrick,
        heartBroken: nextHeartBroken,
        trumpBroken: nextTrumpBroken,
        turnIndex: (state.mySeatIndex + 1) % 4,
        ...buildUndoFields(room, state.mySeatIndex, card)
      });
      if (!committed) showToast(TABLE_CHANGED);
      return;
    }

    await resolveTrick({ ...room, heartBroken: nextHeartBroken, trumpBroken: nextTrumpBroken }, updatedHand, updatedTrick);
  } catch (err) {
    console.error(err);
    showToast("Kart atılamadı, bağlantını kontrol edip tekrar dene.");
  } finally {
    state.isPlayingCard = false;
  }
}

export async function resolveTrick(room, updatedHand, trick) {
  const result = computeTrickResult(room, trick);
  const { winner, handPoints, heartBroken, trumpBroken, remainingToPositive } = result;

  const committed = await commitIfTableUnchanged(room, {
    [`hands/${state.mySeatIndex}`]: updatedHand,
    trick,
    turnIndex: null, // El toplanırken kimse kart atamasın
    heartBroken,
    trumpBroken,
    handPenaltyCards: result.handPenaltyCards,
    tricksWon: result.tricksWon,
    remainingToPositive,
    ...buildUndoFields(room, state.mySeatIndex, trick.at(-1).card)
  });
  if (!committed) return showToast(TABLE_CHANGED);

  setTimeout(() => {
    // El toplanırken geri alındıysa veya manuel bitirildiyse masa değişmiştir, yazılmaz
    const collected = { ...room, trick, turnIndex: null };
    if (result.endsHand) return finishHand(collected, { ...room, heartBroken, remainingToPositive }, handPoints);
    return commitIfTableUnchanged(collected, {
      trick: [],
      lastTrick: trick,
      trickNumber: room.trickNumber + 1,
      turnIndex: winner.seat,
      heartBroken,
      trumpBroken,
      handPoints,
      remainingToPositive
    });
  }, 1100);
}


export async function finishHand(collected, room, rawPoints) {
  state.selectedCardId = null;
  state.premoveCardId = null;
  state.isPlayingCard = false;
  await commitIfTableUnchanged(collected, buildHandFinishFields(room, rawPoints));
}

// Sıra bana geldiyse ön hamle kartını oyna; kural dışıysa iptal et
export function tryPlayPremove(room) {
  if (!state.premoveCardId) return;

  if (room.status !== "playing") {
    state.premoveCardId = null;
    return;
  }

  const myCards = (room.hands && room.hands[state.mySeatIndex]) || [];
  const card = myCards.find(c => c.id === state.premoveCardId);
  if (!card) {
    state.premoveCardId = null;
    return;
  }

  const trick = room.trick || [];
  if (room.turnIndex !== state.mySeatIndex || trick.length >= 4 || state.isPlayingCard) return;

  const cardId = state.premoveCardId;
  state.premoveCardId = null;

  const error = validateCardPlay(room, state.mySeatIndex, card);
  if (error) {
    // Bağlantı bekleniyorsa ön hamleyi koru, sonra tekrar denenir
    if (error.startsWith("Bağlantısı kopan") || error.startsWith("El açma oylaması")) {
      state.premoveCardId = cardId;
      return;
    }
    showToast(`Ön hamle iptal edildi: ${error}`);
    renderGameUI(room);
    return;
  }

  playCard(cardId);
}

