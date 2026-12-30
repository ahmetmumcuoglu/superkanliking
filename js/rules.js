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
//   highestOnly          Zorunlu ceza kartlarından yalnız en yüksek puanlısı atılabilir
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
    highestOnly: true, // çakarken elde K♥ varsa o atılır, yoksa herhangi bir kupa
    mustDiscard: {
      test: isHeart,
      message: (leadSuit, cards) => cards.some(isRifki)
        ? `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için Rıfkı'yı (K♥) çakmalısın!`
        : `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için elindeki Kupa kartıyla çakmalısın!`
    },
    mustPlayUnder: {
      test: isRifki,
      message: () => "Yerde Kupa Ası var, elindeki Rıfkı'yı (K♥) atmalısın!"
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

// Çift Ceza'da iki ceza birlikte oynanır; türü "no_men+no_queens" gibi birleşik yazılır
export const splitGameType = type => String(type || "").split("+");

// Eldeki ceza oyunları: tek cezada bir, Çift Ceza'da iki tür; kozda boş
export function getPenaltyTypes(game) {
  return !game || game.isTrump ? [] : splitGameType(game.type).filter(type => GAME_TYPES[type]);
}

// Birlikte oynanan cezaların ortak kuralları: her ikisinin kısıtları da geçerlidir.
// highestOnly: ceza kartı atmak zorunluysa, atılabileceklerin en yüksek puanlısı atılır.
function combineRules(types) {
  const parts = types.map(type => GAME_TYPES[type]);
  const anyTest = tests => card => tests.some(test => test(card));
  const pick = key => parts.map(p => p[key]).filter(Boolean);
  const cardTests = pick("penaltyCard");
  const discards = pick("mustDiscard");
  const unders = pick("mustPlayUnder");
  return {
    penaltyCard: cardTests.length ? anyTest(cardTests) : undefined,
    trackPenaltyCards: cardTests.length > 0,
    // El / Son İki cezası sürüyorsa ceza kartları bitse de el sonuna kadar oynanır
    playsAllTricks: cardTests.length < parts.length,
    remainingTitle: "Kalan Cezalar",
    heartsLeadRestricted: parts.some(p => p.heartsLeadRestricted),
    showTricksWon: parts.some(p => p.showTricksWon),
    highestOnly: true,
    mustDiscard: discards.length ? {
      test: anyTest(discards.map(d => d.test)),
      message: (leadSuit, cards) => `Elinde ${SUIT_NAMES[leadSuit]} kalmadığı için en yüksek ceza kartını atmalısın: ${cardNames(cards)}`
    } : undefined,
    mustPlayUnder: unders.length ? {
      test: anyTest(unders.map(u => u.test)),
      message: (leadSuit, cards) => `Yerde daha büyük ${SUIT_NAMES[leadSuit]} var, en yüksek ceza kartını atmalısın: ${cardNames(cards)}`
    } : undefined
  };
}

const cardNames = cards => cards.map(c => `${RANK_LABELS[c.rank] || c.rank}${SUIT_SYMBOLS[c.suit]}`).join(" veya ");
const combinedRules = new Map();

// Oynanan oyunun (room.currentGame) kurallarını döndürür
export function getGameRules(game) {
  if (!game) return null;
  if (game.isTrump) return TRUMP_RULES;
  const types = getPenaltyTypes(game);
  if (types.length < 2) return GAME_TYPES[types[0]] || null;
  if (!combinedRules.has(game.type)) combinedRules.set(game.type, combineRules(types));
  return combinedRules.get(game.type);
}

// Bir eli (trick) alanın o elden aldığı puan; birlikte oynanan cezalar toplanır
export function getTrickPoints(trick, game, trickNumber, mode) {
  if (game.isTrump) return TRUMP_RULES.trickPoints(trick, { points: mode.points.trump, trickNumber });
  return getPenaltyTypes(game).reduce((sum, type) =>
    sum + GAME_TYPES[type].trickPoints(trick, { points: mode.points[type], trickNumber }), 0);
}

// Tek kartın ceza değeri (kart cezası olmayan oyunlar sayılmaz): örn. Kupa + Erkek'te K♥ = 90
export function getCardPenalty(card, game, mode) {
  return getPenaltyTypes(game).reduce((sum, type) =>
    sum + (GAME_TYPES[type].penaltyCard?.(card) ? Math.abs(mode.points[type]) : 0), 0);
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
//   penaltiesPerHand   Bir ceza elinde birlikte oynanan farklı ceza sayısı (yoksa 1)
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
  },
  double_penalty: {
    id: "double_penalty",
    label: "Çift Ceza",
    summary: "12 Ceza eli + 8 Koz. Her ceza elinde 2 farklı ceza birlikte oynanır, koz eli 100 puan",
    selection: "per_hand",
    trumpFreeHands: 4,
    penaltyHands: 12,
    penaltiesPerHand: 2,
    trumpHands: 8,
    penaltyQuota: { no_hearts: 4, no_men: 4, no_queens: 4, rifki: 4, last_two: 4, no_tricks: 4 },
    selectorMultiplier: 1,
    showPositiveTarget: true,
    points: { ...STANDARD_POINTS, trump: 100 }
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
      const under = myCards.filter(c => c.suit === leadSuit && test(c) && c.rank < highestOnTable);
      if (rules.highestOnly) {
        const required = highestPenaltyCards(under, room);
        if (required.length && !required.some(c => c.id === card.id)) return message(leadSuit, required);
      } else if (under.length && !test(card)) return message(leadSuit);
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
    const forced = myCards.filter(test);
    if (rules.highestOnly) {
      const required = highestPenaltyCards(forced, room);
      if (required.length && !required.some(c => c.id === card.id)) return message(leadSuit, required);
    } else if (forced.length && !test(card)) return message(leadSuit);
  }
  return null;
}

