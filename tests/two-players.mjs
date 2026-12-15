import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:5173').origin;
async function guest(width, height) {
  const mobile = width < 700;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
  page.setDefaultTimeout(10000);
  const state = page.waitForResponse((r) => r.url() === url + '/api/game');
  await page.goto(url);
  assert.equal(
    (await (await state).json()).network,
    'Local EVM',
    'Only run this smoke test with the local simulator',
  );
  await page.waitForSelector('canvas');
  return page;
}

async function click(page, name) {
  await page.getByRole('button', { name, exact: true }).first().click();
}
async function check(page, text) {
  await page.getByText(text, { exact: false }).first().waitFor();
}
async function checkPhoneControls(page) {
  const session = await page.context().newCDPSession(page);
  let digs = 0;
  const countDig = (request) => {
    if (request.url() === url + '/api/game' && request.postDataJSON().action === 'dig') digs++;
  };
  page.on('request', countDig);
  async function holdUntil(target, depth) {
    const box = await target.boundingBox();
    const swing = page.waitForResponse((response) => {
      if (response.url() !== url + '/api/game') return false;
      const command = response.request().postDataJSON();
      return command.action === 'dig' && command.seq === depth - 1;
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    await swing;
  }
  async function checkStopped(depth) {
    // Allow more than a full pickaxe cooldown for an unintended swing to register.
    await page.waitForTimeout(500);
    assert.equal(digs, depth);
    await check(page, depth + ' m');
  }
  // The hint disappears on the first swing. Its hold must continue until release.
  await holdUntil(page.locator('.hint'), 2);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await checkStopped(2);
  await page.locator('.recent').tap();
  await page.locator('.depth').tap();
  await checkStopped(2);
  await holdUntil(page.locator('canvas'), 3);
  for (const viewport of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.waitForFunction(({ width, height }) => {
      const canvas = document.querySelector('.world canvas');
      const area = canvas.parentElement;
      return (
        window.innerWidth === width &&
        window.innerHeight === height &&
        canvas.width === area.clientWidth &&
        canvas.height === area.clientHeight
      );
    }, viewport);
    await checkStopped(3);
  }
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await holdUntil(page.locator('canvas'), 4);
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await checkStopped(4);
  await session.detach();
  page.off('request', countDig);
  await page.getByRole('button', { name: 'Return to surface' }).tap();
  await check(page, 'Loot secured');
  await page.getByRole('button', { name: 'New expedition' }).tap();
  await check(page, 'Tap or hold');
}
async function harvest(page, steps, mobile) {
  const rect = await page.locator('canvas').boundingBox();
  for (let i = 1; i <= steps; i++) {
    if (mobile) await page.touchscreen.tap(rect.width / 2, rect.y + rect.height * 0.43);
    else await page.keyboard.press('ArrowDown');
    await check(page, i + ' m');
  }
  await page.reload();
  await check(page, steps + ' m');
  await click(page, 'Return to surface');
  await check(page, 'Loot secured');
}
async function claim(page) {
  await click(page, 'View & claim loot');
  await click(page, 'Connect demo account');
  await click(page, 'Claim secured loot');
  await page.getByRole('button', { name: 'Claim secured loot' }).waitFor({ state: 'hidden' });
  await check(page, 'Owned materials');
  await click(page, 'Close');
}
try {
  const buyer = await guest(390, 844);
  const maker = await guest(1160, 750);
  await harvest(buyer, 3, true);
  await click(buyer, 'New expedition');
  await click(buyer, 'Tap or hold a block to dig');
  await click(buyer, 'Return to surface');
  await claim(buyer);
  await harvest(maker, 6, false);
  await claim(maker);
  await click(maker, 'Market');
  await maker.getByLabel('Give quantity').fill('3');
  await click(maker, 'Post offer');
  await check(maker, 'Your offer');
  await click(buyer, 'Market');
  const trade = buyer
    .locator('section')
    .filter({ hasText: '3 Stone' })
    .filter({ hasText: 'Accept' })
    .first();
  await trade.getByRole('button', { name: 'Accept' }).click();
  await check(buyer, 'Trade complete');
  await click(maker, 'Refresh');
  await check(maker, '3 Copper');
  await click(buyer, 'Forge');
  await check(buyer, '4 Stone');
  await click(buyer, 'Craft');
  await check(buyer, 'Pickaxe · Lv 1');
  await click(buyer, 'Close');
  const run = buyer.waitForResponse(
    (r) => r.url() === url + '/api/game' && r.request().postDataJSON().action === 'start',
  );
  await click(buyer, 'New expedition');
  assert.equal((await (await run).json()).mine.gear[0], 1);
  await check(buyer, 'Tap or hold');
  await buyer.reload();
  await click(buyer, 'Forge');
  await check(buyer, 'Pickaxe · Lv 1');
  await click(buyer, 'Close');
  await checkPhoneControls(buyer);
  console.log(
    'Touch, hold, rotation, keyboard mining, save, extraction, claim, trade and persistent upgrade passed.',
  );
} finally {
  await browser.close();
}
