'use strict';
// D-418…D-421 (terzo calcolo vero, Marco 24/12 «Sistema tutto»): conteggio dei minimi, confronto, testi. Dati sintetici.
const a=require('node:assert/strict'),A=require('../app/week-audit83.js'),C=require('../app/confronto414.js');
const mk=(regola,gd={})=>({week_start:'2027-01-04',turni_db:{},entries:{},gruppi_presidio:[{nome:'UOMO',min_persone:2,...gd}],
 scheduler_cfg:{presidio_min_default:0,rules_v61:{vincoli:{presidio_min_reparto:regola,presidio_min_generale:'hard'}}}});
const conta=D=>{const x=A.forState(D),c=x.coverage('LUN');return {dentro:c.slots.some(s=>s.groups.UOMO),obbl:c.slots.reduce((t,s)=>t+(s.groups.UOMO?.obbligatorie||0),0),errori:x.auditSchedule().errors.filter(e=>e.code==='REPARTO_MINIMO').length};};
const hard=conta(mk('hard')),off=conta(mk('off')),soft=conta(mk('soft')),spento=conta(mk('hard',{modalita_v95:'off'}));
a.ok(hard.dentro&&hard.obbl>0&&hard.errori>0,JSON.stringify(hard));
a.deepEqual(off,{dentro:false,obbl:0,errori:0});a.deepEqual(spento,{dentro:false,obbl:0,errori:0});
a.ok(soft.dentro&&soft.obbl===0&&soft.errori===0,JSON.stringify(soft));
console.log('PASS D-420 minimo di reparto spento: non contato, come nel controllo finale; preferibile = mostrato ma non obbligatorio');
const r=x=>C.ripartenza({ottimizzazione_v91:{ripartenza_v418:x}},{P1:'ANNA'});
// D-446: quanto manca alla copertura massima
const mx=x=>C.massimo({ottimizzazione_v91:{massimo_v446:x}});a.equal(C.massimo({}),'');a.match(mx({ore_mancanti:0,ore_obiettivo:865,dimostrato:true}),/al massimo: in ogni fascia/);
a.match(mx({ore_mancanti:6.25,ore_obiettivo:865,dimostrato:false}),/mancano 6,25 ore su 865[\s\S]*non ha dimostrato/);a.match(mx({ore_mancanti:6,ore_obiettivo:865,dimostrato:true}),/massimo possibile con le tue regole/);
a.equal(C.ripartenza({}),'');a.equal(r({turni_in_griglia:0}),'');
a.match(r({turni_in_griglia:120,turni_tenuti:119,riuscita:true,cambiati:[{nome:'P1',giorno:'MER'}]}),/119 turni su 120 erano ancora validi\. Non lo era: ANNA mer\./);
a.match(r({turni_in_griglia:120,turni_tenuti:0,riuscita:false}),/non è riuscito a ripartire/);
console.log('PASS D-418 la finestra dice da dove è ripartito il calcolo, con i nomi veri');
const T=C.text({motivi:['1,1 punti in meno sull’obiettivo per fascia'],compenso:'le giornate con una pausa oltre un’ora sono 6 invece di 46'},'A');
a.match(T,/copre meno.*1,1 punti.*In compenso.*6 invece di 46/);
console.log('PASS D-420 avviso con un solo confronto e con quello che migliora');
