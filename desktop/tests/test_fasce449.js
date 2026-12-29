'use strict';
// D-449 (Marco 29/12): minimo e «vorrei» per fascia, ognuno fisso o con discesa al 90%, 80%…; valori di una sola settimana;
// ore che non bastano lette prima di Colab; controllo finale con la stessa quota; minimi spenti riaccesi «se possibile».
// Dati SINTETICI.
const a=require('node:assert/strict'),path=require('path'),app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));const P=global.GOPV95Presidi=require(app('presidi95.js'));const F=require(app('feasibility92.js')),W=require(app('week-audit83.js'));
global.GOPVWeekAudit=W;global.GOPVUI={esc:String,fmt:String,DAYS:P.DAYS,screen(){},go:()=>''};global.document=undefined;
let n=0;const ok=m=>{n++;console.log('PASS',m);};
const fa=(min,des,x={})=>({dal:'',al:'',min,des,obl:0,...x});
// 1) regole
{const f=fa(2,3);a.equal(P.regolaMin(f),0);P.setRegola(f,'min',100);a.deepEqual(P.norma(f),{min:2,des:3,obl:2,pm:0,pd:0});
 P.setRegola(f,'min',80);P.setRegola(f,'des',90);a.deepEqual(P.norma(f),{min:2,des:3,obl:0,pm:80,pd:90});
 P.setRegola(f,'des',100);a.deepEqual(P.norma(f),{min:3,des:3,obl:3,pm:0,pd:0},'vorrei fisso = tutto obbligatorio');
 P.setRegola(f,'des',0);P.setRegola(f,'min',0);a.deepEqual(P.norma(f),{min:2,des:3,obl:0,pm:0,pd:0});
 P.setRegola(f,'min',100);P.setPersone(f,'min',4);a.deepEqual([f.min,f.des,f.obl],[4,4,4],'minimo fisso: segue il numero nuovo');
 a.equal(P.norma(fa(2,2,{vp:80})).pd,0,'senza «vorrei» oltre il minimo la percentuale non serve');ok('regola per fascia: fisso, percentuale, se possibile');}
// 2) solo per una settimana
{const p={...P.blank(),fasce:{FERIALI:[fa(1,2)],SAB:[],DOM:[],FESTIVI:'DOM'}};const no=()=>false;
 P.rivedi(p,'2027-03-01').fasce.FERIALI[0].min=2;a.equal(p.fasce.FERIALI[0].min,1,'la base non cambia');
 P.setRegola(p.settimane['2027-03-01'].fasce.FERIALI[0],'min',80);
 let w=P.weekFasce(p,'2027-03-01',no).fasce.LUN[0];a.deepEqual([w.min,w.pct_min],[2,80]);a.equal(P.weekFasce(p,'2027-03-01',no).fasce.MAR[0].k,w.k,'stessa fascia tutti i feriali: una sola quota');
 w=P.weekFasce(p,'2027-03-08',no).fasce.LUN[0];a.deepEqual([w.min,w.pct_min],[1,undefined]);
 P.tornaBase(p,'2027-03-01');a.equal(p.settimane,undefined);ok('valori di una settimana: base intatta, ritorno alla base');}
// 3) ore prima di Colab: 3 persone da 20 h, reparto aperto 50 h, minimo 2 = 100 h, ne hanno 60
const pay=(f,people=3)=>({week_start:'2027-03-01',vorrei_v448:true,config:{gran_slot:15,apertura_min:540,chiusura_min:1140,chiuso_gg:{SAB:true,DOM:true},presidio_min_default:0,ore_full_time:40,chiusura_policy:'riposo_tutti',
 apertura_min_chiavi:0,chiusura_min_chiavi:0,rules_v61:{limiti:{max_ore_giorno:8,min_ore_turno:3},vincoli:{}},vincoli:{}},
 gruppi_presidio:[{nome:'DONNA',v395:true,modalita_v95:'soft',vincolo_min_attivo:true,segue_curva_ingressi:true,festivi_v95:[],fasce_v95:Object.fromEntries(P.DAYS.slice(0,5).map(d=>[d,[{dal:'',al:'',obl:0,k:'FERIALI#1',...f}]]))}],
 dipendenti:Array.from({length:people},(_,i)=>({nome:'P'+i,fte:20,giorni_lav_contratto:5,riposi_min:2,reparti_abilitati:[],gruppo_presidio:'DONNA'})),turni_esistenti:{},turni_manual_locked:{},turni_manual_preferred:{},presidio:{}});
const ore=pl=>F.analyze(pl).problemi.filter(p=>/^Ore insufficienti per il/.test(p.tipo));
{let L=ore(pay({min:2,des:2,pct_min:80}));a.equal(L.length,1,JSON.stringify(L));a.match(L[0].tipo,/minimo · DONNA/);
 a.equal(ore(pay({min:2,des:2,pct_min:60})).length,0,'60 h su 100: al 60% ci sta');
 L=ore(pay({min:1,des:2,obl:1,pct_des:80}));a.equal(L.length,1);a.match(L[0].tipo,/vorrei/);a.equal(ore(pay({min:1,des:2,obl:1,pct_des:60})).length,0);
 a.equal(ore(pay({min:2,des:2})).length,0,'se possibile: nessun blocco');ok('le ore bastano? 80% no, 60% sì, per minimo e «vorrei»');}
