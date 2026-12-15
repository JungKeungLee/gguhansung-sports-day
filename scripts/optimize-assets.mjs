// Only process Vite's public copies. Keep source illustrations and sprite grids untouched.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const jobs = [];
for (const [folder, limit, pattern] of [
  ['characters', 320, /_(run|skill|ultimate|victory)\.webp$/],
  ['effects', 256, /^effect_(?!cutin|victory).*\.webp$/],
  ['gates', 520, /^race_.*\.webp$/],
]) {
  for (const name of await readdir('dist/' + folder)) {
    if (pattern.test(name)) jobs.push({path:'dist/'+folder+'/'+name,limit});
  }
}
let saved = 0, resized = 0;
async function worker() {
  while (jobs.length) {
    const {path,limit} = jobs.pop();
    const source = await readFile(path);
    const image = sharp(source);
    const {width,height,pages} = await image.metadata();
    if (pages > 1 || Math.max(width,height) <= limit) continue;
    const output = await image.resize(limit,limit,{fit:'inside'})
      .webp({quality:92,alphaQuality:100,smartSubsample:true}).toBuffer();
    if (output.length >= source.length) continue;
    await writeFile(path,output);
    saved += source.length - output.length;
    resized++;
  }
}
await Promise.all([worker(),worker()]);
console.log('Optimized', resized, 'images, saved', saved, 'bytes');
