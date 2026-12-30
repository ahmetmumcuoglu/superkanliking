// =========================================================
// KING — OYUN KURALLARI & MOD TANIMLARI
// Bu dosya DOM'a ve Firebase'e bağlı değildir: saf kural fonksiyonları
// içerir ve Node ile test edilebilir. Yeni bir mod eklemek için MODES'a
// yeni bir tanım, yeni bir oyun türü için GAME_TYPES'a yeni bir kayıt ekle.
// =========================================================

// ---------------------------------------------------------
// KART SABİTLERİ
// ---------------------------------------------------------
export const SUITS = ["S", "H", "D", "C"]; // Maça, Kupa, Karo, Sinek
export const SUIT_SYMBOLS = { S: "♠", H: "♥", D: "♦", C: "♣" };
export const SUIT_NAMES = { S: "Maça", H: "Kupa", D: "Karo", C: "Sinek" };
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // 11:J, 12:Q, 13:K, 14:A
export const RANK_LABELS = { 11: "J", 12: "Q", 13: "K", 14: "A" };
export const PLAYER_COUNT = 4;
export const TRICKS_PER_HAND = 13; // Her oyuncuya 13 kart, bir oyun 13 el (trick) sürer

export const isHeart = c => c.suit === "H";
export const isMan = c => c.rank === 11 || c.rank === 13;   // J, K
export const isQueen = c => c.rank === 12;
export const isRifki = c => c.suit === "H" && c.rank === 13; // K♥

// Sıralı (karıştırılmamış) tam deste
export function fullDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ suit, rank, id: `${suit}_${rank}` });
  }
  return deck;
}

// ---------------------------------------------------------
// OYUN TÜRLERİ
// Her ceza oyununun kuralları tek yerde. Puan değerleri moda göre
// değişebileceği için burada değil, MODES[...].points içinde durur.
//
//   penaltyCard(card)    Alanın hanesine yazılan ceza kartı mı (yoksa null)
//   trackPenaltyCards    Ceza kartları oyuncu kutusunda/kalan listesinde gösterilir;
//                        hepsi alınınca oyun erken biter
//   remainingTitle       "Kalan ..." listesinin başlığı
//   endsWhenTaken        Ceza kartı alınınca oyun hemen biter (Rıfkı)
//   heartsLeadRestricted Kupa kırılmadan, elde başka renk varken kupayla başlanmaz
//   mustDiscard          Yerdeki renk elde yoksa atılması zorunlu kart
//   mustPlayUnder        Renge uyarken: elde, yerdeki en büyük karttan küçük (yani eli almayacak)
//                        bir ceza kartı varsa ceza kartı atmak zorunlu
//   showTricksWon        Oyuncu kutusunda "Alınan El" sayısı gösterilir
//   trickPoints(trick, ctx)  Bir eli alanın aldığı puan; ctx = { points, trickNumber }
// ---------------------------------------------------------
export const GAME_TYPES = {
  no_hearts: {
    label: "Kupa Almaz",
    penaltyCard: isHeart,
    trackPenaltyCards: true,
    remainingTitle: "Kalan Kupalar",
    heartsLeadRestricted: true,
    mustDiscard: {
      test: isHeart,
      message: leadSuit => `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için elindeki Kupa kartıyla çakmalısın!`
    },
    trickPoints: (trick, ctx) => trick.filter(t => isHeart(t.card)).length * ctx.points
  },
  no_men: {
    label: "Erkek Almaz",
    penaltyCard: isMan,
    trackPenaltyCards: true,
    remainingTitle: "Kalan Erkekler",
    mustDiscard: {
      test: isMan,
      message: leadSuit => `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için çakarken elindeki Erkek (J/K) kartını atmalısın!`
    },
    mustPlayUnder: {
      test: isMan,
      message: leadSuit => `Yerde daha büyük ${SUIT_NAMES[leadSuit]} var, elindeki ${SUIT_NAMES[leadSuit]} Erkeğini (J/K) atmalısın!`
    },
    trickPoints: (trick, ctx) => trick.filter(t => isMan(t.card)).length * ctx.points
  },
  no_queens: {
    label: "Kız Almaz",
    penaltyCard: isQueen,
    trackPenaltyCards: true,
    remainingTitle: "Kalan Kızlar",
    mustDiscard: {
      test: isQueen,
      message: leadSuit => `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için çakarken elindeki Kız (Q) kartını atmalısın!`
    },
    mustPlayUnder: {
      test: isQueen,
      message: leadSuit => `Yerde daha büyük ${SUIT_NAMES[leadSuit]} var, elindeki ${SUIT_NAMES[leadSuit]} Kızını (Q) atmalısın!`
    },
    trickPoints: (trick, ctx) => trick.filter(t => isQueen(t.card)).length * ctx.points
  },
  rifki: {
    label: "Rıfkı (K♥)",
    penaltyCard: isRifki,
    endsWhenTaken: true,
    heartsLeadRestricted: true,
    mustDiscard: {
      test: isHeart,
      message: leadSuit => `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için elindeki Kupa kartıyla çakmalısın!`
    },
    trickPoints: (trick, ctx) => (trick.some(t => isRifki(t.card)) ? ctx.points : 0)
  },
  last_two: {
    label: "Son İki",
    trickPoints: (trick, ctx) => (ctx.trickNumber > TRICKS_PER_HAND - 2 ? ctx.points : 0)
  },
  no_tricks: {
    label: "El Almaz",
    showTricksWon: true,
    trickPoints: (trick, ctx) => ctx.points
  }
};