// 4) controllo finale: 1 persona 09–13 su 2 chieste = 50%
{const D=(f)=>({week_start:'2027-03-01',turni_db:{A:{fte:20,giorni_lav_contratto:5,gruppo_presidio:'DONNA'}},gruppi_presidio:[{nome:'DONNA',presidio_v95:{...P.blank(),versione:2,fasce:{FERIALI:[f],SAB:[],DOM:[],FESTIVI:'DOM'}}}],
  entries:Object.fromEntries(P.DAYS.map(g=>[g,g==='LUN'?[{dipendente:'A',_grp:'DONNA',dept:'DONNA',e1:'09:00',u1:'13:00'}]:[]])),
  scheduler_cfg:{gran_slot:15,apertura:'09:00',chiusura:'13:00',chiuso_gg:{MAR:true,MER:true,GIO:true,VEN:true,SAB:true,DOM:true},presidio_min_default:0,rules_v61:{vincoli:{presidio_min_reparto:'hard'},limiti:{apertura_min_chiavi:0,chiusura_min_chiavi:0}}}});
 const q=f=>{const r=W.forState(D(f)).auditSchedule();return [...r.errors||[],...r.warnings||[]].filter(e=>e.code==='REPARTO_COPERTURA_RIDOTTA').map(e=>e.message);};
 const e=q(fa(2,2,{mp:80}));a.equal(e.length,1,JSON.stringify(e));a.match(e[0],/50% del minimo.*almeno il 80%/);a.equal(q(fa(2,2,{mp:50})).length,0);
 a.match(q(fa(1,2,{obl:1,vp:90}))[0],/«vorrei»/);ok('controllo finale: quota della fascia non raggiunta = da correggere');}
// 5) minimi spenti in passato
{global.window=undefined;require(app('settimana449.js'));const S=global.GOPVSettimana449;const D={scheduler_cfg:{rules_v61:{vincoli:{presidio_min_reparto:'off'}}},gruppi_presidio:[{nome:'DONNA',presidio_v95:{...P.blank(),versione:2,pianificato:true,attivo:true,fasce:{FERIALI:[fa(2,3,{obl:2})],SAB:[],DOM:[],FESTIVI:'DOM'}}}]};
 a.equal(S.accendiMinimi(D),true);a.equal(D.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto,'hard');const f=D.gruppi_presidio[0].presidio_v95.fasce.FERIALI[0];a.deepEqual([f.min,f.obl],[2,0],'accesi ma non bloccanti');
 a.equal(S.accendiMinimi(D),false,'una volta sola');a.match(S.notaMinimi(D),/DONNA/);S.minimi(D,'fissi');a.equal(f.obl,2,'«Rendili fissi» riporta le obbligatorie');a.equal(S.notaMinimi(D),'');
 const E={scheduler_cfg:{rules_v61:{vincoli:{presidio_min_reparto:'hard'}}}};a.equal(S.accendiMinimi(E),false);E.scheduler_cfg.rules_v61.vincoli.presidio_min_reparto='off';a.equal(S.accendiMinimi(E),false,'spenti dopo per scelta: restano spenti');ok('minimi spenti: riaccesi «se possibile», avviso e scelta');}
// 6) divisione delle persone tra i reparti: stessi casi del motore (tests/test_quote448_motore.py)
{const v={CASSA:{min:2,des:4,cassa:true},SOPPALCO:{min:1,des:4},UOMO:{min:1,des:1},SCARPE:{min:1,des:3},DONNA:{min:1,des:1}},q=t=>Object.values(P.riparto(t,v));
 a.deepEqual(q(6),[2,1,1,1,1]);a.deepEqual(q(14),[3,3,2,3,3]);a.deepEqual(q(30),[4,8,6,6,6]);ok('persone divise: prima i minimi, poi i «vorrei», poi in parti uguali');}
// 7) minimi fissi e curva insieme oltre le ore: 50 h al minimo 1 fisso, curva 2 per 1 ora al giorno = 55 h, ne hanno 60 o 40
{const con=(f,n)=>{const p=pay(f,n);for(const d of P.DAYS.slice(0,5))p.presidio[d]={'17:00':2};return F.minimiECurva(p);};
 a.deepEqual(con({min:1,des:1,obl:1},3),{curva:10,minimi:50,insieme:55,ore:60,mancano:0});a.equal(con({min:1,des:1,obl:1},2).mancano,15);
 a.equal(con({min:1,des:1,obl:0},2).mancano,0,'«se possibile» non toglie ore alla curva');ok('minimi fissi e curva insieme: ore che mancheranno di sicuro');}
console.log(`\n${n} gruppi di controlli superati`);
