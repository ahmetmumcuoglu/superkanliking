// =========================================================
// MASA ARKA PLANI
// Orta alandaki fotoğraf her elde sırayla değişir. El numarasına göre seçildiği için
// tüm oyuncular aynı anda aynı fotoğrafı görür, sayfa yenilense de değişmez.
// Yeni fotoğraf eklemek için dosyayı ana klasöre koyup adını bu listeye yaz.
// =========================================================
export const TABLE_BACKGROUNDS = ["king.jpg", "selim.jfif", "celal.jpeg", "yildiz.jfif"];

export function getTableBackground(handNumber) {
  const index = Math.max(0, (Number(handNumber) || 1) - 1);
  return TABLE_BACKGROUNDS[index % TABLE_BACKGROUNDS.length];
}

export function updateTableBackground(handNumber) {
  const img = document.querySelector(".felt-bg-image");
  if (!img) return;
  const src = getTableBackground(handNumber);
  if (img.getAttribute("src") === src) return;
  img.setAttribute("src", src);
  // Sonraki elin fotoğrafı önceden indirilir, el değişince beklenmez
  new Image().src = getTableBackground(Number(handNumber) + 1);
}
