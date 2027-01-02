'use strict';
// Esegue l'intera suite (JS + Python) e scrive tests/results/summary.{json,md}.
// Uso: node tests/run_all.js [filtro]   — variabili: GOPV_TEST_PYTHON (interprete con ortools+reportlab).
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const dir=__dirname,root=path.resolve(dir,'..'),filter=process.argv[2]||'';
const py=process.env.GOPV_TEST_PYTHON||'python3';
const out=process.env.GOPV_TEST_RESULTS_DIR?path.resolve(process.env.GOPV_TEST_RESULTS_DIR):path.join(dir,'results');fs.mkdirSync(out,{recursive:true});
// GOPV_TEST_ONLY / GOPV_TEST_EXCLUDE: elenchi di nomi esatti separati da virgola (CircleCI: test di prestazione del motore in uno step a parte)
const list=v=>(process.env[v]||'').split(',').map(x=>x.trim()).filter(Boolean),only=list('GOPV_TEST_ONLY'),excl=list('GOPV_TEST_EXCLUDE');
const all=fs.readdirSync(dir).filter(f=>/^test_.*\.(js|py)$/.test(f)&&f.includes(filter)&&(!only.length||only.includes(f))&&!excl.includes(f)).sort();
// GOPV_TEST_PARTE="i/n" (CircleCI, piano Free: un job dura al massimo 1 ora): la suite si divide in n parti
// deterministiche e bilanciate per durata (tests/durate.json, secondi misurati; nuovi test = 60 s). Nessun test escluso:
// ogni file sta in una e una sola parte.
const part=/^(\d+)\/(\d+)$/.exec(process.env.GOPV_TEST_PARTE||'');
let files=all;
if(part){const i=+part[1],n=+part[2];let dur={};try{dur=JSON.parse(fs.readFileSync(path.join(dir,'durate.json'),'utf8'));}catch{}
 const load=Array(n).fill(0),pick={};for(const f of [...all].sort((a,b)=>((dur[b]??60)-(dur[a]??60))||a.localeCompare(b))){let k=0;for(let j=1;j<n;j++)if(load[j]<load[k])k=j;load[k]+=dur[f]??60;pick[f]=k+1;}
 files=all.filter(f=>pick[f]===i);console.log(`Parte ${i} di ${n}: ${files.length} file su ${all.length}, durata stimata ${Math.round(load[i-1]/60)} min`);}
function hasPythonDeps(){const r=spawnSync(py,['-c','import ortools,reportlab,openpyxl'],{encoding:'utf8'});return r.status===0;}
const pyOk=files.some(f=>f.endsWith('.py'))&&hasPythonDeps();
const results=[];
for(const f of files){
 const started=Date.now();let skip=null;
 if(f.endsWith('.py')&&!pyOk)skip='Python con ortools, reportlab e openpyxl non disponibile (GOPV_TEST_PYTHON)';
 if(["test_multinegozio832.js","test_browser86.js"].includes(f)&&!hasPythonDeps())skip="richiede Python con ortools, reportlab e openpyxl (GOPV_TEST_PYTHON)";
 if(skip){results.push({file:f,status:'SKIP',reason:skip,ms:0});console.log('SKIP',f,'—',skip);continue;}
 const cmd=f.endsWith('.py')?[py,[path.join('tests',f)]]:[process.execPath,['--no-warnings',path.join('tests',f)]];
 const r=spawnSync(cmd[0],cmd[1],{cwd:root,encoding:'utf8',timeout:15*60*1000,env:{...process.env,TZ:process.env.TZ||'Europe/Rome',GOPV_TEST_PYTHON:py},maxBuffer:64*1024*1024});
 const ms=Date.now()-started,ok=r.status===0;
 const log=(r.stdout||'')+(r.stderr||'');fs.writeFileSync(path.join(out,f+'.log'),log);
 const passes=(log.match(/^(PASS|OK)\b/gm)||[]).length;
 results.push({file:f,status:ok?'PASS':'FAIL',ms,passes,exit:r.status,signal:r.signal||null});
 console.log((ok?'PASS':'FAIL').padEnd(5),f.padEnd(40),(ms/1000).toFixed(1)+'s',passes+' controlli');
 if(!ok)console.log(log.split('\n').slice(-25).join('\n'));
}
// GOPV_TEST_RIPROVA=1 (CircleCI, se Marco lo decide): un file fallito si riesegue UNA volta. Se al secondo giro passa
// è «INSTABILE»: non blocca, ma resta nel riepilogo e nel registro con il log del primo fallimento (niente nascosto).
if(process.env.GOPV_TEST_RIPROVA==='1')for(const r of results.filter(x=>x.status==='FAIL')){
 const f=r.file,cmd=f.endsWith('.py')?[py,[path.join('tests',f)]]:[process.execPath,['--no-warnings',path.join('tests',f)]];
 const t0=Date.now(),r2=spawnSync(cmd[0],cmd[1],{cwd:root,encoding:'utf8',timeout:15*60*1000,env:{...process.env,TZ:process.env.TZ||'Europe/Rome',GOPV_TEST_PYTHON:py},maxBuffer:64*1024*1024});
 fs.writeFileSync(path.join(out,f+'.riprova.log'),(r2.stdout||'')+(r2.stderr||''));
 if(r2.status===0){r.status='INSTABILE';r.reason='fallito al primo giro, passato alla ripetizione (log: '+f+'.log)';}
 console.log((r2.status===0?'INSTABILE':'FAIL').padEnd(9),f.padEnd(40),((Date.now()-t0)/1000).toFixed(1)+'s ripetizione');}
const sum=s=>results.filter(r=>r.status===s).length;
const summary={date:new Date().toISOString(),node:process.version,platform:process.platform,pass:sum('PASS'),fail:sum('FAIL'),skip:sum('SKIP'),results};
fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(summary,null,2));
fs.writeFileSync(path.join(out,'summary.md'),`| File | Esito | Tempo | Controlli |\n|---|---|---|---|\n`+results.map(r=>`| ${r.file} | ${r.status}${r.reason?' ('+r.reason+')':''} | ${(r.ms/1000).toFixed(1)} s | ${r.passes??''} |`).join('\n')+`\n\n**Totale:** ${summary.pass} PASS, ${summary.fail} FAIL, ${summary.skip} SKIP · Node ${process.version} · ${process.platform}\n`);
const unst=results.filter(r=>r.status==='INSTABILE').map(r=>r.file);summary.instabili=unst;
console.log(`\nTotale: ${summary.pass} PASS, ${summary.fail} FAIL, ${summary.skip} SKIP${unst.length?`, ${unst.length} INSTABILI`:''}`);
for(const r of results.filter(x=>x.status==='FAIL'))console.log('TEST FALLITO: '+r.file);
for(const f of unst)console.log('TEST INSTABILE (passato alla ripetizione): '+f);
// In CI (GOPV_REQUIRE_ALL=1) un test saltato è un errore: nessun controllo può sparire in silenzio.
process.exitCode=summary.fail||(process.env.GOPV_REQUIRE_ALL==='1'&&summary.skip)?1:0;
