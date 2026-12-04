import { bindManagedListener } from "./eventBindings.js";
const MAX_RELATION = 100;

function storyFor(state) {
  state.story ??= { unlocked: [] };
  state.story.grishkaRelation = Math.max(-100, Math.min(MAX_RELATION, Number(state.story.grishkaRelation) || 0));
  state.story.petrovichRelation = Math.max(-100, Math.min(MAX_RELATION, Number(state.story.petrovichRelation) || 0));
  state.story.relationshipRewards ??= [];
  return state.story;
}

function addRelationReward(state, person, before, after, notify) {
  const story = storyFor(state);
  const rewards = person === "grishka"
    ? [{ level:25, id:"grishka-25", apply:()=>{ state.money=(Number(state.money)||0)+10; }, label:"+10 монет" },
       { level:50, id:"grishka-50", apply:()=>{ state.parts ??={}; state.parts.tools=(Number(state.parts.tools)||0)+1; }, label:"+1 инструмент" }]
    : [{ level:25, id:"petrovich-25", apply:()=>{ state.parts ??={}; state.parts.fasteners=(Number(state.parts.fasteners)||0)+2; }, label:"+2 крепежа" },
       { level:50, id:"petrovich-50", apply:()=>{ state.parts ??={}; state.parts.timber=(Number(state.parts.timber)||0)+2; }, label:"+2 древесины" }];
  for (const reward of rewards) {
    if (before < reward.level && after >= reward.level && !story.relationshipRewards.includes(reward.id)) {
      reward.apply();
      story.relationshipRewards.push(reward.id);
      notify(`🎁 Доверие с ${person==="grishka"?"Гришкой":"Петровичем"} достигло ${reward.level}! Награда: ${reward.label}.`);
    }
  }
}

function relationLabel(value) {
  return value >= 50 ? "Настоящий друг" : value >= 25 ? "Хорошие знакомые" : value <= -25 ? "Есть напряжение" : "Пока присматривается";
}

function make(tag, className, text) {
  const node=document.createElement(tag);
  if(className) node.className=className;
  if(text!==undefined) node.textContent=text;
  return node;
}

export function renderRelationships(state) {
  const root=document.querySelector("#relationshipsPanel");
  if(!root) return;
  const story=storyFor(state);
  root.replaceChildren();
  const people=[
    {id:"grishka",name:"Гришка",role:"Сосед и советчик",icon:"🧢",value:story.grishkaRelation,action:"talk",label:"Поговорить",hint:"Разговор помогает лучше понимать деревенские дела"},
    {id:"petrovich",name:"Петрович",role:"Мастер на все руки (по его словам)",icon:"🧔",value:story.petrovichRelation,action:"gift",label:"Угостить яблоком",hint:"Нужно 1 яблоко · отношения растут быстрее"}
  ];
  for(const person of people){
    const card=make("article","relationship-card relationship-"+person.id);
    const portrait=make("div","relationship-portrait",person.icon);
    portrait.setAttribute("aria-hidden","true");
    const content=make("div","relationship-copy");
    const heading=make("div","relationship-heading");
    heading.append(make("h3","",person.name),make("span","relationship-role",person.role));
    const status=make("p","relationship-status",relationLabel(person.value));
    const meter=make("div","relationship-meter");
    const fill=make("span","");
    fill.style.width=Math.max(0,Math.min(100,person.value))+"%";
    meter.append(fill);
    const value=make("small","relationship-value",`Доверие: ${person.value}/100`);
    const hint=make("p","relationship-hint",person.hint);
    const button=make("button","relationship-action",person.label);
    button.type="button";
    button.dataset.relationshipAction=person.action;
    button.disabled=person.action==="gift"&&(Number(state.inventory?.apple)||0)<1;
    content.append(heading,status,meter,value,hint,button);
    card.append(portrait,content);
    root.append(card);
  }
  const note=make("p","relationship-note","Общение доступно раз в игровой день. На отметках 25 и 50 доверия открываются небольшие подарки.");
  root.append(note);
}

export function initRelationships(state,{notify=()=>{},render=()=>{},earnExperience=()=>{}}={}) {
  const root=document.querySelector("#relationshipsPanel");
  if(!root||root.dataset.bound==="true") return;
  root.dataset.bound="true";
  storyFor(state);
  bindManagedListener(root,"click",event=>{
    const button=event.target.closest("[data-relationship-action]");
    if(!button) return;
    const story=storyFor(state);
    const day=Math.max(1,Number(state.day)||1);
    const action=button.dataset.relationshipAction;
    if(action==="talk"){
      if(Number(story.grishkaTalkDay)===day){notify("С Гришкой вы уже сегодня поговорили. Загляни к нему завтра.");return;}
      story.grishkaTalkDay=day;
      const before=story.grishkaRelation;
      story.grishkaRelation=Math.min(MAX_RELATION,before+3);
      addRelationReward(state,"grishka",before,story.grishkaRelation,notify);
      earnExperience(2);
      notify("🧢 Гришка поделился деревенской новостью. Доверие +3.");
    } else if(action==="gift"){
      if(Number(story.petrovichGiftDay)===day){notify("Петрович уже получил от тебя угощение сегодня.");return;}
      if((Number(state.inventory?.apple)||0)<1){notify("Для угощения нужно одно яблоко. Сначала собери урожай в саду.");return;}
      state.inventory.apple=Math.max(0,Number(state.inventory.apple)-1);
      story.petrovichGiftDay=day;
      const before=story.petrovichRelation;
      story.petrovichRelation=Math.min(MAX_RELATION,before+5);
      addRelationReward(state,"petrovich",before,story.petrovichRelation,notify);
      notify("🍎 Петрович принял яблоко и даже на минуту перестал спорить. Доверие +5.");
    }
    render();
  }, "relationships");
}
