import { emitGameEvent, GAME_EVENTS } from "./gameEventBus.js";

const $ = selector => document.querySelector(selector);

export function createGameFeedback(state, saveGame, onNotification = () => {}) {
  function save() {
    const saved = saveGame(state);
    const indicator = $("#saveStatus");
    if (indicator) {
      if (saved) {
        const time = new Date().toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
        indicator.textContent = "✓ Сохранено";
        indicator.dataset.status = "saved";
        indicator.title = "Последнее сохранение: " + time;
      } else {
        indicator.textContent = "⚠ Ошибка сохранения";
        indicator.dataset.status = "error";
        indicator.title = "Браузер не смог записать сохранение. Проверьте свободное место и настройки приватности.";
      }
    }
    return saved;
  }

  function notify(message) {
    emitGameEvent(GAME_EVENTS.NOTIFICATION, { message, day: state.day });
    onNotification(message);
    const container = $("#notifications");
    if (!container) return;
    const item = document.createElement("div");
    item.className = "notification";
    item.textContent = message;
    container.prepend(item);
    while (container.children.length > 8) container.lastChild.remove();
    const eventCount = document.querySelector("#eventCount");
    if (eventCount) eventCount.textContent = String(container.children.length);
  }

  return { save, notify };
}