// Koz oyunları (renk dışında kuralları ortak)
export const TRUMP_GAMES = {
  trump_S: { id: "trump_S", label: "Koz Maça ♠", suit: "S" },
  trump_H: { id: "trump_H", label: "Koz Kupa ♥", suit: "H" },
  trump_D: { id: "trump_D", label: "Koz Karo ♦", suit: "D" },
  trump_C: { id: "trump_C", label: "Koz Sinek ♣", suit: "C" }
};

export const TRUMP_RULES = {
  showTricksWon: true,
  trumpLeadRestricted: true,     // Koz kırılmadan (yere koz düşmeden), elde başka renk varken kozla başlanmaz
  mustOvertakeOnTrumpLead: true, // Yere koz açılınca elde daha büyük koz varsa yükseltmek zorunlu
  mustRuffWhenVoid: true,        // Yerdeki renk yoksa elde koz varsa kozla çakmak zorunlu
  trickPoints: (trick, ctx) => ctx.points
};

// Oynanan oyunun (room.currentGame) kurallarını döndürür
export function getGameRules(game) {
  if (!game) return null;
  return game.isTrump ? TRUMP_RULES : GAME_TYPES[game.type] || null;
}

// Oyunun puan anahtarı: ceza oyunlarında türü, koz oyunlarında "trump"
export function getPointsKey(game) {
  return game.isTrump ? "trump" : game.type;
}

// ---------------------------------------------------------
// MODLAR
//   selection          Oyun seçim akışı. "draft_upfront": önce tüm cezalar,
//                      sonra tüm kozlar oyun başında sırayla seçilir.
//                      "per_hand": kartlar dağıtılır, sırası gelen oyuncu eline bakıp
//                      o elin oyununu seçer; ceza ve koz elleri karışık gidebilir
//   trumpFreeHands     (per_hand) Koz seçilemeyen ilk el sayısı
//   penaltyHands       Ceza oyunu sayısı (draft_upfront'ta ilk N el)
//   trumpHands         Koz oyunu sayısı (draft_upfront'ta sonraki M el)
//   penaltyQuota       Her ceza oyununun en fazla kaç kez seçilebileceği
//                      (sıra, seçim penceresindeki sırayı belirler)
//   selectorMultiplier Oyunu seçen oyuncunun o oyundaki puan çarpanı
//   showPositiveTarget Koz ellerinde "+ için kalan koz" göstergesi
//   points             Ceza oyunlarında kart/el başına puan, kozda el başına puan
// ---------------------------------------------------------
const STANDARD_POINTS = {
  no_hearts: -30,  // kupa başına
  no_men: -60,     // erkek başına
  no_queens: -100, // kız başına
  rifki: -320,
  last_two: -180,  // son iki elin her biri
  no_tricks: -50,  // el başına
  trump: 50        // koz oyununda el başına
};

