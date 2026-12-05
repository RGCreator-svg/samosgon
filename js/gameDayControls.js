export function initGameDayControls(state, {
  advanceGameDay,
  advanceDayDependencies,
  render,
  notify,
  onError = error => console.error("Не удалось завершить игровой день:", error),
  documentRef = document,
  windowRef = documentRef?.defaultView ?? globalThis
}) {
  let sleepInProgress = false;
  const selectors = ["#sleepButton", "#advanceDayShortcut"];
  const controls = selectors.map(selector => documentRef.querySelector(selector)).filter(Boolean);

  function handleAdvanceDay(event) {
    event.preventDefault();
    if (sleepInProgress) return;

    const trigger = event.currentTarget;
    const snapshot = JSON.stringify(state);
    sleepInProgress = true;
    controls.forEach(control => { control.disabled = true; });
    if (trigger && !controls.includes(trigger)) trigger.disabled = true;

    try {
      advanceGameDay(state, advanceDayDependencies);
      render();
    } catch (error) {
      onError(error);
      const restored = JSON.parse(snapshot);
      Object.keys(state).forEach(key => delete state[key]);
      Object.assign(state, restored);
      render();
      notify("Не получилось завершить день: изменения отменены. Попробуйте ещё раз.");
    } finally {
      sleepInProgress = false;
      controls.forEach(control => { control.disabled = false; });
      if (trigger && !controls.includes(trigger)) trigger.disabled = false;
    }
  }

  controls.forEach(control => control.addEventListener("click", handleAdvanceDay));
  let destroyed = false;
  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    controls.forEach(control => control.removeEventListener("click", handleAdvanceDay));
    windowRef?.removeEventListener?.("pagehide", cleanup);
  };
  windowRef?.addEventListener?.("pagehide", cleanup, { once: true });
  return cleanup;
}
