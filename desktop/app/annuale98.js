/* Excel dell'anno (richiesta Marco 11/12): tutti i dati annuali del negozio in UN file, per anno solare, compilabile anche
 * da un'AI e ricaricabile in un colpo solo (anteprima, conferma, salvataggio unico con punto di ripristino).
 * L'anno è scritto nel file (foglio «Anno»): a ottobre si carica tutto l'anno successivo senza toccare quello in corso.
 * Fogli → dove finiscono i dati (stesse fonti delle schermate, nessun archivio nuovo):
 *   Giorni      (una riga per data)  orari del giorno / chiuso → eventi del libro annuale (GOPVCal.setDayOpening);
 *               budget ricavi → calendario (ufficiale per data); variazione ingressi %, evento, nota → eventi del libro annuale;
 *               presidio minimo/desiderato → eccezione del giorno del calendario
 *   Settimane   budget e consuntivo per settimana commerciale (FTE, ferie, ricavi, straordinari, ore) → libro annuale (GOPV86)
 *   Ingressi    ingressi medi per mese × fascia oraria × giorno della settimana → libro annuale (profilo dell'anno)
 *   Periodi     orari per giorno della settimana, presidio, Money Time per periodo → calendario (periodi)
 *   Festività   chiuso / orario / come regola generale → calendario (regola per nome, vale ogni anno)
 * Cella vuota = nessuna modifica; «-» = cancella quel valore. Funzioni pure: tables, inspect (con stato finale), write, read. */
(function(root){
'use strict';
const req=n=>{try{return typeof require==='function'?require(n):null;}catch(_){return null;}};
const C=()=>root.GOPVCal||req('./calendario330.js');
const B=()=>root.GOPV86||req('./productivity86.js');
const F=()=>root.GOPVFestivi||req('./festivi95.js');
const AN=()=>root.GOPVAnagrafica||req('./anagrafica98.js');
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],DAY_LONG=['lunedì','martedì','mercoledì','giovedì','venerdì','sabato','domenica'];
const MODEL='GOPV98-ANNO-1';
const S={anno:'Anno',giorni:'Giorni',settimane:'Settimane',ingressi:'Ingressi',periodi:'Periodi',festivita:'Festività'};
const HEAD={
 giorni:['Data','Giorno','Festività','Apertura','Chiusura','Chiuso','Budget ricavi (€)','Variazione ingressi (%)','Evento','Nota','Presidio minimo','Presidio desiderato'],
 settimane:['WK','Lunedì','Domenica','Mese commerciale','BDG FTE','BDG Ferie (h)','BDG Ricavi (€)','BDG Straordinari (h)','CONS FTE','CONS Ferie (h)','CONS Ricavi (€)','CONS Straordinari (h)','CONS Ore effettive (h)'],
 ingressi:['Mese','Fascia',...DAYS],
 periodi:['Nome','Dal','Al',...DAYS.flatMap(d=>[d+' apertura',d+' chiusura']),'Presidio minimo','Presidio desiderato','Money Time','Soglia MT (%)','Soglia MT weekend (%)','Elimina'],
 festivita:['Festività','Data','Regola','Apertura','Chiusura']};
const WEEK_F=[['budget','fte',4],['budget','vacation',5],['budget','sales',6],['budget','overtime',7],['actual','fte',8],['actual','vacation',9],['actual','sales',10],['actual','overtime',11],['actual','hours',12]];
const EVT=['Festività','Promozione','Saldi','Black Friday','Fuori Tutto','Evento locale','Variazione traffico'];
const MT=[['auto','Automatico'],['manuale','Manuale'],['misto','Misto']];
const REG=[['chiuso','Chiuso'],['orario','Orario'],['generale','Come regola generale']];
const FIELD_LAB={fte:'FTE',vacation:'ferie',sales:'ricavi',overtime:'straordinari',hours:'ore effettive'};

const clean=v=>String(v??'').trim();
const key=v=>clean(v).normalize('NFC').replace(/\s+/g,' ').toLocaleUpperCase('it-IT');
const unset=v=>clean(v)==='';
const del=v=>clean(v)==='-';
const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
const same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null);
const pad=n=>String(n).padStart(2,'0');
const it=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4):'';
const fmt=(n,dec=2)=>n==null?'—':Number(n).toLocaleString('it-IT',{maximumFractionDigits:dec});
function yesNo(v,label){const k=key(v);if(['SÌ','SI','TRUE','1','VERO','X'].includes(k))return true;if(['NO','FALSE','0','FALSO'].includes(k))return false;throw Error(label+': scrivi Sì oppure No.');}
function pick(v,list,label){const k=key(v),x=list.find(([c,l])=>key(l)===k||key(c)===k);if(!x)throw Error(label+': scegli tra '+list.map(([,l])=>l).join(', ')+'.');return x[0];}
/** Data: AAAA-MM-GG, GG/MM/AAAA o numero di serie di Excel. */
function date(v,label='Data'){
 if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5).toISOString().slice(0,10);return d;}
 const s=clean(v);if(C().iso(s))return s;
 const m=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);if(m){const d=`${m[3]}-${pad(m[2])}-${pad(m[1])}`;if(C().iso(d))return d;}
 throw Error(label+' non valida «'+s+'»: scrivi GG/MM/AAAA.');}
