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
    const group=page.locator(`.navigation .nav-group:has([data-tab="${id}"])`);
    const toggle=group.locator(".nav-category-toggle");
    if(await toggle.getAttribute("aria-expanded")!=="true") await toggle.click();
    await group.locator(`[data-tab="${id}"]`).click();
  }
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
    const tabDebug=await page.locator(`#${tabId}`).evaluate((tab,selector)=>{const button=document.querySelector(selector);const rect=button?.getBoundingClientRect();const tabRect=tab.getBoundingClientRect();const parent=tab.parentElement;const parentRect=parent?.getBoundingClientRect();return {tabClass:tab.className,tabDisplay:getComputedStyle(tab).display,tabVisibility:getComputedStyle(tab).visibility,tabRect:{x:tabRect.x,y:tabRect.y,width:tabRect.width,height:tabRect.height},tabOffsetHeight:tab.offsetHeight,tabScrollHeight:tab.scrollHeight,parentClass:parent?.className,parentDisplay:parent?getComputedStyle(parent).display:null,parentRect:parentRect?{x:parentRect.x,y:parentRect.y,width:parentRect.width,height:parentRect.height}:null,buttonDisplay:button?getComputedStyle(button).display:null,buttonVisibility:button?getComputedStyle(button).visibility:null,buttonPosition:button?getComputedStyle(button).position:null,buttonWidth:button?getComputedStyle(button).width:null,buttonHeight:button?getComputedStyle(button).height:null,buttonTransform:button?getComputedStyle(button).transform:null,buttonOpacity:button?getComputedStyle(button).opacity:null,buttonDisabled:button?.disabled,buttonText:button?.textContent,buttonFontSize:button?getComputedStyle(button).fontSize:null,buttonPadding:button?getComputedStyle(button).padding:null,buttonParentTag:button?.parentElement?.tagName,buttonParentId:button?.parentElement?.id,buttonParentClass:button?.parentElement?.className,buttonParentDisplay:button?getComputedStyle(button.parentElement).display:null,buttonParentRect:(()=>{const r=button?.parentElement?.getBoundingClientRect();return r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;})(),buttonRect:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,harvestRect:(()=>{const el=document.querySelector("#harvestVegetables");const r=el?.getBoundingClientRect();return r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;})()};},buttonSelector);
    console.log("REPAIR_TAB_DEBUG",tabId,JSON.stringify(tabDebug));
    const progress=page.locator(progressSelector);
    const beforeProgress=await progress.innerText();
    const beforeMoney=Number((await page.locator("#money").innerText()).replace(/[^0-9-]/g,""));
    await page.locator(buttonSelector).click();
    assert.match(await page.locator("#materialCart").innerText(),/Пиломатериалы|Металлические заготовки|Крепёж|Инструмент/i,"Repair materials were not added to the cart");
    assert.equal(Number((await page.locator("#money").innerText()).replace(/[^0-9-]/g,"")),beforeMoney,"Labor must not be charged when materials are merely ordered");
    assert.equal(await progress.innerText(),beforeProgress,"Repair must not happen when the order is added");
    if(!await page.locator("#sharedPurchaseCart").evaluate(el=>el.classList.contains("is-open"))) await cartToggle.click();
    await page.locator("#materialCart [data-economy-action='pay']").click();
    assert.equal(await progress.innerText(),beforeProgress,"Paying for materials must not perform the repair");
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
    assert.notEqual(await progress.innerText(),beforeProgress,"Repair must take effect only after materials are on the warehouse");
    assert.equal(Number((await page.locator("#money").innerText()).replace(/[^0-9-]/g,"")),moneyBeforeWork-laborCost,"Labor must be charged at the moment of repair");
    if(completeLabel) assert.match(await page.locator(buttonSelector).innerText(),new RegExp(completeLabel));
  }

  await repairThroughDelivery("home",'#housePartsGrid [data-house-part="roof"]',["timber","fasteners","paint"],"#housePartValue-roof",30);
  await repairThroughDelivery("farm","#repairGarden",["timber","fasteners"],"#gardenValue",20);


  // Scene hotspots use the existing game's tab controller.
  await clickNavTab("farm");
  assert.equal(await page.locator("#farm").evaluate(el=>el.classList.contains("hidden")),false,"Garden navigation did not open the farm tab");
  assert.equal(await page.locator("#farm .farm-scene").isVisible(),false,"Legacy illustrated garden scene should remain hidden after the plot-sprite redesign");
  const farmSprites=await page.locator(".farm-plot img, .farm-yard-animal").evaluateAll(nodes=>nodes.every(node=>node.tagName==="CANVAS"?node.width>0:node.complete&&node.naturalWidth>0));
  assert.ok(farmSprites,"Imported farm PNG sprites failed to load");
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
  assert.equal(await firstPlot.locator(".farm-plot-crop").textContent(),"🥕","The planted crop illustration must match the selected carrot");
  await clickNavTab("home");
  assert.equal(await page.locator("#home .location-animals .farm-yard-animal").count(),2,"Cows should be moved to the home screen");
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
  await clickNavTab("market");
  assert.equal(await page.locator("#market").evaluate(el=>el.classList.contains("hidden")),false,"Top navigation did not open market");
  await page.locator("#bottomWarehouse").click();
  assert.equal(await page.locator(".warehouse-panel").getAttribute("open"),"","Bottom warehouse control did not expand storage");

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
  const widths=await page.evaluate(()=>({body:document.body.scrollWidth,viewport:innerWidth}));
  assert.ok(widths.body<=widths.viewport+2,"Horizontal page overflow on mobile");
  assert.deepEqual(errors,[],"Browser console/page errors detected");
  console.log("Browser smoke passed: Prototype screen, PNG homestead scene, pumpkin/cart images, cart launcher/payment, house and garden repair delivery, scene hotspot, navigation, warehouse control, pumpkin interaction, mobile viewport; no browser errors.");
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
