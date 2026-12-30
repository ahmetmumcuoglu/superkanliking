// =========================================================
// ACHIEVEMENTLAR (saf hesap)
// Biten oyunların kayıtlarından (js/history.js) her mod için ayrı hesaplanır; ayrıca bir yere
// yazılmaz. Yeni bir achievement için ACHIEVEMENTS'a kayıt eklemek yeterli, eski oyunlar da sayılır.
//
//   type    "sum": değerler toplanır | "max" / "min": en yüksek / en düşük tek değer
//   values  (game, seat) => bir oyundan gelen değerler. game: { totals, winners, hands, mode }
//   modes   Yalnız bu koşulu sağlayan modlarda gösterilir (yoksa hepsinde)
// Geçmişe eskiden yazılmış veya elle bitirilmiş ellerde tur kaydı yoktur; bu ellerden yalnızca
// puandan kesin anlaşılanlar sayılır. Karta bağlı olanlar yalnız kart kaydı olan ellerden hesaplanır.
// =========================================================
import { GAME_TYPES, PLAYER_COUNT, SUITS, TRUMP_GAMES, getMode, isQueen, readCardRecord, splitGameType } from "./rules.js";
import { getNameKey, getWinnerSeats, sortHistory } from "./history.js";

const ownHands = (game, seat, isTrump) => game.hands.filter(h => h.selector === seat && h.isTrump === isTrump);
const multiplier = (game, hand, seat) => (hand.selector === seat ? game.mode.selectorMultiplier : 1);

// Bu elde K♥: { from: atan (bilinmiyorsa null), to: yiyen }; yoksa null
function getRifki(hand) {
  if (!hand.types.includes("rifki")) return null;
  const trick = hand.tricks.find(t => t.rifkiFrom != null);
  if (trick) return { from: trick.rifkiFrom, to: trick.seat };
  // Tur kaydı yok: yalnız Rıfkı oynandıysa ceza yazılan oyuncu yemiştir
  const eaters = [0, 1, 2, 3].filter(seat => hand.points[seat] < 0);
  return hand.types.length === 1 && eaters.length === 1 ? { from: null, to: eaters[0] } : null;
}

// Cezalar bittiğinde sonuncu olup oyunu kazandı mı (önce tüm cezaların oynandığı modlarda)
function isComeback(game, seat) {
  const penalties = game.hands.filter(h => !h.isTrump);
  if (penalties.length !== game.mode.penaltyHands || !game.winners.includes(seat)) return false;
  const totals = [0, 1, 2, 3].map(s => penalties.reduce((sum, h) => sum + h.points[s], 0));
  return totals[seat] === Math.min(...totals) && totals.some(t => t > totals[seat]);
}

// Kart kaydı olan eller / o ellerdeki turlar
const cardHands = game => game.hands.filter(h => h.played);
const cardTricks = hands => hands.flatMap(h => h.played.tricks.map(trick => ({ ...trick, hand: h })));
// Bu turu kozla çakarak alan var mı (kozla başlanan tur sayılmaz)
const isRuffed = ({ hand, winner, plays }) =>
  hand.isTrump && winner.card.suit === hand.trumpSuit && plays[0].card.suit !== hand.trumpSuit;

const countIf = test => (test ? [1] : []);
const nonZero = list => list.filter(v => v !== 0);

