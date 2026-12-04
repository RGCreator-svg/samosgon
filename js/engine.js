
import { GAME_CONFIG } from "./data.js";
import { CURRENT_SAVE_VERSION, migrateSaveData } from "./migrations.js";
import { emitGameEvent, GAME_EVENTS } from "./gameEventBus.js";

const SAVE_KEY = "samosgon_2_save";
const BACKUP_SAVE_KEY = "samosgon_2_save_backup";
const SAVE_SCHEMA_VERSION = CURRENT_SAVE_VERSION;
let lastSavedSnapshot = null;
let saveBlockedReason = null;

function isFutureSaveSnapshot(snapshot) {
  try { return Number(JSON.parse(snapshot)?.schemaVersion || 0) > SAVE_SCHEMA_VERSION; }
  catch { return false; }
}

export function createInitialState() {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    gameEventState: { sequence: 0 },
    gameStarted: false,
    playerName: "Дядя Ваня",
    playerAvatar: "👨‍🌾",
    day: 1,
    money: GAME_CONFIG.startingMoney,

    level: 1,
    xp: 0,
    skillPoints: GAME_CONFIG.startingSkillPoints,
    skills: [],

    hunger: 70,
    energy: 80,
    warmth: 70,

    house: 25,
    barn: 20,
    still: 5,
    garden: 35,

    orchardRestored: false,
    trees: 0,

    inventory: { ...GAME_CONFIG.startingInventory, spirit: 0, aged_spirit: 0 },
    buildings: { warehouse: 0, workshop: 0, production: 0, laboratory: 0 },
    parts: { timber: 0, metal: 0, fasteners: 0, paint: 0, tools: 0, pump: 0, controller: 0 },
    deliveries: [],
    pendingPurchaseBatches: [],
    equipmentTier: 0,
    automationTier: 0,
    advancedProduction: { lines: [], queue: [], nextId: 1 },
    maintenance: 100,
    story: { unlocked: [] },
    advancedContracts: { offer: null, completed: 0 },
    cellar: { barrels: [], nextId: 1 },

    production: {
      active: false,
      ready: false,
      daysLeft: 0
    }
  };
}

function migrateSave(parsed) {
  return migrateSaveData(parsed, createInitialState);
}

function parseSaveSnapshot(snapshot) {
  const parsed = JSON.parse(snapshot);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Некорректный формат сохранения");
  }
  return migrateSave(parsed);
}

export function loadGame() {
  let primary = null;
  let backup = null;
  try { primary = globalThis.localStorage?.getItem(SAVE_KEY) ?? null; }
  catch (error) { console.error("Не удалось прочитать основное сохранение:", error); }
  try { backup = globalThis.localStorage?.getItem(BACKUP_SAVE_KEY) ?? null; }
  catch (error) { console.error("Не удалось прочитать резервное сохранение:", error); }

  if (primary) {
    try {
      const state = parseSaveSnapshot(primary);
      lastSavedSnapshot = JSON.stringify(state);
      saveBlockedReason = null;
      emitGameEvent("save:loaded", { schemaVersion: state.schemaVersion, recovered: false });
      return state;
    } catch (error) {
      if (isFutureSaveSnapshot(primary)) saveBlockedReason = "Обнаружено сохранение от более новой версии игры. Запись отключена, чтобы не потерять прогресс.";
      console.error("Основное сохранение повреждено, пробуем резервную копию:", error);
    }
  }

  if (backup) {
    try {
      const state = parseSaveSnapshot(backup);
      const recovered = JSON.stringify(state);
      // Восстанавливаем основной слот из проверенной резервной копии.
      try { globalThis.localStorage?.setItem(SAVE_KEY, recovered); }
      catch (error) { console.error("Не удалось восстановить основной слот:", error); }
      lastSavedSnapshot = recovered;
      emitGameEvent("save:loaded", { schemaVersion: state.schemaVersion, recovered: true });
      console.warn("Игра восстановлена из резервной копии сохранения.");
      return state;
    } catch (error) {
      if (isFutureSaveSnapshot(backup)) saveBlockedReason = "Резервная копия создана более новой версией игры. Запись отключена для защиты данных.";
      console.error("Не удалось прочитать резервную копию:", error);
    }
  }

  lastSavedSnapshot = null;
  return createInitialState();
}

export function saveGame(state) {
  if (saveBlockedReason) {
    console.warn(saveBlockedReason);
    emitGameEvent(GAME_EVENTS.SAVE_FAILED, { reason: saveBlockedReason, protected: true });
    return false;
  }
  try {
    state.schemaVersion = SAVE_SCHEMA_VERSION;
    const snapshot = JSON.stringify(state);
    if (snapshot === lastSavedSnapshot) return true;

    const previous = localStorage.getItem(SAVE_KEY);
    if (previous) {
      // Сначала сохраняем предыдущую рабочую версию, затем обновляем основной слот.
      localStorage.setItem(BACKUP_SAVE_KEY, previous);
    }
    localStorage.setItem(SAVE_KEY, snapshot);
    lastSavedSnapshot = snapshot;
    emitGameEvent(GAME_EVENTS.SAVE_COMPLETED, { schemaVersion: state.schemaVersion });
    return true;
  } catch (error) {
    console.error("Не удалось сохранить игру:", error);
    emitGameEvent(GAME_EVENTS.SAVE_FAILED, { error });
    return false;
  }
}

export function addXP(state, amount) {
  state.xp += amount;

  while (state.xp >= 100) {
    state.xp -= 100;
    state.level += 1;
    state.skillPoints += 1;
  }
}

export function hasSkill(state, skillId) {
  return state.skills.includes(skillId);
}
