// GSAP-анимации карточек ремонта. Игровая логика и разметка остаются в game.js.
import { bindManagedListener } from "./eventBindings.js";
const motionAllowed = () => !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const animatedCards = new WeakSet();
const pulseTweens = new WeakMap();

export function animateTabPanel(section) {
  const gsap = window.gsap;
  if (!section || !gsap || !motionAllowed()) return;
  gsap.fromTo(section,
    { opacity: 0.72 },
    { opacity: 1, duration: 0.18, ease: "power1.out", clearProps: "opacity" }
  );
}

export function animateRepairCards(cards = []) {
  const gsap = window.gsap;
  if (!gsap || !motionAllowed()) return;
  const fresh = cards.filter(card => card && !animatedCards.has(card));
  bindRepairCardInteractions();
  if (fresh.length) {
    fresh.forEach(card => animatedCards.add(card));
    gsap.fromTo(fresh,
      { y: 22, opacity: 0, scale: 0.97 },
      { y: 0, opacity: 1, scale: 1, duration: 0.42, stagger: 0.07, ease: "back.out(1.45)", clearProps: "transform,opacity" }
    );
  }
  cards.forEach(card => {
    if (!card) return;
    const needsAttention = card.dataset.attention === "true";
    const existing = pulseTweens.get(card);
    if (needsAttention && !existing) {
      pulseTweens.set(card, gsap.to(card, { scale: 1.018, duration: 0.9, repeat: -1, yoyo: true, ease: "sine.inOut", transformOrigin: "center center" }));
    } else if (!needsAttention && existing) {
      existing.kill();
      pulseTweens.delete(card);
      gsap.to(card, { scale: 1, duration: 0.16, overwrite: true });
    }
  });
}

function bindRepairCardInteractions() {
  const root = document.querySelector("#housePartsGrid");
  const gsap = window.gsap;
  if (!root || !gsap) return;
  bindManagedListener(root, "pointerover", event => {
    const card = event.target.closest?.(".house-part-card");
    if (!card || card.contains(event.relatedTarget)) return;
    gsap.to(card, { scale: 1.025, duration: 0.14, ease: "power1.out", overwrite: true });
  }, "repair-card-pointerover");
  bindManagedListener(root, "pointerout", event => {
    const card = event.target.closest?.(".house-part-card");
    if (!card || card.contains(event.relatedTarget)) return;
    const pulse = pulseTweens.get(card);
    if (pulse && card.dataset.attention === "true") pulse.restart();
    else gsap.to(card, { scale: 1, duration: 0.14, ease: "power1.out", overwrite: true });
  }, "repair-card-pointerout");
  bindManagedListener(root, "pointerdown", event => {
    const card = event.target.closest?.(".house-part-card");
    if (card && !event.target.closest?.("button:disabled")) gsap.to(card, { scale: 0.975, duration: 0.07, overwrite: true });
  }, "repair-card-pointerdown");
  bindManagedListener(root, "pointerup", event => {
    const card = event.target.closest?.(".house-part-card");
    if (card) gsap.to(card, { scale: 1, duration: 0.1, overwrite: true });
  }, "repair-card-pointerup");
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
