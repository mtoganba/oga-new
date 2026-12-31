import {zipSync} from "fflate";
import {cp,rm,mkdir,copyFile,readFile,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import path from "node:path";
const here=fileURLToPath(new URL('.',import.meta.url));
const root=path.resolve(here,'..'),work=path.join(here,'.stage');
await rm(work,{recursive:true,force:true});
await mkdir(work,{recursive:true});
for(const item of ['src','public','tsconfig.json','tsconfig.node.json','tsconfig.app.json','index.html','vite.config.ts']){
  await cp(path.join(root,'oga/frontend',item),path.join(work,item),{recursive:true});
}
await cp(path.join(here,'src'),path.join(work,'src'),{recursive:true});
for(const f of ['LiberationSerif-Regular.ttf','LICENSE_LIBERATION']){
  await copyFile(path.join(root,'oga/backend/apps/cabinet/fonts',f),path.join(work,'public',f));
}
// Only the blank public fields are included. No source document or author metadata is bundled.
const template=path.join(root,'oga/backend/apps/cabinet/assets/execution');
await writeFile(path.join(work,'public/execution.docx'),zipSync({
  '[Content_Types].xml':await readFile(path.join(template,'content-types.xml')),
  '_rels/.rels':await readFile(path.join(template,'rels.xml')),
  'word/document.xml':await readFile(path.join(template,'document.xml')),
}));
// The stand imports a local demo adapter. Do not proxy requests or use production environment files.
await writeFile(path.join(work,'vite.config.ts'), 'import react from "@vitejs/plugin-react"; export default {plugins:[react()],envPrefix:"OGA_STAND_"};\n');
// Модели стенда импортируют друг друга с расширением .ts, чтобы тесты запускались без сборки.
const tsconfig=path.join(work,'tsconfig.app.json');
await writeFile(tsconfig,(await readFile(tsconfig,'utf8')).replace('"noEmit": true,','"noEmit": true,\n    "allowImportingTsExtensions": true,'));
// GitHub Pages отдаёт сайт из подпапки и не знает адресов приложения: пути относительные, раздел хранится после #.
const pages=process.argv.includes('--pages');
if(pages){
  const edit=async(file,...pairs)=>{
    const f=path.join(work,file);
    let text=await readFile(f,'utf8');
    for(const [from,to] of pairs){
      if(!text.includes(from))throw Error(file+': не найдено '+from);
      text=text.replaceAll(from,to);
    }
    await writeFile(f,text);
  };
  await edit('vite.config.ts',['{plugins','{base:"./",plugins']);
  await edit('index.html',['<head>','<head>\n  <meta name="robots" content="noindex, nofollow">']);
  await edit('src/main.tsx',['BrowserRouter','HashRouter']);
  await edit('src/components/Shell.tsx',['"/saq-logo.png"','"./saq-logo.png"']);
  await edit('src/audit/print.ts',["'/LiberationSerif","'./LiberationSerif"]);
  await edit('src/audit/store.ts',["'/execution.docx'","'./execution.docx'"],
    ["location.assign('/checks')","location.hash='/checks';location.reload()"],["redirectTo:'/checks'","redirectTo:'#/checks'"]);
}
const run=(bin,args,cwd=work)=>execFileSync(process.execPath,[bin,...args],{cwd,stdio:'inherit'});
run(path.join(here,'node_modules/typescript/bin/tsc'),['-b']);
run(path.join(here,'node_modules/vite/bin/vite.js'),['build']);
if(pages){
  const out=path.join(root,'var/pages');
  await rm(out,{recursive:true,force:true});
  await cp(path.join(work,'dist'),out,{recursive:true});
  await writeFile(path.join(out,'.nojekyll'),'');
  process.exit(0);
}
const site=path.join(root,'dist');
// Keep the December personal stand available at /legacy/ without touching its data.
run(path.join(root,'scripts/build.mjs'),[],root);
const legacy=path.join(work,'dist/legacy');
await cp(site,legacy,{recursive:true});
for(const file of ['index.html','app.js','client.js']){
  const f=path.join(legacy,file);
  const html=(await readFile(f,'utf8')).replace(/"(\/(?:runtime\.json|demo\.json|prints\/|saq\.svg|style\.css|execution\.css|app\.js))"/g,'"/legacy$1"');
  await writeFile(f,html);
}
await rm(site,{recursive:true,force:true});
await cp(path.join(work,'dist'),site,{recursive:true});
