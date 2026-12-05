import test from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

let stored = null;
let writes = 0;
globalThis.localStorage = {
  getItem() { return stored; },
  setItem(key, value) { stored = value; writes += 1; },
  removeItem() { stored = null; }
};

const { loadGame, saveGame, createInitialState } = await import("../js/engine.js");
const { initPlayerProfile, normalizePlayerProfile, PLAYER_AVATARS } = await import("../js/playerProfile.js");
const { getWaterLevel, upgradeWaterSystem, WATER_STAGES, initWaterDevelopment } = await import("../js/waterDevelopment.js");
const { initFarmPlotUI } = await import("../js/farmUI.js");
const { initFarmActions } = await import("../js/farmActions.js");
const { initGuardDogAnimation, GUARD_DOG_FRAMES } = await import("../js/guardDogAnimation.js");
const { initHouseRepairArtwork } = await import("../js/houseRepairArtwork.js");
const { initGamePresentation } = await import("../js/gamePresentation.js");
const { bindManagedListener } = await import("../js/eventBindings.js");
const { animateRepairCards } = await import("../js/animations.js");
const { initGameAutoSave } = await import("../js/gameAutoSave.js");
const { addInventory, removeInventory, setInventoryCount, hasInventory, getInventoryShortages, registerCartHandler, settlePendingPurchaseBatches, queueMaterials } = await import("../js/economy.js");
const { chooseWeightedEvent } = await import("../js/events.js");
const { onGameEvent, onceGameEvent, emitGameEvent, clearGameEventListeners, attachGameEventState, GAME_EVENTS } = await import("../js/gameEventBus.js");
const { CURRENT_SAVE_VERSION, getSaveMigrationPath, migrateSaveData } = await import("../js/migrations.js");
const { getOrderableItems } = await import("../js/orders.js");
const { advanceGameDay, collectReadyBatch } = await import("../js/gameLoop.js");
const { initGameDayControls } = await import("../js/gameDayControls.js");
const { ensureGrandmaStory, runGrandmaQuestDev, runPetrovichEncounterDev, resolvePetrovichEncounter } = await import("../js/grandmaNotes.js");
const { ensureMashHouse, getMashCapacity, startMashBatch, advanceMashHouseDay, MASH_RECIPES } = await import("../js/mashhouse.js");
const { resolveDistillationChoice, calculateDistillationResult } = await import("../js/featurepack.js");
const { blendBatch, calculateBlendProfile } = await import("../js/blending.js");
const { getEquipmentProfile, EQUIPMENT_MODULES } = await import("../js/equipment.js");
const { recordProduction } = await import("../js/productionhub.js");
const { updateBragaQuality } = await import("../js/expansion.js");
const { isMilestoneComplete } = await import("../js/progression.js");
const { BERRY_CROPS, HERB_CROPS, GARDEN_CROPS, ensureBerryGarden, plantBerryBush, advanceBerryGardenDay, harvestBerryBush } = await import("../js/berries.js");
const { HERBAL_FORMULAS, runHerbalFormula } = await import("../js/researchlab.js");
const { ensureProductionPlant, getStillCapacity, startStillBatch, resolveStillChoice, STILL_MODELS } = await import("../js/productionplant.js");
const { ensureCellar, startAging, ageBarrelsOneDay, BARREL_WOODS } = await import("../js/cellar.js");

test("berry garden grows seasonal bushes, harvests repeat crops and respects warehouse capacity", () => {
  const state=createInitialState();
  state.viticulture={buildings:["berryGarden"],batches:[],nextId:1};
  state.skills=["berry_growing","big_harvest"];
  state.world={season:"summer",weather:"rain"};
  const bush=plantBerryBush(state,"raspberry");
  assert.ok(bush);
  assert.equal(bush.remaining,3);
  advanceBerryGardenDay(state);
  advanceBerryGardenDay(state);
  assert.equal(bush.ready,false);
  advanceBerryGardenDay(state);
  assert.equal(bush.ready,true);
  assert.equal(bush.readyAmount,5);
  const harvest=harvestBerryBush(state,bush.id);
  assert.equal(harvest.harvested,5);
  assert.equal(state.inventory.raspberry,5);
  assert.equal(bush.ready,false);
  assert.equal(bush.remaining,2);
  state.world.season="winter";
  advanceBerryGardenDay(state);
  assert.equal(bush.remaining,2);
  state.world.season="autumn";
  state.world.weather="cloudy";
  const cranberry=plantBerryBush(state,"cranberry");
  advanceBerryGardenDay(state);
  advanceBerryGardenDay(state);
  advanceBerryGardenDay(state);
  advanceBerryGardenDay(state);
  assert.equal(cranberry.ready,true);
  assert.equal(harvestBerryBush(state,cranberry.id).harvested,4);
  assert.equal(ensureBerryGarden(state).plots.length,2);
  assert.equal(BERRY_CROPS.length,4);
});

test("berry garden limits planting to six plots", () => {
  const state=createInitialState();
  for(let i=0;i<6;i++)assert.ok(plantBerryBush(state,"blackcurrant"));
  assert.equal(plantBerryBush(state,"raspberry"),null);
});

test("legacy saves migrate without losing inventory and receive legacy quality lots", () => {
  stored = JSON.stringify({
    day: 9,
    money: 245,
    inventory: { potato: 4, apple: 2 },
    skills: ["country_life"]
  });
  const state = loadGame();

  assert.equal(state.day, 9);
  assert.equal(state.money, 245);
  assert.equal(state.schemaVersion, CURRENT_SAVE_VERSION);
  assert.equal(state.inventory.potato, 4);
  assert.equal(state.inventory.apple, 2);
  assert.equal(state.production.active, false);

  const lotTotals = {};
  for (const lot of state.qualityLots) {
    lotTotals[lot.item] = (lotTotals[lot.item] || 0) + lot.remaining;
    assert.equal(lot.legacy, true);
  }
  assert.equal(lotTotals.potato, 4);
  assert.equal(lotTotals.apple, 2);
});

test("saveGame skips identical snapshots", () => {
  stored = null;
  writes = 0;
  const state = createInitialState();
  assert.equal(saveGame(state), true);
  assert.equal(saveGame(state), true);
  assert.equal(writes, 1);
  state.money += 1;
  assert.equal(saveGame(state), true);
  assert.equal(writes, 3);
});

test("inventory API respects stock, capacity and quality lot accounting", () => {
  const state = createInitialState();
  state.inventory = { apple: 3 };
  state.qualityLots = [
    { item: "apple", remaining: 2, quality: 91, passportId: "p-1" },
    { item: "apple", remaining: 1, quality: null, legacy: true }
  ];

  assert.equal(hasInventory(state, { apple: 3 }), true);
  assert.equal(hasInventory(state, { apple: 4 }), false);
  assert.equal(removeInventory(state, "apple", 2), 2);
  assert.equal(state.inventory.apple, 1);
  assert.equal(state.qualityLots.reduce((sum, lot) => sum + lot.remaining, 0), 1);

  assert.equal(addInventory(state, "pear", 50), 29);
  assert.equal(state.inventory.pear, 29);
  assert.equal(addInventory(state, "pear", 1), 0);

  setInventoryCount(state, "apple", 4);
  assert.equal(state.inventory.apple, 4);
  assert.equal(state.qualityLots.filter(lot => lot.item === "apple").reduce((sum, lot) => sum + lot.remaining, 0), 4);
  setInventoryCount(state, "apple", 1);
  assert.equal(state.inventory.apple, 1);
  assert.equal(state.qualityLots.filter(lot => lot.item === "apple").reduce((sum, lot) => sum + lot.remaining, 0), 1);
});

