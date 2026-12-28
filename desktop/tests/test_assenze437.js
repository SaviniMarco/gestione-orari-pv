'use strict';
// D-437 (Marco 28/12: «sistema i calcoli delle ferie o permessi nel calendario»). Dati SINTETICI.
// Le ore di Ferie e assenze devono essere quelle che il controllo finale toglie dalle ore dovute, in ogni caso.
const a=require('node:assert/strict'),path=require('path');
const app=p=>path.join(__dirname,'..','app',p);
global.GOPVHours=require(app('hours.js'));global.GOPVFestivi=require(app('festivi95.js'));global.GOPVCal=require(app('calendario330.js'));global.GOPVDisp=require(app('disponibilita100.js'));global.GOPVRisorse=require(app('risorse100.js'));
const WA=global.GOPVWeekAudit=require(app('week-audit83.js')),A=require(app('assenze437.js'));
const G=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],add=(s,n)=>new Date(Date.parse(s)+n*864e5).toISOString().slice(0,10);
const P=(fte,gg,x={})=>({fte,giorni_lav_contratto:gg,riposi_min:7-gg,gruppo_presidio:'V',fless:true,...x});
const E=(tipo,x={})=>({tipo,ore:8,stato:'approvato',...x}),H=(da,al,x={})=>E('permesso_ore',{fasce_orarie:[{dal:da,al}],tipo_richiesta:'fascia',...x});
function store(w,people,ev,over={}){const f={};for(const [n,m] of Object.entries(ev))for(const [d,e] of Object.entries(m))((f[d.slice(0,4)]??={})[n]??={})[d]=e;
 return {week_start:w,scheduler_cfg:{apertura:'09:00',chiusura:'21:00',chiuso_gg:{},rules_v61:{limiti:{},vincoli:{}}},turni_db:people,ferie_annuali:f,gruppi_presidio:[{nome:'V',min:0}],entries:Object.fromEntries(G.map(g=>[g,[]])),produttivita:{},...over};}
const due=(D,n)=>WA.forState(D).auditSchedule().due[n];
function pari(D,n,msg){const x=due(D,n),t=A.totali(D,n,D.week_start,add(D.week_start,6));a.ok(Math.abs(t.ore-(x.assenze_h+x.permessi_h))<0.02,`${msg}: calendario ${t.ore} h, controllo ${x.assenze_h}+${x.permessi_h}`);
 const g=A.giornateSettimana(D,n);a.ok(Math.abs(Object.values(g).reduce((p,q)=>p+q,0)-x.assenze_h)<0.05,msg+': fogli del giorno');return t;}
