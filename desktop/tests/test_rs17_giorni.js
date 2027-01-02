'use strict';
// RS-17 (revisione straordinaria 17/12): collaudo a 30 persone, Colab «nessuna soluzione» ma Prepara «nessuna impossibilità».
// Causa: MAGAZZINO presidiato 09–20 (DOM 10 h) con minimo 1 e massimo 8 h a persona al giorno = 2 turni al giorno, 14 nella
// settimana; le 3 persone abilitate (5 + 3 + 5 giorni di contratto) ne danno 13. Le ore bastano (90 h contro 76 h), i giorni no.
// Fixture SINTETICA ricavata dal negozio di collaudo (tests/fixtures/rs_negozio_seed.js, 30 persone) ridotta al solo reparto.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));const F=require(app('feasibility92.js'));
const base=()=>JSON.parse(require('fs').readFileSync(path.join(__dirname,'fixtures','rs17_magazzino.json'),'utf8'));
const giorni=p=>F.analyze(p).problemi.filter(x=>/^Giorni di lavoro insufficienti/.test(x.tipo));
let n=0;const ok=m=>{n++;console.log('PASS',m);};
{const r=F.analyze(base());a.equal(r.ok,false,'Prepara deve segnalare la settimana impossibile');const g=giorni(base());
 a.equal(g.length,1);a.equal(g[0].reparto,'MAGAZZINO');a.equal(g[0].turni_richiesti,14);a.equal(g[0].giorni_utilizzabili,13);a.equal(g[0].gravita,'impossibile');
 a.match(g[0].perche,/servono almeno 14 turni/);a.match(g[0].dove_correggere,/Può coprire anche/);
 ok('30 persone ridotto: MAGAZZINO 14 turni necessari, 13 giorni lavorabili -> impossibilità certa con causa e correzione');}
{const p=base();const e=JSON.parse(JSON.stringify(p.dipendenti[2]));e.nome='P00099';e.employee_id='I00099';p.dipendenti.push(e);
 a.equal(giorni(p).length,0);ok('controprova: una persona in più abilitata al magazzino -> nessuna segnalazione');}
{const p=base();p.dipendenti[1].giorni_lav_contratto=4;a.equal(giorni(p).length,0);ok('controprova: 4 giorni di contratto invece di 3 (14 giorni) -> nessuna segnalazione');}
{const p=base();p.config.rules_v61.limiti.max_ore_giorno=11;a.equal(giorni(p).length,0);ok('controprova: massimo 11 h al giorno (un turno copre la fascia) -> nessuna segnalazione');}
{const p=base();p.config.rules_v61.vincoli.riposi_minimi='soft';a.equal(giorni(p).length,0);
 const q=base();q.config.rules_v61.vincoli.max_ore_giorno='soft';a.equal(giorni(q).length,0);ok('riposi o massimo ore al giorno preferenziali -> controllo non applicato (non è più certo)');}
{const p=base();p.dipendenti[0].indisponibile_settimana=['LUN'];const g=giorni(p);a.equal(g.length,1);a.ok(g[0].giorni_utilizzabili<=13);
 ok('assenza di un giorno: segnalazione mantenuta, giorni utilizzabili non aumentano');}
{const P=require(app('prepare94.js'));const g=giorni(base())[0];const t=P.rowText(g);
 a.match(t,/Servono almeno 14 turni/);a.match(t,/massimo 8 h/);a.match(t,/13 giorni/);a.match(t,/Manca almeno 1 turno/);ok('riga di Prepara: '+t);}
console.log(`\n${n} gruppi di controlli superati`);