test("daily simulation runs phases in a fixed order and applies needs", () => {
  const state = createInitialState();
  const phases = [];
  const record = name => () => phases.push(name);
  advanceGameDay(state, {
    notify: message => phases.push("notify:" + message),
    earnExperience: record("xp"),
    advanceOrdersDay: record("orders"),
    advanceDeliveries: record("deliveries"),
    advanceExpansionDay: record("expansion"),
    advanceWorldDay: record("world"),
    advanceResearchLabDay: record("research"),
    advanceFeaturePackDay: record("production"),
    advanceViticultureDay: record("viticulture"),
    getWorldColdPenalty: () => 0,
    startNewDay: record("new-day")
  });

  assert.equal(state.day, 2);
  assert.deepEqual(phases.slice(0, 7), ["orders", "deliveries", "expansion", "world", "research", "production", "viticulture"]);
  assert.equal(state.hunger, 60);
  assert.equal(state.warmth, 65);
  assert.equal(state.energy, 100);
  assert.ok(phases.includes("new-day"));
  assert.ok(phases.includes("xp"));
});

test("all feature modules can be imported as one dependency graph", async () => {
  const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../js");
  const files = (await readdir(directory)).filter(file => file.endsWith(".js") && file !== "game.js");
  for (const file of files) {
    await import(new URL("../js/" + file, import.meta.url));
  }
  assert.ok(files.length >= 15);
});


test("grandmother mystery advances through key, barn chest and orchard box", () => {
  const state = createInitialState();
  const story = ensureGrandmaStory(state);
  const messages = [];
  const notify = message => messages.push(message);

  runGrandmaQuestDev(state, notify);
  assert.equal(story.questStep, "floorboard");
  runGrandmaQuestDev(state, notify);
  assert.equal(story.keyFound, true);
  assert.equal(story.questStep, "barnChest");

  state.barn = 70;
  runGrandmaQuestDev(state, notify);
  assert.equal(story.chestOpened, true);
  assert.equal(story.questStep, "orchardBox");
  assert.ok(story.discovered.includes("quest_barn_chest"));

  state.orchardRestored = true;
  runGrandmaQuestDev(state, notify);
  assert.equal(story.questStep, "completed");
  assert.equal(story.familyRecipeUnlocked, true);
  assert.equal(story.recipeFound, true);
  assert.ok(story.discovered.includes("quest_orchard_box"));
  assert.equal(state.money, createInitialState().money + 55);
  assert.ok(messages.length >= 4);
});


test("Petrovich encounters offer choices and apply their consequences", () => {
  const state = createInitialState();
  const messages = [];
  const notify = message => messages.push(message);
  runPetrovichEncounterDev(state, notify);
  assert.equal(state.story.pendingPetrovich, "clue");
  const money = state.money;
  assert.equal(resolvePetrovichEncounter(state, "take", notify), true);
  assert.equal(state.money, money + 6);
  assert.equal(state.story.pendingPetrovich, null);
  assert.equal(state.story.findings[0].title, "Петрович тоже кое-что нашёл");
  assert.equal(resolvePetrovichEncounter(state, "unknown", notify), false);
  runPetrovichEncounterDev(state, notify);
  assert.equal(state.story.pendingPetrovich, "wrong");
  assert.equal(resolvePetrovichEncounter(state, "keep", notify), true);
  assert.ok(messages.length >= 3);
});


test("Petrovich remembers choices and can improve a distillation batch", () => {
  const state = createInitialState();
  const notify = () => {};
  runPetrovichEncounterDev(state, notify);
  assert.equal(state.story.pendingPetrovich, "clue");
  assert.equal(resolvePetrovichEncounter(state, "thank", notify), true);
  assert.equal(state.story.petrovichRelation, 8);

  runPetrovichEncounterDev(state, notify);
  assert.equal(state.story.pendingPetrovich, "wrong");
  resolvePetrovichEncounter(state, "keep", notify);
  assert.equal(state.story.petrovichRelation, 5);

  for (let i = 0; i < 3; i++) runPetrovichEncounterDev(state, notify);
  assert.equal(state.story.pendingPetrovich, "distill_help");
  resolvePetrovichEncounter(state, "accept", notify);
  assert.equal(state.story.petrovichQualityBonus, 5);
  assert.equal(state.parts.fasteners, 1);
});


test("mash house supports multiple recipes and independent concurrent vats", () => {
  const state = createInitialState();
  state.skills = ["ferment"];
  const house = ensureMashHouse(state);
  assert.equal(getMashCapacity(state), 2);
  assert.equal(startMashBatch(state, "sugar"), true);
  assert.equal(startMashBatch(state, "fruit"), true);
  assert.equal(startMashBatch(state, "grain"), false);
  state.buildings.production = 1;
  assert.equal(getMashCapacity(state), 3);
  assert.equal(startMashBatch(state, "grain"), true);
  assert.equal(house.batches.length, 3);
  assert.deepEqual(house.batches.map(batch => batch.outputItem), ["braga", "fruit_braga", "grain_braga"]);
  assert.deepEqual(MASH_RECIPES.map(recipe => recipe.id), ["sugar", "fruit", "grain"]);
});

test("mash fermentation advances by game days and becomes collectable once ready", () => {
  const state = createInitialState();
  state.skills = ["ferment", "patient_master"];
  const messages = [];
  const notify = message => messages.push(message);
  assert.equal(startMashBatch(state, "grain"), true);
  const batch = state.mashHouse.batches[0];
  assert.equal(batch.totalDays, 3);
  advanceMashHouseDay(state, notify);
  assert.equal(batch.remaining, 2);
  advanceMashHouseDay(state, notify);
  advanceMashHouseDay(state, notify);
  assert.equal(batch.ready, true);
  assert.equal(batch.remaining, 0);
  advanceMashHouseDay(state, notify);
  assert.equal(messages.length, 1);
  assert.equal(batch.outputItem, "grain_braga");
});


test("distillation requires four deliberate game stages before producing a batch", () => {
  const state = createInitialState();
  state.mashType = "sugar";
  state.bragaQuality = 70;
  state.distillation = { active:true, phase:"stabilization", qualityPoints:0, outputPoints:0, completedStages:[] };
  const choices = ["precise","steady","precise","steady"];
  const expected = ["heads","heart","tails",null];
  choices.forEach((choice,index)=>{
    const result=resolveDistillationChoice(state.distillation,choice);
    assert.equal(result.valid,true);
    assert.equal(result.phase,expected[index]);
    assert.equal(result.done,index===3);
  });
  assert.deepEqual(state.distillation.completedStages,["stabilization","heads","heart","tails"]);
  assert.equal(state.distillation.qualityPoints,6);
  const result=calculateDistillationResult(state);
  assert.equal(result.quality,76);
  assert.equal(result.output,3);
  assert.equal(resolveDistillationChoice(state.distillation,"invalid").valid,false);
});

test("distillation result reflects installed cooling modules and artisan specialization", () => {
  const state=createInitialState();
  state.mashType="fruit";
  state.bragaQuality=60;
  state.distillation={qualityPoints:0,outputPoints:0};
  const basic=calculateDistillationResult(state);
  state.equipmentModules=["auto_cooling","safety_monitor","basic_condenser"];
  state.specialization="artisan";
  const improved=calculateDistillationResult(state);
  assert.ok(improved.quality>basic.quality);
  assert.equal(improved.output,basic.output);
});


