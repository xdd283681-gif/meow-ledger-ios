const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const ExcelJS = require('exceljs');
const L = require('../src/ledger');
const R = require('../src/reimbursement');
(async () => {
  const classify = (note, category = 'food', overrides = {}) => L.reportClass({ note, category, ...overrides });
  for (const note of ['獭祭45', '獺祭39', '白葡萄果汁', '饮料', '梅酒', '咖啡豆']) assert.equal(classify(note).group, 'drinks', note);
  for (const note of ['料酒', '梅酒杯', '饮料杯', '聚餐酒水饮料', '啤酒鸭', '香水柠檬']) assert.equal(classify(note).group, 'general', note);
  assert.equal(classify('玫瑰花').column, 'supplies');
  for (const note of ['跑腿费', '饮料杯', '保济丸', '透明凉水杯', '烤垫', '疏通剂', '电子秤', '水晶砂', '梅酒杯']) assert.equal(classify(note).column, 'other', note);
  assert.equal(classify('花椒油').column, 'food');
  assert.deepEqual([classify('兼职酒水搬运').group, classify('兼职酒水搬运').column], ['general', 'parttime']);
  assert.equal(classify('小时工').column, 'parttime');
  assert.equal(classify('兼职', 'food', { reportColumn: 'other' }).column, 'other');
  assert.deepEqual([classify('工作人员', 'food', { reportGroup: 'drinks', reportColumn: 'parttime' }).group, classify('工作人员', 'food', { reportGroup: 'drinks', reportColumn: 'parttime' }).column], ['general', 'parttime']);
  assert.equal(classify('獭祭45', 'food', { reportGroup: 'general', reportColumn: 'other' }).group, 'general');
  const entries = [
    ['2026-01-01', '无花果', '102.40'], ['2026-01-15', '玫瑰花', '45.90'],
    ['2026-01-16', '跑腿费', '65'], ['2026-01-31', '兼职工资', '120'], ['2026-01-31', '獭祭45', '308', '1800ml*2'],
    ['2026-02-01', '白葡萄果汁', '453.60', '48瓶'], ['2026-12-31', '梅酒杯', '31.50'],
    ['2025-12-31', '往年食材', '999'], ['2027-01-01', '次年食材', '999'],
    ['2026-02-28', '=HYPERLINK("https://example.com")', '1'],
    ['2024-02-29', '闰日食材', '5']
  ];
  let book = L.empty();
  for (const [date, note, amount, spec] of entries) book = L.saveEntry(book, { date, note, amount, spec, type: 'expense', category: 'food' });
  book = L.saveEntry(book, { date: '2026-01-01', note: '收入不报销', amount: '5000', type: 'income', category: 'salary' });
  const before = JSON.stringify(book);
  const summary = R.summary(book, 2026);
  assert.equal(summary.general.amount, 36580);
  assert.equal(summary.drinks.amount, 76160);
  assert.equal(summary.general.count + summary.drinks.count, 8);
  const workspace = L.emptyWorkspace(); workspace.accounts.public = book;
  assert.deepEqual(L.normalizeWorkspace(JSON.parse(JSON.stringify(workspace))).accounts.public, book);
  const overridden = L.saveEntry(book, { ...book.transactions[0], amount: '102.40', reportGroup: 'drinks', reportColumn: 'supplies', spec: '手动确认' });
  assert.equal(L.normalize(overridden).transactions.at(-1).reportColumn, 'supplies');
  for (const group of ['general', 'drinks']) {
    const output = await R.build(book, 2026, group), loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(output.data);
    assert.equal(loaded.worksheets.length, 24);
    assert.deepEqual(loaded.worksheets.map(s => s.name), Array.from({ length: 12 }, (_, i) => [i+1+'月上', i+1+'月下']).flat());
    let total = 0;
    for (const sheet of loaded.worksheets) {
      assert.equal(sheet.getCell('A2').value, '日期');
      assert.equal(sheet.getCell('B2').value, '事项');
      assert.equal(sheet.getCell('C2').value, '食材');
      assert.equal(sheet.getCell('D2').value, '耗材');
      assert.equal(sheet.getCell('E2').value, '其他');
      assert.equal(sheet.getCell('F2').value, group === 'general' ? '兼职' : '规格 / 数量');
      for (let c = 1; c <= 6; c++) assert.equal(sheet.getColumn(c).width, 8.26);
      for (let r = 1; r <= sheet.rowCount; r++) assert.equal(sheet.getRow(r).height, 14.1);
      // ExcelJS's reader omits cached zero results, although <v>0</v> is written.
      total += Math.round((sheet.getCell('C' + sheet.rowCount).value.result || 0) * 100);
      for (let row = 3; row < sheet.rowCount - 3; row++) {
        const date = sheet.getCell('A' + row);
        if (!date.value) continue;
        assert.ok(date.value instanceof Date);
        assert.equal(date.value.getUTCFullYear(), 2026);
        assert.equal(date.numFmt, 'yyyy"年"m"月"d"日"');
        assert.ok(!sheet.getCell('B' + row).value.formula, 'Items are literal text, never executable formulas');
        assert.equal((group === 'general' ? ['C','D','E','F'] : ['C','D','E']).filter(c => typeof sheet.getCell(c+row).value === 'number').length, 1);
      }
    }
    assert.equal(total, summary[group].amount);
    if (group === 'general') {
      assert.equal(loaded.getWorksheet('1月上').getCell('B3').value, '无花果');
      assert.equal(loaded.getWorksheet('1月上').getCell('D4').value, 45.9);
      assert.equal(loaded.getWorksheet('1月下').getCell('E3').value, 65);
      assert.equal(loaded.getWorksheet('1月下').getCell('F4').value, 120);
      assert.equal(loaded.getWorksheet('1月下').getCell('F' + (loaded.getWorksheet('1月下').rowCount - 1)).value.result, 120);
      assert.match(loaded.getWorksheet('1月下').getCell('C' + loaded.getWorksheet('1月下').rowCount).value.formula, /:F/);
    } else {
      assert.equal(loaded.getWorksheet('1月下').getCell('F3').value, '1800ml*2');
      assert.equal(loaded.getWorksheet('2月上').getCell('F3').value, '48瓶');
    }
    await fs.mkdir('test-results', { recursive: true });
    await fs.writeFile('test-results/' + group + '-report.xlsx', output.data);
  }
  assert.equal(JSON.stringify(book), before, 'Export leaves records untouched');
  const blank = R.createWorkbook(L.empty(), 2026, 'drinks');
  assert.equal(blank.worksheets[0].getCell('C5').value.formula, '0');
  const zip = await require('jszip').loadAsync(await blank.xlsx.writeBuffer());
  assert.match(await zip.file('xl/worksheets/sheet1.xml').async('string'), /<c r="C5"[^>]*><f>0<\/f><v>0<\/v>/);
  assert.equal(R.createWorkbook(book, 2024, 'general').getWorksheet('2月下').getCell('A3').value.toISOString().slice(0,10), '2024-02-29');
  console.log('PASS classification, overrides, legacy records, half-month/year/leap boundaries, independent files, numeric dates, formulas, totals and XLSX round-trip');
})().catch(error => { console.error(error); process.exit(1); });
