// =========================================================
// OYUN MASASI ÇİZİMİ
// Masa, oyuncu kutuları, kalan cezalar, sıralı oyun listesi ve durum şeridi.
// =========================================================
import { updateClaimUI } from "../claim.js";
import { openDraftPenaltyModal, openDraftTrumpModal } from "../draft.js";
import { handleCardClick } from "../game.js";
import { updateManualFinishUI } from "../manual-finish.js";
import { RANK_LABELS, SUIT_SYMBOLS, getFirstTrumpHand, getGameRules, getMode, getPlayableCardIds, getRemainingPenaltyCards, getTotalHands, isTrumpHand } from "../rules.js";
import { state } from "../state.js";
import { flyingPenaltyIds, flyingTrick, trackCompletedTrick } from "./animations.js";
import { getSeatMap, renderCardHTML } from "./common.js";
import { renderGameSchedule } from "./schedule.js";
import { isHandOpen, renderOpponentHand } from "./hand-fan.js";
import { updateLastTrickWidget } from "./last-trick.js";
import { renderScoreboard } from "./scoreboard.js";
import { maybePlayWinAnimation } from "./win-animation.js";

export function renderSeatExtras(room, seatIdx) {
  const game = room.currentGame;
  if (!game) return "";

  let html = "";

  const rules = getGameRules(game) || {};

  if (rules.showTricksWon) {
    const count = room.tricksWon?.[seatIdx] ?? 0;
    html += `<div><span class="tricks-pill">Alınan El: ${count}</span></div>`;
  }

  if (game.isTrump && getMode(room).showPositiveTarget) {
    const rem = room.remainingToPositive?.[seatIdx] ?? 0;
    if (rem > 0) {
      html += `<div><span class="plus-target-pill">+ İçin Koz: ${rem}</span></div>`;
    } else {
      html += `<div><span class="plus-target-pill done">+ Puanda</span></div>`;
    }
  }

  return html;
}

// Oyuncunun kartlarının hemen önündeki alan: ceza oyunlarında aldığı ceza kartları (açık),
// koz oyunlarında aldığı eller (4 kartlık desteler, sırayla düz/yatay, sayılabilir şekilde)
export function renderTakenPile(room, seatIdx) {
  const game = room.currentGame;
  const rules = getGameRules(game) || {};
  let content = "";
  let kind = "";

  if (room.status === "playing" || room.status === "round_summary") {
    if (game?.isTrump) {
      // Kartları bu oyuncuya doğru uçan el, uçuş bitene kadar destede gösterilmez
      const flying = flyingTrick.seat === seatIdx ? 1 : 0;
      const count = Math.max(0, (room.tricksWon?.[seatIdx] ?? 0) - flying);
      kind = "tricks";
      content = Array.from({ length: count }, (_, k) =>
        `<div class="trick-stack ${k % 2 ? "cross" : ""}" style="--k:${k}"></div>`).join("");
      return `<div class="taken-pile taken-tricks" style="--n:${count}" role="img" aria-label="Alınan el: ${count}">${content}</div>`;
    }
    if (rules.trackPenaltyCards) {
      // Oyuncuya doğru uçmakta olan kartlar, animasyon bitene kadar gösterilmez
      const cards = (room.handPenaltyCards?.[seatIdx] || []).filter(c => !flyingPenaltyIds.has(c.id));
      kind = "penalties";
      content = cards.map(c => renderCardHTML(c, false, false, false, "pile-card")).join("");
    }
  }
  return `<div class="taken-pile ${kind ? `taken-${kind}` : ""}">${content}</div>`;
}

