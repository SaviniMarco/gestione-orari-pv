'use strict';
// Audit coerenza risorse 14/12 (98.4.0, 8ac006e): ferie predittive. Anomalie CR-01 (permessi a ore contati come giornata),
// CR-02 (attività controllate solo all'inizio), CR-03 (attività nei giorni chiusi ignorate), CR-04 (regole chiavi «off»
// ancora applicate). Dati SINTETICI. Ogni caso indica il valore atteso e quello che restituiva la 98.4.0.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVDisp=require(app('disponibilita100.js'));global.GOPVRisorse=require(app('risorse100.js'));
const F=require(app('ferie100.js')),R=global.GOPVRisorse;
const P=(x={})=>({fte:40,giorni_lav_contratto:5,gruppo_presidio:'V',...x});
const W='2027-03-01';// lunedì
function store(over={}){return {week_start:W,scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{DOM:true},presidio_min_default:1,
  rules_v61:{limiti:{apertura_min_chiavi:1,chiusura_min_chiavi:1,max_ore_giorno:8}}},
 turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({chiavi_apertura:true,chiavi_chiusura:true}),Carla:P(),Dario:P()},
 ferie_annuali:{},gruppi_presidio:[],entries:{},...over};}
const setEv=(D,n,date,e)=>{const y=date.slice(0,4);((D.ferie_annuali[y]=D.ferie_annuali[y]||{})[n]=D.ferie_annuali[y][n]||{})[date]=e;};
const req=(n,date,dal,al,tipo='permesso_ore')=>({nome:n,dal:date,al:date,tipo,fascia_dal:dal,fascia_al:al});
const after=r=>r.settimane[0].dopo;
let n=0;const ok=m=>{n++;console.log('PASS',m);};

// ---------- CR-01 permessi a ore: 4 × 40 h = 160 h ----------
{const D=store();a.equal(F.weekCheck(D,W,null).ore_disponibili,160);
 for(const [dal,al,exp] of [['10:00','12:00',158],['11:00','12:00',159],['14:00','15:00',159],['10:00','10:15',159.75],['10:00','10:30',159.5]]){
  const r=F.simulate(D,req('Carla','2027-03-02',dal,al));a.equal(after(r).ore_disponibili,exp,`permesso ${dal}–${al}: atteso ${exp} (98.4.0: 152)`);}
 ok('permesso 10–12 = 158, 11–12 = 159, 14–15 = 159, 15 min = 159,75, 30 min = 159,5 (98.4.0: 152 in tutti i casi)');}
// più permessi nello stesso giorno e permessi sovrapposti: le fasce si uniscono, nessuna doppia sottrazione
{const D=store();setEv(D,'Carla','2027-03-02',{tipo:'permesso_ore',fasce_orarie:[{dal:'10:00',al:'11:00'},{dal:'15:00',al:'16:00'}]});
 a.equal(F.weekCheck(D,W,null).ore_disponibili,158,'due fasce da 1 h = 2 h');
 setEv(D,'Carla','2027-03-02',{tipo:'permesso_ore',fasce_orarie:[{dal:'10:00',al:'12:00'},{dal:'11:00',al:'13:00'}]});
 a.equal(F.weekCheck(D,W,null).ore_disponibili,157,'10–12 e 11–13 sovrapposte = 3 h, non 4');
 // richiesta simulata sopra un permesso già registrato lo stesso giorno: vale la richiesta (sostituisce), non si sommano
 setEv(D,'Carla','2027-03-02',{tipo:'permesso_ore',fascia_dal:'10:00',fascia_al:'11:00'});
 a.equal(after(F.simulate(D,req('Carla','2027-03-02','10:00','12:00'))).ore_disponibili,158,'stessa giornata: nessuna doppia sottrazione');
 ok('più permessi nello stesso giorno (2 h), sovrapposti (3 h e non 4), richiesta sopra un permesso esistente (2 h, non 3)');}