// Verilen kartlardan ceza puanı en yüksek olanlar (eşitse hepsi, oyuncu seçer)
function highestPenaltyCards(cards, room) {
  const mode = getMode(room);
  const values = cards.map(c => getCardPenalty(c, room.currentGame, mode));
  const best = Math.max(...values);
  return cards.filter((_, i) => values[i] === best);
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

  const trickPoints = getTrickPoints(trick, game, room.trickNumber, mode);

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
  if (rules.trackPenaltyCards && !rules.playsAllTricks) {
    const taken = Object.values(handPenaltyCards).reduce((sum, arr) => sum + arr.length, 0);
    if (taken >= countPenaltyCardsInDeck(rules)) endsHand = true;
  }

  // Geçmiş kaydı için: eli kim, kaç puanla (çarpansız) aldı; Rıfkı düştüyse kim attı
  const logEntry = { seat: winner.seat, points: trickPoints };
  const rifki = getPenaltyTypes(game).includes("rifki") && trick.find(t => isRifki(t.card));
  if (rifki) logEntry.rifkiFrom = rifki.seat;
  const handLog = [...(room.handLog || []), logEntry];
  const handCards = appendHandCards(room, trick);

  return { winner, trickPoints, handPoints, handLog, handCards, handPenaltyCards, tricksWon, remainingToPositive, heartBroken, trumpBroken, endsHand };
}

// ---------------------------------------------------------
// OYNANAN KARTLARIN KAYDI (geçmiş için)
// Yer kaplamasın diye kart iki harfle yazılır ("HK": Kupa Papaz):
//   cards  Oynanan kartlar atılış sırasıyla, ayraçsız (tam elde 104 harf). İlk kartı oyunu
//          seçen atar, sonraki turları bir önceki turu alan başlatır; kimin attığı buradan çıkar.
//   left   El erken bittiyse her oyuncunun elinde kalan kartlar
// ---------------------------------------------------------
const RANK_CODES = "23456789TJQKA";
const packCards = cards => cards.map(card => card.suit + RANK_CODES[card.rank - 2]).join("");
const unpackCards = text => (text.match(/../g) || []).map(code => {
  const suit = code[0];
  const rank = RANK_CODES.indexOf(code[1]) + 2;
  return { suit, rank, id: `${suit}_${rank}` };
});

