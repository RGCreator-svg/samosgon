// Покадровая анимация сторожевого пса с управляемым жизненным циклом.
export const GUARD_DOG_FRAMES = [67, 69, 74, 76, 77]
  .map(frame => "assets/images/home/dog1_" + frame + ".png");

export function initGuardDogAnimation(state, {
  documentRef = globalThis.document,
  windowRef = globalThis.window,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  interval = 120
} = {}) {
  let frameIndex = 0;
  let active = true;
  let timer = null;
  const motionQuery = windowRef?.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;

  const updateFrame = () => {
    if (!active || !state.guardDog || motionQuery?.matches) return;
    const dog = documentRef?.querySelector?.("#guardDogArt");
    if (!dog) return;
    frameIndex = (frameIndex + 1) % GUARD_DOG_FRAMES.length;
    dog.src = GUARD_DOG_FRAMES[frameIndex];
  };

  const sync = () => {
    if (!active) return;
    const shouldAnimate = Boolean(state.guardDog) && !motionQuery?.matches;
    if (shouldAnimate && timer === null) {
      timer = setIntervalFn(updateFrame, interval);
    } else if (!shouldAnimate && timer !== null) {
      clearIntervalFn(timer);
      timer = null;
    }
  };

  const onMotionChange = () => sync();
  motionQuery?.addEventListener?.("change", onMotionChange);
  sync();

  const cleanup = () => {
    if (!active) return;
    active = false;
    if (timer !== null) clearIntervalFn(timer);
    timer = null;
    motionQuery?.removeEventListener?.("change", onMotionChange);
  };
  cleanup.refresh = sync;
  return cleanup;
}