// indisponibilità oraria: non scala le ore di contratto, ma la persona non c'è in quella fascia
{const D=store();setEv(D,'Carla','2027-03-02',{tipo:'indisp_oraria',fascia_dal:'09:00',fascia_al:'13:00'});
 a.equal(F.weekCheck(D,W,null).ore_disponibili,160,'indisponibilità oraria: ore di contratto invariate');
 a.equal(after(F.simulate(D,req('Carla','2027-03-03','09:00','13:00','indisp_oraria'))).ore_disponibili,160);
 ok('indisponibilità oraria: 160 h (le ore dovute non cambiano), richiesta di indisponibilità idem');}
// part-time, giorno di riposo, giorno chiuso, giornata intera
{const D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({chiavi_apertura:true,chiavi_chiusura:true}),Carla:P({fte:20,giorni_lav_contratto:4,off_days_fissi:['LUN']}),Dario:P()}});
 a.equal(F.weekCheck(D,W,null).ore_disponibili,140);
 a.equal(after(F.simulate(D,req('Carla','2027-03-02','10:00','11:30'))).ore_disponibili,138.5,'part-time: 1,5 h');
 a.equal(after(F.simulate(D,req('Carla','2027-03-01','10:00','11:00'))).ore_disponibili,140,'giorno di riposo fisso: nessun effetto');
 a.equal(after(F.simulate(D,req('Carla','2027-03-07','10:00','11:00'))).ore_disponibili,140,'domenica chiusa: nessun effetto');
 a.equal(after(F.simulate(D,{nome:'Carla',dal:'2027-03-02',al:'2027-03-02',tipo:'ferie'})).ore_disponibili,135,'giornata intera part-time = 20/4 = 5 h');
 ok('part-time 20 h: permesso 1,5 h = 138,5; riposo fisso e domenica chiusa = nessun effetto; giornata intera = 5 h');}
// stato: richiesta annullata o respinta non incide; ripristino = stesso valore di prima
{const D=store();const before=F.weekCheck(D,W,null);setEv(D,'Carla','2027-03-02',{tipo:'ferie',stato:'annullato'});
 a.equal(F.weekCheck(D,W,null).ore_disponibili,160,'annullata: 160');setEv(D,'Carla','2027-03-02',{tipo:'ferie',stato:'respinto'});a.equal(F.weekCheck(D,W,null).ore_disponibili,160);
 setEv(D,'Carla','2027-03-02',{tipo:'ferie',stato:'approvato'});a.equal(F.weekCheck(D,W,null).ore_disponibili,152);
 delete D.ferie_annuali['2027'].Carla['2027-03-02'];a.deepEqual(F.weekCheck(D,W,null),before,'ripristino: tutti i valori come prima');
 ok('annullata/respinta = nessun effetto; approvata = −8; tolta = tutti gli indicatori come prima');}
// richiesta in attesa a ore: si simula con la sua fascia (prima: giornata intera)
{const D=store();setEv(D,'Carla','2027-03-02',{tipo:'permesso_ore',stato:'da_approvare',fascia_dal:'10:00',fascia_al:'11:00'});
 const q=F.pendingRequest(D,'Carla','2027-03-02');a.deepEqual(q,{nome:'Carla',dal:'2027-03-02',al:'2027-03-02',tipo:'permesso_ore',fasce_orarie:[{dal:'10:00',al:'11:00'}]});
 a.equal(F.weekCheck(D,W,null).ore_disponibili,160,'in attesa: non ancora tolta');a.equal(after(F.simulate(D,q)).ore_disponibili,159,'simulata: 1 h');
 ok('permesso a ore in attesa: simulato con la sua fascia (159), non come giornata (152)');}
