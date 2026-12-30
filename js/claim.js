// KOZ ELLERİNDE ELİ AÇMA (kalan tüm elleri alacağını iddia etme)
// =========================================================
import { TRICKS_PER_HAND, buildHandFinishFields, getMode, sortHand } from "./rules.js";
import { state } from "./state.js";
import { addEarlyFinishSnapshot } from "./undo.js";
import { renderCardHTML, showToast } from "./ui/common.js";

let lastClaimNoticeId = null; // Reddedilme bildirimini bir kez göstermek için

export function getTricksPlayed(room) {
  return (room.tricksWon || [0, 0, 0, 0]).reduce((a, b) => a + (b || 0), 0);
}

// El açılabilir mi: koz eli, kart atma aşaması, masa boş (el arası), bekleyen oylama yok
export function canClaim(room) {
  return room.status === "playing" &&
    room.currentGame?.isTrump &&
    (room.trick || []).length === 0 &&
    room.turnIndex != null &&
    room.claim?.status !== "pending" &&
    getTricksPlayed(room) < TRICKS_PER_HAND &&
    ((room.hands && room.hands[state.mySeatIndex]) || []).length > 0;
}

export function updateClaimUI(room) {
  const btn = document.getElementById("btn-open-claim");
  btn.classList.toggle("hidden", !canClaim(room));

  const confirmModal = document.getElementById("claim-confirm-modal");
  if (!confirmModal.classList.contains("hidden") && !canClaim(room)) {
    confirmModal.classList.add("hidden");
  }

  const panel = document.getElementById("claim-panel");
  const claim = room.claim;
  const players = room.players || {};

  // Reddedilme bildirimi (herkese bir kez)
  if (claim?.status === "rejected" && claim.id !== lastClaimNoticeId) {
    lastClaimNoticeId = claim.id;
    const rejecters = Object.entries(claim.votes || {})
      .filter(([, v]) => v === false).map(([s]) => players[s]?.name || "?");
    const isMine = claim.seat === state.mySeatIndex;
    const who = players[claim.seat]?.name || "?";
    if (claim.cancelled) {
      showToast(isMine ? "El açmaktan vazgeçtin, elin açık olarak oynanmaya devam ediyor."
                       : `${who} el açmaktan vazgeçti, eli açık olarak oynanmaya devam ediyor.`);
    } else {
      showToast(isMine
        ? `El açma iddian reddedildi (Red: ${rejecters.join(", ")}). Elin açık olarak oynanmaya devam ediyor.`
        : `${who} adlı oyuncunun el açma iddiası reddedildi (Red: ${rejecters.join(", ")}). Eli açık olarak oynanmaya devam ediyor.`);
    }
  }

  if (room.status !== "playing" || claim?.status !== "pending") {
    panel.classList.add("hidden");
    return;
  }

  const mode = getMode(room);
  const trumpPts = mode.points.trump;
  const remaining = TRICKS_PER_HAND - getTricksPlayed(room);
  const claimerName = players[claim.seat]?.name || "?";
  const others = [0, 1, 2, 3].filter(s => s !== claim.seat);
  const votes = claim.votes || {};
  const voteStatus = others.map(s => {
    const v = votes[s];
    const label = v === true ? "✔ Kabul" : v === false ? "✖ Red" : "… Bekleniyor";
    return `<span class="claim-vote ${v === true ? "yes" : v === false ? "no" : ""}">${players[s]?.name || "?"}: ${label}</span>`;
  }).join("");

  const claimerCards = sortHand(room.hands?.[claim.seat] || []);
  const isClaimer = claim.seat === state.mySeatIndex;
  const myVote = votes[state.mySeatIndex];

  let actions = "";
  if (isClaimer) {
    actions = `<button class="btn small" data-claim-action="cancel">Vazgeç</button>`;
  } else if (myVote === undefined) {
    actions = `
      <button class="btn small claim-accept" data-claim-action="accept">Kabul</button>
      <button class="btn small danger" data-claim-action="reject">Red</button>`;
  }

  panel.innerHTML = `
    <div class="claim-title">${isClaimer ? "Elini açtın" : `${claimerName} elini açtı`}</div>
    <div class="claim-desc">
      ${isClaimer
        ? `Kalan <strong>${remaining}</strong> elin hepsini alacağını iddia ettin. Diğer oyuncuların oyu bekleniyor.`
        : `<strong>${claimerName}</strong> kalan <strong>${remaining}</strong> elin hepsini alacağını iddia ediyor. Kartları aşağıda.`}
      Herkes kabul ederse el biter ve kalan elin puanı (<strong>${remaining} × ${trumpPts} = ${remaining * trumpPts}</strong>)
      ${isClaimer ? "sana" : "el açan oyuncuya"} yazılır${room.currentGame.selectorIndex === claim.seat && mode.selectorMultiplier > 1 ? `, seçen oyuncu olduğu için ${mode.selectorMultiplier}x` : ""}.
      Biri reddederse el, açık kartlarla oynanmaya devam eder.
    </div>
    <div class="claim-cards">${claimerCards.map(c => renderCardHTML(c, false)).join("")}</div>
    <div class="claim-votes">${voteStatus}</div>
    ${actions ? `<div class="claim-actions">${actions}</div>` : ""}
  `;
  panel.querySelectorAll("[data-claim-action]").forEach(b => {
    b.addEventListener("click", () => {
      const action = b.dataset.claimAction;
      if (action === "cancel") cancelClaim();
      else voteClaim(action === "accept");
    });
  });
  panel.classList.remove("hidden");
}