test("blending consumes multiple source lots and creates a flavored quality passport", () => {
  const state=createInitialState();
  state.inventory={spirit:2,aged_spirit:1};
  state.qualityLots=[
    {item:"spirit",remaining:2,quality:84,passportId:"spirit-p"},
    {item:"aged_spirit",remaining:1,quality:92,passportId:"aged-p"}
  ];
  state.productionLog=[
    {passport:{id:"spirit-p",flavorProfile:{body:58,aroma:72,notes:["фруктовый"]}}},
    {passport:{id:"aged-p",flavorProfile:{body:88,aroma:66,notes:["дубовый"]}}}
  ];
  const result=blendBatch(state,"orchard_blend",recordProduction);
  assert.ok(result);
  assert.equal(result.output,2);
  assert.equal(state.inventory.spirit,0);
  assert.equal(state.inventory.aged_spirit,0);
  assert.equal(state.inventory.orchard_blend,2);
  assert.ok(result.score>84);
  assert.ok(result.profile.notes.includes("фруктовый акцент"));
  const passport=state.productionLog[0].passport;
  assert.equal(passport.process,"Купажирование");
  assert.equal(passport.flavorProfile.body,result.profile.body);
  assert.equal(state.qualityLots.at(-1).item,"orchard_blend");
});

test("blend recipes cannot start without every required source product", () => {
  const state=createInitialState();
  state.inventory={spirit:2};
  assert.equal(blendBatch(state,"house_blend",recordProduction),null);
  assert.equal(state.inventory.spirit,2);
});

 
test("equipment catalog offers distinct columns, cooling, takeoff and sensor modules", () => {
  const ids=new Set(EQUIPMENT_MODULES.map(module=>module.id));
  for(const id of ["glass_column","copper_column","stainless_column","dimroth_condenser","shell_condenser","direct_cooler","liquid_takeoff","vapor_takeoff","auto_takeoff","digital_sensor","flow_meter","copper_mesh","stainless_mesh"])assert.ok(ids.has(id),id);
  const state=createInitialState();
  state.equipmentModules=["glass_column","shell_condenser","auto_takeoff","copper_mesh","digital_sensor"];
  const profile=getEquipmentProfile(state,"fruit");
  assert.ok(profile.quality>=15);
  assert.ok(profile.stability>=10);
  assert.ok(profile.flavour>=10);
  assert.ok(profile.wear<0);
});

test("apparatus specializations reward coherent sugar, fruit, grain and honey production lines", () => {
  const state=createInitialState();
  const plain=getEquipmentProfile(state,"fruit");
  state.equipmentModules=["fruit_filter","copper_head"];
  const developing=getEquipmentProfile(state,"fruit");
  state.equipmentModules.push("copper_column","copper_mesh");
  const specialized=getEquipmentProfile(state,"fruit");
  assert.equal(developing.lineage,"Фруктовая · ароматный сад");
  assert.equal(developing.lineageModules,2);
  assert.equal(developing.lineageQuality,3);
  assert.equal(specialized.lineageModules,4);
  assert.equal(specialized.lineageQuality,7);
  assert.ok(specialized.quality>plain.quality);
  assert.equal(specialized.lineageTag,"fruit");
  state.equipmentModules=["grain_screen","false_bottom","mixer","shell_condenser"];
  assert.equal(getEquipmentProfile(state,"grain").lineageQuality,7);
  state.equipmentModules=["oak_module","copper_head","glass_column","sight_glass"];
  assert.equal(getEquipmentProfile(state,"honey").lineageQuality,7);
  state.equipmentModules=["sugar_tank","stainless_column","stainless_mesh","auto_cooling"];
  assert.equal(getEquipmentProfile(state,"sugar").lineageQuality,7);
});

test("custom blend ratios change ingredient demand, output and passport", () => {
  const state=createInitialState();
  state.inventory={spirit:4,aged_spirit:3};
  state.qualityLots=[
    {item:"spirit",remaining:4,quality:86,passportId:"fresh"},
    {item:"aged_spirit",remaining:3,quality:90,passportId:"aged"}
  ];
  state.productionLog=[
    {passport:{id:"fresh",flavorProfile:{body:56,aroma:66,notes:["свежий"]}}},
    {passport:{id:"aged",flavorProfile:{body:82,aroma:75,notes:["древесный"]}}}
  ];
  const result=blendBatch(state,"house_blend",recordProduction,{a:4,b:3});
  assert.ok(result);
  assert.equal(result.output,6);
  assert.equal(state.inventory.house_blend,6);
  assert.equal(state.inventory.spirit,0);
  assert.equal(state.inventory.aged_spirit,0);
  assert.equal(state.productionLog[0].passport.ratio,"spirit:4 + aged_spirit:3");
  assert.equal(state.blendReputation,result.score);
});


test("herb and spice garden supports seasonal crops, repeat harvests and shared six-plot capacity", () => {
const state=createInitialState();state.viticulture={buildings:["berryGarden"],batches:[],nextId:1};state.skills=["berry_growing","herb_gardening"];state.world={season:"summer",weather:"cloudy"};
assert.equal(HERB_CROPS.length,6);assert.equal(GARDEN_CROPS.length,BERRY_CROPS.length+HERB_CROPS.length);
const mint=plantBerryBush(state,"mint");assert.ok(mint);for(let i=0;i<2;i++)advanceBerryGardenDay(state);assert.equal(mint.ready,true);assert.equal(harvestBerryBush(state,mint.id).harvested,3);assert.equal(mint.remaining,2);
const juniper=plantBerryBush(state,"juniper");assert.ok(juniper);for(let i=0;i<5;i++)advanceBerryGardenDay(state);assert.equal(juniper.ready,true);assert.equal(harvestBerryBush(state,juniper.id).wrongSeason,true);state.world.season="autumn";assert.equal(harvestBerryBush(state,juniper.id).harvested,2);
for(let i=0;i<4;i++)assert.ok(plantBerryBush(state,"thyme"));assert.equal(ensureBerryGarden(state).plots.length,6);assert.equal(plantBerryBush(state,"linden"),null);
});

test("laboratory herbal profiles define distinct ingredients, ratios and tincture products",()=>{
 assert.equal(Object.keys(HERBAL_FORMULAS).length,3);
 for(const [id,f] of Object.entries(HERBAL_FORMULAS)){
  assert.ok(HERB_CROPS.some(x=>x.id===f.a));
  assert.ok(HERB_CROPS.some(x=>x.id===f.b));
  assert.ok(f.target>=2);
  assert.ok(["mint_tincture","rosehip_tincture","juniper_tincture"].includes(f.product));
 }
});

