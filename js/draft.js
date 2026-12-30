// =========================================================
// OYUN SEÇİMİ (DRAFT)
// Süper Kanlı: ceza ve koz sıralamasının oyuncular tarafından sırayla seçilmesi.
// Klasik King ve Çift Ceza: her elin başında o elin oyununun ele bakılarak seçilmesi.
// =========================================================
import { dealCardsAndStartSelection } from "./game.js";
import { GAME_TYPES, PLAYER_COUNT, TRUMP_GAMES, applyGameChoice, getFirstTrumpHand, getGameChoices, getMode, getTotalHands } from "./rules.js";
import { state } from "./state.js";
import { showToast } from "./ui/common.js";

export function openDraftPenaltyModal(room) {
  const modal = document.getElementById("selection-modal");
  const planned = room.plannedPenalties || [];
  const counts = room.penaltyCounts || {};
  const mode = getMode(room);

  document.getElementById("modal-title").textContent = `Ceza Oyunu Seç (${planned.length + 1}/${mode.penaltyHands})`;
  document.getElementById("modal-desc").textContent =
    `Sadece kalan cezalar listelenir. Kendi seçtiğin ceza elinde yediğin cezalar ${mode.selectorMultiplier}x yazılır.`;
  document.getElementById("modal-history").innerHTML = "";

  const optsEl = document.getElementById("modal-options");
  optsEl.innerHTML = "";

  Object.entries(mode.penaltyQuota).forEach(([type, maxQuota]) => {
    const g = { id: type, label: GAME_TYPES[type].label, maxQuota };
    const used = counts[g.id] || 0;
    if (used < g.maxQuota) {
      const btn = document.createElement("button");
      btn.className = "option-btn";
      btn.textContent = `${g.label} (Kalan: ${g.maxQuota - used})`;
      btn.onclick = async () => {
        const nextPlanned = [...planned, { type: g.id, label: g.label, selectorIndex: state.mySeatIndex }];
        const nextCounts = { ...counts, [g.id]: used + 1 };

        if (nextPlanned.length >= mode.penaltyHands) {
          await state.roomRef.update({
            plannedPenalties: nextPlanned,
            penaltyCounts: nextCounts
          });
          await dealCardsAndStartSelection(
            { ...room, plannedPenalties: nextPlanned, penaltyCounts: nextCounts },
            1,
            0
          );
        } else {
          await state.roomRef.update({
            plannedPenalties: nextPlanned,
            penaltyCounts: nextCounts,
            selectorIndex: (state.mySeatIndex + 1) % 4
          });
        }
      };
      optsEl.appendChild(btn);
    }
  });

  modal.classList.remove("hidden");
}

export function openDraftTrumpModal(room) {
  const modal = document.getElementById("selection-modal");
  const planned = room.plannedTrumps || [];
  const players = room.players || {};

  const mode = getMode(room);
  document.getElementById("modal-title").textContent = `Koz Türü Seç (${planned.length + 1}/${mode.trumpHands})`;
  document.getElementById("modal-desc").textContent =
    `${mode.penaltyHands} ceza bitti! Sırayla ${mode.trumpHands / PLAYER_COUNT} tur koz seçiliyor. ` +
    `Kendi koz turunda aldığın eller ${mode.selectorMultiplier}x yazılır.`;

  document.getElementById("modal-history").innerHTML = planned.map((p, i) =>
    `<span class="seq-item">${i + 1}. ${p.label} (${players[p.selectorIndex]?.name})</span>`
  ).join("");

  const optsEl = document.getElementById("modal-options");
  optsEl.innerHTML = "";

  Object.values(TRUMP_GAMES).forEach(t => {
    const btn = document.createElement("button");
    btn.className = "option-btn";
    btn.textContent = t.label;
    btn.onclick = async () => {
      const nextPlanned = [...planned, { type: t.id, label: t.label, suit: t.suit, selectorIndex: state.mySeatIndex }];

      if (nextPlanned.length >= mode.trumpHands) {
        await state.roomRef.update({ plannedTrumps: nextPlanned });
        await dealCardsAndStartSelection(
          { ...room, plannedTrumps: nextPlanned },
          getFirstTrumpHand(mode),
          0
        );
      } else {
        await state.roomRef.update({
          plannedTrumps: nextPlanned,
          selectorIndex: (state.mySeatIndex + 1) % 4
        });
      }
    };
    optsEl.appendChild(btn);
  });

  modal.classList.remove("hidden");
}

