const assert = require('node:assert/strict');
const L = require('../src/ledger');
let book = L.empty();
for (const [date,note,amount,group,column,type='expense'] of [
 ['2024-02-01','普通采购','10.11','general','food'],
 ['2024-02-01','酒水','20.22','drinks','food'],
 ['2024-02-15','手套','4.44','general','supplies'],
 ['2024-02-16','器具','5.55','general','other'],
 ['2024-02-29','人工','6.66','general','parttime'],
 ['2024-02-29','收入','9000','general','food','income'],
 ['2024-01-31','上月','99','general','food'],
 ['2024-03-01','下月','88','general','food'],
 ['2025-02-01','别的年份','77','general','food']
]) book=L.saveEntry(book,{date,note,amount,type,category:type==='expense'?'food':'salary',reportGroup:group,reportColumn:column});
const before=JSON.stringify(book),s=L.reportStatistics(book,'2024-02');
assert.equal(s.days.length,29);assert.equal(s.count,5);assert.equal(s.total,4698);
assert.equal(s.general.amount,2676);assert.equal(s.drinks.amount,2022);
assert.equal(s.firstHalf.amount,3477);assert.equal(s.secondHalf.amount,1221);
assert.equal(s.columns.food.amount,3033);assert.equal(s.columns.supplies.amount,444);assert.equal(s.columns.other.amount,555);assert.equal(s.columns.parttime.amount,666);
assert.equal(s.days[0].amount,3033);assert.equal(s.days[0].count,2);assert.equal(s.days[1].height,0);assert.equal(s.days[28].amount,666);assert.equal(s.activeDays.length,4);
assert.equal(s.days.reduce((sum,d)=>sum+d.amount,0),s.total);
assert.equal(s.columnRows.reduce((sum,d)=>sum+d.amount,0),s.total);
assert.ok(Math.abs(s.general.share+s.drinks.share-100)<1e-9);
assert.equal(s.averageText,'9.40');assert.equal(s.peakText,'1日 · ¥ 30.33');
assert.equal(JSON.stringify(book),before);
for(const [month,days] of [['2025-02',28],['2024-04',30],['2024-12',31]]){
 const empty=L.reportStatistics(L.empty(),month);assert.equal(empty.days.length,days);assert.equal(empty.count,0);assert.equal(empty.general.share,0);assert.equal(empty.drinks.share,0);assert.equal(empty.averageText,'0.00');assert.ok(empty.days.every(d=>d.height===0));assert.ok(!/NaN|Infinity/.test(JSON.stringify(empty)));
}
console.log('PASS monthly statistics: expense-only, half-month and leap boundaries, group/column totals, day aggregation, averages, empty charts and no data mutation');
