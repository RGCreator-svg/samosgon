// GSAP-анимации карточек ремонта. Игровая логика и разметка остаются в game.js.
const motionAllowed = () => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const animatedCards = new WeakSet();

export function animateRepairCards(cards = []) {
  const gsap = window.gsap;
  if (!gsap || !motionAllowed()) return;
  const fresh = cards.filter(card => card && !animatedCards.has(card));
  if (!fresh.length) return;
  fresh.forEach(card => animatedCards.add(card));
  gsap.fromTo(fresh,
    { y: 22, opacity: 0, scale: 0.97 },
    { y: 0, opacity: 1, scale: 1, duration: 0.42, stagger: 0.07, ease: "back.out(1.45)", clearProps: "transform,opacity" }
  );
}

export function playRepairComplete(card, star) {
  const gsap = window.gsap;
  if (!gsap || !motionAllowed()) return;
  const timeline = gsap.timeline();
  if (star) timeline.fromTo(star,
    { scale: 0.35, rotation: -24, opacity: 0 },
    { scale: 1.18, rotation: 0, opacity: 1, duration: 0.28, ease: "back.out(2)" }
  ).to(star, { scale: 1, duration: 0.14, ease: "power1.out" });
  if (card) timeline.fromTo(card,
    { boxShadow: "0 0 0 rgba(255,213,79,0)" },
    { boxShadow: "0 0 22px rgba(255,213,79,0.75)", duration: 0.18, yoyo: true, repeat: 1, ease: "sine.inOut", clearProps: "boxShadow" },
    0
  );
  return timeline;
}
