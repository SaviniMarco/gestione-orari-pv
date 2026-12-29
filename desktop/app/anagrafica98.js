/* Anagrafica completa in Excel (richiesta Marco 10/12): reparti + dipendenti in un solo file.
 * Fogli: «Reparti» (struttura), «Fasce reparto» (quante persone e quando), «Regole reparto» (obbligatorio/preferibile,
 * copertura accettata, preferenze per Colab), poi «Dipendenti» e «Turni ABC» (people82.js, invariati).
 * Ordine di importazione: reparti → dipendenti → abilitazioni (colonna «Reparti abilitati») → turni A/B/C.
 * Reparti citati in Dipendenti ma non configurati: un solo avviso con la proposta di crearli (previa conferma),
 * invece di un errore per ogni riga. Reparti esistenti modificati: elenco delle differenze e conferma.
 * Tutto o niente: si salva un solo stato, dopo un punto di ripristino (people82.js open()).
 * Funzioni pure (Node e browser): HEAD, tables, inspectAll, stageAll, write. */
(function(root){
'use strict';
const req=n=>{try{return typeof require==='function'?require(n):null;}catch(_){return null;}};
const PX=()=>root.GOPVPeopleExcel||req('./people82.js');
const PP=()=>root.GOPV95Presidi||req('./presidi95.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],FER=DAYS.slice(0,5);
const GIORNI=['FERIALI',...DAYS,'FESTIVI'];
const SHEETS={reparti:'Reparti',fasce:'Fasce reparto',regole:'Regole reparto'};
const HEAD={
 reparti:['Reparto','Conta nel presidio di sala','Pianificato da Colab','Reparto cassa','Festivi'],
 // D-449: Minimo (prima «Preferibili») e Vorrei (prima «Se avanzano ore») con la loro regola; Sempre presenti (prima «Obbligatorie»).
 fasce:['Reparto','Giorni','Dalle','Alle','Minimo','Vorrei','Inderogabile','Sempre presenti','Regola minimo','Regola vorrei'],
 regole:['Reparto','Minimo attivo','Il minimo è','Copertura accettata','Preferisci le persone del reparto','Consenti prestiti da altri reparti','Preferisci pochi turni lunghi','Prima il reparto poi la curva','Priorità (1-10)','Blocco minimo (h)','Persone ideali al giorno','Persone tollerate al giorno','Peso sulla curva (%)']};
/** Intestazioni dei file scaricati prima della D-449, ancora accettate; le due regole possono mancare. */
const EX={'Minimo':['Preferibili'],'Vorrei':['Se avanzano ore','Desiderato'],'Sempre presenti':['Obbligatorie']},FACOLT=['Regola minimo','Regola vorrei'];
const colonna=(nomi,h)=>{for(const x of [h,...(EX[h]||[])]){const j=nomi.indexOf(key(x));if(j>=0)return j;}return -1;};
const regLab=n=>n===100?'fisso':n?n+'%':'se possibile';
function regola(v,nome){const t=clean(v).toLowerCase();if(/^fiss/.test(t))return 100;if(/^se poss/.test(t)||t==='no')return 0;let n=Number(t.replace(/[^\d.,]/g,'').replace(',','.'));if(n>0&&n<=1&&!/%/.test(t))n*=100;n=Math.round(n);
 if(!(n>=1&&n<=100))throw Error(nome+': scrivi fisso, una percentuale (90%, 80%…) oppure se possibile.');return n;}
const FEST=[['DOM','Come la domenica'],['GIORNO','Come il giorno della settimana'],['chiuso','Chiuso'],['PROPRIE','Fasce proprie']];
const MODE=[['hard','Obbligatorio'],['soft','Preferibile'],['','Come la regola generale']];
const PCTS=[100,90,80,70,60,50];
// Stessi campi e valori abituali della scheda Reparti e regole di reparto › Avanzate (ui95-reparti.js).
const ADV_B=[['preferisci_gruppo_nativo',4],['consenti_fallback_reparti',5],['compact_reparto_attivo',6],['priorita_reparto_prima_curva',7]];
const ADV_N=[['priorita',8,1,10,5,1],['min_blocco_reparto_min',9,1,8,5,60],['max_persone_preferite_giorno',10,1,12,2,1],['max_persone_tollerate_giorno',11,1,12,3,1]];
const DAY_LAB={FERIALI:'feriali',LUN:'lunedì',MAR:'martedì',MER:'mercoledì',GIO:'giovedì',VEN:'venerdì',SAB:'sabato',DOM:'domenica',FESTIVI:'festivi'};

const clean=v=>String(v??'').trim();
const key=v=>clean(v).normalize('NFC').replace(/\s+/g,' ').toLocaleUpperCase('it-IT');
const unset=v=>!clean(v);
const clone=o=>JSON.parse(JSON.stringify(o));
const yn=b=>b?'Sì':'No';
function yesNo(v,label){const k=key(v);
 if(['SÌ','SI','TRUE','1','VERO'].includes(k))return true;if(['NO','FALSE','0','FALSO'].includes(k))return false;
 throw Error(label+': scrivi Sì oppure No.');}
function pick(v,list,label){const k=key(v),x=list.find(([c,l])=>key(l)===k||(c&&key(c)===k));
 if(!x)throw Error(label+': scegli tra '+list.map(([,l])=>l).join(', ')+'.');return x[0];}
function name(v){const s=clean(v).replace(/\s+/g,' ');
 if(!s)throw Error('Nome del reparto obbligatorio.');
 if(s.length>40||/[;<>\u0000-\u001f]/.test(s))throw Error('Nome reparto «'+s.slice(0,40)+'»: massimo 40 caratteri, senza ; < >.');return s;}
function num(v,label,min,max,integer){const s=clean(v).replace(',','.');const n=typeof v==='number'?v:/^\d+(\.\d+)?$/.test(s)?Number(s):NaN;
 if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw Error(label+': numero '+(integer?'intero ':'')+'da '+min+' a '+max+'.');return n;}
function pct(v){let n=typeof v==='number'?v:Number(clean(v).replace('%','').replace(',','.'));
 if(typeof v==='number'&&n>0&&n<=1)n=Math.round(n*100);// cella Excel in formato percentuale
 if(!PCTS.includes(n))throw Error('Copertura accettata: scegli tra '+PCTS.map(x=>x+'%').join(', ')+'.');return n;}
function time(v,label){
 if(typeof v==='number'&&v>=0&&v<=1){const m=Math.round(v*1440);if(Math.abs(v*1440-m)<1e-5&&m<=1440)return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
 const c=PP().clock(clean(v).replace('.',':'));if(!c)throw Error(label+': orario non valido, scrivi ad esempio 09:30 (vuoto = '+(label==='Dalle'?'apertura':'chiusura')+').');return c;}
const fasceText=l=>Array.isArray(l)?(l.length?PP().sortF(l).map(f=>`${f.dal||'apertura'}–${f.al||'chiusura'} minimo ${f.min}${f.min?' ('+(PP().regolaMin(f)?regLab(PP().regolaMin(f)):f.obl?'almeno '+f.obl+' sempre':'se possibile')+')':''}${f.des!==f.min?', vorrei '+f.des+' ('+regLab(PP().regolaDes(f))+')':''}${f.ind?' inderogabile':''}`).join(', '):'nessuna'):String(l);
const festOf=p=>Array.isArray(p.fasce.FESTIVI)?'PROPRIE':p.fasce.FESTIVI||'DOM';
const lab=(list,c)=>(list.find(x=>x[0]===c)||[,String(c)])[1];
function newGroup(n){const g={nome:n,righe:2,min_persone:1,vincolo_min_attivo:true,presidio_v95:PP().blank()};PP().ensure(g);return g;}

/** Differenze leggibili tra un reparto prima e dopo l'importazione. */
function diff(a,b){const P=PP(),pa=a.presidio_v95,pb=b.presidio_v95,out=[];
 const cmp=(label,x,y)=>{if(JSON.stringify(x)!==JSON.stringify(y))out.push(label+': '+x+' → '+y);};
 cmp('conta nel presidio di sala',yn(pa.conta_commerciale),yn(pb.conta_commerciale));
 cmp('pianificato da Colab',yn(pa.pianificato),yn(pb.pianificato));
 cmp('reparto cassa',yn(!!a.solo_cassa),yn(!!b.solo_cassa));
 cmp('festivi',lab(FEST,festOf(pa)),lab(FEST,festOf(pb)));
 for(const t of ['FERIALI','SAB','DOM'])cmp('fasce '+DAY_LAB[t],fasceText(pa.fasce[t]||[]),fasceText(pb.fasce[t]||[]));
 for(const d of FER)cmp('fasce '+DAY_LAB[d],pa.giorni?.[d]?fasceText(pa.giorni[d]):'come i feriali',pb.giorni?.[d]?fasceText(pb.giorni[d]):'come i feriali');
 if(Array.isArray(pa.fasce.FESTIVI)||Array.isArray(pb.fasce.FESTIVI))cmp('fasce festivi',fasceText(pa.fasce.FESTIVI),fasceText(pb.fasce.FESTIVI));
 cmp('minimo attivo',yn(pa.attivo),yn(pb.attivo));
 cmp('il minimo è',lab(MODE,pa.modalita||''),lab(MODE,pb.modalita||''));
 cmp('copertura accettata',P.pctOf(a)+'%',P.pctOf(b)+'%');
 cmp('peso sulla curva',pa.peso!=null?pa.peso+'%':'automatico',pb.peso!=null?pb.peso+'%':'automatico');
 for(const [k,i] of ADV_B)cmp(HEAD.regole[i].toLowerCase(),yn(a[k]!==false),yn(b[k]!==false));
 for(const [k,i,,,d,div] of ADV_N)cmp(HEAD.regole[i].toLowerCase(),(a[k]??d*div)/div,(b[k]??d*div)/div);
 return out;}

/** Fogli Reparti, Fasce reparto, Regole reparto. Celle vuote = il dato resta com'è. */
function inspectReparti(state,data){
 const P=PP(),errors=[],warnings=[],cur=state.gruppi_presidio||[];
 const byKey=new Map(cur.map((g,i)=>[key(g.nome),i])),work=new Map(),order=[];
 const issue=(tab,row,e)=>errors.push({tab,row,message:e.message});
 const take=(raw,create)=>{const n=name(raw),k=key(n);
  if(work.has(k))return work.get(k);
  if(byKey.has(k)){const i=byKey.get(k),g=clone(cur[i]);P.ensure(g);P.migrate395?.(g,state);const w={name:g.nome,idx:i,g,old:cur[i]};work.set(k,w);return w;}
  if(!create)throw Error('Reparto «'+n+'» non è nel foglio Reparti né nel programma: aggiungilo al foglio Reparti.');
  const w={name:n,idx:-1,g:newGroup(n),old:null};work.set(k,w);order.push(k);return w;};
 const seen=new Set();
 for(const {row,values:v} of data.reparti||[])try{
  const k=key(name(v[0]));if(seen.has(k))throw Error('Reparto ripetuto nel foglio Reparti.');seen.add(k);
  const w=take(v[0],true),p=w.g.presidio_v95;
  if(!unset(v[1]))p.conta_commerciale=yesNo(v[1],HEAD.reparti[1]);
  if(!unset(v[2]))p.pianificato=yesNo(v[2],HEAD.reparti[2]);
  if(!unset(v[3]))w.g.solo_cassa=yesNo(v[3],HEAD.reparti[3]);
  if(!unset(v[4])){const f=pick(v[4],FEST,HEAD.reparti[4]);w.fest=f;if(f!=='PROPRIE')p.fasce.FESTIVI=f;else if(!Array.isArray(p.fasce.FESTIVI))p.fasce.FESTIVI=clone(p.fasce.DOM||[]);}
 }catch(e){issue(SHEETS.reparti,row,e);}
 // Fasce: le righe di un reparto per un tipo di giorno sostituiscono tutte le fasce di quel tipo.
 const lists=new Map();
 for(const {row,values:v} of data.fasce||[])try{
  const w=take(v[0],false),g=key(v[1]);if(!GIORNI.includes(g))throw Error('Giorni: scegli tra '+GIORNI.join(', ')+'.');
  const lk=key(w.name)+'|'+g;if(!lists.has(lk))lists.set(lk,{w,g,rows:[],marker:null,row});const L=lists.get(lk);
  const d=key(v[2]);
  if(d==='NESSUNA'||d==='COME FERIALI'){
   if(d==='COME FERIALI'&&!FER.includes(g))throw Error('«Come feriali» vale solo per LUN…VEN.');
   if(L.rows.length||L.marker)throw Error('«'+clean(v[2])+'» deve essere l’unica riga di '+w.name+' per '+g+'.');L.marker=d;continue;}
  if(L.marker)throw Error('«'+L.marker.toLowerCase()+'» deve essere l’unica riga di '+w.name+' per '+g+'.');
  const dal=unset(v[2])?'':time(v[2],'Dalle'),al=unset(v[3])?'':time(v[3],'Alle');
  const min=num(v[4],'Minimo',0,30,true),des=unset(v[5])?min:num(v[5],'Vorrei',0,30,true);
  if(des<min)throw Error('«Vorrei» non può essere più basso del minimo.');
  const f=P.fascia(dal,al,min,des);if(!unset(v[6])&&yesNo(v[6],'Inderogabile'))f.ind=true;
  if(!unset(v[7])){const o=num(v[7],'Sempre presenti',0,30,true);if(o>min)throw Error('«Sempre presenti» non può essere più del minimo.');f.obl=o;delete f.ind;w.newFmt=true;}else if(unset(v[8])){f._old=true;}
  if(!unset(v[8])){const n=regola(v[8],'Regola minimo'),o=f.obl||0;P.setRegola(f,'min',n);if(n!==100&&o<min)f.obl=o;delete f.ind;w.newFmt=true;}
  if(!unset(v[9]))P.setRegola(f,'des',regola(v[9],'Regola vorrei'));
  L.rows.push(f);
 }catch(e){issue(SHEETS.fasce,row,e);}
 for(const {w,g,rows,marker,row} of lists.values()){
  const errs=rows.length?P.validate(rows):[];if(errs.length){errors.push({tab:SHEETS.fasce,row,message:w.name+' '+DAY_LAB[g]+': '+errs[0]});continue;}
  const p=w.g.presidio_v95,list=marker?[]:P.sortF(rows);
  if(g==='FERIALI'||g==='SAB'||g==='DOM')p.fasce[g]=list;
  else if(g==='FESTIVI'){if(w.fest&&w.fest!=='PROPRIE'){errors.push({tab:SHEETS.fasce,row,message:w.name+': hai indicato fasce per i festivi ma nel foglio Reparti i festivi sono «'+lab(FEST,w.fest)+'». Scegli «Fasce proprie».'});continue;}p.fasce.FESTIVI=list;}
  else if(marker==='COME FERIALI')delete p.giorni[g];else p.giorni[g]=list;
 }
 const seenR=new Set();
 for(const {row,values:v} of data.regole||[])try{
  const w=take(v[0],false),k=key(w.name);if(seenR.has(k))throw Error('Reparto ripetuto nel foglio Regole reparto.');seenR.add(k);
  const g=w.g,p=g.presidio_v95;
  if(!unset(v[1]))p.attivo=yesNo(v[1],HEAD.regole[1]);
  if(!unset(v[2])){p.modalita=pick(v[2],MODE,HEAD.regole[2]);if(p.modalita==='hard'||p.modalita==='soft')w.legacyMode=p.modalita;}
  if(!unset(v[3])){const n=pct(v[3]);if(n>=100)delete p.copertura_pct;else p.copertura_pct=n;delete g.copertura_min_pct_v96;}
  // D-396: colonna facoltativa (file precedenti senza colonna = invariato); vuota o «Automatico» = quota delle preferibili
  if(v.length>12){const t=String(v[12]??'').trim();if(unset(v[12])||/^auto/i.test(t))delete p.peso;else{const n=Number(t.replace('%','').replace(',','.'));if(!isFinite(n)||n<0||n>100)throw Error('Peso sulla curva: scrivi un numero da 0 a 100 oppure lascia vuoto (automatico).');p.peso=Math.round(n);}}
  for(const [f,i] of ADV_B)if(!unset(v[i]))g[f]=yesNo(v[i],HEAD.regole[i]);
  for(const [f,i,a,b,,div] of ADV_N)if(!unset(v[i]))g[f]=Math.round(num(v[i],HEAD.regole[i],a,b,div===1)*div);
  if(g.max_persone_tollerate_giorno!=null&&g.max_persone_preferite_giorno!=null&&g.max_persone_tollerate_giorno<g.max_persone_preferite_giorno)
   throw Error('Persone tollerate al giorno non può essere minore delle persone ideali.');
 }catch(e){issue(SHEETS.regole,row,e);}
 // D-395: righe di un file precedente (senza «Obbligatorie»): obbligatorie = preferibili se il minimo era obbligatorio
 // (o «sempre 100%» con copertura ridotta), altrimenti 0; poi «Il minimo è» resta solo acceso/spento.
 for(const w of work.values()){const p=w.g.presidio_v95;if(!p)continue;const def=P.generalMode?P.generalMode(state,w.g):'hard';
  const m=String(p.modalita||def||'hard').toLowerCase(),pc=P.pctOf(w.g)<100;
  for(const L of [p.fasce.FERIALI,p.fasce.SAB,p.fasce.DOM,Array.isArray(p.fasce.FESTIVI)?p.fasce.FESTIVI:null,...Object.values(p.giorni||{})])for(const f of L||[])
   if(f._old||(w.legacyMode&&!w.newFmt)){f.obl=(m==='hard'&&!pc)||(pc&&f.ind)?f.min:0;delete f.ind;delete f._old;}
  if(p.versione>=2&&p.modalita!=='off')p.modalita='';}
 const created=[],changed=[];
 for(const w of work.values()){P.syncLegacy(w.g);
  if(!w.old){created.push(w.name);const p=w.g.presidio_v95;if(!['FERIALI','SAB','DOM'].some(t=>(p.fasce[t]||[]).length))warnings.push({tab:SHEETS.fasce,row:0,message:w.name+': nessuna fascia di presidio, completala in Reparti e regole di reparto o nel foglio Fasce reparto.'});}
  else{const old=clone(w.old);P.ensure(old);P.migrate395?.(old,state);P.syncLegacy(old);const d=diff(old,w.g);if(d.length){w.diff=d;changed.push(w.name);}}}
 return {errors,warnings,work,order,created,changed};}

/** Reparti citati in Dipendenti (Reparto, Reparti abilitati) che non esistono né nel programma né nel foglio Reparti. */
function missingFrom(state,data,R){const known=new Set([...(state.gruppi_presidio||[]).map(g=>key(g.nome)),...R.work.keys()]);
 const arch=new Set((state.reparti_archiviati||[]).map(r=>key(r?.reparto?.nome)));const m=new Map();
 const add=(raw,row)=>{let n;try{n=name(raw);}catch(_){return;}const k=key(n);if(known.has(k))return;if(!m.has(k))m.set(k,{name:n,rows:[],archived:arch.has(k)});m.get(k).rows.push(row);};
 for(const {row,values:v} of data.people||[]){if(!unset(v[4]))add(v[4],row);if(!unset(v[13])&&key(v[13])!=='NESSUNO')clean(v[13]).split(';').map(clean).filter(Boolean).forEach(x=>add(x,row));}
 return [...m.values()];}

/** Anteprima completa, nell'ordine reparti → dipendenti → abilitazioni → turni. Niente viene salvato. */
function inspectAll(state,data,opt={}){
 const R=inspectReparti(state,data),missing=missingFrom(state,data,R);
 const groups=[];const used=new Set();
 for(const g of state.gruppi_presidio||[]){const w=R.work.get(key(g.nome));groups.push(w?w.g:g);used.add(key(g.nome));}
 for(const k of R.order)groups.push(R.work.get(k).g);
 for(const x of missing)groups.push(newGroup(x.name));// sempre nell'anteprima: niente errori a cascata
 const virtual={...state,gruppi_presidio:groups};
 const hasPeople=(data.people||[]).length>0;
 const people=hasPeople?PX().inspect(virtual,{people:data.people,shifts:data.shifts||[]}):{errors:(data.shifts||[]).length?[{tab:'Turni ABC',row:0,message:'Turni A/B/C senza il foglio Dipendenti compilato.'}]:[],warnings:[],changes:[]};
 const errors=[...R.errors,...people.errors];
 if(!hasPeople&&!R.work.size&&!errors.length)errors.push({tab:'File',row:0,message:'Il file non contiene reparti né dipendenti da importare.'});
 const warnings=[...R.warnings,...people.warnings,...missing.filter(x=>x.archived).map(x=>({tab:'Dipendenti',row:x.rows[0],message:x.name+' è un reparto archiviato: verrà creato nuovo e vuoto. Per riprendere le sue impostazioni annulla e ripristinalo da Reparti e regole di reparto › Reparti archiviati.'}))];
 const createMissing=!!opt.createMissing,confirmChanges=!!opt.confirmChanges;
 const total=R.created.length+R.changed.length+missing.length+people.changes.length;
 const ready=!errors.length&&total>0&&(!missing.length||createMissing)&&(!R.changed.length||confirmChanges);
 return {errors,warnings,reparti:R,missing,people,groups,createMissing,confirmChanges,ready,
  counts:{repartiNuovi:R.created.length,repartiModificati:R.changed.length,repartiMancanti:missing.length,
   dipendentiNuovi:people.changes.filter(x=>!x.old).length,dipendentiAggiornati:people.changes.filter(x=>x.old).length}};}

/** Stato finale da salvare in un colpo solo. */
function stageAll(state,rep){
 if(rep.errors.length)throw Error('Correggi le righe indicate prima di importare.');
 if(rep.missing.length&&!rep.createMissing)throw Error('Conferma la creazione dei reparti mancanti.');
 if(rep.reparti.changed.length&&!rep.confirmChanges)throw Error('Conferma le modifiche ai reparti esistenti.');
 let next=structuredClone(state);next.gruppi_presidio=clone(rep.groups);
 const touched=rep.reparti.created.length+rep.reparti.changed.length+rep.missing.length;
 if(rep.people.changes.length)next=PX().stage(next,rep.people);
 else if(touched&&['validata','pubblicata'].includes(next.week_status_by_week?.[next.week_start]||next.week_status)&&next.week_start){
  next.week_status='modificata';next.week_status_by_week??={};next.week_status_by_week[next.week_start]='modificata';}
 return next;}

// ---------- esportazione (e modello vuoto) ----------
function personRow(p,n){const H=PX().headers.people,sp=clean(n).split(' ');
 const v={Matricola:clean(p.matricola),Cognome:p.cognome||sp[0]||'',Nome:p.nome_dip||sp.slice(1).join(' ')||'',
  'Ore settimanali':p.fte??'',Reparto:p.gruppo_presidio||'','Tipo orario':p.fless===false?'Fisso':'Flessibile',
  'Chiavi apertura':yn(!!p.chiavi_apertura),'Chiavi chiusura':yn(!!p.chiavi_chiusura),'Disponibile weekend':yn(p.wk_disponibile!==false),
  'Giorni di lavoro':Number(p.giorni_lav_contratto)?Number(p.giorni_lav_contratto):'Auto','Riposi minimi':Number(p.giorni_lav_contratto)?'':p.riposi_min??'',
  'Riposi consecutivi':yn(p.riposi_consecutivi!==false),'Reparti abilitati':(p.reparti_abilitati||[]).join(';')||'Nessuno',
  'Figura di responsabilità':clean(p.responsabilita)||'No','Ore massime cassa':p.ore_cassa_max_sett||0,'Escluso dal presidio':yn(!!p.escluso_presidio),
  'Chiusura come riposo':yn(!!p.chiusura_come_riposo),Note:p.note_scheduler||''};
 DAYS.forEach(d=>v['Riposo '+d]=yn((p.off_days_fissi||[]).includes(d)));
 return H.map(h=>v[h]??'');}
const ISTR=[['Anagrafica del negozio: reparti e dipendenti in un solo file'],
 ['Ordine di importazione: Reparti → Fasce reparto → Regole reparto → Dipendenti → Reparti abilitati → Turni ABC. Si salva tutto insieme o niente.'],
 ['Cella vuota = il dato resta com’è. Il nome del reparto è la chiave: per rinominarlo usa Reparti e regole di reparto nel programma.'],
 ['Reparti: «Conta nel presidio di sala» No per reparti di servizio (magazzino, direzione). Festivi: Come la domenica, Come il giorno della settimana, Chiuso o Fasce proprie.'],
 ['Fasce reparto: una riga per fascia. Giorni = FERIALI (lun–ven), LUN…VEN (giorno feriale diverso), SAB, DOM, FESTIVI (con «Fasce proprie»).'],
 ['Le righe di un reparto per un tipo di giorno sostituiscono tutte le sue fasce di quel tipo. Dalle vuoto = apertura, Alle vuoto = chiusura.'],
 ['Per togliere le fasce: Dalle = «Nessuna» (unica riga). Per un giorno LUN…VEN che torna come i feriali: Dalle = «Come feriali».'],
 ['Per ogni fascia: Minimo = persone che servono sempre; Vorrei = quante ne vorresti quando le ore bastano. Regola minimo e Regola vorrei: fisso, 90%, 80%, 70%, 60%, 50% (parte delle ore della fascia da coprire comunque nella settimana) oppure se possibile. Sempre presenti: persone fisse anche quando il minimo non è fisso; se la regola è fisso conta il minimo. Inderogabile: solo file vecchi.'],
 ['Esempio: CASSA · FERIALI · 09:00 · 13:00 · 2 · 3 · No · 0 · 90% · se possibile   e   CASSA · SAB · (vuoto) · (vuoto) · 2 · 3 · No · 2 · fisso · 80%'],
 ['Regole reparto: Minimo attivo Sì/No. «Il minimo è» vale solo nei file precedenti (Obbligatorio = minimo fisso). Copertura accettata 100%…50%: quota minima delle ore dei minimi non fissi nella settimana; i minimi fissi valgono sempre.'],
 ['Valori abituali delle preferenze per Colab: priorità 5, blocco minimo 5 h, 2 persone ideali e 3 tollerate al giorno.'],
 ['Dipendenti: un reparto non ancora configurato viene proposto per la creazione (vuoto), con conferma. Reparti abilitati: separati da ; oppure Nessuno.'],
 ['Turni ABC: solo per i dipendenti con tipo orario Fisso. Orari HH:MM.']];
function tables(state,{filled=true}={}){const P=PP(),X=PX(),out={Istruzioni:ISTR};
 const gs=filled?(state.gruppi_presidio||[]).map(g=>{const c=clone(g);P.ensure(c);P.migrate395?.(c,state);return c;}):[];
 out[SHEETS.reparti]=[HEAD.reparti,...gs.map(g=>{const p=g.presidio_v95;return[g.nome,yn(p.conta_commerciale),yn(p.pianificato),yn(!!g.solo_cassa),lab(FEST,festOf(p))];})];
 const fr=[HEAD.fasce];const put=(g,t,l,empty)=>{if(!l.length){if(empty)fr.push([g.nome,t,'Nessuna','','','','','','','']);return;}
  for(const f of P.sortF(l))fr.push([g.nome,t,f.dal||'',f.al||'',f.min,f.des,yn(!!f.ind),f.obl||0,f.min?regLab(P.regolaMin(f)):'',f.des>f.min?regLab(P.regolaDes(f)):'']);};
 for(const g of gs){const p=g.presidio_v95;put(g,'FERIALI',p.fasce.FERIALI||[],false);for(const d of FER)if(p.giorni?.[d])put(g,d,p.giorni[d],true);
  put(g,'SAB',p.fasce.SAB||[],false);put(g,'DOM',p.fasce.DOM||[],false);if(Array.isArray(p.fasce.FESTIVI))put(g,'FESTIVI',p.fasce.FESTIVI,true);}
 out[SHEETS.fasce]=fr;
 out[SHEETS.regole]=[HEAD.regole,...gs.map(g=>{const p=g.presidio_v95,r=[g.nome,yn(p.attivo),lab(MODE,p.modalita||''),P.pctOf(g)+'%'];
  for(const [k,i] of ADV_B)r[i]=yn(g[k]!==false);for(const [k,i,,,d,div] of ADV_N)r[i]=(g[k]??d*div)/div;r[12]=p.peso!=null&&p.peso!==''?p.peso:'';return r;})];
 const ppl=filled?Object.entries(state.turni_db||{}).filter(([,p])=>p&&typeof p==='object'):[];
 const skipped=ppl.filter(([,p])=>!clean(p.matricola)).map(([n])=>n);
 const ok=ppl.filter(([,p])=>clean(p.matricola));
 out.Dipendenti=[X.headers.people,...ok.map(([n,p])=>personRow(p,n))];
 const sh=[X.headers.shifts];for(const [,p] of ok)if(p.fless===false)for(const L of ['A','B','C'])for(const d of DAYS){const x=p.turni?.[L]?.[d];if(x?.e1&&x?.u1)sh.push([clean(p.matricola),L,d,x.e1,x.u1,x.e2||'',x.u2||'']);}
 out['Turni ABC']=sh;
 Object.defineProperty(out,'_skipped',{value:skipped,enumerable:false});
 return out;}

// ---------- scrittura xlsx (elenchi a valori fissi, testo per matricole e orari) ----------
const SI_NO='"Sì,No"';
function lists(name){const R='Reparti!$A$2:$A$500',q=a=>'"'+a.join(',')+'"';
 const L={};
 if(name===SHEETS.reparti){L[2]=L[3]=L[4]=SI_NO;L[5]=q(FEST.map(x=>x[1]));}
 if(name===SHEETS.fasce){L[1]=R;L[2]=q(GIORNI);L[7]=SI_NO;L[9]=L[10]=q(['fisso','90%','80%','70%','60%','50%','se possibile']);}
 if(name===SHEETS.regole){L[1]=R;L[2]=SI_NO;L[3]=q(MODE.map(x=>x[1]));L[4]=q(PCTS.map(x=>x+'%'));[5,6,7,8].forEach(i=>L[i]=SI_NO);}
 if(name==='Dipendenti'){const H=PX().headers.people;H.forEach((h,i)=>{if(h==='Reparto')L[i+1]=R;else if(h==='Tipo orario')L[i+1]='"Fisso,Flessibile"';
  else if(/^(Chiavi|Disponibile|Riposi consecutivi|Riposo |Escluso|Chiusura come)/.test(h))L[i+1]=SI_NO;});}
 if(name==='Turni ABC'){L[2]='"A,B,C"';L[3]=q(DAYS);}
 return L;}
const TEXT_COLS={[SHEETS.fasce]:[3,4],'Turni ABC':[1,4,5,6,7],Dipendenti:[1]};
async function write(tbl,Zip=root.JSZip,type='blob',opt={}){const LISTS=opt.lists||lists,TEXT=opt.text||TEXT_COLS;
 const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PR='http://schemas.openxmlformats.org/package/2006/relationships';
 const esc=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const col=i=>i<26?String.fromCharCode(65+i):col(Math.floor(i/26)-1)+col(i%26);
 const dec='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',names=Object.keys(tbl),zip=new Zip();
 zip.file('[Content_Types].xml',dec+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');
 zip.file('_rels/.rels',dec+'<Relationships xmlns="'+PR+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file('xl/workbook.xml',dec+'<workbook xmlns="'+NS+'" xmlns:r="'+R+'"><sheets>'+names.map((n,i)=>'<sheet name="'+esc(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
 zip.file('xl/_rels/workbook.xml.rels',dec+'<Relationships xmlns="'+PR+'">'+names.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+R+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rIdS" Type="'+R+'/styles" Target="styles.xml"/></Relationships>');
 // stili: 0 normale, 1 intestazione, 2 testo (@), 3 testo a capo, 4 collegamento, 5 titolo
 zip.file('xl/styles.xml',dec+'<styleSheet xmlns="'+NS+'"><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><u/><color rgb="FF1F5FBF"/><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FF20364D"/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF20364D"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 // indice cliccabile in testa alle istruzioni (il foglio Istruzioni non si rilegge)
 const altri=names.filter(n=>n!=='Istruzioni'),IDX=altri.length>3?altri.length:0;
 // larghezza dal contenuto: né celle tagliate né colonne vuote larghissime
 const largh=(rows,j)=>{let m=8;rows.slice(0,400).forEach((r,i)=>{const s=String(r?.[j]??'');m=Math.max(m,i?Math.min(44,s.length):Math.min(24,Math.max(...s.split(/\s+/).map(x=>x.length),Math.ceil(s.length/2))));});return m+4;};
 names.forEach((n,ix)=>{const rows=n==='Istruzioni'&&IDX?[tbl[n][0],['Vai al foglio:'],...altri.map(x=>[x]),[''],...tbl[n].slice(1)]:tbl[n],w=n==='Istruzioni'?1:Math.max(1,(rows[0]||[]).length),text=TEXT[n]||[];
  const cols='<cols>'+(n==='Istruzioni'?'<col min="1" max="1" width="140" customWidth="1"/>':Array.from({length:w},(_,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+largh(rows,j)+'" customWidth="1"'+(text.includes(j+1)?' style="2"':'')+'/>').join(''))+'</cols>';
  const data=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{const ref=col(j)+(i+1),s=n==='Istruzioni'?(i===0?5:IDX&&i>1&&i<IDX+2?4:3):i===0?1:text.includes(j+1)?2:0;
   if(v==null||v==='')return '<c r="'+ref+'" s="'+s+'"/>';
   if(typeof v==='number'&&Number.isFinite(v)&&s!==2)return '<c r="'+ref+'" s="'+s+'"><v>'+v+'</v></c>';
   return '<c r="'+ref+'" t="inlineStr" s="'+s+'"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';}).join('')+'</row>').join('');
  const L=LISTS(n)||{},dv=Object.entries(L).filter(([,f])=>f).map(([c,f])=>'<dataValidation type="list" allowBlank="1" showErrorMessage="1"'+(/^Reparti!/.test(f)?' errorStyle="warning" error="Reparto non presente nel foglio Reparti: all’importazione il programma propone di crearlo."':' error="Scegli un valore dall’elenco."')+' sqref="'+col(+c-1)+'2:'+col(+c-1)+'2000"><formula1>'+esc(f)+'</formula1></dataValidation>');
  const pane=n==='Istruzioni'?'':'<sheetViews><sheetView workbookViewId="0"><pane '+(w>6?'xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight"':'ySplit="1" topLeftCell="A2" activePane="bottomLeft"')+' state="frozen"/></sheetView></sheetViews>';
  const filtro=n!=='Istruzioni'&&rows.length>2?'<autoFilter ref="A1:'+col(w-1)+rows.length+'"/>':'';
  const link=n==='Istruzioni'&&IDX?'<hyperlinks>'+altri.map((x,k)=>'<hyperlink ref="A'+(k+3)+'" location="'+esc("'"+x.replace(/'/g,"''")+"'!A1")+'" display="'+esc(x)+'"/>').join('')+'</hyperlinks>':'';
  zip.file('xl/worksheets/sheet'+(ix+1)+'.xml',dec+'<worksheet xmlns="'+NS+'">'+pane+cols+'<sheetData>'+data+'</sheetData>'+filtro+(dv.length?'<dataValidations count="'+dv.length+'">'+dv.join('')+'</dataValidations>':'')+link+'</worksheet>');});
 return zip.generateAsync({type,compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}

const api={colonna,FACOLT,HEAD,SHEETS,GIORNI,inspectReparti,inspectAll,stageAll,tables,write,diff,lists,TEXT_COLS,ISTR};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.GOPVAnagrafica=api;
/** Esporta reparti e dipendenti del negozio (ricostruisce l'anagrafica in un altro database). */
api.download=async function(){const S=D;// stato globale del programma (come people82.js)
 try{const t=tables(S,{filled:true}),blob=await write(t);
  const a=document.createElement('a'),pv=String(S.codice_negozio||S.nome_pv||'negozio').replace(/[^\w-]+/g,'_');
  a.download='Anagrafica_'+pv+'_'+new Date().toISOString().slice(0,10)+'.xlsx';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
  const n=(S.gruppi_presidio||[]).length,m=t.Dipendenti.length-1;
  const msg='Anagrafica esportata: '+n+' reparti, '+m+' dipendenti'+(t._skipped.length?'. Senza matricola, non esportati: '+t._skipped.join(', '):'')+'.';
  if(typeof root.notify==='function')root.notify(msg);return msg;
 }catch(e){root.alert?.('Esportazione non riuscita: '+e.message);return null;}};
})(typeof window!=='undefined'?window:globalThis);
