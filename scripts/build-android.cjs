/* Standalone, dependency-free Android build. Only this copied project is packaged. */
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const root = path.resolve(__dirname,'..');
const tools = path.resolve(root,'..','.android-tools');
const javaHome = process.env.MEOW_JAVA_HOME || path.join(tools,fs.readdirSync(tools).find(n=>n.startsWith('jdk-')) || 'jdk-17');
const sdk = process.env.ANDROID_SDK_ROOT || path.join(tools,'sdk');
const buildTools = process.env.MEOW_BUILD_TOOLS || path.join(sdk,'android-15');
const platform = process.env.MEOW_ANDROID_JAR || path.join(sdk,'android-35-ext15','android.jar');
const build = path.join(root,'android','build');
const output = path.join(root,'release');
function run(file,args,extra={}) {
  const result=cp.spawnSync(file,args,{cwd:root,stdio:'inherit',windowsHide:true,...extra});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(path.basename(file)+' failed: '+result.status);
}
function java(tool){return path.join(javaHome,'bin',tool+'.exe');}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const p of [java('javac'),path.join(buildTools,'aapt.exe'),platform])if(!fs.existsSync(p))throw Error('Missing Android build tool: '+p+'; see README.md');
// Resolve the generated directory before cleaning; never touch the original project.
if(path.resolve(build)!==path.join(root,'android','build'))throw Error('Unexpected build directory');
fs.rmSync(build,{recursive:true,force:true});
for(const p of ['assets','classes','dex','res/drawable'])fs.mkdirSync(path.join(build,p),{recursive:true});
fs.mkdirSync(output,{recursive:true});
for(const folder of ['miniprogram','preview'])fs.cpSync(path.join(root,folder),path.join(build,'assets',folder),{recursive:true,filter:p=>!p.endsWith('.png')||folder==='miniprogram'});
fs.mkdirSync(path.join(build,'assets/android'),{recursive:true});
for(const name of ['index.html','android.css'])fs.copyFileSync(path.join(root,'android',name),path.join(build,'assets/android',name));
fs.copyFileSync(path.join(root,'android','ic_launcher.png'),path.join(build,'res/drawable/ic_launcher.png'));
const unsigned=path.join(build,'unsigned.apk'),aligned=path.join(build,'aligned.apk');
run(path.join(buildTools,'aapt.exe'),['package','-f','-M',path.join(root,'android/AndroidManifest.xml'),'-S',path.join(build,'res'),'-A',path.join(build,'assets'),'-I',platform,'-F',unsigned]);
run(java('javac'),['-encoding','UTF-8','--release','8','-classpath',platform,'-d',path.join(build,'classes'),...walk(path.join(root,'android/src')).filter(p=>p.endsWith('.java'))]);
run(java('java'),['-cp',path.join(buildTools,'lib/d8.jar'),'com.android.tools.r8.D8','--lib',platform,'--min-api','26','--output',path.join(build,'dex'),...walk(path.join(build,'classes')).filter(p=>p.endsWith('.class'))]);
run(java('jar'),['uf',unsigned,'-C',path.join(build,'dex'),'classes.dex']);
run(path.join(buildTools,'zipalign.exe'),['-f','-p','4',unsigned,aligned]);
const signing=path.join(root,'android/signing');fs.mkdirSync(signing,{recursive:true});
const secrets=path.join(signing,'signing.json'),keystore=path.join(signing,'meow-ledger.p12');
let credentials;
if(fs.existsSync(secrets)){credentials=JSON.parse(fs.readFileSync(secrets,'utf8'));if(!fs.existsSync(keystore))throw Error('Signing key missing: restore android/signing; do not create another key for updates');}
else {
  if(fs.existsSync(keystore))throw Error('Existing signing key has no password file. Restore signing.json.');
  credentials={alias:'meow-ledger',password:crypto.randomBytes(24).toString('hex')};
  fs.writeFileSync(secrets,JSON.stringify(credentials,null,2));
  run(java('keytool'),['-genkeypair','-keystore',keystore,'-storetype','PKCS12','-alias',credentials.alias,'-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Meow Ledger, OU=Android, O=Meow Ledger, C=CN','-storepass:env','MEOW_SIGN_PASS','-keypass:env','MEOW_SIGN_PASS'],{env:{...process.env,MEOW_SIGN_PASS:credentials.password}});
}
const apk=path.join(output,'meow-ledger-1.0.4.apk');
run(java('java'),['-jar',path.join(buildTools,'lib/apksigner.jar'),'sign','--ks',keystore,'--ks-key-alias',credentials.alias,'--ks-pass','env:MEOW_SIGN_PASS','--key-pass','env:MEOW_SIGN_PASS','--out',apk,aligned],{env:{...process.env,MEOW_SIGN_PASS:credentials.password}});
run(java('java'),['-jar',path.join(buildTools,'lib/apksigner.jar'),'verify','--verbose','--print-certs',apk]);
run(path.join(buildTools,'zipalign.exe'),['-c','-p','4',apk]);
const sha256=crypto.createHash('sha256').update(fs.readFileSync(apk)).digest('hex');
fs.writeFileSync(apk+'.sha256',sha256+'  '+path.basename(apk)+'\n');
console.log('APK: '+apk+'\nSHA256: '+sha256);
