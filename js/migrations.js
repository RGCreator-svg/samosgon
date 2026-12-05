export const CURRENT_SAVE_VERSION = 2;

const SAVE_MIGRATIONS = Object.freeze({
  0: save => ({ ...save, schemaVersion: 1 }),
  1: save => ({
    ...save,
    schemaVersion: 2,
    gameEventState: {
      sequence: Math.max(0, Math.floor(Number(save.gameEventState?.sequence) || 0))
    }
  })
});

export function migrateSaveData(parsed, createInitialState) {
  const sourceVersion = Math.max(0, Math.floor(Number(parsed.schemaVersion) || 0));
  if (sourceVersion > CURRENT_SAVE_VERSION) throw new Error("Сохранение создано более новой версией игры");
  // Version 0 represents legacy saves; the normalization below migrates them to schema 1.
  let migrated = { ...parsed };
  let version = sourceVersion;
  while (version < CURRENT_SAVE_VERSION) {
    const migration = SAVE_MIGRATIONS[version];
    if (!migration) throw new Error(`Нет миграции сохранения ${version} → ${version + 1}`);
    migrated = migration(migrated);
    version += 1;
  }
  parsed = migrated;
  const initial = createInitialState();
  const state = {
    ...initial,
    ...parsed,
    schemaVersion: CURRENT_SAVE_VERSION,
    gameEventState: { sequence: Math.max(0, Math.floor(Number(parsed.gameEventState?.sequence) || 0)) },
    playerName: String(parsed.playerName || initial.playerName).trim().slice(0, 24) || initial.playerName,
    playerAvatar: ["👨‍🌾","👩‍🌾","🧑‍🌾","🧔","👵"].includes(parsed.playerAvatar) ? parsed.playerAvatar : initial.playerAvatar,
    inventory: { ...initial.inventory, ...(parsed.inventory || {}) },
    production: { ...initial.production, ...(parsed.production || {}) },
    skills: Array.isArray(parsed.skills) ? parsed.skills : [],
    buildings: { ...initial.buildings, ...(parsed.buildings || {}) },
    parts: { ...initial.parts, ...(parsed.parts || {}) },
    deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
    pendingPurchaseBatches: Array.isArray(parsed.pendingPurchaseBatches) ? parsed.pendingPurchaseBatches : [],
    equipmentTier: Math.max(0, Number(parsed.equipmentTier) || 0),
    automationTier: Math.max(0, Number(parsed.automationTier) || 0),
    advancedProduction: {
      lines: Array.isArray(parsed.advancedProduction?.lines) ? parsed.advancedProduction.lines : [],
      queue: Array.isArray(parsed.advancedProduction?.queue) ? parsed.advancedProduction.queue : [],
      nextId: Math.max(1, Number(parsed.advancedProduction?.nextId) || 1)
    },
    maintenance: Math.max(0, Math.min(100, Number(parsed.maintenance ?? 100))),
    story: { unlocked: Array.isArray(parsed.story?.unlocked) ? parsed.story.unlocked : [] },
    advancedContracts: {
      offer: parsed.advancedContracts?.offer || null,
      completed: Math.max(0, Number(parsed.advancedContracts?.completed) || 0)
    },
    cellar: {
      barrels: Array.isArray(parsed.cellar?.barrels) ? parsed.cellar.barrels : [],
      nextId: Math.max(1, Number(parsed.cellar?.nextId) || 1)
    }
  };

  for (const [id, amount] of Object.entries(state.inventory)) {
    state.inventory[id] = Math.max(0, Math.floor(Number(amount) || 0));
  }
  if (!Array.isArray(state.productionLog)) state.productionLog = [];

  // Сверяем остатки партий с фактическим количеством товара.
  // Недостающие записи считаем старым товаром без паспорта качества.
  const sourceLots = Array.isArray(state.qualityLots) ? state.qualityLots : [];
  const normalizedLots = [];
  const accounted = {};
  for (const lot of sourceLots) {
    const item = String(lot?.item || "");
    const available = Math.max(0, (Number(state.inventory[item]) || 0) - (accounted[item] || 0));
    const quantity = Math.min(available, Math.max(0, Math.floor(Number(lot?.remaining) || 0)));
    if (!item || !quantity) continue;
    normalizedLots.push({ ...lot, item, remaining: quantity });
    accounted[item] = (accounted[item] || 0) + quantity;
  }
  for (const [item, amount] of Object.entries(state.inventory)) {
    const missing = Math.max(0, amount - (accounted[item] || 0));
    if (missing) normalizedLots.push({ item, remaining: missing, quality: null, passportId: null, legacy: true });
  }
  state.qualityLots = normalizedLots;
  return state;
}


export function getSaveMigrationPath(fromVersion, toVersion = CURRENT_SAVE_VERSION) {
  const from = Math.max(0, Math.floor(Number(fromVersion) || 0));
  const to = Math.max(0, Math.floor(Number(toVersion) || 0));
  if (from > to) return [];
  return Array.from({ length: to - from }, (_, index) => ({ from: from + index, to: from + index + 1 }));
}
