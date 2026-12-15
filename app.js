// =========================================================
// 1. FIREBASE YAPILANDIRMASI
// =========================================================
const firebaseConfig = {
  apiKey: "AIzaSyA9heCIgSJdBhD5qqnA-GzNRC03MPXKr7U",
  authDomain: "superkanliking.firebaseapp.com",
  databaseURL: "https://superkanliking-default-rtdb.firebaseio.com",
  projectId: "superkanliking",
  storageBucket: "superkanliking.firebasestorage.app",
  messagingSenderId: "102287723362",
  appId: "1:102287723362:web:58ef35b412096dfb43ba3b",
  measurementId: "G-4684Q87F8Y"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// =========================================================
// 2. SABİTLER & OYUN TANIMLARI
// =========================================================
const SUITS = ["S", "H", "D", "C"]; // Maça, Kupa, Karo, Sinek
const SUIT_SYMBOLS = { S: "♠", H: "♥", D: "♦", C: "☘" };
const SUIT_NAMES = { S: "Maça", H: "Kupa", D: "Karo", C: "Sinek" };
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // 11:J, 12:Q, 13:K, 14:A
const RANK_LABELS = { 11: "J", 12: "Q", 13: "K", 14: "A" };

const PENALTY_GAMES = {
  no_hearts: { id: "no_hearts", label: "Kupa Almaz", maxQuota: 2 },
  no_men:    { id: "no_men",    label: "Erkek Almaz", maxQuota: 2 },
  no_queens: { id: "no_queens", label: "Kız Almaz",   maxQuota: 2 },
  rifki:     { id: "rifki",     label: "Rıfkı (K♥)",  maxQuota: 2 },
  last_two:  { id: "last_two",  label: "Son İki",     maxQuota: 2 },
  no_tricks: { id: "no_tricks", label: "El Almaz",    maxQuota: 2 }
};

const TRUMP_GAMES = {
  trump_S: { id: "trump_S", label: "Koz Maça ♠", suit: "S" },
  trump_H: { id: "trump_H", label: "Koz Kupa ♥", suit: "H" },
  trump_D: { id: "trump_D", label: "Koz Karo ♦", suit: "D" },
  trump_C: { id: "trump_C", label: "Koz Sinek ☘", suit: "C" }
};

const MODE_LABELS = {
  super_bloody: "Süper Kanlı Mod"
};

// =========================================================
// 3. YEREL DURUM (LOCAL STATE)
// =========================================================
let myRoomCode = null;
let mySeatIndex = null;
let myName = "";
let roomRef = null;
let currentRoomData = null;
let selectedCardId = null;
let isPlayingCard = false;
let premoveCardId = null; // Sıra gelmeden seçilen, sıra gelince otomatik atılacak kart

// =========================================================
// 4. YARDIMCI FONKSİYONLAR
// =========================================================
function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add("hidden"), 3200);
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank, id: `${suit}_${rank}` });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function sortHand(cards) {
  const order = { S: 0, H: 1, C: 2, D: 3 };
  return [...cards].sort((a, b) => {
    if (order[a.suit] !== order[b.suit]) return order[a.suit] - order[b.suit];
    return b.rank - a.rank;
  });
}

function renderCardHTML(card, clickable = false, isSelected = false, isPremove = false) {
  const isRed = card.suit === "H" || card.suit === "D";
  const isCourt = card.rank === 11 || card.rank === 12 || card.rank === 13;
  const rLabel = RANK_LABELS[card.rank] || card.rank;
  const sSymbol = SUIT_SYMBOLS[card.suit];
  const centerContent = isCourt ? rLabel : sSymbol;

  return `
    <div class="card ${isRed ? "red" : "black"} ${isCourt ? "court-card" : ""} ${isSelected ? "selected" : ""} ${isPremove ? "premove" : ""}" ${clickable ? `data-card-id="${card.id}"` : ""}>
      <div class="card-corner">${rLabel}${sSymbol}</div>
      <div class="card-center">${centerContent}</div>
      <div class="card-corner" style="text-align:right">${rLabel}${sSymbol}</div>
    </div>
  `;
}

// Ceza kartlarını oyuncu kutusunda göstermek için küçük tam kart
function renderMiniCardHTML(card) {
  const isRed = card.suit === "H" || card.suit === "D";
  const rLabel = RANK_LABELS[card.rank] || card.rank;
  const sSymbol = SUIT_SYMBOLS[card.suit];
  return `
    <div class="mini-card ${isRed ? "red" : "black"}" data-card-id="${card.id}">
      <div class="mini-card-corner">${rLabel}${sSymbol}</div>
      <div class="mini-card-center">${sSymbol}</div>
    </div>
  `;
}

function getRemainingPenaltyCards(room) {
  const game = room.currentGame;
  if (!game || game.isTrump) return [];

  const takenIds = new Set();
  Object.values(room.handPenaltyCards || {}).forEach(arr => {
    (arr || []).forEach(c => takenIds.add(c.id));
  });

  if (game.type === "no_hearts") {
    return RANKS.map(rank => ({ suit: "H", rank, id: `H_${rank}` })).filter(c => !takenIds.has(c.id));
  }
  if (game.type === "no_queens") {
    return SUITS.map(suit => ({ suit, rank: 12, id: `${suit}_12` })).filter(c => !takenIds.has(c.id));
  }
  if (game.type === "no_men") {
    const men = [];
    for (const suit of SUITS) {
      men.push({ suit, rank: 11, id: `${suit}_11` });
      men.push({ suit, rank: 13, id: `${suit}_13` });
    }
    return men.filter(c => !takenIds.has(c.id));
  }
  return [];
}

function getTotalScoreboardPoints(room) {
  const totals = [0, 0, 0, 0];
  (room.scoreboard || []).forEach(row => {
    (row.points || []).forEach((pts, idx) => {
      totals[idx] += pts;
    });
  });
  return totals;
}

// 13..20. koz turlarında artı puana geçmek için gereken başlangıç koz sayısı:
// Her koz eli +50 puan verir; mevcut toplam puanın (totals[seatIdx] + currentHandPoints)
// pozitif (> 0) olması için gereken minimum koz sayısı:
function getInitialTricksToPositive(room, seatIdx) {
  const totals = getTotalScoreboardPoints(room);
  const currentPts = (totals[seatIdx] || 0) + (room.handPoints?.[seatIdx] || 0);
  if (currentPts > 0) return 0;
  return Math.floor(Math.abs(currentPts) / 50) + 1;
}

