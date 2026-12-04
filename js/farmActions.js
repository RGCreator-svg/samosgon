import { FARM_ACTION_DELAY_MS, FARM_CROPS, MAX_FARM_PLOTS, FARM_PLOT_EXPANSION_COST, farmCooldownRemaining } from "./farmUI.js";

export function initFarmActions(state, {
  addInventory, getWorldYieldMultiplier, notify, render, earnExperience,
  documentRef = globalThis.document,
  windowRef = documentRef?.defaultView ?? globalThis
}) {
const query = selector => documentRef?.querySelector?.(selector) ?? null;
const cleanups = [];
const listen = (target, type, handler) => {
  if (!target?.addEventListener) return;
  target.addEventListener(type, handler);
  cleanups.push(() => target.removeEventListener(type, handler));
};
// Сбор овощей: общая кнопка и отдельные созревшие грядки используют одну механику.
function harvestVegetables(plotIndex=null) {
  if (state.energy < 5) { notify("Нет сил. Даже картошка сегодня выглядит энергичнее вас."); return false; }
  if (state.garden < 20) { notify("Сначала приведите огород в порядок."); return false; }
  const bonus=state.skills.includes("green_thumb")?2:0;
  const harvestBonus=state.skills.includes("big_harvest")?2:0;
  const seasonYield=getWorldYieldMultiplier(state,"vegetable");
  const amount=Math.max(1,Math.round((2+bonus+harvestBonus)*seasonYield));
  const cropId=Number.isInteger(plotIndex)?(FARM_CROPS[state.farmCropTypes[plotIndex]]?.item||"potato"):null;
  const harvested=Number.isInteger(plotIndex)
    ? addInventory(state,cropId,amount)
    : addInventory(state,"potato",amount)+addInventory(state,"carrot",Math.max(1,Math.round((1+(bonus?1:0))*seasonYield)))+addInventory(state,"cabbage",Math.max(1,Math.round(seasonYield)));
  state.energy-=5;earnExperience(10);
  if(harvested>0&&Number.isInteger(plotIndex)){state.farmPlots[plotIndex]="empty";delete state.farmCropTypes[plotIndex];state.farmPlotCooldowns[plotIndex]=Date.now()+FARM_ACTION_DELAY_MS;}
  notify(harvested>0?`Урожай собран: ${harvested} единиц. Земля пока не требует долю.`:"Склад забит под завязку. Сначала продайте или используйте запасы.");
  render();return harvested>0;
}
listen(query("#harvestVegetables"), "click", () => harvestVegetables());
listen(query("#farmPlots"), "click", event=>{
  const plot=event.target.closest(".farm-plot");
  if(!plot)return;
  const index=Number(plot.dataset.plotIndex);
  const stages=["empty","needs_water","needs_weed","needs_fertilize","ready"];
  const current=stages.includes(state.farmPlots[index])?state.farmPlots[index]:"empty";
  if(farmCooldownRemaining(state,index)>0)return;
  if(current==="ready"){const harvested=harvestVegetables(index);if(harvested)plot.classList.add("is-harvesting");return;}
  if(current!=="empty"&&state.energy<1){notify("Нет сил ухаживать за грядкой. Отдохните до следующего дня.");return;}
  if(current==="empty"){
    const picker=query("#farmSeedPicker");
    if(picker){picker.dataset.plotIndex=String(index);picker.hidden=false;}
    return;
  }
  state.energy-=1;
  const next={needs_water:"needs_weed",needs_weed:"needs_fertilize",needs_fertilize:"ready"}[current];
  state.farmPlots[index]=next;
  state.farmPlotCooldowns[index]=Date.now()+FARM_ACTION_DELAY_MS;
  const messages={needs_weed:"Грядка полита. Теперь пора убрать сорняки.",needs_fertilize:"Сорняки убраны. Осталось подкормить растения.",ready:"Растения удобрены — урожай созрел!"};
  notify("Грядка "+(index+1)+": "+messages[next]+" Следующее действие через 10 секунд.");
  plot.classList.remove("is-changing");void plot.offsetWidth;plot.classList.add("is-changing");render();
});
listen(query("#expandFarm"), "click", ()=>{
  if(state.farmPlots.length>=MAX_FARM_PLOTS){notify("Огород уже расширен до максимума.");return;}
  if(state.money<FARM_PLOT_EXPANSION_COST){notify("Не хватает монет на новую грядку.");return;}
  state.money-=FARM_PLOT_EXPANSION_COST;
  state.farmPlots.push("empty");
  notify("Новая грядка пристыкована к огороду. Теперь участок больше!");
  render();
});
listen(query("#farmSeedPicker"), "click", event=>{
  const cancel=event.target.closest("[data-seed-cancel]");
  const choice=event.target.closest("[data-seed]");
  const picker=query("#farmSeedPicker");
  if(cancel){picker.hidden=true;return;}
  if(!choice)return;
  const index=Number(picker.dataset.plotIndex),cropId=choice.dataset.seed;
  if(!Number.isInteger(index)||!FARM_CROPS[cropId])return;
  state.farmCropTypes[index]=cropId;
  state.farmPlots[index]="needs_water";
  state.farmPlotCooldowns[index]=Date.now()+FARM_ACTION_DELAY_MS;
  picker.hidden=true;
  notify("Грядка "+(index+1)+": посажен "+FARM_CROPS[cropId].name.toLowerCase()+". Следующее действие через 10 секунд.");
  const plot=documentRef?.querySelector?.('.farm-plot[data-plot-index="'+index+'"]');
  plot?.classList.remove("is-changing");if(plot){void plot.offsetWidth;plot.classList.add("is-changing");}
  render();
});
let destroyed = false;
const cleanup = () => {
  if (destroyed) return;
  destroyed = true;
  for (const remove of cleanups.splice(0).reverse()) remove();
  windowRef?.removeEventListener?.("pagehide", cleanup);
};
windowRef?.addEventListener?.("pagehide", cleanup, { once: true });
return cleanup;
}
