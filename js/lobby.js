// =========================================================
// LOBİ & ODA YÖNETİMİ
// Oda kurma, odaya katılma/geri dönme ve odaya bağlanma.
// =========================================================
// Lobi butonlarını bağlar
import { db } from "./firebase.js";
import { handleRoomUpdate, watchOnline } from "./game.js";
import { PLAYERS, getNameKey } from "./players.js";
import { DEFAULT_MODE_ID, MODES } from "./rules.js";
import { state } from "./state.js";
import { escapeHTML, renderAvatarHTML, showToast } from "./ui/common.js";

// Kullanılmamış bir oda numarası seçer: eski veya oynanan bir odanın üstüne yazılmaz
async function pickFreeRoomCode() {
  for (let attempt = 0; attempt < 25; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const snap = await db.ref(`rooms/${code}`).once("value");
    if (!snap.exists()) return code;
  }
  return null;
}

// Son seçim bu tarayıcıda saklanır (gizli sekmede saklanamayabilir)
function remember(key, value) {
  try { localStorage.setItem(key, value); } catch { /* seçim yalnız bu açılışta geçerli olur */ }
}
function recall(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

// Mod kartları MODES'tan gelir
function initModePicker() {
  const picker = document.getElementById("mode-picker");
  const saved = recall("gameMode");
  const selected = MODES[saved] ? saved : DEFAULT_MODE_ID;
  picker.innerHTML = Object.values(MODES).map(m => `
    <label class="mode-card">
      <input type="radio" name="game-mode" value="${m.id}" ${m.id === selected ? "checked" : ""} />
      <strong>${m.label}</strong>
      <span>${m.summary}</span>
    </label>`).join("");
  picker.addEventListener("change", e => remember("gameMode", e.target.value));
}

const getSelectedMode = () => document.querySelector('input[name="game-mode"]:checked').value;

// Sabit oyuncular avatarına dokunarak girer; misafir adını yazar
const GUEST = "guest";
function initPlayerPicker() {
  const picker = document.getElementById("player-picker");
  const guestInput = document.getElementById("player-name");
  const saved = recall("playerName");
  const option = (value, avatar, label) => `
    <label class="player-option">
      <input type="radio" name="player" value="${escapeHTML(value)}" ${value === saved ? "checked" : ""} />
      <span class="player-option-avatar">${avatar}</span>
      <span>${escapeHTML(label)}</span>
    </label>`;
  picker.innerHTML = PLAYERS.map(p => option(p.name, renderAvatarHTML(p.name), p.name)).join("") +
    option(GUEST, `<span class="avatar" aria-hidden="true">+</span>`, "Misafir");
  const showGuestInput = () => guestInput.classList.toggle("hidden", getSelectedPlayer() !== GUEST);
  picker.addEventListener("change", e => {
    remember("playerName", e.target.value);
    showGuestInput();
    if (e.target.value === GUEST) guestInput.focus();
  });
  showGuestInput();
}

const getSelectedPlayer = () => document.querySelector('input[name="player"]:checked')?.value;

function getChosenName() {
  const selected = getSelectedPlayer();
  return selected === GUEST ? document.getElementById("player-name").value.trim() : selected || "";
}

let confirmedSeat = null; // Bağlı görünen oyuncunun yerine geçmek için ikinci dokunuş beklenir

export function initLobby() {
  initModePicker();
  initPlayerPicker();

  document.getElementById("btn-create-room").addEventListener("click", async () => {
    const name = getChosenName();
    const mode = getSelectedMode();
    if (!name) return showToast("Önce kim olduğunu seç.");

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

  document.getElementById("join-form").addEventListener("submit", async e => {
    e.preventDefault();
    const name = getChosenName();
    const code = document.getElementById("room-code-input").value.trim();
    if (!name) return showToast("Önce kim olduğunu seç.");
    if (!code) return showToast("Oda numarasını yaz.");

    const snap = await db.ref(`rooms/${code}`).once("value");
    if (!snap.exists()) return showToast("Bu numaraya ait oda bulunamadı.");

    const room = snap.val();
    const players = room.players || {};

    for (let i = 0; i < 4; i++) {
      // Takma adla (örn. Karpuz) oturmuş oyuncu da kendi avatarıyla geri dönebilir
      if (players[i] && getNameKey(players[i].name) === getNameKey(name)) {
        const seatId = `${code}-${i}`;
        if (players[i].online && confirmedSeat !== seatId) {
          confirmedSeat = seatId;
          return showToast(`${players[i].name} bu odada bağlı görünüyor. O sensen tekrar "Gir"e bas.`);
        }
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
