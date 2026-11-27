const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');

(async()=>{
  const engine=process.env.MEOW_BROWSER==='webkit'?webkit:chromium;
  const browser=await engine.launch({headless:true,...(engine===chromium&&process.env.MEOW_CHROME_PATH?{executablePath:process.env.MEOW_CHROME_PATH}:{})});
  let ownedServer;
  try{
    let base=process.env.MEOW_BASE_URL||'http://127.0.0.1:4185/';
    if(engine===webkit){
      ownedServer=spawn(process.execPath,['scripts/serve.cjs'],{env:{...process.env,PORT:'4186'},windowsHide:true,stdio:['ignore','pipe','pipe']});
      await new Promise((resolve,reject)=>{ownedServer.stdout.on('data',b=>{if(String(b).includes('Local:'))resolve();});ownedServer.on('error',reject);ownedServer.on('exit',code=>reject(Error('Test server exited: '+code)));});
      base='http://127.0.0.1:4186/';
    }
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const page=await context.newPage(),errors=[];page.on('pageerror',error=>{errors.push(error.message);console.error('PAGE ERROR:',error.message);});
    await page.goto(base);
    await page.waitForTimeout(800);
    await page.waitForSelector('.hero-amount');
    await page.locator('[data-account="public"]').click();

    async function add(amount,note,type='expense'){
      await page.locator('.nav-add').click();
      if(type==='income')await page.locator('[data-type="income"]').click();
      await page.getByRole('textbox',{name:'金额',exact:true}).fill(amount);
      await page.locator('.sheet input[maxlength="40"]').fill(note);
      if(type==='expense'){
        if(note.includes('獭祭')){
          await page.locator('.report-group-options [data-value="drinks"]').click();
          assert.match(await page.locator('.report-hint').innerText(),/酒水 · 食材/);
          assert.ok(await page.locator('.report-group-options [data-value="drinks"]').evaluate(element=>element.classList.contains('active')));
          assert.ok(await page.locator('.report-column-options [data-value="food"]').evaluate(element=>element.classList.contains('active')));
          assert.equal(await page.locator('.report-spec-row').count(),1);
        }
        if(note.includes('兼职')){
          await page.locator('.report-column-options [data-value="parttime"]').click();
          assert.match(await page.locator('.report-hint').innerText(),/普通采购 · 兼职/);
          assert.ok(await page.locator('.report-column-options [data-value="parttime"]').evaluate(element=>element.classList.contains('active')));
        }
      }
      await page.getByRole('button',{name:'记入公账',exact:true}).click();
      await page.waitForSelector('.sheet',{state:'detached'});
    }
    await add('50','公账采购');
    await add('120','獭祭45');
    await add('30','兼职费');
    await add('999','公账收入','income');

    await page.locator('[data-tab="home"]').click();
    assert.match(await page.locator('.public-overview-card').innerText(),/普通采购/);
    assert.match(await page.locator('.public-overview-card').innerText(),/80\.00/);
    assert.match(await page.locator('.public-overview-card').innerText(),/120\.00/);
    assert.match(await page.locator('.public-overview-card').innerText(),/兼职/);

    await page.locator('[data-tab="bills"]').click();
    assert.equal(await page.locator('.bill-row').count(),4);
    await page.locator('[data-filter="general"]').click();
    assert.equal(await page.locator('.bill-row').count(),2);
    assert.match(await page.locator('.bill-card').innerText(),/普通采购/);
    await page.locator('[data-filter="drinks"]').click();
    assert.equal(await page.locator('.bill-row').count(),1);
    assert.match(await page.locator('.bill-card').innerText(),/酒水/);
    await page.locator('[data-filter="all"]').click();

    await page.getByRole('button',{name:'批量管理',exact:true}).click();
    assert.match(await page.locator('.batch-bar').innerText(),/已选 0 笔/);
    await page.locator('.bill-row').filter({hasText:'公账采购'}).click();
    await page.locator('.bill-row').filter({hasText:'獭祭45'}).click();
    assert.match(await page.locator('.batch-bar').innerText(),/已选 2 笔/);
    await page.getByRole('button',{name:'删除选中',exact:true}).click();
    assert.match(await page.locator('.confirm-title').innerText(),/2 笔/);
    await page.getByRole('button',{name:'批量删除',exact:true}).click();
    assert.equal(await page.locator('.bill-row').count(),2);
    assert.equal(await page.getByText('公账采购',{exact:true}).count(),0);
    assert.equal(await page.getByText('獭祭45',{exact:true}).count(),0);
    assert.match(await page.locator('.public-list-summary').innerText(),/30\.00/);

    await page.getByRole('button',{name:'批量管理',exact:true}).click();
    await page.getByRole('button',{name:'全选当前列表',exact:true}).click();
    assert.match(await page.locator('.batch-bar').innerText(),/已选 2 笔/);
    await page.getByRole('button',{name:'取消全选',exact:true}).click();
    assert.match(await page.locator('.batch-bar').innerText(),/已选 0 笔/);
    await page.getByRole('button',{name:'完成',exact:true}).click();
    assert.equal(await page.locator('.batch-bar').count(),0);

    await page.locator('[data-tab="home"]').click();
    assert.equal(await page.locator('.public-quick-actions').count(),0);
    await page.locator('.nav-add').click();
    await page.locator('.report-group-options [data-value="drinks"]').click();
    await page.getByRole('textbox',{name:'金额',exact:true}).fill('20');
    await page.locator('.sheet input[maxlength="40"]').fill('测试果汁');
    await page.getByRole('button',{name:'记入公账',exact:true}).click();
    await page.waitForSelector('.sheet',{state:'detached'});
    assert.match(await page.locator('[data-tab="bills"]').getAttribute('class'),/selected/);
    assert.match(await page.locator('.bill-card').innerText(),/测试果汁/);

    await page.locator('[data-account="personal"]').click();
    for(const [amount,note] of [['11','个人测试一'],['22','个人测试二']]){
      await page.locator('.nav-add').click();
      await page.getByRole('textbox',{name:'金额',exact:true}).fill(amount);
      await page.locator('.sheet input[maxlength="40"]').fill(note);
      await page.getByRole('button',{name:'记好啦',exact:true}).click();
      await page.waitForSelector('.sheet',{state:'detached'});
    }
    await page.locator('[data-tab="bills"]').click();
    await page.getByRole('button',{name:'批量管理',exact:true}).click();
    await page.locator('.bill-row').filter({hasText:'个人测试一'}).click();
    assert.match(await page.locator('.batch-bar').innerText(),/已选 1 笔/);
    assert.equal(await page.getByRole('button',{name:'全选当前列表',exact:true}).count(),1);
    await page.getByRole('button',{name:'删除选中',exact:true}).click();
    await page.getByRole('button',{name:'批量删除',exact:true}).click();
    assert.equal(await page.getByText('个人测试一',{exact:true}).count(),0);
    assert.equal(await page.getByText('个人测试二',{exact:true}).count(),1);
    assert.deepEqual(errors,[]);
    console.log('PASS '+engine.name()+' 公账手动录入、归类筛选、拆分概览、双账本全选与批量删除');
  }finally{ownedServer?.kill();await browser.close();}
})().catch(error=>{console.error(error);process.exit(1);});
