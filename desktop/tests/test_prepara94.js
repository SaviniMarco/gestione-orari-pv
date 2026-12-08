'use strict';
// Fase 11 — «Prepara la settimana»: analisi senza browser, solo dati SINTETICI costruiti nel test.
// Casi della richiesta: ore e persone sono controlli diversi; reparti condivisi senza doppio conteggio; ore residue del
// reparto principale (impegno confermato vs preferenza); minimo vs obiettivo; straordinario della B; fisso con il solo
// modello A; griglia vuota = nessuna scopertura; etichette; righe unite per fascia nel formato richiesto.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
require(app('rotation93.js'));const F=require(app('feasibility92.js'));const P=require(app('prepare94.js'));const E=require(app('equity94.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
function pay({open=[540,1140],days=['LUN','MAR','MER','GIO','VEN'],storeMin=0,groups=[],people=[],extra={}}={}){
 const chiuso={};for(const d of DAYS)if(!days.includes(d))chiuso[d]=true;
 return{week_start:'2027-03-01',config:{gran_slot:15,apertura_min:open[0],chiusura_min:open[1],chiuso_gg:chiuso,presidio_min_default:storeMin,ore_full_time:40,
  straordinario_b_attivo:false,chiusura_policy:'riposo_tutti',apertura_min_chiavi:0,chiusura_min_chiavi:0,rules_v61:{limiti:{max_ore_giorno:8,min_ore_turno:3},vincoli:{}},vincoli:{}},
  gruppi_presidio:groups,dipendenti:people.map(p=>({giorni_lav_contratto:5,riposi_min:2,gruppo_presidio:'',reparti_abilitati:[],...p})),
  turni_esistenti:{},turni_manual_locked:{},turni_manual_preferred:{},presidio:{},...extra};}
const mancanze=r=>r.righe.filter(x=>x.categoria==='mancanza');

// 1. 50 ore richieste, 48 utilizzabili: almeno 2 ore mancanti (le persone per fascia bastano)
{const p=pay({open:[540,1140],storeMin:1,people:[{nome:'A',fte:24},{nome:'B',fte:24}]});
 const r=P.analyze(p,null);const m=mancanze(r);
 a.equal(r.stato,'Mancanza certa');a.equal(m.length,1,JSON.stringify(m.map(x=>x.testo)));
 a.match(m[0].testo,/^Settimana · Negozio · Servono 50 h-persona · Utilizzabili al massimo 48 h · Mancano almeno 2 h$/);
 a.ok(!r.righe.some(x=>x.giorno&&x.dal),'nessuna fascia scoperta: le persone per fascia bastano');
 console.log('PASS 50 h richieste, 48 utilizzabili: «'+m[0].testo+'»');
 // stessa settimana con straordinario della B (2 h a persona): mancanza certa nella A, copribile nella B
 const pb=JSON.parse(JSON.stringify(p));pb.config.straordinario_b_attivo=true;pb.config.straordinario_b_max_h=2;
 const rb=mancanze(P.analyze(pb,null))[0];a.match(rb.nota_b,/soluzione A .*soluzione B.*può essere coperta/);
 pb.config.straordinario_b_max_h=0.5;a.match(mancanze(P.analyze(pb,null))[0].nota_b,/Resta anche nella soluzione B/);
 console.log('PASS straordinario: con 2 h a persona la B può coprire, con 0,5 h no («'+rb.nota_b+'»)');}

// 2. Cassa 2 + Calzature 2 alla stessa ora, solo 3 persone abilitate a entrambi: carenza (separatamente bastano)
{const g=[{nome:'CASSA',min:2,segue_curva_ingressi:true,ore_dal:'17:00',ore_al:'19:00'},{nome:'CALZATURE',min:2,segue_curva_ingressi:true,ore_dal:'17:00',ore_al:'19:00'}];
 const ppl=['X','Y','Z'].map(n=>({nome:n,fte:8,gruppo_presidio:'CALZATURE',reparti_abilitati:['CASSA'],indennita_cassa:true}));
 const p=pay({days:['SAB'],open:[540,1260],groups:g,people:ppl});
 const r=P.analyze(p,null),m=mancanze(r);
 a.equal(m.length,1,JSON.stringify(m.map(x=>x.testo)));a.match(m[0].testo,/^Sabato 17–19 · (Cassa|Calzature) · Minimo 2 · Al massimo 1 disponibile · Manca 1 persona$/);
 for(const keep of ['CASSA','CALZATURE']){const q=JSON.parse(JSON.stringify(p));q.gruppi_presidio=q.gruppi_presidio.filter(x=>x.nome===keep);a.equal(mancanze(P.analyze(q,null)).length,0,keep+' da solo è copribile');}
 console.log('PASS cassa 2 + calzature 2 con 3 persone condivise: «'+m[0].testo+'»; ciascun reparto da solo è copribile');
 // chi lavora in cassa conta anche nel minimo del negozio: minimo PV 3 + cassa 2 + calzature 1 con 3 persone = ok
 const q=JSON.parse(JSON.stringify(p));q.config.presidio_min_fasce={SAB:{_min_default:0,'17:00':3,'18:00':3}};q.gruppi_presidio[1].min=1;
 a.equal(mancanze(P.analyze(q,null)).length,0,'il minimo del negozio non si somma ai minimi di reparto');
 console.log('PASS minimo negozio 3 con cassa 2 + calzature 1 e 3 persone: nessuna mancanza (le persone in reparto contano nel negozio)');}

// 3. 40 h utilizzabili, 20 già impegnate (turni bloccati) nel principale: al massimo 20 residue nel secondario
{const grid=(a,b)=>{const g={};for(const d of ['MER','GIO','VEN']){g[d]={};for(let h=a;h<b;h++)g[d][String(h).padStart(2,'0')+':00']=1;}return g;};
 const g=[{nome:'CALZATURE',min:0,segue_curva_ingressi:false},{nome:'TESSILE',min:0,segue_curva_ingressi:false,presidio_ore_attivo:true,presidio_ore:grid(9,15)}];
 const row={nome:'ROSSI',e1:'09:00',u1:'13:00',e2:'14:00',u2:'20:00',gruppo:'CALZATURE'};// 10 h
 const p=pay({open:[540,1260],groups:g,people:[{nome:'ROSSI',fte:40,gruppo_presidio:'CALZATURE',reparti_abilitati:['TESSILE']}],extra:{turni_manual_locked:{LUN:[row],MAR:[row]}}});
 p.config.rules_v61.limiti.max_ore_giorno=10;
 // tessile 09-15 MER-VEN = 18 h <= 20 residue: nessuna carenza oraria
 a.equal(mancanze(P.analyze(p,null)).length,0,JSON.stringify(mancanze(P.analyze(p,null)).map(x=>x.testo)));
 p.gruppi_presidio[1].presidio_ore=grid(9,17);// 8 h x 3 = 24 h > 20 residue
 const m=mancanze(P.analyze(p,null)).find(x=>x.ore_mancanti!=null);
 a.ok(m,'carenza tessile con 20 h residue');a.match(m.testo,/Tessile · Servono 24 h-persona · Utilizzabili al massimo 20 h · Mancano almeno 4 h/);
 // se le 20 h sono solo PREFERENZE (turni preferiti), non sono già occupate: nessuna carenza oraria
 const pr=JSON.parse(JSON.stringify(p));pr.turni_manual_preferred=pr.turni_manual_locked;pr.turni_manual_locked={};
 a.equal(mancanze(P.analyze(pr,null)).filter(x=>x.ore_mancanti!=null).length,0,'preferenza != impegno');
 console.log('PASS 40 h con 20 h già bloccate nel principale: «'+m.testo+'»; con le stesse 20 h solo preferite nessuna carenza');}

// 4. minimo 2, obiettivo 3, massimo disponibile 2: solo «Obiettivo a rischio»
{const p=pay({days:['SAB'],open:[540,1260],storeMin:2,people:[{nome:'A',fte:40,giorni_lav_contratto:1},{nome:'B',fte:40,giorni_lav_contratto:1}]});
 p.dipendenti.forEach(e=>{e.fte=12;});p.config.rules_v61.limiti.max_ore_giorno=12;
 p.presidio={SAB:{'17:00':3,'18:00':3}};
 const r=P.analyze(p,null);
 a.equal(mancanze(r).length,0,JSON.stringify(mancanze(r).map(x=>x.testo)));a.equal(r.stato,'Obiettivo a rischio');
 const o=r.righe.find(x=>x.categoria==='obiettivo');a.match(o.testo,/^Sabato 17–19 · Negozio · Obiettivo 3 · Al massimo 2 disponibili · Minimo 2 raggiungibile$/);
 console.log('PASS minimo 2, obiettivo 3, massimo 2: «'+o.testo+'» (nessuna mancanza certa)');}

// 5. griglia vuota: nessuna scopertura dichiarata se le persone ci sono; «Nessuna impossibilità evidente»
{const p=pay({storeMin:2,people:[{nome:'A',fte:40},{nome:'B',fte:40},{nome:'C',fte:40},{nome:'D',fte:40}]});
 const r=P.analyze(p,null);a.equal(r.stato,'Nessuna impossibilità evidente',JSON.stringify(r.righe.map(x=>x.testo)));a.equal(r.righe.length,0);
 console.log('PASS griglia ancora vuota con persone sufficienti: «Nessuna impossibilità evidente», nessuna fascia scoperta');}

// 6. dipendente fisso con il solo modello A: nessun dato mancante, disponibilità limitata ai suoi orari
{const db={};for(const d of ['LUN','MAR','MER','GIO','VEN'])db[d]={A:{e1:'09:00',u1:'13:00'},B:{e1:'',u1:''},C:{}};
 const p=pay({storeMin:1,people:[{nome:'FISSO',fte:20,fisso:true,db},{nome:'FLEX',fte:40}]});
 const r=P.analyze(p,null);a.equal(r.dati,0,JSON.stringify(r.righe.map(x=>x.testo)));
 const M=F.model(p);a.equal(M.absence(p.dipendenti[0],'LUN',600),null);a.equal(M.absence(p.dipendenti[0],'LUN',900),'fuori dal turno fisso');
 // 10 h di apertura x 5 giorni = 50 h: FLEX 40 h + FISSO 20 h (solo mattina) -> pomeriggio 13-19 (30 h) coperto solo da FLEX: ok
 a.equal(mancanze(r).length,0,JSON.stringify(mancanze(r).map(x=>x.testo)));
 const q=JSON.parse(JSON.stringify(p));q.dipendenti[0].db={};const rq=P.analyze(q,null);
 a.ok(rq.righe.some(x=>x.categoria==='dati'&&/fisso senza turno/.test(x.testo)),'fisso senza nessun modello: dato da completare');
 console.log('PASS fisso con il solo modello A: nessun dato mancante (B e C non richiesti), disponibile solo 09-13; senza modelli: «Dati da completare»');}

// 7. formato e unione delle fasce consecutive con la stessa causa
{const g=[{nome:'CASSA',min:3,segue_curva_ingressi:true,ore_dal:'17:00',ore_al:'19:00'}];
 const ppl=['A','B'].map(n=>({nome:n,fte:8,gruppo_presidio:'CASSA',indennita_cassa:true}));
 const r=P.analyze(pay({days:['SAB'],open:[540,1260],groups:g,people:ppl}),null),m=mancanze(r);
 a.equal(m[0].testo,'Sabato 17–19 · Cassa · Minimo 3 · Al massimo 2 disponibili · Manca 1 persona');a.equal(m.filter(x=>x.giorno==='SAB'&&x.dal).length,1);
 console.log('PASS riga unica per fascia: «'+m[0].testo+'»');}

// 8. equità: nuovo assunto senza debito, part-time non penalizzato per le ore, quota su settimane lavorate
{const H={};['2027-01-04','2027-01-11','2027-01-18','2027-01-25','2027-02-01','2027-02-08'].forEach((w,i)=>H[w]={dipendenti:{FT:{giorni:5,domeniche:1},PT:{giorni:3,domeniche:i%3===0?1:0},MIX:{giorni:5,domeniche:i%2}}});
 H['2026-12-28']={dipendenti:{FT:{giorni:5,domeniche:0}}};// anno di riferimento 2026: escluso
 H['2027-03-08']={dipendenti:{FT:{giorni:5,domeniche:0}}};// settimana futura: esclusa
 const s=E.stats(H,[{nome:'FT'},{nome:'PT'},{nome:'MIX'},{nome:'NUOVO'}],'2027-03-01','DOM');
 a.equal(s.settimane,6);a.equal(s.per.FT.lavorate,6);a.equal(s.per.FT.consecutive,6);a.equal(s.per.NUOVO.debito,0);a.equal(s.per.NUOVO.nuovo,true);
 a.ok(s.per.FT.debito>0&&s.per.PT.debito<0,'debito misurato sulle domeniche, non sulle ore di contratto');
 console.log(`PASS equità: storico 6 settimane (anno precedente e future escluse); FT debito ${s.per.FT.debito.toFixed(2)}, PT ${s.per.PT.debito.toFixed(2)}, nuovo assunto 0`);}

// Un'esclusione dal presidio consente di destinare il tempo del direttore, non di concedere la competenza.
{const old=global.D, legacy=(require(app('coverage92.js')),global.GOPV92Coverage);
 try{for(const reparto of ['CASSA','CASSE RAPIDE']){
  const payload=pay({days:['SAB'],groups:[{nome:reparto,solo_cassa:true}],people:[
    {nome:'Direttore',fte:40,escluso_presidio:true},{nome:'Vice',fte:40,escluso_presidio:true,reparti_abilitati:[reparto]}]});
  const f={giorno:'SAB',dal:'14:00',al:'17:00',reparto};
  for(const ui of [P,legacy]){const rows=ui.candidates(payload,f);a.equal(rows.find(c=>c.nome==='Direttore').ok,false);a.equal(rows.find(c=>c.nome==='Vice').ok,true);}
  global.D={week_start:payload.week_start,coperture_forzate_v92:{[payload.week_start]:[{...f,nome:'Direttore'}]}};
  a.throws(()=>legacy.applyToPayload(payload),/Direttore non abilitato/);
  global.D.coperture_forzate_v92[payload.week_start][0].nome='Vice';legacy.applyToPayload(payload);
  a.equal(payload.turni_manual_locked.SAB[0].reparti_assegnati[0].gruppo,reparto);
 }}finally{if(old===undefined)delete global.D;else global.D=old;}
 console.log('PASS cassa: candidati ed export verificano la competenza anche per gli esclusi');}

// Ricontrollo dello stato dopo import: una decisione vecchia non rende valida la cassa.
{const week='2026-12-07',name='Direttore',f={nome:name,giorno:'SAB',dal:'17:00',al:'19:00',reparto:'CASSA'};
 const db={escluso_presidio:true,gruppo_presidio:'VENDITA',fte:6};
 const d={week_start:week,scheduler_cfg:{apertura:'14:00',chiusura:'20:00'},turni_db:{[name]:db},gruppi_presidio:[{nome:'CASSA',min_persone:1}],coperture_forzate_v92:{[week]:[f]},entries:{SAB:[{dipendente:name,e1:'14:00',u1:'20:00',reparti_assegnati:[{da:f.dal,a:f.al,gruppo:'CASSA',forzata:true}]}]}};
 const audit=()=>require(app('week-audit83.js')).forState(d);
 const codes=()=>audit().auditSchedule().errors.map(e=>e.code);
 const at17=()=>audit().coverage('SAB').slots.find(x=>x.time==='17:00').groups.CASSA.have;
 a.ok(codes().includes('COMPETENZA_REPARTO'));a.equal(at17(),0);
 db.reparti_abilitati=['CASSA'];a.ok(!codes().includes('COMPETENZA_REPARTO'));a.equal(at17(),1);
 d.coperture_forzate_v92[week]=[];a.ok(codes().includes('COPERTURA_NON_CONFERMATA'));a.equal(at17(),0);
 console.log('PASS controllo finale e conteggi: serve competenza cassa e decisione attiva');}

// Collaudo 95.0.0: reparto «DA ASSEGNARE» o non esistente = dato da completare (non blocca), anche se escluso dal presidio.
{const g=[{nome:'CASSA',min:0}];
 const p=pay({groups:g,people:[{nome:'OK',fte:40,gruppo_presidio:'CASSA'},{nome:'NUOVA',fte:24,gruppo_presidio:'DA ASSEGNARE',escluso_presidio:true},{nome:'VUOTO',fte:24,gruppo_presidio:''}]});
 const r=P.analyze(p,null),t=r.righe.filter(x=>/reparto da assegnare/.test(x.testo)).map(x=>x.testo).sort();
 a.deepEqual(t,['NUOVA · reparto da assegnare','VUOTO · reparto da assegnare']);a.ok(r.righe.every(x=>x.categoria!=='mancanza'||!/reparto/.test(x.testo)));
 const q=pay({people:[{nome:'SOLO',fte:40,gruppo_presidio:''}]});a.ok(!P.analyze(q,null).righe.some(x=>/reparto da assegnare/.test(x.testo)),'negozio senza reparti: nessun avviso');
 console.log('PASS reparto «DA ASSEGNARE» o vuoto segnalato come dato da completare (non blocca)');}
