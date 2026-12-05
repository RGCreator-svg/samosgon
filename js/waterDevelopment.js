export const WATER_STAGES = Object.freeze([
  { name: "Колодец", desc: "Собственная шахта с доступом к грунтовой воде.", cost: 60, parts: { timber: 2, tools: 1 }, skill: null, button: "⛏ Вырыть колодец", xp: 15 },
  { name: "Насосная система", desc: "Механический насос подаёт воду к грядкам и постройкам.", cost: 180, parts: { metal: 2, pump: 1 }, skill: "handyman", button: "⚙️ Установить насос", xp: 30 },
  { name: "Водонапорная башня", desc: "Резервуар создаёт запас и стабильное давление воды.", cost: 500, parts: { metal: 5, pump: 2, controller: 1 }, skill: "modular_systems", button: "🏗️ Построить водонапорную башню", xp: 60 }
]);

const MATERIAL_NAMES = Object.freeze({
  timber: "пиломатериалы", tools: "набор инструментов", metal: "металлические заготовки",
  pump: "насосный модуль", controller: "контроллер автоматики"
});
const SKILL_NAMES = Object.freeze({ handyman: "«Руки из плеч»", modular_systems: "«Модульные системы»" });

export function getWaterLevel(state) {
  return Math.max(0, Math.min(WATER_STAGES.length, Number(state.waterSystem?.level) || 0));
}

export function upgradeWaterSystem(state, partsCatalog = []) {
  const level = getWaterLevel(state);
  const stage = WATER_STAGES[level];
  if (!stage) return { ok: false, reason: "complete", message: "Водоснабжение уже полностью развито." };
  if (stage.skill && !state.skills?.includes(stage.skill)) {
    return { ok: false, reason: "skill", message: "Для этого этапа нужен навык: " + stage.skill + "." };
  }
  if ((Number(state.money) || 0) < stage.cost) {
    return { ok: false, reason: "money", message: "Для строительства «" + stage.name + "» нужно " + stage.cost + " монет." };
  }
  state.parts ??= {};
  const missing = Object.entries(stage.parts).filter(([id, amount]) => (Number(state.parts[id]) || 0) < amount);
  if (missing.length) {
    const details = missing.map(([id, amount]) => {
      const label = partsCatalog.find(part => part.id === id)?.name || id;
      return label + " × " + (amount - (Number(state.parts[id]) || 0));
    });
    return { ok: false, reason: "materials", message: "Не хватает материалов для «" + stage.name + "»: " + details.join(", ") + "." };
  }
  state.money = (Number(state.money) || 0) - stage.cost;
  for (const [id, amount] of Object.entries(stage.parts)) state.parts[id] = (Number(state.parts[id]) || 0) - amount;
  state.waterSystem ??= { level: 0 };
  state.waterSystem.level = level + 1;
  return { ok: true, stage, xp: stage.xp, message: "Готово: " + stage.name + " построен. Затраты: " + stage.cost + " монет; материалы списаны со склада." };
}

export function initWaterDevelopment(state, {
  documentRef = globalThis.document,
  windowRef = documentRef?.defaultView ?? globalThis,
  partsCatalog = [],
  notify = () => {},
  earnExperience = () => {},
  render = () => {}
} = {}) {
  const query = selector => documentRef?.querySelector?.(selector) ?? null;
  const status = query("#wellDevelopmentStatus");
  const details = query("#wellDevelopmentDetails");
  const button = query("#wellDevelopmentAction");
  const mineAnimation = query("#wellMineAnimation");

  const renderDevelopment = () => {
    const level = getWaterLevel(state);
    if (mineAnimation) mineAnimation.hidden = level > 0;
    if (!status || !details || !button) return;
    status.textContent = level === WATER_STAGES.length
      ? "Водоснабжение полностью развито: водонапорная башня обеспечивает запас воды и давление."
      : WATER_STAGES[level].desc;
    details.replaceChildren();
    if (level === WATER_STAGES.length) {
      button.textContent = "✓ Водоснабжение улучшено";
      button.disabled = true;
      delete button.dataset.waterUpgrade;
      return;
    }
    const stage = WATER_STAGES[level];
    const makeLine = text => {
      const node = documentRef.createElement("p");
      node.className = "water-requirement";
      node.textContent = text;
      return node;
    };
    const skillText = stage.skill ? (SKILL_NAMES[stage.skill] + " — обязателен") : "специальный навык не требуется";
    const materialsText = Object.entries(stage.parts).map(([id, amount]) =>
      (MATERIAL_NAMES[id] || id) + " × " + amount + " (на складе: " + (Number(state.parts?.[id]) || 0) + ")"
    ).join(", ");
    details.append(
      makeLine("Навык: " + skillText),
      makeLine("Материалы: " + materialsText),
      makeLine("Работа: " + stage.cost + " монет"),
      makeLine("Эффект после строительства: " + ((level + 1) * 4) + "% к урожайности огорода и " + ((level + 1) * 2) + "% к урожайности сада.")
    );
    button.textContent = stage.button;
    button.disabled = Boolean(stage.skill && !state.skills?.includes(stage.skill));
    button.dataset.waterUpgrade = String(level + 1);
  };

  const onUpgrade = () => {
    const result = upgradeWaterSystem(state, partsCatalog);
    if (!result.ok) {
      notify(result.message);
      return;
    }
    earnExperience(result.xp);
    notify(result.message);
    render();
  };

  button?.addEventListener("click", onUpgrade);
  renderDevelopment();
  let destroyed = false;
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    button?.removeEventListener("click", onUpgrade);
    windowRef?.removeEventListener?.("pagehide", destroy);
  };
  windowRef?.addEventListener?.("pagehide", destroy, { once: true });
  return { render: renderDevelopment, destroy };
}
