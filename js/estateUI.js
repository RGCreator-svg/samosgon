const $ = selector => document.querySelector(selector);

function renderGuardDog(state){
  const post=$("#guardDogPost"),button=$("#guardDogAction"),status=$("#guardDogStatus");
  const requirements=$("#guardDogRequirements"),materials=$("#guardDogMaterials");
  if(post)post.dataset.active=state.guardDog?"true":"false";
  if(button){button.disabled=Boolean(state.guardDog);button.textContent=state.guardDog?"✓ Будка построена · Барс охраняет дом":"🐕 Построить будку и нанять собаку · 120 монет";}
  if(status)status.textContent=state.guardDog?"Барс на посту! Ночью он сторожит двор и отгоняет мышей от запасов.":"Участок пока без охраны. Собака будет отгонять мышей от запасов.";
  if(requirements)requirements.hidden=Boolean(state.guardDog);
  if(materials)materials.hidden=Boolean(state.guardDog);
}

function renderEstateMap(state) {
  const setStatus = (key, value, needsAttention = false) => {
    const node = document.querySelector(`[data-map-status="${key}"]`);
    if (!node) return;
    node.textContent = value;
    node.closest(".estate-map-place")?.classList.toggle("needs-attention", needsAttention);
  };
  const house = Math.max(0, Math.min(100, Number(state.house) || 0));
  const garden = Math.max(0, Math.min(100, Number(state.garden) || 0));
  const barn = Math.max(0, Math.min(100, Number(state.barn) || 0));
  const water = Math.max(0, Number(state.waterSystem?.level) || 0);
  const orchardReady = Boolean(state.orchardRestored) && Number(state.trees) > 0;
  setStatus("home", `Состояние дома: ${Math.round(house)}%`, house < 100);
  setStatus("farm", `Готовность огорода: ${Math.round(garden)}%`, garden < 60);
  setStatus("orchard", orchardReady ? `Сад восстановлен · деревьев: ${Number(state.trees) || 0}` : "Сад ещё ждёт восстановления", !orchardReady);
  setStatus("barn", `Состояние сарая: ${Math.round(barn)}%`, barn < 100);
  setStatus("well", water > 0 ? `Уровень водоснабжения: ${water}` : "Колодец ещё не построен", water === 0);
}

function renderPlayerProfile(state) {
  const name = $("#playerNickname");
  const avatar = $("#playerAvatar");
  if (name) name.textContent = state.playerName || "Дядя Ваня";
  if (avatar) avatar.textContent = state.playerAvatar || "👨‍🌾";
}

export function renderEstateUI(state) {
  renderPlayerProfile(state);
  renderEstateMap(state);
  renderGuardDog(state);
}