export async function startClaim() {
  document.getElementById("claim-confirm-modal").classList.add("hidden");
  const expectedHandNo = state.currentRoomData?.handNumber;
  try {
    const result = await state.roomRef.transaction(room => {
      if (!room) return room;
      if (room.handNumber !== expectedHandNo || room.status !== "playing" || !room.currentGame?.isTrump ||
          (room.trick || []).length > 0 || room.turnIndex == null || room.claim?.status === "pending") {
        return; // iptal
      }
      room.claim = {
        id: `${room.handNumber}-${Date.now()}`,
        seat: state.mySeatIndex,
        status: "pending",
        tricksPlayed: getTricksPlayed(room),
        votes: {}
      };
      room.openHands = { ...(room.openHands || {}), [state.mySeatIndex]: true };
      return room;
    });
    if (!result.committed) showToast("Şu an el açılamıyor, el arasında tekrar dene.");
  } catch (err) {
    console.error(err);
    showToast("El açılamadı, bağlantını kontrol et.");
  }
}

export async function voteClaim(accept) {
  const claimId = state.currentRoomData?.claim?.id;
  try {
    await state.roomRef.transaction(room => {
      if (!room) return room;
      const claim = room.claim;
      if (!claim || claim.id !== claimId || claim.status !== "pending" || room.status !== "playing") return;
      if (claim.seat === state.mySeatIndex) return;

      claim.votes = { ...(claim.votes || {}), [state.mySeatIndex]: accept };

      if (!accept) {
        claim.status = "rejected";
        room.handBluffs = [...(room.handBluffs || []), claim.seat];
        return room;
      }

      const others = [0, 1, 2, 3].filter(s => s !== claim.seat);
      if (!others.every(s => claim.votes[s] === true)) return room;

      // Herkes kabul etti: kalan tüm eller el açana yazılır ve el biter
      addEarlyFinishSnapshot(room);
      const mode = getMode(room);
      const remaining = TRICKS_PER_HAND - getTricksPlayed(room);
      const game = room.currentGame;
      const handPoints = [...(room.handPoints || [0, 0, 0, 0])];
      handPoints[claim.seat] += remaining * mode.points.trump;

      const tricksWon = [...(room.tricksWon || [0, 0, 0, 0])];
      tricksWon[claim.seat] += remaining;

      const remainingToPositive = [...(room.remainingToPositive || [0, 0, 0, 0])];
      const perTrick = claim.seat === game.selectorIndex ? mode.selectorMultiplier : 1;
      remainingToPositive[claim.seat] = Math.max(0, (remainingToPositive[claim.seat] || 0) - perTrick * remaining);

      Object.assign(room, {
        handPoints,
        tricksWon,
        remainingToPositive,
        turnIndex: null
      }, buildHandFinishFields(room, handPoints, { claimedBy: claim.seat }));
      return room;
    });
  } catch (err) {
    console.error(err);
    showToast("Oy gönderilemedi, bağlantını kontrol et.");
  }
}

export async function cancelClaim() {
  const claimId = state.currentRoomData?.claim?.id;
  try {
    await state.roomRef.transaction(room => {
      if (!room) return room;
      const claim = room.claim;
      if (!claim || claim.id !== claimId || claim.status !== "pending" || claim.seat !== state.mySeatIndex) return;
      claim.status = "rejected";
      claim.cancelled = true;
      return room;
    });
  } catch (err) {
    console.error(err);
    showToast("İşlem yapılamadı, bağlantını kontrol et.");
  }
}


// El açma butonlarını bağlar
export function initClaim() {
  document.getElementById("btn-open-claim").addEventListener("click", () => {
    const room = state.currentRoomData;
    if (!room || !canClaim(room)) return;
    const remaining = TRICKS_PER_HAND - getTricksPlayed(room);
    const trumpPts = getMode(room).points.trump;
    document.getElementById("claim-confirm-desc").innerHTML =
      `Kalan <strong>${remaining}</strong> elin hepsini senin alacağını iddia ediyorsun. ` +
      `Elin diğer oyunculara açılacak. Herkes kabul ederse el biter ve ${remaining * trumpPts} puan sana yazılır. ` +
      `Biri reddederse elin açık olarak oynamaya devam edersin.`;
    document.getElementById("claim-confirm-modal").classList.remove("hidden");
  });
  document.getElementById("btn-cancel-claim").addEventListener("click", () => {
    document.getElementById("claim-confirm-modal").classList.add("hidden");
  });
  document.getElementById("btn-confirm-claim").addEventListener("click", startClaim);
}
