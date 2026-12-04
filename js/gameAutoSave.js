export function initGameAutoSave(save, {
  windowRef = globalThis.window,
  documentRef = globalThis.document,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  interval = 15000
} = {}) {
  if (typeof save !== "function") return () => {};
  let active = true;
  const onVisibilityChange = () => {
    if (documentRef?.visibilityState === "hidden") save();
  };
  const cleanup = () => {
    if (!active) return;
    active = false;
    clearIntervalFn?.(timer);
    windowRef?.removeEventListener?.("beforeunload", save);
    windowRef?.removeEventListener?.("pagehide", save);
    documentRef?.removeEventListener?.("visibilitychange", onVisibilityChange);
    windowRef?.removeEventListener?.("pagehide", cleanup);
  };
  const timer = setIntervalFn(save, interval);
  windowRef?.addEventListener?.("beforeunload", save);
  windowRef?.addEventListener?.("pagehide", save);
  documentRef?.addEventListener?.("visibilitychange", onVisibilityChange);
  windowRef?.addEventListener?.("pagehide", cleanup, { once: true });
  return cleanup;
}
