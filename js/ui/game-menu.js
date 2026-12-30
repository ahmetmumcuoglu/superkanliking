// =========================================================
// OYUN MENÜSÜ (üst bardaki ⋯)
// Nadiren gereken işler: kart yardımı ayarı ve hatalı eli elle bitirme.
// =========================================================
export function initGameMenu() {
  const wrapper = document.getElementById("game-menu");
  const btn = document.getElementById("btn-game-menu");
  const popover = document.getElementById("game-menu-popover");
  const bar = document.querySelector(".top-bar");

  const setOpen = open => {
    popover.classList.toggle("hidden", !open);
    btn.setAttribute("aria-expanded", String(open));
    bar.classList.toggle("menu-open", open); // el başındaki seçim penceresinin üstünde kalsın
  };

  btn.addEventListener("click", () => setOpen(popover.classList.contains("hidden")));
  // Dışarıya tıklanınca veya menüden bir iş seçilince kapanır; ayar değiştirmek kapatmaz.
  // Yakalama aşamasında dinlenir: bazı düğmeler tıklamayı yukarı iletmez (oyun sırası gibi).
  document.addEventListener("click", e => {
    if (!wrapper.contains(e.target)) setOpen(false);
  }, true);
  popover.addEventListener("click", e => {
    if (e.target.closest("button")) setOpen(false);
  });
  wrapper.addEventListener("keydown", e => {
    if (e.key !== "Escape" || popover.classList.contains("hidden")) return;
    setOpen(false);
    btn.focus();
  });
}
