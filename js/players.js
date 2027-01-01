// =========================================================
// OYUNCULAR
// Sabit dörtlü. İsim, nick veya fotoğraf değiştirmek için yalnız burayı düzenle.
//   nick     Profilde ismin altında yazar; oyuna bu adla girilirse de aynı oyuncu sayılır
//   photo    Kare fotoğrafın yolu (örn. "photos/selim.jpg"); null ise baş harf gösterilir
//   aliases  Oyunlarda kullandığı diğer adlar (büyük/küçük harf fark etmez)
// =========================================================
export const PLAYERS = [
  { name: "Selim", nick: "DocTroia", photo: "photos/selim.jpg", aliases: [] },
  { name: "Celal", nick: "MoFo", photo: "photos/celal.jpg", aliases: [] },
  { name: "Ahmet", nick: "Mandalina", photo: "photos/ahmet.jpg", aliases: ["Mandalina", "Menemen"] },
  { name: "Gökçe", nick: "Karpuz", photo: "photos/gokce.jpg", aliases: ["gg", "gokce", "Karpuz", "karpuzz"] }
];

const normalize = name => name.trim().toLocaleLowerCase("tr");
const byName = new Map(PLAYERS.flatMap(p => [p.name, p.nick, ...p.aliases].map(n => [normalize(n), p])));

// Kayıtlı oyuncu değilse (misafir) nick ve fotoğraf yoktur
export const getPlayer = name => byName.get(normalize(name)) || { name: name.trim(), nick: null, photo: null, aliases: [] };

// İstatistiklerde gösterilecek ad
export const getPlayerName = name => getPlayer(name).name;

// Aynı kişi ada göre tanınır (büyük/küçük harf fark etmez, takma adlar birleştirilir)
export const getNameKey = name => normalize(getPlayerName(name));
