// ELİ MANUEL BİTİRME (hata olduğunda oyunu kurtarmak için)
// =========================================================
import { buildCardRecord, getMode, getTotalHands } from "./rules.js";
import { state } from "./state.js";
import { addEarlyFinishSnapshot } from "./undo.js";
import { showToast } from "./ui/common.js";

let manualFinishHandNo = null; // Modal hangi el için açıldı

export function updateManualFinishUI(room) {
  const btn = document.getElementById("btn-open-manual-finish");
  const modal = document.getElementById("manual-finish-modal");
  const canFinish = room.status === "playing";
  btn.classList.toggle("hidden", !canFinish);

  // El değiştiyse veya oyun aşaması bittiyse açık modalı kapat
  if (!modal.classList.contains("hidden") &&
      (!canFinish || room.handNumber !== manualFinishHandNo)) {
    modal.classList.add("hidden");
    manualFinishHandNo = null;
  }
}

export function openManualFinishModal() {
  const room = state.currentRoomData;
  if (!room || room.status !== "playing") return;

  const players = room.players || {};
  const game = room.currentGame;
  const mult = getMode(room).selectorMultiplier;
  const handPoints = room.handPoints || [0, 0, 0, 0];
  manualFinishHandNo = room.handNumber;

  document.getElementById("manual-finish-desc").textContent =
    `${room.handNumber}. el — ${game?.label || ""}. Her oyuncunun bu elden alacağı puanı girin ` +
    `(${mult > 1 ? `seçen oyuncunun ${mult}x'i dahil, ` : ""}son hali). Kutular şu ana kadarki puanlarla dolduruldu. ` +
    `Kaydedince el bitip puan tablosuna yazılır ve sıradaki el başlar.`;

  document.getElementById("manual-finish-inputs").innerHTML = [0, 1, 2, 3].map(i => {
    const isSelector = game && game.selectorIndex === i;
    const value = (handPoints[i] || 0) * (isSelector ? mult : 1);
    return `
      <div>
        <label for="manual-pts-${i}">${players[i]?.name || `Oyuncu ${i + 1}`}${isSelector ? ` (seçen${mult > 1 ? `, ${mult}x` : ""})` : ""}</label>
        <input type="number" id="manual-pts-${i}" step="10" value="${value}" />
      </div>
    `;
  }).join("");

  document.getElementById("manual-finish-modal").classList.remove("hidden");
}

export async function confirmManualFinish() {
  const points = [0, 1, 2, 3].map(i =>
    Number(document.getElementById(`manual-pts-${i}`).value)
  );
  if (points.some(p => !Number.isFinite(p))) {
    showToast("Her oyuncu için geçerli bir puan girin.");
    return;
  }

  const expectedHandNo = manualFinishHandNo;
  const confirmBtn = document.getElementById("btn-confirm-manual-finish");
  confirmBtn.disabled = true;

  try {
    // Transaction: iki oyuncu aynı anda bitirmeye çalışırsa el yalnızca bir kez kaydedilir
    const result = await state.roomRef.transaction(room => {
      if (!room) return room;
      if (room.status !== "playing" || room.handNumber !== expectedHandNo) return; // iptal

      addEarlyFinishSnapshot(room);
      const game = room.currentGame || {};
      const mode = getMode(room);
      const scoreboard = [...(room.scoreboard || [])];
      scoreboard.push({
        handNo: room.handNumber,
        gameLabel: game.label || "?",
        gameType: game.type || null,
        isTrump: Boolean(game.isTrump),
        selectorIndex: game.selectorIndex ?? null,
        is2x: mode.selectorMultiplier > 1,
        manual: true,
        points,
        ...buildCardRecord(room)
      });

      const nextHandNo = room.handNumber + 1;
      room.scoreboard = scoreboard;
      room.trick = null;
      room.lastTrick = null;
      room.turnIndex = null;
      room.claim = null;

      if (nextHandNo > getTotalHands(mode)) {
        room.status = "finished";
        room.finishedAt = Date.now();
      } else {
        room.status = "round_summary";
        room.nextHandNo = nextHandNo;
        room.summaryUntil = Date.now() + 2800;
      }
      return room;
    });

    if (!result.committed) {
      showToast("Bu el zaten bitmiş veya değişmiş, kayıt yapılmadı.");
    }
    document.getElementById("manual-finish-modal").classList.add("hidden");
    manualFinishHandNo = null;
  } catch (err) {
    console.error(err);
    showToast("Kaydedilemedi, bağlantını kontrol edip tekrar dene.");
  } finally {
    confirmBtn.disabled = false;
  }
}


// Manuel bitirme butonlarını bağlar
export function initManualFinish() {
  document.getElementById("btn-open-manual-finish").addEventListener("click", openManualFinishModal);
  document.getElementById("btn-close-manual-finish").addEventListener("click", () => {
    document.getElementById("manual-finish-modal").classList.add("hidden");
    manualFinishHandNo = null;
  });
  document.getElementById("btn-confirm-manual-finish").addEventListener("click", confirmManualFinish);
}
