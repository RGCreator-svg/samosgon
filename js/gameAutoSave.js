export function initGameAutoSave(save, {
  windowRef = globalThis.window,
  documentRef = globalThis.document,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  interval = 15000
} = {}) {
  if (typeof save !== "function") return () => {};
  let active = true;
  let timer = null;
  const stop = () => {
    if (timer === null) return;
    clearIntervalFn?.(timer);
    timer = null;
  };
  const start = () => {
    if (!active || timer !== null || documentRef?.visibilityState === "hidden") return;
    timer = setIntervalFn(() => {
      if (active) save();
    }, interval);
  };
  const onVisibilityChange = () => {
    if (documentRef?.visibilityState === "hidden") {
      if (active) save();
      stop();
    } else {
      start();
    }
  };
  const cleanup = () => {
    if (!active) return;
    active = false;
    stop();
    windowRef?.removeEventListener?.("beforeunload", save);
    windowRef?.removeEventListener?.("pagehide", save);
    documentRef?.removeEventListener?.("visibilitychange", onVisibilityChange);
    windowRef?.removeEventListener?.("pagehide", cleanup);
  };
  start();
  windowRef?.addEventListener?.("beforeunload", save);
  windowRef?.addEventListener?.("pagehide", save);
  documentRef?.addEventListener?.("visibilitychange", onVisibilityChange);
  windowRef?.addEventListener?.("pagehide", cleanup, { once: true });
  return cleanup;
}
