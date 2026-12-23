// Build a read-only name index so the foreground service need not run a WebView.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../../app/src/main/assets');
const file=name=>fs.readFileSync(path.join(root,name),'utf8');
const sandbox={window:{}};
vm.runInNewContext(file('foods.js').replace('window.Foods={','window.foodLabels=entries.map(e=>e.labels);window.Foods={'),sandbox);
vm.runInNewContext(file('world.js').replace('window.WorldFoods={','window.worldLabels=[...exact].filter(e=>e[1]>=0).map(e=>e[0]);window.WorldFoods={'),sandbox);
const {Foods,WorldFoods,foodLabels,worldLabels}=sandbox.window;
global.window=global;global.Foods=Foods;require(path.join(root,'broad.js'));
const known=new Map(), norm=s=>s.trim().toLowerCase().replace(/\s+/g,' ');
for(const title of [...foodLabels.flat(),...worldLabels])if(title)known.set(norm(title),'+');
const labels=new Set([...file('offline/dishes.txt').split('\n'),...file('offline/produce.txt').split('\n')].map(norm));
let matched=0,help=0;
for(const name of labels) {
  if(!name||name.startsWith('/'))continue;
  if(Foods.resolve(name)||WorldFoods.resolve(name)){known.set(name,'+');matched++;continue}
  if(Broad.search(name,1).length||WorldFoods.search(name,1).length||Foods.search(name,1).length){
    known.set(name,'~');help++;
  }
}
const output=[...known.keys()].sort().map(name=>known.get(name)+'\t'+name+'\n').join('');
if(process.argv.includes('--verify')) require('node:assert/strict').equal(output===file('scan-labels.tsv'),true,'Rebuild scan-labels.tsv');
else fs.writeFileSync(path.join(root,'scan-labels.tsv'),output);
console.log({keys:known.size,matched,help});
