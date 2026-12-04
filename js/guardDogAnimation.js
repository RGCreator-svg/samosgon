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
  const timer = setIntervalFn(() => {
    if (!active || !state.guardDog) return;
    if (windowRef?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    const dog = documentRef?.querySelector?.("#guardDogArt");
    if (!dog) return;
    frameIndex = (frameIndex + 1) % GUARD_DOG_FRAMES.length;
    dog.src = GUARD_DOG_FRAMES[frameIndex];
  }, interval);

  return () => {
    if (!active) return;
    active = false;
    clearIntervalFn(timer);
  };
}
