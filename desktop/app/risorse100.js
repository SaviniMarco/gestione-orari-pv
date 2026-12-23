/* Modello unico del tempo e delle risorse + attività operative (mandato Marco 12/12, EV-03, EV-05…EV-11).
 * Fonte unica, pura (nessun DOM), usata da: controllo finale e server (week-audit83), copertura per reparto (reparti280 tramite
 * week-audit83), controllo prima di Colab, bilancio ore, griglia «Organizzazione», Excel unico, file per Colab.
 *
 * Dati
 *  D.attivita_v100 = {catalogo:[attività], rev}          anagrafica delle attività (ID stabile, mai riusato)
 *  riga del turno: row.attivita = [{id, da:'07:00', a:'10:00'}]   tempo della persona dedicato a un'attività
 *
 * Regole
 *  - Una fascia di 15' di una persona ha UN solo impiego: attività operativa OPPURE vendita (reparto / cassa).
 *  - L'attività dice se in quel tempo la persona conta nel presidio vendita, nel presidio del reparto, in cassa
 *    (predefinito: no, no, no; presenza fisica sì). Nessuna percentuale: conta o non conta.
 *  - Le ricorrenze NON sono copiate nelle settimane: le occorrenze si calcolano dalla data, quindi non si duplicano
 *    al cambio settimana, alla riapertura o dopo un'importazione. Una modifica della «serie futura» è una versione con
 *    data di inizio: le date precedenti (settimane consuntivate) non cambiano.
 *  - Senza attività configurate nessun risultato cambia (tutte le funzioni restituiscono «nessuna attività»).
 */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const num=(v,d=0)=>Number.isFinite(Number(v))?Number(v):d;
