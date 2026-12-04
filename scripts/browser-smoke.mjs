import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const mime={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".webp":"image/webp",".svg":"image/svg+xml",".json":"application/json; charset=utf-8"};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
    const target=path.resolve(root,"."+(pathname==="/"?"/index.html":pathname));
    assert.ok(target.startsWith(root+path.sep),"Invalid static path");
    await stat(target);
    res.writeHead(200,{"content-type":mime[path.extname(target)]||"application/octet-stream"});
    res.end(await readFile(target));
  }catch{res.writeHead(404);res.end("Not found");}
});
await new Promise(resolve=>server.listen(4173,"127.0.0.1",resolve));
let browser;
try{
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  async function clickNavTab(id) {
    const button=page.locator(`.navigation [data-tab="${id}"]`).first();
    const group=button.locator("xpath=ancestor::*[contains(concat(' ', normalize-space(@class), ' '), ' nav-group ')]");
    const toggle=group.locator(".nav-category-toggle");
    if(await toggle.count()){
      if(await toggle.getAttribute("aria-expanded")!=="true") await toggle.click();
    }
    await button.click();
  }
  await page.addInitScript(() => {
    window.__farmVisibilityEvents = [];
    const NativeObserver = window.IntersectionObserver;
    window.IntersectionObserver = class extends NativeObserver {
      constructor(callback, options) {
        super(entries => {
          for (const entry of entries) {
            if (entry.target.classList?.contains("farm-yard-animal")) {
              window.__farmVisibilityEvents.push({ clip: entry.target.dataset.animationClip, visible: entry.isIntersecting && entry.intersectionRatio > 0 });
            }
          }
          callback(entries, this);
        }, options);
      }
    };
  });
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")errors.push(message.text());});
  await page.goto("http://127.0.0.1:4173/",{waitUntil:"networkidle",timeout:45000});
  assert.match(await page.title(),/Самогон/);
  assert.ok(await page.locator("#intro").isVisible(),"Title screen must remain visible until player continues");
  assert.match(await page.locator("#intro").innerText(),/После череды неудач/,"Opening story text is missing");
  await page.locator("#startGame").click();
  await page.locator("#homestead-scene").waitFor({state:"hidden"});
  assert.deepEqual(errors,[],"Browser errors occurred during initial game render: "+errors.join(" | "));
  assert.ok(await page.locator(".game-footer-dock").isVisible(),"Bottom HUD dock is missing");
  const dock=await page.locator(".game-footer-dock").boundingBox();
  assert.ok(dock.y+dock.height>=950,"Pumpkin and event log are not anchored to the bottom of the viewport");
  assert.ok(await page.locator(".event-console").isVisible(),"Event log launcher is missing from the bottom dock");
  assert.equal(await page.locator("#eventConsole").evaluate(el=>el.open),true,"Event history should be expanded in the bottom dock");
  await page.locator("#eventConsole > summary").click();
  assert.equal(await page.locator("#eventConsole").evaluate(el=>el.open),false,"Event log summary did not collapse the event history");
  await page.locator("#eventConsole > summary").click();
  assert.ok(await page.locator(".xp-panel").boundingBox().then(box=>box.height<45),"XP display is not compact");
  assert.equal(await page.locator("#homestead-scene").count(),0,"Legacy full-screen SVG scene should remain removed");
  const houseArt=page.locator("#houseArt");
  await houseArt.waitFor({state:"visible"});
  assert.ok(await houseArt.evaluate(img=>img.complete&&img.naturalWidth>0),"PNG homestead house asset failed to load");
  assert.ok(await page.locator("#home .homestead-scene").isVisible(),"Home section scene container is hidden");
  assert.equal(await page.locator("#home .homestead-scene").evaluate(el=>getComputedStyle(el).backgroundImage),"none","Home scene must not use a stretched raster background");
  assert.equal(await page.locator(".pumpkin-mascot").count(),1,"There must be exactly one interactive pumpkin mascot");
  assert.equal(await page.locator("#scene-pumpkin").isVisible(),false,"Decorative duplicate pumpkin should be hidden");
  const pumpkin=page.locator(".pumpkin-mascot img");
  await pumpkin.waitFor({state:"visible"});
  const imageLoaded=await pumpkin.evaluate(img=>img.complete&&img.naturalWidth>0);
  assert.ok(imageLoaded,"Squash.png pumpkin asset failed to load");
  assert.ok(await page.locator(".navigation button[data-tab]").count()>=10,"Top navigation did not include dynamic game sections");
  assert.equal(await page.locator(".prototype-side").count(),1,"Legacy side panel markup should remain available for compatibility");
  assert.equal(await page.locator(".prototype-side").isVisible(),false,"Legacy side panel should be hidden after consolidation into the main navigation");
  const navigationText=await page.locator(".navigation").textContent();
  for(const label of ["Достижения","Задания","Цели"]) assert.ok(navigationText.includes(label),`Journal shortcut ${label} is missing from grouped navigation`);
  const groupTitles=await page.locator(".navigation .nav-category-label").allTextContents();
  for(const group of ["Усадьба","Торговля","Производство","Развитие","Журнал"]) assert.ok(groupTitles.includes(group),`Navigation group ${group} is missing`);
  assert.ok(await page.locator(".player-profile").isVisible(),"Player avatar/profile HUD is missing");
  assert.equal(await page.locator(".prototype-task").count(),0,"The floating homestead task card should stay removed");
  assert.equal(await page.locator("#storyQuestList .story-quest").count(),6,"The quest journal should render all six stages without the floating task card");
  assert.ok(await page.locator(".player-profile #xpBar").count()===1,"XP progress must be shown inside player profile");
  assert.equal(await page.locator("#wellDevelopmentAction").count(),1,"Well development task markup is missing");
  assert.ok(await page.locator("#advanceDayShortcut").isVisible(),"Visible day-advance control is missing");
  const wellText=(await page.locator("#wellDevelopmentStatus").innerText())+" "+(await page.locator("#wellDevelopmentDetails").innerText());
  assert.match(wellText,/пиломатериалы|инструмент|Водоснабжение полностью/i,"Well development status or requirements are not displayed");
  await clickNavTab("productionHub");
  assert.equal(await page.locator("#productionHub").evaluate(el=>el.classList.contains("hidden")),false,"Production shortcut did not open the production dispatcher");
  assert.ok(await page.locator("#productionHub").innerText().then(text=>text.includes("Главное дело — самогоноварение")),"Production dispatcher did not render");
  await clickNavTab("home");
  const cartToggle=page.locator("#cartToggle");
  await cartToggle.waitFor({state:"visible"});
  assert.ok(await cartToggle.locator("img").evaluate(img=>img.complete&&img.naturalWidth>0),"Cart illustration failed to load");
  await cartToggle.click();
  assert.ok(await page.locator("#sharedPurchaseCart").evaluate(el=>el.classList.contains("is-open")),"Cart launcher did not open the cart");
  assert.ok(await page.locator(".cart-overlay-scrim").evaluate(el=>el.classList.contains("is-visible")),"Cart backdrop did not appear");
  assert.ok(await page.locator("#sharedPurchaseCart .cart-panel-close").isVisible(),"Cart close control is missing");
  await page.locator("#sharedPurchaseCart .cart-panel-close").click();
  assert.ok(!(await page.locator("#sharedPurchaseCart").evaluate(el=>el.classList.contains("is-open"))),"Close button did not close the cart");
  await cartToggle.click();
  await page.locator(".cart-overlay-scrim").click({position:{x:10,y:10}});
  assert.ok(!(await page.locator("#sharedPurchaseCart").evaluate(el=>el.classList.contains("is-open"))),"Backdrop did not dismiss the cart");
  await cartToggle.click();
  await page.keyboard.press("Escape");
  assert.ok(!(await page.locator("#sharedPurchaseCart").evaluate(el=>el.classList.contains("is-open"))),"Escape did not dismiss the cart");
  await cartToggle.click();
  await page.locator("#bottomWarehouse").click();
  assert.ok(!(await page.locator("#sharedPurchaseCart").evaluate(el=>el.classList.contains("is-open"))),"Opening the warehouse should close the cart");
  assert.equal(await page.locator(".warehouse-panel").evaluate(el=>el.open),true,"Warehouse shortcut did not open the warehouse");
  await page.locator("#bottomWarehouse").click();

  // Repair lifecycle: order missing materials, wait for their delivery, collect, then pay labor and repair.
  await page.locator("#devToggle").click();
  await page.locator('#devForm [name="money"]').fill("1000");
  await page.locator("#devForm .dev-apply").click();

  async function repairThroughDelivery(tabId, buttonSelector, partIds, progressSelector, laborCost, completeLabel) {
    await clickNavTab(tabId);
    const progress=page.locator(progressSelector);
    const beforeProgress=await progress.textContent();
    const beforeMoney=Number((await page.locator("#money").innerText()).replace(/[^0-9-]/g,""));
    await page.locator(buttonSelector).click();
    assert.match(await page.locator("#materialCart").innerText(),/Пиломатериалы|Металлические заготовки|Крепёж|Инструмент/i,"Repair materials were not added to the cart");
    assert.equal(Number((await page.locator("#money").innerText()).replace(/[^0-9-]/g,"")),beforeMoney,"Labor must not be charged when materials are merely ordered");
    assert.equal(await progress.textContent(),beforeProgress,"Repair must not happen when the order is added");
    if(!await page.locator("#sharedPurchaseCart").evaluate(el=>el.classList.contains("is-open"))) await cartToggle.click();
    await page.locator("#materialCart [data-economy-action='pay']").click();
    assert.equal(await progress.textContent(),beforeProgress,"Paying for materials must not perform the repair");
    assert.match(await page.locator("#notifications").textContent(),/доставк/i,"Cart payment did not start a delivery");
    const deliveryDays={timber:1,fasteners:1,paint:1,metal:2,tools:2};
    const maxDeliveryDays=partIds.reduce((max,id)=>Math.max(max,deliveryDays[id]||1),0);
    for(let day=0;day<maxDeliveryDays;day++) await page.locator("#advanceDayShortcut").click();
    await clickNavTab("economy");
    for(const id of partIds){
      const collect=page.locator(`#partsDeliveries [data-economy-action="collectAll:${id}"]`);
      if(await collect.count()) await collect.click();
    }
    await clickNavTab(tabId);
    const moneyBeforeWork=Number((await page.locator("#money").innerText()).replace(/[^0-9-]/g,""));
    await page.locator(buttonSelector).click({force:true});
    assert.notEqual(await progress.textContent(),beforeProgress,"Repair must take effect only after materials are on the warehouse");
    assert.equal(Number((await page.locator("#money").innerText()).replace(/[^0-9-]/g,"")),moneyBeforeWork-laborCost,"Labor must be charged at the moment of repair");
    if(completeLabel) assert.match(await page.locator(buttonSelector).innerText(),new RegExp(completeLabel));
  }

  await repairThroughDelivery("home",'#housePartsGrid [data-house-part="roof"]',["timber","fasteners","paint"],"#housePartValue-roof",30);
  await repairThroughDelivery("construction","#repairGarden",["timber","fasteners"],"#gardenValue",20);


  // Scene hotspots use the existing game's tab controller.
  await clickNavTab("farm");
  await page.waitForFunction(() => window.__farmVisibilityEvents.some(event => event.visible));
  assert.equal(await page.locator("#farm").evaluate(el=>el.classList.contains("hidden")),false,"Garden navigation did not open the farm tab");
  assert.equal(await page.locator("#farm .farm-scene").isVisible(),false,"Legacy illustrated garden scene should remain hidden after the plot-sprite redesign");
  const farmSprites=await page.locator(".farm-plot img, .farm-yard-animal").evaluateAll(nodes=>nodes.every(node=>node.tagName==="CANVAS"?node.width>0:node.complete&&node.naturalWidth>0));
  assert.ok(farmSprites,"Imported farm PNG sprites failed to load");
  const farmImageHints=await page.locator(".farm-plot img").evaluateAll(images=>images.every(image=>image.getAttribute("decoding")==="async"));
  assert.ok(farmImageHints,"Farm plot sprites must decode asynchronously");
  assert.equal(await page.locator(".farm-plot img[src='']").count(),0,"Empty farm slots must not request the current document as an image");
  const firstPlot=page.locator(".farm-plot").first();
  assert.equal(await firstPlot.getAttribute("data-stage"),"needs_water","Saved farm plot stage was not rendered");
  assert.equal(await page.locator("#farm .farm-yard-animal").count(),1,"Only the pig should remain on the garden screen");
  assert.equal(await page.locator("#farm .farm-yard-animal").getAttribute("aria-label"),"Свинья","The garden animal must be the pig");
  const animalsAnimated=await page.locator(".farm-yard-animal").evaluateAll(els=>els.every(el=>getComputedStyle(el).animationName==="farm-animal-idle"));
  assert.ok(animalsAnimated,"One or more farm animals are not animated");
  await firstPlot.click();
  assert.equal(await firstPlot.getAttribute("data-stage"),"needs_weed","Watering did not advance the crop stage");
  await page.waitForTimeout(10100);
  await firstPlot.click();
  assert.equal(await firstPlot.getAttribute("data-stage"),"needs_fertilize","Weeding did not advance the crop stage");
  await page.waitForTimeout(10100);
  await firstPlot.click();
  assert.equal(await firstPlot.getAttribute("data-stage"),"ready","Fertilizing did not ripen the crop");
  assert.equal(await firstPlot.locator(".farm-plot-action").getAttribute("src"),"assets/images/farm/need_take.png","Ripe plot does not show the harvest marker");
  await page.waitForTimeout(10100);
  await firstPlot.click();
  assert.equal(await firstPlot.getAttribute("data-stage"),"empty","Harvest did not clear the individual plot");
  await page.waitForTimeout(10100);
  await firstPlot.click();
  assert.equal(await page.locator("#farmSeedPicker").isVisible(),true,"Empty plot must open the crop selector");
  await page.locator("#farmSeedPicker [data-seed=\"carrot\"]").click();
  assert.equal(await firstPlot.getAttribute("data-stage"),"needs_water","Planting should start the watering stage");
  assert.equal(await firstPlot.locator(".farm-plot-crop").getAttribute("src"),"assets/images/farm/crops/carrot.png","The planted crop PNG must match the selected carrot");
  await clickNavTab("home");
  await page.waitForFunction(() => window.__farmVisibilityEvents.some(event => event.clip === "pig_full_front" && !event.visible));
  assert.equal(await page.locator("#home .location-animals .farm-yard-animal").count(),0,"Home screen should not render animals outside its current scene design");
  const homeDock=await page.locator(".game-footer-dock").boundingBox();
  assert.ok(homeDock.y+homeDock.height>=950,"Bottom dock moved away from the bottom on home");
  await clickNavTab("orchard");
  assert.equal(await page.locator("#orchard .location-animals .farm-yard-animal").count(),2,"Birds should be moved to the orchard screen");
  const orchardDock=await page.locator(".game-footer-dock").boundingBox();
  assert.ok(orchardDock.y+orchardDock.height>=950,"Bottom dock moved away from the bottom on orchard");
  await clickNavTab("barn");
  assert.equal(await page.locator("#barn .location-animals .farm-yard-animal").count(),2,"Sheep and the second pig should be moved to the barn screen");
  const barnDock=await page.locator(".game-footer-dock").boundingBox();
  assert.ok(barnDock.y+barnDock.height>=950,"Bottom dock moved away from the bottom on barn");
  for(const tabId of ["skills","goals","notebook"]){
    await clickNavTab(tabId);
    assert.equal(await page.locator("#"+tabId).evaluate(el=>el.classList.contains("hidden")),false,tabId+" screen did not open");
    const screenDock=await page.locator(".game-footer-dock").boundingBox();
    assert.ok(screenDock.y+screenDock.height>=950,"Bottom dock moved away from the bottom on "+tabId);
  }
  const marketCardCount=await page.locator("#marketItems [data-market-item]").count();
  assert.ok(marketCardCount>0,"Market products were not rendered");
  await page.locator("#marketItems [data-market-item]").first().evaluate(card=>{window.__marketCardBeforeUpdate=card;});
  const grishkaTrust=page.locator(".relationship-grishka .relationship-value");
  const trustBefore=Number((await grishkaTrust.textContent()).match(/-?\d+/)?.[0]);
  await page.locator(".relationship-grishka [data-relationship-action='talk']").click();
  assert.match(await grishkaTrust.textContent(),new RegExp("Доверие: "+Math.min(100,trustBefore+3)+"/100"),"Talking to Grishka did not increase relationship trust");
  await page.locator(".relationship-grishka [data-relationship-action='talk']").click();
  assert.match(await grishkaTrust.textContent(),new RegExp("Доверие: "+Math.min(100,trustBefore+3)+"/100"),"Daily conversation limit was not enforced");
  assert.equal(await page.locator("#marketItems [data-market-item]").first().evaluate(card=>card===window.__marketCardBeforeUpdate),true,"Market cards should be reused instead of rebuilt after state updates");
  await clickNavTab("estateMap");
  assert.equal(await page.locator("#estateMap").evaluate(el=>el.classList.contains("hidden")),false,"Estate map tab did not open");
  assert.equal(await page.locator("#estateMap .estate-map-place").count(),6,"Estate map should show six destinations");
  assert.match(await page.locator('[data-map-status="home"]').textContent(),/Состояние дома:/,"Estate map did not render live house status");
  await page.locator("#estateMap [data-tab='orchard']").click();
  assert.equal(await page.locator("#orchard").evaluate(el=>el.classList.contains("hidden")),false,"Estate map orchard shortcut did not navigate");
  await clickNavTab("estateMap");
  await page.locator("#estateMap [data-map-target='#wellDevelopmentAction']").click();
  await page.waitForTimeout(450);
  assert.equal(await page.locator("#home").evaluate(el=>el.classList.contains("hidden")),false,"Estate map well shortcut did not open the home development section");
  assert.ok(await page.locator("#wellDevelopmentAction").evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.top<innerHeight;}),"Estate map well shortcut did not scroll to the well controls");
  await clickNavTab("market");
  assert.equal(await page.locator("#market").evaluate(el=>el.classList.contains("hidden")),false,"Top navigation did not open market");
  await page.locator("#bottomWarehouse").click();
  assert.equal(await page.locator(".warehouse-panel").getAttribute("open"),"","Bottom warehouse control did not expand storage");

  await page.locator("#editPlayerProfile").click();
  assert.equal(await page.locator("#playerProfileDialog").isVisible(),true,"Player profile editor did not open");
  await page.locator("#playerNameInput").fill("Тестовый хозяин");
  await page.locator(".profile-avatar-options label").nth(2).click();
  await page.locator("#playerProfileForm button[type='submit']").click();
  assert.equal(await page.locator("#playerNickname").textContent(),"Тестовый хозяин","Player nickname was not updated");
  assert.equal(await page.locator("#playerAvatar").textContent(),"🧑‍🌾","Player avatar was not updated");
  await page.reload();
  await page.waitForSelector("#game:not(.hidden)");
  assert.equal(await page.locator("#playerNickname").textContent(),"Тестовый хозяин","Player nickname was not persisted");
  assert.equal(await page.locator("#playerAvatar").textContent(),"🧑‍🌾","Player avatar was not persisted");

  const bubble=page.locator("#pumpkinSay");
  const before=await bubble.textContent();
  await page.locator("#pumpkinMascot").click();
  assert.notEqual(await bubble.textContent(),before,"Pumpkin mascot click did not update its speech bubble");

  await clickNavTab("home");
  const desktopContentWidth=await page.locator("#home").evaluate(el=>el.getBoundingClientRect().width);
  assert.ok(desktopContentWidth>700,"Main content did not expand after removing permanent side panels");
  await page.setViewportSize({width:390,height:844});
  await page.waitForTimeout(200);
  assert.ok(await page.locator("#home .homestead-scene").isVisible(),"PNG homestead scene disappeared on mobile viewport");
  async function collectMobileNavTargets(){
    await page.evaluate(()=>window.scrollTo({top:0,left:0,behavior:"instant"}));
    const targets=[];
    const toggles=page.locator(".navigation .nav-category-toggle");
    for(let i=0;i<await toggles.count();i++){
      const toggle=toggles.nth(i);
      const nav=page.locator(".navigation");
      await nav.evaluate((container,node)=>{
        const containerRect=container.getBoundingClientRect();
        const nodeRect=node.getBoundingClientRect();
        container.scrollLeft+=nodeRect.left-containerRect.left-(container.clientWidth-nodeRect.width)/2;
      },await toggle.elementHandle());
      await page.waitForTimeout(30);
      const toggleHeight=await toggle.evaluate(node=>node.getBoundingClientRect().height);
      assert.ok(toggleHeight>=44,"Mobile navigation category must provide at least 44px touch target");
      if(await toggle.getAttribute("aria-expanded")!=="true") await toggle.evaluate(node=>node.click());
      const items=await toggle.evaluate(node=>[...node.nextElementSibling.querySelectorAll("button[data-tab]")].map(button=>({label:button.textContent.trim(),height:button.getBoundingClientRect().height})));
      targets.push(...items);
    }
    return targets;
  }
  const mobileNavTargets=await collectMobileNavTargets();
  assert.ok(mobileNavTargets.length>0&&mobileNavTargets.every(target=>target.height>=44), "Mobile navigation buttons must provide at least 44px touch targets: "+JSON.stringify(mobileNavTargets));
  const mobileActionTargets=await page.locator("#editPlayerProfile:visible, .relationship-action:visible").evaluateAll(buttons=>buttons.map(button=>({label:button.textContent.trim(),height:button.getBoundingClientRect().height})));
  assert.ok(mobileActionTargets.length>0&&mobileActionTargets.every(target=>target.height>=44), "Visible mobile secondary actions must provide at least 44px touch targets: "+JSON.stringify(mobileActionTargets));
  const widths=await page.evaluate(()=>({body:document.body.scrollWidth,viewport:innerWidth}));
  assert.ok(widths.body<=widths.viewport+2,"Horizontal page overflow on mobile");
  await page.setViewportSize({width:320,height:740});
  await page.waitForTimeout(150);
  const narrowWidths=await page.evaluate(()=>({body:document.body.scrollWidth,viewport:innerWidth}));
  assert.ok(narrowWidths.body<=narrowWidths.viewport+2,"Horizontal page overflow on narrow mobile viewport");
  const narrowNavTargets=await collectMobileNavTargets();
  assert.ok(narrowNavTargets.length>0&&narrowNavTargets.every(target=>target.height>=44), "Navigation touch targets shrank below 44px at 320px viewport: "+JSON.stringify(narrowNavTargets));
  await page.setViewportSize({width:768,height:900});
  await page.waitForTimeout(150);
  const tabletWidths=await page.evaluate(()=>{
    const offenders=[...document.querySelectorAll("body *")].map(element=>{
      const rect=element.getBoundingClientRect();
      return {tag:element.tagName,id:element.id,className:typeof element.className==="string"?element.className:"",left:Math.round(rect.left),right:Math.round(rect.right),width:Math.round(rect.width)};
    }).filter(item=>item.right>innerWidth+2||item.left< -2).sort((a,b)=>b.right-a.right).slice(0,12);
    return {body:document.body.scrollWidth,viewport:innerWidth,offenders};
  });
  assert.ok(tabletWidths.body<=tabletWidths.viewport+2,"Horizontal page overflow on tablet viewport: "+JSON.stringify(tabletWidths));
  assert.deepEqual(errors,[],"Browser console/page errors detected");
  console.log("Browser smoke passed: Prototype screen, PNG homestead scene, pumpkin/cart images, cart launcher/payment, house and garden repair delivery, scene hotspot, navigation, warehouse control, pumpkin interaction, mobile viewport; no browser errors.");
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