export const MODES = {
  super_bloody: {
    id: "super_bloody",
    label: "Süper Kanlı Mod",
    summary: "12 Ceza + 8 Koz, 2x Seçim",
    selection: "draft_upfront",
    penaltyHands: 12,
    trumpHands: 8,
    penaltyQuota: { no_hearts: 2, no_men: 2, no_queens: 2, rifki: 2, last_two: 2, no_tricks: 2 },
    selectorMultiplier: 2,
    showPositiveTarget: true,
    points: STANDARD_POINTS
  },
  classic: {
    id: "classic",
    label: "Klasik King",
    summary: "12 Ceza + 8 Koz, her elin oyununu sırası gelen eline bakıp seçer, 2x yok",
    selection: "per_hand",
    trumpFreeHands: 4, // ilk tur koz yok
    penaltyHands: 12,
    trumpHands: 8,
    penaltyQuota: { no_hearts: 2, no_men: 2, no_queens: 2, rifki: 2, last_two: 2, no_tricks: 2 },
    selectorMultiplier: 1,
    showPositiveTarget: true,
    points: STANDARD_POINTS
  }
};

export const DEFAULT_MODE_ID = "super_bloody";

export function getMode(room) {
  return MODES[room && room.mode] || MODES[DEFAULT_MODE_ID];
}

export function getTotalHands(mode) {
  return mode.penaltyHands + mode.trumpHands;
}

export function isPerHandSelection(mode) {
  return mode.selection === "per_hand";
}

// Oyuncular tamamlanınca odanın geçeceği ilk aşama
export function getStartStatus(mode) {
  return isPerHandSelection(mode) ? "select_game" : "draft_penalties";
}

// getFirstTrumpHand / isTrumpHand yalnızca sırası baştan belli (draft_upfront) modlar içindir;
// oynanmış bir elin türü için isTrumpRow kullanılır
export function getFirstTrumpHand(mode) {
  return mode.penaltyHands + 1;
}

export function isTrumpHand(mode, handNumber) {
  return handNumber > mode.penaltyHands;
}

// Puan tablosu satırı koz eli mi (isTrump alanı olmayan eski satırlarda el numarasına bakılır)
export function isTrumpRow(mode, row) {
  return row.isTrump ?? isTrumpHand(mode, row.handNo);
}

// ---------------------------------------------------------
// KURAL FONKSİYONLARI
// ---------------------------------------------------------