export function renderRemainingPenaltiesBar(room) {
  const rules = getGameRules(room.currentGame);
  if (!rules || !rules.trackPenaltyCards) {
    return "";
  }

  const remCards = getRemainingPenaltyCards(room);

  return `
    <div class="remaining-penalties-bar">
      <span><strong>${rules.remainingTitle} (${remCards.length}):</strong></span>
      ${remCards.length === 0
        ? `<span style="color:#86efac;">Tümü oynandı</span>`
        : remCards.map(c => {
            const isRed = c.suit === "H" || c.suit === "D";
            const rLabel = RANK_LABELS[c.rank] || c.rank;
            const sSymbol = SUIT_SYMBOLS[c.suit];
            return `<span class="corner-badge ${isRed ? "red" : "black"}">${rLabel}${sSymbol}</span>`;
          }).join("")
      }
    </div>
  `;
}


export function renderGameUI(room) {
  const players = room.players || {};

  document.getElementById("hud-room-code").textContent = room.code;
  const mode = getMode(room);
  const totalHands = getTotalHands(mode);
  document.getElementById("hud-mode").textContent = mode.label;
  document.getElementById("hud-hand-no").textContent = `${Math.min(room.handNumber, totalHands)}/${totalHands}`;

  renderGameSchedule(room);

  const seatMap = getSeatMap();
  const completedTrickFaded = trackCompletedTrick(room);

  // Sırası gelen oyuncu: oyunda kart atacak olan, seçim aşamasında seçimi yapacak olan
  const isDrafting = room.status === "draft_penalties" || room.status === "draft_trumps";
  const activeSeat = room.status === "playing" ? room.turnIndex
    : isDrafting ? Number(room.selectorIndex ?? 0) : null;

  // Rakipler: ters kartlar masada; kartların hemen önünde aldıkları kartlar, isim kutusu
  // ise bunun yanında saat yönünde kaydırılmış (kuzey → doğuya, batı → kuzeye, doğu → güneye)
  ["top", "left", "right"].forEach(pos => {
    const sIdx = seatMap[pos];
    const p = players[sIdx];
    const isTurn = activeSeat === sIdx;
    document.getElementById(`seat-${pos}`).innerHTML = `
      ${renderOpponentHand(room, sIdx, pos)}
      <div class="seat-front seat-front-${pos}">
        ${renderTakenPile(room, sIdx)}
        <div class="player-badge ${isTurn ? "turn" : ""} ${!p?.online ? "offline" : ""}">
          <div><strong>${p?.name || "?"}</strong> ${!p?.online ? "(Koptu)" : ""}</div>
          ${isHandOpen(room, sIdx) ? `<div class="open-hand-label">Açık El</div>` : ""}
          ${renderSeatExtras(room, sIdx)}
        </div>
      </div>
    `;
  });

  // Ben: aldığım kartlar elimin hemen önünde ortada, isim kutum batıya kaydırılmış
  const me = players[state.mySeatIndex];
  const isMyTurn = room.status === "playing" && room.turnIndex === state.mySeatIndex;
  if (!isMyTurn) state.selectedCardId = null;
  document.getElementById("seat-bottom").innerHTML = `
    <div class="seat-front seat-front-bottom">
      ${renderTakenPile(room, state.mySeatIndex)}
      <div class="player-badge ${activeSeat === state.mySeatIndex ? "turn my-turn-pulse" : ""}">
        <strong>${me?.name || "Sen"} (Sen)</strong>
        ${renderSeatExtras(room, state.mySeatIndex)}
      </div>
    </div>
  `;

  // Masa boşsa (yeni el başlamadıysa) son biten el, ilk kart atılana kadar ortada kalır
  const currentTrick = room.trick || [];
  const showingLastTrick = currentTrick.length === 0 &&
    room.status === "playing" && Array.isArray(room.lastTrick);
  const shownTrick = showingLastTrick ? room.lastTrick : currentTrick;
  // Biten el (4 kart tamamlandı veya ortada bekleyen son el) yarı şeffaf gösterilir
  const fadeTrick = showingLastTrick || (currentTrick.length >= 4 && completedTrickFaded);

  ["top", "left", "right", "bottom"].forEach(pos => {
    const sIdx = seatMap[pos];
    const played = shownTrick.find(t => t.seat === sIdx);
    const slot = document.getElementById(`trick-${pos}`);
    slot.innerHTML = played ? renderCardHTML(played.card, false) : "";
    slot.classList.toggle("finished", Boolean(played) && fadeTrick);
  });

  const tableAreaEl = document.querySelector(".table-area");
  const middleRowEl = document.querySelector(".middle-row");
  const centerFeltEl = document.querySelector(".center-felt");

  if (tableAreaEl) {
    tableAreaEl.querySelectorAll(".active-game-box, .remaining-penalties-bar").forEach(el => el.remove());
    const remHtml = renderRemainingPenaltiesBar(room);
    if (remHtml) {
      tableAreaEl.insertAdjacentHTML("beforeend", remHtml);
    }
  }

  if (middleRowEl && centerFeltEl) {
    let groupEl = middleRowEl.querySelector(".middle-center-group");
    if (!groupEl) {
      groupEl = document.createElement("div");
      groupEl.className = "middle-center-group";
      centerFeltEl.parentNode.insertBefore(groupEl, centerFeltEl);
      groupEl.appendChild(centerFeltEl);
    }
  }

  const myHandEl = document.getElementById("my-hand");
  const myCards = (room.hands && room.hands[state.mySeatIndex]) || [];
  if (state.selectedCardId && !myCards.some(c => c.id === state.selectedCardId)) {
    state.selectedCardId = null;
  }
  if (state.premoveCardId && !myCards.some(c => c.id === state.premoveCardId)) {
    state.premoveCardId = null;
  }
  // Kartlar suitlere göre gruplanır; masada atılan kart varsa kurala uyan kartlar öne çıkar
  const playableIds = getPlayableCardIds(room, state.mySeatIndex, state.cardAssist);
  myHandEl.classList.toggle("has-playable", Boolean(playableIds));
  myHandEl.innerHTML = myCards
    .map((c, i) => {
      const classes = [];
      if (i > 0 && myCards[i - 1].suit !== c.suit) classes.push("suit-start");
      if (playableIds) classes.push(playableIds.has(c.id) ? "playable" : "unplayable");
      return renderCardHTML(c, true, c.id === state.selectedCardId, c.id === state.premoveCardId, classes.join(" "));
    })
    .join("");
  myHandEl.querySelectorAll(".card").forEach(el => {
    el.addEventListener("click", () => handleCardClick(el.dataset.cardId));
  });

  updateModals(room);
  updateManualFinishUI(room);
  updateClaimUI(room);
  updateLastTrickWidget(room);
}