test("herbal laboratory discovers a profile, records a passport and reproduces its signature tincture",()=>{
 const state=createInitialState();state.money=200;state.day=8;state.inventory={...state.inventory,mint:2,thyme:1,spirit:3,sugar:2,bottles:2,labels:2};
 state.lab={points:0,qualityBonus:30,standards:{},discoveredHerbalRecipes:[],trialLog:[],experiments:0};
 const notices=[];let xp=0;const notify=m=>notices.push(m);const earn=n=>xp+=n;
 assert.equal(runHerbalFormula(state,"herb_mint",2,1,notify,earn,false),true);
 assert.ok(state.lab.discoveredHerbalRecipes.includes("herb_mint"));
 const trial=state.lab.trialLog[0];assert.equal(trial.recipe,"herb_mint");assert.ok(trial.passportId);
 state.lab.standards.herb_mint={a:2,b:1,quality:trial.quality,trialId:trial.id,passportId:trial.passportId};
 state.inventory.mint=2;state.inventory.thyme=1;
 assert.equal(runHerbalFormula(state,"herb_mint",2,1,notify,earn,true),true);
 assert.equal(state.inventory.mint_tincture,2);
 const passport=state.productionLog.find(x=>x.name==="Мятно-чабрецовая настойка");
 assert.ok(passport);assert.equal(passport.recipeId,"herb_mint");assert.equal(passport.ratio,"2:1");
 assert.ok(xp>0);assert.ok(notices.length>=2);
});


test("tincture blending creates distinct signature products with weighted flavor passports",()=>{
 const state=createInitialState();state.money=500;
 state.inventory={blackcurrant_tincture:4,raspberry_tincture:3,mint_tincture:4,juniper_tincture:3,meadow_tincture:4,rosehip_tincture:3};
 state.qualityLots=[
  {item:"blackcurrant_tincture",remaining:4,quality:90,passportId:"bc"},
  {item:"raspberry_tincture",remaining:3,quality:86,passportId:"ra"},
  {item:"mint_tincture",remaining:4,quality:92,passportId:"mi"},
  {item:"juniper_tincture",remaining:3,quality:88,passportId:"ju"},
  {item:"meadow_tincture",remaining:4,quality:89,passportId:"me"},
  {item:"rosehip_tincture",remaining:3,quality:91,passportId:"ro"}
 ];
 state.productionLog=[
  ...[["bc",["смородина"],76,88],["ra",["малина"],68,91],["mi",["мята"],58,92],["ju",["можжевельник"],84,90],["me",["луговые травы"],66,89],["ro",["шиповник"],74,84]].map(([id,notes,body,aroma])=>({passport:{id,flavorProfile:{notes,body,aroma}}}))
 ];
 const berry=blendBatch(state,"berry_tincture_blend",recordProduction,{a:3,b:2});
 assert.ok(berry);assert.equal(berry.recipe.item,"berry_reserve_tincture");assert.equal(state.inventory.berry_reserve_tincture,4);
 assert.ok(berry.profile.notes.includes("ягодный бархат"));
 const passport=state.productionLog.find(x=>x.passport?.product==="berry_reserve_tincture").passport;
 assert.equal(passport.type,"signature");assert.ok(passport.flavorProfile.aroma>70);
 const herb=blendBatch(state,"herbal_tincture_blend",recordProduction,{a:2,b:1});
 assert.ok(herb);assert.equal(state.inventory.herbal_spice_tincture,2);
 state.blendStandards??={};state.blendStandards.berry_tincture_blend={a:3,b:2,quality:berry.score,passportId:berry.passportId};
 assert.equal(state.blendStandards.berry_tincture_blend.a,3);
 const meadow=blendBatch(state,"meadow_tincture_blend",recordProduction,{a:2,b:1});
 assert.ok(meadow);assert.equal(state.inventory.meadow_reserve_tincture,2);
});


test("multi-apparatus production plant runs independent staged batches", () => {
  const state=createInitialState();
  state.buildings.workshop=2;
  state.inventory.braga=6;
  state.inventory.fruit_braga=3;
  const plant=ensureProductionPlant(state);
  assert.equal(plant.units.length,1);
  assert.equal(getStillCapacity(state),3);
  const first=plant.units[0];
  assert.equal(startStillBatch(state,first.id,"sugar"),true);
  assert.equal(startStillBatch(state,first.id,"fruit"),false);
  plant.units.push({id:2,name:"Аппарат №2",model:"stainless",maintenance:100,active:null});
  assert.equal(startStillBatch(state,2,"fruit"),true);
  assert.equal(state.inventory.braga,3);
  assert.equal(state.inventory.fruit_braga,0);
  const choices=["careful","balanced","careful"];
  for(const choice of choices)resolveStillChoice(first.active,choice);
  assert.equal(first.active.ready,true);
  assert.ok(first.active.output>=1);
  assert.equal(plant.units[1].active.ready,false);
  assert.equal(STILL_MODELS.stainless.output,1);
});


test("cellar barrels age separate batches, apply wood profiles and preserve quality",()=>{
  const state=createInitialState();
  state.viticulture={buildings:["wineCellar"],batches:[],nextId:1};
  state.inventory.spirit=2;
  state.inventory.honey_spirit=1;
  state.qualityLots=[{item:"spirit",remaining:2,quality:76,passportId:null},{item:"honey_spirit",remaining:1,quality:81,passportId:null}];
  const cellar=ensureCellar(state);
  assert.equal(cellar.barrels.length,2);
  assert.equal(startAging(state,1,"spirit"),true);
  assert.equal(startAging(state,2,"honey_spirit"),true);
  assert.equal(state.inventory.spirit,1);
  for(let i=0;i<4;i++)ageBarrelsOneDay(state,()=>{});
  assert.equal(cellar.barrels[0].active.ready,true);
  assert.equal(Boolean(cellar.barrels[1].active.ready),false);
  const aged=cellar.barrels[0].active;
  assert.ok(aged.quality>76);
  assert.ok(aged.flavorProfile.notes.includes(BARREL_WOODS.oak.note));
  ageBarrelsOneDay(state,()=>{});
  assert.equal(cellar.barrels[1].active.ready,true);
});


test("material-backed cart purchases wait until ordered parts are delivered and collected", () => {
  const state=createInitialState();
  let completed=0;
  registerCartHandler("testDeliveryGatedPurchase",()=>{completed+=1;});
  state.pendingPurchaseBatches=[{
    purchases:[{kind:"testDeliveryGatedPurchase"}],
    parts:{timber:2,fasteners:1},
    reservedParts:{timber:1}
  }];
  settlePendingPurchaseBatches(state,()=>{});
  assert.equal(completed,0,"purchase must not complete before the missing materials arrive");
  assert.equal(state.pendingPurchaseBatches.length,1);
  state.parts.timber=1;
  state.parts.fasteners=1;
  settlePendingPurchaseBatches(state,()=>{});
  assert.equal(completed,1,"purchase completes only after all missing materials are collected");
  assert.equal(state.parts.timber,0);
  assert.equal(state.parts.fasteners,0);
  assert.equal(state.pendingPurchaseBatches.length,0);
});


test("weighted event selection respects relative chance weights", () => {
  const events = [{ id: "common", chance: 3 }, { id: "rare", chance: 1 }];
  assert.equal(chooseWeightedEvent(events, () => 0.1).id, "common");
  assert.equal(chooseWeightedEvent(events, () => 0.8).id, "rare");
  assert.equal(chooseWeightedEvent([{ id: "invalid", chance: 0 }], () => 0.5), null);
});

test("material queue does not order parts already in delivery", () => {
  const state = createInitialState();
  state.parts.timber = 0;
  state.deliveries = [{ partId: "timber", quantity: 2, arrivalDay: 4 }];
  assert.deepEqual(queueMaterials(state, { timber: 2 }), {});
  assert.equal(state.materialCart.timber, undefined);
  assert.deepEqual(queueMaterials(state, { timber: 3 }), { timber: 1 });
  assert.equal(state.materialCart.timber, 1);
});