export const ACHIEVEMENTS = [
  { id: "hepsi_benim", icon: "💰", title: "Hepsi benim", desc: "Kendi seçtiği elde aldığı en fazla puan", type: "max",
    values: (g, s) => g.hands.filter(h => h.selector === s && h.points[s] > 0).map(h => h.points[s]) },
  { id: "kapat_kapat", icon: "🕳️", title: "Kapat kapat", desc: "Kendi seçtiği elde yediği en fazla ceza", type: "min",
    values: (g, s) => ownHands(g, s, false).map(h => h.points[s]).filter(p => p < 0) },
  { id: "rifkici", icon: "🧲", title: "Rıfkıcı", desc: "Rıfkı yeme sayısı", type: "sum",
    values: (g, s) => g.hands.flatMap(h => countIf(getRifki(h)?.to === s)) },
  { id: "oz_rifkici", icon: "🪃", title: "ÖzRıfkıcı", desc: "Kendi Rıfkı'sını yeme sayısı", type: "sum",
    values: (g, s) => g.hands.flatMap(h => { const r = getRifki(h); return countIf(r?.to === s && r.from === s); }) },
  { id: "rifki_avcisi", icon: "🎯", title: "Rıfkı Avcısı", desc: "Rıfkı'yı başkasına yedirme sayısı", type: "sum",
    values: (g, s) => g.hands.flatMap(h => { const r = getRifki(h); return countIf(r?.from === s && r.to !== s); }) },
  { id: "cikma", icon: "📈", title: "Çıkma", desc: "Oyunu artı puanla bitirme sayısı", type: "sum",
    values: (g, s) => countIf(g.totals[s] > 0) },
  { id: "batma", icon: "📉", title: "Batma", desc: "Oyunu eksi puanla bitirme sayısı", type: "sum",
    values: (g, s) => countIf(g.totals[s] < 0) },
  { id: "tertemiz", icon: "🧼", title: "Tertemiz", desc: "Bir oyunda 0 puanla kapattığı en fazla ceza eli", type: "max",
    values: (g, s) => nonZero([g.hands.filter(h => !h.isTrump && h.points[s] === 0).length]) },
  { id: "koz_krali", icon: "👑", title: "Koz Kralı", desc: "Tek koz elinde aldığı en fazla el", type: "max",
    values: (g, s) => nonZero(g.hands.filter(h => h.isTrump && !h.manual)
      .map(h => h.points[s] / (g.mode.points.trump * multiplier(g, h, s)))) },
  { id: "dipten_donus", icon: "🚀", title: "Dipten Dönüş", desc: "Cezalar bittiğinde sonuncuyken kazandığı oyun", type: "sum",
    modes: mode => mode.selection === "draft_upfront", values: (g, s) => countIf(isComeback(g, s)) },
  { id: "blofcu", icon: "🃏", title: "Blöfçü", desc: "Reddedilen \"Eli Aç\" iddiası", type: "sum",
    values: (g, s) => g.hands.flatMap(h => h.bluffs.filter(seat => seat === s).map(() => 1)) },
  { id: "en_yuksek", icon: "🏔️", title: "Zirve", desc: "En yüksek oyun sonu puanı", type: "max", values: (g, s) => [g.totals[s]] },
  { id: "en_dusuk", icon: "🌊", title: "Dip", desc: "En düşük oyun sonu puanı", type: "min", values: (g, s) => [g.totals[s]] },
  { id: "koz_zengini", icon: "💎", title: "Koz Zengini", desc: "Bir koz elinde eline gelen en fazla koz", type: "max",
    values: (g, s) => nonZero(cardHands(g).filter(h => h.isTrump)
      .map(h => h.played.deal[s].filter(c => c.suit === h.trumpSuit).length)) },
  { id: "as_yagmuru", icon: "🌧️", title: "As Yağmuru", desc: "Eline 3 veya 4 As gelme sayısı", type: "sum",
    values: (g, s) => cardHands(g).flatMap(h => countIf(h.played.deal[s].filter(c => c.rank === 14).length >= 3)) },
  { id: "tek_renk", icon: "🎨", title: "Tek Renk", desc: "Eline aynı renkten gelen en fazla kart", type: "max",
    values: (g, s) => cardHands(g).map(h => Math.max(...SUITS.map(suit => h.played.deal[s].filter(c => c.suit === suit).length))) },
  { id: "cakici", icon: "⚡", title: "Çakıcı", desc: "Kozla çakarak aldığı el sayısı", type: "sum",
    values: (g, s) => cardTricks(cardHands(g)).flatMap(t => countIf(isRuffed(t) && t.winner.seat === s)) },
  { id: "yanan_as", icon: "🥀", title: "Yanan As", desc: "Yerdeki renkten attığı As'a çakılma sayısı", type: "sum",
    values: (g, s) => cardTricks(cardHands(g)).flatMap(t => countIf(isRuffed(t) && t.winner.seat !== s &&
      t.plays.some(p => p.seat === s && p.card.rank === 14 && p.card.suit === t.plays[0].card.suit))) },
  { id: "kiz_babasi", icon: "💐", title: "Kız Babası", desc: "Kız Almaz'da başkasına yedirdiği kız sayısı", type: "sum",
    values: (g, s) => cardTricks(cardHands(g).filter(h => h.types.includes("no_queens")))
      .flatMap(t => countIf(t.winner.seat !== s && t.plays.some(p => p.seat === s && isQueen(p.card)))) },
  // Seri oyunlar arasında sayıldığı için ayrı hesaplanır
  { id: "seri", icon: "🔥", title: "Seri", desc: "Üst üste en fazla galibiyet", type: "streak" }
];

