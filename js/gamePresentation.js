const GROUPS = [
  { title: "Усадьба", icon: "🏡", tabs: ["home", "farm", "orchard", "barn", "construction"] },
  { title: "Торговля", icon: "🧺", tabs: ["market", "economy"] },
  { title: "Производство", icon: "⚗️", tabs: ["productionHub", "productionPlant", "featurePack", "viticulture", "cellar"] },
  { title: "Развитие", icon: "🌱", tabs: ["skills", "researchLab", "processCenter"] },
  { title: "Журнал", icon: "📜", tabs: ["notebook", "milestones", "quests", "orders", "goals"] }
];
const LABELS = {
  home:"Дом",farm:"Огород",orchard:"Сад",barn:"Сарай",
  market:"Рынок",economy:"Снабжение",construction:"Стройка",skills:"Умения",notebook:"Записки",
  productionHub:"Диспетчер",productionPlant:"Цех",featurePack:"Винокурня",
  viticulture:"Винодельня",cellar:"Погреб",researchLab:"Лаборатория",
  processCenter:"Техцентр",milestones:"Достижения",quests:"Задания",orders:"Заказы",goals:"Цели"
};

function arrangeNavigation(nav, cleanups = []) {
  const buttons=[...nav.querySelectorAll(":scope > button[data-tab]")];
  const byId=new Map(buttons.map(button=>[button.dataset.tab,button]));
  const fragment=document.createDocumentFragment();
  for(const info of GROUPS){
    const group=document.createElement("div");
    group.className="nav-group";
    const toggle=document.createElement("button");
    toggle.type="button";
    toggle.className="nav-category-toggle";
    toggle.setAttribute("aria-expanded","false");
    toggle.innerHTML='<span class="nav-category-icon" aria-hidden="true">'+info.icon+'</span><span class="nav-category-label">'+info.title+'</span><span class="nav-category-chevron" aria-hidden="true">⌄</span>';
    const dropdown=document.createElement("div");
    dropdown.className="nav-dropdown";
    dropdown.hidden=true;
    for(const id of info.tabs){
      const button=byId.get(id);
      if(!button)continue;
      button.textContent=LABELS[id]||button.textContent;
      button.classList.add("nav-dropdown-item");
      dropdown.append(button);
      byId.delete(id);
    }
    if(dropdown.children.length){
      group.append(toggle,dropdown);
      fragment.append(group);
      const onToggle=()=>{
        const opening=dropdown.hidden;
        nav.querySelectorAll(".nav-dropdown").forEach(menu=>{menu.hidden=true;menu.previousElementSibling?.setAttribute("aria-expanded","false");});
        dropdown.hidden=!opening;
        toggle.setAttribute("aria-expanded",String(opening));
        if(opening && window.matchMedia("(min-width:561px) and (max-width:900px)").matches){
          const anchor=toggle.getBoundingClientRect();
          const width=Math.min(280,window.innerWidth-24);
          dropdown.style.setProperty("--dropdown-left",Math.max(12,Math.min(anchor.left,window.innerWidth-width-12))+"px");
          dropdown.style.setProperty("--dropdown-top",(anchor.bottom+7)+"px");
        }else if(!opening){
          dropdown.style.removeProperty("--dropdown-left");
          dropdown.style.removeProperty("--dropdown-top");
        }
      };
      toggle.addEventListener("click",onToggle);
      cleanups.push(()=>toggle.removeEventListener("click",onToggle));
    }
  }
  for(const button of byId.values()) fragment.append(button);
  nav.replaceChildren(fragment);
  nav.setAttribute("aria-label","Пять основных разделов хозяйства");
  const closeMenus=()=>{
    nav.querySelectorAll(".nav-dropdown").forEach(menu=>{menu.hidden=true;menu.previousElementSibling?.setAttribute("aria-expanded","false");});
  };
  const onDocumentClick=event=>{if(!nav.contains(event.target))closeMenus();};
  const onNavClick=event=>{if(event.target.closest(".nav-dropdown-item"))closeMenus();};
  document.addEventListener("click",onDocumentClick);
  nav.addEventListener("click",onNavClick);
  cleanups.push(()=>document.removeEventListener("click",onDocumentClick));
  cleanups.push(()=>nav.removeEventListener("click",onNavClick));
}

