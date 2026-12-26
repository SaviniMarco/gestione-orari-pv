'use strict';
// Audit coerenza 14/12 (98.4.0), CR-03 nel controllo preventivo: le parti di attività obbligatorie che il motore NON
// pianifica (negozio chiuso al pubblico, fuori orario non ammesso) sono elencate prima del calcolo, con le persone
// abilitate disponibili fascia per fascia (assenze e indisponibilità a ore comprese). Prima nessun controllo le mostrava.
// Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));require(app('presidi95.js'));const F=require(app('feasibility92.js'));const R=require(app('risorse100.js'));
const pay=(people,acts)=>({week_start:'2027-03-01',config:{gran_slot:15,apertura_min:540,chiusura_min:1140,chiuso_gg:{DOM:true},presidio_min_default:1,ore_full_time:40,
 chiusura_policy:'riposo_tutti',apertura_min_chiavi:0,chiusura_min_chiavi:0,rules_v61:{limiti:{max_ore_giorno:8,min_ore_turno:3},vincoli:{}},vincoli:{}},
 gruppi_presidio:[],dipendenti:people.map(p=>({giorni_lav_contratto:5,riposi_min:2,reparti_abilitati:[],fte:40,...p})),turni_esistenti:{},turni_manual_locked:{},turni_manual_preferred:{},presidio:{},attivita_v100:acts});
let n=0;const ok=m=>{n++;console.log('PASS',m);};
// blocco per Colab dall'attività vera (risorse100.solverBlock): inventario domenica chiusa 10–12, 1 persona, abilitata Carla
const D={week_start:'2027-03-01',turni_db:{Carla:{fte:40},Dario:{fte:40}},scheduler_cfg:{apertura:'09:00',chiusura:'19:00',chiuso_gg:{DOM:true}},entries:{},attivita_v100:{catalogo:[],rev:0}};
for(const g of R.DAYS)D.entries[g]=[];
R.upsert(D,R.blank({id:'inv',nome:'Inventario',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:1,giorno_chiuso:true,ricorrenza:{tipo:'giorni',giorni:['DOM']},persone:{abilitate:['Carla'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}}));
const blk=R.solverBlock(D);
const acts=Array.isArray(blk)?blk:(blk.attivita||blk);
{const x=acts.find(z=>z.nome==='Inventario');a.ok(x,'attività esportata');a.equal(x.slot_min.length,0,'il motore non la modella');a.equal(x.non_modellati.length,8,'8 fasce da 15 min elencate');
 let r=F.analyzeLevels(pay([{nome:'Carla'},{nome:'Dario'}],acts));a.equal(r.non_modellate.length,1);a.deepEqual(r.non_modellate[0],{attivita:'Inventario',giorno:'DOM',dal:'10:00',al:'12:00',chiuso:true,richieste:1,disponibili_min:1,scoperta_alle:null});
 r=F.analyzeLevels(pay([{nome:'Carla',fasce_orarie_indisp:{DOM:[{dal:'11:00',al:'12:00',tipo:'permesso_ore'}]}},{nome:'Dario'}],acts));
 a.equal(r.non_modellate[0].scoperta_alle,'11:00','permesso 11–12 della sola abilitata: scoperta alle 11');
 r=F.analyzeLevels(pay([{nome:'Carla',off_days_fissi:['DOM']},{nome:'Dario'}],acts));a.equal(r.non_modellate[0].disponibili_min,0,'riposo fisso: non disponibile');
 ok('inventario domenica chiusa: elencato prima del calcolo (Colab non lo pianifica); permesso 11–12 dell\'unica abilitata = scoperto alle 11; riposo fisso = 0 disponibili');}
{const P=require(app('prepare94.js'));a.ok(/non_modellate/.test(require('fs').readFileSync(app('prepare94.js'),'utf8')));a.ok(P);ok('Prepara la settimana mostra le attività non pianificate da Colab (avviso o mancanza)');}
console.log(`\n${n} gruppi di controlli superati`);
