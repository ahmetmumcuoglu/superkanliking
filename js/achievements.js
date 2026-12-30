// =========================================================
// ACHIEVEMENTLAR (saf hesap)
// Biten oyunların kayıtlarından (js/history.js) her mod için ayrı hesaplanır; ayrıca bir yere
// yazılmaz. Yeni bir achievement için ACHIEVEMENTS'a kayıt eklemek yeterli, eski oyunlar da sayılır.
//
//   type    "sum": değerler toplanır | "max" / "min": en yüksek / en düşük tek değer
//           "streak": test(game, seat) koşulunun üst üste sağlandığı en fazla oyun
//   values  (game, seat) => bir oyundan gelen değerler. game: { totals, hands, mode }
//   category  ACHIEVEMENT_CATEGORIES içindeki kimlik
//   modes   Yalnız bu koşulu sağlayan modlarda gösterilir (yoksa hepsinde)
// Geçmişe eskiden yazılmış veya elle bitirilmiş ellerde tur kaydı yoktur; bu ellerden yalnızca
// puandan kesin anlaşılanlar sayılır. noStats işaretli eller hiç sayılmaz. Karta bağlı olanlar yalnız kart kaydı olan ellerden hesaplanır.
// =========================================================
import { GAME_TYPES, PLAYER_COUNT, SUITS, TRUMP_GAMES, getMode, isHeart, isMan, isQueen, readCardRecord, splitGameType } from "./rules.js";
import { isDown, isUp, sortHistory } from "./history.js";
import { getNameKey, getPlayerName } from "./players.js";

const ownHands = (game, seat, isTrump) => game.hands.filter(h => h.selector === seat && h.isTrump === isTrump);
export const multiplier = (game, hand, seat) => (hand.selector === seat ? game.mode.selectorMultiplier : 1);

// Bu elde K♥: { from: atan (bilinmiyorsa null), to: yiyen }; yoksa null
export function getRifki(hand, mode) {
  if (!hand.types.includes("rifki")) return null;
  const trick = hand.tricks.find(t => t.rifkiFrom != null);
  if (trick) return { from: trick.rifkiFrom, to: trick.seat };
  // Tur kaydı yok, puandan bulunur: yalnız Rıfkı oynandıysa ceza yazılan oyuncu yemiştir. Çift Ceza'da
  // Rıfkı'nın puanı diğer cezanınkine tam bölünmez, puanı bölünmeyen oyuncu yemiştir.
  const other = hand.types.find(type => type !== "rifki");
  const eaters = [0, 1, 2, 3].filter(seat => (other ? hand.points[seat] % mode.points[other] !== 0 : hand.points[seat] < 0));
  return eaters.length === 1 && !(other && hand.manual) ? { from: null, to: eaters[0] } : null;
}

// Cezalar bittiğinde sonuncu olup oyunu artıda bitirdi mi (önce tüm cezaların oynandığı modlarda)
function isComeback(game, seat) {
  const penalties = game.hands.filter(h => !h.isTrump);
  if (penalties.length !== game.mode.penaltyHands || !isUp(game, seat)) return false;
  const totals = [0, 1, 2, 3].map(s => penalties.reduce((sum, h) => sum + h.points[s], 0));
  return totals[seat] === Math.min(...totals) && totals.some(t => t > totals[seat]);
}

// Kart kaydı olan eller / o ellerdeki turlar
const cardHands = game => game.hands.filter(h => h.played);
const cardTricks = hands => hands.flatMap(h => h.played.tricks.map(trick => ({ ...trick, hand: h })));
// Bu turu kozla çakarak alan var mı (kozla başlanan tur sayılmaz)
const isRuffed = ({ hand, winner, plays }) =>
  hand.isTrump && winner.card.suit === hand.trumpSuit && plays[0].card.suit !== hand.trumpSuit;

// Bu ceza oynanırken attığı ve başkasının aldığı ceza kartları (kart başına 1)
const fedCards = (game, seat, type, isPenaltyCard) => cardTricks(cardHands(game).filter(h => h.types.includes(type)))
  .flatMap(t => countIf(t.winner.seat !== seat && t.plays.some(p => p.seat === seat && isPenaltyCard(p.card))));

const countIf = test => (test ? [1] : []);
const nonZero = list => list.filter(v => v !== 0);

// Ekranda bu sırayla, kendi başlıkları altında gösterilir. Kategori içindeki sıra ACHIEVEMENTS sırasıdır.
export const ACHIEVEMENT_CATEGORIES = [
  { id: "oyun_sonu", title: "Oyun Sonu" },
  { id: "ceza", title: "Cezalar" },
  { id: "rifki", title: "Rıfkı" },
  { id: "koz", title: "Kozlar" },
  { id: "dagitim", title: "Kart Şansı" }
];

