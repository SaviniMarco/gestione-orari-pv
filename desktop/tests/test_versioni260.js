'use strict';
// T-263 (secondo collaudo, punto 21): versioni distinte di programma, notebook, motore, protocollo e protocollo dati;
// controllo di compatibilità prima del calcolo (motore/notebook) e prima dell'importazione (programma). Solo dati sintetici.
// Uso: node tests/test_versioni260.js
const A=require('node:assert/strict'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const msgs=[];globalThis.alert=m=>msgs.push(String(m));globalThis.confirm=()=>true;
const V=globalThis.GOPVVersion=require('../app/version.js');const R=require('../app/calcoli96.js');
const ok=m=>console.log('PASS',m);
const ENG=fs.readFileSync(path.join(__dirname,'../solver/presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'),'utf8');
const NB=JSON.parse(fs.readFileSync(path.join(__dirname,'../solver/1_APRI_QUESTO_SU_COLAB.ipynb'),'utf8'));
const nbText=NB.cells.map(c=>[].concat(c.source).join('')).join('\n');
const pkgSetup=fs.readdirSync(path.join(__dirname,'../setup')).map(f=>fs.readFileSync(path.join(__dirname,'../setup',f),'utf8')).join('\n');

// 1. quattro versioni distinte e coerenti con i file inclusi
A.match(V.version,/^\d+\.\d+\.\d+$/);
const build=[...ENG.matchAll(/^_V9\d_ENGINE_BUILD = '([^']+)'/gm)].map(m=>m[1]).at(-1);A.equal(build,V.solver.build,'motore dichiarato = motore incluso');
A.equal(+ENG.match(/^_V97_PROTOCOLLO_DATI = (\d+)/m)[1],V.solver.dati,'protocollo dati del programma = motore');
const acc=ENG.match(/^_V97_PROTOCOLLO_DATI_ACCETTATI = \(([^)]*)\)/m)[1].split(',').map(x=>+x.trim()).filter(Boolean);
A.ok(V.solver.dati_accettati.every(x=>acc.includes(x))&&acc.includes(V.solver.dati),'protocolli accettati coerenti');
A.ok(nbText.includes(`NOTEBOOK_VERSION = '${V.solver.notebook}'`),'notebook dichiarato = notebook incluso');
A.equal([].concat(NB.cells[2].source).join(''),ENG,'il notebook contiene esattamente il motore incluso');
A.equal(ENG.match(/^_V63_SOLVER_VERSION = '([^']+)'/m)[1],V.solver.engine,'nome del protocollo');
ok(`versioni distinte e coerenti: programma ${V.version} · notebook ${V.solver.notebook} · motore ${V.solver.build} · protocollo ${V.solver.engine} · dati PD-${V.solver.dati}`);
A.ok(/version\.js|GOPVVersion|AppVersion/.test(pkgSetup+fs.readFileSync(path.join(__dirname,'../../.github/workflows/desktop-windows.yml'),'utf8')),'setup legge la versione da version.js');
ok('installer: versione letta da version.js (fonte unica)');

// 2. file per Colab: dichiara il proprio protocollo dati
const p={week_start:'2027-03-01',solver_input_id:'solver-2027-03-01-x',config:{}};R.decoratePayload(p,{scheduler_cfg:{}});
A.deepEqual(p.versioni_v96,{desktop:V.version,protocollo:V.solver.engine,motore_atteso:V.solver.build,notebook_atteso:V.solver.notebook,protocollo_dati:V.solver.dati});
ok('file per Colab: programma, protocollo, protocollo dati, motore e notebook attesi');

// 3. motore: rifiuta un file con protocollo dati non accettato, accetta i file senza numero (95.0.0/96 = PD-2)
const py=`import importlib.util,pathlib,json
p=next(pathlib.Path('solver').glob('*.py'));sp=importlib.util.spec_from_file_location('m',p);m=importlib.util.module_from_spec(sp);sp.loader.exec_module(m)
bad=m.run_scheduler({'week_start':'2027-03-01','solver_input_id':'x','solver_engine_expected':m._V63_SOLVER_VERSION,'versioni_v96':{'protocollo_dati':99},'config':{},'dipendenti':[]})
print(json.dumps({'bad':[bad['solver_solution_mode'],bad['esito_v93']['importabile'],bad['esito_v93']['messaggio'],bad['turni']],
 'old':m._v97_check_input({'solver_engine_expected':m._V63_SOLVER_VERSION}),'cur':m._v97_check_input({'solver_engine_expected':m._V63_SOLVER_VERSION,'versioni_v96':{'protocollo_dati':m._V97_PROTOCOLLO_DATI}}),
 'proto':m._v97_check_input({'solver_engine_expected':'v74_X'}),
 'mem0':m._v97_memoria_summary({'week_start':'2026-12-14'}),
 'mem':m._v97_memoria_summary({'week_start':'2027-01-11','rotazioni_v62':{'rotazioni_history':{'2026-12-21':{},'2026-12-28':{},'2027-01-04':{},'2027-01-11':{},'2027-02-01':{}}}})}))`;
const r=JSON.parse(execFileSync(process.env.GOPV_TEST_PYTHON||'python3',['-c',py],{cwd:path.join(__dirname,'..')}).toString());
A.deepEqual(r.bad.slice(0,2),['ERRORE_TECNICO',false]);A.match(r.bad[2],/PD-99/);A.deepEqual(r.bad[3],{});
A.equal(r.old,null);A.equal(r.cur,null);A.match(r.proto,/crea un nuovo file/);
ok('motore: file PD-99 rifiutato prima del calcolo (ERRORE_TECNICO, non importabile, nessun turno), file 95.0.0/96 accettati');
A.equal(r.mem0.settimane_anno,0);A.match(r.mem0.avviso,/Nessuna settimana validata/);
A.deepEqual([r.mem.settimane_anno,r.mem.settimane_anno_precedente,r.mem.settimane_successive_ignorate,r.mem.ultima],[1,2,2,'2027-01-04']);
ok('motore: riepilogo dello storico nel risultato e nel notebook (0 settimane = avviso esplicito; settimana in calcolo e future ignorate; cambio anno)');
A.match(nbText,/_v97_check_input\(data\)/);A.match(nbText,/Storico rotazioni:/);
ok('notebook: controllo del protocollo dati prima del calcolo e riga «Storico rotazioni» con avviso');

// 4. programma: importazione rifiutata se il risultato ha un protocollo dati non accettato
const D={week_start:'2027-03-01',ui_v66:{}};
const raw=pd=>({solver_input_id:'solver-2027-03-01-z',week_start:'2027-03-01',solver_engine_version:V.solver.engine,...(pd==null?{}:{protocollo_dati:pd}),turni:{}});
msgs.length=0;A.equal(R.validate(raw(99),D),false);A.match(msgs.at(-1),/protocollo dati PD-99/);
for(const pd of [null,...V.solver.dati_accettati]){msgs.length=0;A.equal(R.validate(raw(pd),D),false);A.doesNotMatch(msgs.at(-1),/protocollo dati/);A.match(msgs.at(-1),/non risulta creato/);}
A.equal(R.dataProtocol({}),2);A.equal(R.dataProtocol({soluzioni:{A:{protocollo_dati:3}}}),3);
ok('programma: risultato PD-99 bloccato con spiegazione; PD-2 (motori v96.x) e PD-3 superano il controllo (poi registro dei calcoli, invariato)');
