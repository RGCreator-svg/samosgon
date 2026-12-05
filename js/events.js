import { addXP } from "./engine.js";
import { addInventory, removeInventory } from "./economy.js";
import { emitGameEvent, GAME_EVENTS } from "./gameEventBus.js";

const DAY_LINES = [
  "Петух прокукарекал так, будто ему задолжали. Доброе утро.",
  "На крыльце следы. То ли сосед заходил, то ли курица опять строит планы.",
  "Бабушкины часы идут на пять минут впереди. Или весь мир опаздывает.",
  "За окном туман. Даже сарай сегодня выглядит загадочно.",
  "Соседи уже обсуждают ваши успехи. И неудачи. И забор.",
  "Утро началось с грохота в сарае. Хорошо, что вы ещё не успели туда зайти.",
  "На столе новая записка бабушки. Почерк знакомый, содержание подозрительное.",
  "Солнце взошло. Работы меньше не стало, но теперь её хотя бы видно.",
  "Кто-то оставил у калитки пустое ведро. В деревне это почти официальное письмо.",
  "Петрович спросил, не завалялся ли у вас лишний трактор. Вы спросили, не завалялся ли у него лишний здравый смысл. Разошлись довольные.",
  "Курица долго смотрела на чертёж сарая. Потом клюнула подпись. Видимо, проект утверждён.",
  "На заборе появилась надпись «Не трогать». Теперь вся деревня знает, что именно нужно потрогать.",
  "Бабушкины часы пробили полдень. Или полночь. В любом случае, пора делать вид, что вы всё контролируете.",
  "Сосед принёс пирог и попросил вернуть форму. Пирог оказался вкусным, форма — семейной реликвией.",
  "В сенях обнаружена тапочка. Второй нет. Бабушка говорила, что в хозяйстве всегда должен быть запасной план. Видимо, тапочка и есть план.",
  "Петрович заявил, что умеет чинить всё. Сарай услышал это и тихо осыпался.",
  "Сегодня даже сорняки растут организованнее, чем ваши планы. Но это поправимо."
];

const EVENTS = [
  {
    title: "Соседская помощь",
    text: "Петрович заглянул одолжить инструмент. Вернул его вместе с парой картофелин.",
    chance: 0.14,
    apply(state) { addInventory(state, "potato", 2); }
  },
  {
    title: "Неожиданная находка",
    text: "Под половицей обнаружилась заначка. Бабушка явно умела планировать бюджет.",
    chance: 0.10,
    apply(state) { state.money += 25; }
  },
  {
    title: "Сломанная доска",
    text: "В сарае под ногой хрустнула доска. Ремонт опять сам себя не сделает.",
    chance: 0.10,
    apply(state) { state.barn = Math.max(0, state.barn - 5); }
  },
  {
    title: "Удачный базарный день",
    text: "Покупатели сегодня щедрее обычного. Даже тётя Зина не пересчитала сдачу трижды.",
    chance: 0.10,
    apply(state) { state.reputation = Math.min(100, (state.reputation || 0) + 2); state.money += 15; }
  },
  {
    title: "Капризная погода",
    text: "Ночной ветер потрепал грядки. Придётся немного потрудиться.",
    chance: 0.10,
    apply(state) { state.garden = Math.max(0, state.garden - 5); }
  },
  {
    title: "Посылка без адреса",
    text: "У калитки коробка с полезными мелочами. Отправитель подписался: «Доброжелатель».",
    chance: 0.08,
    apply(state) { addInventory(state, "carrot", 2); addInventory(state, "cabbage", 1); }
  },
  {
    title: "Бабушкина подсказка",
    text: "В записной книжке нашлась заметка: «Не вкладывай всё в одну бочку. Особенно если она течёт».",
    chance: 0.08,
    apply(state) { addXP(state, 8); }
  },
  {
    title: "Слухи о заказах",
    text: "Трактирщик расспрашивал о вашем хозяйстве. Похоже, скоро появится новый заказ.",
    chance: 0.08,
    apply(state) { state.reputation = Math.min(100, (state.reputation || 0) + 1); }
  },
  {
    title: "Мышиный рейд",
    text: "Мыши устроили ночной банкет. Пропала часть запасов картошки.",
    chance: 0.08,
    apply(state) { if(state.guardDog) return "Барс услышал шорох и прогнал мышей. Запасы целы!"; removeInventory(state, "potato", 1); return ""; }
  },
  {
    title: "Петрович и уровень",
    text: "Петрович одолжил строительный уровень. Вернул его с пузырьком воздуха внутри и заявил, что теперь прибор показывает оптимизм.",
    chance: 0.06,
    apply(state) { state.reputation = Math.min(100,(state.reputation||0)+1); }
  },
  {
    title: "Курица-инспектор",
    text: "Курица проверила грядки, сарай и ваши планы. Нарушений не нашла, но выписала предупреждение за недостаток зерна.",
    chance: 0.06,
    apply(state) { state.energy = Math.min(100,(state.energy||0)+3); }
  },
  {
    title: "Бабушкин конверт",
    text: "В почтовом ящике лежал конверт с надписью «Открыть, когда всё надоест». Внутри 12 монет и записка: «Купи пирожок. И не спорь с курицей».",
    chance: 0.05,
    apply(state) { state.money += 12; }
  }
];

export function chooseWeightedEvent(events, random = Math.random) {
  const candidates = events.filter(event => Number.isFinite(Number(event.chance)) && Number(event.chance) > 0);
  if (!candidates.length) return null;
  const totalWeight = candidates.reduce((sum, event) => sum + Number(event.chance), 0);
  let roll = Math.min(0.999999999999, Math.max(0, Number(random()) || 0)) * totalWeight;
  for (const event of candidates) {
    roll -= Number(event.chance);
    if (roll < 0) return event;
  }
  return candidates[candidates.length - 1];
}

export function startNewDay(state, notify) {
  emitGameEvent(GAME_EVENTS.DAY_STARTED, { day: state.day });
  const line = DAY_LINES[Math.floor(Math.random() * DAY_LINES.length)];
  notify(`День ${state.day}. ${line}`);

  if (Math.random() > 0.68) return;

  const event = chooseWeightedEvent(EVENTS);
  if (!event) return;
  const outcome=event.apply(state);
  emitGameEvent("world-event:applied", { day: state.day, id: event.title, title: event.title, outcome: outcome || event.text });
  notify(`Событие: ${event.title}. ${outcome || event.text}`);
}