test("incoming parts committed to a pending purchase are not counted as free stock", () => {
  const state = createInitialState();
  state.deliveries = [{ partId: "timber", quantity: 2, arrivalDay: 4 }];
  state.pendingPurchaseBatches = [{ parts: { timber: 2 }, reservedParts: {} }];
  assert.deepEqual(queueMaterials(state, { timber: 2 }), { timber: 2 });
});

test("loadGame tolerates storage read failures and recovers from backup", () => {
  const backup = JSON.stringify({ day: 12, money: 321, inventory: { potato: 3 } });
  let readCount = 0;
  globalThis.localStorage = {
    getItem() { if (readCount++ === 0) throw new Error("storage blocked"); return backup; },
    setItem() { throw new Error("storage blocked"); }
  };
  const state = loadGame();
  assert.equal(state.day, 12);
  assert.equal(state.money, 321);
  globalThis.localStorage = {
    getItem() { return stored; },
    setItem(key, value) { stored = value; writes += 1; },
    removeItem() { stored = null; }
  };
});

test("loadGame protects a save from a future schema against accidental overwrite", () => {
  stored = JSON.stringify({ schemaVersion: 999, day: 99 });
  const futureSnapshot = stored;
  const state = loadGame();
  assert.equal(state.day, 1);
  assert.equal(saveGame(state), false);
  assert.equal(stored, futureSnapshot);
});


test("customer orders only include products the player has discovered", () => {
  const state = createInitialState();
  state.inventory = { potato: 0, carrot: 2 };
  const ids = getOrderableItems(state).map(item => item.id);
  assert.deepEqual(ids.sort(), ["carrot", "potato"]);
  state.unlockedProducts = ["spirit"];
  assert.deepEqual(getOrderableItems(state).map(item => item.id).sort(), ["carrot", "potato", "spirit"]);
});


test("fruit and grain batches never contaminate the sugar braga quality average", () => {
  const state = { bragaQuality: 70, inventory: { braga: 4, fruit_braga: 2, grain_braga: 1 } };

  updateBragaQuality(state, "fruit_braga", 2, 5, 96);
  assert.equal(state.bragaQuality, 70);

  updateBragaQuality(state, "grain_braga", 1, 3, 35);
  assert.equal(state.bragaQuality, 70);

  updateBragaQuality(state, "braga", 4, 2, 100);
  assert.equal(state.bragaQuality, 80);
});


test("ready basic production keeps its uncollected remainder when the warehouse is full", () => {
  const state = { production: { active: false, ready: true, daysLeft: 0, readyAmount: 5 } };
  const collectedBatches = [];
  const notices = [];
  let freeSpace = 2;
  let experience = 0;
  const add = (_state, _item, requested) => {
    const accepted = Math.min(freeSpace, requested);
    freeSpace -= accepted;
    return accepted;
  };
  const record = (_state, entry) => collectedBatches.push(entry.amount);
  const earn = amount => { experience += amount; };
  const notify = message => notices.push(message);

  assert.equal(collectReadyBatch(state, { addInventory: add, recordProduction: record, earnExperience: earn, notify, quantity: 5 }), 2);
  assert.equal(state.production.ready, true);
  assert.equal(state.production.readyAmount, 3);
  assert.deepEqual(collectedBatches, [2]);
  assert.equal(experience, 0);

  freeSpace = 3;
  assert.equal(collectReadyBatch(state, { addInventory: add, recordProduction: record, earnExperience: earn, notify, quantity: 5 }), 3);
  assert.equal(state.production.ready, false);
  assert.equal(state.production.readyAmount, 0);
  assert.deepEqual(collectedBatches, [2, 3]);
  assert.equal(experience, 15);
  assert.equal(notices.length, 2);
});


test("cart outputs cannot satisfy input requirements before they are actually received", () => {
  const state = { inventory: { apple: 5 }, purchaseCart: [{ key: "apple-supply", quantity: 1, output: { apple: 1 } }] };
  const shortages = getInventoryShortages(state, { apple: 6 });
  assert.deepEqual(shortages, [["apple", 6]]);
  assert.equal(hasInventory(state, { apple: 6 }), false);
  state.inventory.apple = 6;
  assert.deepEqual(getInventoryShortages(state, { apple: 6 }), []);
});


test("milestones recognize all spirit variants and require the actual farm network", () => {
  assert.equal(isMilestoneComplete({ inventory: { honey_spirit: 0, aged_honey_spirit: 1 } }, "honey_spirit"), true);
  assert.equal(isMilestoneComplete({ inventory: { aged_honey_spirit: 1 } }, "aged_product"), true);
  assert.equal(isMilestoneComplete({ inventory: { aged_honey_spirit: 1 } }, "first_spirit"), true);

  assert.equal(isMilestoneComplete({ farmUpgrades: ["greenhouse", "irrigation", "apiary"] }, "farm_network"), true);
  assert.equal(isMilestoneComplete({ farmUpgrades: ["greenhouse", "irrigation", "orchard"] }, "farm_network"), false);
  assert.equal(isMilestoneComplete({ farmUpgrades: ["greenhouse", "irrigation"] }, "farm_network"), false);
});


test("save schema migrates sequentially and preserves the existing game state", () => {
  const migrated = migrateSaveData({
    schemaVersion: 1,
    day: 27,
    money: 845,
    inventory: { apple: 9 },
    skills: ["country_life"]
  }, createInitialState);
  assert.equal(CURRENT_SAVE_VERSION, 2);
  assert.deepEqual(getSaveMigrationPath(0), [{ from: 0, to: 1 }, { from: 1, to: 2 }]);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.day, 27);
  assert.equal(migrated.money, 845);
  assert.equal(migrated.inventory.apple, 9);
  assert.deepEqual(migrated.skills, ["country_life"]);
  assert.deepEqual(migrated.gameEventState, { sequence: 0 });
});

test("future save schemas are rejected without overwriting their progress", () => {
  assert.throws(
    () => migrateSaveData({ schemaVersion: CURRENT_SAVE_VERSION + 1, day: 80 }, createInitialState),
    /более новой версией/
  );
});

test("central game event bus supports unsubscribe, once and isolated handler failures", () => {
  clearGameEventListeners();
  const received = [];
  const unsubscribe = onGameEvent(GAME_EVENTS.NOTIFICATION, event => received.push(event.detail.message));
  onceGameEvent(GAME_EVENTS.NOTIFICATION, event => received.push("once:" + event.detail.message));
  onGameEvent(GAME_EVENTS.NOTIFICATION, () => { throw new Error("expected test handler error"); });

  emitGameEvent(GAME_EVENTS.NOTIFICATION, { message: "Первое" });
  emitGameEvent(GAME_EVENTS.NOTIFICATION, { message: "Второе" });
  unsubscribe();

  assert.deepEqual(received, ["Первое", "once:Первое", "Второе"]);
  clearGameEventListeners();
});


test("game event sequence survives save reload through versioned event state", () => {
  const state = { gameEventState: { sequence: 12 } };
  assert.equal(attachGameEventState(state), 12);
  const event = emitGameEvent("test:persisted", { value: true });
  assert.equal(event.sequence, 13);
  assert.equal(state.gameEventState.sequence, 13);
});


