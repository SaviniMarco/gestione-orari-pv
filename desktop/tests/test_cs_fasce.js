'use strict';
// Audit coerenza simultanea 14/12 §5: attività a fasce discontinue (esempio di Marco, Riassortimento):
// 07:30–08:15 ×3, 08:15–08:45 nessuno, 08:45–09:30 ×2, 14:15–14:45 ×1, 17:00–18:00 ×2 = 6,25 ore-persona.
// Le fasce restano separate (non un unico intervallo) in occorrenze, file per Colab, simulazione ferie e controllo finale;
// chi fa il riassortimento fino alle 09:30 è in vendita solo dalle 09:30. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));const R=global.GOPVRisorse=require(app('risorse100.js'));global.GOPV95Presidi=require(app('presidi95.js'));
const F=require(app('ferie100.js')),scen=require('./fixtures/cs_scenari.js');
const B=(da,a_,min)=>({da,a:a_,min,des:min,max:min});
function store(pmin){const S=scen('A2');const st=S.state;Object.assign(st.scheduler_cfg,{apertura:'09:00',chiusura:'19:00'});
 for(const g of Object.keys(st.scheduler_cfg.apertura_gg)){st.scheduler_cfg.apertura_gg[g]='09:00';st.scheduler_cfg.chiusura_gg[g]='19:00';}
 st.scheduler_cfg.presidio_min_default=pmin;st.scheduler_cfg.rules_v61.limiti.presidio_min_default=pmin;
 for(const n of Object.keys(st.turni_db))st.turni_db[n].fte=40;
 st.attivita_v100={rev:1,catalogo:[]};
 const r=R.upsert(st,R.blank({nome:'Riassortimento',modalita:'matrice',obbligatoria:true,ricorrenza:{tipo:'giorni',giorni:[],ogni_n:1,inizio:'',date:[],giorno_mese:1},
  matrice:{tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{LUN:[B('07:30','08:15',3),B('08:45','09:30',2),B('14:15','14:45',1),B('17:00','18:00',2)]}},
  persone:{obbligatorie:[],preferenziali:[],abilitate:Object.keys(st.turni_db),escluse:[],responsabili:[]}}));a.ok(r.ok,JSON.stringify(r.errors));return S;}
let n=0;const ok=m=>{n++;console.log('PASS',m);};
{const S=store(2),D=S.state,occ=R.occurrences(D,S.week,R.openFromCfg(D)).filter(o=>o.giorno==='LUN');
 a.equal(occ.length,1);a.deepEqual(occ[0].fasce.map(f=>[f.a,f.b,f.min]),[[450,495,3],[525,570,2],[855,885,1],[1020,1080,2]],'quattro fasce, nessuna unione');
 a.equal(occ[0].ore_persona_min,375,'6,25 ore-persona');
 const sb=R.solverBlock(D,{gran:15})[0],lun=sb.slot_min.filter(x=>x[0]==='LUN');
 a.equal(lun.reduce((t,x)=>t+x[2]*15,0),375,'file per Colab: 6,25 ore-persona, un quarto d\'ora per riga');
 a.ok(!lun.some(x=>x[1]>=495&&x[1]<525),'08:15–08:45 vuoto resta vuoto nel file per Colab');
 a.ok(!lun.some(x=>x[1]>=570&&x[1]<855),'09:30–14:15 vuoto');
 ok('fasce discontinue: 4 fasce separate, 6,25 ore-persona in occorrenze e file per Colab, vuoti 08:15–08:45 e 09:30–14:15 non riempiti');}
{// 4 persone, presidio 2 dalle 09: alle 09:00–09:30 servono 2 riassortimento + 2 vendita = 4. Con 1 in ferie manca 1
 // persona per 30 minuti (0,5 ore-persona), solo 09:00–09:30: non 08:45–09:00 (negozio chiuso) e non dopo le 09:30
 const S=store(2),r=F.simulate(S.state,{nome:'MARIO',dal:S.date,al:S.date},{alternative:0});
 const p=r.nuovi_problemi.find(x=>x.simultaneo&&x.date===S.date);a.ok(p,JSON.stringify(r.nuovi_problemi));
 a.equal(p.dal,'09:00');a.equal(p.al,'09:30');a.equal(p.persone_mancanti,1);a.equal(p.ore_persona,0.5);
 a.match(p.msg,/Riassortimento \(2\) e presidio vendita \(2\)\. Servono 4 persone contemporaneamente/);
 a.ok(!r.nuovi_problemi.some(x=>x.simultaneo&&x.dal==='07:30'),'07:30–08:15 ×3 con 3 persone: coperto');
 a.equal(r.settimane[0].prima.problemi.filter(x=>x.simultaneo).length,0,'con 4 persone nessuna mancanza');
 ok('chi fa il riassortimento fino alle 09:30 vende solo dalle 09:30: con 3 persone manca 1 persona 09:00–09:30 = 0,5 ore-persona (nessuna mancanza 08:45–09:00 e dopo)');}
{// 07:30–08:15 ×3 con 2 sole persone abilitate: mancanza solo in quella fascia (0,75 ore-persona), le altre fasce no
 const S=store(0);S.state.attivita_v100.catalogo[0].persone.abilitate=['LUCA','ANNA'];
 const w=F.weekCheck(S.state,S.week,null),L=w.problemi.filter(x=>x.simultaneo&&x.date===S.date);
 a.deepEqual(L.map(x=>[x.dal,x.al,x.persone_mancanti,x.ore_persona]),[['07:30','08:15',1,0.75]]);
 ok('3 persone richieste 07:30–08:15 e 2 abilitate: manca 1 persona per 45 minuti (0,75 ore-persona), solo in quella fascia');}
console.log(`\n${n} gruppi di controlli superati`);
