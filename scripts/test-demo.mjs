// Exercise the actual static build from disk, without a server, extension or blockchain.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const origin = 'https://demo.invalid';
const capture = process.env.DEMO_SCREENSHOTS;
if (capture) mkdirSync(capture, { recursive: true });

assert.ok(!existsSync(join(dist, 'pools/skyweb-cohort-1.jpg')), 'Retired pool illustration was published');
for (const file of readdirSync(join(dist, 'assets')).filter(f => f.endsWith('.js'))) {
  assert.ok(!/window\.ethereum|eip6963:|eth_requestAccounts|eth_sendTransaction|wallet_switchEthereumChain|eth_sign|127\.0\.0\.1:8545|0x[a-f0-9]{40}\b/i.test(readFileSync(join(dist, 'assets', file), 'utf8')), file);
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const issues = [];
async function useBuild(page, width) {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'ethereum', { get() { throw Error('Demo accessed a real wallet'); } });
  });
  page.on('pageerror', error => issues.push([width, page.url(), error.message]));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const path = resolve(dist, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (url.origin !== origin || !path.startsWith(dist) || !existsSync(path)) {
      issues.push([width, url.href]); return route.abort();
    }
    await route.fulfill({ path });
  });
}

async function exercise(width) {
  const mobile = width < 721;
  const page = await browser.newPage({ viewport: { width, height: mobile ? 844 : 900 }, hasTouch: mobile, reducedMotion: 'reduce' });
  page.setDefaultTimeout(9000);
  await page.clock.setFixedTime(new Date(width === 390 ? '2035-01-01T00:00:00Z' : '2024-02-29T23:59:00Z'));
  await useBuild(page, width);
  const shot = async name => {
    if (capture) await page.screenshot({path:join(capture, name+'-'+width+'.png')});
  };
  const content = sel => page.locator(sel).first().innerText();
  const click = sel => mobile ? page.locator(sel).first().tap() : page.locator(sel).first().click();
  const checkWidth = async name => {
    const over = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      return [...document.querySelectorAll('.nav,.app-bar,.app-tabs,.hero-copy,.demo-bar,.ledger-table,.ledger-transfer,.app-columns,.app-aside,.subscribe,.amount-input,.demo-notice,.schedule,.terms-grid,.funding,.pool-head,.ledger-positions,.summary-data,.summary-heading,.nav-inner,.doc,.footer,.doc-layout,.panel-head,.quick button,.button,.hero .actions,.hero .lede,.ledger-head,.loss-example,.loss-example output,.walkthrough,.case-summary,.cash-steps,.outcomes,.outcomes button,.app-top,.demo-controls,.holding-value,.ledger-records,.panel-split,.fact-strip,.doc-intro,.toc')].filter(el => {
        const b=el.getBoundingClientRect();
        return b.width && (b.right>w+1 || b.left < -1 || el.scrollWidth>el.clientWidth+2);
      }).map(el=>[el.className,el.clientWidth,el.scrollWidth]);
    });
    if (over.length) issues.push([width, name, over]);
  };
  const stage = async id => {
    if (width <= 1180) await page.selectOption('[data-stage-select]', id);
    else await click('[data-stage="'+id+'"]');
    await page.waitForSelector('.pool-head[data-phase="'+id+'"]');
    await checkWidth(id);
  };
  for (const route of ['/', '/how-it-works/', '/guide/', '/app/']) {
    await page.goto(origin+route);
    await page.waitForSelector('h1');
    await page.evaluate(()=>document.fonts.ready);
    const name = route.split('/')[1] || 'home';
    const body = await content('body');
    assert.match(body,/demo/i);
    assert.doesNotMatch(body,/from anyone|open to anyone|closes in \d|at any time|fund will pay|pays a 7|connect wallet|guaranteed return/i);
    for (const href of await page.locator('a[href]').evaluateAll(nodes=>nodes.map(n=>n.href))) {
      const u=new URL(href);
      const path=join(dist,u.pathname,u.pathname.endsWith('/')?'index.html':'');
      assert.equal(u.origin,origin);
      if (!existsSync(path)) issues.push([width, 'link', href]);
      if (u.pathname===route && u.hash && !u.hash.startsWith('#/')) assert.ok(await page.locator(u.hash).count(),href);
    }
    await checkWidth(name);
    await shot(name);
    assert.equal(await page.locator('.money-path, .pool-cover, .stage-rail, .page-model').count(), 0);
    if (name!=='app' && width <= 880) {
      await click('.menu-toggle');
      assert.equal(await page.locator('.links a:visible').count(), 3);
      assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'), 'true');
      await checkWidth('expanded menu');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.menu-toggle').getAttribute('aria-expanded'), 'false');
      assert.equal(await page.evaluate(()=>document.activeElement.matches('.menu-toggle')), true);
    }
    if (name==='guide') {
      assert.equal(await page.locator('.toc a').count(), 8);
      await click('.toc a[href="#income"]');
      await page.waitForSelector('.toc [aria-current="location"][href="#income"]');
      const headingTop = await page.locator('#income h2').evaluate(n => n.getBoundingClientRect().top);
      assert.ok(headingTop > 64 && headingTop < 240, 'Guide anchor masked by navigation');
    }
    if (name==='how-it-works') {
      assert.equal(await page.locator('[data-case]:visible').count(), 4);
      assert.equal(await content('[data-payout]'), '10,583.01');
      for (const [id, amount, step, net] of [
        ['missed', '10,000.00', 'You claim a refund', '0.00'],
        ['failed', '6,000.00', 'The purchase fails', '−4,000.00'],
        ['loss', '6,000.00', 'The issuer pays less than expected', '−4,000.00'],
        ['full', '10,583.01', 'The fund buys bonds', '+583.01']
      ]) {
        await click('[data-case='+id+']');
        assert.equal(await page.locator('[data-case][aria-pressed=true]').count(), 1);
        assert.equal(await page.locator('[data-case='+id+']').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('.cash-steps li:visible').count(), 3);
        assert.ok((await content('.cash-steps')).includes(step));
        assert.equal(await content('#case-content [data-payout]'), amount);
        assert.equal(await content('.case-summary dl div:last-child dd'), net+' USDT');
        await checkWidth('outcome '+id);
        if (id==='loss') await shot('shortfall');
      }
    }
    if (name==='home') {
      assert.equal(await page.locator('.wing-drawing.is-still').count(),1);
      assert.match(await content('.summary-progress'), /61\.4% of target/);
      assert.equal(await page.locator('.hero .button-primary').getAttribute('href'),'./app/');
    }
  }
  assert.equal(await content('[data-share]'), '61.4%');
  assert.equal(await page.locator('[data-ruler]').getAttribute('aria-valuenow'), '215000');
  assert.deepEqual(await page.locator('[data-tier] td:last-child').allTextContents(), ['5.83%', '7.24%', '8.63%']);
  const label = page.locator('.demo-chip');
  assert.ok(await label.isVisible());
  assert.ok((await label.boundingBox()).y < 70);
  assert.match(await content('.demo-notice'),/No real funds/);
  assert.match(await content('[data-closes]'),/Scenario date · 27 Nov 2026/);
  await click('[data-demo-reset]');
  for (const [amount,tier] of [[999,''],[1000,'Kite'],[24999,'Kite'],[25000,'Glider'],[99999,'Glider'],[100000,'Flyer'],[135001,''],['1000.99','']]) {
    await page.fill('[data-amount]',String(amount));
    if(tier) assert.match(await content('[data-tier-now]'),new RegExp(tier));
    else assert.ok(await page.isHidden('[aria-labelledby="schedule-heading"]'));
  }
  await page.fill('[data-amount]', '10,000');
  assert.match(await content('[data-schedule]'),/10,583.01/);
  assert.equal(await content('[data-schedule] tr:nth-child(2) td:nth-child(2)'), '5.83%');
  assert.equal(await content('[data-schedule] tr.is-floor td:nth-child(2)'), '3.44%');
  assert.match(await content('[data-schedule]'),/10,344.08/);
  assert.match(await content('[data-loss-output]'),/6,000.00 USDT/);
  assert.match(await content('[data-loss-output]'),/4,000.00 USDT/);
  await page.locator('[aria-labelledby="schedule-heading"]').evaluate(el=>el.scrollIntoView({block:'start'}));
  await shot('outcomes');
  await page.press('[data-recovery]','Home');
  assert.match(await content('[data-loss-output] strong'),/^0\.00 USDT$/);
  await page.press('[data-recovery]','End');
  assert.match(await content('[data-loss-output] strong'),/^10,000\.00 USDT$/);
  await page.press('[data-wallet]', 'Enter');
  assert.ok(await page.isDisabled('[data-submit]'));
  await click('[data-quick="25000"]');
  if (mobile) {
    await click('[data-accept]');
    await click('[data-submit]');
  } else {
    await page.press('[data-accept]','Space');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.matches('[data-submit]')), true);
    await page.keyboard.press('Enter');
  }
  assert.ok(await page.isDisabled('[data-demo-reset]'));
  await page.waitForFunction(()=>document.querySelector('[data-raised]').textContent==='240,000');
  await page.reload();
  await page.waitForSelector('[data-position]:visible');
  await stage('missed');
  await shot('refund');
  await click('[data-action=refund]');
  await page.waitForFunction(()=>document.querySelector('[data-raised]').textContent==='215,000');
  await stage('locked');
  await stage('term');
  await click('a[href="#/portfolio"]:visible');
  await click('[data-action=transfer]');
  assert.equal(await page.locator('input[name=to]').count(),0);
  await page.fill('[name=amount]','25001');
  await page.press('[name=amount]', 'Enter');
  assert.match(await content('.ledger-transfer .field-help'),/25,000/);
  await page.fill('[name=amount]','5000');
  await click('.ledger-transfer [type=submit]');
  await checkWidth('confirmation');
  await shot('confirmation');
  await click('.ledger-transfer [type=submit]');
  await page.waitForFunction(()=>document.querySelector('.ledger-positions').innerText.includes('20,000'));
  await page.evaluate(()=>window.scrollTo(0,0));
  await shot('portfolio');
  await click('a[href="#/activity"]:visible');
  await page.waitForSelector('.ledger-table');
  await checkWidth('activity');
  await shot('activity');
  await click('a[href="#/"]:visible');
  await stage('matured');
  assert.match(await content('[data-stage-card]'),/21,447.61/);
  await click('[data-action=claim]');
  await page.waitForFunction(()=>document.querySelector('[data-stage-card]').textContent.includes('Demo receipt'));
  await stage('blackswan');
  assert.match(await content('[data-stage-card]'),/20,688.16/);
  await click('[data-action=claim]');
  await page.waitForFunction(()=>document.querySelector('[data-stage-card]').textContent.includes('Demo receipt'));
  await shot('receipt');
  await click('[data-demo-reset]');
  assert.equal(await page.inputValue('[data-recovery]'),'60');
  assert.ok(await page.isHidden('[data-position]'));
  assert.equal(await page.inputValue('[data-amount]'),'10,000');
  assert.ok(!await page.isChecked('[data-accept]'));
  if (width===1440 || width===320) {
    await click('[data-wallet]');
    await click('[data-quick=max]');
    assert.equal(await page.inputValue('[data-amount]'),'135,000');
    await click('[data-accept]');
    await click('[data-submit]');
    await page.waitForSelector('.pool-head[data-phase="locked"]');
    assert.equal(await content('[data-raised]'),'350,000');
    await stage('subscribing');
    assert.equal(await content('[data-raised]'),'215,000');
    await click('[data-demo-reset]');
  }
  await page.close();
  console.log('Passed at',width,'px');
}
async function checkDocuments() {
  for (const [kind, pages] of [['litepaper', 2], ['white-paper', 5]]) {
    for (const version of ['0.4', '0.5']) {
      const path = join(dist, 'papers', `webwing-${kind}-v${version}.pdf`);
      const doc = await PDFDocument.load(readFileSync(path), { updateMetadata: false });
      assert.equal(doc.getPageCount(), version === '0.4' ? 1 : pages);
      assert.match(doc.getTitle(), version === '0.4' ? /v0\.4 retired/ : /Demo v0\.5/);
    }
  }
  const page = await browser.newPage({ javaScriptEnabled: false });
  await useBuild(page, 1280);
  await page.goto(origin + '/demo-only.html');
  assert.match(await page.textContent('h1'), /Investments are closed/);
  assert.equal(await page.locator('script,form,a[href],input').count(), 0);
  await page.goto(origin + '/guide/');
  assert.equal(await page.locator('main section').count(), 8);
  await page.goto(origin + '/app/');
  assert.match(await page.textContent('body'), /No investments are open/);
  await page.close();
  console.log('Passed paper downloads, fallback and JavaScript-free guide');
}

