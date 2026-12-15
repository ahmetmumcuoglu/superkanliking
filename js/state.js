// =========================================================
// PAYLAŞILAN YEREL DURUM
// Modüller arasında paylaşılan, bu tarayıcıya ait durum (Firebase'e yazılmaz).
// =========================================================
export const state = {
  myRoomCode: null,
  mySeatIndex: null,
  myName: "",
  roomRef: null,        // rooms/<kod> Firebase referansı
  currentRoomData: null, // Odanın en son bilinen hali
  selectedCardId: null,
  isPlayingCard: false,  // Kart atma yazması sürerken çift atmayı engeller
  premoveCardId: null    // Sıra gelmeden seçilen, sıra gelince otomatik atılacak kart
};
