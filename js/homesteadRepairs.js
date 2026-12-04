// Управление ремонтом и восстановлением построек усадьбы.
export function initHomesteadRepairs(state, {
  $, PARTS, queuePart, discoverRepairStory, earnExperience, notify, render,
  animateRepairCards, playRepairComplete, documentRef = document
}) {
  const HOMESTEAD_REPAIRS = {
  house: { name:"Ремонт дома", button:"#repairHouse", baseCost:30, discountedCost:20, parts:{ timber:1, fasteners:1, paint:1 }, progress:20, xp:5 },
  barn: { name:"Ремонт сарая", button:"#repairBarn", baseCost:30, discountedCost:20, parts:{ timber:2, fasteners:1, paint:1 }, progress:25, xp:5 },
  still: { name:"Ремонт аппарата", button:"#repairStill", baseCost:50, discountedCost:35, parts:{ metal:1, fasteners:1, tools:1 }, progress:30, xp:8 },
  garden: { name:"Расчистка огорода", button:"#repairGarden", baseCost:20, discountedCost:15, parts:{ timber:1, fasteners:1 }, progress:30, xp:0 },
  orchard: { name:"Восстановление сада", button:"#restoreOrchard", baseCost:40, discountedCost:30, parts:{ timber:2, fasteners:1, tools:1 }, progress:0, xp:20 },
  house_roof: { name:"Ремонт крыши", button:'[data-house-part="roof"]', baseCost:30, discountedCost:20, parts:{ timber:2, fasteners:1, paint:1 }, progress:25, xp:3 },
  house_walls: { name:"Укрепление стен", button:'[data-house-part="walls"]', baseCost:35, discountedCost:25, parts:{ timber:2, fasteners:2, paint:1 }, progress:25, xp:4 },
  house_windows: { name:"Установка окон", button:'[data-house-part="windows"]', baseCost:25, discountedCost:18, parts:{ timber:1, fasteners:1, paint:1 }, progress:25, xp:3 },
  house_floor: { name:"Ремонт пола", button:'[data-house-part="floor"]', baseCost:25, discountedCost:18, parts:{ timber:2, fasteners:1 }, progress:25, xp:3 },
  house_heating: { name:"Установка отопления", button:'[data-house-part="heating"]', baseCost:40, discountedCost:30, parts:{ metal:1, fasteners:1, tools:1 }, progress:25, xp:5 }
  };
// Единые требования для ремонта и восстановления построек.

function repairCost(config) {
  return state.skills.includes("handyman") ? config.discountedCost : config.baseCost;
}
function repairIsComplete(action) {
  if(action==="orchard")return Boolean(state.orchardRestored);
  if(action.startsWith("house_"))return Number(state.houseParts?.[action.slice(6)])>=100;
  return Number(state[action])>=100;
}
function pendingPartBreakdown(partId) {
  const inCart=Number(state.materialCart?.[partId])||0;
  const deliveries=(state.deliveries||[]).filter(item=>item.partId===partId);
  const arrived=deliveries.filter(item=>item.arrivalDay<=state.day).reduce((sum,item)=>sum+(Number(item.quantity)||0),0);
  const inTransit=deliveries.filter(item=>item.arrivalDay>state.day).reduce((sum,item)=>sum+(Number(item.quantity)||0),0);
  return {inCart,arrived,inTransit,total:inCart+arrived+inTransit};
}
function pendingPartQuantity(partId) {
  return pendingPartBreakdown(partId).total;
}
function getRepairMissing(parts) {
  return Object.entries(parts).reduce((missing,[id,required])=>{
    const amount=Math.max(0,Number(required)-(Number(state.parts?.[id])||0));
    if(amount)missing[id]=amount;
    return missing;
  },{});
}
function renderRepairButton(action) {
  const config=HOMESTEAD_REPAIRS[action];
  const button=$(config.button);
  if(!button)return;
  const complete=repairIsComplete(action);
  const cost=repairCost(config);
  const missing=getRepairMissing(config.parts);
  const notYetOrdered=Object.entries(missing).reduce((out,[id,qty])=>{
    const remaining=Math.max(0,qty-pendingPartQuantity(id));
    if(remaining)out[id]=remaining;
    return out;
  },{});
  const allPending=Object.keys(missing).length>0&&Object.keys(notYetOrdered).length===0;
  if(complete){button.textContent="✓ Готово";button.disabled=true;return;}
  if(!Object.keys(missing).length){
    button.textContent=`🔨 Выполнить работу — ${cost} монет`;
    button.disabled=Number(state.money)<cost;
    return;
  }
  if(allPending){
    const queued=Object.entries(missing).every(([id,qty])=>pendingPartBreakdown(id).inCart>=qty);
    const arrived=Object.entries(missing).every(([id,qty])=>pendingPartBreakdown(id).inCart+pendingPartBreakdown(id).arrived>=qty);
    button.textContent=queued
      ?"🛒 Материалы в корзине — оплатите заказ"
      :arrived?"📦 Доставка прибыла — заберите материалы"
      :"⏳ Материалы в пути — дождитесь доставки";
    button.disabled=true;
  }else{
    button.textContent="🛒 Добавить недостающие материалы в корзину";
    button.disabled=false;
  }
}
function renderHouseRepairDetails() {
  renderRepairButton("house");
  const details=$("#houseRepairDetails");
  if(!details)return;
  const config=HOMESTEAD_REPAIRS.house;
  const cost=repairCost(config);
  details.replaceChildren();
  const work=documentRef.createElement("p");
  work.className="repair-work-cost";
  work.textContent=`Работа: ${cost} монет`;
  const materials=documentRef.createElement("p");
  const materialsTitle=documentRef.createElement("strong");
  materialsTitle.textContent="Материалы:";
  materials.append(materialsTitle);
  const list=documentRef.createElement("ul");
  for(const [id,qty] of Object.entries(config.parts)){
    const part=PARTS.find(item=>item.id===id);
    const stock=Number(state.parts?.[id])||0;
    const line=documentRef.createElement("li");
    line.textContent=`${part?.name||id} × ${qty} (на складе: ${stock})`;
    list.append(line);
  }
  const status=documentRef.createElement("p");
  const missing=getRepairMissing(config.parts);
  if(!Object.keys(missing).length)status.textContent="Все материалы на складе. Ремонт можно выполнить.";
  else {
    const inCart=Object.entries(missing).reduce((sum,[id,qty])=>sum+Math.min(qty,pendingPartBreakdown(id).inCart),0);
    const arrived=Object.entries(missing).reduce((sum,[id,qty])=>sum+Math.min(qty,pendingPartBreakdown(id).arrived),0);
    const inTransit=Object.entries(missing).reduce((sum,[id,qty])=>sum+Math.min(qty,pendingPartBreakdown(id).inTransit),0);
    status.textContent=inCart
      ? "Недостающие материалы находятся в корзине. Оплатите заказ, затем дождитесь доставки."
      : arrived
        ? "Доставка прибыла. Откройте «Снабжение» → «Доставка» и нажмите «Забрать детали на склад»."
        : inTransit
          ? "Материалы оплачены и находятся в пути. Ремонт станет доступен после получения."
          : "Материалов не хватает. Добавьте недостающее в корзину и оплатите заказ — ремонт начнётся только после получения доставки и отдельного нажатия кнопки ремонта.";
  }
  const skill=documentRef.createElement("p");
  const hasSkill=state.skills.includes("handyman");
  skill.className=hasSkill?"repair-skill learned":"repair-skill";
  skill.textContent=hasSkill?"Навык «Руки из плеч» изучен: стоимость работы снижена до 20 монет.":"Навык «Руки из плеч» не изучен: доступен как улучшение для снижения стоимости работы до 20 монет.";
  details.append(work,materials,list,status,skill);
}
function renderAllRepairButtons(){
  Object.keys(HOMESTEAD_REPAIRS).forEach(renderRepairButton);
  renderHousePartProgress();
}
function renderHousePartProgress(){
  const parts=state.houseParts||{};
  const ids=["roof","walls","windows","floor","heating"];
  for(const [index,id] of ids.entries()){
    const value=Math.max(0,Math.min(100,Number(parts[id])||0));
    const label=$("#housePartValue-"+id);if(label)label.textContent=value+"%";
    const card=$(`[data-house-part-card="${id}"]`);
    if(!card)continue;
    const previous=card.dataset.progress===undefined?null:Number(card.dataset.progress);
    card.dataset.progress=String(value);
    card.dataset.stage=value>=100?"complete":value>0?"repairing":"damaged";
    const button=card.querySelector("[data-house-part]");
    if(!button)continue;
    const config=HOMESTEAD_REPAIRS["house_"+id];
    const missing=getRepairMissing(config.parts);
    const queued=Object.entries(missing).some(([partId])=>pendingPartBreakdown(partId).inCart>0);
    const arrived=Object.entries(missing).some(([partId])=>pendingPartBreakdown(partId).arrived>0);
    const inTransit=Object.entries(missing).some(([partId])=>pendingPartBreakdown(partId).inTransit>0);
    const allAvailable=Object.keys(missing).length===0;
    button.disabled=value>=100||(!allAvailable&&(queued||arrived||inTransit));
    button.textContent=value>=100?"✓ Готово":allAvailable
      ? "🔨 Выполнить ремонт · "+repairCost(config)+" монет"
      : arrived?"📦 Заберите детали в «Снабжении»"
      : queued?"🛒 Оплатите заказ в корзине"
      : inTransit?"⏳ Ожидайте доставку"
      :"🧰 Заказать недостающие детали";
    let hint=card.querySelector(".house-part-status");
    if(!hint){hint=documentRef.createElement("small");hint.className="house-part-status";button.insertAdjacentElement("afterend",hint);}
    hint.textContent=value>=100?"Этап завершён":allAvailable
      ?"Материалы на складе — нажмите кнопку, чтобы закончить работу."
      :arrived?"Доставка прибыла. Нажмите кнопку ниже, чтобы открыть раздел доставки и забрать детали."
      :queued?"Откройте корзину закупок и оплатите заказ."
      :inTransit?"Материалы оплачены. До прибытия: "+Math.max(0,Math.min(...Object.entries(missing).map(([partId])=>(state.deliveries||[]).filter(item=>item.partId===partId&&item.arrivalDay>state.day).map(item=>item.arrivalDay-state.day)).flat()))+" игровых дн."
      :"Нажмите кнопку, чтобы добавить недостающее в корзину."; 
    let supplyButton=card.querySelector(".house-part-supply-action");
    if(!supplyButton){
      supplyButton=documentRef.createElement("button");
      supplyButton.type="button";
      supplyButton.className="house-part-supply-action";
      supplyButton.dataset.openSupply="true";
      hint.insertAdjacentElement("afterend",supplyButton);
    }
    supplyButton.hidden=value>=100||allAvailable;
    supplyButton.textContent=arrived?"📦 Открыть доставку · Забрать детали":"🧰 Перейти к снабжению";

    let track=card.querySelector(".house-part-progress");
    if(!track){
      track=documentRef.createElement("div");
      track.className="house-part-progress";
      track.setAttribute("role","progressbar");
      track.setAttribute("aria-label","Прогресс: "+id);
      track.setAttribute("aria-valuemin","0");
      track.setAttribute("aria-valuemax","100");
      const fill=documentRef.createElement("span");
      track.append(fill);
      const valueNode=card.querySelector("#housePartValue-"+id);
      valueNode?.insertAdjacentElement("afterend",track);
    }
    track.setAttribute("aria-valuenow",String(value));
    track.querySelector("span").style.width=value+"%";

    const needsAttention=value<100&&allAvailable&&Number(state.money)>=repairCost(config);
    card.dataset.attention=needsAttention?"true":"false";
    if(value>=100){
      let star=card.querySelector(".house-part-complete-star");
      if(!star){
        star=documentRef.createElement("span");
        star.className="house-part-complete-star";
        star.setAttribute("aria-label","Этап завершён");
        star.textContent="★";
        card.append(star);
      }
      if(previous!==null&&previous<100){
        playRepairComplete(card,star);

      }
    }else{
      card.querySelector(".house-part-complete-star")?.remove();
    }
  }
  animateRepairCards(ids.map(id=>$(`[data-house-part-card="${id}"]`)).filter(Boolean));
}

// Если материалов не хватает — в корзину попадает только недостающее.
// Работа и материалы со склада списываются исключительно в момент ремонта.
function queueHomesteadRepair(action) {
  const config=HOMESTEAD_REPAIRS[action];
  if(!config||repairIsComplete(action))return;
  state.parts ??= {};
  state.skills ??= [];
  state.deliveries ??= [];
  state.materialCart ??= {};
  const missing=getRepairMissing(config.parts);
  if(Object.keys(missing).length){
    const added={};
    Object.entries(missing).forEach(([id,qty])=>{
      const amount=Math.max(0,qty-pendingPartQuantity(id));
      if(amount){queuePart(state,id,amount);added[id]=amount;}
    });
    const summary=Object.entries(added).map(([id,qty])=>(PARTS.find(part=>part.id===id)?.name||id)+" × "+qty).join(", ");
    notify(summary
      ? `${config.name}: добавлены недостающие материалы в корзину (${summary}). Работа пока не оплачивается.`
      : `${config.name}: материалы уже заказаны. Дождитесь доставки и заберите их на склад.`);
    render();
    return;
  }
  const cost=repairCost(config);
  if(Number(state.money)<cost){
    notify(`Для работы «${config.name}» нужно ${cost} монет. Материалы не списаны.`);
    return;
  }
  Object.entries(config.parts).forEach(([id,qty])=>{state.parts[id]-=qty;});
  state.money-=cost;
  if(action==="house"){state.house=Math.min(100,state.house+config.progress);earnExperience(config.xp);}
  if(action.startsWith("house_")){
    const part=action.slice(6);state.houseParts??={roof:state.house,walls:state.house,windows:state.house,floor:state.house,heating:state.house};
    state.houseParts[part]=Math.min(100,(Number(state.houseParts[part])||0)+config.progress);
    state.house=Math.round(["roof","walls","windows","floor","heating"].reduce((sum,id)=>sum+Math.max(0,Math.min(100,Number(state.houseParts[id])||0)),0)/5);
    earnExperience(config.xp);
  }
  if(action==="barn"){state.barn=Math.min(100,state.barn+config.progress);earnExperience(config.xp);}
  if(action==="still"){state.still=Math.min(100,state.still+config.progress);earnExperience(config.xp);}
  if(action==="garden"){state.garden=Math.min(100,state.garden+config.progress);}
  if(action==="orchard"){state.orchardRestored=true;state.trees=state.skills.includes("orchard_lore")?5:3;earnExperience(config.xp);}
  if(["house","barn","still","garden","orchard"].includes(action)||action.startsWith("house_")){
    discoverRepairStory(state,action.startsWith("house_")?"house":action,notify);
  }
  notify(`${config.name} выполнен. Работа: ${cost} монет; материалы списаны со склада.`);
  render();
}

// Расчистка огорода: инструменты, доски и крепёж.
$("#repairGarden")?.addEventListener("click", () => {
  queueHomesteadRepair("garden");
});

// Восстановление сада: инструменты, доски и крепёж.
$("#restoreOrchard")?.addEventListener("click", () => {
  if(state.orchardRestored)return;
  queueHomesteadRepair("orchard");
});

// Ремонт дома: доски, гвозди и краска.
$("#repairHouse")?.addEventListener("click", () => {
  if(state.house>=100)return;
  queueHomesteadRepair("house");
});

// Делегируем клики на document: карточки ремонта могут перемещаться
// между панелями при инициализации экономики, поэтому #home не всегда их предок.
documentRef.addEventListener("click", (event) => {
  const button=event.target.closest("[data-house-part]");
  if(!button)return;
  queueHomesteadRepair("house_"+button.dataset.housePart);
});

// Ремонт сарая: доски, гвозди и краска.
$("#repairBarn")?.addEventListener("click", () => {
  if(state.barn>=100)return;
  queueHomesteadRepair("barn");
});

// Ремонт аппарата: металлические заготовки, крепёж и инструменты.
$("#repairStill")?.addEventListener("click", () => {
  if(state.still>=100)return;
  queueHomesteadRepair("still");
});


  return { renderHouseRepairDetails, renderAllRepairButtons };
}
