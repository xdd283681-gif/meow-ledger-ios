const fs=require('node:fs');const path=require('node:path');const sharp=require('sharp');
const dir=path.resolve(__dirname,'../miniprogram/assets');
Promise.all(fs.readdirSync(dir).filter(f=>f.endsWith('.svg')).map(f=>sharp(path.join(dir,f)).png().toFile(path.join(dir,f.replace('.svg','.png'))))).then(()=>console.log('PNG assets generated.')).catch(e=>{console.error(e);process.exit(1)});