// settimana con orario in griglia: minuti della richiesta dentro il turno (pausa e fuori turno = 0)
{const D=store();D.entries={MAR:[{dipendente:'Carla',e1:'09:00',u1:'13:00',e2:'14:00',u2:'18:00'}]};
 let r=F.simulate(D,req('Carla','2027-03-02','13:00','14:00'));a.deepEqual(r.turno_in_griglia,[{data:'2027-03-02',turno_min:480,nel_turno_min:0}],'durante la pausa');
 r=F.simulate(D,req('Carla','2027-03-02','12:00','15:00'));a.equal(r.turno_in_griglia[0].nel_turno_min,120,'spezzato: 12–13 e 14–15');
 r=F.simulate(D,req('Carla','2027-03-02','19:00','20:00'));a.equal(r.turno_in_griglia[0].nel_turno_min,0,'fuori dal turno');
 a.equal(F.simulate({...store(),week_start:'2027-03-08'},req('Carla','2027-03-02','10:00','11:00')).turno_in_griglia.length,0,'settimana senza orario: solo stima');
 ok('orario in griglia: permesso in pausa 0 min, su turno spezzato 120 min, fuori turno 0; settimana vuota = solo stima');}
// presidio: un permesso a ore non toglie la persona per tutto il giorno, solo nella sua fascia
{const D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Bruno:P({chiavi_apertura:true,chiavi_chiusura:true})}});D.scheduler_cfg.presidio_min_default=2;
 let r=F.simulate(D,req('Bruno','2027-03-02','14:00','15:00'));
 a.ok(r.nuovi_problemi.some(p=>p.tipo==='persone'&&/MAR 02\/03 14:00–15:00: presidio vendita \(2\)\. Servono 2 persone contemporaneamente; utilizzabile soltanto Anna\. Bruno permesso 14:00–15:00\..*scoperto: presidio vendita 1\/2/.test(p.msg)),JSON.stringify(r.nuovi_problemi));
 a.equal(after(r).days[1].disponibili,2,'in servizio quel giorno: 2 (98.4.0: 1)');
 D.scheduler_cfg.presidio_min_fasce={MAR:{'14:00':1}};r=F.simulate(D,req('Bruno','2027-03-02','14:00','15:00'));
 a.ok(!r.nuovi_problemi.some(p=>p.tipo==='persone'),'presidio 1 alle 14: coperto da Anna; '+JSON.stringify(r.nuovi_problemi));
 ok('presidio per fascia: permesso 14–15 con presidio 2 = scoperto solo alle 14:00; con presidio 1 alle 14 nessun problema');}

// ---------- CR-02 attività controllate su tutta la durata ----------
const SC=(x={})=>R.blank({id:'sc',nome:'Scarico merce',modalita:'fissa',ora_da:'10:00',ora_a:'12:00',persone_min:1,persone_desiderate:1,persone_max:1,
 ricorrenza:{tipo:'giorni',giorni:['MAR']},persone:{abilitate:['Carla'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]},...x});
const actIss=r=>r.nuovi_problemi.filter(p=>p.tipo==='attivita');
{const D=store();R.upsert(D,SC());
 for(const [dal,al,red] of [['10:00','12:00',true],['11:00','12:00',true],['10:30','11:00',true],['11:45','12:00',true],['09:00','10:00',false],['12:00','13:00',false]]){
  const r=F.simulate(D,req('Carla','2027-03-02',dal,al));a.equal(actIss(r).length>0,red,`permesso ${dal}–${al}: ${red?'scoperta':'coperta'} ${JSON.stringify(actIss(r))}`);
  if(red)a.equal(r.esito,'rosso');}
 const m=actIss(F.simulate(D,req('Carla','2027-03-02','11:00','12:00')))[0].msg;a.match(m,/Scarico merce .*11:00/,m);
 ok('scarico 10–12, unica abilitata: permesso 10–12, 11–12 (98.4.0: verde), 10:30–11, ultimi 15 min = rosso; 9–10 e 12–13 (agli estremi) = nessun problema');}
