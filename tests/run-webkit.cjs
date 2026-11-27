const {spawnSync}=require('node:child_process');
for(const test of ['tests/web.cjs','tests/batch-web.cjs','tests/report-web.cjs','tests/public-layout.cjs']){
  const result=spawnSync(process.execPath,[test],{env:{...process.env,MEOW_BROWSER:'webkit'},stdio:'inherit'});
  if(result.status!==0)process.exit(result.status||1);
}