// Bir elde (trick) kartı alan oyuncunun kaydını döndürür: { seat, card }
export function getTrickWinner(trick, game) {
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

// Kart atılabilir mi? Atılamıyorsa oyuncuya gösterilecek mesajı, atılabiliyorsa null döndürür
export function validateCardPlay(room, seatIndex, card) {
  const players = room.players || {};
  for (let i = 0; i < PLAYER_COUNT; i++) {
    if (!players[i] || !players[i].online) {
      return "Bağlantısı kopan oyuncunun odaya dönmesi bekleniyor.";
    }
  }

  if (room.status !== "playing") return "Şu an kart atma aşamasında değiliz.";
  if (room.claim && room.claim.status === "pending") return "El açma oylaması sürüyor, sonucu bekleniyor.";
  const trick = room.trick || [];
  if (trick.length >= PLAYER_COUNT) return "El toplanıyor, bekle...";
  if (room.turnIndex !== seatIndex) return "Sıra sende değil!";

  return getCardRuleError(room, seatIndex, card);
}

// Yalnızca oyun kuralı (renk takibi, koz, kupa kısıtı) açısından kartın atılabilirliği;
// sıra / bağlantı / oylama gibi anlık durumlara bakmaz.
export function getCardRuleError(room, seatIndex, card) {
  const trick = room.trick || [];
  const myCards = (room.hands && room.hands[seatIndex]) || [];
  const game = room.currentGame;
  const rules = getGameRules(game) || {};

  // Eli başlatan kart
  if (trick.length === 0) {
    if (rules.heartsLeadRestricted && isHeart(card) && !room.heartBroken) {
      if (myCards.some(c => !isHeart(c))) {
        return "Kupa yere düşmeden veya çakılmadan, elinde başka renk varken Kupa ile başlayamazsın!";
      }
    }
    if (rules.trumpLeadRestricted && card.suit === game.trumpSuit && !room.trumpBroken) {
      if (myCards.some(c => c.suit !== game.trumpSuit)) {
        return "Koz kırılmadan (biri kozla çakmadan), elinde başka renk varken kozla başlayamazsın!";
      }
    }
    return null;
  }

  const leadSuit = trick[0].card.suit;

  // Yerdeki renk elde varsa
  if (myCards.some(c => c.suit === leadSuit)) {
    if (card.suit !== leadSuit) {
      return `Yere ${SUIT_NAMES[leadSuit]} oynandı, elindeki ${SUIT_NAMES[leadSuit]} kartını atmalısın!`;
    }

    if (rules.mustOvertakeOnTrumpLead && leadSuit === game.trumpSuit) {
      const highestTrumpOnTable = Math.max(
        ...trick.filter(t => t.card.suit === game.trumpSuit).map(t => t.card.rank)
      );
      const hasHigherTrump = myCards.some(c => c.suit === game.trumpSuit && c.rank > highestTrumpOnTable);
      if (hasHigherTrump && card.rank <= highestTrumpOnTable) {
        return "Koz oyununda yere ilk koz atıldığında elindeki daha büyük kozla yükseltmek zorundasın!";
      }
    }

    if (rules.mustPlayUnder) {
      const { test, message } = rules.mustPlayUnder;
      const highestOnTable = Math.max(...trick.filter(t => t.card.suit === leadSuit).map(t => t.card.rank));
      const canGoUnder = myCards.some(c => c.suit === leadSuit && test(c) && c.rank < highestOnTable);
      if (canGoUnder && !test(card)) return message(leadSuit);
    }
    return null;
  }

  // Yerdeki renk elde yoksa
  if (rules.mustRuffWhenVoid) {
    const hasTrump = myCards.some(c => c.suit === game.trumpSuit);
    if (hasTrump && card.suit !== game.trumpSuit) {
      return `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için ${SUIT_NAMES[game.trumpSuit]} (koz) ile çakmalısın!`;
    }
    return null;
  }

  if (rules.mustDiscard) {
    const { test, message } = rules.mustDiscard;
    if (myCards.some(test) && !test(card)) return message(leadSuit);
  }
  return null;
}

// Oynanabilir kart vurgusu seçenekleri (her oyuncu kendisi seçer)
export const CARD_ASSIST_LEVELS = {
  off: "Kapalı",        // Hiç vurgulanmaz
  turn: "Sadece sıramda", // Yalnızca sıra bendeyken
  full: "Her zaman"     // Sıra gelmeden (ön hamle için) de vurgulanır
};
export const DEFAULT_CARD_ASSIST = "full";

// Eldeki kartlardan kurala göre atılabilenlerin id kümesi. Masada atılacak bir el yoksa,
// oyuncu bu elde zaten kart attıysa veya tüm kartlar atılabiliyorsa null döner (vurgu gerekmez).
// assist: "off" hiç vurgulamaz, "turn" yalnız sıra oyuncudayken, "full" mümkün olan her an vurgular.
export function getPlayableCardIds(room, seatIndex, assist = DEFAULT_CARD_ASSIST) {
  if (assist === "off") return null;
  if (room.status !== "playing") return null;
  if (assist === "turn" && room.turnIndex !== seatIndex) return null;
  const trick = room.trick || [];
  if (trick.length >= PLAYER_COUNT || trick.some(t => t.seat === seatIndex)) return null;
  // El başlatırken yalnızca sıra bendeyse (kupa kısıtı gibi) vurgula
  if (trick.length === 0 && room.turnIndex !== seatIndex) return null;
  const myCards = (room.hands && room.hands[seatIndex]) || [];
  const playable = myCards.filter(c => getCardRuleError(room, seatIndex, c) === null);
  if (playable.length === 0 || playable.length === myCards.length) return null;
  return new Set(playable.map(c => c.id));
}

// 4 kart tamamlanan elin sonucunu hesaplar (oda verisini değiştirmez).
// room.heartBroken / room.trumpBroken, son atılan kart dahil güncel olmalıdır.
export function computeTrickResult(room, trick) {
  const mode = getMode(room);
  const game = room.currentGame;
  const rules = getGameRules(game) || {};
  const winner = getTrickWinner(trick, game);

  const trickPoints = rules.trickPoints
    ? rules.trickPoints(trick, { points: mode.points[getPointsKey(game)] || 0, trickNumber: room.trickNumber })
    : 0;

  const handPoints = [...(room.handPoints || [0, 0, 0, 0])];
  handPoints[winner.seat] += trickPoints;

  const handPenaltyCards = {};
  for (let i = 0; i < PLAYER_COUNT; i++) {
    handPenaltyCards[i] = [...((room.handPenaltyCards && room.handPenaltyCards[i]) || [])];
  }
  if (rules.trackPenaltyCards) {
    trick.forEach(({ card }) => {
      if (rules.penaltyCard(card)) handPenaltyCards[winner.seat].push(card);
    });
  }

  const tricksWon = [...(room.tricksWon || [0, 0, 0, 0])];
  tricksWon[winner.seat] += 1;

  // Koz oyunlarında + puana geçmek için kalan el sayısını düşür (seçen oyuncuda çarpan kadar düşer)
  const remainingToPositive = [...(room.remainingToPositive || [0, 0, 0, 0])];
  if (game.isTrump && remainingToPositive[winner.seat] > 0) {
    const decrement = winner.seat === game.selectorIndex ? mode.selectorMultiplier : 1;
    remainingToPositive[winner.seat] = Math.max(0, remainingToPositive[winner.seat] - decrement);
  }

  const heartBroken = Boolean(room.heartBroken) || trick.some(t => isHeart(t.card));
  const trumpBroken = Boolean(room.trumpBroken) || isTrumpPlayed(game, trick);

  let endsHand = room.trickNumber >= TRICKS_PER_HAND;
  if (rules.endsWhenTaken && trick.some(t => rules.penaltyCard(t.card))) endsHand = true;
  if (rules.trackPenaltyCards) {
    const taken = Object.values(handPenaltyCards).reduce((sum, arr) => sum + arr.length, 0);
    if (taken >= countPenaltyCardsInDeck(rules)) endsHand = true;
  }

  return { winner, trickPoints, handPoints, handPenaltyCards, tricksWon, remainingToPositive, heartBroken, trumpBroken, endsHand };
}

// Koz oyununda bu elde (trick) koz atıldı mı (koz kırıldı mı)
export function isTrumpPlayed(game, trick) {
  return Boolean(game && game.isTrump) && trick.some(t => t.card.suit === game.trumpSuit);
}

export function countPenaltyCardsInDeck(rules) {
  return rules.penaltyCard ? fullDeck().filter(rules.penaltyCard).length : 0;
}

// Bu elde (trick) alan oyuncuya giden ceza kartları (animasyon için).
// Ceza kartı olan oyunlarda yalnız o kartlar, El Almaz / Son İki gibi el cezalarında tüm el.
export function getTrickPenaltyCards(trick, game, trickNumber, mode) {
  if (!game || game.isTrump) return [];
  const rules = getGameRules(game);
  if (!rules) return [];
  const cards = trick.map(t => t.card);
  if (rules.penaltyCard) return cards.filter(rules.penaltyCard);
  const pts = rules.trickPoints(trick, { points: mode.points[getPointsKey(game)] || 0, trickNumber });
  return pts !== 0 ? cards : [];
}

// Henüz kimsenin almadığı ceza kartları ("Kalan ..." listesi için)
export function getRemainingPenaltyCards(room) {
  const rules = getGameRules(room.currentGame);
  if (!rules || !rules.trackPenaltyCards) return [];
  const takenIds = new Set();
  Object.values(room.handPenaltyCards || {}).forEach(arr => (arr || []).forEach(c => takenIds.add(c.id)));
  return fullDeck().filter(c => rules.penaltyCard(c) && !takenIds.has(c.id));
}

// ---------------------------------------------------------
// DESTE, DAĞITIM & EL SONU (saf fonksiyonlar)
// ---------------------------------------------------------
// Karıştırılmış 52 kart
export function createDeck() {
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

export function sortHand(cards) {
  const order = { S: 0, H: 1, C: 2, D: 3 };
  return [...cards].sort((a, b) => {
    if (order[a.suit] !== order[b.suit]) return order[a.suit] - order[b.suit];
    return b.rank - a.rank;
  });
}

export function getTotalScoreboardPoints(room) {
  const totals = [0, 0, 0, 0];
  (room.scoreboard || []).forEach(row => {
    (row.points || []).forEach((pts, idx) => {
      totals[idx] += pts;
    });
  });
  return totals;
}

// Koz elinin başında artı puana geçmek için gereken koz sayısı. Her koz eli mode.points.trump
// puan verir; puan tablosundaki toplamın pozitif (> 0) olması için gereken en az el sayısı.
// Yalnızca puan tablosuna bakar: el başında room.handPoints hâlâ bir önceki elin (zaten tabloya
// yazılmış) puanlarını taşıyabilir, onu eklemek o eli iki kez saymak olur.
export function getInitialTricksToPositive(room, seatIdx) {
  const totals = getTotalScoreboardPoints(room);
  const currentPts = totals[seatIdx] || 0;
  if (currentPts > 0) return 0;
  return Math.floor(Math.abs(currentPts) / getMode(room).points.trump) + 1;
}

// Oyun başında oturma düzenini rastgele belirler: oyuncuları koltuklara karıştırarak dağıtır.
// Yeni bir players nesnesi döndürür (koltuk -> oyuncu kaydı); girdiyi değiştirmez.
export function shuffleSeats(players, random = Math.random) {
  const list = Object.keys(players || {}).sort().map(k => players[k]);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return Object.fromEntries(list.map((p, i) => [i, p]));
}

// Biten oyunun odasını aynı oyuncularla yeni oyunun başına (ceza seçimi) döndürür.
// Koltuklar her oyunun başındaki gibi yeniden karıştırılır; gameNo oyunları ayırt eder.
export function buildNewGameRoom(room, hands, random = Math.random) {
  return {
    code: room.code,
    mode: getMode(room).id,
    gameNo: (room.gameNo || 1) + 1,
    status: getStartStatus(getMode(room)),
    players: shuffleSeats(room.players, random),
    handNumber: 1,
    dealerIndex: 0,
    selectorIndex: 0,
    turnIndex: 0,
    penaltyCounts: Object.fromEntries(Object.keys(getMode(room).penaltyQuota).map(type => [type, 0])),
    hands,
    trickNumber: 1,
    heartBroken: false,
    trumpBroken: false,
    handPoints: [0, 0, 0, 0],
    tricksWon: [0, 0, 0, 0],
    remainingToPositive: [0, 0, 0, 0]
  };
}

// Oyuncunun (ada göre, büyük/küçük harf duyarsız) oturduğu koltuk; yoksa -1
export function findSeatByName(players, name) {
  const target = String(name || "").toLowerCase();
  for (let i = 0; i < PLAYER_COUNT; i++) {
    if (players && players[i] && String(players[i].name).toLowerCase() === target) return i;
  }
  return -1;
}

// 52 kartı karıştırıp 4 oyuncuya dağıtır
export function dealHands() {
  const deck = createDeck();
  const hands = {};
  for (let i = 0; i < PLAYER_COUNT; i++) {
    hands[i] = sortHand(deck.slice(i * TRICKS_PER_HAND, (i + 1) * TRICKS_PER_HAND));
  }
  return hands;
}


// Puan tablosundaki takip işaretleri: her oyuncunun ceza / koz hakkından kaçını kullandığı.
// Bir hak, o oyuncunun seçtiği el başladığında (veya seçim el başında yapılıyorsa seçildiğinde) dolar;
// önceden yapılan taslak seçimler (Süper Kanlı) el başlayana kadar sayılmaz.
export function getSelectionMarks(room) {
  const mode = getMode(room);
  const started = new Map(); // handNo -> { seat, isTrump }
  (room.scoreboard || []).forEach(row => started.set(row.handNo, { seat: row.selectorIndex, isTrump: isTrumpRow(mode, row) }));
  const game = room.currentGame;
  if (room.status === "playing" && game && game.selectorIndex != null && !started.has(room.handNumber)) {
    started.set(room.handNumber, { seat: game.selectorIndex, isTrump: Boolean(game.isTrump) });
  }

  const marks = Array.from({ length: PLAYER_COUNT }, () => ({ penalty: 0, trump: 0 }));
  started.forEach(({ seat, isTrump }) => {
    if (seat == null || !marks[seat]) return;
    marks[seat][isTrump ? "trump" : "penalty"]++;
  });
  return {
    penaltyPerPlayer: mode.penaltyHands / PLAYER_COUNT,
    trumpPerPlayer: mode.trumpHands / PLAYER_COUNT,
    marks
  };
}

// ---------------------------------------------------------
// EL BAŞLANGICI & EL BAŞINDA OYUN SEÇİMİ
// ---------------------------------------------------------
// Yeni elin alanları. game verilmezse kartlar dağıtılır ve oyunu selectorIndex'in seçmesi beklenir.
export function buildHandStartFields(room, handNumber, selectorIndex, hands, game = null) {
  return {
    status: game ? "playing" : "select_game",
    handNumber,
    selectorIndex,
    turnIndex: game ? selectorIndex : null,
    currentGame: game,
    hands,
    trick: [],
    lastTrick: null,
    trickNumber: 1,
    heartBroken: false,
    trumpBroken: false,
    handPoints: [0, 0, 0, 0],
    handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
    tricksWon: [0, 0, 0, 0],
    // "+ için koz" her koz elinin başında puan tablosundan yeniden hesaplanır; el içinde alınan
    // her elle düşer. Böylece elle bitirilen (Eli Bitir) eller de bir sonraki elde doğru yansır.
    remainingToPositive: [0, 1, 2, 3].map(seat => (game?.isTrump ? getInitialTricksToPositive(room, seat) : 0)),
    nextHandNo: null,
    summaryUntil: null,
    claim: null,
    openHands: null
  };
}

// Oyuncunun bu elde seçebileceği oyunlar. Kullanılan haklar puan tablosundan sayılır,
// böylece geri alınan bir elin hakkı da kendiliğinden geri gelir.
export function getGameChoices(room, seat) {
  const mode = getMode(room);
  const { penaltyPerPlayer, trumpPerPlayer, marks } = getSelectionMarks(room);
  const penaltiesLeft = Math.max(0, penaltyPerPlayer - marks[seat].penalty);
  const trumpsLeft = Math.max(0, trumpPerPlayer - marks[seat].trump);
  const trumpLocked = room.handNumber <= (mode.trumpFreeHands || 0);

  const penalties = penaltiesLeft === 0 ? [] : Object.entries(mode.penaltyQuota)
    .map(([type, quota]) => ({
      type,
      label: GAME_TYPES[type].label,
      left: quota - (room.scoreboard || []).filter(row => row.gameType === type).length
    }))
    .filter(choice => choice.left > 0);
  const trumps = trumpsLeft === 0 || trumpLocked ? [] : Object.values(TRUMP_GAMES);
  return { penaltiesLeft, trumpsLeft, trumpLocked, penalties, trumps };
}

// Seçimi uygular ve eli başlatır (yeni oda döndürür); seçim geçersizse veya sıra başkasındaysa null
export function applyGameChoice(room, seat, type) {
  if (room.status !== "select_game" || Number(room.selectorIndex ?? 0) !== seat) return null;
  const { penalties, trumps } = getGameChoices(room, seat);
  const trump = trumps.find(t => t.id === type);
  const penalty = penalties.find(p => p.type === type);
  if (!trump && !penalty) return null;
  const game = {
    type,
    label: (trump || penalty).label,
    selectorIndex: seat,
    isTrump: Boolean(trump),
    trumpSuit: trump ? trump.suit : null
  };
  return { ...room, ...buildHandStartFields(room, room.handNumber, seat, room.hands, game) };
}

const SUMMARY_MS = 2800;            // El sonunda puan tablosunun ekranda kaldığı süre
const RIFKI_EFFECT_EXTRA_MS = 1700; // Rıfkı finalinin el bittikten sonra süren kısmı

// El bittiğinde yazılacak alanlar (seçen oyuncunun puanı 2x). extraRow puan tablosu satırına eklenir.
export function buildHandFinishFields(room, rawPoints, extraRow = {}) {
  const mode = getMode(room);
  const game = room.currentGame;
  const mult = mode.selectorMultiplier;
  const finalPoints = rawPoints.map((pts, idx) => (idx === game.selectorIndex ? pts * mult : pts));

  const scoreboard = [...(room.scoreboard || [])];
  scoreboard.push({
    handNo: room.handNumber,
    gameLabel: game.label,
    gameType: game.type,
    isTrump: Boolean(game.isTrump),
    selectorIndex: game.selectorIndex,
    is2x: mult > 1,
    points: finalPoints,
    ...extraRow
  });

  const nextHandNo = room.handNumber + 1;
  const fields = { scoreboard, trick: [], lastTrick: null, claim: null };
  if (nextHandNo > getTotalHands(mode)) {
    fields.status = "finished";
    fields.finishedAt = Date.now();
  } else {
    fields.status = "round_summary";
    fields.nextHandNo = nextHandNo;
    // Rıfkı elinde puan tablosu, ceza efekti bittikten sonra açılır; süre o kadar uzar
    fields.summaryUntil = Date.now() + SUMMARY_MS + (game.type === "rifki" ? RIFKI_EFFECT_EXTRA_MS : 0);
  }
  return fields;
}

