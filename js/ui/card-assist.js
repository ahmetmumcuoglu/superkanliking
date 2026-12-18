// =========================================================
// OYNANABİLİR KART VURGUSU AYARI
// Her oyuncu kendi ekranı için seçer: Kapalı / Sadece sıramda / Her zaman.
// Seçim bu tarayıcıda saklanır, diğer oyuncuları etkilemez.
// =========================================================
import { CARD_ASSIST_LEVELS, DEFAULT_CARD_ASSIST } from "../rules.js";
import { state } from "../state.js";
import { renderGameUI } from "./table.js";

export function initCardAssist() {
  const select = document.getElementById("card-assist-select");
  if (!CARD_ASSIST_LEVELS[state.cardAssist]) state.cardAssist = DEFAULT_CARD_ASSIST;

  select.innerHTML = Object.entries(CARD_ASSIST_LEVELS)
    .map(([id, label]) => `<option value="${id}">${label}</option>`)
    .join("");
  select.value = state.cardAssist;

  select.addEventListener("change", () => {
    state.cardAssist = select.value;
    try { localStorage.setItem("cardAssist", select.value); } catch { /* gizli sekme vb. */ }
    if (state.currentRoomData) renderGameUI(state.currentRoomData);
  });
}