test("game day controls prevent duplicate advances and restore state after failure", () => {
  const handlers = new Map();
  const controls = ["sleep", "shortcut"].map(id => ({
    id, disabled: false,
    addEventListener(type, handler) { handlers.set(id, handler); },
    removeEventListener(type) { handlers.delete(id); }
  }));
  const documentRef = { querySelector(selector) { return selector === "#sleepButton" ? controls[0] : controls[1]; } };
  const state = { day: 4, money: 20 };
  const notices = [];
  let advances = 0;
  let renders = 0;
  const cleanup = initGameDayControls(state, {
    documentRef,
    advanceGameDay(current) {
      advances += 1;
      current.day += 1;
      current.money = 0;
      throw new Error("simulated day failure");
    },
    advanceDayDependencies: {},
    render() { renders += 1; },
    notify(message) { notices.push(message); },
    onError() {}
  });

  handlers.get("sleep")({ preventDefault() {}, currentTarget: controls[0] });
  assert.equal(advances, 1);
  assert.deepEqual(state, { day: 4, money: 20 });
  assert.equal(controls.every(control => !control.disabled), true);
  assert.equal(renders, 1);
  assert.equal(notices.length, 1);
  cleanup();
  assert.equal(handlers.size, 0);
});


test("player profile editor normalizes defaults and persists only valid profile choices", () => {
  assert.deepEqual(normalizePlayerProfile("  ", "unknown"), { name: "Дядя Ваня", avatar: "👨‍🌾" });
  assert.equal(normalizePlayerProfile("  Иван   ", "👩‍🌾").name, "Иван");
  assert.equal(normalizePlayerProfile("Я".repeat(30), "👩‍🌾").name.length, 24);

  const handlers = new Map();
  const makeTarget = () => ({
    addEventListener(type, handler) { handlers.set(this.id + ":" + type, handler); },
    removeEventListener(type) { handlers.delete(this.id + ":" + type); },
    id: ""
  });
  const edit = Object.assign(makeTarget(), { id: "edit" });
  const cancel = Object.assign(makeTarget(), { id: "cancel" });
  const form = Object.assign(makeTarget(), { id: "form" });
  const dialog = { opened: false, showModal() { this.opened = true; }, close() { this.opened = false; } };
  const nameInput = { value: "", focused: false, focus() { this.focused = true; } };
  const avatars = PLAYER_AVATARS.map(value => ({ value, checked: false }));
  const nodes = {
    "#editPlayerProfile": edit,
    "#cancelPlayerProfile": cancel,
    "#playerProfileForm": form,
    "#playerProfileDialog": dialog,
    "#playerNameInput": nameInput
  };
  const documentRef = {
    querySelector(selector) { return nodes[selector] ?? null; },
    querySelectorAll(selector) { return selector === 'input[name="playerAvatar"]' ? avatars : []; }
  };
  const state = { playerName: "Старый хозяин", playerAvatar: "👩‍🌾" };
  const notices = [];
  let renders = 0, saves = 0;
  const cleanup = initPlayerProfile(state, {
    documentRef,
    render() { renders += 1; },
    save() { saves += 1; },
    notify(message) { notices.push(message); }
  });

  handlers.get("edit:click")();
  assert.equal(dialog.opened, true);
  assert.equal(nameInput.value, "Старый хозяин");
  assert.equal(avatars.find(item => item.value === "👩‍🌾").checked, true);

  nameInput.value = "   ";
  let prevented = false;
  handlers.get("form:submit")({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(nameInput.focused, true);
  assert.equal(saves, 0);
  assert.equal(state.playerName, "Старый хозяин");

  nameInput.value = "Новый хозяин";
  avatars.forEach(item => { item.checked = item.value === "🧑‍🌾"; });
  handlers.get("form:submit")({ preventDefault() {} });
  assert.deepEqual([state.playerName, state.playerAvatar], ["Новый хозяин", "🧑‍🌾"]);
  assert.equal(renders, 1);
  assert.equal(saves, 1);
  assert.equal(dialog.opened, false);
  assert.equal(notices.at(-1), "Профиль обновлён.");

  cleanup();
  assert.equal(handlers.size, 0);
});


test("water system upgrades validate requirements and charge resources atomically", () => {
  const state = { money: 100, parts: { timber: 2, tools: 1 }, skills: [], waterSystem: { level: 0 } };
  const failed = upgradeWaterSystem(state, []);
  assert.equal(failed.ok, true);
  assert.equal(state.money, 40);
  assert.equal(state.parts.timber, 0);
  assert.equal(state.parts.tools, 0);
  assert.equal(state.waterSystem.level, 1);
  assert.equal(failed.xp, 15);

  const missingSkill = upgradeWaterSystem(state, []);
  assert.equal(missingSkill.ok, false);
  assert.equal(missingSkill.reason, "skill");
  assert.equal(state.money, 40);
  assert.equal(state.waterSystem.level, 1);

  state.skills.push("handyman");
  state.money = 500;
  state.parts = { metal: 2, pump: 1 };
  const pump = upgradeWaterSystem(state, []);
  assert.equal(pump.ok, true);
  assert.equal(state.waterSystem.level, 2);
  assert.equal(state.money, 320);

  state.skills.push("modular_systems");
  state.money = 500;
  state.parts = { metal: 5, pump: 2, controller: 1 };
  const tower = upgradeWaterSystem(state, []);
  assert.equal(tower.ok, true);
  assert.equal(state.waterSystem.level, 3);
  assert.equal(getWaterLevel(state), WATER_STAGES.length);
  assert.equal(upgradeWaterSystem(state).reason, "complete");
});

test("water system does not partially spend money or materials when requirements fail", () => {
  const state = { money: 500, parts: { timber: 1, tools: 1 }, skills: [], waterSystem: { level: 0 } };
  const result = upgradeWaterSystem(state, [{ id: "timber", name: "Доски" }]);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "materials");
  assert.equal(state.money, 500);
  assert.equal(state.parts.timber, 1);
  assert.equal(state.parts.tools, 1);
  assert.equal(state.waterSystem.level, 0);
});


test("farm cooldown UI exposes an idempotent interval cleanup", () => {
  let callback;
  let cleared = 0;
  const timer = { id: 7 };
  const cleanup = initFarmPlotUI({ farmPlotCooldowns: {} }, {
    documentRef: { visibilityState: "visible", querySelectorAll: () => [] },
    setIntervalFn: (fn, delay) => { callback = fn; assert.equal(delay,1000); return timer; },
    clearIntervalFn: value => { assert.equal(value, timer); cleared += 1; }
  });
  assert.equal(typeof callback, "function");
  callback();
  cleanup();
  cleanup();
  assert.equal(cleared, 1);
});

test("farm cooldown UI pauses while hidden and resumes with an immediate refresh", () => {
  const documentRef = new EventTarget();
  documentRef.visibilityState = "hidden";
  let callback;
  let starts = 0;
  let clears = 0;
  const timers = [];
  const plot = {
    dataset: {},
    disabled: false,
    querySelector: () => ({ hidden: true, textContent: "" })
  };
  documentRef.querySelectorAll = () => [plot];
  const cleanup = initFarmPlotUI({ farmPlotCooldowns: { 0: Date.now() + 2500 } }, {
    documentRef,
    setIntervalFn(fn, delay) {
      assert.equal(delay,1000);
      callback = fn;
      starts += 1;
      const timer = { id: starts };
      timers.push(timer);
      return timer;
    },
    clearIntervalFn(timer) { assert.ok(timers.includes(timer)); clears += 1; }
  });
  assert.equal(starts,0,"Hidden pages should not start cooldown polling");
  documentRef.visibilityState = "visible";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(starts,1);
  assert.equal(plot.disabled,true,"Cooldown state should refresh immediately on return");
  assert.equal(plot.dataset.cooldown,"true");
  documentRef.visibilityState = "hidden";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(clears,1);
  documentRef.visibilityState = "visible";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(starts,2);
  cleanup();
  assert.equal(clears,2);
  documentRef.visibilityState = "visible";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(starts,2,"Cleanup must remove the visibility listener");
  callback();
});


test("guard dog animation starts only when hired and stops when disabled", () => {
  const timers = [];
  const cleared = [];
  const dog = { src: "initial.png" };
  const state = { guardDog: false };
  const cleanup = initGuardDogAnimation(state, {
    documentRef: { querySelector: selector => selector === "#guardDogArt" ? dog : null },
    windowRef: { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) },
    setIntervalFn: (callback, delay) => {
      const timer = { callback, delay };
      timers.push(timer);
      return timer;
    },
    clearIntervalFn: timer => cleared.push(timer)
  });
  assert.equal(timers.length, 0, "No animation timer should run before the dog is hired");
  state.guardDog = true;
  cleanup.refresh();
  assert.equal(timers[0].delay, 120);
  timers[0].callback();
  assert.equal(dog.src, GUARD_DOG_FRAMES[1]);
  state.guardDog = false;
  cleanup.refresh();
  assert.deepEqual(cleared, [timers[0]]);
  cleanup();
  cleanup();
  assert.deepEqual(cleared, [timers[0]], "Cleanup should not clear an already stopped timer");
  timers[0].callback();
  assert.equal(dog.src, GUARD_DOG_FRAMES[1], "A cleaned-up animation must not advance");
});

