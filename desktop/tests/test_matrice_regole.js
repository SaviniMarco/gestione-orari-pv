'use strict';
// Blocco D (revisione straordinaria 17/12): matrice delle regole (docs/MATRICE_REGOLE.md). Guardia: ogni vincolo
// predefinito «obbligatorio» deve essere applicato dal motore (stesso codice del notebook Colab) e dal controllo finale,
// salvo le eccezioni dichiarate (solo motore / solo esportazione Zucchetti / regole di sicurezza con codice proprio).
const a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const app=f=>fs.readFileSync(path.join(__dirname,'..','app',f),'utf8');
const html=app('index.html'),i=html.indexOf('window._v61DefaultRules=function(){return {'),blk=html.slice(i,html.indexOf('window._v61DefaultSolverStrategy=',i));
const sec=n=>Object.fromEntries([...new RegExp(n+':\\{([^}]*)\\}').exec(blk)[1].matchAll(/([a-z0-9_]+):('?[^,']*'?)/g)].map(m=>[m[1],m[2].replace(/'/g,'')]));
const V=sec('vincoli');a.ok(Object.keys(V).length>=30,'regole predefinite lette');
const engine=fs.readFileSync(path.join(__dirname,'..','solver','presidio_scheduler_engine_v74_memoria_rotazioni_certificata.py'),'utf8');
const audit=app('week-audit83.js'),zuc=app('zucchetti95.js');
const has=(s,k)=>new RegExp('\\b'+k+'\\b').test(s);
// regole di sicurezza: nel controllo finale hanno un codice proprio, sempre bloccante
const SAFETY={riposo_11h:'RIPOSO_11H',max_ore_continue:'SEGMENTO_OLTRE_6H',domeniche_riposo:'DOMENICHE_RIPOSO_MESE',indisponibilita:'INDISPONIBILITA_ORA',ferie_malattia_permessi:'ABS',formazione_fuori_pv:'FORMAZIONE',zucchetti_matricola:'MATRICOLA_MANCANTE'};
const ENGINE_ONLY=new Set(['turni_manual_locked']),EXPORT_ONLY=new Set(['zucchetti_matricola','zucchetti_causale','zucchetti_orari']);
const miss=[];
for(const [k,v] of Object.entries(V)){if(v!=='hard')continue;
 if(!EXPORT_ONLY.has(k)&&!has(engine,k))miss.push(k+': motore');
 if(!ENGINE_ONLY.has(k)&&!has(audit,k)&&!(SAFETY[k]&&audit.includes(SAFETY[k]))&&!(EXPORT_ONLY.has(k)&&has(zuc,k)))miss.push(k+': controllo finale');}
a.deepEqual(miss,[],'regole obbligatorie scoperte');
console.log('PASS '+Object.values(V).filter(v=>v==='hard').length+' regole obbligatorie predefinite: applicate da motore e controllo finale (o esportazione Zucchetti / codice di sicurezza)');
// il notebook Colab contiene lo stesso motore del file Python usato dal programma
const nb=fs.readFileSync(path.join(__dirname,'..','solver','1_APRI_QUESTO_SU_COLAB.ipynb'),'utf8');
const builds=[...engine.matchAll(/^_V\d+_ENGINE_BUILD\s*=\s*['"]([^'"]+)['"]/gm)],m=builds[builds.length-1];// l'ultima assegnazione è quella in uso (identità completa: test_notebook84.py)
if(m){a.ok(nb.includes(m[1]),'notebook con la stessa build del motore ('+m[1]+')');console.log('PASS notebook Colab e motore del programma: stessa build '+m[1]);}
else console.log('NOTE build del motore non trovata nel file: confronto notebook non eseguito');
// la matrice documentata contiene tutte le regole
const doc=fs.readFileSync(path.join(__dirname,'..','..','docs','MATRICE_REGOLE.md'),'utf8');
a.deepEqual(Object.keys(V).filter(k=>!doc.includes('`'+k+'`')),[],'regole mancanti in docs/MATRICE_REGOLE.md');
console.log('PASS docs/MATRICE_REGOLE.md elenca tutte le '+Object.keys(V).length+' regole');
