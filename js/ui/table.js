// =========================================================
// OYUN MASASI ÇİZİMİ
// Masa, oyuncu kutuları, kalan cezalar, sıralı oyun listesi ve durum şeridi.
// =========================================================
import { updateClaimUI } from "../claim.js";
import { openDraftPenaltyModal, openDraftTrumpModal, openGameChoiceModal } from "../draft.js";
import { handleCardClick } from "../game.js";
import { updateManualFinishUI } from "../manual-finish.js";
import { updateNewGameButton } from "../new-game.js";
import { RANK_LABELS, SUIT_SYMBOLS, getFirstTrumpHand, getGameRules, getMode, getPlayableCardIds, getRemainingPenaltyCards, getTotalHands, isTrumpHand } from "../rules.js";
import { state } from "../state.js";
import { updateUndoUI } from "../undo.js";
import { flyingPenaltyIds, flyingTrick, trackCompletedTrick } from "./animations.js";
import { escapeHTML, getSeatMap, renderCardHTML, showToast, renderAvatarHTML, renderPlayerLink } from "./common.js";
import { afterTableRender, beforeTableRender } from "./motion.js";
import { isRifkiFinaleActive, trackRifkiSlam } from "./penalty-effects.js";
import { renderGameSchedule } from "./schedule.js";
import { isHandOpen, renderOpponentHand } from "./hand-fan.js";
import { updateLastTrickWidget } from "./last-trick.js";
import { countUpTotals, renderScoreboard } from "./scoreboard.js";
import { updateTableBackground } from "./table-background.js";
import { updateTurnAlert } from "./turn-alert.js";
import { maybePlayWinAnimation, stopWinAnimation } from "./win-animation.js";

// İsim kutusu: avatar, isim ve elin sayaçları. Avatara da tıklanınca profil açılır (js/ui/profile.js).
function renderPlayerBadge(room, seatIdx, { isTurn, note = "" }) {
  const player = room.players?.[seatIdx];
  const isMe = seatIdx === state.mySeatIndex;
  const isOffline = !isMe && !player?.online;
  return `
    <div class="player-badge ${isTurn ? "turn" : ""} ${isTurn && isMe ? "my-turn-pulse" : ""} ${isOffline ? "offline" : ""}">
      <span class="badge-avatar" ${player?.name ? `data-player="${escapeHTML(player.name)}"` : ""}>${renderAvatarHTML(player?.name || "?")}</span>
      <div class="badge-info">
        <div class="badge-name"><strong>${player?.name ? renderPlayerLink(player.name) : "?"}</strong>${isMe ? " (Sen)" : isOffline ? " (Koptu)" : ""}</div>
        ${note}
        ${renderSeatExtras(room, seatIdx)}
      </div>
    </div>`;
}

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

