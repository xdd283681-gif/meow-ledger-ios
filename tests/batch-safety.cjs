const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.MEOW_CHROME_PATH});
 try{
  const page=await browser.newPage();await page.goto(process.env.MEOW_BASE_URL||'http://127.0.0.1:4185/');
  await page.waitForSelector('.hero-amount');
  await page.evaluate(()=>{
   const L=window.MeowLedger,p=window.__meowPage,day=L.today();
   function row(note,amount){return {id:'same-'+note,type:'expense',category:'food',amount,date:day,note,createdAt:1};}
   p.workspace.accounts.personal.transactions=[row('one',100),row('two',200),row('three',300)];
   p.workspace.accounts.public.transactions=[row('one',400)];
   localStorage.setItem(L.KEY,JSON.stringify(p.workspace));p.refresh();
  });
  await page.locator('[data-tab="bills"]').click();
  await page.getByRole('button',{name:'批量管理'}).click();
  await page.locator('.bill-row').filter({hasText:'one'}).click();
  await page.getByRole('button',{name:'删除选中'}).click();
  await page.getByRole('button',{name:'再想想'}).click();
  assert.equal(await page.locator('.bill-row').count(),3);
  await page.evaluate(()=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error('full')};});
  await page.getByRole('button',{name:'删除选中'}).click();await page.getByRole('button',{name:'批量删除'}).click();
  assert.equal(await page.locator('.bill-row').count(),3);
  assert.match(await page.locator('#toast').innerText(),/保存失败/);
  await page.evaluate(()=>{Storage.prototype.setItem=window.originalSet;});
  await page.getByRole('button',{name:'删除选中'}).click();await page.getByRole('button',{name:'批量删除'}).click();
  assert.equal(await page.locator('.bill-row').count(),2);
  await page.locator('[data-account="public"]').click();
  assert.equal(await page.locator('.bill-row').count(),1);
  assert.match(await page.locator('.bill-row').innerText(),/one/);
  await page.locator('[data-account="personal"]').click();
  await page.getByRole('button',{name:'批量管理'}).click();
  await page.getByRole('button',{name:'全选当前列表'}).click();
  await page.locator('input[placeholder="搜索分类或备注"]').fill('three');
  assert.match(await page.locator('.batch-bar').innerText(),/已选 0 笔/);
  await page.reload();await page.waitForSelector('.hero-amount');
  assert.equal(await page.evaluate(()=>window.__meowPage.workspace.accounts.public.transactions.length),1);
  assert.equal(await page.evaluate(()=>window.__meowPage.workspace.accounts.personal.transactions.length),2);
  console.log('PASS cancellation, write failure, selection filtering, same-ID account isolation and persistence');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
