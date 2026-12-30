// =========================================================
// LOBİ & ODA YÖNETİMİ
// Oda kurma, odaya katılma/geri dönme ve odaya bağlanma.
// =========================================================
// Lobi butonlarını bağlar
import { db } from "./firebase.js";
import { handleRoomUpdate, watchOnline } from "./game.js";
import { DEFAULT_MODE_ID, MODES } from "./rules.js";
import { state } from "./state.js";
import { showToast } from "./ui/common.js";

// Kullanılmamış bir oda numarası seçer: eski veya oynanan bir odanın üstüne yazılmaz
async function pickFreeRoomCode() {
  for (let attempt = 0; attempt < 25; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const snap = await db.ref(`rooms/${code}`).once("value");
    if (!snap.exists()) return code;
  }
  return null;
}

// Mod seçimi: seçenekler ve açıklama MODES'tan gelir, son seçim tarayıcıda saklanır
function initModeSelect() {
  const select = document.getElementById("mode-select");
  const note = document.getElementById("mode-note");
  select.innerHTML = Object.values(MODES).map(m => `<option value="${m.id}">${m.label}</option>`).join("");
  const saved = localStorage.getItem("gameMode");
  select.value = MODES[saved] ? saved : DEFAULT_MODE_ID;
  const showNote = () => { note.textContent = MODES[select.value].summary; };
  select.addEventListener("change", () => {
    localStorage.setItem("gameMode", select.value);
    showNote();
  });
  showNote();
}

export function initLobby() {
  initModeSelect();

  document.getElementById("btn-create-room").addEventListener("click", async () => {
    const name = document.getElementById("player-name").value.trim();
    const mode = document.getElementById("mode-select").value;
    if (!name) return showToast("Lütfen oyuncu adını gir.");

    const code = await pickFreeRoomCode();
    if (!code) return showToast("Boş oda numarası bulunamadı, tekrar dene.");
    const initialData = {
      code,
      mode,
      status: "waiting",
      players: {
        0: { name, online: true, penaltiesUsed: 0, trumpsUsed: 0 }
      },
      handNumber: 1,
      dealerIndex: 0,
      selectorIndex: 0,
      turnIndex: 0,
      currentGame: null,
      plannedPenalties: [],
      plannedTrumps: [],
      penaltyCounts: Object.fromEntries(Object.keys(MODES[mode].penaltyQuota).map(type => [type, 0])),
      hands: {},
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
      scoreboard: []
    };

    await db.ref(`rooms/${code}`).set(initialData);
    connectToRoom(code, 0, name);
  });

  document.getElementById("btn-join-room").addEventListener("click", async () => {
    const name = document.getElementById("player-name").value.trim();
    const code = document.getElementById("room-code-input").value.trim();
    if (!name || !code) return showToast("Oyuncu adı ve oda numarası gerekli.");

    const snap = await db.ref(`rooms/${code}`).once("value");
    if (!snap.exists()) return showToast("Bu numaraya ait oda bulunamadı.");

    const room = snap.val();
    const players = room.players || {};

    for (let i = 0; i < 4; i++) {
      if (players[i] && players[i].name.toLowerCase() === name.toLowerCase()) {
        await db.ref(`rooms/${code}/players/${i}/online`).set(true);
        return connectToRoom(code, i, players[i].name);
      }
    }

    if (room.status !== "waiting") {
      return showToast("Oyun başlamış. Sadece kopan oyuncu kendi adıyla geri dönebilir.");
    }

    let freeSeat = -1;
    for (let i = 0; i < 4; i++) {
      if (!players[i]) { freeSeat = i; break; }
    }
    if (freeSeat === -1) return showToast("Oda dolu (4/4).");

    await db.ref(`rooms/${code}/players/${freeSeat}`).set({
      name,
      online: true,
      penaltiesUsed: 0,
      trumpsUsed: 0
    });

    connectToRoom(code, freeSeat, name);
  });
}

export function connectToRoom(code, seatIndex, name) {
  state.myRoomCode = code;
  state.mySeatIndex = seatIndex;
  state.myName = name;

  state.roomRef = db.ref(`rooms/${code}`);
  watchOnline(seatIndex);

  state.roomRef.on("value", (snapshot) => {
    const data = snapshot.val();
    if (!data) return;
    state.currentRoomData = data;
    handleRoomUpdate(data);
  });
}