export function updateModals(room) {
  const modal = document.getElementById("selection-modal");
  const scoreboardModal = document.getElementById("scoreboard-modal");

  if (room.status === "round_summary") {
    modal.classList.add("hidden");
    // Koz ellerinin sonunda puan tablosu otomatik açılmaz (istenirse butondan açılabilir)
    if (room.currentGame?.isTrump) {
      return;
    }
    renderScoreboard(room);
    scoreboardModal.classList.remove("hidden");
    return;
  }

  if (room.status === "finished") {
    modal.classList.add("hidden");
    scoreboardModal.classList.remove("hidden");
    renderScoreboard(room);
    maybePlayWinAnimation(room); // Puan tablosunun üstünde; dokununca kapanır
    return;
  }

  if (room.status === "draft_penalties") {
    const selIdx = Number(room.selectorIndex ?? 0);
    if (selIdx === Number(state.mySeatIndex)) {
      openDraftPenaltyModal(room);
    } else {
      modal.classList.add("hidden");
    }
    return;
  }

  if (room.status === "draft_trumps") {
    const selIdx = Number(room.selectorIndex ?? 0);
    if (selIdx === Number(state.mySeatIndex)) {
      openDraftTrumpModal(room);
    } else {
      modal.classList.add("hidden");
    }
    return;
  }

  modal.classList.add("hidden");
}
