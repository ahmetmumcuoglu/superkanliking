// Testler için ortak yardımcılar
export const c = (suit, rank) => ({ suit, rank, id: `${suit}_${rank}` });

export const PLAYERS = {
  0: { name: "A", online: true }, 1: { name: "B", online: true },
  2: { name: "C", online: true }, 3: { name: "D", online: true }
};

export function penaltyGame(type, selectorIndex = 0) {
  return { type, label: type, selectorIndex, isTrump: false, trumpSuit: null };
}

export function trumpGame(suit, selectorIndex = 0) {
  return { type: `trump_${suit}`, label: `Koz ${suit}`, selectorIndex, isTrump: true, trumpSuit: suit };
}

// Kart atma aşamasında bir oda
export function makeRoom(overrides = {}) {
  return {
    code: "1234", mode: "super_bloody", status: "playing", handNumber: 1, trickNumber: 1, turnIndex: 0,
    players: PLAYERS, currentGame: penaltyGame("no_hearts"),
    hands: { 0: [], 1: [], 2: [], 3: [] }, trick: [], lastTrick: null, heartBroken: false, trumpBroken: false,
    handPoints: [0, 0, 0, 0], handPenaltyCards: { 0: [], 1: [], 2: [], 3: [] },
    tricksWon: [0, 0, 0, 0], remainingToPositive: [0, 0, 0, 0], scoreboard: [],
    ...overrides
  };
}

// Tekrarlanabilir rastgele sayı üreteci
export function seededRandom(seed) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}
