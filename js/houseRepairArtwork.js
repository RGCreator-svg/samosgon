/**
 * Декоративная отрисовка карточек ремонта дома.
 * Все наблюдатели и обработчики принадлежат экземпляру и освобождаются через cleanup.
 */
export function initHouseRepairArtwork({
  documentRef = globalThis.document,
  ImageCtor = globalThis.Image,
  MutationObserverCtor = globalThis.MutationObserver,
  ResizeObserverCtor = globalThis.ResizeObserver,
  windowRef = globalThis.window
} = {}) {
  if (!documentRef || typeof ImageCtor !== "function") return () => {};

  const cards = [...documentRef.querySelectorAll(".house-part-card")];
  const depot = new ImageCtor();
  const achievement = new ImageCtor();
  depot.decoding = "async";
  achievement.decoding = "async";
  depot.fetchPriority = "low";
  achievement.fetchPriority = "low";
  const mutationObservers = [];
  const resizeObservers = [];
  const pendingDraws = new Map();
  let drawFrame = 0;
  let cleaned = false;

  const requestFrame = windowRef?.requestAnimationFrame?.bind(windowRef)
    || (callback => callback());
  const cancelFrame = windowRef?.cancelAnimationFrame?.bind(windowRef) || (() => {});

  const flushDraws = () => {
    drawFrame = 0;
    if (cleaned) return;
    const queued = [...pendingDraws.entries()];
    pendingDraws.clear();
    queued.forEach(([card, canvas]) => drawCard(card, canvas));
  };

  const scheduleDraw = (card, canvas) => {
    if (cleaned) return;
    pendingDraws.set(card, canvas);
    if (!drawFrame) drawFrame = requestFrame(flushDraws);
  };

  depot.src = "assets/images/ui/depot.png";
  achievement.src = "assets/images/ui/achievement_task.png";

  const drawCard = (card, canvas) => {
    if (cleaned || !depot.naturalWidth) return;
    const rect = card.getBoundingClientRect();
    const dpr = Math.max(1, windowRef?.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, width, height);
    // LC_baibang is a panel background: cover-crop while preserving its source ratio.
    const sourceWidth = 449, sourceHeight = 269;
    const scale = Math.max(width / sourceWidth, height / sourceHeight);
    const drawWidth = sourceWidth * scale, drawHeight = sourceHeight * scale;
    context.drawImage(
      depot, 1, 334, sourceWidth, sourceHeight,
      (width - drawWidth) / 2, (height - drawHeight) / 2,
      drawWidth, drawHeight
    );
  };

  const cardCanvases = cards.map(card => {
    card.style.position = "relative";
    card.style.isolation = "isolate";
    const content = card.firstElementChild;
    if (content) {
      content.style.position = "relative";
      content.style.zIndex = "1";
    }
    let canvas = card.querySelector(".house-part-artwork");
    if (!canvas) {
      canvas = documentRef.createElement("canvas");
      canvas.className = "house-part-artwork";
      canvas.setAttribute("aria-hidden", "true");
      card.prepend(canvas);
    }
    return { card, canvas };
  });

  const redrawAll = () => {
    if (cleaned) return;
    cardCanvases.forEach(({ card, canvas }) => scheduleDraw(card, canvas));
  };
  depot.addEventListener?.("load", redrawAll);
  achievement.addEventListener?.("load", redrawAll);

  cardCanvases.forEach(({ card, canvas }) => {
    const redraw = () => scheduleDraw(card, canvas);
    if (typeof MutationObserverCtor === "function") {
      const observer = new MutationObserverCtor(redraw);
      observer.observe(card, { attributes: true, attributeFilter: ["data-stage"] });
      mutationObservers.push(observer);
    }
    if (typeof ResizeObserverCtor === "function") {
      const observer = new ResizeObserverCtor(redraw);
      observer.observe(card);
      resizeObservers.push(observer);
    }
  });
  redrawAll();

  const conditionStar = documentRef.querySelector("#houseConditionStar");
  let drawStar = null;
  if (conditionStar) {
    const context = conditionStar.getContext?.("2d");
    drawStar = () => {
      if (cleaned || !achievement.naturalWidth || !context) return;
      context.clearRect(0, 0, 69, 67);
      // everday_5 — декоративный значок рядом с подписью состояния дома.
      context.drawImage(achievement, 772, 70, 69, 67, 0, 0, 69, 67);
    };
    achievement.addEventListener?.("load", drawStar);
    drawStar();
  }

  return () => {
    if (cleaned) return;
    cleaned = true;
    if (drawFrame) cancelFrame(drawFrame);
    drawFrame = 0;
    pendingDraws.clear();
    depot.removeEventListener?.("load", redrawAll);
    achievement.removeEventListener?.("load", redrawAll);
    if (drawStar) achievement.removeEventListener?.("load", drawStar);
    mutationObservers.forEach(observer => observer.disconnect());
    resizeObservers.forEach(observer => observer.disconnect());
    mutationObservers.length = 0;
    resizeObservers.length = 0;
  };
}