// Kayıt önceki turları tam içermiyorsa (el eski sürümle başladıysa) null: eksik el hiç yazılmaz
function appendHandCards(room, trick) {
  const previous = room.trickNumber === 1 ? "" : room.handCards || "";
  const isComplete = previous.length === (room.trickNumber - 1) * PLAYER_COUNT * 2;
  return isComplete ? previous + packCards(trick.map(t => t.card)) : null;
}

// Biten elin satırına eklenecek { cards, left }. Kartlar tam desteyi vermiyorsa boş döner.
export function buildCardRecord(room) {
  const cards = room.handCards || "";
  const played = new Set(unpackCards(cards).map(card => card.id));
  // Tur ortasında bitirilen elde yerdeki kartlar da atanın elinde kalmış sayılır
  const onTable = room.trick || [];
  const left = Array.from({ length: PLAYER_COUNT }, (_, seat) => {
    const held = [...Object.values(room.hands?.[seat] || {}), ...onTable.filter(t => t.seat === seat).map(t => t.card)];
    return held.filter(card => !played.has(card.id));
  });
  const all = [...unpackCards(cards), ...left.flat()];
  const deckSize = SUITS.length * RANKS.length;
  if (all.length !== deckSize || new Set(all.map(card => card.id)).size !== deckSize) return {};
  return { cards, ...(left.some(hand => hand.length) ? { left: left.map(packCards) } : {}) };
}

// Kayıttan elin tamamı: { deal: [4 oyuncuya dağıtılan kartlar], tricks: [{ winner, plays: [{ seat, card }] }] }
// Kart kaydı yoksa null. game: { selectorIndex, isTrump, trumpSuit }
export function readCardRecord({ cards, left }, game) {
  if (cards == null || game.selectorIndex == null) return null;
  const deal = Array.from({ length: PLAYER_COUNT }, (_, seat) => unpackCards(left?.[seat] || ""));
  const played = unpackCards(cards);
  const tricks = [];
  let leader = game.selectorIndex;
  for (let i = 0; i < played.length; i += PLAYER_COUNT) {
    const plays = played.slice(i, i + PLAYER_COUNT).map((card, k) => ({ seat: (leader + k) % PLAYER_COUNT, card }));
    plays.forEach(({ seat, card }) => deal[seat].push(card));
    const winner = getTrickWinner(plays, game);
    tricks.push({ winner, plays });
    leader = winner.seat;
  }
  return { deal, tricks };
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
  const cards = trick.map(t => t.card);
  const hits = getTrickPenaltyHits(trick, game, trickNumber, mode);
  if (hits.some(hit => !GAME_TYPES[hit.type].penaltyCard)) return cards;
  return cards.filter(c => hits.some(hit => GAME_TYPES[hit.type].penaltyCard(c)));
}

// Bu elde puan yazdıran cezalar ve kaçar kartla yazdırdıkları: [{ type, count }]
export function getTrickPenaltyHits(trick, game, trickNumber, mode) {
  return getPenaltyTypes(game)
    .filter(type => GAME_TYPES[type].trickPoints(trick, { points: mode.points[type], trickNumber }) !== 0)
    .map(type => ({ type, count: trick.filter(t => GAME_TYPES[type].penaltyCard?.(t.card) ?? true).length }));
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
    openHands: null,
    handLog: null,
    handCards: null,
    handBluffs: null
  };
}

// Her cezanın kaç kez daha oynanacağı: [{ type, label, quota, left }]. Oynanmakta olan el de oynanmış sayılır.
export function getRemainingPenaltyGames(room) {
  const board = room.scoreboard || [];
  const played = board.map(row => row.gameType);
  if (room.status === "playing" && room.currentGame && !board.some(row => row.handNo === room.handNumber)) {
    played.push(room.currentGame.type);
  }
  return Object.entries(getMode(room).penaltyQuota).map(([type, quota]) => ({
    type,
    label: GAME_TYPES[type].label,
    quota,
    left: Math.max(0, quota - played.filter(gameType => splitGameType(gameType).includes(type)).length)
  }));
}