const W='2027-01-11',days=(k,e)=>Object.fromEntries(k.map(i=>[add(W,i),e]));
let t;
// Settimana intera di ferie, part time su 4, 5 e 6 giorni e tempo pieno: vale il contratto, non 7 quote.
for(const [f,gg] of [[24,4],[30,5],[36,6],[40,5]]){const D=store(W,{Rosa:P(f,gg)},{Rosa:days([0,1,2,3,4,5,6],E('ferie'))});t=pari(D,'Rosa',`ferie 7 giorni su ${gg}`);a.equal(t.ferie,f);a.equal(t.giorni,gg);}
console.log('PASS settimana intera di ferie = ore di contratto (24/4, 30/5, 36/6, 40/5)');
// Giorni singoli: quota del contratto anche se nell'evento era scritto 8.
t=pari(store(W,{Rosa:P(36,6)},{Rosa:{...days([0,1],E('ferie')),...days([3],E('permesso'))}}),'Rosa','36 h su 6');a.deepEqual([t.ferie,t.permesso,t.giorni],[12,6,3]);
t=pari(store(W,{Rosa:P(24,4)},{Rosa:days([0],E('malattia'))}),'Rosa','24 h su 4');a.equal(t.malattia,6);
console.log('PASS giorni singoli: contratto ÷ giorni di lavoro');
// Permesso a ore e ferie a ore: la fascia; voci separate; fasce sovrapposte una volta sola.
t=pari(store(W,{Rosa:P(36,6)},{Rosa:{[W]:H('09:00','11:00'),[add(W,2)]:H('09:00','09:30',{sottotipo:'ferie'}),[add(W,3)]:H('09:00','11:00',{fasce_orarie:[{dal:'09:00',al:'11:00'},{dal:'10:00',al:'12:00'}]})}}),'Rosa','a ore');
a.deepEqual([t.ferie,t.permesso,t.giorni],[0.5,5,0]);
console.log('PASS permessi e ferie a ore: durata della fascia, 0 giornate');
// Giorno chiuso, in attesa, respinta, indisponibilità, formazione = 0 ore di assenza.
let D=store(W,{Rosa:P(36,6)},{Rosa:{[W]:E('ferie'),[add(W,1)]:E('ferie')}});global.GOPV86=global.GOPV86||require(app('productivity86.js'));GOPVCal.setDayOpening(D,W,{chiuso:true});
t=pari(D,'Rosa','lunedì chiuso');a.equal(t.ferie,6);a.match(A.giorno(D,'Rosa',W).motivo,/chiuso/);
D=store(W,{Rosa:P(36,6)},{Rosa:{[W]:E('ferie',{stato:'da_approvare'}),[add(W,1)]:E('permesso',{stato:'respinto'}),[add(W,2)]:E('indisp_giornata',{ore:0}),[add(W,3)]:H('09:00','12:00',{tipo:'indisp_oraria'}),[add(W,4)]:E('formazione')}});
t=A.totali(D,'Rosa',W,add(W,6));a.deepEqual([t.ore,t.giorni],[0,0]);a.equal(A.giorno(D,'Rosa',W).motivo,'in attesa');a.equal(due(D,'Rosa').assenze_h,0);
console.log('PASS giorni chiusi, in attesa, respinte, indisponibilità e formazione: 0 ore');
// Turno pubblicato (RC-09) e permesso arrivato dopo la pubblicazione (D-314).
D=store(W,{Rosa:P(36,6)},{Rosa:{[W]:E('ferie'),[add(W,1)]:H('08:00','10:00',{updated_at:'2027-01-10T10:00:00Z'})}},{versioni_settimana_v271:{[W]:{preventivo:{at:'2027-01-09T10:00:00Z',entries:{LUN:[{dipendente:'Rosa',e1:'09:00',u1:'17:00'}],MAR:[{dipendente:'Rosa',e1:'09:00',u1:'15:00'}]}}}}});
t=pari(D,'Rosa','settimana pubblicata');a.deepEqual([t.ferie,t.permesso],[8,1]);
console.log('PASS settimana pubblicata: ore del turno previsto');
// A cavallo di due mesi e di due anni (28/12–3/1): i pezzi sommati fanno la settimana; riposo e domenica valgono 0.
const K='2026-12-28',ev={};for(let i=0;i<7;i++)ev[add(K,i)]=E('ferie');
D=store(K,{Rosa:P(40,5),Bea:P(30,5,{off_days_fissi:['LUN']})},{Rosa:ev,Bea:ev});
const dic=A.totali(D,'Rosa','2026-12-01','2026-12-31'),gen=A.totali(D,'Rosa','2027-01-01','2027-01-31');
a.deepEqual([dic.ore,gen.ore],[32,8],'lun–gio a dicembre, venerdì a gennaio');a.equal(A.giorno(D,'Rosa','2027-01-03').ore,0);pari(D,'Rosa','a cavallo');
a.equal(A.giorno(D,'Bea',K).ore,0,'riposo fisso il lunedì');a.equal(A.totali(D,'Bea','2026-12-01','2026-12-31').ore,18);pari(D,'Bea','riposo fisso');
console.log('PASS settimana a cavallo di mese e anno divisa per data (32 + 8 = 40)');
// Settimane archiviate: contratto di allora.
D=store('2027-02-01',{Rosa:P(20,5)},{Rosa:days([0,1],E('ferie'))},{week_archive:{[W]:{contratti:{Rosa:P(40,5)}}}});
a.equal(A.totali(D,'Rosa','2027-01-01','2027-01-31').ferie,16);a.equal(A.totali({...D,week_archive:{}},'Rosa','2027-01-01','2027-01-31').ferie,8);
console.log('PASS settimana archiviata: contratto fotografato allora');
// Excel unico: «Ferie a ore» esce e rientra uguale.
const M=require(app('master98.js'));D=store(W,{Rosa:P(36,6,{matricola:'00123'})},{Rosa:{[W]:H('09:00','09:30',{sottotipo:'ferie',ore:.5}),[add(W,1)]:H('10:00','11:00',{ore:1})}});
const X=M.tables(D,2027),righe=X['Ferie e assenze'].slice(1).filter(r=>r[0]);a.deepEqual(righe.map(r=>[r[2],r[5],r[6]]),[['Ferie a ore','09:00','09:30'],['Permesso a ore','10:00','11:00']]);
const V=JSON.parse(JSON.stringify(D));V.ferie_annuali={};const I=M.inspect(V,X),e2=I.next?.ferie_annuali?.['2027']?.Rosa;a.ok(e2,JSON.stringify(I.errors));a.deepEqual([e2[W].tipo,e2[W].sottotipo,e2[W].ore,e2[add(W,1)].sottotipo],['permesso_ore','ferie',.5,undefined]);
a.ok(!M.inspect(D,X).changes.some(c=>/assenze/i.test(JSON.stringify(c))),'nessuna modifica a dati uguali');
console.log('PASS Excel unico: ferie a ore in uscita e in ingresso');
