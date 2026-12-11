const { chromium } = require('playwright');
const fs = require('fs');
const assert = require('node:assert/strict');
const path = require('path');
(async () => {
  const browser = await chromium.launch({headless:true});
  const page = await browser.newPage();
  const html = fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const current = JSON.parse(fs.readFileSync(path.join(__dirname,'../data/planning-data.json'),'utf8'));
  let remote = JSON.parse(JSON.stringify(current));
  remote.data.restaurants[0].fermetures = [{du:'2026-12-25',au:'2027-01-25',motif:''}];
  let writes = 0, reads = 0, pause = null;
  await page.route('https://planning.test/**', route => route.fulfill({contentType:'text/html',body:html}));
  await page.route('https://planning-sync.julien-benech.workers.dev/snapshot', async route => {
    if (route.request().method() !== 'GET') { writes++; return route.fulfill({json:{ok:true}}); }
    reads++;
    if (pause) await pause;
    await route.fulfill({json:remote});
  });
  await page.goto('https://planning.test/');
  await page.waitForFunction(() => S.ready && Store.mode === 'team');
  assert.equal(await page.evaluate(() => fermetureDe(S.restaurants[0], '2026-12-26') !== null),true);
  remote = current;
  await page.evaluate(() => Store.refreshTeamSync());
  assert.equal(await page.evaluate(() => fermetureDe(S.restaurants[0], '2026-12-26')),null);
  assert.equal(await page.evaluate(() => S.restaurants.every(r => fermetureDe(r,'2026-12-25') && fermetureDe(r,'2027-01-01') && !fermetureDe(r,'2026-12-26') && !fermetureDe(r,'2027-01-02'))),true);
  const before = reads;
  await page.evaluate(() => { document.getElementById('modal-root').textContent='saisie en cours'; });
  await page.evaluate(() => Store.refreshTeamSync());
  assert.equal(reads,before,'no refresh during a modal edit');
  await page.evaluate(() => { document.getElementById('modal-root').textContent=''; S.syncStatus='En attente équipe'; });
  await page.evaluate(() => Store.refreshTeamSync());
  assert.equal(reads,before,'no refresh with pending local save');
  await page.evaluate(() => { S.syncStatus='Synchronisé équipe'; });
  // Simulate a user edit arriving while a network read is in flight.
  let release;
  pause = new Promise(resolve => { release=resolve; });
  const pending = page.evaluate(() => Store.refreshTeamSync());
  await page.waitForFunction(() => Store.teamRefreshing === true);
  await page.evaluate(() => { S.restaurants[0].name='Modification locale'; });
  release(); await pending; pause=null;
  assert.equal(await page.evaluate(() => S.restaurants[0].name),'Modification locale');
  assert.equal(writes,0,'refresh must never write the server');
  // Verify the actual focus event reloads shared data, not just the method.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(() => S.restaurants[0].name !== 'Modification locale');
  assert.equal(writes,0);
  console.log('PASS: closures refresh, adjacent days open, modal/pending/in-flight edits protected, focus refresh, zero server writes');
  await browser.close();
})().catch(err => { console.error(err); process.exitCode=1; });