export const ACHIEVEMENTS = [
  // Oyun Sonu
  { id: "cikma", category: "oyun_sonu", icon: "📈", title: "Çıkma", desc: "Oyunu artı puanla bitirme sayısı", type: "sum",
    values: (g, s) => countIf(isUp(g, s)) },
  { id: "batma", category: "oyun_sonu", icon: "📉", title: "Batma", desc: "Oyunu eksi puanla bitirme sayısı", type: "sum",
    values: (g, s) => countIf(isDown(g, s)) },
  // Oyunlar arasında sayıldığı için ayrı hesaplanır (getAchievements)
  { id: "seri", category: "oyun_sonu", icon: "🔥", title: "Seri", desc: "Üst üste en fazla çıkma", type: "streak", test: isUp },
  { id: "serseri", category: "oyun_sonu", icon: "🌪️", title: "Serseri", desc: "Üst üste en fazla batma", type: "streak", test: isDown },
  { id: "dipten_donus", category: "oyun_sonu", icon: "🚀", title: "Dipten Dönüş", desc: "Cezalar bittiğinde sonuncuyken çıktığı oyun", type: "sum",
    modes: mode => mode.selection === "draft_upfront", values: (g, s) => countIf(isComeback(g, s)) },
  { id: "en_yuksek", category: "oyun_sonu", icon: "🤴", title: "King", desc: "En yüksek oyun sonu puanı", type: "max", values: (g, s) => [g.totals[s]] },
  { id: "en_dusuk", category: "oyun_sonu", icon: "🌊", title: "Dip", desc: "En düşük oyun sonu puanı", type: "min", values: (g, s) => [g.totals[s]] },
  // Cezalar
  { id: "kapat_kapat", category: "ceza", icon: "🕳️", title: "Kapat kapat", desc: "Kendi seçtiği elde yediği en fazla ceza", type: "min",
    values: (g, s) => ownHands(g, s, false).map(h => h.points[s]).filter(p => p < 0) },
  { id: "muebbet", category: "ceza", icon: "⛓️", title: "Müebbet", desc: "Kimin seçtiği fark etmez, bir elde yediği en fazla ceza", type: "min",
    values: (g, s) => g.hands.filter(h => !h.isTrump).map(h => h.points[s]).filter(p => p < 0) },
  { id: "tertemiz", category: "ceza", icon: "🧼", title: "Tertemiz", desc: "Bir oyunda 0 puanla kapattığı en fazla ceza eli", type: "max",
    values: (g, s) => nonZero([g.hands.filter(h => !h.isTrump && h.points[s] === 0).length]) },
  { id: "kiz_babasi", category: "ceza", icon: "💐", title: "Kız Babası", desc: "Kız Almaz'da başkasına yedirdiği kız sayısı", type: "sum",
    values: (g, s) => fedCards(g, s, "no_queens", isQueen) },
  { id: "herifci", category: "ceza", icon: "🕺", title: "Herifçi", desc: "Erkek Almaz'da başkasına yedirdiği erkek sayısı", type: "sum",
    values: (g, s) => fedCards(g, s, "no_men", isMan) },
  { id: "askimsin", category: "ceza", icon: "💘", title: "Aşkımsın", desc: "Kupa Almaz'da başkasına yedirdiği kupa sayısı", type: "sum",
    values: (g, s) => fedCards(g, s, "no_hearts", isHeart) },
  // Rıfkı
  { id: "rifkici", category: "rifki", icon: "🧲", title: "Rıfkıcı", desc: "Rıfkı yeme sayısı", type: "sum",
    values: (g, s) => g.hands.flatMap(h => countIf(getRifki(h, g.mode)?.to === s)) },
  { id: "oz_rifkici", category: "rifki", icon: "🪃", title: "ÖzRıfkıcı", desc: "Kendi Rıfkı'sını yeme sayısı", type: "sum",
    values: (g, s) => g.hands.flatMap(h => { const r = getRifki(h, g.mode); return countIf(r?.to === s && r.from === s); }) },
  { id: "rifki_avcisi", category: "rifki", icon: "🎯", title: "Rıfkı Avcısı", desc: "Rıfkı'yı başkasına yedirme sayısı", type: "sum",
    values: (g, s) => g.hands.flatMap(h => { const r = getRifki(h, g.mode); return countIf(r?.from === s && r.to !== s); }) },
  // Kozlar
  { id: "hepsi_benim", category: "koz", icon: "💰", title: "Hepsi benim", desc: "Kendi seçtiği elde aldığı en fazla puan", type: "max",
    values: (g, s) => g.hands.filter(h => h.selector === s && h.points[s] > 0).map(h => h.points[s]) },
  { id: "koz_krali", category: "koz", icon: "👑", title: "Koz Kralı", desc: "Tek koz elinde aldığı en fazla el", type: "max",
    values: (g, s) => nonZero(g.hands.filter(h => h.isTrump && !h.manual)
      .map(h => h.points[s] / (g.mode.points.trump * multiplier(g, h, s)))) },
  { id: "cakici", category: "koz", icon: "⚡", title: "Çakıcı", desc: "Kozla çakarak aldığı el sayısı", type: "sum",
    values: (g, s) => cardTricks(cardHands(g)).flatMap(t => countIf(isRuffed(t) && t.winner.seat === s)) },
  { id: "sniper", category: "koz", icon: "🏹", title: "Sniper", desc: "Bir koz elinde çakarak aldığı en fazla el", type: "max",
    values: (g, s) => nonZero(cardHands(g).map(h => cardTricks([h]).filter(t => isRuffed(t) && t.winner.seat === s).length)) },
  { id: "yanan_as", category: "koz", icon: "🥀", title: "Yanan As", desc: "Yerdeki renkten attığı As'a çakılma sayısı", type: "sum",
    values: (g, s) => cardTricks(cardHands(g)).flatMap(t => countIf(isRuffed(t) && t.winner.seat !== s &&
      t.plays.some(p => p.seat === s && p.card.rank === 14 && p.card.suit === t.plays[0].card.suit))) },
  // Kart Şansı
  { id: "koz_zengini", category: "dagitim", icon: "💎", title: "Koz Zengini", desc: "Bir koz elinde eline gelen en fazla koz", type: "max",
    values: (g, s) => nonZero(cardHands(g).filter(h => h.isTrump)
      .map(h => h.played.deal[s].filter(c => c.suit === h.trumpSuit).length)) },
  { id: "as_yagmuru", category: "dagitim", icon: "🌧️", title: "As Yağmuru", desc: "Eline 3 veya 4 As gelme sayısı", type: "sum",
    values: (g, s) => cardHands(g).flatMap(h => countIf(h.played.deal[s].filter(c => c.rank === 14).length >= 3)) },
  { id: "tek_renk", category: "dagitim", icon: "🎨", title: "Tek Renk", desc: "Eline aynı renkten gelen en fazla kart", type: "max",
    values: (g, s) => cardHands(g).map(h => Math.max(...SUITS.map(suit => h.played.deal[s].filter(c => c.suit === suit).length))) }
];