test("guard dog animation follows reduced-motion preference changes", () => {
  let tick;
  let motionHandler;
  let matches = true;
  let cleared = 0;
  const dog = { src: "initial.png" };
  const cleanup = initGuardDogAnimation({ guardDog: true }, {
    documentRef: { querySelector: () => dog },
    windowRef: { matchMedia: () => ({
      get matches() { return matches; },
      addEventListener(type, handler) { motionHandler = handler; },
      removeEventListener() {}
    }) },
    setIntervalFn: callback => { tick = callback; return 1; },
    clearIntervalFn: () => { cleared += 1; }
  });
  assert.equal(tick, undefined, "Reduced motion should prevent timer creation");
  matches = false;
  motionHandler({ matches: false });
  assert.equal(typeof tick, "function", "Disabling reduced motion should start animation");
  tick();
  assert.equal(dog.src, GUARD_DOG_FRAMES[1]);
  matches = true;
  motionHandler({ matches: true });
  assert.equal(cleared, 1, "Enabling reduced motion should stop animation");
  cleanup();
});


test("house repair artwork disconnects observers and removes image listeners on cleanup", () => {
  const imageInstances = [];
  class FakeImage {
    constructor() { this.listeners = new Map(); this.naturalWidth = 0; imageInstances.push(this); }
    set src(value) { this.source = value; }
    addEventListener(type, handler) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(handler);
    }
    removeEventListener(type, handler) { this.listeners.get(type)?.delete(handler); }
  }
  const observers = [];
  class FakeObserver {
    constructor(callback) { this.callback = callback; this.disconnected = 0; observers.push(this); }
    observe() {}
    disconnect() { this.disconnected += 1; }
  }
  let artworkDraws = 0;
  const context = { clearRect() {}, drawImage() { artworkDraws += 1; } };
  const canvases = [];
  const card = {
    style: {},
    firstElementChild: null,
    getBoundingClientRect: () => ({ width: 240, height: 150 }),
    querySelector: () => canvases[0] ?? null,
    prepend(canvas) { canvases.unshift(canvas); }
  };
  const documentRef = {
    querySelectorAll: selector => selector === ".house-part-card" ? [card] : [],
    querySelector: () => null,
    createElement: tag => {
      assert.equal(tag, "canvas");
      return { width: 0, height: 0, className: "", setAttribute() {}, getContext: () => context };
    }
  };
  const cleanup = initHouseRepairArtwork({
    documentRef, ImageCtor: FakeImage,
    MutationObserverCtor: FakeObserver, ResizeObserverCtor: FakeObserver,
    windowRef: { devicePixelRatio: 2 }
  });

  assert.equal(canvases.length, 1);
  assert.equal(observers.length, 2);
  assert.equal(imageInstances[0].listeners.get("load").size, 1);
  assert.equal(imageInstances[1].listeners.get("load").size, 1);
  assert.ok(imageInstances.every(image => image.decoding === "async" && image.fetchPriority === "low"), "Repair artwork should decode asynchronously at low priority");
  imageInstances[0].naturalWidth = 449;
  imageInstances[0].listeners.get("load").forEach(listener => listener());
  assert.ok(artworkDraws > 0, "Card backgrounds should draw as soon as the depot artwork loads");
  assert.equal(imageInstances[1].naturalWidth, 0, "Card backgrounds must not wait for the unrelated achievement artwork");
  cleanup();
  cleanup();
  assert.deepEqual(observers.map(observer => observer.disconnected), [1, 1]);
  assert.equal(imageInstances[0].listeners.get("load").size, 0);
  assert.equal(imageInstances[1].listeners.get("load").size, 0);
});


test("game presentation cleanup removes delegated and bottom navigation listeners idempotently", () => {
  const makeTarget = () => {
    const listeners = new Map();
    return {
      listeners,
      addEventListener(type, handler) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(handler);
      },
      removeEventListener(type, handler) { listeners.get(type)?.delete(handler); }
    };
  };
  const side = makeTarget();
  const warehouse = makeTarget();
  const market = makeTarget();
  const previousDocument = globalThis.document;
  globalThis.document = {
    querySelector(selector) {
      return ({
        ".navigation": null,
        ".prototype-side": side,
        ".prototype-task": null,
        "#home .home-heading": null,
        "#homestead-scene": null,
        "#pumpkinMascot": null,
        "#bottomWarehouse": warehouse,
        "#bottomMarket": market
      })[selector] ?? null;
    }
  };
  try {
    const cleanup = initGamePresentation();
    assert.equal(side.listeners.get("click").size, 1);
    assert.equal(warehouse.listeners.get("click").size, 1);
    assert.equal(market.listeners.get("click").size, 1);
    cleanup();
    cleanup();
    assert.equal(side.listeners.get("click").size, 0);
    assert.equal(warehouse.listeners.get("click").size, 0);
    assert.equal(market.listeners.get("click").size, 0);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});


test("managed DOM listeners replace previous bindings and clean up on pagehide", () => {
  const handlers = new Map();
  const view = new EventTarget();
  const root = {
    ownerDocument: { defaultView: view },
    addEventListener(type, handler) {
      const list = handlers.get(type) || new Set();
      list.add(handler);
      handlers.set(type, list);
    },
    removeEventListener(type, handler) {
      handlers.get(type)?.delete(handler);
    }
  };
  let firstCalls = 0;
  let secondCalls = 0;
  bindManagedListener(root, "click", () => { firstCalls += 1; }, "screen");
  const cleanup = bindManagedListener(root, "click", () => { secondCalls += 1; }, "screen");
  assert.equal(handlers.get("click").size, 1);
  [...handlers.get("click")][0]();
  assert.equal(firstCalls, 0);
  assert.equal(secondCalls, 1);
  view.dispatchEvent(new Event("pagehide"));
  assert.equal(handlers.get("click").size, 0);
  cleanup();
  assert.equal(handlers.get("click").size, 0);
});


