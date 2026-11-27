const { chromium, webkit } = require('playwright');
const ExcelJS = require('exceljs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { spawn } = require('node:child_process');
(async () => {
  const engine = process.env.MEOW_BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engine.launch({ headless: true, ...(engine === chromium ? { executablePath: process.env.MEOW_CHROME_PATH } : {}) });
  let server;
  try {
    let base = process.env.MEOW_BASE_URL || 'http://127.0.0.1:4185/';
    if (engine === webkit) {
      server = spawn(process.execPath, ['scripts/serve.cjs'], { env: { ...process.env, PORT: '4187' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      await new Promise((resolve, reject) => { server.stdout.on('data', b => { if (String(b).includes('Local:')) resolve(); }); server.on('error', reject); });
      base = 'http://127.0.0.1:4187/';
    }
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    await context.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base); await page.waitForSelector('.hero-amount');
    await page.locator('[data-account="public"]').click();
    await page.locator('.nav-add').click();
    await page.getByRole('textbox', { name: '金额', exact: true }).fill('308');
    await page.locator('.sheet input[maxlength="40"]').fill('獭祭45');
    assert.match(await page.locator('.report-hint').innerText(), /普通采购 · 食材/);
    await page.locator('.report-group-options [data-value="drinks"]').click();
    await page.locator('.sheet input[maxlength="80"]').fill('1800ml*2');
    await page.locator('input[type="date"]').fill('2026-01-15');
    await page.locator('input[type="date"]').dispatchEvent('change');
    assert.match(await page.locator('.report-hint').innerText(), /酒水 · 食材/);
    await page.screenshot({ path: 'test-results/' + engine.name() + '-report-entry.png' });
    await page.getByRole('button', { name: '记入公账', exact: true }).click();
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.locator('.nav-add').click();
    await page.getByRole('textbox', { name: '金额', exact: true }).fill('88');
    await page.locator('.sheet input[maxlength="40"]').fill('现场帮工');
    await page.locator('input[type="date"]').fill('2026-01-15');
    await page.locator('input[type="date"]').dispatchEvent('change');
    await page.locator('.report-column-options [data-value="parttime"]').click();
    assert.match(await page.locator('.report-hint').innerText(), /普通采购 · 兼职/);
    await page.locator('.report-group-options [data-value="drinks"]').click();
    assert.match(await page.locator('.report-hint').innerText(), /酒水 · 食材/);
    await page.locator('.report-group-options [data-value="general"]').click();
    await page.locator('.report-column-options [data-value="parttime"]').click();
    await page.getByRole('button', { name: '记入公账', exact: true }).click();
    await page.waitForSelector('.sheet', { state: 'detached' });
    // Add pre-upgrade records in an isolated context: their data has no report fields.
    await page.evaluate(() => {
      const p = window.__meowPage, L = window.MeowLedger;
      let book = p.book;
      for (const [note, amount, date, type] of [['玫瑰花', '45.90', '2026-01-16', 'expense'], ['无花果', '102.40', '2026-01-15', 'expense'], ['白葡萄果汁', '453.60', '2026-02-01', 'expense'], ['收入保留', '1000', '2026-01-01', 'income'], ['往年食材', '999', '2025-12-31', 'expense']])
        book = L.saveEntry(book, { note, amount, date, type, category: type === 'expense' ? 'food' : 'salary' });
      p.commit(book);
    });
    await page.reload(); await page.waitForSelector('.hero-amount');
    await page.locator('input[type="month"]').fill('2026-01'); await page.locator('input[type="month"]').dispatchEvent('change');
    await page.locator('[data-tab="bills"]').click();
    await page.locator('.bill-row').filter({ hasText: '无花果' }).click();
    await page.locator('.report-column-options [data-value="supplies"]').click();
    assert.match(await page.locator('.report-hint').innerText(), /普通采购 · 耗材/);
    await page.getByRole('button', { name: '保存修改', exact: true }).click();
    await page.waitForSelector('.sheet', { state: 'detached' });
    await page.reload(); await page.waitForSelector('.hero-amount');
    await page.locator('[data-tab="mine"]').click();
    await page.getByRole('button', { name: /导出当前账本/ }).click();
    await page.waitForFunction(() => window.__meowPage.data.reportsReady);
    await page.screenshot({ path: 'test-results/' + engine.name() + '-report-export.png' });
    assert.match(await page.locator('.export-summary').innerText(), /236.30/);
    assert.match(await page.locator('.export-summary').innerText(), /761.60/);
    const original = await page.evaluate(() => localStorage.getItem(window.MeowLedger.KEY));
    async function downloadReport(group, label) {
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: '导出' + label + ' Excel', exact: true }).click();
      const download = await pending, bytes = await fs.readFile(await download.path());
      assert.equal(download.suggestedFilename(), '2026年公账' + label + '报销单.xlsx');
      assert.equal(bytes.readUInt16LE(0), 0x4b50);
      const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(bytes);
      assert.equal(workbook.worksheets.length, 24);
      const first = workbook.getWorksheet('1月上');
      assert.equal(first.getColumn('A').width, 8.26);
      assert.equal(first.getColumn('F').width, 8.26);
      assert.equal(first.getRow(1).height, 14.1);
      assert.equal(first.getRow(3).height, 14.1);
      const labels = workbook.worksheets.flatMap(s => s.getColumn(2).values).filter(v => typeof v === 'string');
      assert.ok(!labels.includes('收入保留') && !labels.includes('往年食材'));
      if (group === 'drinks') {
        assert.ok(labels.includes('獭祭45') && labels.includes('白葡萄果汁') && !labels.includes('玫瑰花'));
        assert.equal(workbook.getWorksheet('1月上').getCell('F3').value, '1800ml*2');
        assert.equal(workbook.getWorksheet('1月上').getCell('A3').value.toISOString().slice(0,10), '2026-01-15');
      } else {
        assert.ok(labels.includes('玫瑰花') && !labels.includes('獭祭45'));
        assert.equal(first.getCell('F2').value, '兼职');
        const parttimeRow = first.getColumn(2).values.findIndex(x => x === '现场帮工');
        const foodRow = first.getColumn(2).values.findIndex(x => x === '无花果');
        assert.equal(first.getCell('F' + parttimeRow).value, 88);
        assert.equal(first.getCell('D' + foodRow).value, 102.4);
      }
    }
    await downloadReport('general', '普通采购'); await downloadReport('drinks', '酒水');
    assert.equal(await page.evaluate(() => localStorage.getItem(window.MeowLedger.KEY)), original);
    await page.getByRole('button', { name: '上一年', exact: true }).click();
    await page.waitForFunction(() => window.__meowPage.data.reportsReady);
    assert.match(await page.locator('.export-summary').innerText(), /999.00/);
    await page.getByRole('button', { name: '下一年', exact: true }).click();
    await page.waitForFunction(() => window.__meowPage.data.reportsReady);
    // On iPhone the already-generated binary is shared in the button's user gesture.
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
      navigator.share = async ({ files }) => { window.__sharedFile = { name: files[0].name, type: files[0].type, size: files[0].size }; throw new DOMException('User canceled', 'AbortError'); };
    });
    await page.getByRole('button', { name: '导出酒水 Excel', exact: true }).click();
    const shared = await page.evaluate(() => window.__sharedFile);
    assert.equal(shared.type, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    assert.ok(shared.size > 1000);
    await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true }));
    await page.getByRole('button', { name: '关闭记账面板', exact: true }).click();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    if (server) await new Promise(resolve => { server.once('exit', resolve); server.kill(); });
    else await context.setOffline(true);
    await page.reload(); await page.waitForSelector('.hero-amount');
    await page.locator('[data-tab="mine"]').click();
    await page.getByRole('button', { name: /导出当前账本/ }).click();
    await page.waitForFunction(() => window.__meowPage.data.reportsReady);
    await downloadReport('drinks', '酒水');
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 440 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.getByRole('button', { name: '导出酒水 Excel', exact: true }).scrollIntoViewIfNeeded();
      const bounds = await page.getByRole('button', { name: '导出酒水 Excel', exact: true }).boundingBox();
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= 440);
    }
    assert.deepEqual(errors, []);
    console.log('PASS ' + engine.name() + ' public Excel downloads, separate files, legacy classification, manual override persistence, specifications, year selection, share cancellation, offline export and mobile layout');
  } finally { server?.kill(); await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
