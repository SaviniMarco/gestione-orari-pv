'use strict';
// D-397: regole del part time, tipologie di spezzato e regole di pausa (dati sintetici).
// File per Colab (valori in minuti, involucro dei limiti generali), controlli della Verifica, valori di partenza = regole di oggi.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVRisorse=require(app('risorse100.js'));
const T=global.GOPVTurni397=require(app('turni397.js'));const W=global.GOPVWeekAudit=require(app('week-audit83.js'));
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const base=()=>({week_start:'2027-03-01',turni_db:{PIENO:{gruppo_presidio:'V',fte:40},PART:{gruppo_presidio:'V',fte:24}},gruppi_presidio:[{nome:'V'}],
 entries:Object.fromEntries(DAYS.map(g=>[g,[]])),
 scheduler_cfg:{ore_full_time:40,apertura:'09:00',chiusura:'21:00',chiuso_gg:{},
  rules_v61:{limiti:{min_ore_turno:4,max_ore_giorno:8,min_parte_spezzato_h:3,min_pausa_spezzato_h:0.5,max_pausa_spezzato_h:3,max_spezzati_sett:3,pausa_breve_max_min:60},
   vincoli:{min_ore_turno:'hard',max_ore_giorno:'hard',no_spezzato_sotto_6h:'hard',min_parte_spezzato:'hard',max_pausa_spezzato:'hard',max_spezzati_sett:'soft'}}}});
const S=(a1,b1,a2,b2)=>[{a:a1*60,b:b1*60},...(a2!=null?[{a:a2*60,b:b2*60}]:[])];

// 1. Part time: valore proprio solo se impostato, altrimenti come il tempo pieno
let D=base();
a.equal(T.cat(D,'PART'),'pt');a.equal(T.cat(D,'PIENO'),'ft');
a.equal(T.val(D,'PART','max_ore_giorno'),8,'senza valore proprio vale il tempo pieno');
D.scheduler_cfg.rules_v61.pt_v397={limiti:{max_ore_giorno:5,min_ore_turno:3},vincoli:{max_spezzati_sett:'hard'}};
a.equal(T.val(D,'PART','max_ore_giorno'),5);a.equal(T.val(D,'PIENO','max_ore_giorno'),8,'il tempo pieno non cambia');
a.equal(T.mode(D,'PART','max_spezzati_sett'),'hard');a.equal(T.mode(D,'PIENO','max_spezzati_sett'),'soft');
let pay={config:{rules_v61:JSON.parse(JSON.stringify(D.scheduler_cfg.rules_v61))}};T.compileInto(D,pay);
a.deepEqual(pay.config.ftpt_v397,{pt:{max_turno_min:300,min_turno_min:180,max_spezzati_sett_mode:'hard'}});
a.equal(pay.config.tipi_turno_v397,undefined,'senza tipologie il motore resta come oggi');a.equal(pay.config.regole_pausa_v397,undefined);
D=base();pay={config:{}};T.compileInto(D,pay);a.equal(pay.config.ftpt_v397,undefined,'nessun valore proprio = niente nel file');
console.log('PASS 1 part time: valore e modalità propri solo se impostati; file per Colab in minuti');

// 2. Tipologia di partenza = regole di oggi; tipologie nel file per Colab e involucro dei limiti generali
D=base();const f=T.fromCurrent(D);
a.deepEqual([f.dur_min,f.dur_max,f.parte_min,f.pausa_min,f.pausa_max,f.ft,f.pt],[6.25,8,3,0.5,3,true,true],'stessi valori di oggi (spezzato oltre 6 ore)');
a.deepEqual(T.validateTipo(f),[]);
D.scheduler_cfg.tipi_turno_v397=[
 {id:'corto',nome:'Spezzato corto',dur_min:6,dur_max:7,parte_min:3,parte_max:4,pausa_min:0.5,pausa_max:1.5,ampiezza_max:8,ft:true,pt:true,max_ft:0,max_pt:2},
 {id:'lungo',nome:'Spezzato lungo',dur_min:7,dur_max:8,parte_min:3.5,parte_max:4.5,pausa_min:1,pausa_max:3,ampiezza_max:10,ft:true,pt:false,max_ft:3,max_pt:0},
 {id:'rotto',nome:'',dur_min:9,dur_max:7,ft:true}];