function openTab(id){
  const button=document.querySelector('[data-tab="'+id+'"]');
  if(button)button.click();
}

function initSceneInteractions(cleanups = []) {
  const scene=document.querySelector("#homestead-scene");
  const targets=[
    ["#scene-house","home"],
    ["#scene-tree","orchard"],
    ["#scene-barn","barn"],
    ["#scene-beds","farm"],
    ["#scene-well","farm"]
  ];
  if(scene) for(const [selector,tab] of targets){
    const node=scene.querySelector(selector);
    if(!node)continue;
    node.classList.add("clickable");
    const onClick=()=>openTab(tab);
    const onKeydown=event=>{
      if(event.key==="Enter"||event.key===" "){event.preventDefault();openTab(tab);}
    };
    node.addEventListener("click",onClick);
    node.addEventListener("keydown",onKeydown);
    cleanups.push(()=>{node.removeEventListener("click",onClick);node.removeEventListener("keydown",onKeydown);});
    node.setAttribute("role","button");
    node.setAttribute("tabindex","0");
  }
  const phrases=[
    "Хозяйство под присмотром! Тыква одобряет.",
    "Не стой столбом — урожай сам себя не соберёт.",
    "Кажется, в сарае опять что-то подозрительно булькает.",
    "Усадьба хорошеет. Или мне просто солнце в глаза."
  ];
  const mascot=document.querySelector("#pumpkinMascot");
  const bubble=document.querySelector("#pumpkinSay");
  let phrase=0;
  const speak=()=>{
    if(bubble){phrase=(phrase+1)%phrases.length;bubble.textContent=phrases[phrase];}
  };
  const onMascotKeydown=event=>{
    if(event.key==="Enter"||event.key===" "){event.preventDefault();speak();}
  };
  mascot?.addEventListener("click",speak);
  mascot?.addEventListener("keydown",onMascotKeydown);
  cleanups.push(()=>{mascot?.removeEventListener("click",speak);mascot?.removeEventListener("keydown",onMascotKeydown);});
  const scenePumpkin=scene?.querySelector("#scene-pumpkin");
  scenePumpkin?.addEventListener("click",speak);
  cleanups.push(()=>scenePumpkin?.removeEventListener("click",speak));
}

export function initGamePresentation(){
  const cleanups=[];
  const nav=document.querySelector(".navigation");
  if(nav)arrangeNavigation(nav,cleanups);
  const side=document.querySelector(".prototype-side");
  const onSideClick=event=>{
    const button=event.target.closest("button[data-tab]");
    if(button)openTab(button.dataset.tab);
  };
  side?.addEventListener("click",onSideClick);
  cleanups.push(()=>side?.removeEventListener("click",onSideClick));
  const objective=document.querySelector(".prototype-task");
  const homeHeading=document.querySelector("#home .home-heading");
  if(objective&&homeHeading){
    objective.classList.add("home-objective");
    homeHeading.after(objective);
  }
  initSceneInteractions(cleanups);
  const bottomWarehouse=document.querySelector("#bottomWarehouse");
  const onWarehouseClick=()=>{
    const warehouse=document.querySelector(".warehouse-panel");
    if(warehouse){
      const opening=!warehouse.open;
      warehouse.open=opening;
      if(opening){
        document.querySelector("#sharedPurchaseCart")?.classList.remove("is-open");
        document.querySelector(".cart-overlay-scrim")?.classList.remove("is-visible");
        document.querySelector("#cartToggle")?.setAttribute("aria-expanded","false");
      }
      warehouse.scrollIntoView({block:"nearest",behavior:"smooth"});
    }
  };
  bottomWarehouse?.addEventListener("click",onWarehouseClick);
  cleanups.push(()=>bottomWarehouse?.removeEventListener("click",onWarehouseClick));
  const bottomMarket=document.querySelector("#bottomMarket");
  const onMarketClick=()=>openTab("market");
  bottomMarket?.addEventListener("click",onMarketClick);
  cleanups.push(()=>bottomMarket?.removeEventListener("click",onMarketClick));
  let destroyed=false;
  return ()=>{
    if(destroyed)return;
    destroyed=true;
    for(const cleanup of cleanups.splice(0).reverse())cleanup();
  };
}
