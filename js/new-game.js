// =========================================================
// YENİ OYUN
// Oyun bitince puan tablosundaki "Yeni Oyun" butonu: aynı odada, aynı oyuncularla
// baştan başlatır. Bitmiş puan tablosu herkeste silindiği için ikinci dokunuş onay ister.
// =========================================================
import { buildNewGameRoom, dealHands } from "./rules.js";
import { state } from "./state.js";
import { showToast } from "./ui/common.js";

const CONFIRM_MS = 4000; // Onay için beklenen süre
const LABEL = "Yeni Oyun";
const CONFIRM_LABEL = "Emin misin? Puan tablosu silinecek";
let confirmTimer = null;

function resetConfirm(btn) {
  clearTimeout(confirmTimer);
  confirmTimer = null;
  btn.textContent = LABEL;
}

export function updateNewGameButton(room) {
  const btn = document.getElementById("btn-new-game");
  const finished = room.status === "finished";
  btn.classList.toggle("hidden", !finished);
  if (!finished && confirmTimer) resetConfirm(btn);
}

export async function startNewGame() {
  const hands = dealHands();
  // Transaction: iki oyuncu aynı anda basarsa oyun yalnızca bir kez başlar
  await state.roomRef.transaction(room => {
    if (!room) return room;
    if (room.status !== "finished") return; // iptal: yeni oyun zaten başladı
    return buildNewGameRoom(room, hands);
  });
}

export function initNewGame() {
  const btn = document.getElementById("btn-new-game");
  btn.addEventListener("click", async () => {
    if (!confirmTimer) {
      btn.textContent = CONFIRM_LABEL;
      confirmTimer = setTimeout(() => resetConfirm(btn), CONFIRM_MS);
      return;
    }
    resetConfirm(btn);
    btn.disabled = true;
    try {
      await startNewGame();
    } catch (err) {
      console.error(err);
      showToast("Yeni oyun başlatılamadı, bağlantını kontrol edip tekrar dene.");
    } finally {
      btn.disabled = false;
    }
  });
}
