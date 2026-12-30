// =========================================================
// SIRA UYARISI
// Sıra bana geldiğinde, oyuncu başka bir sekmede veya pencerede ise sekme başlığı
// "Sıra sende!" ile asıl başlık arasında yanıp söner. Oyuncu sekmeye dönünce
// veya sıra başkasına geçince durur.
// =========================================================
import { state } from "../state.js";
import { playSound } from "./sound.js";

const BLINK_MS = 1000;
const ALERT_TITLE = "🔔 Sıra sende!";

let baseTitle = null;
let timer = null;
let myTurn = false;

function isLooking() {
  return !document.hidden && document.hasFocus();
}

function stopBlink() {
  if (timer) clearInterval(timer);
  timer = null;
  if (baseTitle !== null) document.title = baseTitle;
}

function startBlink() {
  if (timer) return;
  if (baseTitle === null) baseTitle = document.title;
  let alertShown = false;
  const tick = () => {
    alertShown = !alertShown;
    document.title = alertShown ? ALERT_TITLE : baseTitle;
  };
  tick();
  timer = setInterval(tick, BLINK_MS);
}

function refresh() {
  if (myTurn && !isLooking()) startBlink();
  else stopBlink();
}

// Olay dinleyicileri ilk kullanımda bağlanır (modül tarayıcı dışında da yüklenebilsin)
let listening = false;
function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("focus", refresh);
  // Sıra bendeyken başka yere geçilirse de uyarı başlasın
  window.addEventListener("blur", refresh);
  document.addEventListener("visibilitychange", refresh);
}

// Her ekran çiziminde çağrılır; yalnızca sıranın bana geçtiği an uyarı başlar
export function updateTurnAlert(isMyTurnNow) {
  if (typeof document === "undefined" || typeof document.hasFocus !== "function") return;
  listen();
  const becameMyTurn = isMyTurnNow && !myTurn;
  myTurn = isMyTurnNow;
  if (!myTurn) return stopBlink();
  if (!becameMyTurn) return;
  refresh();
  if (!state.premoveCardId) playSound("turn"); // ön hamle varsa kart zaten kendiliğinden atılır
}