// Çift Ceza'da onaylanmadan önce işaretlenen cezalar; ekran yeniden çizilince kaybolmasın diye tutulur
let picks = { key: null, types: [] };

// Klasik King ve Çift Ceza: oyuncu kartlarını görürken bu elin oyununu seçer
export function openGameChoiceModal(room) {
  const modal = document.getElementById("selection-modal");
  const { penaltiesLeft, trumpsLeft, trumpLocked, perHand, penalties, trumps } = getGameChoices(room, state.mySeatIndex);
  const pairMode = perHand > 1 && penalties.length > 0;
  const forced = penalties.filter(p => p.forced);

  document.getElementById("modal-title").textContent = `Bu elin oyununu seç (${room.handNumber}/${getTotalHands(getMode(room))})`;
  document.getElementById("modal-desc").textContent =
    `Kalan hakkın: ${penaltiesLeft} ceza${perHand > 1 ? " eli" : ""}, ${trumpsLeft} koz.` +
    (trumpLocked ? " İlk turda koz seçilemez." : "") +
    (pairMode ? ` ${perHand} farklı ceza seç${trumps.length ? " veya koz söyle" : ""}.` : "") +
    (forced.length ? ` Ceza oynarsan zorunlu: ${forced.map(p => p.label).join(", ")}.` : "");
  document.getElementById("modal-history").innerHTML = "";

  const optsEl = document.getElementById("modal-options");
  optsEl.innerHTML = "";
  const addOption = (text, onClick, className = "") => {
    const btn = document.createElement("button");
    btn.className = `option-btn ${className}`;
    btn.textContent = text;
    btn.onclick = onClick;
    optsEl.appendChild(btn);
    return btn;
  };

  if (pairMode) {
    const key = `${room.code}#${room.gameNo || 1}#${room.handNumber}#${(room.hands?.[state.mySeatIndex] || []).map(c => c.id)}`;
    if (picks.key !== key) picks = { key, types: forced.map(p => p.type) };

    penalties.forEach(p => {
      const selected = picks.types.includes(p.type);
      const btn = addOption(`${p.label} (Kalan: ${p.left})`, () => {
        if (selected) picks.types = picks.types.filter(t => t !== p.type);
        else {
          // Yer yoksa en eski (zorunlu olmayan) seçimin yerine geçer
          if (picks.types.length >= perHand) {
            const oldest = picks.types.find(t => !forced.some(f => f.type === t));
            picks.types = picks.types.filter(t => t !== oldest);
          }
          picks.types = [...picks.types, p.type];
        }
        openGameChoiceModal(room);
      }, selected ? "selected" : "");
      btn.setAttribute("aria-pressed", String(selected));
      // Zorunlu ceza çıkarılamaz; tüm yerler zorunluysa başkası da eklenemez
      btn.disabled = p.forced || forced.length >= perHand;
    });
    const ready = picks.types.length === perHand;
    addOption(ready ? "Bu cezaları oyna" : `${perHand - picks.types.length} ceza daha seç`,
      () => chooseGame(picks.types.join("+")), "confirm-pair").disabled = !ready;
  } else {
    penalties.forEach(p => addOption(`${p.label} (Kalan: ${p.left})`, () => chooseGame(p.type)));
  }
  trumps.forEach(t => addOption(t.label, () => chooseGame(t.id)));

  modal.classList.remove("hidden");
}

export async function chooseGame(type) {
  const seat = state.mySeatIndex;
  const handNumber = state.currentRoomData?.handNumber;
  try {
    // Transaction: çift dokunuş veya aynı anda yapılan geri alma eli bozmaz
    await state.roomRef.transaction(room => {
      if (!room) return room;
      if (room.handNumber !== handNumber) return; // iptal
      return applyGameChoice(room, seat, type) || undefined;
    });
  } catch (err) {
    console.error(err);
    showToast("Oyun seçilemedi, bağlantını kontrol edip tekrar dene.");
  }
}
