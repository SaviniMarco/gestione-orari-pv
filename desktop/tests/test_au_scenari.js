'use strict';
// Audit 13/12, punto 7: scenari incrociati. Dati SINTETICI. Per ogni scenario: conti (ore, persone), avvisi/errori del
// controllo finale (lo stesso del server alla pubblicazione), altri indicatori (presidio, bilancio, chiavi), nessuna
// scrittura durante le simulazioni. Interfaccia, salvataggio, riapertura e annulla: test UI indicati in docs/AUDIT_1312.md.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));global.GOPVWeekAudit=require(app('week-audit83.js'));
const R=global.GOPVRisorse,W=global.GOPVWeekAudit,S=require(app('sostituzioni100.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],clone=x=>JSON.parse(JSON.stringify(x));
const act=(id,nome,x={})=>Object.assign(R.blank({id,nome,ora_da:'08:00',ora_a:'09:00',obbligatoria:true,ricorrenza:{tipo:'giorni',giorni:['LUN']},
 persone:{obbligatorie:[],preferenziali:[],abilitate:['A','B','C','E','DIR'],escluse:[],responsabili:[]}}),x);
const emp=(x={})=>({fte:20,giorni_lav_contratto:5,gruppo_presidio:'V',...x});
const row=(n,segs,x={})=>{const o={dipendente:n,_grp:x.g||'V',dept:x.g||'V'};segs.forEach(([e,u],i)=>{o['e'+(i+1)]=e;o['u'+(i+1)]=u;});
 if(x.att)o.attivita=x.att.map(([id,da,aa])=>({id,da,a:aa}));return Object.assign(o,x.o||{});};
function base(){return {week_start:'2027-03-01',
 turni_db:{A:emp({chiavi_apertura:true,chiavi_chiusura:true}),B:emp(),C:emp(),E:emp({reparti_abilitati:['CASSA']}),F:emp({gruppo_presidio:'CASSA',indennita_cassa:true}),
  DIR:emp({escluso_presidio:true,chiavi_apertura:true,chiavi_chiusura:true})},
 gruppi_presidio:[{nome:'V'},{nome:'CASSA',solo_cassa:true}],attivita_v100:{rev:1,catalogo:[act('att-001','Scarico')]},
 entries:Object.fromEntries(DAYS.map(g=>[g,[]])),
 scheduler_cfg:{gran_slot:15,apertura:'09:00',chiusura:'13:00',chiuso_gg:{MER:true,GIO:true,VEN:true,SAB:true,DOM:true},presidio_min_default:2,
  rules_v61:{vincoli:{chiavi_apertura:'hard',chiavi_chiusura:'hard',ore_contrattuali:'soft'},limiti:{apertura_min_chiavi:1,chiusura_min_chiavi:1,max_ore_giorno:10,min_ore_turno:1}}}};}
const audit=D=>W.forState(D).auditSchedule();
const codes=(L,re,g='LUN')=>L.filter(e=>re.test(e.code)&&(e.day||String(e.key).split('|').find(k=>DAYS.includes(k)))===g).map(e=>e.code+(e.time?'@'+e.time:''));
const cov=(D,g='LUN')=>W.forState(D).coverage(g).slots;
const bal=D=>R.balance(D,{due:audit(D).due,occ:R.occurrences(D,D.week_start,R.openFromCfg(D))});
const done=[];const ok=(k,msg)=>{done.push(k);console.log('PASS '+k+' '+msg);};

// A. Malattia di chi fa scarico (08–09) e poi vendita: scarico scoperto (errore), presidio −1 in ogni fascia, bilancio 1 h mancante.
{const D=base();D.entries.LUN=[row('A',[['08:00','13:00']],{att:[['att-001','08:00','09:00']]}),row('B',[['09:00','13:00']]),row('C',[['09:00','13:00']]),row('DIR',[['08:00','13:00']])];
 const before=cov(D).map(s=>s.have);a.deepEqual(codes(audit(D).errors,/^ATTIVITA_|^CHIAVI_/),[]);a.equal(bal(D).operative_mancanti,0);
 Object.assign(D.entries.LUN[0],{e1:'',u1:'',causale:'MALATTIA',attivita:[]});const au=audit(D);
 a.ok(codes(au.errors,/^ATTIVITA_PERSONE_MANCANTI/).length===1,'scarico scoperto');a.deepEqual(cov(D).map(s=>s.have),before.map(h=>h-1));
 const b=bal(D);a.equal(b.operative_mancanti,1);a.equal(b.operative_assegnate,0);a.ok(au.due.A.assenze_h>0,'malattia tolta dalle ore dovute');
 a.deepEqual(codes(au.errors,/^CHIAVI_/),[],'il direttore entra alle 08 con le chiavi: apertura coperta');
 ok('A','malattia con scarico e vendita: scarico scoperto, presidio −1 in tutte le fasce, 1 h di attività mancante, ore dovute ridotte');}

// B. Malattia dell'unico con le chiavi che entra prima dell'apertura per lo scarico (C senza chiavi resta alle 08).
{const D=base();D.turni_db.DIR.chiavi_apertura=false;D.entries.LUN=[row('A',[['08:00','13:00']]),row('C',[['08:00','13:00']],{att:[['att-001','08:00','09:00']]}),row('B',[['09:00','13:00']])];
 a.deepEqual(codes(audit(D).errors,/^CHIAVI_APERTURA/),[]);Object.assign(D.entries.LUN[0],{e1:'',u1:'',causale:'MALATTIA'});
 a.deepEqual(codes(audit(D).errors,/^CHIAVI_/),['CHIAVI_APERTURA@08:00','CHIAVI_CHIUSURA@13:00']);
 ok('B','unico con le chiavi in malattia: apertura delle 08:00 (primo ingresso) e chiusura scoperte');}

// C. Ferie approvate di una persona obbligatoria per l'attività: errore con motivo e sostituti, nessuna sostituzione automatica.
{const D=base();D.attivita_v100.catalogo[0].persone.obbligatorie=['C'];D.ferie_annuali={2027:{C:{'2027-03-01':{tipo:'ferie',stato:'approvata'}}}};
 D.entries.LUN=[row('A',[['08:00','13:00']],{att:[['att-001','08:00','09:00']]}),row('B',[['09:00','13:00']])];
 const e=audit(D).errors.find(x=>x.code==='ATTIVITA_OBBLIGATORIO_ASSENTE');a.ok(e,'errore persona obbligatoria');a.match(e.message,/assente/);
 a.ok(Array.isArray(e.sostituti),'sostituti proposti');a.equal(e.persona,'C');a.ok(!D.entries.LUN.some(r=>r.dipendente==='C'),'nessuna scrittura automatica');
 ok('C','ferie di persona obbligatoria: errore «assente», sostituti proposti, nessuna modifica automatica');}

// D. Sostituto impegnato su attività non di vendita (web 09–13): non recupera vendita nelle fasce occupate.
{const D=base();D.attivita_v100.catalogo.push(act('att-web','Ordini web',{ora_da:'09:00',ora_a:'13:00',obbligatoria:false}));
 D.entries.LUN=[row('A',[['09:00','13:00']]),row('B',[['09:00','13:00']],{att:[['att-web','09:00','13:00']]}),row('C',[['09:00','13:00']])];
 const lost=S.lostShift(D.entries.LUN[2]);Object.assign(D.entries.LUN[2],{e1:'',u1:'',causale:'MALATTIA'});const snap=JSON.stringify(D);
 const r=S.propose(D,'C','LUN',lost);a.equal(JSON.stringify(D),snap,'simulazione senza scritture');
 // D-402: B può tornare in vendita SOLO rinviando l'attività web, e la proposta deve dirlo; nessun'altra proposta lo conta.
 const pb=r.proposte.filter(p=>p.nome==='B');a.ok(pb.filter(p=>p.tipo!=='attivita').every(p=>p.recuperati===0),'B occupato sul web non recupera presidio');
 for(const p of pb.filter(p=>p.tipo==='attivita')){a.equal(p.att?.id,'att-web','la proposta nomina l’attività da rinviare');a.equal(p.aggiunti,0,'nessuna ora in più');}
 a.equal(cov(D)[0].have,1,'B in attività web non conta nel presidio');
 ok('D','sostituto impegnato sul web: non conta nel presidio e torna in vendita solo rinviando l’attività (proposta dichiarata)');}

// E. Attività ricorrente modificata solo per una settimana (spostata a MAR 10–11): questa settimana cambia, la successiva no.
{const D=base();D.attivita_v100.catalogo[0].ricorrenza={tipo:'settimanale',giorni:['LUN']};
 const o1=R.occurrences(D,'2027-03-01',R.openFromCfg(D)).map(o=>o.giorno+' '+o.da);
 a.ok(R.setException(D,'att-001',{data:'2027-03-01',tipo:'sposta',nuova_data:'2027-03-02',ora_da:'10:00',ora_a:'11:00'}).ok);
 const o2=R.occurrences(D,'2027-03-01',R.openFromCfg(D)).map(o=>o.giorno+' '+o.da),o3=R.occurrences(D,'2027-03-08',R.openFromCfg(D)).map(o=>o.giorno+' '+o.da);
 a.deepEqual(o1,['LUN 480']);a.deepEqual(o2,['MAR 600']);a.deepEqual(o3,['LUN 480'],'settimana successiva invariata');
 ok('E','attività spostata per una sola settimana: LUN 08:00 → MAR 10:00, la settimana dopo resta LUN 08:00');}

// F. Attività a cavallo dell'apertura (scarico 08:30–09:30): chiavi al primo ingresso 08:30; nelle fasce 09:00–09:30 chi scarica
//    non conta nel presidio; bilancio: 0,5 h fuori orario + 0,5 h attività in apertura.
{const D=base();D.attivita_v100.catalogo[0]=act('att-001','Scarico',{ora_da:'08:30',ora_a:'09:30'});D.turni_db.DIR.chiavi_apertura=false;
 D.entries.LUN=[row('B',[['08:30','13:00']],{att:[['att-001','08:30','09:30']]}),row('A',[['09:00','13:00']]),row('C',[['09:00','13:00']])];
 const k=audit(D).errors.filter(e=>e.code==='CHIAVI_APERTURA'&&e.day==='LUN');a.deepEqual(k.map(e=>e.time),['08:30'],'B senza chiavi apre alle 08:30');
 const c=cov(D);a.deepEqual(c.slice(0,3).map(s=>s.have),[2,2,3],'09:00 e 09:15 B in scarico, 09:30 B in vendita');
 const b=bal(D);a.equal(b.fuori_apertura_pianificate,0.5);a.equal(b.operative_in_apertura_pianificate,0.5);a.equal(b.operative_assegnate,1);
 ok('F','attività a cavallo dell\'apertura: chiavi alle 08:30, presidio 2-2-3, ore 0,5 fuori orario + 0,5 in apertura = 1 h di attività');}

// J. Attività spostata in una fascia non autorizzata (attività in fascia 09–11 con monte 1 h, assegnata 11–12): ore mancanti.
{const D=base();D.attivita_v100.catalogo=[act('att-002','Riordino',{modalita:'fascia',ora_da:'09:00',ora_a:'11:00',durata_min:60})];
 D.entries.LUN=[row('A',[['09:00','13:00']],{att:[['att-002','11:00','12:00']]}),row('B',[['09:00','13:00']])];
 const e=audit(D).errors.find(x=>x.code==='ATTIVITA_ORE_MANCANTI');a.ok(e,'fuori dalla fascia autorizzata non vale: '+JSON.stringify(audit(D).errors.map(x=>x.code)));
 a.equal(e.have_min,0);a.equal(e.required_min,60);
 D.entries.LUN[0].attivita=[{id:'att-002',da:'09:30',a:'10:30'}];a.ok(!audit(D).errors.some(x=>x.code==='ATTIVITA_ORE_MANCANTI'),'dentro la fascia: nessun errore');
 ok('J','attività in fascia non autorizzata: 0 su 60 min validi (errore); spostata dentro la fascia: nessun errore');}

// K. Due attività incompatibili sulla stessa persona nello stesso momento: errore; ogni minuto conta una volta nel bilancio.
{const D=base();D.attivita_v100.catalogo.push(act('att-003','Inventario',{ora_da:'08:00',ora_a:'09:00',obbligatoria:false}));
 D.entries.LUN=[row('A',[['08:00','13:00']],{att:[['att-001','08:00','09:00'],['att-003','08:30','09:00']]}),row('B',[['09:00','13:00']])];
 const au=audit(D);a.equal(codes(au.errors,/^ATTIVITA_SOVRAPPOSTE/).length,1);a.equal(bal(D).ore_pianificate,9);
 ok('K','due attività incompatibili nello stesso momento: errore ATTIVITA_SOVRAPPOSTE, ore lavorate contate una volta (9 h)');}

// L. Direttore escluso dalla vendita ma apre e chiude: chiavi coperte, presidio non lo conta.
{const D=base();D.entries.LUN=[row('DIR',[['09:00','13:00']]),row('B',[['09:00','13:00']]),row('C',[['09:00','13:00']])];
 a.deepEqual(codes(audit(D).errors,/^CHIAVI_/),[]);a.ok(cov(D).every(s=>s.have===2&&s.present===3));
 const b=bal(D);a.equal(b.esclusi_presidio_pianificate,4);a.equal(b.commerciali_pianificate,8);
 ok('L','direttore escluso dal presidio: apre e chiude (nessun errore chiavi), presenti 3 ma contati 2, 4 h fuori dalle ore di vendita');}

// M. Attività obbligatoria non fatta con presidio al 100%: l'errore resta (il presidio pieno non la nasconde).
{const D=base();D.entries.LUN=[row('A',[['09:00','13:00']]),row('B',[['09:00','13:00']]),row('C',[['09:00','13:00']])];
 const au=audit(D);a.ok(W.forState(D).coverage('LUN').slots.every(s=>s.have>=s.required));a.equal(codes(au.errors,/^PRESIDIO_MINIMO/).length,0);
 a.equal(codes(au.errors,/^ATTIVITA_PERSONE_MANCANTI/).length,1);a.equal(bal(D).operative_mancanti,1);
 ok('M','attività obbligatoria non fatta con presidio 100%: errore attività presente, nessun errore presidio');}

// N. Ferie inserite dopo la generazione: il turno già scritto diventa errore; le ore dovute scendono.
{const D=base();D.scheduler_cfg.chiuso_gg={DOM:true};D.entries.LUN=[row('A',[['08:00','13:00']],{att:[['att-001','08:00','09:00']]}),row('B',[['09:00','13:00']])];
 const t0=audit(D).due.B.target;D.ferie_annuali={2027:{B:{'2027-03-01':{tipo:'ferie',stato:'approvata'}}}};const au=audit(D);
 a.ok(au.errors.some(e=>e.code==='ASSENZA_VIOLATA'&&/\|B\|LUN/.test(e.key)),'turno sovrapposto alle ferie');a.ok(au.due.B.target<t0,'ore dovute ridotte');a.equal(au.due.B.assenze_h,4,'1 giorno di ferie = 20/5 h');
 ok('N','ferie cambiate dopo la generazione: ASSENZA_VIOLATA sul turno esistente, dovute '+t0+' → '+au.due.B.target+' h');}

// O. Assunto a metà settimana senza storico: giorni prima dell'assunzione fuori contratto, ore in proporzione, nessuno storico inventato.
{const D=base();D.turni_db.NEW=emp({data_assunzione:'2027-03-02'});D.entries.LUN=[row('NEW',[['09:00','13:00']]),row('A',[['09:00','13:00']])];
 const au=audit(D);a.ok(au.errors.some(e=>e.code==='FUORI_CONTRATTO'&&/NEW\|LUN/.test(e.key)));a.equal(au.due.NEW.contratto_h,4,'20 h / 5 gg × 1 giorno aperto in contratto (MAR)');
 a.equal(D.turni_db.NEW.storico,undefined);
 ok('O','assunto a metà settimana: turno prima dell\'assunzione = FUORI_CONTRATTO, contratto della settimana 4 h, nessuno storico creato');}

// P. Domenica di riposo confermata («R») e nuova attività quel giorno: l'attività resta scoperta, la «R» non si tocca.
{const D=base();D.scheduler_cfg.chiuso_gg={MER:true,GIO:true,VEN:true,SAB:true};D.attivita_v100.catalogo[0]=act('att-001','Scarico',{ricorrenza:{tipo:'giorni',giorni:['DOM']},persone:{obbligatorie:['A'],abilitate:['A','B'],preferenziali:[],escluse:[],responsabili:[]}});
 D.entries.DOM=[{dipendente:'A',_grp:'V',riposo_esplicito:true,solver_mode:'locked',e1:'',u1:''},row('B',[['09:00','13:00']]),row('DIR',[['09:00','13:00']])];const au=audit(D);
 a.ok(au.errors.some(e=>e.code==='ATTIVITA_OBBLIGATORIO_ASSENTE'),'A obbligatoria ma a riposo: '+au.errors.map(e=>e.code).join(','));
 a.ok(D.entries.DOM[0].riposo_esplicito===true&&!D.entries.DOM[0].e1,'riposo confermato invariato');
 ok('P','domenica di riposo confermata e nuova attività: errore da decidere, riposo non modificato');}

// Q. Fasce non consecutive: monte 2 h in fascia 09–13 fatto 09–10 e 12–13 dalla stessa persona: valido, contato una volta.
{const D=base();D.attivita_v100.catalogo=[act('att-002','Riordino',{modalita:'fascia',ora_da:'09:00',ora_a:'13:00',durata_min:120})];
 D.entries.LUN=[row('A',[['09:00','13:00']],{att:[['att-002','09:00','10:00'],['att-002','12:00','13:00']]}),row('B',[['09:00','13:00']]),row('DIR',[['09:00','13:00']])];
 const au=audit(D);a.ok(!au.errors.some(e=>/^ATTIVITA_/.test(e.code)),au.errors.map(e=>e.code).join(','));const b=bal(D);a.equal(b.operative_assegnate,2);a.equal(b.operative_mancanti,0);
 a.deepEqual(cov(D).map(s=>s.have),[1,1,1,1,2,2,2,2,2,2,2,2,1,1,1,1]);
 ok('Q','attività in fasce non consecutive (09–10 e 12–13): 2 h valide, nessun errore, presidio 1 solo nelle due fasce');}

// R. Negozio chiuso con inventario: nessun presidio quel giorno, chiavi richieste, ore tutte fuori orario commerciale.
{const D=base();D.attivita_v100.catalogo=[act('att-inv','Inventario',{ora_da:'08:00',ora_a:'12:00',giorno_chiuso:true,ricorrenza:{tipo:'giorni',giorni:['MER']}})];
 D.entries.MER=[row('A',[['08:00','12:00']],{att:[['att-inv','08:00','12:00']]}),row('B',[['08:00','12:00']],{att:[['att-inv','08:00','12:00']]})];
 const A_=W.forState(D);a.equal(A_.coverage('MER'),null,'giorno chiuso: nessun presidio');const au=audit(D);
 a.deepEqual(codes(au.errors,/^CHIAVI_/,'MER'),[],'A ha le chiavi');a.equal(codes(au.errors,/^ATTIVITA_/,'MER').length,0);
 a.ok(!au.errors.some(e=>e.code==='TURNO_GIORNO_CHIUSO'&&/MER/.test(e.key)),'turno di inventario nel giorno chiuso autorizzato: '+au.errors.filter(e=>/MER/.test(e.key)).map(e=>e.code).join(','));
 const b=bal(D);a.equal(b.fuori_apertura_pianificate,8);a.equal(b.commerciali_pianificate,0);
 ok('R','negozio chiuso con inventario: nessun presidio, chiavi coperte, 8 h tutte fuori orario commerciale');}

// U. Due reparti con persone in comune che fanno anche attività: E (V, abilitata CASSA) in attività non conta in nessun reparto.
{const D=base();D.attivita_v100.catalogo.push(act('att-web','Ordini web',{ora_da:'10:00',ora_a:'11:00',obbligatoria:false}));
 D.entries.LUN=[row('E',[['09:00','13:00']],{att:[['att-web','10:00','11:00']]}),row('F',[['09:00','13:00']],{g:'CASSA'}),row('B',[['09:00','13:00']])];
 const dc=W.forState(D).deptCoverage('LUN').groups,V=dc.find(x=>x.name==='V'),C=dc.find(x=>x.name==='CASSA');
 const at=t=>cov(D).findIndex(s=>s.time===t);
 a.deepEqual(V.slots[at('10:00')].names,['B']);a.deepEqual(C.slots[at('10:00')].names,['F']);a.deepEqual(V.slots[at('09:00')].names.sort(),['B','E']);
 a.ok(V.slots.every((s,i)=>!s.names.some(n=>C.slots[i].names.includes(n))),'mai in due reparti');a.equal(cov(D)[at('10:00')].have,2);
 ok('U','reparti con persone in comune e attività: E conta in vendita fuori dall\'attività, in nessun reparto durante, mai in due reparti');}

// G. Copertura cambiata dopo la pubblicazione: il controllo finale usa la nuova regola (nessun «verde» ereditato); i turni non cambiano.
{const D=base();D.week_status='pubblicata';D.entries.LUN=[row('A',[['08:00','13:00']],{att:[['att-001','08:00','09:00']]}),row('B',[['09:00','13:00']])];
 const snap=JSON.stringify(D.entries);a.equal(codes(audit(D).errors,/^PRESIDIO_MINIMO/).length,0);D.scheduler_cfg.presidio_min_default=3;
 a.ok(codes(audit(D).errors,/^PRESIDIO_MINIMO/).length>0,'nuovo minimo 3: scopertura segnalata');a.equal(JSON.stringify(D.entries),snap,'turni pubblicati invariati');
 ok('G','copertura cambiata dopo la pubblicazione: la scopertura è segnalata con la nuova regola, turni pubblicati invariati (preventivo: test_resoconto99)');}

// H. Copia da una settimana in cui la persona aveva ancora il contratto: il turno non viene copiato (dettaglio in test_au_copia).
{const C=require(app('copia100.js'));const D=base();D.turni_db.EX=emp({data_fine_contratto:'2027-02-28'});
 D.week_archive={'2027-02-22':{week_start:'2027-02-22',entries:{LUN:[row('EX',[['09:00','13:00']]),row('A',[['09:00','13:00']])]}}};
 const pl=C.plan(D,'2027-02-22');const rx=pl.righe.find(x=>x.persona==='EX');a.equal(rx.categoria,'incompatibile');a.match(rx.motivo,/contratto terminato il 28\/02\/2027/);
 C.apply(D,pl);a.ok(!D.entries.LUN.some(r=>r.dipendente==='EX'&&r.e1),'contratto terminato: nessun turno scritto');
 ok('H','copia con contratto terminato: turno incompatibile, non scritto');}

// I. Ripristino dallo storico dopo un cambio di contratto: il turno torna com'era, il contratto NO; il controllo lo segnala.
{const ST=require(app('storico100.js'));global.GOPVWeek=global.GOPVWeek||require(app('ui90-week-model.js'));const D=base();
 D.entries.LUN=[row('B',[['09:00','13:00']]),row('A',[['09:00','13:00']])];
 const commit=(fn,x)=>{const p0=ST.pre(D);const r=fn(D);ST.post(D,p0,x||{});return r;};
 commit(d=>{const r=d.entries.LUN[0];r.e1='';r.u1='';});commit(d=>{d.turni_db.B.data_fine_contratto='2027-02-28';});
 const id=ST.list(D,{tipo:'turno'})[0].id;commit(d=>ST.restore(d,id),{origine:id});
 a.equal(D.entries.LUN.find(r=>r.dipendente==='B').e1,'09:00','turno ripristinato');a.equal(D.turni_db.B.data_fine_contratto,'2027-02-28','contratto non toccato');
 a.ok(audit(D).errors.some(e=>e.code==='FUORI_CONTRATTO'&&/\|B\|LUN/.test(e.key)),'turno ripristinato fuori contratto segnalato');
 ok('I','ripristino dallo storico dopo un cambio di contratto: turno ripristinato, contratto invariato, FUORI_CONTRATTO segnalato');}
a.equal(done.length,19,'19 scenari qui; S in test_au_scenari_ui.js, T in test_calcoli96_ui.js');
console.log('SCENARI '+done.join(' ')+' (S: test_au_scenari_ui.js · T: test_calcoli96_ui.js)');