const pt=t=>{if(t==='24:00')return 1440;const m=String(t||'').trim().match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/);return m?Number(m[1])*60+Number(m[2]):-1;};
const hh=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const up=s=>String(s||'').trim().toUpperCase();
const clone=x=>JSON.parse(JSON.stringify(x));
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const addDays=(iso,n)=>{const d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return ymd(d);};
const dayCode=iso=>DAYS[(new Date(iso+'T00:00:00').getDay()+6)%7];
const mondayOf=iso=>{const d=new Date(iso+'T00:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d);};
const weeksBetween=(a,b)=>Math.round((new Date(mondayOf(b)+'T00:00:00')-new Date(mondayOf(a)+'T00:00:00'))/(7*864e5));

const MODALITA=['fissa','fascia','monte_giorno','monte_settimana','matrice'];
// EV-33 (B2): matrice temporale. tipo «fabbisogno» = persone contemporanee per fascia (minimo/desiderato/massimo);
// «finestre» = celle in cui il motore può collocare il monte ore (al giorno o nella settimana), non un obbligo per cella.
// Orari assoluti «HH:MM» o relativi all'orario del giorno: «A-60» (60' prima dell'apertura), «A», «C+30» (30' dopo la chiusura).
const MTIPI=['fabbisogno','finestre'];
function blankMatrix(){return {tipo:'fabbisogno',monte_min:0,monte_per:'settimana',giorni:{}};}
/** Orario assoluto o relativo → minuti, con op={a,b} apertura/chiusura del giorno (null = chiuso: valgono solo gli assoluti). */
function resolveT(t,op){const s=String(t??'').trim().toUpperCase().replace(/\s+/g,'');const m=s.match(/^([AC])([+-]\d{1,3})?$/);
  if(m){if(!op)return -1;const base=m[1]==='A'?op.a:op.b;return base+(m[2]?Number(m[2]):0);}return pt(s);}
/** Orario su cui controllare un orario relativo: il primo giorno aperto noto, altrimenti 9–20. */
function typicalOpen(open){if(typeof open==='function')for(const g of DAYS){const o=open(g);if(o)return o;}return {a:540,b:1200};}
/** D-411: orario legato al negozio in parole: «30 min prima dell'apertura», «all'apertura», «1 h dopo la chiusura». */
function relText(t){const m=String(t??'').trim().toUpperCase().replace(/\s+/g,'').match(/^([AC])([+-]\d{1,3})?$/);if(!m)return String(t??'');const n=Number(m[2]||0),ap=m[1]==='A';
  return n?`${fmt(Math.abs(n))} ${n<0?'prima':'dopo'} ${ap?"dell’apertura":'della chiusura'}`:ap?'all’apertura':'alla chiusura';}
/** D-411: gli stessi orari legati all'apertura o alla chiusura. Un'attività che finisce entro metà giornata segue l'apertura. */
function toRel(da,a,op){const x=pt(da),y=pt(a);if(x<0||y<=x||!op)return null;const base=x>=op.b||(op.b-x)<(y-op.a)?['C',op.b]:['A',op.a];
  const w=m=>base[0]+(m===base[1]?'':(m>base[1]?'+':'')+(m-base[1]));return Math.abs(x-base[1])>999||Math.abs(y-base[1])>999?null:{ora_da:w(x),ora_a:w(y)};}
function isRel(t){return /^\s*[AaCc]\s*([+-]\s*\d{1,3})?\s*$/.test(String(t??''));}
/** Fasce della matrice in un giorno, risolte in minuti e ordinate: [{a,b,min,des,max}]. */
function bandsOf(x,g,op){const L=(x.matrice?.giorni||{})[g]||[];return L.map(f=>{const a=resolveT(f.da,op),b=resolveT(f.a,op),mn=Math.max(0,Math.round(num(f.min,0))),de=Math.max(mn,Math.round(num(f.des,mn))),mx=Math.max(de,Math.round(num(f.max,de)));
  return {a,b,min:mn,des:de,max:mx};}).filter(f=>f.a>=0&&f.b>f.a&&f.b<=1440).sort((p,q)=>p.a-q.a);}
const RICORRENZE=['una_tantum','giornaliera','giorni','settimanale','ogni_n_settimane','mensile','date','periodo'];
// Modelli proposti (il direttore li può cambiare, duplicare, eliminare): nessuna regola aziendale imposta.
const ESEMPI=['Scarico merce','Ricevimento merce','Sistemazione magazzino','Riassortimento','Visual merchandising','Preparazione promozioni',
 'Preparazione Fuori Tutto','Cambi prezzo','Inventario','Preparazione ordini web','Gestione resi','Formazione','Riunioni',
 'Attività amministrative','Pulizia e manutenzione','Attività di direzione'];

function blank(over){return Object.assign({
  id:'',nome:'',descrizione:'',colore:'#7c5cbf',icona:'',reparto:'',priorita:3,obbligatoria:true,dal:'',al:'',stato:'attiva',
  persone_min:1,persone_desiderate:1,persone_max:1,
  modalita:'fissa',ora_da:'',ora_a:'',durata_min:0,monte_min:0,monte_per:'complessive',
  blocco_min_min:0,blocco_max_min:0,divisibile_persone:true,divisibile_tempo:false,continuita:true,
  giorni_consentiti:[],fasce_consentite:[],scadenza:'',persone_diverse:true,
  competenze:[],responsabili_min:0,
  persone:{tutti:false,obbligatorie:[],preferenziali:[],abilitate:[],escluse:[],responsabili:[]},
  sostituibile:true,presenza_fisica:true,presidio_vendita:false,presidio_reparto:false,cassa:false,apertura_chiusura:true,
  fuori_orario:true,giorno_chiuso:false,
  ricorrenza:{tipo:'giorni',giorni:[],ogni_n:1,inizio:'',date:[],giorno_mese:1},
  matrice:blankMatrix(),
  eccezioni:[],versioni:[],note:''},over||{});}

function store(D){return D?.attivita_v100&&Array.isArray(D.attivita_v100.catalogo)?D.attivita_v100:null;}
function catalog(D){return store(D)?.catalogo||[];}
function hasActivities(D){return catalog(D).some(a=>a&&a.stato!=='archiviata');}
function ensure(D){D.attivita_v100=store(D)||{catalogo:[],rev:0};return D.attivita_v100;}
function newId(D){const used=new Set(catalog(D).map(a=>a.id));let i=catalog(D).length+1,id;do{id='att-'+String(i++).padStart(3,'0');}while(used.has(id));return id;}
function byId(D,id){return catalog(D).find(a=>a&&a.id===id)||null;}

// ---------- anagrafica: crea, modifica, duplica, sospendi, archivia, elimina ----------
function validate(a,open){const e=[];
  if(!String(a.nome||'').trim())e.push('Nome mancante.');
  if(!MODALITA.includes(a.modalita))e.push('Modalità non valida: '+a.modalita);
  const mn=num(a.persone_min,0),de=num(a.persone_desiderate,mn),mx=num(a.persone_max,de);
  if(mn<0||de<mn||mx<de)e.push('Persone: serve minimo ≤ desiderato ≤ massimo.');
  if(a.modalita==='fissa'||a.modalita==='fascia'){const rel=isRel(a.ora_da)||isRel(a.ora_a),op=rel?typicalOpen(open):null,x=resolveT(a.ora_da,op),y=resolveT(a.ora_a,op);if(x<0||y<=x||y>1440)e.push('Orario non valido ('+(a.ora_da||'—')+'–'+(a.ora_a||'—')+').');
    if(a.modalita==='fascia'&&!(num(a.durata_min,0)>0&&num(a.durata_min,0)<=y-x))e.push('Durata della fascia flessibile mancante o più lunga della fascia.');}
  if((a.modalita==='monte_giorno'||a.modalita==='monte_settimana')&&!(num(a.monte_min,0)>0))e.push('Monte ore mancante.');
  if(a.modalita==='matrice'){const M=a.matrice||{},G=M.giorni||{};if(!MTIPI.includes(M.tipo))e.push('Tipo di matrice non valido.');
    let any=false;for(const g of Object.keys(G)){if(!DAYS.includes(g)){e.push('Giorno non valido nella matrice: '+g);continue;}
      const op=(typeof open==='function'&&open(g))||{a:540,b:1200};// orario del negozio se noto, altrimenti un orario tipo
      const L=(G[g]||[]).map((f,i)=>({f,i,a:resolveT(f.da,op),b:resolveT(f.a,op)}));
      for(const z of L){if(z.a<0||z.b<=z.a)e.push(`${g}: fascia ${z.f.da||'—'}–${z.f.a||'—'} non valida.`);
        const mn=num(z.f.min,0),de=num(z.f.des,mn),mx=num(z.f.max,de);if(M.tipo==='fabbisogno'&&(mn<0||de<mn||mx<de))e.push(`${g} ${z.f.da}–${z.f.a}: serve minimo ≤ desiderato ≤ massimo.`);any=true;}
      const S=L.filter(z=>z.a>=0&&z.b>z.a).sort((p,q)=>p.a-q.a);for(let i=1;i<S.length;i++)if(S[i].a<S[i-1].b)e.push(`${g}: fasce sovrapposte (${S[i-1].f.da}–${S[i-1].f.a} e ${S[i].f.da}–${S[i].f.a}).`);}
    if(!any)e.push('Matrice vuota: indica almeno una fascia.');
    if(M.tipo==='finestre'&&!(num(M.monte_min,0)>0))e.push('Monte ore mancante (ore-persona da collocare nelle fasce consentite).');}
  if(!RICORRENZE.includes(a.ricorrenza?.tipo))e.push('Ricorrenza non valida.');
  if(a.dal&&a.al&&a.al<a.dal)e.push('Validità: la fine è prima dell’inizio.');
  const P=a.persone||{},esc=new Set((P.escluse||[]).map(up));
  for(const n of [...(P.obbligatorie||[]),...(P.responsabili||[])])if(esc.has(up(n)))e.push(n+' è sia obbligatoria/responsabile sia esclusa.');
  if((P.obbligatorie||[]).length>num(a.persone_max,1))e.push('Più persone obbligatorie del massimo.');
  return e;}
function upsert(D,a){const S=ensure(D),x=blank(clone(a));if(!x.id)x.id=newId(D);const errs=validate(x,openFromCfg(D));if(errs.length)return {ok:false,errors:errs};
  const i=S.catalogo.findIndex(y=>y.id===x.id);if(i>=0)S.catalogo[i]=x;else S.catalogo.push(x);S.rev=(S.rev||0)+1;return {ok:true,id:x.id,item:x};}
function duplicate(D,id){const a=byId(D,id);if(!a)return {ok:false,errors:['Attività non trovata.']};const c=clone(a);c.id='';c.nome=a.nome+' (copia)';c.versioni=[];c.eccezioni=[];return upsert(D,c);}
function setState(D,id,stato){const a=byId(D,id);if(!a||!['attiva','sospesa','archiviata'].includes(stato))return false;a.stato=stato;ensure(D).rev++;return true;}
/** Elimina solo se mai usata in un turno (settimana aperta o archivio): altrimenti va archiviata (lo storico resta leggibile). */
function usage(D,id){let n=0;const scan=E=>{for(const g of DAYS)for(const r of E?.[g]||[])for(const x of r?.attivita||[])if(x?.id===id)n++;};
  scan(D.entries);for(const w of Object.values(D.week_archive||{}))scan(w?.entries);return n;}
/** D-412 (Marco 23/12: «se voglio eliminare si deve eliminare per quel giorno»): elimina per un giorno, per la settimana aperta
 *  o per sempre, togliendo l'attività anche dai turni non pubblicati. Gli orari dei turni non cambiano. Le settimane validate o
 *  pubblicate non si toccano: se vi compare, «sempre» la archivia (sparisce dall'elenco e dai calcoli, lo storico si legge).
 *  dove = 'giorno' (data) | 'settimana' | 'sempre'. Ritorna {ok, tolta (turni della settimana aperta e delle bozze), archiviata, giorni, turni:[{g,nome}]}. */
function removeScope(D,id,dove,data){const a=byId(D,id);if(!a)return {ok:false,msg:'Attività non trovata.'};const WD=root.GOPVWeekData||(typeof require==='function'?require('./settimane375.js'):null);
  const fin=w=>['validata','pubblicata','consuntivata'].includes(String(WD?.statusOf?WD.statusOf(D,w):'bozza'));
  const strip=(E,days)=>{const L=[];for(const g of days)for(const r of E?.[g]||[]){if(!r?.attivita?.some(x=>x?.id===id))continue;r.attivita=r.attivita.filter(x=>x?.id!==id);if(!r.attivita.length)delete r.attivita;L.push({g,nome:r.dipendente});}return L;};
  const w=D.week_start,out={ok:true,archiviata:false,turni:[],giorni:[]};
  if(dove==='sempre'){if(!fin(w))out.turni=strip(D.entries,DAYS);
    for(const [k,x] of Object.entries(D.week_archive||{}))if(k!==w&&!fin(k))out.turni.push(...strip(x?.entries,DAYS));
    if(usage(D,id)){a.stato='archiviata';out.archiviata=true;ensure(D).rev++;}else{const S=ensure(D);S.catalogo.splice(S.catalogo.findIndex(x=>x.id===id),1);S.rev++;}
    return out;}
  if(!w)return {ok:false,msg:'Nessuna settimana aperta.'};if(fin(w))return {ok:false,msg:'La settimana è già validata o pubblicata: riaprila da Verifica e pubblica prima di eliminare.'};
  const all=DAYS.map((g,i)=>({g,iso:addDays(w,i)})),pick=dove==='giorno'?all.filter(x=>x.iso===data):all;if(!pick.length)return {ok:false,msg:'Il giorno non è nella settimana aperta.'};
  if(dove==='giorno'&&defAt(a,w).modalita==='monte_settimana')return {ok:false,msg:'È un monte ore della settimana: si elimina per tutta la settimana o per sempre.'};
  const has=x=>recurs(defAt(a,x.iso),x.iso)||(a.eccezioni||[]).some(e=>e.tipo==='sposta'&&e.nuova_data===x.iso);
  for(const x of pick){if(!has(x))continue;// uno spostamento arrivato in questa data si toglie alla fonte
    for(const e of (a.eccezioni||[]).filter(e=>e.tipo==='sposta'&&e.nuova_data===x.iso))setException(D,id,{data:e.data,tipo:'annulla'});
    if(recurs(defAt(a,x.iso),x.iso))setException(D,id,{data:x.iso,tipo:'annulla'});out.giorni.push(x.g);}
  out.turni=strip(D.entries,pick.map(x=>x.g));return out;}
function remove(D,id){const n=usage(D,id);if(n)return {ok:false,used:n,msg:`Attività usata in ${n} turni: archiviala invece di eliminarla, così lo storico resta leggibile.`};
  const S=ensure(D),i=S.catalogo.findIndex(a=>a.id===id);if(i<0)return {ok:false,msg:'Attività non trovata.'};S.catalogo.splice(i,1);S.rev++;return {ok:true};}

// ---------- ricorrenze, versioni della serie, eccezioni ----------
/** Definizione valida in una data: base + versioni della serie con «dal» ≤ data (in ordine). */
function defAt(a,iso){let x=a;for(const v of (a.versioni||[]).slice().sort((p,q)=>String(p.dal).localeCompare(String(q.dal))))if(v&&v.dal&&v.dal<=iso)x=Object.assign(clone(x),clone(v.campi||{}));return x;}
/** Modifica della serie da una data in poi: le date prima restano come erano. */
function changeSeriesFrom(D,id,dal,campi){const a=byId(D,id);if(!a||!dal)return {ok:false};const test=blank(Object.assign(clone(defAt(a,dal)),clone(campi)));const errs=validate(test,openFromCfg(D));if(errs.length)return {ok:false,errors:errs};
  a.versioni=(a.versioni||[]).filter(v=>v.dal!==dal);a.versioni.push({dal,campi:clone(campi)});ensure(D).rev++;return {ok:true};}
function setException(D,id,ex){const a=byId(D,id);if(!a||!ex?.data||!['annulla','sposta','modifica'].includes(ex.tipo))return {ok:false};
  a.eccezioni=(a.eccezioni||[]).filter(e=>e.data!==ex.data);a.eccezioni.push(clone(ex));ensure(D).rev++;return {ok:true};}
function clearException(D,id,data){const a=byId(D,id);if(!a)return false;a.eccezioni=(a.eccezioni||[]).filter(e=>e.data!==data);ensure(D).rev++;return true;}
function recurs(x,iso){const r=x.ricorrenza||{},g=dayCode(iso);let G=(r.giorni||[]).map(up);
  if(x.modalita==='matrice'){const mg=Object.keys(x.matrice?.giorni||{}).filter(k=>(x.matrice.giorni[k]||[]).length);if(!mg.includes(g))return false;if(!G.length)G=mg;}
  if(x.stato!=='attiva')return false;
  if(x.dal&&iso<x.dal)return false;if(x.al&&iso>x.al)return false;
  switch(r.tipo){
    case 'una_tantum':case 'date':return (r.date||[]).includes(iso);
    case 'giornaliera':return true;
    case 'giorni':case 'settimanale':return G.includes(g);
    case 'ogni_n_settimane':{const n=Math.max(1,Math.round(num(r.ogni_n,1))),start=r.inizio||x.dal||iso;return G.includes(g)&&iso>=mondayOf(start)&&weeksBetween(start,iso)%n===0;}
    case 'mensile':return Number(iso.slice(8,10))===Math.round(num(r.giorno_mese,1));
    case 'periodo':return (!G.length||G.includes(g));
    default:return false;}}
/** Occorrenze di una settimana (lunedì ISO). openDay(g) → {a,b} o null (chiuso). Una per giorno; il monte settimanale è
 *  una sola occorrenza con giorno null. Ritorna anche le ore-persona richieste: durata × persone (o monte). */
function occurrences(D,week,openDay){const out=[];if(!week)return out;openDay=openDay||(()=>({a:0,b:1440}));
  const dates=DAYS.map((g,i)=>addDays(week,i));
  for(const a of catalog(D)){if(!a||a.stato==='archiviata')continue;
    const moved=new Map(),cancelled=new Set(),mods=new Map();
    for(const e of a.eccezioni||[]){if(e.tipo==='annulla')cancelled.add(e.data);if(e.tipo==='sposta'){cancelled.add(e.data);if(e.nuova_data)moved.set(e.nuova_data,e);}if(e.tipo==='modifica')mods.set(e.data,e);}
    const weekly=defAt(a,week);
    if(weekly.modalita==='monte_settimana'){
      if(dates.some(iso=>recurs(defAt(a,iso),iso)&&!cancelled.has(iso))||dates.some(iso=>moved.has(iso))){const x=weekly,per=x.monte_per==='persona'?Math.max(1,num(x.persone_min,1)):1;
        out.push(occ(a.id,x,null,null,{ore_persona_min:Math.round(num(x.monte_min,0))*per,durata_min:Math.round(num(x.monte_min,0)),giorni:(x.giorni_consentiti?.length?x.giorni_consentiti:DAYS).filter(g=>openDay(g)||x.giorno_chiuso)}));}
      continue;}
    const win={};let winX=null;// matrice «finestre» con monte settimanale: una sola occorrenza a fine settimana
    dates.forEach((iso,i)=>{const g=DAYS[i];let x=defAt(a,iso),hit=recurs(x,iso)&&!cancelled.has(iso),ex=null;
      if(moved.has(iso)){hit=true;ex=moved.get(iso);x=defAt(a,ex.data);}
      if(!hit)return;
      if(x.modalita==='matrice'){if(mods.has(iso))x=Object.assign(clone(x),clone(mods.get(iso).campi||{}));const op=openDay(g);if(!op&&!x.giorno_chiuso)return;
        const src=ex?dayCode(ex.data):g,fasce=bandsOf(x,src,op);if(!fasce.length)return;const M=x.matrice||{};
        if(M.tipo==='finestre'&&M.monte_per!=='giorno'){win[g]=fasce;winX=x;return;}
        out.push(occM(a.id,x,g,iso,fasce));return;}
      if(mods.has(iso))x=Object.assign(clone(x),clone(mods.get(iso).campi||{}));
      if(ex&&(ex.ora_da||ex.ora_a))x=Object.assign(clone(x),{ora_da:ex.ora_da||x.ora_da,ora_a:ex.ora_a||x.ora_a});
      const op=openDay(g);if(!op&&!x.giorno_chiuso)return; // giorno chiuso non autorizzato: l'attività non si genera
      if(x.giorni_consentiti?.length&&!x.giorni_consentiti.map(up).includes(g)&&!ex)return;
      if((x.modalita==='fissa'||x.modalita==='fascia')&&(isRel(x.ora_da)||isRel(x.ora_a))){const p=resolveT(x.ora_da,op),q=resolveT(x.ora_a,op);if(p<0||q<=p||q>1440)return;}// D-411: relativo e negozio chiuso = niente
      out.push(occ(a.id,x,g,iso,{},op));});
    if(winX)out.push(occM(a.id,winX,null,null,null,win));}
  return out;}
/** Occorrenza di una matrice: fasce [{a,b,min,des,max}] del giorno (fabbisogno o finestre al giorno) oppure, con giorno null,
 *  finestre della settimana {g:[{a,b}]} per il monte settimanale. */
function occM(id,x,g,iso,fasce,win){const M=x.matrice||{},fab=M.tipo==='fabbisogno';
  const all=fasce||Object.values(win||{}).flat(),da=all.length?Math.min(...all.map(f=>f.a)):0,a=all.length?Math.max(...all.map(f=>f.b)):0;
  const pm=fab?Math.max(0,...all.map(f=>f.min)):Math.max(0,Math.round(num(x.persone_min,1)));
  const op=fab?all.reduce((t,f)=>t+(f.b-f.a)*f.min,0):Math.round(num(M.monte_min,0));
  return {id,nome:x.nome,colore:x.colore,giorno:g,data:iso,modalita:'matrice',tipo:fab?'fabbisogno':'finestre',da,a,fasce:fasce||null,finestre:win||null,
    giorni:win?Object.keys(win):undefined,durata_min:fab?all.reduce((t,f)=>t+f.b-f.a,0):op,ore_persona_min:op,
    persone_min:pm,persone_desiderate:fab?Math.max(0,...all.map(f=>f.des)):Math.max(pm,Math.round(num(x.persone_desiderate,pm))),
    persone_max:fab?Math.max(0,...all.map(f=>f.max)):Math.max(pm,Math.round(num(x.persone_max,pm))),obbligatoria:x.obbligatoria!==false,def:x};}
/** Fascia della matrice (fabbisogno) che contiene il minuto sl, oppure null. */
function bandAt(o,sl){return (o.fasce||[]).find(f=>f.a<=sl&&sl<f.b)||null;}
/** Celle consentite di un'occorrenza «finestre» nel giorno g. */
function windowsOf(o,g){return o.finestre?(o.finestre[g]||[]):o.giorno===g?(o.fasce||[]):[];}
function occ(id,x,g,iso,extra,op0){const a=resolveT(x.ora_da,op0),b=resolveT(x.ora_a,op0),pm=Math.max(0,Math.round(num(x.persone_min,1)));
  let durata=0,op=0;
  if(x.modalita==='fissa'){durata=Math.max(0,b-a);op=durata*pm;}
  else if(x.modalita==='fascia'){durata=Math.round(num(x.durata_min,0));op=durata*pm;}
  else if(x.modalita==='monte_giorno'){durata=Math.round(num(x.monte_min,0));op=durata*(x.monte_per==='persona'?Math.max(1,pm):1);}
  return Object.assign({id,nome:x.nome,colore:x.colore,giorno:g,data:iso,modalita:x.modalita,da:a,a:b,durata_min:durata,ore_persona_min:op,
    persone_min:pm,persone_desiderate:Math.max(pm,Math.round(num(x.persone_desiderate,pm))),persone_max:Math.max(pm,Math.round(num(x.persone_max,pm))),
    obbligatoria:x.obbligatoria!==false,def:x},extra);}

// ---------- tempo della persona: un solo impiego per fascia ----------
function rowActivities(row){return (Array.isArray(row?.attivita)?row.attivita:[]).map(x=>({id:String(x?.id||''),a:pt(x?.da),b:pt(x?.a)})).filter(x=>x.id&&x.a>=0&&x.b>x.a);}
function activityAt(D,row,sl){if(!row?.attivita?.length)return null;const x=rowActivities(row).find(r=>r.a<=sl&&sl<r.b);if(!x)return null;
  const a=byId(D,x.id);return a?{...x,def:a}:{...x,def:null};}
/** Ruolo di una fascia per una persona che lavora in quella fascia. vendita/reparto/cassa = può contare in quel presidio. */
function slotRole(D,row,sl){const act=activityAt(D,row,sl);if(!act)return {attivita:null,vendita:true,reparto:true,cassa:true,apertura:true};
  const d=act.def||{};return {attivita:act.id,nome:d.nome||act.id,vendita:d.presidio_vendita===true,reparto:d.presidio_reparto===true,cassa:d.cassa===true,apertura:d.apertura_chiusura!==false};}
/** Riepilogo minuti della persona in un giorno: lavorate, in attività, in vendita, per attività. segs = fasce valide [{a,b}]. */
function personDay(D,row,segs,gran){gran=gran||15;const out={lavorate:0,operative:0,vendita:0,per_attivita:{}};
  for(const s of segs||[])for(let sl=s.a;sl<s.b;sl+=gran){const st=Math.min(gran,s.b-sl);out.lavorate+=st;const r=slotRole(D,row,sl);
    if(r.attivita){out.operative+=st;out.per_attivita[r.attivita]=(out.per_attivita[r.attivita]||0)+st;if(r.vendita)out.vendita+=st;}else out.vendita+=st;}
  return out;}

// ---------- AU-03 (audit 13/12): regola condivisa sulla validità del contratto (le chiavi: week-audit83 keyMoments) ----------
/** Rapporto di lavoro valido nel giorno iso (AAAA-MM-GG): inizio = data_inizio_contratto o data_assunzione, fine =
 *  data_fine_contratto o data_cessazione (inclusa); «cessato» senza data o attivo=false = non valido. Stessa regola per
 *  ferie, copia settimana, sostituzioni, attività, controllo preventivo e storico domeniche. */
function contractActive(emp,iso){if(!emp)return false;const s=String(emp.data_inizio_contratto||emp.data_assunzione||'').slice(0,10),
  e=String(emp.data_fine_contratto||emp.data_cessazione||'').slice(0,10);
  if(emp.attivo===false||(emp.cessato&&!e))return false;if(iso&&s&&iso<s)return false;if(iso&&e&&iso>e)return false;return true;}

/** AU-06 (scheda a Marco 13/12, opzione consigliata): ore di contratto della settimana per chi è assunto o cessa a metà
 *  settimana = quota giornaliera (FTE ÷ giorni di contratto) × giorni in contratto lavorabili (aperti e non liberi fissi),
 *  al massimo l'FTE. Senza giorni fuori contratto restituisce l'FTE invariato. open(g) → orario o null (chiuso). */
function weekContractHours(emp,week,open){const fte=num(emp?.fte,0);if(!week)return {fte,ridotte:false,giorni_in_contratto:null};
  let act=0,out=0;DAYS.forEach((g,i)=>{const iso=addDays(week,i);if(!contractActive(emp,iso)){out++;return;}if(open&&!open(g))return;if((emp.off_days_fissi||[]).includes(g))return;act++;});
  if(!out)return {fte,ridotte:false,giorni_in_contratto:act};const gc=Math.max(1,Math.round(num(emp.giorni_lav_contratto,0))||Math.max(1,7-Math.round(num(emp.riposi_min,2))));
  return {fte:Math.min(fte,fte/gc*act),ridotte:true,giorni_in_contratto:act,giorni_fuori_contratto:out};}
// ---------- bilancio delle ore (EV-11, riconciliazione AU-02) ----------
/** contratto/assenze per persona dal controllo finale (week-audit83 due[]), attività richieste dalle occorrenze e assegnate
 *  dai turni in griglia (D.entries). Nessuna doppia sottrazione: un'assenza registrata (anche formazione come causale) esce
 *  dalle lavorabili; un'attività sottrae ore solo dalle lavorabili, una volta, e solo se non è «vendita».
 *  AU-02 (audit 13/12): prima, appena esisteva un'ora assegnata, il totale richiesto era sostituito in blocco dal totale
 *  assegnato (1 h assegnata su 9 → disponibilità 39 invece di 31). Ora si riconcilia per attività e giorno (monte
 *  settimanale: per attività sulla settimana): l'eccedenza di un'attività non copre la mancanza di un'altra.
 *  Valori in ore, calcolati da minuti interi (arrotondare solo in visualizzazione). `assigned` (vecchia firma) è ignorato. */
function balance(D,{due,occ,open,excluded}={}){const P=Object.values(due||{}),H=m=>m/60;
  // AU-07 (audit 13/12, punto 8): «in vendita» solo dentro l'orario commerciale e solo per chi conta nel presidio, con le
  // stesse regole del controllo finale (orario del giorno, esclusi dal presidio); il resto va in voci separate, riconciliate.
  const WA=root.GOPVWeekAudit||(typeof require==='function'?(()=>{try{return require('./week-audit83.js');}catch(_){return null;}})():null);
  let wa=null;try{wa=WA?.forState?WA.forState(D):null;}catch(_){wa=null;}
  open=open||openFromCfg(D);excluded=excluded||(wa?.isExcluded?n=>wa.isExcluded(n):n=>{const db=D?.turni_db?.[n]||{};return !!db.escluso_pianificazione||!!db.escluso_presidio;});
  let outside=0,exclIn=0,opIn=0;
  const contr=P.reduce((z,p)=>z+num(p.contratto_h,0),0),ass=P.reduce((z,p)=>z+num(p.assenze_h,0),0),perm=P.reduce((z,p)=>z+num(p.permessi_h,0),0),
    form=P.reduce((z,p)=>z+num(p.formazione_h,0),0),chius=P.reduce((z,p)=>z+num(p.chiusure_h,0),0);
  const lav=contr-ass-perm-form-chius;
  // assegnate: minuti di turno della persona impegnati in un'attività (ogni minuto una volta, solo dentro il turno, righe di assenza escluse)
  let worked=0,selling=0;const ABSRE=/FERIE|MALATTIA|PERMESSO|CONGEDO|ASPETTATIVA|ASSENZA|FESTIVITA|FORMAZIONE/i;
  for(const g of DAYS)for(const r of D?.entries?.[g]||[]){if(!r?.dipendente||ABSRE.test(String(r.causale||r.turno||'')))continue;
    const segs=[1,2,3,4].map(i=>({a:pt(r['e'+i]),b:pt(r['u'+i])})).filter(x=>x.a>=0&&x.b>x.a);if(!segs.length)continue;
    const pd=personDay(D,r,segs,1);worked+=pd.lavorate;const op=open(g),ex=excluded(r.dipendente);
    for(const s of segs)for(let t=s.a;t<s.b;t++){if(!op||t<op.a||t>=op.b){outside++;continue;}const ro=slotRole(D,r,t);
      if(ro.attivita&&!ro.vendita)opIn++;else if(ex)exclIn++;else selling++;}}
  // CR-05 (audit 14/12): riconciliazione FASCIA PER FASCIA. Prima per attività e giorno: 2 persone alle 10 e 0 alle 15
  // (minimo 1 e 1) davano «mancanti 0». Ora, minuto per minuto dentro ogni fascia: utile = min(assegnati, minimo),
  // mancante = max(0, minimo − assegnati), oltre il minimo = max(0, assegnati − minimo), oltre il massimo = max(0,
  // assegnati − massimo); poi minuti-persona. Monte ore e fasce flessibili: minuti validi nelle finestre (al massimo
  // persone_max insieme) contro il monte, senza minimi per finestra. Minuti fuori dalle fasce/finestre = incompatibili.
  const cnt={};// cnt[id][g] = Int16Array(1440) persone sull'attività al minuto
  for(const g of DAYS)for(const r of D?.entries?.[g]||[]){if(!r?.dipendente||ABSRE.test(String(r.causale||r.turno||'')))continue;
    const segs=[1,2,3,4].map(i=>({a:pt(r['e'+i]),b:pt(r['u'+i])})).filter(x=>x.a>=0&&x.b>x.a);if(!segs.length)continue;
    const acts=rowActivities(r);if(!acts.length)continue;// un minuto della persona = una sola attività (la prima, come slotRole)
    for(const sg of segs)for(let t=sg.a;t<sg.b;t++){const q=acts.find(z=>z.a<=t&&t<z.b);if(!q)continue;
      const A=(cnt[q.id]=cnt[q.id]||{}),L=A[g]||(A[g]=new Int16Array(1440));L[t]++;}}
  const at=(id,g,t)=>cnt[id]?.[g]?.[t]||0;
  const rows=new Map(),used={};// used[id][g] = Uint8Array dei minuti già attribuiti a una fascia/finestra (una sola volta)
  const mark=(id,g,t)=>{const A=(used[id]=used[id]||{}),L=A[g]||(A[g]=new Uint8Array(1440));L[t]=1;};
  const row=(o,k)=>rows.get(k)||(rows.set(k,{id:o.id,nome:o.nome,giorno:o.giorno||null,modalita:o.modalita,tipo:o.tipo||null,richieste_min:0,assegnate_min:0,utili_min:0,
    mancanti_min:0,oltre_minimo_min:0,oltre_massimo_min:0,fuori_fascia_min:0,obbligatoria:o.obbligatoria!==false,vendita:o.def?.presidio_vendita===true,fasce:[]}),rows.get(k));
  for(const o of occ||[]){const x=row(o,o.id+'|'+(o.giorno||'*'));
    const bands=o.modalita==='matrice'&&o.tipo==='fabbisogno'?(o.fasce||[]).map(f=>({a:f.a,b:f.b,min:f.min,max:f.max})):o.modalita==='fissa'&&o.da>=0&&o.a>o.da?[{a:o.da,b:o.a,min:o.persone_min,max:o.persone_max}]:null;
    if(bands&&o.giorno){for(const f of bands){const z={da:f.a,a:f.b,min:f.min,max:f.max,richieste_min:0,assegnate_min:0,utili_min:0,mancanti_min:0,oltre_minimo_min:0,oltre_massimo_min:0};
        for(let t=f.a;t<f.b;t++){const h=at(o.id,o.giorno,t);mark(o.id,o.giorno,t);z.richieste_min+=f.min;z.assegnate_min+=h;z.utili_min+=Math.min(h,f.min);z.mancanti_min+=Math.max(0,f.min-h);
          z.oltre_minimo_min+=Math.max(0,h-f.min);z.oltre_massimo_min+=Math.max(0,h-f.max);}
        for(const k of ['richieste_min','assegnate_min','utili_min','mancanti_min','oltre_minimo_min','oltre_massimo_min'])x[k]+=z[k];x.fasce.push(z);}
      continue;}
    // monte ore / fascia flessibile / finestre: minuti validi nelle finestre, al massimo persone_max insieme
    const days=o.giorno?[o.giorno]:(o.giorni||DAYS),pmax=Math.max(1,o.persone_max||1);let valid=0,over=0;
    for(const g of days){const W=o.modalita==='matrice'?windowsOf(o,g):(o.modalita==='fascia'||(o.da>=0&&o.a>o.da))?[{a:o.da,b:o.a}]:[{a:0,b:1440}];
      for(const f of W)for(let t=Math.max(0,f.a);t<Math.min(1440,f.b);t++){const h=at(o.id,g,t);if(!h)continue;mark(o.id,g,t);valid+=Math.min(h,pmax);over+=Math.max(0,h-pmax);}}
    x.richieste_min+=o.ore_persona_min;x.assegnate_min+=valid+over;x.utili_min+=Math.min(valid,o.ore_persona_min);x.mancanti_min+=Math.max(0,o.ore_persona_min-valid);
    x.oltre_minimo_min+=Math.max(0,valid-o.ore_persona_min)+over;x.oltre_massimo_min+=over;}
  // minuti assegnati fuori da ogni fascia o finestra richiesta (o attività non richiesta questa settimana): incompatibili
  for(const [id,byG] of Object.entries(cnt)){const def=byId(D,id),weekly=rows.has(id+'|*');
    for(const [g,L] of Object.entries(byG)){let m=0;const U8=used[id]?.[g];for(let t=0;t<1440;t++)if(L[t]&&!(U8&&U8[t]))m+=L[t];if(!m)continue;
      const k=rows.has(id+'|'+g)?id+'|'+g:weekly?id+'|*':id+'|'+g;
      const x=rows.get(k)||row({id,nome:def?.nome||id,giorno:weekly?null:g,modalita:def?.modalita,obbligatoria:def?def.obbligatoria!==false:false,def},k);
      if(!x.richieste_min&&!x.assegnate_min)x.non_richiesta=true;x.assegnate_min+=m;x.fuori_fascia_min+=m;x.oltre_minimo_min+=m;}}
  const L=[...rows.values()].map(x=>Object.assign(x,{eccedenti_min:x.oltre_minimo_min}));
  const sum=(f,flt=()=>true)=>L.filter(x=>!x.vendita&&flt(x)).reduce((z,x)=>z+f(x),0);
  const req=sum(x=>x.richieste_min),asg=sum(x=>x.assegnate_min),manc=sum(x=>x.mancanti_min),ecc=sum(x=>x.eccedenti_min),
    impegno=asg+manc;// consumate (già nei turni) + ancora da garantire: l'eccedenza di una fascia non copre la mancanza di un'altra
  const perAtt=Object.values(L.reduce((m,x)=>{const o=m[x.id]||(m[x.id]={id:x.id,nome:x.nome,vendita:x.vendita,obbligatoria:x.obbligatoria,ore_persona:0,richieste:0,assegnate:0,utili:0,mancanti:0,eccedenti:0,oltre_massimo:0,fuori_fascia:0,giorni:[]});
    o.richieste+=H(x.richieste_min);o.ore_persona=o.richieste;o.assegnate+=H(x.assegnate_min);o.utili+=H(x.utili_min);o.mancanti+=H(x.mancanti_min);o.eccedenti+=H(x.eccedenti_min);
    o.oltre_massimo+=H(x.oltre_massimo_min);o.fuori_fascia+=H(x.fuori_fascia_min);
    o.giorni.push({giorno:x.giorno,richieste:H(x.richieste_min),assegnate:H(x.assegnate_min),utili:H(x.utili_min),mancanti:H(x.mancanti_min),eccedenti:H(x.eccedenti_min),
      oltre_massimo:H(x.oltre_massimo_min),fuori_fascia:H(x.fuori_fascia_min),fasce:x.fasce.map(z=>({da:z.da,a:z.a,min:z.min,max:z.max,richieste:H(z.richieste_min),assegnate:H(z.assegnate_min),utili:H(z.utili_min),mancanti:H(z.mancanti_min),oltre_minimo:H(z.oltre_minimo_min),oltre_massimo:H(z.oltre_massimo_min)}))});return m;},{}));
  return {contrattuali:contr,assenze:ass,permessi:perm,formazione_registrata:form,chiusure:chius,lavorabili:lav,
    operative_richieste:H(req),operative_obbligatorie:H(sum(x=>x.richieste_min,x=>x.obbligatoria)),operative_facoltative:H(sum(x=>x.richieste_min,x=>!x.obbligatoria)),
    operative_assegnate:H(asg),operative_utili:H(sum(x=>x.utili_min)),operative_mancanti:H(manc),operative_oltre_massimo:H(sum(x=>x.oltre_massimo_min)),operative_fuori_fascia:H(sum(x=>x.fuori_fascia_min)),operative_mancanti_obbligatorie:H(sum(x=>x.mancanti_min,x=>x.obbligatoria)),operative_eccedenti:H(ecc),
    operative:H(impegno),commerciali:Math.max(0,lav-H(impegno)),residue_dopo_assegnazioni:lav-H(asg),
    ore_pianificate:H(worked),commerciali_pianificate:H(selling),operative_in_apertura_pianificate:H(opIn),esclusi_presidio_pianificate:H(exclIn),fuori_apertura_pianificate:H(outside),lavorabili_non_pianificate:Math.max(0,lav-H(worked)),
    per_attivita:perAtt};}

// ---------- controllo delle attività (usato da week-audit83: stesso verdetto su client e server) ----------
/** h = funzioni del controllo finale: {rowFor, validSegments, isAbsRow, opening, dbFor, canCover, absentOn(name,g), gran, people}.
 *  Ritorna {errors, warnings} come oggetti {code,key,message,impact,extra}. */
function audit(D,week,h){const errs=[],warns=[];if(!hasActivities(D)&&!anyAssigned(D))return {errors:errs,warnings:warns};
  const add=(L,code,key,message,impact,extra)=>L.push({code,key,message,impact:impact??1,extra:extra||{}});
  const gran=h.gran||15,people=h.people||[];
  // 1) assegnazioni nei turni: attività esistente, dentro il turno, nessuna sovrapposizione, persona ammessa
  for(const g of DAYS)for(const row of D.entries?.[g]||[]){if(!row?.dipendente||!row.attivita?.length)continue;const n=row.dipendente,segs=h.validSegments(row),acts=rowActivities(row);
    acts.forEach((x,i)=>{const a=byId(D,x.id);
      if(!a){add(errs,'ATTIVITA_SCONOSCIUTA',`${n}|${g}|${i}`,`${g} ${n}: attività ${x.id} non più in anagrafica.`);return;}
      if(h.isAbsRow(row)||!segs.some(s=>s.a<=x.a&&x.b<=s.b))add(errs,'ATTIVITA_FUORI_TURNO',`${n}|${g}|${i}`,`${g} ${n}: ${a.nome} ${hh(x.a)}–${hh(x.b)} fuori dal turno.`);
      const P=a.persone||{};if((P.escluse||[]).map(up).includes(up(n)))add(errs,'ATTIVITA_PERSONA_ESCLUSA',`${n}|${g}|${a.id}`,`${g} ${n}: esclusa da ${a.nome}.`);
      else if(!enabledFor(a,n,h))add(errs,'ATTIVITA_NON_ABILITATO',`${n}|${g}|${a.id}`,`${g} ${n}: non abilitata a ${a.nome}.`);
      for(let j=0;j<i;j++){const y=acts[j];if(Math.min(x.b,y.b)>Math.max(x.a,y.a))add(errs,'ATTIVITA_SOVRAPPOSTE',`${n}|${g}|${j}|${i}`,`${g} ${n}: due attività nello stesso momento (${hh(Math.max(x.a,y.a))}).`);}});}
  // 2) occorrenze della settimana: persone, obbligatori, responsabili, ore-persona
  const todo=new Set();
  for(const o of occurrences(D,week,h.opening)){const a=byId(D,o.id),x=o.def,P=x.persone||{},L=o.obbligatoria?errs:warns,tag=o.obbligatoria?'':' (facoltativa)';
    // D-386: nessuna persona indicata = attività ferma, da completare (avviso, una volta per attività; non pianificata da Colab)
    if(needsPeople(x)){if(!todo.has(o.id)){todo.add(o.id);add(warns,'ATTIVITA_DA_COMPLETARE',o.id,`${x.nome}: nessuna persona indicata. L’attività non viene pianificata finché non scegli chi la fa (Catalogo attività › Chi).`,0);}continue;}
    const days=o.giorno?[o.giorno]:(o.modalita==='matrice'?DAYS:(o.giorni||DAYS));
    const rowsIn=days.flatMap(g=>(D.entries?.[g]||[]).filter(r=>r?.dipendente&&!h.isAbsRow(r)).map(r=>({g,r,acts:rowActivities(r).filter(z=>z.id===o.id)})).filter(z=>z.acts.length));
    const lbl=(o.giorno?o.giorno+' ':'Settimana ')+x.nome+(o.modalita==='fissa'?` ${hh(o.da)}–${hh(o.a)}`:'');
    if(o.modalita==='matrice'){// EV-33: le celle non indicate non si usano; fabbisogno controllato fascia per fascia
      for(const z of rowsIn)for(const q of z.acts){const W=o.tipo==='fabbisogno'?(o.giorno===z.g?o.fasce:[]):windowsOf(o,z.g);let out=0;
        for(let sl=q.a;sl<q.b;sl+=gran)if(!W.some(f=>f.a<=sl&&sl<f.b))out+=Math.min(gran,q.b-sl);
        if(out>0)add(errs,'ATTIVITA_FUORI_FASCIA',`${o.id}|${z.g}|${z.r.dipendente}|${q.a}`,`${z.g} ${z.r.dipendente}: ${x.nome} ${hh(q.a)}–${hh(q.b)} esce dalle fasce indicate per ${fmt(out)}.`,out/60,{attivita:o.id});}
      // CR-11 (audit 14/12): la prima fascia oltre il massimo interrompeva il controllo e nascondeva una mancanza successiva
      // nella stessa fascia: ora mancanza ed eccedenza si cercano in modo indipendente (la prima di ciascuna è segnalata).
      if(o.tipo==='fabbisogno'){for(const f of o.fasce){let lo=false,hi=false;for(let sl=f.a;sl<f.b&&!(lo&&hi);sl+=gran){const who=rowsIn.filter(z=>z.acts.some(q=>q.a<=sl&&sl<q.b)).length;
          if(!lo&&who<f.min){lo=true;add(L,'ATTIVITA_PERSONE_MANCANTI',`${o.id}|${o.giorno}|${sl}`,`${lbl} ${hh(f.a)}–${hh(f.b)}: ${who}/${f.min} persone alle ${hh(sl)}.${tag}`,f.min-who,{attivita:o.id,giorno:o.giorno,ora:hh(sl),have:who,required:f.min});}
          if(!hi&&who>f.max){hi=true;add(warns,'ATTIVITA_PERSONE_ECCEDENTI',`${o.id}|${o.giorno}|${sl}`,`${lbl} ${hh(f.a)}–${hh(f.b)}: ${who} persone, massimo ${f.max}.`,who-f.max);}}}}
      else{const have=rowsIn.reduce((t,z)=>t+z.acts.reduce((u,q)=>u+inWindow(q,o,z.g),0),0);
        if(have<o.ore_persona_min)add(L,'ATTIVITA_ORE_MANCANTI',`${o.id}|${o.giorno||'W'}`,`${lbl}: ${fmt(have)} assegnate nelle fasce consentite su ${fmt(o.ore_persona_min)} richieste.${tag}`,(o.ore_persona_min-have)/60,{attivita:o.id,giorno:o.giorno,have_min:have,required_min:o.ore_persona_min});}}
    else if(o.modalita==='fissa'){
      {let lo=false,hi=false;for(let sl=o.da;sl<o.a&&!(lo&&hi);sl+=gran){const who=rowsIn.filter(z=>z.acts.some(q=>q.a<=sl&&sl<q.b)).map(z=>z.r.dipendente);
        if(!lo&&who.length<o.persone_min){lo=true;add(L,'ATTIVITA_PERSONE_MANCANTI',`${o.id}|${o.giorno}|${sl}`,`${lbl}: ${who.length}/${o.persone_min} persone alle ${hh(sl)}.${tag}`,o.persone_min-who.length,{attivita:o.id,giorno:o.giorno,ora:hh(sl),have:who.length,required:o.persone_min});}
        if(!hi&&who.length>o.persone_max){hi=true;add(warns,'ATTIVITA_PERSONE_ECCEDENTI',`${o.id}|${o.giorno}|${sl}`,`${lbl}: ${who.length} persone, massimo ${o.persone_max}.`,who.length-o.persone_max);}}}}
    else{const have=rowsIn.reduce((z,q)=>z+q.acts.reduce((t,y)=>t+Math.max(0,inWindow(y,o,q.g)),0),0);
      if(have<o.ore_persona_min)add(L,'ATTIVITA_ORE_MANCANTI',`${o.id}|${o.giorno||'W'}`,`${lbl}: ${fmt(have)} assegnate su ${fmt(o.ore_persona_min)} richieste.${tag}`,(o.ore_persona_min-have)/60,{attivita:o.id,giorno:o.giorno,have_min:have,required_min:o.ore_persona_min});
      const bmin=num(x.blocco_min_min,0);if(bmin>0)rowsIn.forEach(z=>z.acts.forEach(y=>{if(y.b-y.a<bmin)add(warns,'ATTIVITA_BLOCCO_CORTO',`${o.id}|${z.g}|${z.r.dipendente}|${y.a}`,`${z.g} ${z.r.dipendente}: ${x.nome} ${fmt(y.b-y.a)}, blocco minimo ${fmt(bmin)}.`);}));}
    const names=new Set(rowsIn.map(z=>up(z.r.dipendente)));
    for(const n of P.obbligatorie||[])if(!names.has(up(n))){const why=days.map(g=>h.absentOn?.(n,g)).find(Boolean);
      add(errs,'ATTIVITA_OBBLIGATORIO_ASSENTE',`${o.id}|${o.giorno||'W'}|${n}`,`${lbl}: ${n} è obbligatoria${why?` ma è assente (${why})`:' ma non è assegnata'}. Il programma non la sostituisce da solo: scegli tu.`,1,{attivita:o.id,persona:n,motivo:why||'non assegnata',sostituti:substitutes(D,a,o,h)});}
    const rmin=Math.round(num(x.responsabili_min,0));if(rmin>0){const R=new Set((P.responsabili||[]).map(up)),c=[...names].filter(n=>R.has(n)).length;
      if(c<rmin)add(errs,'ATTIVITA_RESPONSABILE_MANCANTE',`${o.id}|${o.giorno||'W'}`,`${lbl}: ${c}/${rmin} responsabili presenti.`,rmin-c,{attivita:o.id});}}
  // 3) chi è in attività a livello di persona: nessun controllo di presidio qui (lo fa week-audit83 con slotRole)
  return {errors:errs,warnings:warns};}
function inWindow(y,o,g){if(o.modalita==='matrice')return windowsOf(o,g).reduce((t,f)=>t+Math.max(0,Math.min(y.b,f.b)-Math.max(y.a,f.a)),0);
  if(o.modalita!=='fascia')return y.b-y.a;return Math.max(0,Math.min(y.b,o.a)-Math.max(y.a,o.da));}
function fmt(m){m=Math.round(m);const h=Math.floor(m/60),r=m%60;return !h?`${r} min`:r?`${h} h ${String(r).padStart(2,'0')} min`:`${h} h`;}
function anyAssigned(D){return DAYS.some(g=>(D.entries?.[g]||[]).some(r=>r?.attivita?.length));}
/** Persone indicate per l'attività (abilitate, obbligatorie, preferenziali, responsabili). */
function namedPeople(a){const P=a?.persone||{};return [...(P.abilitate||[]),...(P.obbligatorie||[]),...(P.preferenziali||[]),...(P.responsabili||[])].map(up).filter(Boolean);}
/** D-386 (decisione Marco 19/12): attività senza nessuna persona indicata = da completare (ferma: Colab non la pianifica). */
function needsPeople(a){return !a?.persone?.tutti&&!namedPeople(a).length;}
/** «Tutti» (decisione Marco 20/12): la può fare chiunque sia nell'anagrafica, anche chi viene assunto dopo, tranne gli esclusi. */
function allEnabled(a){return !!a?.persone?.tutti;}
/** Abilitato: SOLO chi è in elenco abilitati/obbligatori/preferenziali/responsabili e non escluso (D-386).
 *  Prima (EV-35): con l'elenco abilitati vuoto poteva farla chiunque non escluso con le competenze richieste. */
function enabledFor(a,n,h){const P=a.persone||{},N=up(n);
  if((P.escluse||[]).map(up).includes(N))return false;return !!P.tutti||namedPeople(a).includes(N);}
/** Attività della settimana da completare (nessuna persona indicata): [{id,nome}]. */
function toComplete(D,week){week=week||D?.week_start;if(!hasActivities(D)||!week)return [];const seen=new Map();
  for(const o of occurrences(D,week,openFromCfg(D)))if(needsPeople(o.def)&&!seen.has(o.id))seen.set(o.id,{id:o.id,nome:o.def.nome});return [...seen.values()];}
function substitutes(D,a,o,h){if(a.sostituibile===false)return [];const P=a.persone||{},ob=new Set((P.obbligatorie||[]).map(up));
  // CR-02 (audit 14/12): libero per TUTTA la durata dell'attività, non solo senza assenza a giornata
  const span=o.modalita==='matrice'&&o.fasce?.length?{a:Math.min(...o.fasce.map(f=>f.a)),b:Math.max(...o.fasce.map(f=>f.b))}:(o.da>=0&&o.a>o.da?{a:o.da,b:o.a}:null);
  return (h.people||[]).filter(n=>!ob.has(up(n))&&enabledFor(a,n,h)&&!(o.giorno&&h.absentOn?.(n,o.giorno))&&!(o.giorno&&span&&h.freeOver&&!h.freeOver(n,o.giorno,span.a,span.b))).slice(0,8);}

/** EV-09: la parte di una fascia di lavoro fuori dall'orario commerciale (o in giorno chiuso) è ammessa solo se coperta da
 *  attività autorizzate a stare fuori orario (o nel giorno di chiusura). op = {a,b} o null (chiuso). */
function outsideCovered(D,row,s,op){const acts=rowActivities(row);if(!acts.length)return false;
  for(let sl=s.a;sl<s.b;sl++){const inOpen=op&&sl>=op.a&&sl<op.b;if(inOpen)continue;
    const x=acts.find(r=>r.a<=sl&&sl<r.b),d=x&&byId(D,x.id);if(!d)return false;if(op?d.fuori_orario===false:d.giorno_chiuso!==true)return false;}
  return true;}

/** Orario commerciale dalla configurazione (stessa lettura del controllo finale): g → {a,b} o null se chiuso. */
/** AU-09 (audit 13/12): orario EFFETTIVO del giorno, lo stesso del controllo finale (week-audit83.effectiveConfig: calendario
 *  annuale con chiusure festive e aperture speciali). Prima: solo l'orario base di Regole. */
function openFromCfg(D){let c=D?.scheduler_cfg||{};
 const WA=root.GOPVWeekAudit||(typeof require==='function'?(()=>{try{return require('./week-audit83.js');}catch(_){return null;}})():null);
 try{if(WA?.effectiveConfig&&D?.week_start)c=WA.effectiveConfig(D,c)||c;}catch(_){}
 return g=>{if(c.chiuso_gg?.[g])return null;const a=pt(c.apertura_gg?.[g]||c.apertura||'09:00'),b=pt(c.chiusura_gg?.[g]||c.chiusura||'21:00');return a>=0&&b>a?{a,b}:null;};}
/** Minuti-persona di attività che NON sono vendita richiesti nella settimana (per lo stimato del presidio, EV-11). */
function operativeMin(D,week){if(!hasActivities(D))return 0;return occurrences(D,week||D.week_start,openFromCfg(D)).filter(o=>o.def?.presidio_vendita!==true).reduce((z,o)=>z+o.ore_persona_min,0);}
/** Intervalli [a,b] di una riga in cui la persona è in vendita (fasce di lavoro meno le attività escluse dalla vendita). */
function sellingIntervals(D,row,segs){const acts=rowActivities(row).filter(x=>byId(D,x.id)?.presidio_vendita!==true);if(!acts.length)return segs.map(s=>[s.a,s.b]);
  const out=[];for(const s of segs){let cur=s.a;for(const x of acts.filter(x=>x.b>s.a&&x.a<s.b).sort((p,q)=>p.a-q.a)){if(x.a>cur)out.push([cur,Math.min(x.a,s.b)]);cur=Math.max(cur,x.b);}if(cur<s.b)out.push([cur,s.b]);}
  return out;}
// ---------- file per Colab (EV-22) ----------
/** Assente tutto il giorno (riga con causale o evento di calendario approvato di giornata intera). */
function absentDay(D,n,g){const r=(D.entries?.[g]||[]).find(x=>x?.dipendente===n);if(r&&String(r.causale||'').trim())return true;
 if(!D.week_start)return false;const iso=addDays(D.week_start,DAYS.indexOf(g));if(!contractActive(D.turni_db?.[n],iso))return true;// AU-06: fuori contratto = non disponibile
 const ev=D.ferie_annuali?.[iso.slice(0,4)]?.[n]?.[iso];if(!ev)return false;
 const st=String(ev.stato||'').toLowerCase();if(['respinta','respinto','rejected','in_attesa','attesa','pending','da_approvare'].includes(st))return false;
 return ['ferie','malattia','assenza','permesso','festivita','formazione','indisp_giornata'].includes(String(ev.tipo||'').toLowerCase())&&!(ev.fasce||ev.ranges||[]).length;}
/** Blocchi per il motore: un gruppo «ATT:ID» per attività; per occorrenza minimi/massimi per fascia (orario fisso dentro
 *  l'apertura) o totali di fasce-persona in una finestra (fascia flessibile, monte ore), al netto dei turni bloccati.
 *  EV-36 (98.2): le parti prima dell'apertura / dopo la chiusura (attività «ammessa fuori orario», giorno aperto) vanno al motore
 *  come le altre fasce: il motore apre quegli intervalli solo a chi fa l'attività (turno continuo, ore contate una volta).
 *  fuori_apertura_min = minuti-persona richiesti fuori orario (informativo); non modellate solo le parti nei giorni chiusi. */
function solverBlock(D,{gran=15,locked={}}={}){if(!hasActivities(D)||!D.week_start)return null;const open=openFromCfg(D),occ=occurrences(D,D.week_start,open);if(!occ.length)return null;
 const people=Object.keys(D.turni_db||{}).filter(n=>DAYS.some((g,i)=>contractActive(D.turni_db[n],addDays(D.week_start,i)))),h={dbFor:n=>D.turni_db?.[n]||{}};// AU-06
 const lk=new Map();// (id|g|sl) → persone già assegnate nei turni bloccati
 for(const [g,rows] of Object.entries(locked||{}))for(const r of rows||[])for(const x of rowActivities(r))for(let sl=x.a;sl<x.b;sl+=gran){const k=x.id+'|'+g+'|'+sl;lk.set(k,(lk.get(k)||[]).concat(r.nome||r.dipendente));}
 const out=new Map();
 for(const o of occ){const x=o.def,P=x.persone||{},id=o.id;if(needsPeople(x))continue;// D-386: ferma finché non si indica chi la fa
  const b=out.get(id)||{id,gruppo:'ATT:'+String(id).toUpperCase(),nome:x.nome,vendita:x.presidio_vendita===true,obbligatoria:o.obbligatoria,
   abilitati:people.filter(n=>enabledFor(x,n,h)),obbligatori:[],responsabili:(P.responsabili||[]).filter(n=>people.includes(n)),responsabili_min:Math.round(num(x.responsabili_min,0)),slot_min:[],totali:[],non_modellati:[],fuori_apertura_min:0,fuori_chiuso_min:0,obbligatori_assenti:[],
   apertura:x.apertura_chiusura!==false,continuita:x.continuita==='obbligatoria'?'obbligatoria':x.continuita===false||x.continuita==='nessuna'?'nessuna':'preferita',blocco_min_min:Math.max(0,Math.round(num(x.blocco_min_min,0))),blocco_max_min:Math.max(0,Math.round(num(x.blocco_max_min,0)))};
  out.set(id,b);const days=o.giorno?[o.giorno]:(o.giorni||[]),fo=x.fuori_orario!==false;
  // intervallo modellabile: dentro l'orario, oppure fuori orario se l'attività lo ammette e il negozio quel giorno è aperto
  const okSl=(op,sl)=>!!op&&(fo||(sl>=op.a&&sl<op.b)),isOut=(op,sl)=>!op||sl<op.a||sl>=op.b;
  for(const n of P.obbligatorie||[]){if(days.some(g=>absentDay(D,n,g))){if(!b.obbligatori_assenti.includes(n))b.obbligatori_assenti.push(n);}else if(!b.obbligatori.includes(n))b.obbligatori.push(n);}
  if(o.modalita==='matrice'&&o.tipo==='fabbisogno'){const g=o.giorno,op=open(g);
   for(const f of o.fasce)for(let sl=f.a;sl<f.b;sl+=gran){if(isOut(op,sl))b.fuori_apertura_min+=gran*f.min;if(!okSl(op,sl)){b.fuori_chiuso_min+=gran*f.min;if(f.min>0)b.non_modellati.push([g,sl,f.min]);continue;}
    const done=(lk.get(id+'|'+g+'|'+sl)||[]).length;b.slot_min.push([g,sl,Math.max(0,f.min-done),Math.max(0,f.max-done)]);}}
  else if(o.modalita==='matrice'){const slots=[];let done=0;for(const g of (o.giorno?[o.giorno]:o.giorni||[])){const op=open(g);if(!op)continue;
    for(const f of windowsOf(o,g))for(let sl=Math.ceil((fo?f.a:Math.max(f.a,op.a))/gran)*gran;sl+gran<=(fo?f.b:Math.min(f.b,op.b));sl+=gran){slots.push([g,sl]);done+=(lk.get(id+'|'+g+'|'+sl)||[]).length;}}
   b.totali.push({slots,need:Math.max(0,Math.ceil(o.ore_persona_min/gran)-done),max_per_slot:o.persone_max});}
  else if(o.modalita==='fissa'){const g=o.giorno,op=open(g);for(let sl=o.da;sl<o.a;sl+=gran){if(isOut(op,sl))b.fuori_apertura_min+=gran*o.persone_min;if(!okSl(op,sl)){b.fuori_chiuso_min+=gran*o.persone_min;if(o.persone_min>0)b.non_modellati.push([g,sl,o.persone_min]);continue;}
    const done=(lk.get(id+'|'+g+'|'+sl)||[]).length;b.slot_min.push([g,sl,Math.max(0,o.persone_min-done),Math.max(0,o.persone_max-done)]);}}
  else{const slots=[];let done=0;for(const g of days){const op=open(g);if(!op)continue;const a=o.modalita==='fascia'?(fo?o.da:Math.max(op.a,o.da)):op.a,z=o.modalita==='fascia'?(fo?o.a:Math.min(op.b,o.a)):op.b;
    for(let sl=Math.ceil(a/gran)*gran;sl+gran<=z;sl+=gran){slots.push([g,sl]);done+=(lk.get(id+'|'+g+'|'+sl)||[]).length;}}
   b.totali.push({slots,need:Math.max(0,Math.ceil(o.ore_persona_min/gran)-done),max_per_slot:o.persone_max});}}
 return [...out.values()];}
/** EV-17: mappa coperture delle attività per la settimana aperta, controllata a 15' (nessuna media che nasconde una
 *  fascia scoperta). Per attività e giorno: ore-persona richieste, assegnate (dai turni in griglia), mancanti al minimo,
 *  eccedenti, % e stato (bad = obbligatoria scoperta, pref = non obbligatoria scoperta, ok). Monte ore della settimana
 *  solo nella colonna «Settimana». Righe assenti senza attività. */
function coverageWeek(D,gran){gran=gran||15;if(!hasActivities(D)||!D.week_start)return [];const occ=occurrences(D,D.week_start,openFromCfg(D)),rows=new Map();
 const absent=r=>{const c=String(r?.causale||r?.tipo||'').toLowerCase();return /ferie|malatt|permess|assenz|congedo|aspettat|festiv/.test(c);};
 const have=(id,g,sl)=>(D.entries?.[g]||[]).filter(r=>r?.dipendente&&!absent(r)&&rowActivities(r).some(x=>x.id===id&&x.a<=sl&&sl<x.b)).length;
 const mins=(id,g)=>(D.entries?.[g]||[]).filter(r=>r?.dipendente&&!absent(r)).reduce((t,r)=>t+rowActivities(r).filter(x=>x.id===id).reduce((u,x)=>u+x.b-x.a,0),0);
 for(const o of occ){const R=rows.get(o.id)||{id:o.id,nome:o.nome||o.def?.nome||o.id,colore:o.colore,obbligatoria:o.obbligatoria,cells:DAYS.map(()=>null),sett:null};rows.set(o.id,R);
  if(!o.giorno){const got=DAYS.reduce((t,g)=>t+mins(o.id,g),0),req=o.ore_persona_min;R.sett={req,have:got,miss:Math.max(0,req-got),over:Math.max(0,got-req)};continue;}
  const i=DAYS.indexOf(o.giorno);let req=0,got=0,miss=0,over=0;
  if(o.modalita==='matrice'&&o.tipo==='fabbisogno'){for(const f of o.fasce)for(let sl=f.a;sl<f.b;sl+=gran){const h=have(o.id,o.giorno,sl),st=Math.min(gran,f.b-sl);req+=f.min*st;got+=Math.min(h,f.max)*st;miss+=Math.max(0,f.min-h)*st;over+=Math.max(0,h-f.max)*st;}}
  else if(o.modalita==='fissa'){for(let sl=o.da;sl<o.a;sl+=gran){const h=have(o.id,o.giorno,sl),st=Math.min(gran,o.a-sl);req+=o.persone_min*st;got+=Math.min(h,o.persone_max)*st;miss+=Math.max(0,o.persone_min-h)*st;over+=Math.max(0,h-o.persone_max)*st;}}
  else{req=o.ore_persona_min;got=mins(o.id,o.giorno);miss=Math.max(0,req-got);over=Math.max(0,got-req);}
  const c=R.cells[i]||{req:0,have:0,miss:0,over:0};c.req+=req;c.have+=got;c.miss+=miss;c.over+=over;R.cells[i]=c;}
 const st=(c,ob)=>!c||!c.req?'na':c.miss>0?(ob?'bad':'pref'):'ok';
 return [...rows.values()].map(R=>{for(const c of R.cells)if(c){c.pct=c.req?Math.round((c.req-c.miss)*100/c.req):100;c.worst=st(c,R.obbligatoria);}
  const all=[...R.cells.filter(Boolean),...(R.sett?[R.sett]:[])],req=all.reduce((t,c)=>t+c.req,0),miss=all.reduce((t,c)=>t+c.miss,0);
  if(R.sett){R.sett.pct=R.sett.req?Math.round((R.sett.req-R.sett.miss)*100/R.sett.req):100;R.sett.worst=st(R.sett,R.obbligatoria);}
  R.tot={req,miss,pct:req?Math.round((req-miss)*100/req):null,worst:all.some(c=>c.worst==='bad')?'bad':all.some(c=>c.worst==='pref')?'pref':'ok'};return R;});}
const api={allEnabled,coverageWeek,resolveT,isRel,bandsOf,bandAt,windowsOf,blankMatrix,MTIPI,absentDay,solverBlock,openFromCfg,operativeMin,sellingIntervals,DAYS,MODALITA,RICORRENZE,ESEMPI,blank,catalog,hasActivities,ensure,byId,newId,validate,upsert,duplicate,setState,usage,remove,
  defAt,changeSeriesFrom,removeScope,relText,toRel,typicalOpen,setException,clearException,recurs,occurrences,rowActivities,activityAt,slotRole,personDay,balance,audit,
  enabledFor,needsPeople,namedPeople,toComplete,substitutes,outsideCovered,contractActive,weekContractHours,pt,hh,addDays,dayCode,mondayOf};
root.GOPVRisorse=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