// Koz ellerinde alınan ellerin dizilimi (birim: küçük kart genişliği, kart boyu 1.4 birim).
// Desteler yan yana ve alt kenarları hizalı: dik, yatay, dik, yatay... Yatay deste bir önceki
// dik destenin biraz içinden başlar ve iki yanındakinin üstüne biner. Çok el alınınca sıra
// MAX_LEN birimi geçmesin diye desteler sıkışır. Yan oyuncularda aynı dizilim 90° çevrilir.
const STACK_PERIOD = 1.55;  // Bir dik + bir yatay destenin kapladığı aralık
const STACK_INSET = 0.2;    // Yatay destenin önceki dik destenin içinden başladığı pay
const CARD_RATIO = 1.4;
function layoutTrickStacks(count, vertical) {
  const maxLen = 5;
  const along = Array.from({ length: count }, (_, k) => Math.floor(k / 2) * STACK_PERIOD + (k % 2 ? STACK_INSET : 0));
  const footprint = k => (k % 2 ? CARD_RATIO : 1); // dizilim yönündeki uzunluk
  const last = count - 1;
  let squeeze = 1;
  if (count > 1 && along[last] + footprint(last) > maxLen) squeeze = (maxLen - footprint(last)) / along[last];
  const stacks = along.map((p, k) => {
    const pos = p * squeeze + footprint(k) / 2;   // dizilim yönünde merkez
    const cross = (k % 2 === 1) !== vertical;      // yatay (90° dönük) deste mi
    const depth = cross ? 0.5 : CARD_RATIO / 2;    // hizalı kenardan merkeze uzaklık
    return vertical ? { x: depth, y: pos, cross, z: (k % 2) + 1 } : { x: pos, y: CARD_RATIO - depth, cross, z: (k % 2) + 1 };
  });
  const len = count ? along[last] * squeeze + footprint(last) : 0;
  return { stacks, width: vertical ? CARD_RATIO : len, height: vertical ? len : CARD_RATIO };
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
      const map = getSeatMap();
      const vertical = seatIdx === map.left || seatIdx === map.right;
      const layout = layoutTrickStacks(count, vertical);
      content = layout.stacks.map(st =>
        `<div class="trick-stack ${st.cross ? "cross" : ""}" style="--x:${st.x.toFixed(3)};--y:${st.y.toFixed(3)};z-index:${st.z}"></div>`).join("");
      return `<div class="taken-pile taken-tricks" style="--w:${layout.width.toFixed(3)};--h:${layout.height.toFixed(3)}" role="img" aria-label="Alınan el: ${count}">${content}</div>`;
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
  beforeTableRender(room);
  const players = room.players || {};

  document.getElementById("hud-room-code").textContent = room.code;
  const mode = getMode(room);
  const totalHands = getTotalHands(mode);
  document.getElementById("hud-mode").textContent = mode.label;
  document.getElementById("hud-hand-no").textContent = `${Math.min(room.handNumber, totalHands)}/${totalHands}`;

  updateTableBackground(room.handNumber);
  renderGameSchedule(room);

  const seatMap = getSeatMap();
  const completedTrickFaded = trackCompletedTrick(room);

  // Sırası gelen oyuncu: oyunda kart atacak olan, seçim aşamasında seçimi yapacak olan
  const isDrafting = room.status === "draft_penalties" || room.status === "draft_trumps" || room.status === "select_game";
  const activeSeat = room.status === "playing" ? room.turnIndex
    : isDrafting ? Number(room.selectorIndex ?? 0) : null;
  // Oyuncu başka sekmedeyken sıra ona gelirse sekme başlığı yanıp söner
  updateTurnAlert(activeSeat === state.mySeatIndex);

  // Rakipler: ters kartlar masada; kartların hemen önünde aldıkları kartlar, isim kutusu
  // ise bunun yanında saat yönünde kaydırılmış (kuzey → doğuya, batı → kuzeye, doğu → güneye)
  ["top", "left", "right"].forEach(pos => {
    const sIdx = seatMap[pos];
    document.getElementById(`seat-${pos}`).innerHTML = `
      ${renderOpponentHand(room, sIdx, pos)}
      <div class="seat-front seat-front-${pos}">
        ${renderTakenPile(room, sIdx)}
        ${renderPlayerBadge(room, sIdx, {
          isTurn: activeSeat === sIdx,
          note: isHandOpen(room, sIdx) ? `<div class="open-hand-label">Açık El</div>` : ""
        })}
      </div>
    `;
  });

  // Ben: aldığım kartlar elimin hemen önünde ortada, isim kutum batıya kaydırılmış
  const isMyTurn = room.status === "playing" && room.turnIndex === state.mySeatIndex;
  if (!isMyTurn) state.selectedCardId = null;
  document.getElementById("seat-bottom").innerHTML = `
    <div class="seat-front seat-front-bottom">
      ${renderTakenPile(room, state.mySeatIndex)}
      ${renderPlayerBadge(room, state.mySeatIndex, { isTurn: activeSeat === state.mySeatIndex })}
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

  trackRifkiSlam(room);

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
  // Dar ekranda kart aralığı bunlara göre daralır, elin tamamı görünür (style.css)
  myHandEl.style.setProperty("--gaps", Math.max(1, myCards.length - 1));
  myHandEl.style.setProperty("--suit-gaps", myCards.filter((c, i) => i > 0 && myCards[i - 1].suit !== c.suit).length);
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
  updateUndoUI(room);
  updateClaimUI(room);
  updateLastTrickWidget(room);
  afterTableRender(room);
}

let wasFinished = false;
let lastPhase = {}; // Bir önceki çizimdeki aşama: { status, handNumber }

export function updateModals(room) {
  const modal = document.getElementById("selection-modal");
  const scoreboardModal = document.getElementById("scoreboard-modal");

  updateNewGameButton(room);
  // Yeni oyun başladı: biten oyunun tablosu ve kazanan ekranı herkeste kapanır
  if (wasFinished && room.status !== "finished") {
    scoreboardModal.classList.add("hidden");
    stopWinAnimation();
  }
  wasFinished = room.status === "finished";

  const previous = lastPhase;
  lastPhase = { status: room.status, handNumber: room.handNumber };
  // Seçim penceresi eli kapatmaz: oyuncu kartlarına bakarak karar verir
  modal.classList.toggle("beside-hand", room.status === "select_game");
  if (room.status === "select_game") {
    // Yeni el dağıtıldı: önceki elin puan tablosu kapanır (sonra butondan yine açılabilir)
    if (previous.status !== "select_game") scoreboardModal.classList.add("hidden");
    if (Number(room.selectorIndex ?? 0) === Number(state.mySeatIndex)) openGameChoiceModal(room);
    else modal.classList.add("hidden");
    return;
  }
  // Seçim yapıldı: diğer oyunculara duyurulur
  if (previous.status === "select_game" && room.status === "playing" && previous.handNumber === room.handNumber &&
      room.currentGame.selectorIndex !== state.mySeatIndex) {
    showToast(`${room.players?.[room.currentGame.selectorIndex]?.name || "?"} seçti: ${room.currentGame.label}`);
  }

  if (room.status === "round_summary") {
    modal.classList.add("hidden");
    // Koz ellerinin sonunda puan tablosu otomatik açılmaz (istenirse butondan açılabilir)
    if (room.currentGame?.isTrump) {
      return;
    }
    // Rıfkı finali oynarken tablo beklenir; final bitince ekran yeniden çizilir ve açılır
    if (isRifkiFinaleActive()) return;
    scoreboardModal.classList.remove("hidden");
    renderScoreboard(room);
    countUpTotals(room);
    return;
  }

  if (room.status === "finished") {
    modal.classList.add("hidden");
    scoreboardModal.classList.remove("hidden");
    renderScoreboard(room);
    countUpTotals(room);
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