// Oyuncunun bu elde seçebileceği oyunlar. Kullanılan haklar puan tablosundan sayılır,
// böylece geri alınan bir elin hakkı da kendiliğinden geri gelir.
// Çift Ceza'da aynı ceza bir elde iki kez oynanamaz: bir cezanın kalan sayısı kalan ceza eli
// sayısına eşitse o ceza artık her ceza elinde zorunludur (forced).
export function getGameChoices(room, seat) {
  const mode = getMode(room);
  const { penaltyPerPlayer, trumpPerPlayer, marks } = getSelectionMarks(room);
  const penaltiesLeft = Math.max(0, penaltyPerPlayer - marks[seat].penalty);
  const trumpsLeft = Math.max(0, trumpPerPlayer - marks[seat].trump);
  const perHand = mode.penaltiesPerHand || 1;
  const board = room.scoreboard || [];
  const penaltyHandsLeft = mode.penaltyHands - board.filter(row => !isTrumpRow(mode, row)).length;
  const trumpLocked = room.handNumber <= (mode.trumpFreeHands || 0);

  const penalties = penaltiesLeft === 0 ? [] : getRemainingPenaltyGames(room)
    .filter(choice => choice.left > 0)
    .map(choice => ({ ...choice, forced: perHand > 1 && choice.left >= penaltyHandsLeft }));
  const trumps = trumpsLeft === 0 || trumpLocked ? [] : Object.values(TRUMP_GAMES);
  return { penaltiesLeft, trumpsLeft, trumpLocked, perHand, penalties, trumps };
}

// Seçilen cezalar geçerliyse oyun ({ type, label }), değilse null.
// Türler hangi sırayla seçilirse seçilsin hep mod tanımındaki sırayla yazılır.
function buildPenaltyChoice({ perHand, penalties }, types) {
  const chosen = penalties.filter(p => types.includes(p.type));
  if (types.length !== perHand || chosen.length !== perHand) return null;
  if (penalties.some(p => p.forced && !types.includes(p.type))) return null;
  return { type: chosen.map(p => p.type).join("+"), label: chosen.map(p => p.label).join(" + ") };
}

// Seçimi uygular ve eli başlatır (yeni oda döndürür); seçim geçersizse veya sıra başkasındaysa null
export function applyGameChoice(room, seat, type) {
  if (room.status !== "select_game" || Number(room.selectorIndex ?? 0) !== seat) return null;
  const choices = getGameChoices(room, seat);
  const trump = choices.trumps.find(t => t.id === type);
  const penalty = trump ? null : buildPenaltyChoice(choices, splitGameType(type));
  if (!trump && !penalty) return null;
  const game = {
    type: trump ? trump.id : penalty.type,
    label: (trump || penalty).label,
    selectorIndex: seat,
    isTrump: Boolean(trump),
    trumpSuit: trump ? trump.suit : null
  };
  return { ...room, ...buildHandStartFields(room, room.handNumber, seat, room.hands, game) };
}

const SUMMARY_MS = 2800;            // El sonunda puan tablosunun ekranda kaldığı süre
const RIFKI_EFFECT_EXTRA_MS = 1700; // Rıfkı finalinin el bittikten sonra süren kısmı

// Rıfkı oynanıyor ve son elden (trick) önce kimse K♥ almamış
function isRifkiPending(room) {
  return getPenaltyTypes(room.currentGame).includes("rifki") &&
    !Object.values(room.handPenaltyCards || {}).some(cards => (cards || []).some(isRifki));
}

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
    ...(room.handLog ? { tricks: room.handLog } : {}),
    ...(room.handBluffs ? { bluffs: room.handBluffs } : {}),
    ...buildCardRecord(room),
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
    // Son elde (trick) Rıfkı alındıysa puan tablosu, ceza efekti bittikten sonra açılır; süre o kadar uzar
    fields.summaryUntil = Date.now() + SUMMARY_MS + (isRifkiPending(room) ? RIFKI_EFFECT_EXTRA_MS : 0);
  }
  return fields;
}