// due persone che si alternano (sostituzione consentita) e che non possono (continuità obbligatoria sull'intera fascia)
{const D=store();R.upsert(D,SC({persone:{abilitate:['Carla','Dario'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}}));
 setEv(D,'Dario','2027-03-02',{tipo:'permesso_ore',fascia_dal:'10:00',fascia_al:'11:00'});
 let r=F.simulate(D,req('Carla','2027-03-02','11:00','12:00'));a.equal(actIss(r).length,0,'Carla 10–11 + Dario 11–12: coperta '+JSON.stringify(actIss(r)));
 R.upsert(D,SC({persone:{abilitate:['Carla','Dario'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]},continuita:'obbligatoria',blocco_min_min:120}));
 r=F.simulate(D,req('Carla','2027-03-02','11:00','12:00'));a.ok(actIss(r).some(p=>/stessa persona/.test(p.msg)),JSON.stringify(actIss(r)));
 ok('alternanza consentita: coperta; continuità obbligatoria con blocco 2 h: nessuno copre tutta la fascia = rosso');}
// responsabile obbligatorio, persona obbligatoria
{const D=store();R.upsert(D,SC({persone_min:2,persone_desiderate:2,persone_max:2,responsabili_min:1,persone:{abilitate:['Carla','Dario','Bruno'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:['Bruno']}}));
 let r=F.simulate(D,req('Bruno','2027-03-02','11:30','12:00'));a.ok(actIss(r).some(p=>/responsabil/.test(p.msg)),JSON.stringify(actIss(r)));
 R.upsert(D,SC({persone:{abilitate:['Carla','Dario'],obbligatorie:['Dario'],preferenziali:[],escluse:[],responsabili:[]}}));
 r=F.simulate(D,req('Dario','2027-03-02','11:00','12:00'));a.ok(actIss(r).some(p=>/Dario.*obbligatoria/.test(p.msg)),JSON.stringify(actIss(r)));
 ok('responsabile unico in permesso 11:30–12: segnalato; persona obbligatoria in permesso: segnalata');}
// matrice a fasce multiple con numero variabile di persone; attività a cavallo dell'apertura e dopo la chiusura
{const D=store();R.upsert(D,R.blank({id:'ri',nome:'Riassortimento',modalita:'matrice',ricorrenza:{tipo:'giorni',giorni:[]},persone:{abilitate:['Carla','Dario'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]},
  matrice:{tipo:'fabbisogno',giorni:{MAR:[{da:'10:00',a:'11:00',min:2,des:2,max:2},{da:'15:00',a:'16:00',min:1,des:1,max:2}]}}}));
 let r=F.simulate(D,req('Carla','2027-03-02','15:00','16:00'));a.equal(actIss(r).length,0,'pomeriggio 1 persona: Dario basta');
 r=F.simulate(D,req('Carla','2027-03-02','10:45','11:00'));a.ok(actIss(r).some(p=>/Riassortimento.*10:45/.test(p.msg)),JSON.stringify(actIss(r)));
 R.upsert(D,SC({id:'pre',nome:'Pulizie',ora_da:'08:00',ora_a:'09:30'}));R.upsert(D,SC({id:'post',nome:'Chiusura cassa',ora_da:'20:30',ora_a:'21:30'}));
 r=F.simulate(D,req('Carla','2027-03-02','08:30','09:00','indisp_oraria'));a.ok(actIss(r).some(p=>/Pulizie/.test(p.msg)),'prima dell\'apertura: '+JSON.stringify(actIss(r)));
 r=F.simulate(D,req('Carla','2027-03-02','21:00','21:30','indisp_oraria'));a.ok(actIss(r).some(p=>/Chiusura cassa/.test(p.msg)),'dopo la chiusura: '+JSON.stringify(actIss(r)));
 ok('matrice 2 fasce: 2 persone alle 10 scoperte per un permesso 10:45–11; 1 alle 15 coperta; attività 8–9:30 e 20:30–21:30 controllate fuori orario');}
// attività flessibile (fascia con durata) e monte ore: non impossibile se ricollocabile
{const D=store();R.upsert(D,R.blank({id:'fl',nome:'Cambi prezzo',modalita:'fascia',ora_da:'09:00',ora_a:'13:00',durata_min:120,persone_min:1,persone_desiderate:1,persone_max:1,
  ricorrenza:{tipo:'giorni',giorni:['MAR']},persone:{abilitate:['Carla'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}}));
 let r=F.simulate(D,req('Carla','2027-03-02','09:00','11:00'));a.equal(actIss(r).length,0,'11–13 ancora libero: ricollocabile '+JSON.stringify(actIss(r)));
 r=F.simulate(D,req('Carla','2027-03-02','10:00','12:00'));a.ok(actIss(r).some(p=>/Cambi prezzo/.test(p.msg)),'nessun blocco di 2 h libero: '+JSON.stringify(actIss(r)));
 ok('fascia flessibile 9–13 da 2 h: permesso 9–11 = ricollocabile (nessun problema), 10–12 = impossibile');}

// ---------- CR-03 attività nei giorni chiusi al pubblico ----------
{const D=store();R.upsert(D,SC({id:'inv',nome:'Inventario',ricorrenza:{tipo:'giorni',giorni:['DOM']},giorno_chiuso:true}));
 const r=F.simulate(D,{nome:'Carla',dal:'2027-03-07',al:'2027-03-07',tipo:'ferie'});
 a.equal(r.esito,'rosso','98.4.0: verde');a.ok(actIss(r).some(p=>/DOM 07\/03 10:00–12:00: Inventario \(1\)\. Serve 1 persona; nessuna persona utilizzabile\. Carla in ferie/.test(p.msg)),JSON.stringify(r.nuovi_problemi));
 a.equal(r.giorni_lavorativi,0,'giorni aperti al pubblico: 0');a.equal(r.giorni_operativi,1,'giorni con attività autorizzate a negozio chiuso: 1');
 const w=after(r);a.equal(w.days[6].aperto,false);a.equal(w.days[6].operativo,true);a.ok(!w.problemi.some(p=>p.tipo==='persone'&&p.date==='2027-03-07'),'nessun presidio commerciale la domenica chiusa');
 // chiavi al primo ingresso a negozio chiuso: Anna (chiavi) in ferie → solo Bruno; anche lui → 0 su 1
 setEv(D,'Bruno','2027-03-07',{tipo:'ferie'});R.upsert(D,SC({id:'inv',nome:'Inventario',ricorrenza:{tipo:'giorni',giorni:['DOM']},giorno_chiuso:true,persone:{abilitate:['Anna','Carla'],obbligatorie:[],preferenziali:[],escluse:[],responsabili:[]}}));
 const k=F.simulate(D,{nome:'Anna',dal:'2027-03-07',al:'2027-03-07',tipo:'ferie'});a.ok(k.nuovi_problemi.some(p=>p.tipo==='chiavi'&&/DOM 07\/03/.test(p.msg)),JSON.stringify(k.nuovi_problemi));
 ok('domenica chiusa con inventario obbligatorio: ferie dell\'unica abilitata = rosso (98.4.0: verde, 0 giorni); chiavi controllate; nessun presidio commerciale');}
// senza attività il giorno chiuso resta fuori (nessun fabbisogno inventato)
{const D=store();const r=F.simulate(D,{nome:'Carla',dal:'2027-03-07',al:'2027-03-07',tipo:'ferie'});a.equal(r.giorni_operativi,0);a.equal(r.giorni_lavorativi,0);
 a.equal(after(r).esito,'verde');a.equal(after(r).ore_disponibili,160,'giorno chiuso: nessuna ora scalata');
 ok('domenica chiusa senza attività: nessun giorno, nessun problema, nessuna ora scalata');}

// ---------- CR-04 stato delle regole ----------
const keyIss=r=>r.nuovi_problemi.filter(p=>p.tipo==='chiavi');
{const D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Carla:P(),Dario:P()}});
 a.equal(keyIss(F.simulate(D,{nome:'Anna',dal:'2027-03-02',al:'2027-03-02',tipo:'ferie'})).length,2,'regola obbligatoria: apertura e chiusura');
 D.scheduler_cfg.rules_v61.vincoli={chiavi_apertura:'off',chiavi_chiusura:'off'};
 let r=F.simulate(D,{nome:'Anna',dal:'2027-03-02',al:'2027-03-02',tipo:'ferie'});a.equal(keyIss(r).length,0,'off/off (98.4.0: 0/1 e 0/1) '+JSON.stringify(keyIss(r)));a.equal(r.esito,'verde');
 D.scheduler_cfg.rules_v61.vincoli={chiavi_apertura:'hard',chiavi_chiusura:'off'};r=F.simulate(D,{nome:'Anna',dal:'2027-03-02',al:'2027-03-02',tipo:'ferie'});
 a.deepEqual(keyIss(r).map(p=>/apertura/.test(p.msg)),[true],'apertura attiva, chiusura off');
 D.scheduler_cfg.rules_v61.vincoli={chiavi_apertura:'off',chiavi_chiusura:'hard'};r=F.simulate(D,{nome:'Anna',dal:'2027-03-02',al:'2027-03-02',tipo:'ferie'});
 a.deepEqual(keyIss(r).map(p=>/chiusura/.test(p.msg)),[true],'apertura off, chiusura attiva');
 D.scheduler_cfg.rules_v61.vincoli={};D.scheduler_cfg.rules_v61.limiti.apertura_min_chiavi=0;D.scheduler_cfg.rules_v61.limiti.chiusura_min_chiavi=0;
 a.equal(keyIss(F.simulate(D,{nome:'Anna',dal:'2027-03-02',al:'2027-03-02',tipo:'ferie'})).length,0,'attiva con minimo 0');
 D.scheduler_cfg.rules_v61.limiti.apertura_min_chiavi=1;D.scheduler_cfg.rules_v61.limiti.chiusura_min_chiavi=1;D.scheduler_cfg.rules_v61.vincoli={chiavi_apertura:'soft',chiavi_chiusura:'soft'};
 r=F.simulate(D,{nome:'Anna',dal:'2027-03-02',al:'2027-03-02',tipo:'ferie'});a.equal(keyIss(r).length,2);a.ok(keyIss(r).every(p=>p.livello==='avviso'));a.notEqual(r.esito,'rosso','preferenziale: non bloccante');
 ok('chiavi: obbligatoria = 2 problemi; off/off = nessuno (98.4.0: 0/1); combinazioni apertura/chiusura; minimo 0; preferenziale = avviso, non rosso');}