test("repair card animation listeners rebind after pagehide without duplicates", () => {
  const handlers = new Map();
  const view = new EventTarget();
  view.matchMedia = () => ({ matches: false });
  const root = {
    ownerDocument: { defaultView: view },
    addEventListener(type, handler) {
      const list = handlers.get(type) || new Set();
      list.add(handler);
      handlers.set(type, list);
    },
    removeEventListener(type, handler) { handlers.get(type)?.delete(handler); }
  };
  const card = { dataset: {}, contains: () => false, closest: () => card };
  const oldDocument = globalThis.document;
  const oldWindow = globalThis.window;
  globalThis.document = { querySelector: () => root };
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    gsap: { fromTo() {}, to() { return { kill() {}, restart() {} }; } }
  };
  try {
    animateRepairCards([card]);
    assert.equal(handlers.get("pointerover")?.size, 1);
    view.dispatchEvent(new Event("pagehide"));
    assert.equal(handlers.get("pointerover")?.size, 0);
    animateRepairCards([card]);
    assert.equal(handlers.get("pointerover")?.size, 1);
    assert.equal(handlers.get("pointerout")?.size, 1);
    view.dispatchEvent(new Event("pagehide"));
    assert.equal(handlers.get("pointerout")?.size, 0);
  } finally {
    globalThis.document = oldDocument;
    globalThis.window = oldWindow;
  }
});


test("game autosave pauses its interval while hidden and resumes when visible", () => {
  const windowRef = new EventTarget();
  const documentRef = new EventTarget();
  documentRef.visibilityState = "visible";
  const timers = [];
  const cleared = [];
  let saves = 0;
  const cleanup = initGameAutoSave(() => { saves += 1; }, {
    windowRef,
    documentRef,
    setIntervalFn(callback, delay) {
      assert.equal(delay, 15000);
      const timer = { callback };
      timers.push(timer);
      return timer;
    },
    clearIntervalFn(id) { cleared.push(id); }
  });
  assert.equal(timers.length, 1);
  timers[0].callback();
  assert.equal(saves, 1);

  documentRef.visibilityState = "hidden";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(saves, 2, "Hide transition should save immediately");
  assert.deepEqual(cleared, [timers[0]]);
  timers[0].callback();
  assert.equal(saves, 2, "A queued timer callback must not save after stopping");

  documentRef.visibilityState = "visible";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(timers.length, 2, "Returning to the page should resume autosave");
  timers[1].callback();
  assert.equal(saves, 3);

  windowRef.dispatchEvent(new Event("pagehide"));
  assert.equal(saves, 4);
  assert.deepEqual(cleared, [timers[0], timers[1]]);
  cleanup();
  assert.equal(saves, 4);
  documentRef.visibilityState = "hidden";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(saves, 4);
});

test("game autosave does not start a timer when initialized in a hidden document", () => {
  const windowRef = new EventTarget();
  const documentRef = new EventTarget();
  documentRef.visibilityState = "hidden";
  let timerCount = 0;
  let cleared = 0;
  const cleanup = initGameAutoSave(() => {}, {
    windowRef,
    documentRef,
    setIntervalFn: () => { timerCount += 1; return timerCount; },
    clearIntervalFn: () => { cleared += 1; }
  });
  assert.equal(timerCount, 0);
  documentRef.visibilityState = "visible";
  documentRef.dispatchEvent(new Event("visibilitychange"));
  assert.equal(timerCount, 1);
  cleanup();
  assert.equal(cleared, 1);
});


test("player profile listeners are removed on pagehide", () => {
  const windowRef = new EventTarget();
  const editButton = new EventTarget();
  const cancelButton = new EventTarget();
  const form = new EventTarget();
  let opened = 0;
  const dialog = { showModal() { opened += 1; }, close() {} };
  const nameInput = { value: "Игрок", focus() {} };
  const documentRef = {
    defaultView: windowRef,
    querySelector(selector) {
      return ({
        "#playerProfileDialog": dialog,
        "#playerProfileForm": form,
        "#editPlayerProfile": editButton,
        "#cancelPlayerProfile": cancelButton,
        "#playerNameInput": nameInput
      })[selector] ?? null;
    },
    querySelectorAll: () => []
  };
  const cleanup = initPlayerProfile({}, { documentRef });
  editButton.dispatchEvent(new Event("click"));
  assert.equal(opened, 1);
  windowRef.dispatchEvent(new Event("pagehide"));
  editButton.dispatchEvent(new Event("click"));
  assert.equal(opened, 1);
  cleanup();
});

test("game day controls remove click listeners on pagehide", () => {
  const windowRef = new EventTarget();
  const control = new EventTarget();
  control.disabled = false;
  const documentRef = { defaultView: windowRef, querySelector: () => control };
  let advances = 0;
  const cleanup = initGameDayControls({}, {
    documentRef,
    windowRef,
    advanceGameDay: () => { advances += 1; },
    advanceDayDependencies: {},
    render() {},
    notify() {}
  });
  control.dispatchEvent(new Event("click", { cancelable: true }));
  assert.equal(advances, 1);
  windowRef.dispatchEvent(new Event("pagehide"));
  control.dispatchEvent(new Event("click", { cancelable: true }));
  assert.equal(advances, 1);
  cleanup();
});


test("farm action listeners are removed on pagehide", () => {
  const windowRef = new EventTarget();
  const harvest = new EventTarget();
  const documentRef = {
    defaultView: windowRef,
    querySelector(selector) { return selector === "#harvestVegetables" ? harvest : null; }
  };
  let notifications = 0;
  const cleanup = initFarmActions({ energy: 0, garden: 0, skills: [] }, {
    documentRef, windowRef,
    addInventory() { return 0; },
    getWorldYieldMultiplier() { return 1; },
    notify() { notifications += 1; },
    render() {}, earnExperience() {}
  });
  harvest.dispatchEvent(new Event("click"));
  assert.equal(notifications, 1);
  windowRef.dispatchEvent(new Event("pagehide"));
  harvest.dispatchEvent(new Event("click"));
  assert.equal(notifications, 1);
  cleanup();
});

test("water development listener is removed on pagehide", () => {
  const windowRef = new EventTarget();
  const button = new EventTarget();
  const documentRef = {
    defaultView: windowRef,
    querySelector(selector) {
      return ({
        "#wellDevelopmentStatus": { textContent: "" },
        "#wellDevelopmentDetails": { replaceChildren() {}, append() {} },
        "#wellDevelopmentAction": Object.assign(button, { dataset: {} }),
        "#wellMineAnimation": null
      })[selector] ?? null;
    },
    createElement() { return { className: "", textContent: "" }; }
  };
  let notifications = 0;
  const water = initWaterDevelopment({ money: 0, skills: [], parts: {} }, {
    documentRef, windowRef, notify() { notifications += 1; }
  });
  button.dispatchEvent(new Event("click"));
  assert.equal(notifications, 1);
  windowRef.dispatchEvent(new Event("pagehide"));
  button.dispatchEvent(new Event("click"));
  assert.equal(notifications, 1);
  water.destroy();
});
