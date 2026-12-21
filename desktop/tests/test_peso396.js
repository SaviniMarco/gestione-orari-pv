'use strict';
// D-396: peso % dei reparti sulla curva ingressi (dati sintetici): automatico = quota delle preferibili sul resto dopo i
// pesi impostati, file per Colab, Excel unico andata e ritorno, reparti messi «obbligatorio» a mano restano rigidi (D-395).
const a=require('node:assert/strict'),P=require('../app/presidi95.js'),A=require('../app/anagrafica98.js'),X=require('../app/people82.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const RAW=[...X.headers.people.slice(0,12),'Riposi fissi',...X.headers.people.slice(19),...DAYS.map(d=>'Riposo '+d)];
function toData(t){const conv=(rows,heads)=>{if(!rows)return[];const h=rows[0];return rows.slice(1).map((r,i)=>({row:i+2,values:heads.map(x=>{const j=h.indexOf(x);return j<0?'':r[j]??'';})})).filter(x=>x.values.some(v=>String(v).trim()!==''));};
 return {reparti:conv(t.Reparti,A.HEAD.reparti),fasce:conv(t['Fasce reparto'],A.HEAD.fasce),regole:conv(t['Regole reparto'],A.HEAD.regole),
  people:conv(t.Dipendenti,RAW),shifts:conv(t['Turni ABC'],X.headers.shifts)};}
const F=(min,dal='',al='')=>({dal,al,min,des:min,obl:0});
const g=(nome,min,extra={})=>({nome,presidio_v95:{...P.blank(),fasce:{FERIALI:[F(min)],SAB:[],DOM:[],FESTIVI:'DOM'},...extra}});
const st=()=>({week_start:'2026-12-07',gruppi_presidio:[g('SCARPE',3),g('SOPPALCO',1),g('CASSA',2),g('MAGAZZINO',2,{conta_commerciale:false})],turni_db:{}});
let s=st();a.deepEqual(P.autoPesi(s),{SCARPE:75,SOPPALCO:25},'quota delle preferibili, cassa e reparti fuori sala esclusi');
s.gruppi_presidio[1].presidio_v95.peso=40;a.deepEqual(P.autoPesi(s),{SCARPE:60},'i reparti automatici si dividono il resto (100 - 40)');
let pay={week_start:'2026-12-07',gruppi_presidio:s.gruppi_presidio.map(x=>({nome:x.nome}))};P.compilePayload(s,pay,()=>false);
a.equal(pay.peso_reparti_v396,true);a.equal(pay.gruppi_presidio.find(x=>x.nome==='SOPPALCO').peso_v396,40);a.equal(pay.gruppi_presidio.find(x=>x.nome==='SCARPE').peso_v396,undefined);
s.presidio_peso_v396=false;pay={week_start:'2026-12-07',gruppi_presidio:[{nome:'SCARPE'}]};P.compilePayload(s,pay,()=>false);a.equal(pay.peso_reparti_v396,undefined,'spento per tutti');
console.log('PASS automatico = quota delle preferibili sul resto dopo i pesi impostati; file per Colab con il solo peso impostato');
s=st();s.gruppi_presidio[0].presidio_v95.peso=30;
const t=A.tables(s);const reg=t[A.SHEETS.regole];a.equal(reg[0].at(-1),'Peso sulla curva (%)');
a.equal(reg.find(r=>r[0]==='SCARPE').at(-1),30);a.equal(reg.find(r=>r[0]==='SOPPALCO').at(-1),'');
const blank=()=>({week_start:'2026-12-07',week_status_by_week:{},gruppi_presidio:[],turni_db:{},entries:{},_dipOrdine:[]});
const r=A.inspectAll(blank(),toData(t));a.deepEqual(r.errors,[]);const s2=A.stageAll(blank(),r);
a.equal(s2.gruppi_presidio.find(x=>x.nome==='SCARPE').presidio_v95.peso,30);a.equal(s2.gruppi_presidio.find(x=>x.nome==='SOPPALCO').presidio_v95.peso,undefined);
const bad=toData(t);bad.regole.find(x=>x.values[0]==='SCARPE').values[12]='120';a.match(JSON.stringify(A.inspectAll(blank(),bad).errors),/Peso sulla curva: scrivi un numero da 0 a 100/);
console.log('PASS Excel unico: colonna «Peso sulla curva (%)», vuota = automatico, andata e ritorno, errore oltre 100');
const h={nome:'SCARPE',presidio_v95:{...P.blank(),versione:1,modalita:'hard',fasce:{FERIALI:[F(2)],SAB:[],DOM:[],FESTIVI:'DOM'}}};P.migrate395(h,{});
a.equal(h.presidio_v95.obl_rigide,true);const pg={nome:'SCARPE'};P.compileGroup(pg,h,'2026-12-07',()=>false,{});a.equal(pg.obl_rigide_v395,true);
const h2={nome:'SCARPE',presidio_v95:{...P.blank(),versione:1,modalita:'',fasce:{FERIALI:[F(2)],SAB:[],DOM:[],FESTIVI:'DOM'}}};P.migrate395(h2,{});
const pg2={nome:'SCARPE'};P.compileGroup(pg2,h2,'2026-12-07',()=>false,{});a.equal(pg2.obl_rigide_v395,undefined);a.equal(pg2.fasce_v95.LUN[0].obl,2);
console.log('PASS orario garantito: obbligatorie rigide solo per i reparti messi «obbligatorio» a mano, gli altri seguono la regola generale');