function time(v,label){
 if(typeof v==='number'&&v>=0&&v<=1){const m=Math.round(v*1440);if(Math.abs(v*1440-m)<1e-4)return pad(Math.floor(m/60))+':'+pad(m%60);}
 const s=clean(v).replace('.',':'),m=/^(\d{1,2}):?(\d{2})$/.exec(s);
 if(!m||+m[1]>24||+m[2]>59||(+m[1]===24&&+m[2]))throw Error(label+': orario non valido «'+clean(v)+'» (scrivi ad esempio 09:30).');return pad(m[1])+':'+m[2];}
function num(v,label,{min=0,max=1e9,kind='decimal',integer=false}={}){const n=B().numeric(typeof v==='number'?v:clean(v),kind);
 if(n===null||!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw Error(label+': numero non valido «'+clean(v)+'»'+(max<1e9?' (da '+min+' a '+max+')':'')+'.');return n;}
const tmin=t=>+t.slice(0,2)*60+ +t.slice(3);

// ---------- contesto del negozio ----------
function mode(D){return D?.produttivita?.annual86?.calendarMode==='march'?'march':'iso';}
function generalOpen(D,g){const c=D?.scheduler_cfg||{};if(c.chiuso_gg?.[g])return null;const a=c.apertura_gg?.[g]||c.apertura||'09:00',b=c.chiusura_gg?.[g]||c.chiusura||'21:00';
 const x=tmin(a),y=tmin(b);return y>x?[x,y]:null;}
function datesOf(y){const out=[];for(let d=y+'-01-01';d.startsWith(String(y));d=C().add(d,1))out.push(d);return out;}
function hoursOf(D,y){const hs=new Set();for(const g of DAYS){const o=generalOpen(D,g);if(o)for(let h=Math.floor(o[0]/60);h<Math.ceil(o[1]/60);h++)hs.add(h);}
 const t=D?.produttivita?.annual86?.years?.[y]?.traffic||{};for(const k of Object.keys(t))hs.add(+k.split('|')[1].slice(0,2));
 if(!hs.size)for(let h=9;h<21;h++)hs.add(h);return [...hs].sort((a,b)=>a-b);}

// ---------- modello (vuoto o con i dati dell'anno) ----------
function tables(D,y){y=Number(y);const G=C(),A=B(),book=D?.produttivita?.annual86,yr=book?.years?.[y]||{},cal=G.store(D)||{},fest=F()?.anno?F().anno(y,D?.patrono_data,D?.patrono_nome):{};
 const out={};
 out.Istruzioni=[['Excel dell’anno '+y+' · '+(D?.nome_pv||'negozio')],
  ['Compila e ricarica il file da Calendario annuale › Excel dell’anno. L’anno è scritto nel foglio «Anno»: i dati vanno solo in quell’anno, gli altri anni non cambiano.'],
  ['Cella vuota = nessuna modifica. «-» = cancella quel valore. Si salva tutto insieme o niente, con un punto di ripristino prima. Le settimane validate o pubblicate non cambiano orari e presidio.'],
  ['Giorni: una riga per data (non aggiungere né togliere righe). Apertura e Chiusura HH:MM solo se diverse dalla regola del periodo; Chiuso = Sì per chiusure. Budget ricavi in euro, ufficiale per data.'],
  ['Giorni: Variazione ingressi % (es. 20 = +20% rispetto al profilo del mese), Evento: '+EVT.join(', ')+'. Presidio minimo/desiderato: persone in ogni fascia di quel giorno.'],
  ['Settimane: settimane commerciali dell’anno ('+(mode(D)==='march'?'dal primo lunedì di marzo':'ISO, da gennaio')+'). BDG = budget, CONS = consuntivo ufficiale. FTE con decimali (8,5), ricavi in euro.'],
  ['Ingressi: ingressi medi in quell’ora, per mese e giorno della settimana (es. marzo, 10:00, sabato = 85). Servono a distribuire ore budget e obiettivi per fascia.'],
  ['Periodi: orari per giorno della settimana, presidio e Money Time validi dal… al… (es. Natale, Estate). Per un giorno chiuso scrivi «chiuso» in apertura. Elimina = Sì per toglierlo.'],
  ['Festività: Chiuso, Orario (con apertura e chiusura) o Come regola generale. La regola vale per quella festività in ogni anno.'],
  ['Per un’AI: compila solo le celle vuote, non cambiare intestazioni, nomi dei fogli, l’anno e le date; numeri senza formule; date GG/MM/AAAA; orari HH:MM.']];
 out[S.anno]=[['Voce','Valore'],['Anno',y],['Negozio',clean(D?.codice_negozio||D?.nome_pv||'')],['Settimane commerciali',mode(D)==='march'?'primo lunedì di marzo':'ISO'],['Modello',MODEL]];
 const g=[HEAD.giorni];
 for(const d of datesOf(y)){const e=yr.events?.[d]||{},gv=cal.giorni?.[d]?.valori||{},b=cal.budget?.[d]?.v;
  const chiuso=e.type==='Chiusura',time=!chiuso&&e.from&&e.to;
  g.push([it(d),DAY_LONG[DAYS.indexOf(G.dow(d))],fest[d]||'',time?e.from:'',time?e.to:'',chiuso?'Sì':'',b??'',e.pct?e.pct:'',EVT.includes(e.type)?e.type:'',e.note||'',gv.presidio_min??'',gv.presidio_des??'']);}
 out[S.giorni]=g;
 const w=[HEAD.settimane];for(const x of A.weeks(y,mode(D))){const r=yr.weeks?.[x.start]||{};w.push([x.n,it(x.start),it(x.end),x.month,...WEEK_F.map(([s,f])=>r[s]?.[f]??'')]);}
 out[S.settimane]=w;
 const t=[HEAD.ingressi];for(let m=1;m<=12;m++)for(const h of hoursOf(D,y)){const k=pad(h)+':00';t.push([m,k,...DAYS.map(d=>yr.traffic?.[m+'|'+k+'|'+d]?.value??'')]);}
 out[S.ingressi]=t;
 const p=[HEAD.periodi];for(const x of cal.periodi||[]){if(!(x.dal?.startsWith(String(y))||x.al?.startsWith(String(y))||(x.dal<y+'-01-01'&&x.al>y+'-12-31')))continue;const v=x.valori||{};
  p.push([x.nome,it(x.dal),it(x.al),...DAYS.flatMap(d=>{const o=v.orari?.[d];return o?o.chiuso?['chiuso','']:[o.a,o.b]:['',''];}),v.presidio_min??'',v.presidio_des??'',v.mt?.mode?MT.find(m=>m[0]===v.mt.mode)[1]:'',v.mt?.soglia??'',v.mt?.soglia_weekend??'','']);}
 out[S.periodi]=p;
 const f=[HEAD.festivita];for(const [d,n] of Object.entries(fest).sort()){const r=cal.festivita?.[n];f.push([n,it(d),r?r.chiuso?'Chiuso':'Orario':'',r&&!r.chiuso?r.a:'',r&&!r.chiuso?r.b:'']);}
 out[S.festivita]=f;
 return out;}
const yn='"Sì,No"',q=a=>'"'+a.join(',')+'"';
function lists(n){if(n===S.giorni)return {6:yn,9:q(EVT)};if(n===S.periodi)return {20:q(MT.map(x=>x[1])),23:yn};if(n===S.festivita)return {3:q(REG.map(x=>x[1]))};return {};}
const TEXT={[S.giorni]:[1,4,5],[S.settimane]:[2,3],[S.ingressi]:[2],[S.periodi]:[2,3,...Array.from({length:14},(_,i)=>i+4)],[S.festivita]:[2,4,5]};
function write(tbl,Zip,type){return AN().write(tbl,Zip||root.JSZip,type||'blob',{lists,text:TEXT});}

// ---------- lettura (qualsiasi xlsx: anche compilato da altri programmi o da un'AI) ----------
async function read(bytes,Zip=root.JSZip,Parser=root.DOMParser){
 if(bytes.byteLength>10*1024*1024)throw Error('Il file supera 10 MB.');
 if(!Zip||!Parser)throw Error('Lettura Excel non disponibile in questa finestra.');
 let z;try{z=await Zip.loadAsync(bytes);}catch(_){throw Error('Il file non è un Excel .xlsx (se è .xls o .csv, salvalo come «Cartella di lavoro Excel .xlsx»).');}
 const all=(d,k)=>Array.from(d.getElementsByTagNameNS('*',k)),direct=(n,k)=>Array.from(n.children||[]).filter(c=>c.localName===k);
 const parse=async p=>{const f=z.file(p);if(!f)throw Error('Parte Excel mancante: '+p);const raw=await f.async('string');if(raw.length>40e6)throw Error('Foglio troppo grande.');
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Formato XML non consentito.');const d=new Parser().parseFromString(raw,'application/xml');if(all(d,'parsererror').length)throw Error('Il file Excel contiene dati non leggibili.');return d;};
 const txt=n=>all(n,'t').map(t=>t.textContent).join('');
 const shared=z.file('xl/sharedStrings.xml')?all(await parse('xl/sharedStrings.xml'),'si').map(txt):[];
 const wb=await parse('xl/workbook.xml'),rel=await parse('xl/_rels/workbook.xml.rels'),out={};
 const rels=new Map(all(rel,'Relationship').filter(r=>r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
 for(const sh of all(wb,'sheet')){const name=clean(sh.getAttribute('name'));
  const id=Array.from(sh.attributes).find(a=>a.localName==='id')?.value,t=rels.get(id)||'';const p=t.startsWith('/')?t.slice(1):'xl/'+t.replace(/^\.\//,'');
  if(!/^xl\/worksheets\/[\w.-]+\.xml$/.test(p))continue;
  const rows=[];for(const r of all(await parse(p),'row')){const i0=Number(r.getAttribute('r'))-1,a=[];
   for(const c of direct(r,'c')){const m=/^([A-Z]{1,3})\d+$/.exec(c.getAttribute('r')||'');if(!m)continue;const i=[...m[1]].reduce((n,k)=>n*26+k.charCodeAt(0)-64,0)-1;
    const ty=c.getAttribute('t'),v=direct(c,'v')[0]?.textContent;
    if(ty==='e')throw Error('Foglio «'+name+'» cella '+c.getAttribute('r')+': errore di Excel (#…). Correggi la cella.');
    if(direct(c,'f').length&&v==null)throw Error('Foglio «'+name+'» cella '+c.getAttribute('r')+': formula senza valore. Incolla i valori.');
    a[i]=ty==='s'?shared[+v]??'':ty==='inlineStr'?txt(c):ty==='str'?v??'':ty==='b'?(v==='1'?'Sì':'No'):v==null||v===''?'':Number(v);}
   rows[i0]=Array.from(a,x=>x??'');if(rows.length>5000)throw Error('Il foglio «'+name+'» ha troppe righe.');}
  out[name]=Array.from(rows,x=>x||[]);}
 return out;}
/** Righe di un foglio come oggetti {row, v:{intestazione:valore}}; intestazioni senza distinzione di maiuscole e spazi. */
function rowsOf(tables,name,head,errors){const tab=Object.entries(tables).find(([k])=>key(k)===key(name))?.[1];if(!tab)return null;
 const h=(tab[0]||[]).map(key),miss=head.filter(x=>!h.includes(key(x)));
 if(miss.length){errors.push({tab:name,row:1,message:'Intestazioni mancanti: '+miss.join(', ')+'. Usa il modello scaricato dal programma.'});return [];}
 return tab.slice(1).map((r,i)=>({row:i+2,v:Object.fromEntries(head.map(x=>[x,r[h.indexOf(key(x))]??'']))})).filter(x=>Object.values(x.v).some(v=>!unset(v)));}

// ---------- anteprima: applica tutto su una copia e descrive ogni modifica ----------
function inspect(state,tables,opt={}){const errors=[],warnings=[],changes=[],G=C(),A=B();
 const err=(tab,row,e)=>errors.push({tab,row,message:e.message||String(e)});
 const ch=(area,text)=>changes.push({area,text});
 // anno
 const yt=Object.entries(tables).find(([k])=>key(k)===key(S.anno))?.[1];
 let y=null;if(yt){const r=yt.find(x=>key(x?.[0])==='ANNO');y=Number(clean(r?.[1]));}
 if(!Number.isInteger(y)||y<2000||y>2100){errors.push({tab:S.anno,row:0,message:'Anno non trovato: il foglio «Anno» deve avere la riga «Anno» con l’anno (es. 2027). Usa il modello scaricato dal programma.'});return {errors,warnings,changes,year:null,next:null};}
 const known=[S.giorni,S.settimane,S.ingressi,S.periodi,S.festivita];
 if(!known.some(n=>Object.keys(tables).some(k=>key(k)===key(n))))errors.push({tab:'File',row:0,message:'Il file non contiene nessuno dei fogli Giorni, Settimane, Ingressi, Periodi, Festività.'});
 const shop=clean(yt.find(x=>key(x?.[0])==='NEGOZIO')?.[1]),mine=clean(state?.codice_negozio||state?.nome_pv||'');
 if(shop&&mine&&key(shop)!==key(mine))warnings.push({tab:S.anno,row:0,message:'Il file è del negozio «'+shop+'», il programma è «'+mine+'». Controlla di aver scelto il file giusto.'});
 const next=structuredClone(state);next.produttivita=next.produttivita||{};
 const store=A.book(next.produttivita),before=clone(A.get(store,y)),bookCh=[];
 const yr=()=>A.get(store,y);
 const bput=(path,value)=>{const old=A.pathVal(before,path);if(!same(old,value))bookCh.push({path,old,value});};
 const frozenDate=d=>G.frozen(next,G.monday(d));
 // 1) Periodi (prima dei giorni: l'orario «ereditato» di un giorno dipende dai periodi)
 const P=rowsOf(tables,S.periodi,HEAD.periodi,errors)||[];
 for(const {row,v} of P)try{
  const nome=clean(v.Nome);if(!nome)throw Error('Nome del periodo obbligatorio.');
  const dal=date(v.Dal,'Dal'),al=date(v.Al,'Al');if(al<dal)throw Error('«Al» deve essere dopo «Dal».');
  if(!(dal.startsWith(String(y))||al.startsWith(String(y))))throw Error('Il periodo deve cadere nel '+y+' (anno del file).');
  const c=G.ensure(next),old=c.periodi.find(p=>key(p.nome)===key(nome)&&(p.dal.startsWith(String(y))||p.al.startsWith(String(y))));
  if(!unset(v.Elimina)&&yesNo(v.Elimina,'Elimina')){if(old){G.removePeriod(next,old.id);ch('Periodi','Eliminato il periodo «'+nome+'»');}continue;}
  const val=clone(old?.valori||{});
  const orari=clone(val.orari||{});
  for(const d of DAYS){const a=v[d+' apertura'],b=v[d+' chiusura'];
   if(del(a)){delete orari[d];continue;}if(unset(a)&&unset(b))continue;
   if(key(a)==='CHIUSO'){orari[d]={chiuso:true};continue;}
   if(unset(a)||unset(b))throw Error(d+': scrivi apertura e chiusura, oppure «chiuso».');orari[d]={a:time(a,d+' apertura'),b:time(b,d+' chiusura')};}
  if(Object.keys(orari).length)val.orari=orari;else delete val.orari;
  for(const [col,f] of [['Presidio minimo','presidio_min'],['Presidio desiderato','presidio_des']]){if(del(v[col]))delete val[f];else if(!unset(v[col]))val[f]=num(v[col],col,{max:99,integer:true});}
  const mt=clone(val.mt||{});if(del(v['Money Time']))delete mt.mode;else if(!unset(v['Money Time']))mt.mode=pick(v['Money Time'],MT,'Money Time');
  for(const [col,f] of [['Soglia MT (%)','soglia'],['Soglia MT weekend (%)','soglia_weekend']]){if(del(v[col]))delete mt[f];else if(!unset(v[col]))mt[f]=num(v[col],col,{min:1,max:100});}
  if(Object.keys(mt).length)val.mt=mt;else delete val.mt;
  const item={id:old?.id,nome:old?.nome||nome,dal,al,valori:val,attivo:old?.attivo,colore:old?.colore};
  if(old&&old.dal===dal&&old.al===al&&same(G.clean(val,true,nome),old.valori))continue;
  G.savePeriod(next,item);ch('Periodi',(old?'Modificato':'Nuovo')+' periodo «'+nome+'» '+it(dal)+'–'+it(al));
 }catch(e){err(S.periodi,row,e);}
 // 2) Festività (regola per nome)
 const fest=F()?.anno?F().anno(y,state?.patrono_data,state?.patrono_nome):{},fNames=new Map(Object.values(fest).map(n=>[key(n),n]));
 for(const {row,v} of rowsOf(tables,S.festivita,HEAD.festivita,errors)||[])try{
  if(unset(v.Regola))continue;// riga senza regola: nessuna modifica (anche se il nome del patrono è cambiato)
  const n=fNames.get(key(v['Festività']));if(!n)throw Error('Festività «'+clean(v['Festività'])+'» non riconosciuta nel '+y+'.');const r=pick(v.Regola,REG,'Regola'),old=G.store(next)?.festivita?.[n]||null;
  const want=r==='chiuso'?{chiuso:true}:r==='orario'?{a:time(v.Apertura,'Apertura'),b:time(v.Chiusura,'Chiusura')}:null;
  if(want&&!want.chiuso&&tmin(want.b)<=tmin(want.a))throw Error('La chiusura deve essere dopo l’apertura.');
  if(same(old,want))continue;G.setHoliday(next,n,want);ch('Festività',n+': '+(want?want.chiuso?'chiuso':want.a+'–'+want.b:'come regola generale')+' (ogni anno)');
 }catch(e){err(S.festivita,row,e);}
 // 3) Settimane (anno commerciale)
 const weeks=new Map(A.weeks(y,mode(next)).map(w=>[w.start,w]));const seenW=new Set();
 for(const {row,v} of rowsOf(tables,S.settimane,HEAD.settimane,errors)||[])try{
  const s=date(v['Lunedì'],'Lunedì'),w=weeks.get(s);if(!w)throw Error('La settimana del '+it(s)+' non è una settimana commerciale del '+y+'.');
  if(seenW.has(s))throw Error('Settimana ripetuta.');seenW.add(s);
  for(const [sect,f,] of WEEK_F){const col=HEAD.settimane[WEEK_F.find(x=>x[0]===sect&&x[1]===f)[2]],x=v[col];if(unset(x))continue;
   const path=['weeks',s,sect,f];if(del(x)){bput(path,null);continue;}
   const n=num(x,col,{min:f==='sales'?-1e12:0,max:f==='sales'?1e12:1e6,kind:f==='sales'?'itMoney':'decimal'});bput(path,n);
   if(A.plausible(f,n,0))warnings.push({tab:S.settimane,row,message:'WK '+w.n+': '+col+' '+fmt(n)+' fuori scala, controlla.'});}
 }catch(e){err(S.settimane,row,e);}
 // 4) Ingressi (mese × fascia × giorno)
 const seenT=new Set();
 for(const {row,v} of rowsOf(tables,S.ingressi,HEAD.ingressi,errors)||[])try{
  const m=num(v.Mese,'Mese',{min:1,max:12,integer:true});let h=v.Fascia;
  const hh=typeof h==='number'&&h>=1&&h<24&&Number.isInteger(h)?pad(h)+':00':time(h,'Fascia');if(!hh.endsWith(':00'))throw Error('Fascia: usa ore intere (09:00, 10:00…).');
  if(seenT.has(m+'|'+hh))throw Error('Mese e fascia ripetuti.');seenT.add(m+'|'+hh);
  for(const d of DAYS){const x=v[d];if(unset(x))continue;const path=['traffic',m+'|'+hh+'|'+d];if(del(x)){bput(path,null);continue;}
   const n=num(x,d,{max:1e6,kind:'traffic'}),h0=tmin(hh),o=generalOpen(next,d);
   const from=o&&o[0]<h0+60&&o[1]>h0?Math.max(h0,o[0]):h0,to=o&&o[0]<h0+60&&o[1]>h0?Math.min(h0+60,o[1]):h0+60;
   bput(path,{value:n,from,to});}
 }catch(e){err(S.ingressi,row,e);}
 // libro annuale: settimane e ingressi in un colpo (gli eventi dei giorni passano da setDayOpening / apply sotto)
 if(bookCh.length){A.apply(store,y,bookCh,'Excel dell’anno');
  const nw=bookCh.filter(c=>c.path[0]==='weeks'),nt=bookCh.filter(c=>c.path[0]==='traffic');
  for(const c of nw.slice(0,400))ch('Settimane','WK '+weeks.get(c.path[1]).n+' ('+it(c.path[1])+') '+(c.path[2]==='budget'?'budget':'consuntivo')+' '+FIELD_LAB[c.path[3]]+': '+fmt(c.old)+' → '+fmt(c.value));
  if(nt.length)ch('Ingressi',nt.length+' valori di ingressi per fascia'+(nt.some(c=>c.old!==undefined)?' ('+nt.filter(c=>c.old!==undefined).length+' sostituiti)':''));}
 // 5) Giorni
 const seenD=new Set();let nb=0,no=0,ne=0,np=0;
 for(const {row,v} of rowsOf(tables,S.giorni,HEAD.giorni,errors)||[])try{
  const d=date(v.Data);if(!d.startsWith(String(y)))throw Error('La data '+it(d)+' non è del '+y+' (anno del file).');
  if(seenD.has(d))throw Error('Data ripetuta.');seenD.add(d);const fz=frozenDate(d);
  // orari
  const chiusoSet=!unset(v.Chiuso)&&yesNo(v.Chiuso,'Chiuso');
  let want;if(chiusoSet)want={chiuso:true};else if(del(v.Apertura)||(!unset(v.Chiuso)&&unset(v.Apertura)&&unset(v.Chiusura)))want=null;else if(!unset(v.Apertura)||!unset(v.Chiusura)){
   if(unset(v.Apertura)||unset(v.Chiusura))throw Error('Scrivi apertura e chiusura (oppure Chiuso = Sì).');want={a:time(v.Apertura,'Apertura'),b:time(v.Chiusura,'Chiusura')};
   if(tmin(want.b)<=tmin(want.a))throw Error('La chiusura deve essere dopo l’apertura.');}
  const ev=()=>A.get(store,y).events?.[d]||null;
  if(want!==undefined){const cur=ev(),curO=cur?.type==='Chiusura'?{chiuso:true}:cur?.from&&cur?.to?{a:cur.from,b:cur.to}:null;
   const inh=G.resolveDay(next,d).orari.v,eq=(a,b)=>!!a&&!!b&&!!a.chiuso===!!b.chiuso&&(a.chiuso||(a.a===b.a&&a.b===b.b));
   const target=want&&!eq(want,inh)?want:null;
   if(!same(target,curO)){if(fz)throw Error('Settimana validata o pubblicata: riportala in bozza per cambiare gli orari del '+it(d)+'.');
    G.setDayOpening(next,d,target);no++;}}
  // evento: variazione ingressi, tipo, nota
  const e0=ev(),e={...(e0||{})};let touched=false;
  if(!unset(v['Variazione ingressi (%)'])){touched=true;if(del(v['Variazione ingressi (%)']))e.pct=0;else e.pct=num(v['Variazione ingressi (%)'],'Variazione ingressi (%)',{min:-100,max:10000});}
  if(!unset(v.Evento)){touched=true;if(del(v.Evento)){if(EVT.includes(e.type))delete e.type;}else{const t=pick(v.Evento,EVT.map(x=>[x,x]),'Evento');if(e.type==='Chiusura')throw Error('Il giorno è chiuso: togli «Chiuso» oppure metti l’evento in un altro giorno.');e.type=t;}}
  if(!unset(v.Nota)){touched=true;if(del(v.Nota))delete e.note;else e.note=clean(v.Nota).slice(0,250);}
  if(touched){let val=e;if(!e.type&&!e.from&&!e.to&&!e.note&&!e.pct)val=null;else if(!('pct' in val))val.pct=0;
   if(!same(val,e0)){A.apply(store,y,[{path:['events',d],old:e0??undefined,value:val}],'Excel dell’anno');ne++;}}
  // budget
  if(!unset(v['Budget ricavi (€)'])){const old=G.budgetOf(next,d),n=del(v['Budget ricavi (€)'])?null:num(v['Budget ricavi (€)'],'Budget ricavi (€)',{kind:'itMoney'});
   if(!same(old,n==null?null:Math.round(n*100)/100)){G.setBudget(next,d,n);nb++;}}
  // presidio del giorno
  const pm=v['Presidio minimo'],pd=v['Presidio desiderato'];
  if(!unset(pm)||!unset(pd)){const c=G.ensure(next),cur=clone(c.giorni?.[d]?.valori||{}),val={...cur};
   for(const [x,f,col] of [[pm,'presidio_min','Presidio minimo'],[pd,'presidio_des','Presidio desiderato']]){if(unset(x))continue;if(del(x))delete val[f];else val[f]=num(x,col,{max:99,integer:true});}
   if(!same(val,cur)){if(fz)throw Error('Settimana validata o pubblicata: riportala in bozza per cambiare il presidio del '+it(d)+'.');G.setDay(next,d,val,c.giorni?.[d]?.nota);np++;}}
 }catch(e){err(S.giorni,row,e);}
 if(no)ch('Giorni',no+' giorni con orario o chiusura diversi dalla regola');if(nb)ch('Giorni',nb+' budget ricavi giornalieri');
 if(ne)ch('Giorni',ne+' giorni con variazione ingressi, evento o nota');if(np)ch('Giorni',np+' giorni con presidio proprio');
 const cur=new Date().getFullYear();
 return {errors,warnings,changes,year:y,next:errors.length?null:next,
  yearNote:y===cur?'anno in corso':y===cur+1?'anno successivo: l’anno in corso non cambia':y<cur?'anno passato':'anno futuro',
  counts:{totale:changes.length}};}

const api={MODEL,SHEETS:S,HEAD,tables,inspect,write,read,date,rowsOf,lists,TEXT,time,num,yesNo,pick,EVT};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.GOPVAnnuale=api;

// ---------- interfaccia: area di trascinamento, scarico, anteprima e salvataggio ----------
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Area grande per trascinare un file (o cliccare per sceglierlo). onFile(File). */
api.dropZone=function(el,onFile,accept='.xlsx'){if(!el||el.__drop98)return;el.__drop98=true;
 const inp=document.createElement('input');inp.type='file';inp.accept=accept;inp.hidden=true;el.after(inp);
 inp.onchange=()=>{const f=inp.files?.[0];inp.value='';if(f)onFile(f);};
 el.addEventListener('click',()=>inp.click());el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inp.click();}});
 for(const t of ['dragenter','dragover'])el.addEventListener(t,e=>{e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy';el.classList.add('on');});
 el.addEventListener('dragleave',()=>el.classList.remove('on'));
 el.addEventListener('drop',e=>{e.preventDefault();e.stopPropagation();el.classList.remove('on');const f=e.dataTransfer?.files?.[0];if(f)onFile(f);});};
// Un file lasciato fuori dall'area non deve aprirsi al posto del programma.
if(typeof window!=='undefined'){window.addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes?.('Files'))e.preventDefault();});window.addEventListener('drop',e=>{if(e.dataTransfer?.types?.includes?.('Files'))e.preventDefault();});}
api.download=async function(y){const S0=D;try{const t=tables(S0,y),blob=await write(t);const a=document.createElement('a');
 a.download='Anno_'+y+'_'+String(S0.codice_negozio||S0.nome_pv||'negozio').replace(/[^\w-]+/g,'_')+'.xlsx';a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);return true;}
 catch(e){root.alert?.('Excel non creato: '+e.message);return false;}};
