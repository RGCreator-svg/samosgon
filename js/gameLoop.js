/**
 * Единственная точка перехода к следующему игровому дню.
 * Порядок фаз важен: сначала мир и системы производства,
 * затем потребности героя и события нового дня.
 */
export function advanceGameDay(state, systems) {
  state.day = Math.max(1, Number(state.day) || 1) + 1;
  state.skills = Array.isArray(state.skills) ? state.skills : [];
  state.production ??= { active: false, ready: false, daysLeft: 0 };
  state.production.active = Boolean(state.production.active);
  state.production.daysLeft = Number(state.production.daysLeft) || 0;

  const phases = [
    ["Заказы", () => systems.advanceOrdersDay(state, systems.notify)],
    ["Доставки", () => systems.advanceDeliveries(state, systems.notify)],
    ["Расширение производства", () => systems.advanceExpansionDay(state, systems.notify)],
    ["Мир и погода", () => systems.advanceWorldDay(state, systems.notify)],
    ["Исследования", () => systems.advanceResearchLabDay(state, systems.notify, systems.earnExperience)],
    ["Производственные системы", () => systems.advanceFeaturePackDay(state, systems.notify)],
    ["Винодельня", () => systems.advanceViticultureDay(state, systems.notify)],
    ["Производственный цех", () => systems.advanceProductionPlantDay?.(state, systems.notify)],
    ["Погреб и выдержка", () => systems.ageBarrelsOneDay?.(state, systems.notify)]
  ];

  for (const [name, run] of phases) {
    try {
      run();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error("Фаза «" + name + "»: " + reason, { cause: error });
    }
  }

  const hungerLoss = state.skills.includes("country_life") ? 5 : 10;
  const warmthLoss = (state.skills.includes("country_life") ? 2 : 5) + systems.getWorldColdPenalty(state);
  const energyGain = state.skills.includes("good_sleep") ? 100 : 70;

  state.hunger = Math.max(0, (Number(state.hunger) || 0) - hungerLoss);
  state.warmth = Math.max(0, (Number(state.warmth) || 0) - warmthLoss);
  state.energy = Math.min(100, (Number(state.energy) || 0) + energyGain);

  if (state.production.active) {
    state.production.daysLeft -= 1;
    if (state.production.daysLeft <= 0) {
      state.production.active = false;
      state.production.ready = true;
      systems.notify("Брага готова! В сарае пахнет успехом и дрожжами.");
    }
  }

  if (state.hunger === 0) {
    state.energy = Math.max(0, state.energy - 10);
    systems.notify("Вы голодны. Желудок уже рассматривает вариант увольнения.");
  }

  if (state.warmth === 0) {
    state.energy = Math.max(0, state.energy - 10);
    systems.notify("Вы замёрзли. Надо бы заняться домом, а не только бизнесом.");
  }

  systems.earnExperience(5);
  systems.startNewDay(state, systems.notify);
  return state;
}


/**
 * Collect as much of a ready legacy batch as warehouse capacity allows.
 * Any uncollected remainder stays ready for the next attempt.
 */
export function collectReadyBatch(state, { addInventory, recordProduction, earnExperience = () => {}, notify = () => {}, quantity = 3 } = {}) {
  if (!state.production?.ready || typeof addInventory !== "function") return 0;

  const fallbackQuantity = Math.max(1, Math.floor(Number(quantity) || 3));
  const pending = Math.max(0, Math.floor(Number(state.production.readyAmount) || fallbackQuantity));
  if (!pending) return 0;

  const collected = Math.max(0, Math.min(pending, Math.floor(Number(addInventory(state, "braga", pending)) || 0)));
  if (collected > 0) {
    recordProduction?.(state, { name: "Базовая брага", amount: collected, item: "braga", process: "Брожение" });
  }

  const remaining = pending - collected;
  if (remaining > 0) {
    state.production.readyAmount = remaining;
    notify(collected > 0
      ? `На склад помещено ${collected}. Остаток партии (${remaining}) ждёт свободного места.`
      : "Склад заполнен. Готовая брага останется в бочке до освобождения места.");
    return collected;
  }

  state.production.active = false;
  state.production.ready = false;
  state.production.daysLeft = 0;
  state.production.readyAmount = 0;
  earnExperience(15);
  notify(`Партия полностью собрана: ${collected} ед. Бабушка бы одобрила. Наверное.`);
  return collected;
}