const typesByLabel = Object.fromEntries([
  ...Object.entries(GAME_TYPES).map(([type, g]) => [g.label, type]),
  ...Object.values(TRUMP_GAMES).map(t => [t.label, t.id])
]);

// Kayıttaki eli hesaplamalar için tamamlar (Firebase boş alanları saklamaz)
function readHand(hand) {
  const type = hand.type || typesByLabel[hand.label] || "";
  const isTrump = hand.isTrump ?? type.startsWith("trump_");
  const selector = hand.selector ?? null;
  const trumpSuit = isTrump ? TRUMP_GAMES[type]?.suit ?? null : null;
  return {
    types: splitGameType(type),
    isTrump,
    trumpSuit,
    selector,
    played: readCardRecord(hand, { selectorIndex: selector, isTrump, trumpSuit }),
    manual: Boolean(hand.manual),
    points: Array.from({ length: PLAYER_COUNT }, (_, s) => Number(hand.points?.[s]) || 0),
    tricks: hand.tricks || [],
    bluffs: hand.bluffs || []
  };
}

// Tek modun kayıtlarından: [{ id, icon, title, desc, ranking: [{ name, value }] }], sıralama iyiden kötüye
export function getAchievements(records, modeId) {
  const mode = getMode({ mode: modeId });
  const names = new Map();  // anahtar -> en son kullanılan ad
  const values = new Map(); // "achievement|oyuncu" -> değer
  const runs = new Map();   // oyuncu -> süren galibiyet serisi

  for (const record of sortHistory(records).reverse()) { // eskiden yeniye
    const game = { mode, totals: record.totals, winners: getWinnerSeats(record.totals), hands: (record.hands || []).map(readHand) };
    record.players.forEach((name, seat) => {
      const player = getNameKey(name);
      names.set(player, name.trim());
      for (const a of ACHIEVEMENTS) {
        const key = `${a.id}|${player}`;
        let found;
        if (a.type === "streak") {
          runs.set(player, game.winners.includes(seat) ? (runs.get(player) || 0) + 1 : 0);
          found = nonZero([runs.get(player)]);
        } else found = a.values(game, seat);
        for (const value of found) {
          const old = values.get(key);
          if (old === undefined) values.set(key, value);
          else values.set(key, a.type === "sum" ? old + value : a.type === "min" ? Math.min(old, value) : Math.max(old, value));
        }
      }
    });
  }

  return ACHIEVEMENTS.filter(a => !a.modes || a.modes(mode)).map(({ id, icon, title, desc, type }) => {
    const direction = type === "min" ? 1 : -1;
    const ranking = [...names].filter(([player]) => values.has(`${id}|${player}`))
      .map(([player, name]) => ({ name, value: values.get(`${id}|${player}`) }))
      .sort((a, b) => direction * (a.value - b.value) || a.name.localeCompare(b.name, "tr"));
    return { id, icon, title, desc, ranking };
  });
}
