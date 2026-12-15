// =========================================================
// OYUN SEÇİMİ (DRAFT)
// Ceza ve koz sıralamasının oyuncular tarafından sırayla seçilmesi.
// =========================================================
import { dealCardsAndStartSelection } from "./game.js";
import { GAME_TYPES, PLAYER_COUNT, TRUMP_GAMES, getFirstTrumpHand, getMode } from "./rules.js";
import { state } from "./state.js";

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

