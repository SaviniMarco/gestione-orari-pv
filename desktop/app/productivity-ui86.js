(function(){
'use strict';
const A=GOPV86, clone=x=>JSON.parse(JSON.stringify(x)), B=()=>A.book(D.produttivita), blank=()=>Object.fromEntries(A.days.map(g=>[g,{}]));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>x==null||!Number.isFinite(x)?'—':x.toLocaleString('it-IT',{maximumFractionDigits:2,useGrouping:"always"});
const month=n=>new Date(Date.UTC(2026,n-1,2)).toLocaleString('it-IT',{month:'long',timeZone:'UTC'});
const pv=()=>String(D.codice_negozio||'').trim();
const calendarMode=()=>B().calendarMode??'iso';
const year=()=>A.year(D.week_start,calendarMode())??Number(new Date().toLocaleDateString('it',{year:'numeric',timeZone:'Europe/Rome'}));
const selectedYear=()=>Number(document.getElementById('p86-year')?.value)||year();
const archived=s=>D.week_archive?.[s], approved=s=>['validata','pubblicata'].includes(D.week_status_by_week?.[s]||archived(s)?.status);
const status=(s,bad=false)=>{msg=s;const el=document.getElementById('p86-msg');if(el){el.textContent=s;el.dataset.error=String(bad);}else if(bad)alert(s);};
const isReady=()=>!window.GOPVDesktop||window.__GOPV_READY__===true;
function normalOpen(g){
 // Fase 7: orario del negozio da fonte unica (opening90.js); le eccezioni per data sono gli eventi (open()).
 // v330: con il calendario annuale l'orario della settimana viene dal periodo/festività (eventi del giorno in open()).
 const o=window.GOPVCal?GOPVOpening.base({scheduler_cfg:GOPVCal.patchConfig(D,D.scheduler_cfg||{})},g):GOPVOpening.base(D,g);if(!o)return null;const a=A.time(o.a),b=A.time(o.b);return a<b?[a,b]:null;
}
function eventFor(g){
 const s=D.week_start;if(!A.validDate(s))return null;
 const d=A.day(s,A.days.indexOf(g));
 return B().overrides[s]?.events?.[g]??A.event(B(),d);
}
function open(g){
 const key='opening86|'+g;
 if(_prod85Scope?.has(key))return _prod85Scope.get(key);
 const e=eventFor(g),o=e?.type==='Chiusura'?null:e?.from&&e?.to&&A.time(e.from)<A.time(e.to)?[A.time(e.from),A.time(e.to)]:normalOpen(g);
 _prod85Scope?.set(key,o);return o;
}

function openingEvent(g){return eventFor(g);}
function planned(s=D.week_start){
 if(!A.validDate(s))return null;
 if(s!==D.week_start&&archived(s)?.plan86)return archived(s).plan86;
 const rows=s===D.week_start?D.entries:archived(s)?.entries;
 if(!rows)return null;
 const used=Object.values(rows).flat().filter(r=>r?.dipendente&&(r.e1||r.u1||r.causale||r.turno));if(!used.length)return null;
 let h=0,v=0,o=0;const staff=new Map();
 for(const r of used){
  if(s===D.week_start){
   if(tipoOre(r)==='ferie'){v+=oreGG(r);continue;}
   const q=oreEff(r);h+=q;if(q>0)staff.set(r.dipendente,(staff.get(r.dipendente)||0)+q);
  }else if(!r.causale&&!isCausaleWeek(r.turno)){
   const q=[1,2,3,4].reduce((z,i)=>{const a=A.time(r['e'+i]),b=A.time(r['u'+i]);return z+(b>a?(b-a)/60:0);},0);
   h+=q;if(q>0)staff.set(r.dipendente,(staff.get(r.dipendente)||0)+q);
  }
 }
 if(s===D.week_start)for(const [n,q] of staff)o+=Math.max(0,q-(Number(D.turni_db?.[n]?.fte)||0));
 return {hours:h,fte:h/A.fullTimeHours(),vacation:s===D.week_start?v:null,overtime:s===D.week_start?o:null};
}
function legacy(s){
 const old=s===D.week_start?D.produttivita:archived(s)?.productivity85||archived(s)?.prod_snapshot||D.produttivita.weekly_history?.[s];
 if(!old)return null;
 const sales=(old.giorni||[]).reduce((a,d)=>a+(Number(d.ricavi_bdg)||0),0);
 if(![old.fte_bdg,old.ferie_ore_sett,old.strao_bdg,sales].some(x=>Number(x)>0)&&!old._prod85SalesEntered)return null;
 return {fte:Number(old.fte_bdg??0),vacation:Number(old.ferie_ore_sett??0),sales:(old._prod85SalesEntered||sales!==0)?sales:null,overtime:Number(old.strao_bdg??0)};
}
function records(y){const a=B();return A.weeks(y,calendarMode()).map(w=>{const r=A.week(a,w.start);return {...w,budget:r.budget||legacy(w.start),actual:r.actual,plan:planned(w.start)};});}
function projectBudget(){
 const s=D.week_start;if(!A.validDate(s))return;
 const pr=D.produttivita,a=B(),r=A.week(a,s), b=r.budget, local=a.overrides[s];
 if(b||local?.budgetBase){
  const copyKeys=['fte_bdg','ferie_ore_sett','strao_bdg'], prev=(a.overrides[s]??={}).budgetBase??=Object.fromEntries([...copyKeys.map(k=>[k,pr[k]??0]),['ricavi',(pr.giorni||[]).map(g=>g.ricavi_bdg||0)],['salesEntered',!!pr._prod85SalesEntered]]);
  for(const [k,f] of [['fte_bdg','fte'],['ferie_ore_sett','vacation'],['strao_bdg','overtime']])pr[k]=b?.[f]??prev[k];
  if(b?.sales!=null){
   // UX-A 3.1 (15/12): precedenza 1) budget del giorno nel calendario (inserito o importato), 2) solo il RESIDUO del budget
   // della settimana si distribuisce sui giorni senza budget proprio (pesi ingressi, poi ore di apertura). Prima il budget della
   // settimana veniva ridistribuito su tutti i giorni e cancellava quello del giorno (Excel: 20.822 € → 24.073 €).
   const dates=A.days.map((_,i)=>A.day(s,i)),own=dates.map(d=>window.GOPVCal?.budgetOf?.(D,d)??null);
   const fixed=own.reduce((n,x)=>n+(x??0),0),free=A.days.map((g,i)=>own[i]==null&&!!open(g)),rest=b.sales-fixed;
   const weights=A.days.map((g,i)=>free[i]?Object.values(pr.curva_ingressi?.[g]||{}).reduce((n,x)=>n+(Number(x)||0),0):0);
   let count=weights.reduce((a,x)=>a+x,0);
   if(!count){A.days.forEach((g,i)=>{const x=free[i]&&open(g);weights[i]=x?x[1]-x[0]:0;});count=weights.reduce((a,x)=>a+x,0);}
   pr.giorni?.forEach((g,i)=>{g.ricavi_bdg=own[i]!=null?own[i]:(count&&rest>0?rest*weights[i]/count:0);});pr._prod85SalesEntered=true;
   // incoerenza segnalata, mai corretta in silenzio: giorni oltre la settimana, oppure tutti i giorni dati e somma diversa
   const allOwn=own.some(x=>x!=null)&&!free.some(Boolean),diff=Math.round((fixed-b.sales)*100)/100;
   pr._budget_incoerenza_v101=own.some(x=>x!=null)&&(diff>0.005||(allOwn&&Math.abs(diff)>0.005))?{week:s,settimana:b.sales,giorni:fixed,diff}:null;
  }else if(!b){pr.giorni?.forEach((g,i)=>{g.ricavi_bdg=prev.ricavi[i]??0;});pr._prod85SalesEntered=prev.salesEntered;delete local.budgetBase;}
 }
}

function applyWeek({legacyTraffic=false}={}){
 const s=D.week_start;if(!A.validDate(s))return;
 const a=B(),pr=D.produttivita, k=a.overrides[s], curve=blank();
 if(legacyTraffic&&pr._projection86Week!==s&&!k?.ingress&&Object.values(pr.curva_ingressi||{}).some(g=>Object.keys(g||{}).length)){
  const rec=a.overrides[s]??={};rec.ingress=clone(pr.curva_ingressi);
 }
 const custom=a.overrides[s]?.ingress||{};
 A.days.forEach((g,i)=>{
  const o=open(g);if(!o)return;
  const d=A.day(s,i), local=custom[g]||{}, e=eventFor(g), hf=key=>A.hourFactor?A.hourFactor(e,key):1+(e?.pct??0)/100;
  for(let h=Math.floor(o[0]/60);h<Math.ceil(o[1]/60);h++){
   const key=A.clock(h*60), from=Math.max(o[0],h*60), to=Math.min(o[1],(h+1)*60);
   if(Object.hasOwn(local,key))curve[g][key]=local[key];
   else{
    const x=A.profile(a,d,g,from,to);if(x){
     const civil=A.event(a,d), cf=1+(civil?.pct??0)/100;
     if(e===civil)curve[g][key]=x.value;
     else if(cf!==0)curve[g][key]=x.value/(A.hourFactor?A.hourFactor(civil,key):cf)*hf(key);
     else {
      const t=A.get(a,+d.slice(0,4)).traffic[+d.slice(5,7)+'|'+key+'|'+g];
      if(t)curve[g][key]=t.value*Math.max(0,Math.min(to,t.to)-Math.max(from,t.from))/(t.to-t.from)*hf(key);
     }
    }
   }
  }
  for(const [key,value] of Object.entries(local))if(!Object.hasOwn(curve[g],key))curve[g][key]=value;
 });
 pr.curva_ingressi=curve;pr._projection86Week=s;projectBudget();
}
function saveTraffic(changes){
 const s=D.week_start;if(!A.validDate(s))return;
 const x=(B().overrides[s]??={}).ingress??={};
 for(const {g,h,v} of changes)(x[g]??={})[h]=v;
 projectBudget();
}
function legacyEdit(key,v){
 const mapped={fte_bdg:'fte',ferie_ore_sett:'vacation',strao_bdg:'overtime',ricavi_bdg:'sales'}[key];
 if(!mapped||!A.validDate(D.week_start))return;
 const s=D.week_start,a=B(),y=A.year(s,calendarMode());
 const old=A.week(a,s);
 if(!old.budget&&key==='ricavi_bdg')return;
 if(key==='ricavi_bdg')v=(D.produttivita.giorni||[]).reduce((n,d)=>n+(Number(d.ricavi_bdg)||0),0);
 const path=['weeks',s,'budget',mapped],prev=A.pathVal(A.get(a,y),path);
 if(prev!==v)A.apply(a,y,[{path,old:prev,value:v}],'Manuale · griglia');
}
function restoreProfile(){
 const s=D.week_start;if(!A.validDate(s))return;
 if(!GOPVDialog.gate('Tornare agli ingressi del profilo mensile?\n\nSi perdono solo gli ingressi scritti a mano in questa settimana.',{ok:'Torna al profilo',danger:true},restoreProfile))return;
 const o=B().overrides[s];if(o)delete o.ingress;
 applyWeek();setMod();_prod85RefreshNow();status('Profilo mensile ripristinato. Gli eventi per data restano attivi.');
}
function manual(el,commit=false){
 const s=D.week_start;if(!A.validDate(s)||el.dataset.week!==s||!isReady())return;
 const [sect,key]=el.dataset.weekField.split('.');
 const v=A.numeric(el.value,key==='sales'?'itMoney':'decimal');
 if(v===null){el.removeAttribute('aria-invalid');return;}
 if(!Number.isFinite(v)||v<0&&key!=='sales'||Math.abs(v)>1e12){el.setAttribute('aria-invalid','true');status('Numero non valido o ambiguo. Per i ricavi usa per esempio 1.234,56 o 1234,56.',true);return;}
 el.removeAttribute('aria-invalid');
 const a=B(),y=A.year(s,calendarMode()),path=['weeks',s,sect,key],old=A.pathVal(A.get(a,y),path);
 if(old===v)return;
 if(A.plausible(key,v,_maxTestePresidioAttive())){if(!commit){status('Valore fuori scala: confermalo uscendo dal campo.',true);return;}const scritto=el.value;if(!GOPVDialog.gate('Confermi il valore '+fmt(v)+'?\n\nÈ fuori scala rispetto ai valori normali di questo campo.',{ok:'Conferma il valore',no:'Rimetti quello di prima'},()=>{el.value=scritto;manual(el,true);},()=>{el.value=GOPV85.format(old,0);}))return;}
 A.apply(a,y,[{path,old,value:v}],sect==='actual'?'Manuale · ufficiale':'Manuale');
 projectBudget();setMod();
}
// UX-02: budget della settimana (libro annuale) scritto dal Calendario annuale, per qualsiasi settimana. Stesse regole di manual().
function setWeekBudget(s,key,raw,confirmFn){if(!A.validDate(s))throw new Error('Settimana non valida.');if(!A.fields.budget.includes(key))throw new Error('Campo non valido: '+key);
 const v=String(raw??'').trim()===''?null:A.numeric(String(raw),key==='sales'?'itMoney':'decimal');
 const a=B(),y=A.year(s,calendarMode()),path=['weeks',s,'budget',key],old=A.pathVal(A.get(a,y),path);
 if(v===null)return old??null;// come manual(): campo vuoto = nessuna modifica
 if(!Number.isFinite(v)||v<0||Math.abs(v)>1e12)throw new Error(`${A.names[key]}: numero non valido. Per i ricavi scrivi per esempio 25.000 o 25000.`);
 if(old===v)return v;
 if(A.plausible(key,v,typeof _maxTestePresidioAttive==='function'?_maxTestePresidioAttive():0)&&!(confirmFn||(m=>GOPVDialog.gate(m,{ok:'Conferma il valore',no:'Correggo'},()=>{setWeekBudget(s,key,raw);setMod();})))(`Confermi ${A.names[key]} ${fmt(v)}?\n\nÈ fuori scala rispetto ai valori normali di questo campo.`))return old;
 A.apply(a,y,[{path,old,value:v}],'Manuale · calendario');if(s===D.week_start)projectBudget();return v;}
function editEvent(g){
 if(!isReady()||!A.validDate(D.week_start))return;
 const s=D.week_start,d=A.day(s,A.days.indexOf(g)),store=B(),y=+d.slice(0,4),path=['events',d],old=A.pathVal(A.get(store,y),path),e=old||{};
 const box=document.createElement('dialog');box.className='p86-dialog';box.innerHTML=`<form method="dialog"><h3>Evento · ${esc(d)}</h3><div class="p86-fields"><label>Tipo<select name="tipo">${A.eventTypes.map(t=>`<option${t===e.type?' selected':''}>${esc(t)}</option>`).join('')}</select></label><label>Variazione ingressi %<input name="pct" inputmode="decimal" value="${esc(fmt(e.pct??0))}"></label><label>Apertura<input type="time" name="from" value="${esc(e.from||'')}"></label><label>Chiusura<input type="text" placeholder="HH:MM o 24:00" maxlength="5" name="to" value="${esc(e.to||'')}"></label><label>Nota<input name="note" maxlength="250" value="${esc(e.note||'')}"></label></div><p role="status" class="p86-error"></p><div class="p86-actions"><button value="cancel">Annulla</button><button type="button" data-remove${old?'':' disabled'}>Elimina evento</button><button type="button" data-apply>Salva evento</button></div></form>`;
 const close=()=>{box.close();box.remove();};box.addEventListener('close',()=>box.remove(),{once:true});document.body.append(box);box.showModal();
 function save(remove){
  if(B()!==store||D.week_start!==s){close();return;}
  const f=new FormData(box.querySelector('form')),pct=A.numeric(f.get('pct')),from=f.get('from'),to=f.get('to'),type=f.get('tipo');
  if(!remove&&(!Number.isFinite(pct)||pct< -100||pct>10000||((from||to||type==='Apertura straordinaria')&&!(A.time(from)<A.time(to))))){box.querySelector('.p86-error').textContent='Controlla percentuale e orari (apertura prima della chiusura).';return;}
  if(approved(A.monday(d))&&(type==='Chiusura'||old?.type==='Chiusura'||from||to||old?.from||old?.to)){box.querySelector('.p86-error').textContent='La settimana è definitiva. Riportala in bozza prima di cambiare l’apertura.';return;}
  if(remove&&!GOPVDialog.gate('Eliminare l’evento del '+d.split('-').reverse().join('/')+'?',{ok:'Elimina',danger:true},()=>save(true)))return;
  A.apply(store,y,[{path,old,value:remove?null:{type,pct,from,to,note:f.get('note')}}],'Evento · manuale');
  if(store.overrides[s]?.events)delete store.overrides[s].events[g];
  close();applyWeek();setMod();_prod85RefreshNow();
 }
 box.querySelector('[data-apply]').onclick=()=>save(false);box.querySelector('[data-remove]').onclick=()=>save(true);
}
const openingSignature=()=>JSON.stringify(A.days.map(g=>normalOpen(g,true)));
function dataTables(y,filled=true,summaryOnly=false){
 const a=B(), yr=A.get(a,y), weeks=records(y), cal=['WK','Lunedì','Domenica','Mese commerciale'];
 const cols=sect=>[...cal,...A.fields[sect].map(k=>A.names[k])];
 const val=(w,sect)=>[w.n,w.start,w.end,w.month,...A.fields[sect].map(k=>filled?(w[sect]?.[k]??null):null)];
 const totalsRow=(name,rr)=>{const t=A.totals(rr),b=t.budget,x=t.actual,p=t.plan;return [name,b.sales,x.sales,b.fte,p.fte,x.fte,b.vacation,p.vacation,x.vacation,b.hours,p.hours,x.hours,b.overtime,p.overtime,x.overtime,b.productivity,x.productivity,t.comparison.delta,t.comparison.pct,t.comparison.count,x.matched,t.comparison.through,t.comparison.missing.join(', ')];};
 const rows=[['Periodo','Ricavi BDG','Ricavi ufficiali','FTE BDG','FTE pianif.','FTE ufficiali','Ferie BDG h','Ferie pianif. h','Ferie ufficiali h','Ore BDG','Ore pianif.','Ore ufficiali','Straord. BDG','Straord. pianif.','Straord. ufficiali','Prod. BDG €/h','Prod. ufficiale €/h','Delta ricavi €','Delta ricavi %','WK confrontabili ricavi','WK con ricavi e ore ufficiali','Ricavi confrontabili fino alla WK','WK mancanti entro ultimo consuntivo'],totalsRow('Progressivo disponibile',weeks),...Array.from({length:12},(_,i)=>totalsRow(month(i+1),weeks.filter(w=>w.month===i+1))),...weeks.map(w=>totalsRow('WK '+w.n+' · '+w.start,[w]))];
 if(summaryOnly)return {Riepilogo:rows};
 const hours=new Set();
 for(const g of A.days){const o=normalOpen(g,true);if(o)for(let h=Math.floor(o[0]/60);h<Math.ceil(o[1]/60);h++)hours.add(h);}
 if(filled)for(const k of Object.keys(yr.traffic))hours.add(Math.floor(A.time(k.split('|')[1])/60));
 const ingress=[A.extraHeaders.Ingressi];
 for(let m=1;m<=12;m++)for(const h of [...hours].sort((a,b)=>a-b)){
  const key=A.clock(h*60), inputs=A.days.map(g=>filled?yr.traffic[m+'|'+key+'|'+g]:null);
  const bounds=A.days.flatMap((g,i)=>{const x=inputs[i],o=normalOpen(g,true);return x?[x.from,x.to]:o&&Math.max(o[0],h*60)<Math.min(o[1],h*60+60)?[Math.max(o[0],h*60),Math.min(o[1],h*60+60)]:[null,null];});
  ingress.push([m,key,...inputs.map(x=>x?.value??null),...bounds]);
 }
 const ev=[A.extraHeaders.Eventi];
 if(filled)for(const [d,x] of Object.entries(yr.events).sort())ev.push([d,x.type,x.pct,x.from,x.to,x.note,A.fasceText?A.fasceText(x.fasce):'']);
 for(let i=0;i<12;i++)ev.push(Array(6).fill(null));
 return {Modello:[['GOPV86-PROD-1','Produttività annuale'],['Anno commerciale',y],['Codice PV',pv()],['Denominazione',D.nome_pv||''],['Formato valori testuali','auto'],['Orari del modello',openingSignature()],['Regola anno commerciale',calendarMode()]],Istruzioni:[['Compilazione modello Gestione Orari PV'],['Esempio Budget: FTE 8,60 · ferie 1,25 h · ricavi 12.345,67 € · straordinari 0,50 h.'],['Riempi le celle azzurre e conserva intestazioni, settimane e date. Incolla valori, senza formule.'],['Vuoto = non aggiornare. Zero = valore esplicito. Usa celle numeriche o scrivi 1.234,56 / 1,234.56.'],['In caso di importi ambigui (1.234), imposta Modello!B5 a it o en, oppure usa una cella numerica.'],['Consuntivo contiene solo dati ufficiali. Le ore pianificate non sono ore effettive.'],['Settimana: lunedì–domenica. Regola: '+(calendarMode()==='march'?'primo lunedì di marzo':'ISO')+'. Il mese associato è quello del giovedì.'],['Ingressi ed eventi: mese civile dell’anno '+y+'. Per gennaio/febbraio successivi, usa il modello dell’anno civile successivo. Le colonne nascoste conservano la durata originale.'],['Eventi ammessi: '+A.eventTypes.join(', ')+'. Per nuove righe lascia le date in formato testo.'],['Variazione per fascia (facoltativa): «17:00 +50; 18:00 +80» = ingressi in più solo in quelle fasce; nella fascia sostituisce la Variazione % del giorno.']],Budget:[cols('budget'),...weeks.map(w=>val(w,'budget'))],Consuntivo:[cols('actual'),...weeks.map(w=>val(w,'actual'))],Ingressi:ingress,Eventi:ev,...(filled?{Riepilogo:rows}:{})};
}
async function download(filled,summary=false){
 const y=selectedYear();if(!pv()){status('Configura il codice del negozio prima di usare Excel.',true);return;}
 status('Preparazione del file Excel…');
 try{
  const tables=dataTables(y,true,summary);if(!filled&&!summary)delete tables.Riepilogo;
  const blob=await GOPVXlsx86.write(tables);
  const link=document.createElement('a');link.download='Produttivita_'+pv().replace(/[^\w-]/g,'_')+'_'+y+(summary?'_Riepilogo':filled?'_Memorizzati':'_Modello')+'.xlsx';link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000);status('File Excel pronto.');
 }catch(e){status(e.message,true);}
}
async function importFile(el){
 const file=el.files?.[0];el.value='';if(!file||!isReady())return;
 const y=selectedYear(),code=pv(),s=D.week_start,initial=D,store=B();
 if(!code){status('Configura il codice del negozio prima di importare.',true);return;}
 status('Controllo del file Excel…');
 try{
  const tables=await GOPVXlsx86.read(await file.arrayBuffer());
  if(D!==initial||D.week_start!==s||pv()!==code||selectedYear()!==y||B()!==store)throw Error('Contesto cambiato: seleziona di nuovo il file.');
  const changes=A.changeSet(tables,store,y,code,g=>normalOpen(g,true));
  if(!changes.length){status('Nessuna variazione da importare.');return;}
  if(changes.some(c=>c.path[0]==='events'&&approved(A.monday(c.path[1]))&&[c.old,c.value].some(e=>e?.type==='Chiusura'||e?.from||e?.to)))throw Error('Il file modifica aperture o chiusure di settimane definitive. Riporta prima la settimana in bozza.');
  const manualOver=changes.filter(c=>A.pathVal(A.get(store,y),A.sourcePath(c.path))?.source.startsWith('Manuale')).length;
  const questionable=changes.filter(c=>typeof c.value==='number'&&A.plausible(c.path.at(-1),c.value,_maxTestePresidioAttive())).length;
  const mismatched=!!tables.Modello?.[5]?.[1]&&tables.Modello[5][1]!==openingSignature();
  const box=document.createElement('dialog');box.className='p86-dialog';
  const display=x=>x===undefined?'—':typeof x==='number'?fmt(x):typeof x==='object'?x.value!=null?fmt(x.value):[x.type,x.pct!=null?fmt(x.pct)+'%':'',x.from&&x.to?x.from+'–'+x.to:'',x.fasce&&A.fasceText?'fasce '+A.fasceText(x.fasce):'',x.note].filter(Boolean).join(' · '):x;
  box.innerHTML=`<form method="dialog"><h3>Anteprima Excel · ${y}</h3><p>${changes.length} variazioni, ${changes.filter(c=>c.old!==undefined).length} sostituzioni. Le celle vuote non cancellano i dati.</p>${mismatched?'<p class="p86-warn">Gli orari del negozio sono cambiati dal download. Le medie manterranno la durata del modello.</p>':''}${manualOver||questionable?`<label class="p86-warn"><input type="checkbox" data-risk> Confermo: ${manualOver} valori manuali da sovrascrivere, ${questionable} valori fuori scala.</label>`:''}<div class="p86-scroll p86-preview"><table><thead><tr><th>Dato</th><th>Prima</th><th>Dopo</th></tr></thead><tbody>${changes.map(c=>`<tr><td>${esc(c.path.join(' · '))}</td><td>${esc(display(c.old))}</td><td>${esc(display(c.value))}</td></tr>`).join('')}</tbody></table></div><div class="p86-actions"><button value="cancel">Annulla</button><button type="button" data-commit>Conferma importazione</button></div><p role="status"></p></form>`;
  box.addEventListener('close',()=>box.remove(),{once:true});document.body.append(box);box.showModal();
  box.querySelector('[data-commit]').onclick=async ev=>{
   const button=ev.currentTarget, message=box.querySelector('[role=status]');button.disabled=true;
   if(box.querySelector('[data-risk]:not(:checked)')){button.disabled=false;message.textContent='Conferma i valori segnalati prima di applicare.';return;}
   try{
    if(D!==initial||D.week_start!==s||pv()!==code||B()!==store)throw Error('Settimana o negozio cambiati: riapri il file.');
    message.textContent='Salvataggio con backup preventivo…';
    const current=JSON.stringify(D), currentSig=dataSig86(D), desktop=window.GOPVDesktop;
    if(desktop){await desktop.saveState(current,'manual');await desktop.createBackup('prima_import_produttivita',false);}
    if(D!==initial||B()!==store||dataSig86(D)!==currentSig)throw Error('I dati sono cambiati durante il backup. Ripeti l’importazione.');
    const next=clone(store);A.apply(next,y,changes,'Excel · '+file.name,{imported:true});
    const oldCurve=D.produttivita.curva_ingressi, shallow=clone(Object.fromEntries(Object.entries(D.produttivita).filter(([k])=>k!=='annual86')));
    D.produttivita.annual86=next;applyWeek();_prod85Derived();
    try{if(desktop)await desktop.saveState(JSON.stringify(D),'manual');}catch(e){if(D===initial&&D.produttivita.annual86===next){D.produttivita={...shallow,annual86:store,curva_ingressi:oldCurve};_prod85RefreshNow();}throw e;}
    if(D===initial&&D.produttivita.annual86===next){setMod();_prod85RefreshNow();}
    box.close();status('Importate '+changes.length+' variazioni. Backup precedente disponibile.');
   }catch(e){button.disabled=false;message.textContent=e.message;status(e.message,true);}
  };
 }catch(e){status(e.message,true);if(e.importErrors)reportErrors(e.importErrors);}
}
// Confronto dei dati senza le marche di versione (_app_version/_schema_version): i livelli storici le riscrivono da soli
// nei primi secondi dopo l'avvio (branding74 a 7,2 s) e non sono dati del negozio (run-ci 98.6.0, test_browser86).
function dataSig86(x){return JSON.stringify(x,(k,v)=>k==='_app_version'||k==='_schema_version'?undefined:v);}
function reportErrors(errors){
 const groups={};for(const e of errors){const k=e.split(': ').slice(1).join(': ').replace(/:.*/,'')||'Formato';groups[k]=(groups[k]||0)+1;}
 const box=document.createElement('dialog');box.className='p86-dialog';box.innerHTML=`<form method="dialog"><h3>Excel non importato</h3><p>Nessun dato modificato · ${errors.length} errori</p><p>${esc(Object.entries(groups).map(([k,n])=>n+' '+k).join(' · '))}</p><ol class="p86-scroll">${errors.map(e=>'<li>'+esc(e)+'</li>').join('')}</ol><button type="button" data-export>Esporta errori CSV</button><button>Chiudi</button></form>`;
 box.querySelector('[data-export]').onclick=()=>saveFile(new Blob(['\ufeffErrore\r\n',errors.map(e=>'"'+e.replaceAll('"','""')+'"').join('\r\n')],{type:'text/csv'}),'Errori_Produttivita.csv');
 box.addEventListener('close',()=>box.remove(),{once:true});document.body.append(box);box.showModal();
}
function saveFile(blob,name){const l=document.createElement('a');l.href=URL.createObjectURL(blob);l.download=name;l.click();setTimeout(()=>URL.revokeObjectURL(l.href),3000);}
async function undoExcel(){
 if(!isReady())return;const store=B(),state=D;
 if(!store.lastImport||!await GOPVDialog.ask('Annullare l’ultima importazione da Excel?\n\nLe modifiche fatte dopo restano.',{ok:'Annulla l’importazione',no:'Lascia com’è'})||B()!==store||D!==state)return;
 const prev=clone(D.produttivita),next=clone(store);
 try{
  A.undoImport(next);D.produttivita.annual86=next;applyWeek();_prod85Derived();
  try{if(window.GOPVDesktop)await GOPVDesktop.saveState(JSON.stringify(D),'manual');}catch(e){if(D===state&&B()===next)D.produttivita=prev;throw e;}
  if(D===state&&B()===next){setMod();_prod85RefreshNow();status('Ultima importazione annullata.');}
 }catch(e){status(e.message,true);}
}
function theoretical(slots,hrs,min){
 return GOPV85.allocate(slots.map(s=>({...s,cap:Math.max(min,hrs/s.duration)})),hrs,min);
}
// D-22: obiettivi per Colab ogni volta che ci sono ore budget (libro annuale o, per le settimane non ancora nel libro, campi della settimana),
// come nella pagina Produttività: prima, senza libro annuale, Colab riceveva solo i minimi mentre la pagina mostrava gli obiettivi.
// v96 (BUG-100, D-100): obiettivo automatico = presidio stimato sulla disponibilità effettiva (GOPV100Curve), anche senza budget.
// Prima senza ore budget restituiva null e Colab riceveva solo il presidio minimo.
function softTargets(){return window.GOPV100Curve.softTargets();}
function riskSummary(){
 const slots=_prod85Slots(), hrs=calcOreDispoConsuntivo(), min=_prod85Min(),
  bdg=_prod85Allocation(calcOreDispo(),min), est=_prod85Allocation(hrs,min,true);
 const cfg=window.GOPVWeekAudit?.effectiveConfig?GOPVWeekAudit.effectiveConfig(D):(D.scheduler_cfg||{}), minimum=s=>{const raw=cfg.presidio_min_fasce?.[A.days[s.gi]]?.[s.key.slice(4)];return Math.max(0,raw===''||raw==null?Number(cfg.presidio_min_default??min)||0:parseInt(raw,10)||0);};// stessa regola del file per Colab (_schHardMinForExport)
 const hoursMin=slots.reduce((n,s)=>n+minimum(s)*s.duration,0), scarce=slots.filter(s=>minimum(s)>s.cap);
 const keyRisk=A.days.flatMap((g,i)=>{
  const ss=slots.filter(s=>s.gi===i);if(!ss.length)return [];
  const first=ss[0],last=ss.at(-1), checks=[[first,'apertura',cfg.apertura_min_chiavi??1],[last,'chiusura',cfg.chiusura_min_chiavi??1]];
  return checks.flatMap(([slot,k,min])=>{const available=slot.people.filter(n=>!!D.turni_db[n]?.['chiavi_'+k]).length;return available<min?[g+' '+k+' '+available+'/'+min]:[];});
 });
 return {keyRisk,slots,bdg,est,hrs,minimum,scarce,hoursMin,theory:theoretical(slots,calcOreDispo(),min)};
}
/** Fase 7: tabella per fascia, fonte unica per il confronto della Produttività, la vista giorno della pianificazione e i test.
 * Per ogni ora aperta: ingressi, minimo (Regole), obiettivo (= max(minimo, obiettivo Colab presidio_bdg o fabbisogno teorico)),
 * budget (ore budget distribuite con tetto persone), stima (ore stimate con tetto), pianificati (compresenza media), max persone, scarto. */
function slotTable(g='*'){
 // v96: righe dal modello unico GOPV100Curve (obiettivo inviato a Colab, Money Time, stimato, pianificato dalle persone del presidio commerciale).
 const m=window.GOPV100Curve.compute(D),rows=g==='*'?m.rows:m.rows.filter(r=>r.day===g);
 return rows.map(r=>({key:r.key,day:r.day,hour:r.hour,from:r.from,to:r.to,ingress:r.ingress,minimum:r.minimum,goal:r.sent,
  goalSource:r.source==='manuale'?'obiettivo':r.sent>r.minimum?'automatico':'minimo',manual:r.manual,auto:r.auto,stale:r.stale,theory:r.theory,
  budget:r.budget??0,estimate:r.estimate,planned:r.planned,cap:r.cap,gap:r.planned-r.sent,belowMin:r.planned+1e-8<r.minimum,moneyTime:r.moneyTime,mt:r.mt}));
}
function slotsHtml(g){
 const rows=slotTable(g);
 return '<table><thead><tr><th>Fascia</th><th>Ingressi</th><th>Obiettivo</th><th>BDG</th><th>Stima</th><th>Pian.</th><th>Max</th><th>Gap / extra</th></tr></thead><tbody>'+rows.map(r=>
  `<tr class="${r.belowMin?'p86-bad':r.gap<-.01?'p86-short':r.gap>.01?'p86-plus':''}"><td>${r.day} ${r.from}–${r.to} ${r.moneyTime?'<b title="Almeno 80% del picco del filtro">Money Time</b>':''}</td><td>${fmt(r.ingress)}</td><td title="Minimo configurato: ${fmt(r.minimum)}">${fmt(r.goal)}</td><td>${fmt(r.budget)}</td><td>${fmt(r.estimate)}</td><td>${fmt(r.planned)}</td><td>${r.cap}</td><td>${r.gap>0?'+':''}${fmt(r.gap)}${r.goal>r.cap?' · limite '+fmt(r.goal-r.cap):''}</td></tr>`).join('')+'</tbody></table>';
}
function plannedSlot(g,a,b){
 if(b<=a)return 0;
 const rows=(D.entries[g]||[]).filter(r=>r.dipendente&&tipoOre(r)==='effettive'&&_isDipPresidioAttivo(r.dipendente)), byId=new Map();
 for(const r of rows)for(let i=1;i<=4;i++){
  const from=Math.max(a,A.time(r['e'+i])),to=Math.min(b,A.time(r['u'+i]));
  if(to>from){if(!byId.has(r.dipendente))byId.set(r.dipendente,[]);byId.get(r.dipendente).push([from,to]);}
 }
 let sum=0;for(const xs of byId.values()){let last=a;for(const [from,to] of xs.sort((x,y)=>x[0]-y[0])){sum+=Math.max(0,to-Math.max(from,last));last=Math.max(last,to);}}
 return sum/(b-a);
}
function summaryHtml(y,view){
 const rs=records(y), metrics=['sales','fte','vacation','hours','overtime','productivity'];
 const choices=view==='month'?Array.from({length:12},(_,i)=>[month(i+1),rs.filter(r=>r.month===i+1)]):view==='week'?rs.map(w=>['WK '+w.n+' · '+w.start,[w]]):[['Progressivo disponibile',rs]];
 return '<table><thead><tr><th>Periodo / fonte</th><th>Ricavi €</th><th>FTE medio</th><th>Ferie h</th><th>Ore h</th><th>Straord. h</th><th>€/h</th><th>Δ ricavi vs BDG</th></tr></thead><tbody>'+choices.map(([label,rows])=>{const t=A.totals(rows);return [['budget','Budget'],['plan','Pianificato'],['actual','Ufficiale']].map(([k,l],i)=>{const a=t[k], delta=k==='actual'?t.comparison.delta:null;return '<tr><th>'+esc(i===0?label+' · '+l:l)+'</th>'+metrics.map(m=>'<td>'+fmt(a[m])+'</td>').join('')+'<td>'+fmt(delta)+(delta!=null&&t.comparison.pct!=null?' · '+fmt(t.comparison.pct)+'%':'')+(k==='actual'?' · WK ricavi: '+t.comparison.count+'/'+rows.length+'; WK con ricavi e ore: '+a.matched+'; ricavi confrontabili fino alla WK: '+(t.comparison.through??'—')+(t.comparison.missing.length?'; WK mancanti: '+t.comparison.missing.join(', '):''):'')+'</td></tr>';}).join('');}).join('')+'</tbody></table>';
}
let view='ytd',filter='LUN', displayYear=null, msg='';
let activeView87='week';
function section(){const container87=document.getElementById('p-prod');if(container87)container87.dataset.view87=activeView87;
 const a=B(),s=D.week_start,y=year(),w=A.weeks(y,calendarMode()).find(x=>x.start===s), r=A.week(a,s), legacyRow=legacy(s),plan=planned();
 if(displayYear==null||document.getElementById('p86')?.dataset.week!==s)displayYear=y;
 const yearOpt=Array.from(new Set([y-1,y,y+1,displayYear,...Object.keys(a.years).map(Number)])).sort((a,b)=>a-b);
 const db=fmt(_fteConsPresidioAttivo()), hrs=fmt(calcOreDispoConsuntivo());
 const risk=w?riskSummary():null;
 const warnings=risk?[
  risk.scarce.length?`${risk.scarce.length} fasce: minimo configurato oltre il tetto preliminare.`:'',
  risk.keyRisk.length?'Avviso chiavi: '+risk.keyRisk.join(', ')+'.':'',
  risk.hoursMin>risk.hrs+1e-8?`Minimi: ${window.GOPVHours.ore(risk.hoursMin)} h teoriche contro ${window.GOPVHours.ore(risk.hrs)} h stimate.`:'',
  risk.hrs-risk.est.distributed>1e-6?`${window.GOPVHours.ore(risk.hrs-risk.est.distributed)} h stimate non distribuibili con disponibilità e monte ore individuale.`:''
 ].filter(Boolean):[];
 const fields=(sect,vals)=>A.fields[sect].map(k=>{
  const p=r.source?.[sect]?.[k], value=vals?.[k];
  return `<label>${esc(A.names[k])}<input type="text" inputmode="decimal" data-week-field="${sect}.${k}" data-week="${esc(s)}" ${w?'':'disabled'} value="${value==null?'':esc(GOPV85.format(value,0))}" aria-label="${esc((sect==='budget'?'Budget ':'Ufficiale ')+A.names[k])}"><small title="${esc(p?.at||'') }">${esc(p?.source||(value!=null?'Storico v85':'Da compilare'))}</small></label>`;
 }).join('');
 const b=r.budget||legacyRow;
 return `<section class="p86" id="p86" data-week="${esc(s)}">
 <header><div><h2>Produttività · ${w?'WK '+w.n+' / '+y:'seleziona una settimana'}</h2><p>${w?esc(w.start+' – '+w.end+' · '+month(w.month)):'Usa il calendario in alto.'} · ${esc(D.nome_pv||pv()||'Punto vendita')}</p></div><div class="p86-actions" data-area87="archive"><label>Anno Excel <select id="p86-year">${yearOpt.map(n=>`<option${n===displayYear?' selected':''}>${n}</option>`).join('')}</select></label><button onclick="GOPV86UI.download(false)" title="Vecchio modello della sola produttività: per tutto l’anno usa «Excel dell’anno»">Modello solo produttività</button><label class="p86-file">Importa modello produttività<input aria-label="Importa Excel annuale" type="file" accept=".xlsx" onchange="GOPV86UI.importFile(this)"></label><button onclick="GOPV86UI.download(true)">Esporta dati memorizzati</button><button onclick="GOPV86UI.undoExcel()" ${a.lastImport?'':'disabled'}>Annulla ultima importazione</button></div></header>
 <nav class="pv87-nav" aria-label="Viste produttività">${[['week','Settimana'],['traffic','Ingressi e presidio'],['archive','Archivio ed Excel']].map(([key,title])=>`<button type="button" data-view87="${key}" aria-pressed="${(document.getElementById('p-prod')?.dataset.view87||'week')===key}">${title}</button>`).join('')}</nav><p id="p86-msg" role="status">${esc(msg)}</p>
 <div class="p86-grid" data-area87="week">
 <article><h3>Budget</h3><div class="p86-fields">${fields('budget',b)}</div><p>Ore teoriche <strong>${fmt(b?.fte==null?null:b.fte*A.fullTimeHours())}</strong> · Ore nette <strong>${fmt(A.budgetHours(b))}</strong> · Produttività <strong>${fmt(A.ratio(b?.sales,A.budgetHours(b)))} €/h</strong></p></article>
 <article><h3>Pianificazione e stima</h3><p><strong>${db}</strong> FTE da anagrafica · <strong>${hrs} h</strong> disponibili per presidio${r.actual?.fte!=null?' (FTE ufficiali)': ''}</p><p><strong>${window.GOPVHours.ore(plan?.hours)} h</strong> pianificate · <strong>${window.GOPVHours.ore(plan?.vacation)} h</strong> ferie in planning · <strong>${window.GOPVHours.ore(plan?.overtime)} h</strong> straordinario stimato</p><p>FTE da ore pianificate: <strong>${fmt(plan?.fte)}</strong>. La stima non certifica turni fattibili.</p></article>
 <article><h3>Consuntivo ufficiale</h3><div class="p86-fields">${fields('actual',r.actual)}</div><p>Produttività ufficiale <strong>${fmt(A.ratio(r.actual?.sales,r.actual?.hours))} €/h</strong>. Le ore dell’orario non alimentano questo dato.</p></article>
 </div>
 <article data-area87="traffic"><h3>Ingressi ed eventi</h3><p>Profilo per mese civile e giorno. Le modifiche nella griglia si applicano solo a questa settimana.</p><div class="p86-actions"><button ${w?'':'disabled'} onclick="GOPV86UI.restoreProfile()">Ripristina profilo ingressi</button>${w?A.days.map(g=>`<button onclick="GOPV86UI.editEvent('${g}')">${g}${eventFor(g)?' · '+esc(eventFor(g).type||'Evento'):''}</button>`).join(''):''}</div></article>
 <article data-area87="traffic"><h3>Fabbisogno, presidi e scostamenti</h3><button onclick="v68ShowDemand('rules')">Configura il presidio minimo e i reparti</button><p>Obiettivo commerciale, stima preliminare e disponibilità sono distinti. Pianificato = compresenza media nella fascia. Colab verifica i vincoli di turno.</p>${warnings.length?`<p class="p86-warn">${esc(warnings.join(' '))}</p>`:''}
 <details data-p86-details="slots"><summary>Confronta per fascia oraria</summary><label>Giorno <select id="p86-day">${[...A.days,'*'].map(g=>`<option value="${g}"${g===filter?' selected':''}>${g==='*'?'Tutta la settimana':g}</option>`).join('')}</select></label><div class="p86-scroll" id="p86-slots">${document.querySelector('[data-p86-details=slots]')?.open&&w?slotsHtml(filter):''}</div></details></article>
 <article data-area87="archive"><h3>Riepilogo annuale</h3><p>Calendario: <b>${calendarMode()==='march'?'primo lunedì di marzo':'ISO (gennaio)'}</b> <button onclick="GOPV86UI.setCalendar()">Configura calendario commerciale</button>. Confronta le date del modello con il calendario aziendale prima di importare.</p><details data-p86-details="annual"><summary>Settimane, mesi e progressivo</summary><div class="p86-actions"><select aria-label="Periodo riepilogo" id="p86-period"><option value="ytd"${view==='ytd'?' selected':''}>Progressivo disponibile</option><option value="month"${view==='month'?' selected':''}>Mese commerciale</option><option value="week"${view==='week'?' selected':''}>Settimana</option></select><button onclick="GOPV86UI.download(true,true)">Esporta riepilogo Excel</button></div><div class="p86-scroll" id="p86-summary">${document.querySelector('[data-p86-details=annual]')?.open?summaryHtml(displayYear,view):''}</div></details></article>
 </section>`;
}
document.addEventListener('click',e=>{const btn=e.target.closest('button[data-view87]');if(!btn)return;const panel=btn.closest('#p-prod');if(!panel)return;panel.dataset.view87=activeView87=btn.dataset.view87;for(const b of panel.querySelectorAll('button[data-view87]'))b.setAttribute('aria-pressed',String(b===btn));if(btn.dataset.view87==='traffic')requestAnimationFrame(()=>{if(typeof _disegnaGrafico==='function')_disegnaGrafico();});});
document.addEventListener('input',e=>{if(e.target.matches?.('[data-week-field]'))manual(e.target);});
document.addEventListener('focusout',e=>{const el=e.target;if(el.matches?.('[data-week-field]')&&el.getAttribute('aria-invalid')!=='true'){
 manual(el,true);const [sect,key]=el.dataset.weekField.split('.'),v=A.week(B(),D.week_start)[sect]?.[key];if(v!=null)el.value=GOPV85.format(v,0);
}});
document.addEventListener('change',e=>{
 if(e.target.id==='p86-year'){displayYear=+e.target.value;_prod85RefreshNow();}
 if(e.target.id==='p86-day'){filter=e.target.value;document.getElementById('p86-slots').innerHTML=slotsHtml(filter);}
 if(e.target.id==='p86-period'){view=e.target.value;document.getElementById('p86-summary').innerHTML=summaryHtml(selectedYear(),view);}
});
document.addEventListener('toggle',e=>{
 if(!e.target.open)return;
 if(e.target.dataset.p86Details==='slots')document.getElementById('p86-slots').innerHTML=slotsHtml(filter);
 if(e.target.dataset.p86Details==='annual')document.getElementById('p86-summary').innerHTML=summaryHtml(selectedYear(),view);
},true);
function controlData(){
 const checks=[
  ['Negozio e responsabile',!!(pv()&&D.nome_pv&&D.nome_manager),"v68ShowPeople('db')"],
  ['Reparti configurati',(D.gruppi_presidio||[]).length>0,"v68ShowPeople('db')"],
  ['Dipendenti inseriti',Object.keys(D.turni_db||{}).length>0,"v68ShowPeople('db')"],
  ['Calendario: settimana selezionata',A.validDate(D.week_start),"document.getElementById('wkstart').focus()"],
  ['Budget della settimana',A.week(B(),D.week_start).budget?.fte!=null||!!legacy(D.week_start),"v68ShowDemand('prod')"],
  ['Ingressi della settimana',Object.values(D.produttivita.curva_ingressi||{}).some(g=>Object.values(g).some(v=>v!=null)),"v68ShowDemand('prod')"],
  ['Primo orario',!!planned()?.hours,"v68ShowPlanning('LUN')"]
 ];
 const missing=Object.entries(D.turni_db||{}).filter(([,p])=>p.fless===false&&['A','B','C'].some(t=>!Object.values(p.turni?.[t]||{}).some(r=>r.e1&&r.u1)));
 const box=document.createElement('dialog');box.className='p86-dialog';box.innerHTML=`<form method="dialog"><h3>Controllo dati · Primi passi</h3><p>${checks.filter(x=>x[1]).length} di ${checks.length} passaggi completati.</p><ol class="p86-scroll">${checks.map(([l,ok,go])=>`<li>${ok?'Completato':'Da completare'} · ${l} <button type="button" onclick="this.closest('dialog').close();${go}">Apri</button></li>`).join('')}</ol>${missing.length?'<p>Dipendenti fissi senza A/B/C completi: '+missing.map(([n])=>esc(n)).join(', ')+'.</p>':''}<button>Chiudi</button></form>`;
 box.addEventListener('close',()=>box.remove(),{once:true});document.body.append(box);box.showModal();
}
function setCalendar(){
 const a=B();if(Object.values(a.years).some(y=>Object.values(y.weeks||{}).some(r=>Object.keys(r.budget||{}).length||Object.keys(r.actual||{}).length))){
  status('Per tutelare i dati, la regola del calendario non si cambia quando l’archivio contiene Budget o Consuntivo. Usa il backup precedente o contatta chi gestisce i dati.',true);return;
 }
 const box=document.createElement('dialog');box.className='p86-dialog';box.innerHTML='<form method="dialog"><h3>Calendario commerciale</h3><p>Scegli la regola prima di compilare il file. Le date del planning non cambiano.</p><label>Inizio anno <select><option value="iso">ISO (settimana del 4 gennaio)</option><option value="march">Primo lunedì di marzo</option></select></label><div class="p86-actions"><button value="cancel">Annulla</button><button value="apply">Applica</button></div></form>';
 box.querySelector('select').value=calendarMode();box.addEventListener('close',()=>{
  if(box.returnValue==='apply'){const mode=box.querySelector('select').value;if(mode!==calendarMode()){a.calendarMode=mode;displayYear=null;updateWkLbl();setMod();_prod85RefreshNow();}}
  box.remove();
 },{once:true});document.body.append(box);box.showModal();
}
let lastOpening=null;
function syncOpening(){
 if(!A.validDate(D.week_start))return;
 const signature=D.week_start+'|'+JSON.stringify(A.days.map(g=>open(g)));
 if(lastOpening!==null&&lastOpening.split('|')[0]===D.week_start&&lastOpening!==signature)applyWeek();
 lastOpening=signature;
}
// UI 90: la nuova pagina sceglie la vista (archivio) e la conserva ai ridisegni successivi della sezione.
function setView(v){activeView87=['week','traffic','archive'].includes(v)?v:'week';const p=document.getElementById('p-prod');if(p&&p.dataset.view87!==activeView87)p.dataset.view87=activeView87;}
window.GOPV86UI={setWeekBudget,slotTable,riskSummary,setView,setCalendar,syncOpening,section,open,openingEvent,controlData,undoExcel,applyWeek,saveTraffic,legacyEdit,projectBudget,restoreProfile,download,importFile,editEvent,planned, softTargets, plannedSlot, dataTables};
})();
