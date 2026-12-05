const ROOT = new URL("../assets/vendor/sdxFarmGuiGame/assets/", import.meta.url).href;
const atlasCache = new Map();
const activeAnimations = new Set();
let pageLifecycleBound = false;
let destroyed = false;

async function loadAtlas(jsonPath, imagePath) {
  const key = jsonPath + "|" + imagePath;
  if (atlasCache.has(key)) return atlasCache.get(key);
  const promise = (async () => {
    const response = await fetch(jsonPath);
    if (!response.ok) throw new Error("Не удалось загрузить описание атласа: " + jsonPath);
    const raw = await response.text();
    const data = JSON.parse(raw.replace(/^\\uFEFF/, ""));
    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Не удалось загрузить атлас: " + imagePath));
      image.src = imagePath;
    });
    return { data, image };
  })();
  atlasCache.set(key, promise);
  try {
    return await promise;
  } catch (error) {
    atlasCache.delete(key);
    throw error;
  }
}

function drawFrame(ctx, image, res, frame, offsetX, offsetY, width, height) {
  const sprite = res[frame.res];
  if (!sprite) return;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, sprite.x, sprite.y, sprite.w, sprite.h,
    frame.x - offsetX, frame.y - offsetY, sprite.w, sprite.h);
}

function animateCanvas(canvas, atlas, clip, { documentRef = document, windowRef = window } = {}) {
  const frames = clip.frames || [];
  if (!frames.length) return () => {};
  const res = atlas.data.res || {};
  const bounds = frames.map(frame => {
    const sprite = res[frame.res];
    if (!sprite) return null;
    return { left: frame.x, top: frame.y, right: frame.x + sprite.w, bottom: frame.y + sprite.h };
  }).filter(Boolean);
  if (!bounds.length) return () => {};
  const minX = Math.floor(Math.min(...bounds.map(item => item.left)));
  const minY = Math.floor(Math.min(...bounds.map(item => item.top)));
  const maxX = Math.ceil(Math.max(...bounds.map(item => item.right)));
  const maxY = Math.ceil(Math.max(...bounds.map(item => item.bottom)));
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  canvas.width = width;
  canvas.height = height;
  canvas.style.aspectRatio = width + " / " + height;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", canvas.dataset.animationLabel || "Анимированное животное");
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const rate = Math.max(1, Number(clip.frameRate) || 24);
  const durations = frames.map(frame => Math.max(1, Number(frame.duration) || 1) * 1000 / rate);
  let frameIndex = 0;
  let elapsed = 0;
  let lastTime = 0;
  let rafId = 0;
  let active = true;
  let intersectsViewport = true;
  let intersectionObserver = null;
  const motionQuery = windowRef.matchMedia?.("(prefers-reduced-motion: reduce)");
  const paint = () => drawFrame(ctx, atlas.image, res, frames[frameIndex], minX, minY, width, height);
  const stopFrameLoop = () => {
    if (rafId) windowRef.cancelAnimationFrame?.(rafId);
    rafId = 0;
    lastTime = 0;
  };
  const tick = time => {
    rafId = 0;
    if (!active || !intersectsViewport || documentRef.visibilityState === "hidden" || !canvas.isConnected) {
      if (!canvas.isConnected) cleanup();
      return;
    }
    if (lastTime) elapsed += Math.min(100, time - lastTime);
    lastTime = time;
    while (elapsed >= durations[frameIndex]) {
      elapsed -= durations[frameIndex];
      frameIndex = (frameIndex + 1) % frames.length;
      paint();
    }
    rafId = windowRef.requestAnimationFrame(tick);
  };
  const startFrameLoop = () => {
    if (!active || !intersectsViewport || motionQuery?.matches || documentRef.visibilityState === "hidden" || rafId) return;
    lastTime = 0;
    rafId = windowRef.requestAnimationFrame(tick);
  };
  const onVisibilityChange = () => {
    if (documentRef.visibilityState === "hidden") stopFrameLoop();
    else startFrameLoop();
  };
  const onMotionChange = event => {
    if (event.matches) stopFrameLoop();
    else startFrameLoop();
  };
  const cleanup = () => {
    if (!active) return;
    active = false;
    stopFrameLoop();
    documentRef.removeEventListener("visibilitychange", onVisibilityChange);
    motionQuery?.removeEventListener?.("change", onMotionChange);
    intersectionObserver?.disconnect();
    intersectionObserver = null;
    activeAnimations.delete(cleanup);
  };
  documentRef.addEventListener("visibilitychange", onVisibilityChange);
  motionQuery?.addEventListener?.("change", onMotionChange);
  paint();
  activeAnimations.add(cleanup);
  const IntersectionObserverCtor = windowRef.IntersectionObserver;
  if (typeof IntersectionObserverCtor === "function") {
    intersectsViewport = false;
    intersectionObserver = new IntersectionObserverCtor(entries => {
      const entry = entries.find(item => item.target === canvas);
      if (!entry || !active) return;
      intersectsViewport = entry.isIntersecting && entry.intersectionRatio > 0;
      if (intersectsViewport) startFrameLoop();
      else stopFrameLoop();
    });
    intersectionObserver.observe(canvas);
  } else {
    startFrameLoop();
  }
  return cleanup;
}

function cleanupImportedFarmAnimations() {
  if (destroyed) return;
  destroyed = true;
  for (const cleanup of [...activeAnimations]) cleanup();
  globalThis.removeEventListener?.("pagehide", cleanupImportedFarmAnimations);
  pageLifecycleBound = false;
}

export async function initImportedFarmAnimations() {
  if (destroyed) return cleanupImportedFarmAnimations;
  if (!pageLifecycleBound) {
    globalThis.addEventListener?.("pagehide", cleanupImportedFarmAnimations, { once: true });
    pageLifecycleBound = true;
  }
  const animals = [...document.querySelectorAll(".farm-yard-animal")];
  if (!animals.length) return cleanupImportedFarmAnimations;
  const clips = [
    "chick_full_front", "cow_full_front", "pig_full_front", "sheep_full_front",
    "chick_walk_front", "cow_walk_front", "pig_walk_front"
  ];
  try {
    const atlas = await loadAtlas(
      ROOT + "animal/animal_animation.json",
      ROOT + "animal/animal_animation.png"
    );
    if (destroyed) return cleanupImportedFarmAnimations;
    animals.forEach((original, index) => {
      if (!original.isConnected) return;
      const clipName = original.dataset.animationClip || clips[index % clips.length];
      const clip = atlas.data.mc?.[clipName];
      if (!clip) return;
      const canvas = document.createElement("canvas");
      canvas.className = original.className;
      canvas.dataset.animationLabel = original.alt || "Животное на огороде";
      canvas.dataset.animationClip = clipName;
      original.replaceWith(canvas);
      animateCanvas(canvas, atlas, clip);
    });
  } catch (error) {
    console.error("Анимации фермы не загружены:", error);
  }
  return cleanupImportedFarmAnimations;
}