async function checkGraphics() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  await useBuild(page, 1440);
  // The model is projected into SVG and should also work on devices without WebGL.
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(origin+'/');
  const wing = page.locator('.wing-drawing');
  await wing.waitFor();
  const outline = wing.locator('[data-layer=outlines]');
  const start = await outline.getAttribute('d');
  assert.ok(start?.startsWith('M'));
  await page.waitForFunction(first=>document.querySelector('[data-layer=outlines]').getAttribute('d') !== first, start);
  await page.waitForSelector('.wing-drawing.is-still', {timeout: 9500});
  const final = await outline.getAttribute('d');
  assert.notEqual(start, final);
  await page.evaluate(() => document.fonts.ready);
  const bounds = await wing.evaluate(el => {
    const drawing = el.getBBox();
    const size = el.viewBox.baseVal;
    return [drawing.x, drawing.y, size.width - drawing.x - drawing.width, size.height - drawing.y - drawing.height];
  });
  assert.ok(bounds.every(distance=>distance > 0), 'Aircraft drawing clipped: '+bounds);
  if (capture) await page.screenshot({path:join(capture,'flight-1440.png')});
  await page.setViewportSize({width:390,height:844});
  const silhouette = await outline.boundingBox();
  assert.ok(silhouette.width > 390 * .72 && silhouette.x >= 0 && silhouette.x + silhouette.width <= 390,
    'The aircraft must stay legible and fully visible on phones');
  assert.equal(await wing.locator('.wing-notes:visible').count(), 0);
  if (capture) await page.screenshot({path:join(capture,'flight-390.png')});
  await page.setViewportSize({width:1440,height:900});
  await page.goto(origin+'/how-it-works/');
  await page.press('[data-case=failed]', 'Enter');
  assert.equal(await page.innerText('[data-payout]'), '6,000.00');
  await page.press('[data-case=missed]', 'Space');
  assert.equal(await page.innerText('[data-payout]'), '10,000.00');
  console.log('Passed animated aircraft, resize and keyboard scenario navigation');
  await page.goto(origin+'/');
  await wing.waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForSelector('.wing-drawing.is-still');
  assert.equal(await outline.getAttribute('d'), final);
  await page.goto(origin+'/how-it-works/');
  await page.click('[data-case=loss]');
  assert.equal(await page.innerText('[data-payout]'), '6,000.00');
  assert.equal(await page.locator('.cash-steps li:visible').count(), 3);
  await page.close();
  console.log('Passed reduced motion and graphics without WebGL');
}

try {
  await checkDocuments();
  await checkGraphics();
  for (const width of [390,1440,320,768]) await exercise(width);
  assert.equal(issues.length,0,'Unexpected request, missing file, script error or viewport overflow');
} finally {
  if (issues.length) console.error(JSON.stringify(issues.slice(0,15)));
  await browser.close();
}
