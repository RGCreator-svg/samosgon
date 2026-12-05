export const FARM_ACTION_DELAY_MS = 10000;
export const MAX_FARM_PLOTS = 12;
export const FARM_PLOT_EXPANSION_COST = 100;
export const FARM_CROPS = {
  potato: { name: "Картофель", emoji: "🥔", item: "potato", image: "assets/images/farm/crops/potato.png" },
  carrot: { name: "Морковь", emoji: "🥕", item: "carrot", image: "assets/images/farm/crops/carrot.png" },
  cabbage: { name: "Капуста", emoji: "🥬", item: "cabbage", image: "assets/images/farm/crops/cabbage.png" },
  tomato: { name: "Помидоры", emoji: "🍅", item: "tomato", image: "assets/images/farm/crops/tomato.png" },
  cucumber: { name: "Огурцы", emoji: "🥒", item: "cucumber", image: "assets/images/farm/crops/cucumber.png" },
  beet: { name: "Свёкла", emoji: "🫜", item: "beet", image: "assets/images/farm/crops/beet.png" },
  pepper: { name: "Перец", emoji: "🫑", item: "pepper", image: "assets/images/farm/crops/pepper.png" },
  pumpkin: { name: "Тыква", emoji: "🎃", item: "pumpkin", image: "assets/images/farm/crops/pumpkin.png" },
  radish: { name: "Редис", emoji: "🔴", item: "radish", image: "assets/images/farm/crops/radish.png" }
};


const $ = selector => document.querySelector(selector);

export function farmCooldownRemaining(state, index) {
  return Math.max(0,(Number(state.farmPlotCooldowns?.[index])||0)-Date.now());
}
export function renderFarmPlots(state) {
  const plots=Array.isArray(state.farmPlots)?state.farmPlots:[];
  const container=$("#farmPlots");
  if(!container)return;
  const animal=container.querySelector(".farm-yard-animal");
  let buttons=[...container.querySelectorAll(".farm-plot")];
  while(buttons.length<plots.length){
    const button=document.createElement("button");
    button.type="button";button.className="farm-plot";
    button.innerHTML='<img class="farm-plot-ground" alt="" decoding="async" draggable="false"><img class="farm-plot-crop" alt="" decoding="async" draggable="false" hidden><img class="farm-plot-action" alt="" decoding="async" draggable="false" hidden>';
    container.insertBefore(button,animal||null);buttons.push(button);
  }
  while(buttons.length>plots.length){buttons.pop().remove();}
  const stages={empty:{label:"Выбрать семена",icon:""},needs_water:{label:"Полить грядку",icon:"need_water"},needs_weed:{label:"Прополоть грядку",icon:"need_weed"},needs_fertilize:{label:"Удобрить грядку",icon:"need_fertilize"},ready:{label:"Собрать урожай",icon:"need_take"}};
  buttons.forEach((plot,index)=>{
    const stage=stages[plots[index]]?plots[index]:"empty",info=stages[stage],remaining=farmCooldownRemaining(state, index);
    const cropInfo=FARM_CROPS[state.farmCropTypes[index]]||null;
    plot.dataset.plotIndex=String(index);plot.dataset.stage=stage;plot.dataset.cooldown=remaining>0?"true":"false";plot.dataset.cropType=state.farmCropTypes[index]||"none";
    plot.setAttribute("aria-label","Грядка "+(index+1)+": "+(cropInfo?cropInfo.name+". ":"")+info.label+(remaining>0?". Ожидание "+Math.ceil(remaining/1000)+" сек.":""));
    plot.title=(cropInfo?cropInfo.name+" · ":"")+info.label;
    const ground=plot.querySelector(".farm-plot-ground"),crop=plot.querySelector(".farm-plot-crop"),action=plot.querySelector(".farm-plot-action");
    if(ground){
      const source="assets/images/farm/"+(index%2?"land_2":"land_1")+".png";
      if(ground.getAttribute("src")!==source)ground.src=source;
    }
    if(crop){
      crop.hidden=stage==="empty"||!cropInfo;
      crop.alt=cropInfo?.name||"Растение";
      if(cropInfo){
        if(crop.getAttribute("src")!==cropInfo.image)crop.src=cropInfo.image;
      }else crop.removeAttribute("src");
    }
    if(action){
      action.hidden=!info.icon;
      if(info.icon){
        const source="assets/images/farm/"+info.icon+".png";
        if(action.getAttribute("src")!==source)action.src=source;
      }else action.removeAttribute("src");
    }
    let timer=plot.querySelector(".farm-plot-timer");
    if(!timer){timer=document.createElement("span");timer.className="farm-plot-timer";timer.setAttribute("aria-live","off");plot.append(timer);}
    timer.hidden=remaining<=0;timer.textContent=remaining>0?Math.ceil(remaining/1000)+" с":"";
    plot.disabled=remaining>0;
  });
  const count=$("#farmPlotCount"),expand=$("#expandFarm");
  if(count)count.textContent="Грядки: "+plots.length+" / "+MAX_FARM_PLOTS;
  if(expand){expand.textContent=plots.length>=MAX_FARM_PLOTS?"✓ Огород расширен до максимума":"➕ Пристроить грядку · "+FARM_PLOT_EXPANSION_COST+" монет";expand.disabled=plots.length>=MAX_FARM_PLOTS||state.money<FARM_PLOT_EXPANSION_COST;}
}

export function initFarmPlotUI(state, {
  documentRef = globalThis.document,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval
} = {}) {
  let timer = null;
  let active = true;
  const updateCooldowns = () => {
    if (!active) return;
    documentRef?.querySelectorAll?.(".farm-plot").forEach((plot,index) => {
      const remaining = farmCooldownRemaining(state,index);
      const countdown = plot.querySelector(".farm-plot-timer");
      if(countdown){countdown.hidden=remaining<=0;countdown.textContent=remaining>0?Math.ceil(remaining/1000)+" с":"";}
      plot.disabled=remaining>0;
      plot.dataset.cooldown=remaining>0?"true":"false";
    });
  };
  const isVisible = () => documentRef?.visibilityState !== "hidden";
  const stop = () => {
    if (timer === null) return;
    clearIntervalFn(timer);
    timer = null;
  };
  const start = () => {
    if (!active || timer !== null || !isVisible()) return;
    timer = setIntervalFn(updateCooldowns,1000);
  };
  const onVisibilityChange = () => {
    if (isVisible()) {
      updateCooldowns();
      start();
    } else {
      stop();
    }
  };
  documentRef?.addEventListener?.("visibilitychange",onVisibilityChange);
  start();
  return () => {
    if (!active) return;
    active = false;
    stop();
    documentRef?.removeEventListener?.("visibilitychange",onVisibilityChange);
  };
}
