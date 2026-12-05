// Покадровая анимация сторожевого пса с управляемым жизненным циклом.
export const GUARD_DOG_FRAMES = [67, 69, 74, 76, 77]
  .map(frame => "assets/images/home/dog1_" + frame + ".png");

export function initGuardDogAnimation(state, {
  documentRef = globalThis.document,
  windowRef = globalThis.window,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  interval = 120,
  idleInterval = 1000
} = {}) {
  let frameIndex = 0;
  let active = true;
  let timer = null;
  let currentInterval = null;

  const prefersReducedMotion = () =>
    Boolean(windowRef?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  const updateFrame = () => {
    const dog = documentRef?.querySelector?.("#guardDogArt");
    if (!dog) return;
    frameIndex = (frameIndex + 1) % GUARD_DOG_FRAMES.length;
    dog.src = GUARD_DOG_FRAMES[frameIndex];
  };

  const tick = () => {
    if (!active) return;
    const shouldAnimate = Boolean(state.guardDog) && !prefersReducedMotion();
    const nextInterval = shouldAnimate ? interval : idleInterval;

    if (nextInterval !== currentInterval) {
      clearIntervalFn(timer);
      currentInterval = nextInterval;
      timer = setIntervalFn(tick, currentInterval);
    }

    if (shouldAnimate) updateFrame();
  };

  currentInterval = idleInterval;
  timer = setIntervalFn(tick, currentInterval);

  return () => {
    if (!active) return;
    active = false;
    clearIntervalFn(timer);
    timer = null;
  };
}