/** Anteprima e salvataggio unico (punto di ripristino prima). */
api.importFile=async function(file,done){
 const dlg=document.createElement('dialog');dlg.id='a98-dialog';dlg.className='a98-dlg';document.body.appendChild(dlg);
 const close=()=>{dlg.close();dlg.remove();};let rep=null,running=false;
 const paint=(html)=>{dlg.innerHTML=`<h2 style="margin:0 0 8px">Excel dell’anno · anteprima</h2>${html}`;};
 dlg.addEventListener('cancel',e=>{if(running)e.preventDefault();});dlg.showModal();paint('<p>Lettura di «'+esc(file.name)+'»…</p>');
 try{if(!/\.xlsx$/i.test(file.name))throw Error('Scegli un file Excel .xlsx (il modello scaricato dal programma).');
  const before=JSON.stringify(D);const tables=await read(await file.arrayBuffer());rep=inspect(D,tables);
  const fmtI=x=>esc(x.tab+(x.row?' · riga '+x.row:'')+': '+x.message);
  if(rep.errors.length){paint(`<p class="a98-bad"><b>${rep.errors.length} errori: nessun dato importato.</b> Correggi e ricarica il file.</p><ol class="a98-list">${rep.errors.slice(0,200).map(x=>'<li>'+fmtI(x)+'</li>').join('')}</ol><p class="a98-act"><button class="ds-btn" data-a98="x">Chiudi</button></p>`);
   dlg.querySelector('[data-a98=x]').onclick=close;return;}
  if(!rep.changes.length){paint(`<p>Anno <b>${rep.year}</b>: nessuna differenza rispetto ai dati del programma.</p><p class="a98-act"><button class="ds-btn" data-a98="x">Chiudi</button></p>`);dlg.querySelector('[data-a98=x]').onclick=close;return;}
  const areas={};for(const c of rep.changes)(areas[c.area]??=[]).push(c.text);
  paint(`<p class="a98-year">Anno <b>${rep.year}</b> · ${esc(rep.yearNote)}</p>
   ${rep.warnings.length?`<div class="u-alert warn">${rep.warnings.slice(0,20).map(fmtI).join('<br>')}</div>`:''}
   ${Object.entries(areas).map(([a,l])=>`<details open><summary><b>${esc(a)}</b> · ${l.length} ${l.length===1?'modifica':'modifiche'}</summary><ul class="a98-list">${l.slice(0,150).map(t=>'<li>'+esc(t)+'</li>').join('')}${l.length>150?'<li>e altre '+(l.length-150)+'</li>':''}</ul></details>`).join('')}
   <p class="u-note">Si salva tutto insieme, dopo un punto di ripristino («Prima dell’Excel dell’anno»), recuperabile da Backup e ripristino.</p>
   <p class="a98-msg" role="status"></p><p class="a98-act"><button class="ds-btn sec" data-a98="x">Annulla</button><button class="ds-btn" data-a98="ok">Importa nel ${rep.year}</button></p>`);
  dlg.querySelector('[data-a98=x]').onclick=close;
  dlg.querySelector('[data-a98=ok]').onclick=async ev=>{const b=ev.currentTarget,msg=dlg.querySelector('.a98-msg');b.disabled=true;running=true;
   try{if(JSON.stringify(D)!==before)throw Error('I dati sono cambiati durante l’anteprima: ricarica il file.');
    const Dk=root.GOPVDesktop;msg.textContent='Punto di ripristino e salvataggio…';
    if(Dk){await Dk.saveState(before,'manual');await Dk.createBackup('prima_excel_anno',false);await Dk.saveState(JSON.stringify(rep.next),'import_excel_anno');}
    Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,rep.next);try{(typeof window!=="undefined"?window:globalThis).gopvHistorySync?.('sostituzione-dati');}catch(_){}/*RS-18*/
    try{root.GOPVCal?.syncWeekBudget?.(D);root.GOPV86UI?.applyWeek?.();root._prod85Derived?.();}catch(_){}
    running=false;close();root.notify?.('Excel dell’anno '+rep.year+' importato: '+rep.changes.length+' modifiche.');root.GOPVUI?.rerender?.();done?.(rep);
   }catch(e){running=false;b.disabled=false;msg.textContent='Importazione non riuscita: '+e.message;}};
 }catch(e){paint(`<p class="a98-bad">File non importato: ${esc(e.message)}</p><p class="a98-act"><button class="ds-btn" data-a98="x">Chiudi</button></p>`);dlg.querySelector('[data-a98=x]').onclick=close;}};
