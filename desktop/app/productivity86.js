(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.GOPV86=api;})(globalThis,function(){
'use strict';
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'], DAY=86400000;
const day=(s,n)=>new Date(Date.parse(s+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const monday=s=>day(s,-((new Date(s+'T00:00:00Z').getUTCDay()+6)%7));
const start=(y,mode='iso')=>{
 if(mode==='march'){const first=y+'-03-01';return day(first,(8-new Date(first+'T00:00:00Z').getUTCDay())%7);}
 return monday(y+'-01-04');
};
function weeks(y,mode='iso'){
 if(!Number.isInteger(y)||y<2000||y>2100||!['iso','march'].includes(mode))throw Error('Anno o regola commerciale non validi.');
 const a=start(y,mode), b=start(y+1,mode),out=[];
 for(let s=a;s<b;s=day(s,7))out.push({n:out.length+1,start:s,end:day(s,6),month:+day(s,3).slice(5,7)});
 return out;
}
function year(s,mode='iso'){
 if(!validDate(s))return null;
 const w=monday(s),y=+day(w,3).slice(0,4);
 return w<start(y,mode)?y-1:w>=start(y+1,mode)?y+1:y;
}

const time=s=>typeof s==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(s)?+s.slice(0,2)*60+ +s.slice(3):NaN;
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
function numeric(raw,kind='decimal',locale='auto'){
 if(raw==null||raw==='')return null;
 if(typeof raw==='number')return Number.isFinite(raw)?raw:NaN;
 let s=String(raw).trim().replace(/[\u00a0\u202f]/g,' ').replace(/^€\s*|\s*€$/g,'');if(!s)return null;// P2-13 (D-348): «€ 2.500» incollato da Excel
 if(s.includes(' ')){if(!/^[+-]?\d{1,3}(?: \d{3})+(?:[,.]\d+)?$/.test(s))return NaN;s=s.replace(/ /g,'');}
 if(locale==='auto'&&['traffic','itMoney','heads'].includes(kind)&&/^[+-]?[1-9]\d{0,2}(?:\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
 const marks=s.match(/[,.]/g)||[];
 if(marks.length){
  const last=marks.at(-1),other=last===','?'.':',',split=s.lastIndexOf(last),whole=s.slice(0,split),frac=s.slice(split+1);
  const grouping=sep=>new RegExp('^[+-]?\\d{1,3}(?:'+(sep==='.'?'\\.':',')+'\\d{3})+$');
  const decimal=locale==='it'?',':locale==='en'?'.':null;
  if(s.includes(other)){if((decimal&&last!==decimal)||!grouping(other).test(whole)||!/^\d+$/.test(frac))return NaN;s=whole.split(other).join('')+'.'+frac;}
  else if(marks.length>1||decimal&&last!==decimal){
   if((decimal&&last===decimal)||(!decimal&&kind!=='money')||!grouping(last).test(s))return NaN;s=s.split(last).join('');
  }else{
   if(!decimal&&kind==='money'&&/^[-+]?\d{1,3}$/.test(whole)&&frac.length===3)return NaN;
   s=whole+'.'+frac;
  }
 }
 return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)&&Number.isFinite(Number(s))?Number(s):NaN;
}
const fields={budget:['fte','vacation','sales','overtime'],actual:['fte','vacation','sales','overtime','hours']};
const names={fte:'FTE',vacation:'Ferie (h)',sales:'Ricavi (€)',overtime:'Straordinari (h)',hours:'Ore effettive (h)'};
const eventTypes=['Festività','Promozione','Saldi','Black Friday','Fuori Tutto','Evento locale','Apertura straordinaria','Chiusura','Variazione traffico'];
const book=pr=>pr.annual86??={version:1,years:{},overrides:{},audit:[]};
const fresh=()=>({weeks:{},traffic:{},events:{}});
const get=(a,y)=>a.years[y]||fresh();
const week=(a,s)=>get(a,year(s,a.calendarMode)).weeks?.[s]||{};
const event=(a,d)=>get(a,+d.slice(0,4)).events?.[d]||null;
const copy=o=>JSON.parse(JSON.stringify(o));
const pathVal=(y,p)=>p.reduce((x,k)=>x?.[k],y);
function put(y,p,v){
 const chain=[y];for(const k of p.slice(0,-1)){const x=chain.at(-1);chain.push(x[k]??={});}
 if(v!==null){chain.at(-1)[p.at(-1)]=v;return;}
 delete chain.at(-1)[p.at(-1)];
 for(let i=chain.length-1;i>1&&!Object.keys(chain[i]).length;i--)delete chain[i-1][p[i-1]];
}
// B6: riferimento unico delle ore settimanali di un FTE (full-time equivalente).
// Default 40 h; configurabile per negozio in D.ore_full_time. Lo storico resta valido: i dati salvati
// sono FTE (budget/consuntivo) e ore (contratti), mai ore derivate da un riferimento diverso.
// Nota terminologica: nell'anagrafica il campo `fte` di un dipendente contiene ORE SETTIMANALI di contratto
// (nome storico mantenuto per compatibilità): usare contractHours() per leggerlo.
const FULL_TIME_DEFAULT=40;
function fullTimeHours(state){const v=Number((state??(typeof D!=='undefined'?D:null))?.ore_full_time);return Number.isFinite(v)&&v>=10&&v<=60?v:FULL_TIME_DEFAULT;}
function contractHours(person){const v=Number(person?.fte??person?.ore_sett??person?.ore_contratto??0);return Number.isFinite(v)&&v>0?v:0;}
function budgetHours(b,ft=fullTimeHours()){return b?.fte==null?null:Math.max(0,b.fte*ft-(b.vacation??0)+(b.overtime??0));}
const ratio=(a,b)=>a!=null&&b>0?a/b:null;
function totals(records){
 const sum=(xs,k)=>{const a=xs.map(x=>x?.[k]).filter(Number.isFinite);return a.length?a.reduce((s,n)=>s+n,0):null;};
 const paired=records.filter(r=>Number.isFinite(r.budget?.sales)&&Number.isFinite(r.actual?.sales));
 const budget=sum(paired.map(r=>r.budget),'sales'),actual=sum(paired.map(r=>r.actual),'sales');
 const delta=paired.length?actual-budget:null;
 const last=records.reduce((n,r,i)=>Number.isFinite(r.actual?.sales)?i:n,-1);
 const missing=records.slice(0,last+1).filter(r=>!paired.includes(r)).map(r=>r.n);
 const firstGap=records.findIndex(r=>!paired.includes(r));
 const through=(firstGap===-1?records.at(-1):records[firstGap-1])?.n??null;
 const out={count:records.length,comparison:{budget,actual,delta,pct:budget>0?100*delta/budget:null,count:paired.length,through,missing}};
 for(const sect of ['budget','actual','plan']){
  const rows=records.map(r=>r[sect]&&({...r[sect],hours:sect==='budget'?budgetHours(r[sect]):r[sect].hours}));
  const n=rows.filter(r=>Number.isFinite(r?.fte)).length;
  const f=sum(rows,'fte'),matches=rows.filter(x=>x?.sales!=null&&x?.hours!=null);
  out[sect]={fte:n?f/n:null,vacation:sum(rows,'vacation'),sales:sum(rows,'sales'),hours:sum(rows,'hours'),overtime:sum(rows,'overtime'),productivity:ratio(sum(matches,'sales'),sum(matches,'hours')),matched:matches.length};
 }
 return out;
}
function fasceText(f){return Object.entries(f||{}).sort().map(([k,v])=>k+' '+(v>0?'+':'')+v).join('; ');}
// Variazione ingressi di un evento per fascia (D-387): la % della fascia, se c'è, sostituisce quella del giorno.
function hourFactor(ev,key){const f=ev?.fasce?.[key];return 1+(Number.isFinite(+f)&&f!==''&&f!=null?+f:(ev?.pct??0))/100;}
// Traffic values describe totals for their original interval; each overlap receives only its share.
function profile(a,date,dow,from,to){
 const month=+date.slice(5,7),y=+date.slice(0,4), t=get(a,y).traffic||{};
 let total=0,covered=0;const ev=event(a,date);
 for(let h=Math.floor(from/60);h<Math.ceil(to/60);h++){
  const x=t[month+'|'+clock(h*60)+'|'+dow];if(!x)continue;
  const overlap=Math.max(0,Math.min(to,x.to)-Math.max(from,x.from));
  total+=overlap*x.value/(x.to-x.from)*hourFactor(ev,clock(h*60));covered+=overlap;
 }
 return covered>0?{value:total,covered}:null;
}
function copyFields(o,selected){
 const v={};for(const k of ['ingress','targets','wfm','settings','events'])if(selected[k]&&o[k]!=null)v[k]=copy(o[k]);return v;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const extraHeaders={Ingressi:['Mese','Fascia',...days,...days.flatMap(g=>[g+' da (min)',g+' a (min)'])],Eventi:['Data AAAA-MM-GG','Tipo','Variazione %','Apertura HH:MM','Chiusura HH:MM','Nota','Variazione per fascia']};
function changeSet(tables,store,y,pv,hours){
 const meta=tables.Modello||[], cal=weeks(y,store.calendarMode), index=new Map(cal.map(w=>[w.start,w]));
 if(meta[0]?.[0]!=='GOPV86-PROD-1'||String(meta[1]?.[1])!==String(y)||String(meta[2]?.[1]??'').trim()!==String(pv).trim())throw Error('Modello, anno o codice negozio non coincidono.');
 if((meta[6]?.[1]??'iso')!==(store.calendarMode??'iso'))throw Error('Il modello usa una regola di calendario commerciale diversa. Scarica un nuovo modello per il calendario selezionato.');
 const locale=String(meta[4]?.[1]??'auto').toLowerCase();
 if(!['auto','it','en'].includes(locale))throw Error('Formato numeri ammesso: auto, it o en.');
 const current=get(store,y), changes=[], seen=new Set(), errors=[];
 const add=(p,v)=>{const old=pathVal(current,p);if(!same(old,v))changes.push({path:p,old,value:v});};
 const check=(key)=>{if(seen.has(key))throw Error('Chiave duplicata: '+key);seen.add(key);};
 const number=(x,field,min=0,max=1e12)=>{const n=numeric(x,field==='sales'?'money':field==='traffic'?'traffic':'decimal',locale);if(n!==null&&(!Number.isFinite(n)||n<min||n>max))throw Error('Valore non valido o ambiguo: '+x);return n;};
 for(const [sheet,sect] of [['Budget','budget'],['Consuntivo','actual']]){
  if(tables[sheet]&&!same(tables[sheet][0],['WK','Lunedì','Domenica','Mese commerciale',...fields[sect].map(k=>names[k])]))throw Error('Intestazioni non compatibili nel foglio '+sheet+'.');
  for(const [i,row] of (tables[sheet]||[]).slice(1).entries())try{
   if(!row.some(x=>x!==''&&x!=null))continue;
   const [n,s,e,m,...values]=row,w=index.get(s);
   if(!w||+n!==w.n||e!==w.end||+m!==w.month)throw Error('Settimana, date o mese non validi.');
   check(sect+'|'+s);
   fields[sect].forEach((f,j)=>{const v=number(values[j],f,f==='sales'?-1e12:0);if(v!==null)add(['weeks',s,sect,f],v);});
  }catch(e){errors.push(sheet+' riga '+(i+2)+': '+e.message);}
 }
 for(let [name,header] of Object.entries(extraHeaders)){
  if(!Object.hasOwn(tables,name))continue;
  const got=tables[name]?.[0]||[];
  // D-387: i file scaricati prima (Eventi senza «Variazione per fascia») restano importabili
  if(name==='Eventi'&&got.length===header.length-1)header=header.slice(0,-1);
  for(let i=0;i<Math.max(header.length,got.length);i++)if(got[i]!==header[i])throw Error(name+' colonna '+(i+1)+': attesa '+(header[i]??'fine intestazione')+'. Scarica un nuovo modello.');
 }
 for(const [i,row] of (tables.Ingressi||[]).slice(1).entries())try{
  if(!row.some(x=>x!==''&&x!=null))continue;
  const [m,h,...values]=row, hh=time(h);
  if(!Number.isInteger(+m)||m<1||m>12||!Number.isInteger(hh)||hh>=1440||hh%60)throw Error('Mese o fascia non validi.');
  check('ingressi|'+m+'|'+h);
  values.slice(0,7).forEach((x,j)=>{const n=number(x,'traffic');if(n===null)return;
   const k=+m+'|'+h+'|'+days[j],existing=current.traffic[k];
   const exportedFrom=Number(row[9+j*2]),exportedTo=Number(row[10+j*2]);
   const proposed=Number.isInteger(exportedFrom)&&Number.isInteger(exportedTo)&&exportedFrom>=hh&&exportedTo<=hh+60&&exportedTo>exportedFrom?[exportedFrom,exportedTo]:null;
   const open=hours(days[j]);const from=proposed?.[0]??Math.max(hh,open?.[0]??1440),to=proposed?.[1]??Math.min(hh+60,open?.[1]??0);
   if(to<=from&&!existing)throw Error('Fascia chiusa per '+days[j]+'.');
   add(['traffic',k],{value:n,from:to>from?from:existing.from,to:to>from?to:existing.to});
  });
 }catch(e){errors.push('Ingressi riga '+(i+2)+': '+e.message);}
 for(const [i,row] of (tables.Eventi||[]).slice(1).entries())try{
  if(!row.some(x=>x!==''&&x!=null))continue;
  const [d,type,pct,from,to,note,perHour]=row;
  // «17:00 +50; 18:00 +80» → {'17:00':50,'18:00':80} (la % della fascia sostituisce quella del giorno)
  let fasce;if(perHour!=null&&String(perHour).trim()!==''){fasce={};for(const part of String(perHour).split(/[;\n]+/).map(x=>x.trim()).filter(Boolean)){
   const m=part.match(/^(\d{1,2})[:.](\d{2})\s*([+-]?\d+(?:[.,]\d+)?)\s*%?$/);if(!m)throw Error('Variazione per fascia: scrivere ad es. «17:00 +50; 18:00 +80».');
   const n=Math.round(Number(m[3].replace(',','.')));if(n<=-100||n>500)throw Error('Variazione per fascia tra −99% e +500%.');if(n)fasce[m[1].padStart(2,'0')+':'+m[2]]=n;}}
  if(!validDate(d)||!d.startsWith(y+'-'))throw Error('Data fuori anno civile.');
  check('evento|'+d);
  if(type&&!eventTypes.includes(type))throw Error('Tipo evento non riconosciuto.');
  const v=number(pct,'decimal',-100,10000), hasTime=!!(from||to);
  if(hasTime&&!(time(from)<time(to)))throw Error('Apertura/chiusura non valide (HH:MM).');
  if(type==='Apertura straordinaria'&&!hasTime&&!current.events[d]?.from)throw Error('Indicare l’orario di apertura straordinaria.');
  const old=current.events[d]||{}, x={...old};
  if(type)x.type=type;if(v!==null)x.pct=v;if(hasTime){x.from=from;x.to=to;}if(note)x.note=String(note).slice(0,250);
  if(fasce){if(Object.keys(fasce).length)x.fasce=fasce;else delete x.fasce;}
  if(Object.keys(x).length)add(['events',d],x);
 }catch(e){errors.push('Eventi riga '+(i+2)+': '+e.message);}
 if(errors.length){const e=Error(errors.slice(0,15).join('\n')+(errors.length>15?'\nAltri errori: '+(errors.length-15):''));e.importErrors=errors;throw e;}
 return changes;
}
const sourcePath=p=>p[0]==='weeks'?['weeks',p[1],'source',p[2],p[3]]:['source',...p];
function apply(store,y,changes,source,{imported=false}={}){
 const old=get(store,y);for(const c of changes)if(!same(pathVal(old,c.path),c.old))throw Error('I dati sono cambiati dopo l’anteprima. Riapri il file.');
 const next=copy(old),at=new Date().toISOString(),id=at+'-'+Math.random().toString(36).slice(2,10);
 for(const c of changes){put(next,c.path,c.value);put(next,sourcePath(c.path),{source,at,id});}
 if(imported)store.lastImport={y,id,source,changes:changes.map(c=>({path:c.path,had:c.old!==undefined,old:c.old??null,oldSource:pathVal(old,sourcePath(c.path))??null,value:c.value}))};
 store.years[y]=next;store.audit.push({year:y,source,at,id,changes:changes.length});if(store.audit.length>200)store.audit.shift();
 return next;
}
function undoImport(store){
 const batch=store.lastImport;if(!batch)throw Error('Nessuna importazione da annullare.');
 const old=get(store,batch.y);
 for(const c of batch.changes)if(!same(pathVal(old,c.path),c.value)||pathVal(old,sourcePath(c.path))?.id!==batch.id)throw Error('Alcuni valori importati sono stati modificati dopo l’importazione. Nessun dato annullato; usa il backup o correggi solo le celle desiderate.');
 const next=copy(old);
 for(const c of batch.changes){put(next,c.path,c.had?c.old:null);put(next,sourcePath(c.path),c.oldSource);}
 store.years[batch.y]=next;delete store.lastImport;
 store.audit.push({year:batch.y,source:'Annullamento · '+batch.source,id:batch.id,at:new Date().toISOString(),changes:batch.changes.length});
 if(store.audit.length>200)store.audit.shift();
 return batch;
}
const plausible=(field,n,headcount)=>field==='fte'&&(n>60||headcount>0&&n>headcount*1.5+2)||field==='hours'&&n>Math.max(168,headcount*60)||field==='sales'&&n<0;
// Fractional flow: one person cannot occupy two slots simultaneously and cannot spend more than their weekly residual.
// P2-2 (D-342): maxDay (ore) facoltativo = ore massime per persona al giorno (nodo persona-giorno nel flusso).
function staffed(slots,budgets,target,maxDay){
 const people=Object.keys(budgets),dayOf=s=>s.day||String(s.key||'').split('|')[0];
 const pd=new Map();if(maxDay>0)for(const s of slots)for(const p of new Set(s.people))if(p in budgets){const k=p+'|'+dayOf(s);if(!pd.has(k))pd.set(k,pd.size);}
 const n=2+people.length+slots.length+pd.size, end=n-1, adj=Array.from({length:n},()=>[]);
 const edge=(a,b,c)=>{const e={to:b,cap:c,rev:adj[b].length};adj[a].push(e);adj[b].push({to:a,cap:0,rev:adj[a].length-1});return e;};
 const byPerson=new Map(people.map((p,i)=>[p,i+1])),pdNode=k=>1+people.length+slots.length+pd.get(k);
 for(const p of people)edge(0,byPerson.get(p),Math.max(0,budgets[p]));
 for(const [k] of pd)edge(byPerson.get(k.slice(0,k.lastIndexOf('|'))),pdNode(k),maxDay);
 const sink=[];
 slots.forEach((s,i)=>{const slot=1+people.length+i;
  for(const p of new Set(s.people))if(byPerson.has(p))edge(maxDay>0?pdNode(p+'|'+dayOf(s)):byPerson.get(p),slot,s.duration);
  sink.push(edge(slot,end,Math.max(0,Math.min(s.cap,target.values[s.key]??0))*s.duration));
 });
 function flow(limit){
  let total=0;
  while(total<limit-1e-8){
   const level=Array(n).fill(-1),q=[0];level[0]=0;
   for(let j=0;j<q.length;j++)for(const e of adj[q[j]])if(e.cap>1e-8&&level[e.to]<0){level[e.to]=level[q[j]]+1;q.push(e.to);}
   if(level[end]<0)break;
   const ix=Array(n).fill(0);
   function send(v,f){if(v===end)return f;for(;ix[v]<adj[v].length;ix[v]++){
    const e=adj[v][ix[v]];if(level[e.to]!==level[v]+1||e.cap<=1e-8)continue;
    const d=send(e.to,Math.min(f,e.cap));if(d>1e-8){e.cap-=d;adj[e.to][e.rev].cap+=d;return d;}
   }return 0;}
   for(let f;total<limit-1e-8&&(f=send(0,limit-total))>1e-8;)total+=f;
  }return total;
 }
 let done=flow(target.requested);
 slots.forEach((s,i)=>{const e=sink[i];e.cap=Math.max(0,s.cap*s.duration-adj[end][e.rev].cap);});
 done+=flow(Math.max(0,target.requested-done));
 const values=Object.fromEntries(slots.map((s,i)=>[s.key,adj[end][sink[i].rev].cap/s.duration]));
 return {...target,values,distributed:done,minimumShort:slots.filter(s=>values[s.key]+1e-8<(s.minimum??0)).length};
}
return {FULL_TIME_DEFAULT,fullTimeHours,contractHours,extraHeaders,days,day,validDate,monday,year,weeks,time,clock,numeric,fields,names,eventTypes,book,get,week,event,hourFactor,fasceText,budgetHours,ratio,totals,profile,copyFields,changeSet,apply,undoImport,plausible,staffed,pathVal,same,sourcePath};
});
