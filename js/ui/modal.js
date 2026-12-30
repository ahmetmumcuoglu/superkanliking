// =========================================================
// PENCERELERİN ORTAK KAPANIŞI
// Kapatma düğmesi (.modal-close) olan pencere, Esc ile veya dışına dokununca da kapanır.
// Oyun seçimi gibi kapatılamayan pencerelerde düğme yoktur, bunlar açık kalır.
// =========================================================
const closeModal = modal => modal.querySelector(".modal-close")?.click();

export function initModals() {
  document.addEventListener("click", e => {
    // Yazılan puanlar yanlış bir dokunuşla kaybolmasın
    if (e.target.classList.contains("modal") && !e.target.querySelector("input")) closeModal(e.target);
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const open = [...document.querySelectorAll(".modal:not(.hidden)")].filter(m => m.querySelector(".modal-close"));
    const top = open.sort((a, b) => getComputedStyle(b).zIndex - getComputedStyle(a).zIndex)[0];
    if (top) closeModal(top);
  });
}
