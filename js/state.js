// =========================================================
// PAYLAŞILAN YEREL DURUM
// Modüller arasında paylaşılan, bu tarayıcıya ait durum (Firebase'e yazılmaz).
// =========================================================
const savedAssist = typeof localStorage !== "undefined" ? localStorage.getItem("cardAssist") : null;

export const state = {
  myRoomCode: null,
  mySeatIndex: null,
  myName: "",
  roomRef: null,        // rooms/<kod> Firebase referansı
  onlineRef: null,      // Kendi koltuğumun online bayrağı (onDisconnect buna bağlı)
  currentRoomData: null, // Odanın en son bilinen hali
  selectedCardId: null,
  isPlayingCard: false,  // Kart atma yazması sürerken çift atmayı engeller
  premoveCardId: null,   // Sıra gelmeden seçilen, sıra gelince otomatik atılacak kart
  cardAssist: savedAssist || "full" // Oynanabilir kart vurgusu: off | turn | full (tarayıcıda saklanır)
};