a.equal(T.validateTipo(D.scheduler_cfg.tipi_turno_v397[2]).length>=2,true,'nome mancante e minimo oltre il massimo');
pay={config:{rules_v61:JSON.parse(JSON.stringify(D.scheduler_cfg.rules_v61))}};T.compileInto(D,pay);
const tt=pay.config.tipi_turno_v397;a.deepEqual(tt.map(t=>t.id),['corto','lungo'],'la tipologia non valida non va a Colab');
a.deepEqual([tt[0].dur_min,tt[0].dur_max,tt[0].pausa_max,tt[0].ampiezza_max,tt[0].max_pt],[360,420,90,480,2]);
a.equal(pay.config.min_parte_spezzato_min,180);a.equal(pay.config.max_pausa_spezzato_min,180,'pausa massima generale = la più ampia delle tipologie');
a.equal(pay.config.rules_v61.vincoli.no_spezzato_sotto_6h,'off','una tipologia da 6 ore riapre lo spezzato a 6 ore');
a.equal(D.scheduler_cfg.rules_v61.vincoli.no_spezzato_sotto_6h,'hard','compileInto non modifica i dati del negozio');
console.log('PASS 2 tipologia di partenza = regole di oggi; tipologie valide a Colab in minuti, limiti generali allargati solo nel file');

// 3. Il caso del test: 6,5 ore con 2,5 ore di pausa è escluso, con il motivo
const why=T.tipoProblem(D,'PIENO',S(9,12,14.5,18));a.match(why,/pausa 2:30 h, massimo 1:30 h, .*9 h, massimo 8 h per «Spezzato corto»/);
a.equal(T.tipoProblem(D,'PIENO',S(9,12.5,13.5,17)),null,'6,5 ore con 1 ora di pausa rientra nello spezzato corto');
a.equal(T.tipoOf(D,'PIENO',S(9,12.5,13.5,17)).id,'corto');
a.equal(T.tipoProblem(D,'PIENO',S(9,13,15,19)),null,'8 ore con 2 ore di pausa: spezzato lungo (tempo pieno)');
a.match(T.tipoProblem(D,'PART',S(9,13,15,19)),/«Spezzato corto»/,'lo spezzato lungo non vale per il part time');
console.log('PASS 3 6,5 ore con 2,5 ore di pausa fuori tipologia con il motivo; stesse ore con 1 ora di pausa ammesse');

// 4. Regole di pausa del turno con pausa breve
D=base();D.scheduler_cfg.regole_pausa_v397=T.DEF_PAUSE();
a.equal(T.pausaProblem(D,'PIENO',S(9,12.5,12.75,16)),null,'6,5 ore con 15 minuti: va bene');
a.match(T.pausaProblem(D,'PIENO',S(9,12.5,13.5,16.5)),/pausa di 60 minuti: per i turni oltre 6 h la pausa va da 15 a 30 minuti/);
a.equal(T.pausaProblem(D,'PIENO',S(9,11,11.5,14)),null,'fino a 6 ore nessuna regola');
pay={config:{}};T.compileInto(D,pay);a.deepEqual(pay.config.regole_pausa_v397,[{oltre:360,pausa_min:15,pausa_max:30,ft:true,pt:true},{oltre:480,pausa_min:30,pausa_max:60,ft:true,pt:true}]);
a.deepEqual(T.validatePausa({oltre:6,pausa_min:40,pausa_max:20}).length,1);
console.log('PASS 4 regole di pausa: oltre 6 ore 15–30 minuti; fino a 6 ore libere; file per Colab in minuti');

