// =========================================================
// GİRİŞ NOKTASI
// index.html'den yüklenen tek modül: tüm modülleri başlatır.
// =========================================================
import { initLobby } from "./lobby.js";
import { initClaim } from "./claim.js";
import { initManualFinish } from "./manual-finish.js";
import { initNewGame } from "./new-game.js";
import { initUndo } from "./undo.js";
import { initCardAssist } from "./ui/card-assist.js";
import { initGameMenu } from "./ui/game-menu.js";
import { initModals } from "./ui/modal.js";
import { initHistory } from "./ui/history.js";
import { initLastTrickWidget } from "./ui/last-trick.js";
import { initProfile } from "./ui/profile.js";
import { initScoreboard } from "./ui/scoreboard.js";
import { initSound } from "./ui/sound.js";
import { initGameSchedule } from "./ui/schedule.js";

initLobby();
initClaim();
initManualFinish();
initNewGame();
initUndo();
initHistory();
initProfile();
initLastTrickWidget();
initScoreboard();
initGameSchedule();
initCardAssist();
initSound();
initGameMenu();
initModals();
