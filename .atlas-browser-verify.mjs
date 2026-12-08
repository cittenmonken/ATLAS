import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:8000/';
for (const engine of [chromium,webkit]) {
  const browser=await engine.launch();
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin);
  await page.locator('#sheet-now').waitFor();
  const sheet=page.locator('#sheet');
  const row=page.locator('#sheet-header');
  async function drag(x,y,dx,dy) {
    if (engine===chromium) {
      const session=await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      for (let i=1;i<=10;i++) {
        await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/10,y:y+dy*i/10}]});
        await page.waitForTimeout(14);
      }
      await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await session.detach();
      return;
    }
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy,{steps:10});
    await page.mouse.up();
  }
  const near=await row.boundingBox();
  await drag(32,near.y+31,0,-250);
  await sheet.locator('#sheet-close').waitFor();
  const playingRow=await page.locator('#date').boundingBox();
  const today=await page.locator('#today').boundingBox();
  assert.ok(playingRow.x+playingRow.width<today.x);
  const opened=await row.boundingBox();
  await drag(30,opened.y+32,0,page.viewportSize().height-12-opened.y-32);
  await sheet.locator('#sheet-close').waitFor({state:'hidden'});
  await page.setViewportSize({width:1024,height:768});
  await page.waitForTimeout(400);
  const time=await page.locator('#sheet-now').boundingBox();
  const label=await page.locator('.sheet-summary').boundingBox();
  assert.ok(time.x+time.width<=label.x,'clock and settings label overlap');
  const side=await row.boundingBox();
  await drag(side.x+43,side.y+33,0,-72);
  await sheet.locator('#sheet-close').waitFor();
  await page.locator('#tab-search').click();
  await page.locator('#object-query').fill('NGC 1976');
  await page.locator('#object-results').waitFor();
  assert.match(await page.locator('#object-results').innerText(),/オリオン大星雲/);
  await page.locator('#object-query').fill('2010 MY112');
  assert.match(await page.locator('#object-results').innerText(),/2010 MY112/);
  await page.locator('#object-results').selectOption({label:'2010 MY112'});
  assert.equal(await page.locator('#small-select').inputValue(),'sbdb-2010-my112');
  await page.locator('#tab-bodies').click();
  await page.locator('#playground-settings').click();
  await page.locator('#custom-look').selectOption('black-hole');
  assert.equal(await page.locator('#custom-radius').isDisabled(),true);
  assert.match(await page.locator('#custom-physics').innerText(),/事象の地平面/);
  await page.locator('#custom-circular').click();
  assert.match(await page.locator('#custom-status').innerText(),/円軌道/);
  assert.deepEqual(errors,[]);
  console.log(engine.name()+' settings, swipe, layout, JPL search and black hole form passed');
  await browser.close();
}