// =========================================================
// 5. LOBİ & ODA YÖNETİMİ
// =========================================================
document.getElementById("btn-create-room").addEventListener("click", async () => {
  const name = document.getElementById("player-name").value.trim();
  const mode = "super_bloody";
  if (!name) return showToast("Lütfen oyuncu adını gir.");

  const code = String(Math.floor(1000 + Math.random() * 9000));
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
    penaltyCounts: { no_hearts: 0, no_men: 0, no_queens: 0, rifki: 0, last_two: 0, no_tricks: 0 },
    hands: {},
    trick: [],
    lastTrick: null,
    trickNumber: 1,
    heartBroken: false,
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

function connectToRoom(code, seatIndex, name) {
  myRoomCode = code;
  mySeatIndex = seatIndex;
  myName = name;

  const onlineRef = db.ref(`rooms/${code}/players/${seatIndex}/online`);
  onlineRef.onDisconnect().set(false);

  roomRef = db.ref(`rooms/${code}`);
  roomRef.on("value", (snapshot) => {
    const data = snapshot.val();
    if (!data) return;
    currentRoomData = data;
    handleRoomUpdate(data);
  });
}

// =========================================================
// 6. ODA DURUM YÖNETİMİ & AKIŞ KONTROLÜ
// =========================================================
async function handleRoomUpdate(room) {
  const players = room.players || {};
  const playerCount = Object.keys(players).length;

  if (room.status === "waiting") {
    showScreen("waiting-screen");
    document.getElementById("display-room-code").textContent = room.code;
    document.getElementById("display-room-mode").textContent = MODE_LABELS.super_bloody;

    const slotsEl = document.getElementById("waiting-players");
    slotsEl.innerHTML = "";
    for (let i = 0; i < 4; i++) {
      const p = players[i];
      slotsEl.innerHTML += `<div class="slot-item ${p ? "filled" : ""}">
        ${p ? `${i + 1}. ${p.name}` : `${i + 1}. Koltuk Bekleniyor...`}
      </div>`;
    }

    if (playerCount === 4 && mySeatIndex === 0) {
      const deck = createDeck();
      const hands = {
        0: sortHand(deck.slice(0, 13)),
        1: sortHand(deck.slice(13, 26)),
        2: sortHand(deck.slice(26, 39)),
        3: sortHand(deck.slice(39, 52))
      };
      await roomRef.update({
        status: "draft_penalties",
        selectorIndex: 0,
        hands,
        trick: [],
        lastTrick: null,
        handPoints: [0, 0, 0, 0],
        handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
        tricksWon: [0, 0, 0, 0],
        remainingToPositive: [0, 0, 0, 0]
      });
    }
    return;
  }

  if (room.status === "round_summary") {
    showScreen("game-screen");
    renderGameUI(room);

    if (mySeatIndex === 0 && !window._roundSummaryTimer) {
      const remaining = Math.max(0, (room.summaryUntil || Date.now()) - Date.now());
      window._roundSummaryTimer = setTimeout(async () => {
        window._roundSummaryTimer = null;
        const latestSnap = await roomRef.once("value");
        const latest = latestSnap.val();
        if (!latest || latest.status !== "round_summary") return;

        const targetHandNo = latest.nextHandNo;

        if (targetHandNo === 13) {
          await roomRef.update({
            handNumber: 13,
            status: "draft_trumps",
            selectorIndex: 0,
            nextHandNo: null,
            summaryUntil: null
          });
          return;
        }

        const nextSelector = (latest.selectorIndex + 1) % 4;
        await roomRef.update({ nextHandNo: null, summaryUntil: null });
        await dealCardsAndStartSelection(latest, targetHandNo, nextSelector);
      }, remaining);
    }
    return;
  }

  showScreen("game-screen");
  renderGameUI(room);
  tryPlayPremove(room);
}

async function dealCardsAndStartSelection(room, handNumber, selectorIndex) {
  selectedCardId = null;
  premoveCardId = null;
  isPlayingCard = false;
  document.getElementById("scoreboard-modal").classList.add("hidden");

  const deck = createDeck();
  const hands = {
    0: sortHand(deck.slice(0, 13)),
    1: sortHand(deck.slice(13, 26)),
    2: sortHand(deck.slice(26, 39)),
    3: sortHand(deck.slice(39, 52))
  };

  if (handNumber <= 12) {
    const planned = (room.plannedPenalties || [])[handNumber - 1];
    await roomRef.update({
      status: "playing",
      handNumber,
      selectorIndex: planned.selectorIndex,
      turnIndex: planned.selectorIndex,
      currentGame: {
        type: planned.type,
        label: planned.label,
        selectorIndex: planned.selectorIndex,
        isTrump: false,
        trumpSuit: null
      },
      hands,
      trick: [],
      lastTrick: null,
      trickNumber: 1,
      heartBroken: false,
      handPoints: [0, 0, 0, 0],
      handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
      tricksWon: [0, 0, 0, 0],
      remainingToPositive: [0, 0, 0, 0],
      nextHandNo: null,
      summaryUntil: null,
      claim: null,
      openHands: null
    });
    return;
  }

  const planned = (room.plannedTrumps || [])[handNumber - 13];
  const initialRemaining =
    handNumber === 13
      ? [0, 1, 2, 3].map(idx => getInitialTricksToPositive(room, idx))
      : (room.remainingToPositive || [0, 1, 2, 3].map(idx => getInitialTricksToPositive(room, idx)));

  await roomRef.update({
    status: "playing",
    handNumber,
    selectorIndex: planned.selectorIndex,
    turnIndex: planned.selectorIndex,
    currentGame: {
      type: planned.type,
      label: planned.label,
      selectorIndex: planned.selectorIndex,
      isTrump: true,
      trumpSuit: planned.suit
    },
    hands,
    trick: [],
    lastTrick: null,
    trickNumber: 1,
    heartBroken: false,
    handPoints: [0, 0, 0, 0],
    handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
    tricksWon: [0, 0, 0, 0],
    remainingToPositive: initialRemaining,
    nextHandNo: null,
    summaryUntil: null,
    claim: null,
    openHands: null
  });
}

// =========================================================
// 7. KART OYNAMA KURALLARI & HATA UYARILARI
// =========================================================
function validateCardPlay(room, seatIndex, card) {
  const players = room.players || {};
  for (let i = 0; i < 4; i++) {
    if (!players[i] || !players[i].online) {
      return "Bağlantısı kopan oyuncunun odaya dönmesi bekleniyor.";
    }
  }

  if (room.status !== "playing") return "Şu an kart atma aşamasında değiliz.";
  if (room.claim?.status === "pending") return "El açma oylaması sürüyor, sonucu bekleniyor.";
  const trick = room.trick || [];
  if (trick.length >= 4) return "El toplanıyor, bekle...";
  if (room.turnIndex !== seatIndex) return "Sıra sende değil!";

  const myCards = (room.hands && room.hands[seatIndex]) || [];
  const game = room.currentGame;

  if (trick.length === 0) {
    if (!game.isTrump && (game.type === "no_hearts" || game.type === "rifki")) {
      if (card.suit === "H" && !room.heartBroken) {
        const hasNonHeart = myCards.some(c => c.suit !== "H");
        if (hasNonHeart) {
          return "Kupa yere düşmeden veya çakılmadan, elinde başka renk varken Kupa ile başlayamazsın!";
        }
      }
    }
    return null;
  }

  const leadCard = trick[0].card;
  const leadSuit = leadCard.suit;
  const hasLeadSuit = myCards.some(c => c.suit === leadSuit);

  if (hasLeadSuit) {
    if (card.suit !== leadSuit) {
      return `Yere ${SUIT_NAMES[leadSuit]} oynandı, elindeki ${SUIT_NAMES[leadSuit]} kartını atmalısın!`;
    }

    if (game.isTrump && leadSuit === game.trumpSuit) {
      const highestTrumpOnTable = Math.max(
        ...trick.filter(t => t.card.suit === game.trumpSuit).map(t => t.card.rank)
      );
      const hasHigherTrump = myCards.some(
        c => c.suit === game.trumpSuit && c.rank > highestTrumpOnTable
      );
      if (hasHigherTrump && card.rank <= highestTrumpOnTable) {
        return "Koz oyununda yere ilk koz atıldığında elindeki daha büyük kozla yükseltmek zorundasın!";
      }
    }

    return null;
  }

  if (!game.isTrump) {
    if (game.type === "no_hearts" || game.type === "rifki") {
      const hasHeart = myCards.some(c => c.suit === "H");
      if (hasHeart && card.suit !== "H") {
        return `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için elindeki Kupa kartıyla çakmalısın!`;
      }
      return null;
    }

    if (game.type === "no_queens") {
      const hasQueen = myCards.some(c => c.rank === 12);
      if (hasQueen && card.rank !== 12) {
        return `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için çakarken elindeki Kız (Q) kartını atmalısın!`;
      }
      return null;
    }

    if (game.type === "no_men") {
      const hasMan = myCards.some(c => c.rank === 11 || c.rank === 13);
      if (hasMan && !(card.rank === 11 || card.rank === 13)) {
        return `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için çakarken elindeki Erkek (J/K) kartını atmalısın!`;
      }
      return null;
    }

    return null;
  }

  if (game.isTrump) {
    const hasTrump = myCards.some(c => c.suit === game.trumpSuit);
    if (hasTrump && card.suit !== game.trumpSuit) {
      return `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için ${SUIT_NAMES[game.trumpSuit]} (koz) ile çakmalısın!`;
    }
  }

  return null;
}

function handleCardClick(cardId) {
  if (isPlayingCard) return;
  const room = currentRoomData;
  if (!room) return;

  if (room.status !== "playing") {
    selectedCardId = null;
    playCard(cardId);
    return;
  }

  // Sıra bende değilse (veya el toplanıyorsa) kartı ön hamle olarak işaretle
  const trickFull = (room.trick || []).length >= 4;
  if (room.turnIndex !== mySeatIndex || trickFull) {
    selectedCardId = null;
    premoveCardId = premoveCardId === cardId ? null : cardId;
    renderGameUI(room);
    return;
  }

  // Sıra bendeyse tek tıkla kartı at
  playCard(cardId);
}

async function playCard(cardId) {
  if (isPlayingCard) return;
  const room = currentRoomData;
  if (!room) return;

  const myCards = (room.hands && room.hands[mySeatIndex]) || [];
  const card = myCards.find(c => c.id === cardId);
  if (!card) return;

  const error = validateCardPlay(room, mySeatIndex, card);
  if (error) {
    showToast(error);
    return;
  }

  isPlayingCard = true;
  try {
    const updatedHand = myCards.filter(c => c.id !== cardId);
    const currentTrick = room.trick || [];
    const updatedTrick = [...currentTrick, { seat: mySeatIndex, card }];
    const nextHeartBroken = Boolean(room.heartBroken) || card.suit === "H";

    if (updatedTrick.length < 4) {
      await roomRef.update({
        [`hands/${mySeatIndex}`]: updatedHand,
        trick: updatedTrick,
        heartBroken: nextHeartBroken,
        turnIndex: (mySeatIndex + 1) % 4
      });
      return;
    }

    await resolveTrick({ ...room, heartBroken: nextHeartBroken }, updatedHand, updatedTrick);
  } finally {
    isPlayingCard = false;
  }
}

// Bir elde (trick) kartı alan oyuncunun kaydını döndürür: { seat, card }
function getTrickWinner(trick, game) {
  const leadSuit = trick[0].card.suit;
  let winner = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const current = trick[i];
    if (game && game.isTrump) {
      if (current.card.suit === game.trumpSuit && winner.card.suit !== game.trumpSuit) {
        winner = current;
      } else if (current.card.suit === winner.card.suit && current.card.rank > winner.card.rank) {
        winner = current;
      }
    } else {
      if (current.card.suit === leadSuit && current.card.rank > winner.card.rank) {
        winner = current;
      }
    }
  }
  return winner;
}

async function resolveTrick(room, updatedHand, trick) {
  const game = room.currentGame;
  const winner = getTrickWinner(trick, game);

  let trickPoints = 0;
  if (game.isTrump) {
    trickPoints = 50;
  } else {
    if (game.type === "no_tricks") trickPoints = -50;
    if (game.type === "no_hearts") {
      trickPoints = trick.filter(t => t.card.suit === "H").length * -30;
    }
    if (game.type === "no_men") {
      trickPoints = trick.filter(t => t.card.rank === 11 || t.card.rank === 13).length * -60;
    }
    if (game.type === "no_queens") {
      trickPoints = trick.filter(t => t.card.rank === 12).length * -100;
    }
    if (game.type === "rifki") {
      const hasRifki = trick.some(t => t.card.suit === "H" && t.card.rank === 13);
      if (hasRifki) trickPoints = -320;
    }
    if (game.type === "last_two") {
      if (room.trickNumber === 12 || room.trickNumber === 13) trickPoints = -180;
    }
  }

  const newHandPoints = [...(room.handPoints || [0, 0, 0, 0])];
  newHandPoints[winner.seat] += trickPoints;

  const newHandPenaltyCards = {
    0: [...(room.handPenaltyCards?.[0] || [])],
    1: [...(room.handPenaltyCards?.[1] || [])],
    2: [...(room.handPenaltyCards?.[2] || [])],
    3: [...(room.handPenaltyCards?.[3] || [])]
  };

  if (!game.isTrump) {
    trick.forEach(({ card }) => {
      const isPenaltyCard =
        (game.type === "no_hearts" && card.suit === "H") ||
        (game.type === "no_men" && (card.rank === 11 || card.rank === 13)) ||
        (game.type === "no_queens" && card.rank === 12);

      if (isPenaltyCard) {
        newHandPenaltyCards[winner.seat].push(card);
      }
    });
  }

  const newTricksWon = [...(room.tricksWon || [0, 0, 0, 0])];
  newTricksWon[winner.seat] += 1;

  // Koz turlarında + puana geçmek için kalan el sayısını düşür (kendi koz turunda 2'şer düşer)
  const newRemainingToPositive = [...(room.remainingToPositive || [0, 0, 0, 0])];
  if (game.isTrump && newRemainingToPositive[winner.seat] > 0) {
    const decrement = winner.seat === game.selectorIndex ? 2 : 1;
    newRemainingToPositive[winner.seat] = Math.max(0, newRemainingToPositive[winner.seat] - decrement);
  }

  const trickHasHeart = Boolean(room.heartBroken) || trick.some(t => t.card.suit === "H");
  const rifkiTaken = !game.isTrump && game.type === "rifki" &&
    trick.some(t => t.card.suit === "H" && t.card.rank === 13);

  const totalPenaltyCardsTaken =
    (newHandPenaltyCards[0]?.length || 0) +
    (newHandPenaltyCards[1]?.length || 0) +
    (newHandPenaltyCards[2]?.length || 0) +
    (newHandPenaltyCards[3]?.length || 0);

  const allPenaltyCardsExhausted =
    (!game.isTrump && game.type === "no_queens" && totalPenaltyCardsTaken >= 4) ||
    (!game.isTrump && game.type === "no_men" && totalPenaltyCardsTaken >= 8) ||
    (!game.isTrump && game.type === "no_hearts" && totalPenaltyCardsTaken >= 13);

  const shouldEndHandEarly = rifkiTaken || allPenaltyCardsExhausted;

  await roomRef.update({
    [`hands/${mySeatIndex}`]: updatedHand,
    trick,
    turnIndex: null, // El toplanırken kimse kart atamasın
    heartBroken: trickHasHeart,
    handPenaltyCards: newHandPenaltyCards,
    tricksWon: newTricksWon,
    remainingToPositive: newRemainingToPositive
  });

  setTimeout(async () => {
    // Bu arada el manuel bitirildiyse (veya durum değiştiyse) hiçbir şey yazma
    const latest = (await roomRef.once("value")).val();
    if (!latest || latest.status !== "playing" || latest.handNumber !== room.handNumber ||
        latest.trickNumber !== room.trickNumber) {
      return;
    }

    if (shouldEndHandEarly || room.trickNumber >= 13) {
      await finishHand(
        { ...room, heartBroken: trickHasHeart, remainingToPositive: newRemainingToPositive },
        newHandPoints
      );
    } else {
      await roomRef.update({
        trick: [],
        lastTrick: trick,
        trickNumber: room.trickNumber + 1,
        turnIndex: winner.seat,
        heartBroken: trickHasHeart,
        handPoints: newHandPoints,
        remainingToPositive: newRemainingToPositive
      });
    }
  }, 1100);
}

// El bittiğinde yazılacak alanlar (seçen oyuncunun puanı 2x). extraRow puan tablosu satırına eklenir.
function buildHandFinishFields(room, rawPoints, extraRow = {}) {
  const game = room.currentGame;
  const finalPoints = rawPoints.map((pts, idx) => (idx === game.selectorIndex ? pts * 2 : pts));

  const scoreboard = [...(room.scoreboard || [])];
  scoreboard.push({
    handNo: room.handNumber,
    gameLabel: game.label,
    selectorIndex: game.selectorIndex,
    is2x: true,
    points: finalPoints,
    ...extraRow
  });

  const nextHandNo = room.handNumber + 1;
  const fields = { scoreboard, trick: [], lastTrick: null, claim: null };
  if (nextHandNo > 20) {
    fields.status = "finished";
  } else {
    fields.status = "round_summary";
    fields.nextHandNo = nextHandNo;
    fields.summaryUntil = Date.now() + 2800;
  }
  return fields;
}

async function finishHand(room, rawPoints) {
  selectedCardId = null;
  premoveCardId = null;
  isPlayingCard = false;
  await roomRef.update(buildHandFinishFields(room, rawPoints));
}

// Sıra bana geldiyse ön hamle kartını oyna; kural dışıysa iptal et
function tryPlayPremove(room) {
  if (!premoveCardId) return;

  if (room.status !== "playing") {
    premoveCardId = null;
    return;
  }

  const myCards = (room.hands && room.hands[mySeatIndex]) || [];
  const card = myCards.find(c => c.id === premoveCardId);
  if (!card) {
    premoveCardId = null;
    return;
  }

  const trick = room.trick || [];
  if (room.turnIndex !== mySeatIndex || trick.length >= 4 || isPlayingCard) return;

  const cardId = premoveCardId;
  premoveCardId = null;

  const error = validateCardPlay(room, mySeatIndex, card);
  if (error) {
    // Bağlantı bekleniyorsa ön hamleyi koru, sonra tekrar denenir
    if (error.startsWith("Bağlantısı kopan") || error.startsWith("El açma oylaması")) {
      premoveCardId = cardId;
      return;
    }
    showToast(`Ön hamle iptal edildi: ${error}`);
    renderGameUI(room);
    return;
  }

  playCard(cardId);
}

// =========================================================
// KOZ ELLERİNDE ELİ AÇMA (kalan tüm elleri alacağını iddia etme)
// =========================================================
let lastClaimNoticeId = null; // Reddedilme bildirimini bir kez göstermek için

function getTricksPlayed(room) {
  return (room.tricksWon || [0, 0, 0, 0]).reduce((a, b) => a + (b || 0), 0);
}

// El açılabilir mi: koz eli, kart atma aşaması, masa boş (el arası), bekleyen oylama yok
function canClaim(room) {
  return room.status === "playing" &&
    room.currentGame?.isTrump &&
    (room.trick || []).length === 0 &&
    room.turnIndex != null &&
    room.claim?.status !== "pending" &&
    getTricksPlayed(room) < 13 &&
    ((room.hands && room.hands[mySeatIndex]) || []).length > 0;
}

function updateClaimUI(room) {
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
    const isMine = claim.seat === mySeatIndex;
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

  const remaining = 13 - getTricksPlayed(room);
  const claimerName = players[claim.seat]?.name || "?";
  const others = [0, 1, 2, 3].filter(s => s !== claim.seat);
  const votes = claim.votes || {};
  const voteStatus = others.map(s => {
    const v = votes[s];
    const label = v === true ? "✔ Kabul" : v === false ? "✖ Red" : "… Bekleniyor";
    return `<span class="claim-vote ${v === true ? "yes" : v === false ? "no" : ""}">${players[s]?.name || "?"}: ${label}</span>`;
  }).join("");

  const claimerCards = sortHand(room.hands?.[claim.seat] || []);
  const isClaimer = claim.seat === mySeatIndex;
  const myVote = votes[mySeatIndex];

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
      Herkes kabul ederse el biter ve kalan elin puanı (<strong>${remaining} × 50 = ${remaining * 50}</strong>)
      ${isClaimer ? "sana" : "el açan oyuncuya"} yazılır${room.currentGame.selectorIndex === claim.seat ? ", seçen oyuncu olduğu için 2x" : ""}.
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

async function startClaim() {
  document.getElementById("claim-confirm-modal").classList.add("hidden");
  const expectedHandNo = currentRoomData?.handNumber;
  try {
    const result = await roomRef.transaction(room => {
      if (!room) return room;
      if (room.handNumber !== expectedHandNo || room.status !== "playing" || !room.currentGame?.isTrump ||
          (room.trick || []).length > 0 || room.turnIndex == null || room.claim?.status === "pending") {
        return; // iptal
      }
      room.claim = {
        id: `${room.handNumber}-${Date.now()}`,
        seat: mySeatIndex,
        status: "pending",
        tricksPlayed: getTricksPlayed(room),
        votes: {}
      };
      room.openHands = { ...(room.openHands || {}), [mySeatIndex]: true };
      return room;
    });
    if (!result.committed) showToast("Şu an el açılamıyor, el arasında tekrar dene.");
  } catch (err) {
    console.error(err);
    showToast("El açılamadı, bağlantını kontrol et.");
  }
}

async function voteClaim(accept) {
  const claimId = currentRoomData?.claim?.id;
  try {
    await roomRef.transaction(room => {
      if (!room) return room;
      const claim = room.claim;
      if (!claim || claim.id !== claimId || claim.status !== "pending" || room.status !== "playing") return;
      if (claim.seat === mySeatIndex) return;

      claim.votes = { ...(claim.votes || {}), [mySeatIndex]: accept };

      if (!accept) {
        claim.status = "rejected";
        return room;
      }

      const others = [0, 1, 2, 3].filter(s => s !== claim.seat);
      if (!others.every(s => claim.votes[s] === true)) return room;

      // Herkes kabul etti: kalan tüm eller el açana yazılır ve el biter
      const remaining = 13 - getTricksPlayed(room);
      const game = room.currentGame;
      const handPoints = [...(room.handPoints || [0, 0, 0, 0])];
      handPoints[claim.seat] += remaining * 50;

      const tricksWon = [...(room.tricksWon || [0, 0, 0, 0])];
      tricksWon[claim.seat] += remaining;

      const remainingToPositive = [...(room.remainingToPositive || [0, 0, 0, 0])];
      const perTrick = claim.seat === game.selectorIndex ? 2 : 1;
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

async function cancelClaim() {
  const claimId = currentRoomData?.claim?.id;
  try {
    await roomRef.transaction(room => {
      if (!room) return room;
      const claim = room.claim;
      if (!claim || claim.id !== claimId || claim.status !== "pending" || claim.seat !== mySeatIndex) return;
      claim.status = "rejected";
      claim.cancelled = true;
      return room;
    });
  } catch (err) {
    console.error(err);
    showToast("İşlem yapılamadı, bağlantını kontrol et.");
  }
}

document.getElementById("btn-open-claim").addEventListener("click", () => {
  const room = currentRoomData;
  if (!room || !canClaim(room)) return;
  const remaining = 13 - getTricksPlayed(room);
  document.getElementById("claim-confirm-desc").innerHTML =
    `Kalan <strong>${remaining}</strong> elin hepsini senin alacağını iddia ediyorsun. ` +
    `Elin diğer oyunculara açılacak. Herkes kabul ederse el biter ve ${remaining * 50} puan sana yazılır. ` +
    `Biri reddederse elin açık olarak oynamaya devam edersin.`;
  document.getElementById("claim-confirm-modal").classList.remove("hidden");
});
document.getElementById("btn-cancel-claim").addEventListener("click", () => {
  document.getElementById("claim-confirm-modal").classList.add("hidden");
});
document.getElementById("btn-confirm-claim").addEventListener("click", startClaim);

// =========================================================
// ELİ MANUEL BİTİRME (hata olduğunda oyunu kurtarmak için)
// =========================================================
let manualFinishHandNo = null; // Modal hangi el için açıldı

function updateManualFinishUI(room) {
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

function openManualFinishModal() {
  const room = currentRoomData;
  if (!room || room.status !== "playing") return;

  const players = room.players || {};
  const game = room.currentGame;
  const handPoints = room.handPoints || [0, 0, 0, 0];
  manualFinishHandNo = room.handNumber;

  document.getElementById("manual-finish-desc").textContent =
    `${room.handNumber}. el — ${game?.label || ""}. Her oyuncunun bu elden alacağı puanı girin ` +
    `(seçen oyuncunun 2x'i dahil, son hali). Kutular şu ana kadarki puanlarla dolduruldu. ` +
    `Kaydedince el bitip puan tablosuna yazılır ve sıradaki el başlar.`;

  document.getElementById("manual-finish-inputs").innerHTML = [0, 1, 2, 3].map(i => {
    const isSelector = game && game.selectorIndex === i;
    const value = (handPoints[i] || 0) * (isSelector ? 2 : 1);
    return `
      <div>
        <label for="manual-pts-${i}">${players[i]?.name || `Oyuncu ${i + 1}`}${isSelector ? " (seçen, 2x)" : ""}</label>
        <input type="number" id="manual-pts-${i}" step="10" value="${value}" />
      </div>
    `;
  }).join("");

  document.getElementById("manual-finish-modal").classList.remove("hidden");
}

async function confirmManualFinish() {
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
    const result = await roomRef.transaction(room => {
      if (!room) return room;
      if (room.status !== "playing" || room.handNumber !== expectedHandNo) return; // iptal

      const game = room.currentGame || {};
      const scoreboard = [...(room.scoreboard || [])];
      scoreboard.push({
        handNo: room.handNumber,
        gameLabel: game.label || "?",
        selectorIndex: game.selectorIndex ?? null,
        is2x: true,
        manual: true,
        points
      });

      const nextHandNo = room.handNumber + 1;
      room.scoreboard = scoreboard;
      room.trick = null;
      room.lastTrick = null;
      room.turnIndex = null;
      room.claim = null;

      if (nextHandNo > 20) {
        room.status = "finished";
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

document.getElementById("btn-open-manual-finish").addEventListener("click", openManualFinishModal);
document.getElementById("btn-close-manual-finish").addEventListener("click", () => {
  document.getElementById("manual-finish-modal").classList.add("hidden");
  manualFinishHandNo = null;
});
document.getElementById("btn-confirm-manual-finish").addEventListener("click", confirmManualFinish);

// =========================================================
// 8. ARAYÜZ (UI) & SEÇİM MODALLARI RENDER
// =========================================================
function renderSeatExtras(room, seatIdx) {
  const game = room.currentGame;
  if (!game) return "";

  let html = "";

  // El açan oyuncunun kartları diğer oyunculara açık gösterilir
  if (room.openHands?.[seatIdx] && seatIdx !== mySeatIndex && room.status === "playing") {
    const openCards = sortHand(room.hands?.[seatIdx] || []);
    if (openCards.length > 0) {
      html += `<div class="open-hand-label">Açık El</div>
        <div class="penalty-cards open-hand-cards">${openCards.map(renderMiniCardHTML).join("")}</div>`;
    }
  }

  if (game.isTrump || game.type === "no_tricks") {
    const count = room.tricksWon?.[seatIdx] ?? 0;
    html += `<div><span class="tricks-pill">Alınan El: ${count}</span></div>`;
  }

  if (game.isTrump && room.handNumber >= 13) {
    const rem = room.remainingToPositive?.[seatIdx] ?? 0;
    if (rem > 0) {
      html += `<div><span class="plus-target-pill">+ İçin Koz: ${rem}</span></div>`;
    } else {
      html += `<div><span class="plus-target-pill done">+ Puanda</span></div>`;
    }
  }

  if (!game.isTrump && ["no_hearts", "no_men", "no_queens"].includes(game.type)) {
    // Oyuncuya doğru uçmakta olan kartlar, animasyon bitene kadar gösterilmez
    const cards = (room.handPenaltyCards?.[seatIdx] || []).filter(c => !flyingPenaltyIds.has(c.id));
    if (cards.length > 0) {
      html += `<div class="penalty-cards">${cards.map(renderMiniCardHTML).join("")}</div>`;
    }
  }

  return html;
}

function renderRemainingPenaltiesBar(room) {
  const game = room.currentGame;
  if (!game || game.isTrump || !["no_hearts", "no_men", "no_queens"].includes(game.type)) {
    return "";
  }

  const remCards = getRemainingPenaltyCards(room);
  const titleMap = {
    no_hearts: "Kalan Kupalar",
    no_men: "Kalan Erkekler",
    no_queens: "Kalan Kızlar"
  };

  return `
    <div class="remaining-penalties-bar">
      <span><strong>${titleMap[game.type]} (${remCards.length}):</strong></span>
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

// =========================================================
// BİTEN EL: ŞEFFAFLAŞMA & CEZA KARTLARININ ALANA UÇMASI
// =========================================================
const TRICK_SHOW_MS = 500;   // 4. kart atıldıktan sonra kartların net göründüğü süre
const PENALTY_FLY_MS = 700;  // Ceza kartlarının oyuncuya uçuş süresi
let completedTrickKey = null;
let completedTrickAt = 0;
const flyingPenaltyIds = new Set();

function getSeatMap() {
  return {
    bottom: mySeatIndex,
    right: (mySeatIndex + 1) % 4,
    top: (mySeatIndex + 2) % 4,
    left: (mySeatIndex + 3) % 4
  };
}

function getSeatPosition(seat) {
  const map = getSeatMap();
  return Object.keys(map).find(pos => map[pos] === seat);
}

// Bu elde (trick) alan oyuncuya giden ceza kartları
function getTrickPenaltyCards(trick, game, trickNumber) {
  if (!game || game.isTrump) return [];
  const cards = trick.map(t => t.card);
  switch (game.type) {
    case "no_hearts": return cards.filter(c => c.suit === "H");
    case "no_men":    return cards.filter(c => c.rank === 11 || c.rank === 13);
    case "no_queens": return cards.filter(c => c.rank === 12);
    case "rifki":     return cards.filter(c => c.suit === "H" && c.rank === 13);
    case "no_tricks": return cards;
    case "last_two":  return trickNumber >= 12 ? cards : [];
    default:          return [];
  }
}

// 4 kart tamamlanınca: kısa süre net göster, sonra şeffaflaştır ve ceza kartlarını uçur.
// Dönüş: tamamlanmış el şu an şeffaf mı gösterilmeli
function trackCompletedTrick(room) {
  const trick = room.trick || [];
  if (room.status !== "playing" || trick.length < 4) return false;

  const key = `${room.handNumber}#${room.trickNumber}#` + trick.map(t => `${t.seat}:${t.card.id}`).join("|");
  if (key === completedTrickKey) {
    return Date.now() - completedTrickAt >= TRICK_SHOW_MS;
  }

  completedTrickKey = key;
  completedTrickAt = Date.now();

  const winner = getTrickWinner(trick, room.currentGame);
  const penaltyCards = getTrickPenaltyCards(trick, room.currentGame, room.trickNumber);
  penaltyCards.forEach(c => flyingPenaltyIds.add(c.id));

  setTimeout(() => {
    if (completedTrickKey !== key) return;
    document.querySelectorAll(".center-felt .trick-slot").forEach(slot => {
      if (slot.querySelector(".card")) slot.classList.add("finished");
    });
    animatePenaltyCards(penaltyCards, trick, winner.seat);
  }, TRICK_SHOW_MS);

  return false;
}

function animatePenaltyCards(penaltyCards, trick, winnerSeat) {
  const done = () => {
    penaltyCards.forEach(c => flyingPenaltyIds.delete(c.id));
    if (currentRoomData && document.getElementById("game-screen").classList.contains("active")) {
      renderGameUI(currentRoomData);
    }
  };
  if (penaltyCards.length === 0) return;

  const winnerPos = getSeatPosition(winnerSeat);
  const target = document.querySelector(
    winnerPos === "bottom" ? "#seat-bottom .player-badge" : `#seat-${winnerPos} .player-badge`
  );
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!target || reduceMotion) return done();

  const tRect = target.getBoundingClientRect();
  const tx = tRect.left + tRect.width / 2;
  const ty = tRect.top + tRect.height / 2;

  const animations = penaltyCards.map((card, i) => {
    const play = trick.find(t => t.card.id === card.id);
    const source = play && document.querySelector(`#trick-${getSeatPosition(play.seat)} .card`);
    if (!source) return Promise.resolve();

    const sRect = source.getBoundingClientRect();
    const clone = source.cloneNode(true);
    clone.classList.add("flying-card");
    Object.assign(clone.style, {
      left: `${sRect.left}px`,
      top: `${sRect.top}px`,
      width: `${sRect.width}px`,
      height: `${sRect.height}px`
    });
    document.body.appendChild(clone);

    const dx = tx - (sRect.left + sRect.width / 2);
    const dy = ty - (sRect.top + sRect.height / 2);
    const anim = clone.animate([
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.85}px, ${dy * 0.85}px) scale(0.55)`, opacity: 1, offset: 0.8 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0 }
    ], { duration: PENALTY_FLY_MS, delay: i * 70, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" });

    return anim.finished.catch(() => {}).finally(() => clone.remove());
  });

  Promise.all(animations).then(() => {
    done();
    target.classList.add("penalty-hit");
    setTimeout(() => target.classList.remove("penalty-hit"), 450);
  });
}

// =========================================================
// SON EL BUTONU (sürüklenebilir, üzerine gelince 4 kartı açar)
// =========================================================
const LAST_TRICK_POS_KEY = "king.lastTrickPos"; // Konum bu cihazda saklanır
let lastTrickRenderedKey = null;
let lastTrickPinned = false;
let lastTrickHideTimer = null;

function updateLastTrickWidget(room) {
  const widget = document.getElementById("last-trick-widget");
  const btn = document.getElementById("last-trick-btn");
  const popover = document.getElementById("last-trick-popover");

  if (room.status !== "playing") {
    widget.classList.add("hidden");
    hideLastTrickPopover(true);
    lastTrickRenderedKey = null;
    return;
  }

  const wasHidden = widget.classList.contains("hidden");
  widget.classList.remove("hidden");
  if (wasHidden) applyLastTrickPosition();

  const lastTrick = Array.isArray(room.lastTrick) ? room.lastTrick : [];
  const hasTrick = lastTrick.length > 0;
  btn.classList.toggle("empty", !hasTrick);
  if (!hasTrick) hideLastTrickPopover(true);

  const key = lastTrick.map(t => `${t.seat}:${t.card.id}`).join("|");
  if (key === lastTrickRenderedKey) return;
  lastTrickRenderedKey = key;

  if (!hasTrick) {
    popover.innerHTML = "";
    return;
  }

  const players = room.players || {};
  const winner = getTrickWinner(lastTrick, room.currentGame);
  // Oyuncunun bakış açısına göre: kendisi güney, karşısı kuzey, sağı doğu, solu batı
  const seatMap = getSeatMap();
  const directions = [
    { pos: "top", cls: "dir-north" },
    { pos: "left", cls: "dir-west" },
    { pos: "right", cls: "dir-east" },
    { pos: "bottom", cls: "dir-south" }
  ];
  popover.innerHTML = `
    <div class="last-trick-popover-title">Son El</div>
    <div class="last-trick-compass">
      ${directions.map(({ pos, cls }) => {
        const seat = seatMap[pos];
        const item = lastTrick.find(t => t.seat === seat);
        if (!item) return "";
        const isWinner = seat === winner.seat;
        const name = seat === mySeatIndex ? "Sen" : (players[seat]?.name || "?");
        return `
          <div class="last-trick-item ${cls} ${isWinner ? "winner" : ""}">
            ${renderCardHTML(item.card, false, false)}
            <div class="last-trick-name">${name}</div>
            ${isWinner ? `<div class="last-trick-won">Aldı</div>` : ""}
          </div>
        `;
      }).join("")}
    </div>
  `;
  if (!popover.classList.contains("hidden")) positionLastTrickPopover();
}

function showLastTrickPopover() {
  clearTimeout(lastTrickHideTimer);
  const btn = document.getElementById("last-trick-btn");
  const popover = document.getElementById("last-trick-popover");
  if (btn.classList.contains("empty")) return;
  popover.classList.remove("hidden");
  positionLastTrickPopover();
}

function hideLastTrickPopover(force = false) {
  clearTimeout(lastTrickHideTimer);
  if (lastTrickPinned && !force) return;
  if (force) lastTrickPinned = false;
  document.getElementById("last-trick-popover").classList.add("hidden");
}

// Açılan kartları butonun üstüne (yer yoksa altına) ve ekranın içinde kalacak şekilde yerleştir
function positionLastTrickPopover() {
  const btnRect = document.getElementById("last-trick-btn").getBoundingClientRect();
  const popover = document.getElementById("last-trick-popover");
  const pRect = popover.getBoundingClientRect();
  const margin = 8;

  let top = btnRect.top - pRect.height - margin;
  if (top < margin) top = btnRect.bottom + margin;
  top = Math.min(Math.max(margin, top), window.innerHeight - pRect.height - margin);

  let left = btnRect.left + btnRect.width / 2 - pRect.width / 2;
  left = Math.min(Math.max(margin, left), window.innerWidth - pRect.width - margin);

  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function readLastTrickPosition() {
  try {
    const pos = JSON.parse(localStorage.getItem(LAST_TRICK_POS_KEY));
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) return pos;
  } catch (e) { /* geçersiz kayıt: varsayılana dön */ }
  return null;
}

// Konum ekran oranı olarak saklanır; pencere boyutu değişince de ekranın içinde kalır
function applyLastTrickPosition(pos = readLastTrickPosition()) {
  const widget = document.getElementById("last-trick-widget");
  const w = widget.offsetWidth || 90;
  const h = widget.offsetHeight || 40;
  const maxX = Math.max(0, window.innerWidth - w);
  const maxY = Math.max(0, window.innerHeight - h);

  const x = pos ? pos.x * window.innerWidth : maxX - 16; // varsayılan: sağ alt, masa ile kendi ismin arası
  const y = pos ? pos.y * window.innerHeight : window.innerHeight * 0.72;

  widget.style.left = `${Math.min(Math.max(0, x), maxX)}px`;
  widget.style.top = `${Math.min(Math.max(0, y), maxY)}px`;
}

function setupLastTrickWidget() {
  const widget = document.getElementById("last-trick-widget");
  const btn = document.getElementById("last-trick-btn");
  const popover = document.getElementById("last-trick-popover");
  let drag = null;

  // Fare ile üzerine gelince aç, çıkınca kapat
  [btn, popover].forEach(el => {
    el.addEventListener("pointerenter", e => {
      if (e.pointerType === "mouse" && !drag?.moved) showLastTrickPopover();
    });
    el.addEventListener("pointerleave", e => {
      if (e.pointerType === "mouse") {
        lastTrickHideTimer = setTimeout(() => hideLastTrickPopover(), 150);
      }
    });
  });

  // Sürükle-bırak (fare ve dokunmatik); sürüklemeden tıklamak kartları sabitler/kapatır
  btn.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const rect = widget.getBoundingClientRect();
    drag = { startX: e.clientX, startY: e.clientY, offX: e.clientX - rect.left, offY: e.clientY - rect.top, moved: false };
    btn.setPointerCapture(e.pointerId);
  });

  btn.addEventListener("pointermove", e => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      widget.classList.add("dragging");
      hideLastTrickPopover(true);
    }
    applyLastTrickPosition({
      x: (e.clientX - drag.offX) / window.innerWidth,
      y: (e.clientY - drag.offY) / window.innerHeight
    });
  });

  const endDrag = e => {
    if (!drag) return;
    const wasDrag = drag.moved;
    drag = null;
    widget.classList.remove("dragging");
    if (btn.hasPointerCapture(e.pointerId)) btn.releasePointerCapture(e.pointerId);

    if (wasDrag) {
      const rect = widget.getBoundingClientRect();
      localStorage.setItem(LAST_TRICK_POS_KEY, JSON.stringify({
        x: rect.left / window.innerWidth,
        y: rect.top / window.innerHeight
      }));
      return;
    }

    if (e.type !== "pointerup") return;
    // Tıklama: kartları açık sabitle / kapat (dokunmatik ekranlarda açmanın yolu)
    if (lastTrickPinned) {
      hideLastTrickPopover(true);
    } else {
      lastTrickPinned = true;
      showLastTrickPopover();
    }
  };
  btn.addEventListener("pointerup", endDrag);
  btn.addEventListener("pointercancel", endDrag);

  // Dışarı tıklayınca sabitlenmiş kartları kapat
  document.addEventListener("pointerdown", e => {
    if (lastTrickPinned && !widget.contains(e.target)) hideLastTrickPopover(true);
  });

  window.addEventListener("resize", () => {
    if (widget.classList.contains("hidden")) return;
    applyLastTrickPosition();
    if (!popover.classList.contains("hidden")) positionLastTrickPopover();
  });
}

setupLastTrickWidget();

function renderGameUI(room) {
  const players = room.players || {};

  document.getElementById("hud-room-code").textContent = room.code;
  document.getElementById("hud-mode").textContent = MODE_LABELS.super_bloody;
  document.getElementById("hud-hand-no").textContent = `${Math.min(room.handNumber, 20)}/20`;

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

  const me = players[mySeatIndex];
  const isMyTurn = room.status === "playing" && room.turnIndex === mySeatIndex;
  if (!isMyTurn) selectedCardId = null;
  document.getElementById("seat-bottom").innerHTML = `
    <div class="player-badge ${isMyTurn ? "turn my-turn-pulse" : ""}">
      <strong>${me?.name || "Sen"} (Sen)</strong>
      ${renderSeatExtras(room, mySeatIndex)}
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
  const myCards = (room.hands && room.hands[mySeatIndex]) || [];
  if (selectedCardId && !myCards.some(c => c.id === selectedCardId)) {
    selectedCardId = null;
  }
  if (premoveCardId && !myCards.some(c => c.id === premoveCardId)) {
    premoveCardId = null;
  }
  myHandEl.innerHTML = myCards
    .map(c => renderCardHTML(c, true, c.id === selectedCardId, c.id === premoveCardId))
    .join("");
  myHandEl.querySelectorAll(".card").forEach(el => {
    el.addEventListener("click", () => handleCardClick(el.dataset.cardId));
  });

  updateBannerAndModals(room);
  updateManualFinishUI(room);
  updateClaimUI(room);
  updateLastTrickWidget(room);
}

function renderSequenceTracker(room) {
  const tracker = document.getElementById("sequence-tracker");
  const players = room.players || {};

  if (room.handNumber <= 12 && room.plannedPenalties?.length) {
    tracker.classList.remove("hidden");
    tracker.innerHTML = room.plannedPenalties.map((item, idx) => {
      const handNo = idx + 1;
      const cls = handNo < room.handNumber ? "done" : handNo === room.handNumber ? "current" : "";
      return `<span class="seq-item ${cls}">${handNo}. ${item.label} (${players[item.selectorIndex]?.name})</span>`;
    }).join("");
    return;
  }

  if (room.handNumber >= 13 && room.plannedTrumps?.length) {
    tracker.classList.remove("hidden");
    tracker.innerHTML = room.plannedTrumps.map((item, idx) => {
      const handNo = 13 + idx;
      const cls = handNo < room.handNumber ? "done" : handNo === room.handNumber ? "current" : "";
      return `<span class="seq-item ${cls}">${idx + 1}. ${item.label} (${players[item.selectorIndex]?.name})</span>`;
    }).join("");
    return;
  }

  tracker.classList.add("hidden");
}

function updateBannerAndModals(room) {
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
    return;
  }

  if (room.status === "draft_penalties") {
    const selIdx = Number(room.selectorIndex ?? 0);
    const selName = players[selIdx]?.name || "Oyuncu";
    banner.textContent = `Ceza Sıralaması Belirleniyor — Sıra: ${selName}`;

    if (selIdx === Number(mySeatIndex)) {
      openDraftPenaltyModal(room);
    } else {
      modal.classList.add("hidden");
    }
    return;
  }

  if (room.status === "draft_trumps") {
    const selIdx = Number(room.selectorIndex ?? 0);
    const selName = players[selIdx]?.name || "Oyuncu";
    banner.textContent = `8 Turluk Koz Sıralaması Belirleniyor — Sıra: ${selName}`;

    if (selIdx === Number(mySeatIndex)) {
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

function openDraftPenaltyModal(room) {
  const modal = document.getElementById("selection-modal");
  const planned = room.plannedPenalties || [];
  const counts = room.penaltyCounts || {};

  document.getElementById("modal-title").textContent = `Ceza Oyunu Seç (${planned.length + 1}/12)`;
  document.getElementById("modal-desc").textContent =
    "Sadece kalan cezalar listelenir. Kendi seçtiğin ceza elinde yediğin cezalar 2x yazılır.";
  document.getElementById("modal-history").innerHTML = "";

  const optsEl = document.getElementById("modal-options");
  optsEl.innerHTML = "";

  Object.values(PENALTY_GAMES).forEach(g => {
    const used = counts[g.id] || 0;
    if (used < g.maxQuota) {
      const btn = document.createElement("button");
      btn.className = "option-btn";
      btn.textContent = `${g.label} (Kalan: ${g.maxQuota - used})`;
      btn.onclick = async () => {
        const nextPlanned = [...planned, { type: g.id, label: g.label, selectorIndex: mySeatIndex }];
        const nextCounts = { ...counts, [g.id]: used + 1 };

        if (nextPlanned.length >= 12) {
          await roomRef.update({
            plannedPenalties: nextPlanned,
            penaltyCounts: nextCounts
          });
          await dealCardsAndStartSelection(
            { ...room, plannedPenalties: nextPlanned, penaltyCounts: nextCounts },
            1,
            0
          );
        } else {
          await roomRef.update({
            plannedPenalties: nextPlanned,
            penaltyCounts: nextCounts,
            selectorIndex: (mySeatIndex + 1) % 4
          });
        }
      };
      optsEl.appendChild(btn);
    }
  });

  modal.classList.remove("hidden");
}

function openDraftTrumpModal(room) {
  const modal = document.getElementById("selection-modal");
  const planned = room.plannedTrumps || [];
  const players = room.players || {};

  document.getElementById("modal-title").textContent = `Koz Türü Seç (${planned.length + 1}/8)`;
  document.getElementById("modal-desc").textContent =
    "12 ceza bitti! Sırayla 2 tur koz seçiliyor. Kendi koz turunda aldığın eller 2x yazılır.";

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
      const nextPlanned = [...planned, { type: t.id, label: t.label, suit: t.suit, selectorIndex: mySeatIndex }];

      if (nextPlanned.length >= 8) {
        await roomRef.update({ plannedTrumps: nextPlanned });
        await dealCardsAndStartSelection(
          { ...room, plannedTrumps: nextPlanned },
          13,
          0
        );
      } else {
        await roomRef.update({
          plannedTrumps: nextPlanned,
          selectorIndex: (mySeatIndex + 1) % 4
        });
      }
    };
    optsEl.appendChild(btn);
  });

  modal.classList.remove("hidden");
}

// =========================================================
// 9. PUAN TABLOSU POP-UP
// =========================================================
document.getElementById("btn-open-scoreboard").addEventListener("click", () => {
  if (!currentRoomData) return;
  renderScoreboard(currentRoomData);
  document.getElementById("scoreboard-modal").classList.remove("hidden");
});

document.getElementById("btn-close-scoreboard").addEventListener("click", () => {
  document.getElementById("scoreboard-modal").classList.add("hidden");
});

function renderScoreboard(room) {
  const players = room.players || {};
  const board = room.scoreboard || [];
  const table = document.getElementById("scoreboard-table");

  table.querySelector("thead").innerHTML = `
    <tr>
      <th>El</th>
      <th>Oyun</th>
      <th>${players[0]?.name || "1"}</th>
      <th>${players[1]?.name || "2"}</th>
      <th>${players[2]?.name || "3"}</th>
      <th>${players[3]?.name || "4"}</th>
    </tr>
  `;

  const totals = [0, 0, 0, 0];
  table.querySelector("tbody").innerHTML = board.map(row => {
    row.points.forEach((p, idx) => (totals[idx] += p));
    return `
      <tr>
        <td>${row.handNo}</td>
        <td>${row.gameLabel}${row.manual ? `<span class="manual-tag">(manuel)</span>` : ""}${row.claimedBy != null ? `<span class="claim-tag">(${(room.players || {})[row.claimedBy]?.name || "?"} el açtı)</span>` : ""}</td>
        ${row.points.map((pts, idx) => {
          const is2xCell = row.is2x && row.selectorIndex === idx;
          return `<td>${pts}${is2xCell ? `<span class="x2-tag">2x</span>` : ""}</td>`;
        }).join("")}
      </tr>
    `;
  }).join("");

  table.querySelector("tfoot").innerHTML = `
    <tr>
      <td colspan="2">TOPLAM</td>
      <td>${totals[0]}</td>
      <td>${totals[1]}</td>
      <td>${totals[2]}</td>
      <td>${totals[3]}</td>
    </tr>
  `;
}