/** Riquadro «Excel dell'anno» (Calendario annuale; Budget › Archivio). */
api.panelHtml=function(y){const cur=new Date().getFullYear(),ys=[cur-1,cur,cur+1,cur+2];if(!ys.includes(y))ys.push(y);
 return `<div class="u-card a98" data-a98="pannello"><h3 style="margin:0 0 6px">Excel dell’anno: tutti i dati annuali in un file</h3>
 <p class="u-note" style="margin-top:0">Giorni (orari, chiusure, budget ricavi, variazione ingressi, eventi, presidio), settimane (budget e consuntivo), ingressi per fascia, periodi (orari, presidio, Money Time) e festività. Lo compili tu o lo fa compilare a un’AI, poi lo trascini qui: anteprima, conferma, salvataggio unico.</p>
 <div class="a98-row"><label>Anno <select data-a98y>${ys.sort().map(n=>`<option${n===y?' selected':''}>${n}</option>`).join('')}</select></label>
 <button class="ds-btn sec" type="button" data-a98dl>Scarica l’Excel del ${y}</button><small class="u-muted">contiene già i dati inseriti; le celle vuote sono da compilare</small></div>
 <div class="a98-drop" data-a98drop tabindex="0" role="button" aria-label="Trascina qui l’Excel dell’anno oppure clicca per sceglierlo"><b>Trascina qui l’Excel dell’anno</b><span>oppure clicca per sceglierlo · l’anno lo legge dal file</span></div></div>`;};
