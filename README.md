# King Online

4 kişilik, oda kodlu online King kart oyunu. Oda kurarken mod seçilir:

- **Süper Kanlı Mod**: 12 ceza + 8 koz. Tüm oyunlar baştan sırayla seçilir, seçen oyuncuya 2x yazılır.
- **Klasik King**: 12 ceza + 8 koz (oyuncu başına 3 ceza + 2 koz). Her elde kartlar dağıtılır, sırası gelen eline bakıp oyunu seçer. İlk turda (ilk 4 el) koz seçilemez, 2x yoktur.
- **Çift Ceza**: 12 ceza eli + 8 koz. Seçim akışı Klasik King gibidir, ama her ceza elinde 2 farklı ceza birlikte oynanır (her ceza toplam 4 kez). Ceza kartı atmak zorunluysa en yüksek puanlısı atılır. Kozda el başına 100 puan, 2x yoktur.

Saf HTML/CSS/JavaScript, build adımı yok. Oyuncular arası senkronizasyon Firebase Realtime Database ile yapılıyor.

## Yerelde çalıştırma

Kod ES modülleri kullandığı için `index.html` dosyaya çift tıklayarak (`file://`) açılmaz, küçük bir web sunucusu gerekir:

```sh
python3 -m http.server 8000
# Tarayıcıda: http://localhost:8000
```

> Not: Yerel sürüm de canlı Firebase veritabanına bağlanır.

## Testler

Node.js 20+ gerekir, ek paket kurulmaz:

```sh
npm test
```

- `tests/rules.test.js`: kart atma kuralları, puanlar, erken bitiş, mod tanımlarının tutarlılığı
- `tests/simulation.test.js`: her oyun türünde yüzlerce rastgele (kurallara uygun) el; toplam puan ve el sayısı kontrolü
- `tests/game-flow.test.js`: kart atma ve el toplama akışı (sahte Firebase ile), hızlı oynama hatasının tekrarlanmadığı

## Kod yapısı

```
index.html            Sayfa iskeleti (ekranlar, modallar)
style.css             Tüm stiller
js/
  main.js             Giriş noktası: modülleri başlatır
  rules.js            Saf kurallar: modlar (MODES), oyun türleri (GAME_TYPES),
                      kart atma kontrolü, el sonucu, puanlar — DOM/Firebase'e bağlı değil
  state.js            Bu tarayıcıya ait paylaşılan durum (koltuk, oda referansı...)
  firebase.js         Firebase bağlantısı
  lobby.js            Oda kurma / katılma / bağlanma
  game.js             Oyun akışı: dağıtım, kart atma, el toplama, ön hamle
  draft.js            Oyun seçimi: baştan sıralama veya el başında seçim
  claim.js            Koz ellerinde eli açma ve oylama
  history.js          Biten oyunların kaydı, çıkma ve batma sayıları
  achievements.js     Geçmiş kayıtlarından mod bazında achievement hesapları
  players.js          Oyuncuların ismi, nicki, fotoğrafı ve takma adları
  profile.js          Oyuncu profili hesapları
  new-game.js         Biten oyundan sonra aynı odada yeni oyun
  undo.js             Geri alma: oyuncunun son kartından öncesine dönüş
  manual-finish.js    Hatalı eli manuel bitirme
  ui/
    common.js         Bildirim, kart HTML'i, koltuk yerleşimi
    table.js          Masa ve oyuncu kutularının çizimi
    table-background.js  Her elde değişen masa fotoğrafı
    animations.js     Biten elin şeffaflaşması, ceza kartlarının uçması
    penalty-effects.js   Rıfkı finalleri ve diğer ceza ellerinin efektleri
    history.js        "Geçmiş Oyunlar" penceresi (lobi ve oyun içi)
    profile.js        Oyuncu profili penceresi
    penalty-icons.js  Ceza imgeleri (puan tablosundaki Kalan Cezalar)
    motion.js         Dağıtma ve kart atma hareketleri
    sound.js          Kart, el alma ve sıra sesleri (⋯ menüsünden açılır)
    modal.js          Pencerelerin ortak kapanışı (Esc, dışına dokunma)
    game-menu.js      Üst bardaki ⋯ menüsü (kart yardımı, eli bitir)
    last-trick.js     Sürüklenebilir "Son El" butonu
    scoreboard.js     Puan tablosu
tests/                Node testleri
```

## Geçmiş oyunlar için Firebase kuralı

Biten oyunlar `history` altına yazılır. Firebase konsolunda Realtime Database → Rules içinde, `rules` bloğuna mevcut kurallara dokunmadan şu eklenmelidir (izin yoksa oyun çalışır ama geçmiş kaydedilmez):

```json
"history": {
  ".read": true,
  "$id": {
    ".write": "!data.exists() && newData.exists()",
    ".validate": "newData.hasChildren(['code', 'players', 'totals'])"
  }
}
```

Her elde oynanan kartlar da kısa yazımla kaydedilir (biçimi: `js/rules.js`, "Oynanan kartların kaydı"); karta bağlı achievementlar bundan hesaplanır.

Kayıtlar yalnızca eklenebilir; oyundan değiştirilemez veya silinemez.

## Yeni mod eklemek

1. `js/rules.js` içinde `MODES`'a yeni bir tanım ekle (el sayıları, ceza kotaları, çarpan, puanlar).
2. Yeni bir ceza oyunu gerekiyorsa `GAME_TYPES`'a kuralıyla birlikte ekle.
3. `npm test` — mod tanımı tutarlılık testleri yeni modu otomatik kontrol eder.

Mod lobideki listeye kendiliğinden eklenir. `selection` seçim akışını belirler: `"draft_upfront"` (tüm oyunlar baştan seçilir) veya `"per_hand"` (her elin başında, ele bakarak seçilir). `penaltiesPerHand: 2` ile bir elde iki ceza birlikte oynanır.
