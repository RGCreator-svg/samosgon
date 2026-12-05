const listeners = new Map();
let eventSequence = 0;
let persistedEventState = null;

export function attachGameEventState(state) {
  if (!state || typeof state !== "object") throw new TypeError("Игровое состояние обязательно");
  state.gameEventState ??= { sequence: 0 };
  if (!Number.isFinite(Number(state.gameEventState.sequence))) state.gameEventState.sequence = 0;
  persistedEventState = state.gameEventState;
  eventSequence = Math.max(eventSequence, Math.max(0, Math.floor(Number(persistedEventState.sequence) || 0)));
  return eventSequence;
}

export const GAME_EVENTS = Object.freeze({
  NOTIFICATION: "notification",
  TAB_CHANGED: "tab-change",
  DAY_STARTED: "day:started",
  DAY_ADVANCED: "day:advanced",
  SAVE_COMPLETED: "save:completed",
  SAVE_FAILED: "save:failed"
});

export function onGameEvent(type, handler) {
  if (typeof type !== "string" || !type || typeof handler !== "function") {
    throw new TypeError("Для подписки нужны имя события и функция-обработчик");
  }
  const bucket = listeners.get(type) || new Set();
  bucket.add(handler);
  listeners.set(type, bucket);
  return () => offGameEvent(type, handler);
}

export function onceGameEvent(type, handler) {
  let unsubscribe;
  unsubscribe = onGameEvent(type, payload => {
    unsubscribe();
    handler(payload);
  });
  return unsubscribe;
}

export function offGameEvent(type, handler) {
  const bucket = listeners.get(type);
  if (!bucket) return false;
  const removed = bucket.delete(handler);
  if (!bucket.size) listeners.delete(type);
  return removed;
}

export function emitGameEvent(type, detail = {}) {
  if (typeof type !== "string" || !type) throw new TypeError("Имя события обязательно");
  eventSequence += 1;
  if (persistedEventState) persistedEventState.sequence = eventSequence;
  const event = Object.freeze({
    type,
    detail,
    sequence: eventSequence,
    timestamp: Date.now()
  });
  const handlers = [...(listeners.get(type) || [])];
  for (const handler of handlers) {
    try {
      handler(event);
    } catch (error) {
      console.error(`Ошибка обработчика игрового события "${type}":`, error);
    }
  }

  // Совместимость с внешними виджетами, подписанными на DOM CustomEvent.
  if (typeof globalThis.window?.dispatchEvent === "function" && typeof globalThis.CustomEvent === "function") {
    globalThis.window.dispatchEvent(new CustomEvent(`samosgon:${type}`, { detail: type === GAME_EVENTS.TAB_CHANGED ? detail.tabId : event }));
  }
  return event;
}

export function clearGameEventListeners(type) {
  if (type) listeners.delete(type);
  else listeners.clear();
}