// 5. Verifica (stesso controllo del programma): segnalazioni con il motivo, part time con i suoi limiti
const run=d=>{const r=W.forState(d).auditSchedule();return [...r.errors,...r.warnings];};
const row=(n,e1,u1,e2,u2,gen=true)=>({dipendente:n,_grp:'V',e1,u1,...(e2?{e2,u2}:{}),generated_by_solver:gen});
D=base();D.scheduler_cfg.tipi_turno_v397=[{id:'corto',nome:'Spezzato corto',dur_min:6,dur_max:7,parte_min:3,parte_max:4,pausa_min:0.5,pausa_max:1.5,ampiezza_max:8,ft:true,pt:true,max_ft:1,max_pt:0}];
D.entries.LUN=[row('PIENO','09:00','12:00','14:30','18:00')];D.entries.MAR=[row('PIENO','09:00','12:30','14:00','17:00')];D.entries.MER=[row('PIENO','09:00','12:30','14:00','17:00')];
let iss=run(D),codes=iss.map(x=>x.code);
const fuori=iss.find(x=>x.code==='SPEZZATO_FUORI_TIPOLOGIA');a.ok(fuori,'turno 6,5 h / 2,5 h segnalato');a.match(fuori.message,/LUN PIENO: spezzato fuori dalle tipologie \(.*pausa 2:30 h, massimo 1:30 h.* per «Spezzato corto»\)/);
a.ok(!codes.includes('PAUSA_SPEZZATO_LUNGA'),'con le tipologie il vecchio controllo sulla pausa non si somma');
a.ok(codes.includes('TROPPI_SPEZZATI_TIPOLOGIA'),'2 spezzati corti, massimo 1 a settimana per il tempo pieno');
D=base();D.scheduler_cfg.rules_v61.pt_v397={limiti:{max_ore_giorno:5},vincoli:{}};D.entries.LUN=[row('PART','09:00','15:00'),row('PIENO','09:00','15:00')];
iss=run(D);const lungo=iss.filter(x=>x.code==='TURNO_TROPPO_LUNGO');a.equal(lungo.length,1,'solo il part time oltre le sue 5 ore');a.match(lungo[0].message,/PART: 6h, massimo 5h \(regola del part time\)/);
D=base();D.scheduler_cfg.regole_pausa_v397=T.DEF_PAUSE();D.entries.LUN=[row('PIENO','09:00','12:30','13:30','16:30')];
iss=run(D);a.match(iss.find(x=>x.code==='PAUSA_FUORI_REGOLA')?.message||'',/LUN PIENO: turno di 6:30 h con pausa di 60 minuti/);
D=base();D.entries.LUN=[row('PIENO','09:00','12:00','14:30','18:00')];iss=run(D);
a.ok(!iss.some(x=>/TIPOLOGIA|PAUSA_FUORI_REGOLA/.test(x.code)),'senza tipologie e regole di pausa la Verifica resta quella di oggi');
console.log('PASS 5 Verifica: spezzato fuori tipologia con il motivo, massimo per tipologia, part time con i suoi limiti, pausa fuori regola');
// 6. Prepara la settimana: impostazioni che Colab non può usare
D=base();a.deepEqual(T.checks(D),[],'senza tipologie e regole di pausa nessun avviso');
D.scheduler_cfg.tipi_turno_v397=[{id:'a',nome:'Breve',dur_min:6,dur_max:7,parte_min:3,parte_max:4,pausa_min:0.5,pausa_max:1,ft:true,pt:true},{id:'b',nome:'Rotto',dur_min:8,dur_max:7,ft:true}];
D.scheduler_cfg.regole_pausa_v397=[{oltre:6,pausa_min:90,pausa_max:120,ft:true,pt:true}];
const ck=T.checks(D).map(x=>x.testo+' | '+x.perche);
a.match(ck[0],/Tipologia «Breve» mai usata \| La pausa arriva al massimo a 1 h: fino a 60 minuti il turno è un turno con pausa breve/);
a.match(ck[1],/Tipologia «Rotto» non valida \| Durata: il minimo supera il massimo/);
a.match(ck[2],/Regola di pausa oltre 6 h impossibile/);
console.log('PASS 6 Prepara: tipologia mai usata (pausa entro la pausa breve), tipologia non valida, regola di pausa impossibile');
// 7. Excel unico: foglio facoltativo «Tipologie di turno» e righe del part time nel foglio Regole
const M=require(app('master98.js'));
D=base();Object.entries(D.turni_db).forEach(([n,p],i)=>{p.nome=n;p.cognome=n;p.nome_dip='X';p.matricola='M'+i;});
D.scheduler_cfg.rules_v61.pt_v397={limiti:{max_ore_giorno:5},vincoli:{max_ore_giorno:'hard'}};
D.scheduler_cfg.tipi_turno_v397=[{id:'corto',nome:'Spezzato corto',dur_min:6,dur_max:7,parte_min:3,parte_max:4,pausa_min:0.5,pausa_max:1.5,ampiezza_max:8,ft:true,pt:true,max_ft:0,max_pt:2}];
let X=M.tables(D,2027);const TT=X['Tipologie di turno'];a.equal(TT[0][0],'Nome');a.deepEqual(TT[1],['Spezzato corto',6,7,3,4,0.5,1.5,8,'Sì','Sì',0,2]);
const pr=X.Regole.filter(r=>r[0]==='Part time');a.ok(pr.length>=10,'righe del part time nel foglio Regole');
a.deepEqual(pr.find(r=>r[4]==='rules_v61.pt_v397.limiti.max_ore_giorno').slice(2,3),[5]);
a.equal(pr.find(r=>r[4]==='rules_v61.pt_v397.limiti.min_ore_turno')[2],'','non impostato = vuoto (come il tempo pieno)');
let r=M.inspect(D,X);a.deepEqual(r.errors,[],JSON.stringify(r.errors));a.deepEqual(r.changes.filter(c=>c.area!=='Dipendenti'),[],'andata e ritorno senza modifiche: '+JSON.stringify(r.changes));
X=M.tables(D,2027);X['Tipologie di turno'].push(['Spezzato lungo',7,8,3.5,4.5,1,3,10,'Sì','No',3,0]);X['Tipologie di turno'][1][6]=1;
X.Regole.find(r=>r[4]==='rules_v61.pt_v397.limiti.max_ore_giorno')[2]='-';X.Regole.find(r=>r[4]==='rules_v61.pt_v397.limiti.min_ore_turno')[2]=3;
r=M.inspect(D,X);a.deepEqual(r.errors,[],JSON.stringify(r.errors));const nc=r.next.scheduler_cfg;
a.deepEqual(nc.tipi_turno_v397.map(t=>[t.id,t.nome,t.pausa_max,t.pt]),[['corto','Spezzato corto',1,true],['t2','Spezzato lungo',3,false]]);
a.equal(nc.rules_v61.pt_v397.limiti.max_ore_giorno,undefined,'«-» = come il tempo pieno');a.equal(nc.rules_v61.pt_v397.limiti.min_ore_turno,3);
X=M.tables(D,2027);X['Tipologie di turno'][1][1]=9;r=M.inspect(D,X);a.ok(r.errors.some(e=>/Durata: il minimo supera il massimo/.test(e.message)),'errore spiegato');
X=M.tables(D,2027);X['Tipologie di turno']=[X['Tipologie di turno'][0]];r=M.inspect(D,X);a.equal(r.next.scheduler_cfg.tipi_turno_v397,undefined,'foglio vuoto = un solo spezzato');
X=M.tables(D,2027);delete X['Tipologie di turno'];r=M.inspect(D,X);a.deepEqual(r.errors,[]);a.equal((r.next||D).scheduler_cfg.tipi_turno_v397.length,1,'foglio assente = invariate');
console.log('PASS 7 Excel unico: foglio «Tipologie di turno» (andata e ritorno, aggiunta, errore, vuoto, assente) e righe del part time in Regole');
console.log('PASS test_turni397');
