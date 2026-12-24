import {build} from 'esbuild'; import fs from 'node:fs';
const r=await build({entryPoints:['src/main.js'],bundle:true,minify:true,format:'esm',write:false,loader:{'.webp':'dataurl','.png':'dataurl'},legalComments:'none'});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');const html=fs.readFileSync('src/index.html','utf8').replace('/*BUNDLE*/',()=>js);fs.writeFileSync('index.html',html);console.log('index.html',(html.length/1e6).toFixed(2)+' MB');
