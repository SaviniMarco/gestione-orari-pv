'use strict';
// P1-4 / D-322 — controllo preventivo per reparto in «Prepara la settimana» (GOPV94Prepare.repartiCheck), dati SINTETICI.
// 1) reparto con minimo obbligatorio non copribile: mancanza certa, ore richieste/coperte/mancanti, alternative con effetto;
// 2) stesso reparto con minimo preferibile: «A rischio», non mancanza; 3) soglia raggiungibile: «Entro la soglia», nessuna
// alternativa; 4) persona abilitata a due reparti contata una volta sola; 5) nessuna modifica automatica al file.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
require(app('rotation93.js'));require(app('presidi95.js'));require(app('feasibility92.js'));const P=require(app('prepare94.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function pay({mode='hard',pct,min=4,people}){
 const chiuso={SAB:true,DOM:true},fasce={};for(const d of DAYS.slice(0,5))fasce[d]=[{dal:'09:00',al:'19:00',min,des:min}];
 const g={nome:'CALZATURE',fasce_v95:fasce,festivi_v95:[],modalita_v95:mode,vincolo_min_attivo:true,segue_curva_ingressi:false};if(pct)g.copertura_min_pct_v96=pct;
 const g2={nome:'ATTREZZI',fasce_v95:Object.fromEntries(DAYS.slice(0,5).map(d=>[d,[{dal:'09:00',al:'19:00',min:1,des:1}]])),festivi_v95:[],modalita_v95:'hard',vincolo_min_attivo:true,segue_curva_ingressi:false};
 return{week_start:'2027-03-01',config:{gran_slot:15,apertura_min:540,chiusura_min:1140,chiuso_gg:chiuso,presidio_min_default:0,ore_full_time:40,straordinario_b_attivo:true,straordinario_b_max_h:2,
  chiusura_policy:'riposo_tutti',apertura_min_chiavi:0,chiusura_min_chiavi:0,rules_v61:{limiti:{max_ore_giorno:8,min_ore_turno:3},vincoli:{}},vincoli:{}},
  gruppi_presidio:[g,g2],dipendenti:people.map(p=>({giorni_lav_contratto:5,riposi_min:2,reparti_abilitati:[],...p})),turni_esistenti:{},turni_manual_locked:{},turni_manual_preferred:{},presidio:{}};}
const ppl=[{nome:'C1',fte:40,gruppo_presidio:'CALZATURE'},{nome:'C2',fte:40,gruppo_presidio:'CALZATURE'},{nome:'C3',fte:40,gruppo_presidio:'CALZATURE'},
 {nome:'A1',fte:40,gruppo_presidio:'ATTREZZI'},{nome:'A2',fte:40,gruppo_presidio:'ATTREZZI',reparti_abilitati:['CALZATURE']}];
// 1) 4 persone × 10 h × 5 giorni = 200 h richieste; al massimo 8 h al giorno a testa: 5 persone × 40 h = 200 h, di cui 50 servono ad ATTREZZI
const p1=pay({people:ppl}),before=JSON.stringify(p1),r1=P.repartiCheck(p1),cz=r1.find(r=>r.reparto==='CALZATURE');
a.equal(cz.esito,'mancanza');a.equal(cz.ore_richieste,200);a.ok(cz.ore_mancanti>0&&cz.ore_coperte_max<200,JSON.stringify(cz));
a.ok(cz.ore_coperte_max<=160,'A2 non contato per intero in due reparti: '+cz.ore_coperte_max);
const k=cz.alternative.map(x=>x.k);a.deepEqual(k.slice(0,1),['soglia']);a.ok(k.includes('fasce')&&k.includes('abilita')&&k.includes('straord')&&k.includes('eccezione'),k.join());
a.match(cz.alternative.find(x=>x.k==='abilita').e,/A1/);a.match(cz.alternative.find(x=>x.k==='fasce').e,/mancano le ore: togli almeno/);
a.equal(JSON.stringify(p1),before,'nessuna modifica automatica');
const at=r1.find(r=>r.reparto==='ATTREZZI');a.ok(cz.ore_coperte_max+at.ore_coperte_max<=200,'totale coperto ≤ ore delle persone: '+(cz.ore_coperte_max+at.ore_coperte_max));
console.log(`PASS obbligatorio: mancanza certa CALZATURE ${cz.ore_coperte_max}/${cz.ore_richieste} h (${cz.perc_max}%), alternative: ${k.join(', ')}`);
// 2) preferibile
const r2=P.repartiCheck(pay({mode:'soft',people:ppl})).find(r=>r.reparto==='CALZATURE');a.equal(r2.esito,'rischio');
console.log('PASS preferibile: «A rischio», non mancanza certa');
// 3) soglia raggiungibile
const r3=P.repartiCheck(pay({pct:50,people:ppl})).find(r=>r.reparto==='CALZATURE');a.equal(r3.esito,'soglia',JSON.stringify(r3));a.deepEqual(r3.alternative,[]);
console.log(`PASS soglia 50%: «Entro la soglia» (massimo ${r3.perc_max}%), nessuna alternativa proposta`);
// 4) coperto
const r4=P.repartiCheck(pay({min:1,people:ppl})).find(r=>r.reparto==='CALZATURE');a.equal(r4.esito,'coperto');
console.log('PASS minimo 1: coperto al 100%');