const typesByLabel = Object.fromEntries([
  ...Object.entries(GAME_TYPES).map(([type, g]) => [g.label, type]),
  ...Object.values(TRUMP_GAMES).map(t => [t.label, t.id]),
  ["Koz Sinek ☘", "trump_C"] // eski sürümün yazımı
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
    tricks: hand.tricks || []
  };
}

// Geçmiş kaydını hesaplamalara hazırlar
export const readGame = record => ({
  mode: getMode(record),
  totals: record.totals,
  hands: (record.hands || []).filter(h => !h.noStats).map(readHand)
});

// Tek modun kayıtlarından: [{ id, category, icon, title, desc, ranking: [{ name, value }] }], sıralama iyiden kötüye
export function getAchievements(records, modeId) {
  const mode = getMode({ mode: modeId });
  const names = new Map();  // anahtar -> en son kullanılan ad
  const values = new Map(); // "achievement|oyuncu" -> değer
  const runs = new Map();   // "achievement|oyuncu" -> süren seri

  for (const record of sortHistory(records).reverse()) { // eskiden yeniye
    const game = { ...readGame(record), mode };
    record.players.forEach((name, seat) => {
      const player = getNameKey(name);
      names.set(player, getPlayerName(name));
      for (const a of ACHIEVEMENTS) {
        const key = `${a.id}|${player}`;
        let found;
        if (a.type === "streak") {
          runs.set(key, a.test(game, seat) ? (runs.get(key) || 0) + 1 : 0);
          found = nonZero([runs.get(key)]);
        } else found = a.values(game, seat);
        for (const value of found) {
          const old = values.get(key);
          if (old === undefined) values.set(key, value);
          else values.set(key, a.type === "sum" ? old + value : a.type === "min" ? Math.min(old, value) : Math.max(old, value));
        }
      }
    });
  }

  return ACHIEVEMENTS.filter(a => !a.modes || a.modes(mode)).map(({ id, category, icon, title, desc, type }) => {
    const direction = type === "min" ? 1 : -1;
    const ranking = [...names].filter(([player]) => values.has(`${id}|${player}`))
      .map(([player, name]) => ({ name, value: values.get(`${id}|${player}`) }))
      .sort((a, b) => direction * (a.value - b.value) || a.name.localeCompare(b.name, "tr"));
    return { id, category, icon, title, desc, ranking };
  });
}