/** Eventi delegati sul contenitore della schermata (sopravvivono ai ridisegni). */
api.delegate=function(box,getY0,setY0){if(!box)return;box.__a98h={getY:getY0,setY:setY0};if(box.__a98)return;box.__a98=true;
 const getY=()=>box.__a98h.getY(),setY=y=>box.__a98h.setY(y);// contenitore condiviso tra schermate
 let inp=null;const pickFile=()=>{if(!inp){inp=document.createElement('input');inp.type='file';inp.accept='.xlsx';inp.hidden=true;inp.dataset.a98file='1';document.body.appendChild(inp);
   inp.onchange=()=>{const f=inp.files?.[0];inp.value='';if(f)api.importFile(f);};}inp.click();};
 const zone=e=>e.target?.closest?.('[data-a98drop]');
 box.addEventListener('click',e=>{if(e.target.closest('[data-a98dl]')){api.download(getY());return;}if(zone(e))pickFile();});
 box.addEventListener('keydown',e=>{if(zone(e)&&(e.key==='Enter'||e.key===' ')){e.preventDefault();pickFile();}});
 box.addEventListener('change',e=>{if(e.target.matches?.('[data-a98y]')){e.stopPropagation();setY(+e.target.value);}},true);
 for(const t of ['dragenter','dragover'])box.addEventListener(t,e=>{const z=zone(e);if(!z)return;e.preventDefault();e.dataTransfer.dropEffect='copy';z.classList.add('on');});
 box.addEventListener('dragleave',e=>{zone(e)?.classList.remove('on');});
 box.addEventListener('drop',e=>{const z=zone(e);if(!z)return;e.preventDefault();z.classList.remove('on');const f=e.dataTransfer?.files?.[0];if(f)api.importFile(f);});};
if(typeof document!=='undefined'&&!document.getElementById('a98-css')){const st=document.createElement('style');st.id='a98-css';st.textContent=`
.a98-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:6px 0 10px}
.a98-drop{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:130px;border:2px dashed #7ea3c4;border-radius:12px;background:#f5f9fc;color:#18324a;cursor:pointer;text-align:center;padding:16px}
.a98-drop b{font-size:1.1em}.a98-drop span{color:#56708a}.a98-drop.on,.a98-drop:hover,.a98-drop:focus{background:#e3f0fa;border-color:#20364d;outline:none}
.a98-dlg{width:min(760px,94vw);max-height:86vh;overflow:auto;border:1px solid #b7cddd;border-radius:12px;padding:20px;color:#18324a}
.a98-list{max-height:min(300px,40vh);overflow:auto;margin:4px 0 8px;padding-left:22px}.a98-act{display:flex;gap:8px;justify-content:flex-end}
.a98-bad{color:#a12b2b}.a98-year{font-size:1.1em}`;document.head.appendChild(st);}
})(typeof window!=='undefined'?window:globalThis);