// presidio minimo e cassa disattivati non generano problemi
{const D=store({turni_db:{Anna:P({chiavi_apertura:true,chiavi_chiusura:true}),Carla:P({indennita_cassa:true})},gruppi_presidio:[{nome:'CASSA',solo_cassa:true,min_persone:1}]});D.scheduler_cfg.presidio_min_default=2;
 let r=F.simulate(D,{nome:'Carla',dal:'2027-03-03',al:'2027-03-03',tipo:'ferie'});// 98.6.0 (CS): cassa e presidio scoperti dalla stessa persona = un solo problema simultaneo con entrambe le richieste (tipi)
 a.ok(r.nuovi_problemi.some(p=>(p.tipi||[p.tipo]).includes('persone')));a.ok(r.nuovi_problemi.some(p=>(p.tipi||[p.tipo]).includes('cassa')));
 D.scheduler_cfg.rules_v61.vincoli={presidio_min_generale:'off',cassa_min:'off'};r=F.simulate(D,{nome:'Carla',dal:'2027-03-03',al:'2027-03-03',tipo:'ferie'});
 a.ok(!r.nuovi_problemi.some(p=>['persone','cassa','ore_giorno'].some(t=>(p.tipi||[p.tipo]).includes(t))),JSON.stringify(r.nuovi_problemi));
 ok('presidio minimo e cassa disattivati: nessun problema di persone, ore del giorno o cassa');}
// la simulazione non scrive nei dati
{const D=store();R.upsert(D,SC());const s=JSON.stringify(D);F.simulate(D,req('Carla','2027-03-02','11:00','12:00'));F.simulate(D,{nome:'Carla',dal:'2027-03-07',al:'2027-03-07',tipo:'ferie'});
 a.equal(JSON.stringify(D),s);ok('nessuna scrittura nel database');}
console.log(`\n${n} gruppi di controlli superati`);
