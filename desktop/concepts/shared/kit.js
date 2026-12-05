/* Concept UI — dati SINTETICI e calcoli condivisi dai tre prototipi.
 * Nessun dato reale: punto vendita, persone e cifre sono inventati.
 * I tre concept usano gli stessi numeri: il confronto riguarda solo l'interfaccia.
 * Regole riprese dal programma: ore da fasce (fine > inizio, 24:00 ammesso),
 * presidio pianificato <= persone presenti, fabbisogno teorico può superarle (carenza segnalata),
 * FTE = ore / ore tempo pieno (default 40), headcount separato dagli FTE.
 */
(function(root){
'use strict';
const pad=n=>String(n).padStart(2,'0');
const toMin=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m;};
const hhmm=m=>pad(Math.floor(m/60))+':'+pad(m%60);
const fmt=(n,d=0)=>Number(n).toLocaleString('it-IT',{minimumFractionDigits:d,maximumFractionDigits:d});
const eur=n=>'€ '+fmt(n,0);
const sign=(n,d=0)=>(n>0?'+':n<0?'−':'')+fmt(Math.abs(n),d);

const STORE={name:'PV Demo 001',note:'dati sintetici',ftHours:40,prodTarget:155};
const WEEK={id:'2026-W50',label:'Settimana commerciale 50',range:'07–13 dic 2026'};
const DAYS=[
 {k:'lun',short:'Lun',label:'Lunedì',date:'07/12',open:'09:00',close:'20:00'},
 {k:'mar',short:'Mar',label:'Martedì',date:'08/12',open:'10:00',close:'20:00',holiday:'Immacolata'},
 {k:'mer',short:'Mer',label:'Mercoledì',date:'09/12',open:'09:00',close:'20:00'},
 {k:'gio',short:'Gio',label:'Giovedì',date:'10/12',open:'09:00',close:'20:00'},
 {k:'ven',short:'Ven',label:'Venerdì',date:'11/12',open:'09:00',close:'20:00',promo:'Promo Natale'},
 {k:'sab',short:'Sab',label:'Sabato',date:'12/12',open:'09:00',close:'20:00',promo:'Promo Natale'},
 {k:'dom',short:'Dom',label:'Domenica',date:'13/12',open:'10:00',close:'19:00',promo:'Promo Natale'}];
const DEPTS=[
 {id:'CAS',name:'Casse',color:'#2563eb'},{id:'CAL',name:'Calzature',color:'#7c3aed'},
 {id:'TES',name:'Tessile',color:'#0891b2'},{id:'SPO',name:'Sport e attrezzi',color:'#16a34a'},
 {id:'MAG',name:'Magazzino',color:'#a16207'}];
const SKILLS={APE:'Apertura',CHI:'Chiusura',CAS:'Cassa',RES:'Responsabile'};
// Turni tipo (fasce). Le persone e i turni sono inventati.
const T={
 M:[['09:00','13:00'],['14:00','18:00']], P:[['12:00','20:00']], S:[['09:00','13:00'],['16:00','20:00']],
 A:[['10:00','14:00'],['15:00','19:00']], C:[['14:00','20:00']], E:[['09:00','15:00']], X:[['10:00','16:00']],
 F:[['13:00','19:00']], L:[['10:00','18:00']], R:[]};
const EMP=[
 {id:'E01',name:'Elena R.',dept:'CAS',contract:40,role:'Responsabile PV',skills:['RES','APE','CHI','CAS'],w:'M M S P R M A'},
 {id:'E02',name:'Paolo M.',dept:'SPO',contract:40,role:'Vice responsabile',skills:['RES','APE','CHI'],w:'P R P M S P R'},
 {id:'E03',name:'Sara L.',dept:'CAS',contract:30,role:'Addetta cassa',skills:['CAS','CHI'],w:'C C R E C C R'},
 {id:'E04',name:'Davide C.',dept:'CAL',contract:40,role:'Addetto vendita',skills:['APE'],w:'M L M R P M R'},
 {id:'E05',name:'Chiara F.',dept:'TES',contract:40,role:'Addetta vendita',skills:['CHI'],w:'P P FE M R S L'},
 {id:'E06',name:'Luca P.',dept:'SPO',contract:40,role:'Addetto vendita',skills:['APE','CHI'],w:'R M P P M P R'},
 {id:'E07',name:'Marta G.',dept:'CAL',contract:30,role:'Addetta vendita',skills:['CAS'],w:'E R C E R C X'},
 {id:'E08',name:'Simone D.',dept:'MAG',contract:40,role:'Magazziniere',skills:['APE'],w:'M M M M M R R'},
 {id:'E09',name:'Irene V.',dept:'TES',contract:30,role:'Addetta vendita',skills:['CAS'],w:'C R E C R C R'},
 {id:'E10',name:'Fabio N.',dept:'SPO',contract:24,role:'Addetto vendita',skills:[],w:'R R R F C C X'},
 {id:'E11',name:'Giada S.',dept:'CAS',contract:24,role:'Addetta cassa',skills:['CAS'],w:'R X R R F C X'},
 {id:'E12',name:'Nicola T.',dept:'CAL',contract:40,role:'Addetto vendita',skills:['CHI','CAS'],w:'S P M R P S L'},
 {id:'E13',name:'Laura Z.',dept:'TES',contract:24,role:'Addetta vendita',skills:[],w:'X R MA MA R X R'},
 {id:'E14',name:'Omar K.',dept:'MAG',contract:30,role:'Magazziniere',skills:[],w:'E E R E E E R'}];
const ABS_TYPES={FE:'Ferie',MA:'Malattia',PE:'Permesso'};
// Ingressi orari stimati (media mensile × profilo giorno) — sintetici.
const TRAFFIC={lun:[30,45,60,70,55,50,60,75,90,80,50],mar:[0,70,95,110,100,95,105,120,130,110,70],
 mer:[28,40,55,65,50,48,58,70,85,75,48],gio:[30,42,58,68,52,50,60,72,88,78,50],
 ven:[40,55,75,90,80,75,85,100,120,110,70],sab:[60,90,120,140,130,125,135,150,160,140,90],dom:[0,80,110,120,115,110,120,130,110,0,0]};
const VISITORS_PER_PERSON=40; // ingressi/h gestibili da un addetto (parametro sintetico)
const MIN_PRESIDIO=2;
const BUDGET_DAY={lun:5200,mar:8400,mer:4900,gio:5100,ven:7600,sab:11800,dom:8200};

// ---------- Stato modificabile (con annulla/ripeti) ----------
const listeners=new Set();
let state, undo=[], redo=[];
function initialState(){const plan={};for(const e of EMP){plan[e.id]={};e.w.split(' ').forEach((c,i)=>{const d=DAYS[i].k;
  if(ABS_TYPES[c])plan[e.id][d]={abs:c,slots:[]};else plan[e.id][d]={slots:T[c].map(x=>x.slice())};});}
 return {plan,status:'bozza',solution:null,published:false,version:1};}
state=initialState();
const clone=o=>JSON.parse(JSON.stringify(o));
function emit(){for(const f of listeners)f(state);}
function commit(mut,label){undo.push({s:clone(state),label});if(undo.length>50)undo.shift();redo=[];mut(state);state.version++;
 if(state.status==='validato'||state.status==='pubblicato')state.status='bozza';state.published=false;emit();}
function doUndo(){if(!undo.length)return;redo.push({s:clone(state),label:undo[undo.length-1].label});state=undo.pop().s;emit();}
function doRedo(){if(!redo.length)return;undo.push({s:clone(state),label:redo[redo.length-1].label});state=redo.pop().s;emit();}
function setStatus(s){state.status=s;if(s==='pubblicato')state.published=true;emit();}
function reset(){state=initialState();undo=[];redo=[];emit();}

/** Interpreta "9-13 15-20" / "09:00-13:00" / "ferie" / "riposo". */
function parseCell(txt){const s=String(txt||'').trim().toLowerCase();
 if(!s||s==='r'||s==='riposo'||s==='-')return {slots:[]};
 for(const [k,v] of Object.entries(ABS_TYPES))if(s===k.toLowerCase()||s===v.toLowerCase())return {abs:k,slots:[]};
 const slots=[];for(const part of s.split(/[\s,;/]+/).filter(Boolean)){const m=/^(\d{1,2})(?::?(\d{2}))?-(\d{1,2})(?::?(\d{2}))?$/.exec(part);
  if(!m)return {error:'Formato non valido: «'+part+'». Esempio: 9-13 15-20'};
  const a=+m[1]*60+(+m[2]||0),b=+m[3]*60+(+m[4]||0);if(b<=a||b>1440)return {error:'Fascia non valida: '+part+' (la fine deve seguire l\'inizio)'};
  slots.push([hhmm(a),hhmm(b)]);}
 if(slots.length>4)return {error:'Massimo 4 fasce per giorno'};
 return {slots:slots.sort((x,y)=>toMin(x[0])-toMin(y[0]))};}
function cellText(c){if(!c)return '';if(c.abs)return ABS_TYPES[c.abs];return c.slots.map(([a,b])=>a.replace(':00','')+'–'+b.replace(':00','')).join(' ');}
function setCell(emp,day,txt){const v=parseCell(txt);if(v.error)return v;
 const e=EMP.find(x=>x.id===emp),d=DAYS.find(x=>x.k===day);
 commit(s=>{s.plan[emp][day]=v;},e.name+' '+d.short+': '+(cellText(v)||'Riposo'));return {ok:true};}

// ---------- Calcoli ----------
const slotMin=([a,b])=>Math.max(0,toMin(b)-toMin(a));
const cellHours=c=>c&&!c.abs?c.slots.reduce((t,x)=>t+slotMin(x),0)/60:0;
const absHours=(e,c)=>c&&c.abs?e.contract/5:0; // assenza: valorizzata a 1/5 del contratto settimanale
function person(e){const p=state.plan[e.id];let h=0,a=0,days=0,split=0;
 for(const d of DAYS){const c=p[d.k];h+=cellHours(c);a+=absHours(e,c);if(cellHours(c))days++;if(c&&c.slots.length>1&&toMin(c.slots[1][0])-toMin(c.slots[0][1])>60)split++;}
 const due=e.contract-a;return {planned:h,abs:a,due,delta:h-due,days,split,fte:e.contract/STORE.ftHours};}
function hoursOf(d){const o=toMin(d.open),c=toMin(d.close),out=[];for(let m=o;m<c;m+=60)out.push(m);return out;}
const presentAt=(c,m)=>c&&!c.abs&&c.slots.some(([a,b])=>toMin(a)<=m&&toMin(b)>=m+60);
function coverage(d){const p=state.plan;const avail=EMP.filter(e=>!p[e.id][d.k].abs).length;
 return hoursOf(d).map((m,i)=>{const present=EMP.filter(e=>presentAt(p[e.id][d.k],m));
  const traffic=(TRAFFIC[d.k]||[])[i+(toMin(d.open)-540)/60]||0;
  const theoretical=Math.max(MIN_PRESIDIO,Math.ceil(traffic/VISITORS_PER_PERSON));
  const estimated=Math.min(theoretical,avail); // non può superare le persone disponibili
  const depts=Object.fromEntries(DEPTS.map(x=>[x.id,present.filter(e=>e.dept===x.id).length]));
  return {m,label:hhmm(m),traffic,theoretical,estimated,planned:present.length,max:avail,present,depts,
   gap:Math.max(0,theoretical-present.length),shortage:Math.max(0,theoretical-avail)};});}
function totals(){let planned=0,due=0,abs=0,over=0,under=0;for(const e of EMP){const r=person(e);planned+=r.planned;due+=r.due;abs+=r.abs;if(r.delta>0)over+=r.delta;else under-=r.delta;}
 const contract=EMP.reduce((t,e)=>t+e.contract,0);const revenue=Object.values(BUDGET_DAY).reduce((a,b)=>a+b,0);
 const budgetHours=revenue/STORE.prodTarget;let slots=0,ok=0,gaps=0;for(const d of DAYS)for(const c of coverage(d)){slots++;if(c.planned>=c.theoretical)ok++;else gaps+=c.theoretical-c.planned;}
 return {headcount:EMP.length,fte:contract/STORE.ftHours,contract,available:contract-abs,planned,due,abs,over,under,revenue,budgetHours,
  prodPlanned:planned?revenue/planned:0,coveragePct:slots?ok/slots*100:0,gapHours:gaps,absentPeople:EMP.filter(e=>DAYS.some(d=>state.plan[e.id][d.k].abs)).length};}
/** Criticità con collegamento diretto alla funzione che le risolve. */
function issues(){const out=[];
 for(const d of DAYS){const cov=coverage(d);let run=null;
  const flush=()=>{if(run){out.push({sev:run.max>=2?'alta':'media',area:'Presidio',text:d.short+' '+run.from+'–'+hhmm(toMin(run.to)+60)+': presidio '+run.p+'/'+run.t+' (mancano '+run.max+')',go:{screen:'pianificazione',day:d.k,hour:run.from}});run=null;}};
  for(const c of cov){if(c.gap>0){if(!run)run={from:c.label,to:c.label,p:c.planned,t:c.theoretical,max:c.gap};else{run.to=c.label;run.max=Math.max(run.max,c.gap);}}else flush();}flush();
  const first=cov[0],last=cov[cov.length-1];
  if(first&&!first.present.some(e=>EMP.find(x=>x.id===e.id).skills.includes('APE')))out.push({sev:'alta',area:'Apertura',text:d.short+' '+d.open+': nessuna persona abilitata all\'apertura',go:{screen:'pianificazione',day:d.k,hour:first.label}});
  if(last&&!last.present.some(e=>e.skills.includes('CHI')))out.push({sev:'alta',area:'Chiusura',text:d.short+' '+d.close+': nessuna persona abilitata alla chiusura',go:{screen:'pianificazione',day:d.k,hour:last.label}});
  if(cov.some(c=>!c.present.some(e=>e.skills.includes('CAS')||e.dept==='CAS')))out.push({sev:'media',area:'Reparti',text:d.short+': fasce senza Cassa coperta',go:{screen:'pianificazione',day:d.k}});}
 for(const e of EMP){const r=person(e);if(Math.abs(r.delta)>=0.5)out.push({sev:Math.abs(r.delta)>=4?'media':'bassa',area:r.delta>0?'Straordinario':'Ore mancanti',
  text:e.name+': '+fmt(r.planned,1)+' h su '+fmt(r.due,1)+' dovute ('+sign(r.delta,1)+' h)',go:{screen:'pianificazione',emp:e.id}});}
 const rank={alta:0,media:1,bassa:2};return out.sort((a,b)=>rank[a.sev]-rank[b.sev]);}
function nextAction(){const st=state.status,iss=issues();
 if(!state.solution&&st==='bozza')return {text:'Genera gli orari su Colab',screen:'generazione'};
 if(iss.some(i=>i.sev==='alta'))return {text:'Risolvi '+iss.filter(i=>i.sev==='alta').length+' criticità bloccanti',screen:'pianificazione'};
 if(st!=='validato'&&st!=='pubblicato')return {text:'Controlla e valida la settimana',screen:'controllo'};
 if(st==='validato')return {text:'Pubblica e esporta per Zucchetti',screen:'controllo'};
 return {text:'Settimana pubblicata: prepara la successiva',screen:'pianificazione'};}
function checks(){const iss=issues(),t=totals();return [
 {id:'ore',label:'Ore riga = somma delle fasce (fasce valide)',ok:true},
 {id:'cont',label:'Ore pianificate vs dovute',ok:Math.abs(t.planned-t.due)<1,warn:true,detail:fmt(t.planned,1)+' / '+fmt(t.due,1)+' h'},
 {id:'ape',label:'Aperture e chiusure presidiate',ok:!iss.some(i=>i.area==='Apertura'||i.area==='Chiusura'),detail:iss.filter(i=>i.area==='Apertura'||i.area==='Chiusura').length+' casi'},
 {id:'pre',label:'Presidio minimo in ogni fascia',ok:!iss.some(i=>i.area==='Presidio'&&i.sev==='alta'),warn:true,detail:iss.filter(i=>i.area==='Presidio').length+' fasce'},
 {id:'rep',label:'Cassa coperta in ogni fascia',ok:!iss.some(i=>i.area==='Reparti'),warn:true},
 {id:'ass',label:'Nessun turno su giorni di assenza',ok:true},
 {id:'ver',label:'Versione dati coerente con il calcolo importato',ok:true,detail:'calcolo '+WEEK.id+' · rev. '+state.version}];}

// ---------- Produttività annuale (sintetica) ----------
const MONTHS=['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];
const YEAR=MONTHS.map((m,i)=>{const season=[0.85,0.8,0.95,1,1,0.95,1.1,0.9,0.95,1,1.15,1.45][i];const br=Math.round(178000*season/1000)*1000;
 const done=i<11;const ar=done?Math.round(br*(0.93+((i*37)%13)/100)/100)*100:null;const bh=Math.round(br/STORE.prodTarget);
 const ah=done?Math.round(bh*(0.96+((i*11)%9)/100)):null;const wk=[4.4,4,4.4,4.3,4.4,4.3,4.4,4.4,4.3,4.4,4.3,4.4][i];
 return {m,budgetRev:br,actualRev:ar,budgetHours:bh,actualHours:ah,budgetFte:bh/(STORE.ftHours*wk),actualFte:ah?ah/(STORE.ftHours*wk):null,
  holidayBudget:[40,40,60,80,80,120,220,300,90,60,40,60][i],holidayActual:done?[32,44,52,90,70,130,210,320,85,58,36][i]:null,
  footfall:Math.round(14500*season),source:done?(i<10?'Import Excel 30/11/2026':'Import Excel 30/11/2026 (parziale)'):'Budget annuale'};});

// ---------- Generazione (simulata) ----------
const SOLUTIONS=[{id:'A',label:'Soluzione A',coverage:96.2,gapHours:3,over:2,changes:9,note:'Massima copertura presidi'},
 {id:'B',label:'Soluzione B',coverage:93.8,gapHours:6,over:0,changes:5,note:'Nessuno straordinario, meno cambi'}];
function applySolution(id){commit(s=>{s.solution=id;const p=s.plan;
  if(id==='A'){p.E10.sab={slots:[['14:00','20:00']]};p.E11.dom={slots:[['10:00','16:00']]};p.E06.dom={slots:[['10:00','14:00'],['15:00','19:00']]};p.E06.lun={slots:[]};}
  else{p.E10.sab={slots:[['14:00','20:00']]};p.E09.sab={slots:[['14:00','20:00']]};}},'Importata '+(id==='A'?'Soluzione A':'Soluzione B'));state.status='bozza';emit();}

const api={STORE,WEEK,DAYS,DEPTS,SKILLS,EMP,ABS_TYPES,MONTHS,YEAR,SOLUTIONS,MIN_PRESIDIO,BUDGET_DAY,
 get state(){return state;},get undoLabel(){return undo.length?undo[undo.length-1].label:null;},get redoLabel(){return redo.length?redo[redo.length-1].label:null;},
 on:f=>{listeners.add(f);return ()=>listeners.delete(f);},undo:doUndo,redo:doRedo,setCell,parseCell,cellText,cellHours,setStatus,reset,applySolution,
 person,coverage,totals,issues,nextAction,checks,hoursOf,toMin,hhmm,fmt,eur,sign,
 dept:id=>DEPTS.find(d=>d.id===id),emp:id=>EMP.find(e=>e.id===id),
 esc:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))};
root.Kit=api;
if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
