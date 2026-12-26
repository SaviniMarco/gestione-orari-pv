// Audit coerenza simultanea 14/12: falsi verdi della simulazione ferie di una versione (giorni con mancanza certa trovata dal
// verificatore per enumerazione di tests/test_cs_verificatore.js ma senza errori). Uso: node tests/bench/cs_confronto_versioni.js <cartella app>
// confronto a livello di giorno: verificatore per enumerazione contro weekCheck di una versione (cartella app in argv[2])
const path=require('path'),APP=process.argv[2];
global.GOPVDisp=require(path.join(APP,'disponibilita100.js'));global.GOPVRisorse=require(path.join(APP,'risorse100.js'));global.GOPV95Presidi=require(path.join(APP,'presidi95.js'));
const F=require(path.join(APP,'ferie100.js'));
const src=require('fs').readFileSync('/home/user/gestione-orari-pv/desktop/tests/test_cs_verificatore.js','utf8');
const body=src.slice(src.indexOf('function rng'),src.indexOf('// ---------- confronto'));
const {gen,slotSpec,enumerate,hh,toMin,OPEN,CLOSE,DATE,W}=new Function('F',"const W='2027-03-01',DATE=W,OPEN=540,CLOSE=780;"+body+';return {gen,slotSpec,enumerate,hh,toMin,OPEN,CLOSE,DATE,W};')(F);
let days=0,inf=0,fg=0,fr=0;
for(let seed=1;seed<=5000;seed++){const D=gen(seed);const w=F.weekCheck(D,W,null);const rep=w.problemi.some(p=>p.date===DATE&&p.livello==='errore'&&p.tipo!=='ore_settimana'&&p.tipo!=='ore_giorno');
 const S=new Set();for(let s=OPEN;s<CLOSE;s+=15)S.add(s);for(const x of D.attivita_v100.catalogo)for(let s=toMin(x.ora_da);s<toMin(x.ora_a);s+=15)S.add(s);
 let bad=false;for(const sl of S){if(!enumerate(slotSpec(D,sl)).keyFeasible){bad=true;break;}}
 days++;if(bad)inf++;if(bad&&!rep)fg++;}
console.log(APP,'giorni',days,'con mancanza certa',inf,'non segnalati (falsi verdi)',fg);
