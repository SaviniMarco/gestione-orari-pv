'use strict';
// D-451 (Marco 02/01): minimi fissi prima di tutto. Controllo prima di Colab: turni necessari per i minimi fissi per fascia e
// persone pianificate a mano; dopo il calcolo: elenco dei minimi fissi non coperti. Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path'),app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));const P=global.GOPV95Presidi=require(app('presidi95.js'));const F=require(app('feasibility92.js'));
const pay=(obl,emps)=>({week_start:'2027-03-01',vorrei_v448:true,config:{gran_slot:15,apertura_min:540,chiusura_min:1200,chiuso_gg:{},presidio_min_default:0,ore_full_time:40,chiusura_policy:'riposo_tutti',
 apertura_min_chiavi:0,chiusura_min_chiavi:0,rules_v61:{limiti:{max_ore_giorno:8,min_ore_turno:3},vincoli:{}},vincoli:{}},
 gruppi_presidio:[{nome:'DIREZIONE',v395:true,modalita_v95:'soft',vincolo_min_attivo:true,festivi_v95:[],fasce_v95:Object.fromEntries(P.DAYS.map(d=>[d,[{dal:'',al:'',min:1,des:1,obl}]]))}],
 dipendenti:emps.map((x,i)=>({nome:'P'+i,fte:40,giorni_lav_contratto:5,riposi_min:2,reparti_abilitati:[],gruppo_presidio:'DIREZIONE',wk_disponibile:true,...x})),turni_esistenti:{},turni_manual_locked:{},turni_manual_preferred:{},presidio:{}});
const giorni=p=>F.analyze(p).problemi.filter(x=>/^Giorni di lavoro insufficienti/.test(x.tipo));
let L=giorni(pay(1,[{},{}]));a.equal(L.length,1);a.deepEqual([L[0].turni_richiesti,L[0].giorni_utilizzabili],[14,10]);a.match(L[0].perche,/minimo fisso di DIREZIONE/);
a.equal(giorni(pay(1,[{},{},{}])).length,0,'con tre persone i turni bastano');
L=giorni(pay(1,[{},{},{pianificazione:'manuale'}]));a.equal(L.length,1,'chi è pianificato a mano non riceve turni');a.equal(L[0].giorni_utilizzabili,10);
a.equal(giorni(pay(0,[{},{}])).length,0,'«se possibile»: nessun blocco');
// pianificata a mano con un turno già scritto: quel giorno conta, e non viene segnalata come ore non pianificabili
{const p=pay(0,[{},{pianificazione:'manuale'}]);a.equal(F.analyze(p).problemi.filter(x=>JSON.stringify(x).includes('P1')).length,0);
 const M=F.model(pay(1,[{pianificazione:'manuale'}]));a.equal(M.absence(M.emps[0],'LUN',600),'orario fatto a mano');}
console.log('PASS controllo prima di Colab: turni necessari e persone a mano');
const I=require(app('indicatori340.js'));
const t=I.minimiFissi({minimi_fissi_mancati:{ore_persona:2.5,per_reparto:{SCARPE:2,UOMO:.5},fasce:[{reparto:'UOMO',giorno:'LUN',da:'09:00',a:'09:30',mancano:1,fissi:1},{reparto:'SCARPE',giorno:'SAB',da:'12:00',a:'13:00',mancano:2,fissi:3}]}});
a.equal(t,'Minimi fissi non coperti: 2,5 ore (SCARPE 2, UOMO 0,5). Dove: SCARPE sab 12:00–13:00 (1 su 3); UOMO lun 09:00–09:30 (0 su 1)');
a.equal(I.minimiFissi({}),'');a.equal(I.minimiFissi({minimi_fissi_mancati:{ore_persona:0}}),'');
console.log('PASS elenco dei minimi fissi non coperti');
