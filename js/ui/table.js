// =========================================================
// OYUN MASASI ÇİZİMİ
// Masa, oyuncu kutuları, kalan cezalar, sıralı oyun listesi ve durum şeridi.
// =========================================================
import { updateClaimUI } from "../claim.js";
import { openDraftPenaltyModal, openDraftTrumpModal } from "../draft.js";
import { handleCardClick } from "../game.js";
import { updateManualFinishUI } from "../manual-finish.js";
import { RANK_LABELS, SUIT_SYMBOLS, getFirstTrumpHand, getGameRules, getMode, getRemainingPenaltyCards, getTotalHands, isTrumpHand, sortHand } from "../rules.js";
import { state } from "../state.js";
import { flyingPenaltyIds, trackCompletedTrick } from "./animations.js";
import { getSeatMap, renderCardHTML, renderMiniCardHTML } from "./common.js";
import { updateLastTrickWidget } from "./last-trick.js";
import { renderScoreboard } from "./scoreboard.js";
import { maybePlayWinAnimation } from "./win-animation.js";

export function renderSeatExtras(room, seatIdx) {
  const game = room.currentGame;
  if (!game) return "";

  let html = "";

  // El açan oyuncunun kartları diğer oyunculara açık gösterilir
  if (room.openHands?.[seatIdx] && seatIdx !== state.mySeatIndex && room.status === "playing") {
    const openCards = sortHand(room.hands?.[seatIdx] || []);
    if (openCards.length > 0) {
      html += `<div class="open-hand-label">Açık El</div>
        <div class="penalty-cards open-hand-cards">${openCards.map(renderMiniCardHTML).join("")}</div>`;
    }
  }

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

  if (rules.trackPenaltyCards) {
    // Oyuncuya doğru uçmakta olan kartlar, animasyon bitene kadar gösterilmez
    const cards = (room.handPenaltyCards?.[seatIdx] || []).filter(c => !flyingPenaltyIds.has(c.id));
    if (cards.length > 0) {
      html += `<div class="penalty-cards">${cards.map(renderMiniCardHTML).join("")}</div>`;
    }
  }

  return html;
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

  const activeGameText = room.currentGame
    ? `${room.currentGame.label} (${players[room.currentGame.selectorIndex]?.name || ""})`
    : "Seçim Aşaması";
  document.getElementById("hud-current-game").textContent = activeGameText;

  renderSequenceTracker(room);

  const seatMap = getSeatMap();
  const completedTrickFaded = trackCompletedTrick(room);

  ["top", "left", "right"].forEach(pos => {
    const sIdx = seatMap[pos];
    const p = players[sIdx];
    const isTurn = room.status === "playing" && room.turnIndex === sIdx;
    document.getElementById(`seat-${pos}`).innerHTML = `
      <div class="player-badge ${isTurn ? "turn" : ""} ${!p?.online ? "offline" : ""}">
        <div><strong>${p?.name || "?"}</strong> ${!p?.online ? "(Koptu)" : ""}</div>
        ${renderSeatExtras(room, sIdx)}
      </div>
    `;
  });

  const me = players[state.mySeatIndex];
  const isMyTurn = room.status === "playing" && room.turnIndex === state.mySeatIndex;
  if (!isMyTurn) state.selectedCardId = null;
  document.getElementById("seat-bottom").innerHTML = `
    <div class="player-badge ${isMyTurn ? "turn my-turn-pulse" : ""}">
      <strong>${me?.name || "Sen"} (Sen)</strong>
      ${renderSeatExtras(room, state.mySeatIndex)}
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
  myHandEl.innerHTML = myCards
    .map(c => renderCardHTML(c, true, c.id === state.selectedCardId, c.id === state.premoveCardId))
    .join("");
  myHandEl.querySelectorAll(".card").forEach(el => {
    el.addEventListener("click", () => handleCardClick(el.dataset.cardId));
  });

  updateBannerAndModals(room);
  updateManualFinishUI(room);
  updateClaimUI(room);
  updateLastTrickWidget(room);
}

export function renderSequenceTracker(room) {
  const tracker = document.getElementById("sequence-tracker");
  const players = room.players || {};

  const mode = getMode(room);
  if (!isTrumpHand(mode, room.handNumber) && room.plannedPenalties?.length) {
    tracker.classList.remove("hidden");
    tracker.innerHTML = room.plannedPenalties.map((item, idx) => {
      const handNo = idx + 1;
      const cls = handNo < room.handNumber ? "done" : handNo === room.handNumber ? "current" : "";
      return `<span class="seq-item ${cls}">${handNo}. ${item.label} (${players[item.selectorIndex]?.name})</span>`;
    }).join("");
    return;
  }

  if (isTrumpHand(mode, room.handNumber) && room.plannedTrumps?.length) {
    tracker.classList.remove("hidden");
    tracker.innerHTML = room.plannedTrumps.map((item, idx) => {
      const handNo = getFirstTrumpHand(mode) + idx;
      const cls = handNo < room.handNumber ? "done" : handNo === room.handNumber ? "current" : "";
      return `<span class="seq-item ${cls}">${idx + 1}. ${item.label} (${players[item.selectorIndex]?.name})</span>`;
    }).join("");
    return;
  }

  tracker.classList.add("hidden");
}

export function updateBannerAndModals(room) {
  const banner = document.getElementById("status-banner");
  const modal = document.getElementById("selection-modal");
  const scoreboardModal = document.getElementById("scoreboard-modal");
  const players = room.players || {};

  if (room.status === "round_summary") {
    modal.classList.add("hidden");
    // Koz ellerinin sonunda puan tablosu otomatik açılmaz (istenirse butondan açılabilir)
    if (room.currentGame?.isTrump) {
      banner.textContent = `${room.handNumber}. tur tamamlandı — Sıradaki el hazırlanıyor...`;
      return;
    }
    banner.textContent = `${room.handNumber}. tur tamamlandı — Puan tablosu gösteriliyor...`;
    renderScoreboard(room);
    scoreboardModal.classList.remove("hidden");
    return;
  }

  if (room.status === "finished") {
    modal.classList.add("hidden");
    banner.textContent = "Oyun Bitti! Sonuçları görmek için Puan Tablosuna tıklayın.";
    scoreboardModal.classList.remove("hidden");
    renderScoreboard(room);
    maybePlayWinAnimation(room); // Puan tablosunun üstünde; dokununca kapanır
    return;
  }

  if (room.status === "draft_penalties") {
    const selIdx = Number(room.selectorIndex ?? 0);
    const selName = players[selIdx]?.name || "Oyuncu";
    banner.textContent = `Ceza Sıralaması Belirleniyor — Sıra: ${selName}`;

    if (selIdx === Number(state.mySeatIndex)) {
      openDraftPenaltyModal(room);
    } else {
      modal.classList.add("hidden");
    }
    return;
  }

  if (room.status === "draft_trumps") {
    const selIdx = Number(room.selectorIndex ?? 0);
    const selName = players[selIdx]?.name || "Oyuncu";
    banner.textContent = `${getMode(room).trumpHands} Turluk Koz Sıralaması Belirleniyor — Sıra: ${selName}`;

    if (selIdx === Number(state.mySeatIndex)) {
      openDraftTrumpModal(room);
    } else {
      modal.classList.add("hidden");
    }
    return;
  }

  modal.classList.add("hidden");
  banner.textContent = room.currentGame
    ? `${room.currentGame.label} (${players[room.currentGame.selectorIndex]?.name || ""})`
    : "Oyun Hazırlanıyor...";
}
