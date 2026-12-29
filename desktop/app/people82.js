(function(root){
'use strict';
const people=['Matricola','Cognome','Nome','Ore settimanali','Reparto','Tipo orario','Chiavi apertura','Chiavi chiusura','Disponibile weekend','Giorni di lavoro','Riposi minimi','Riposi consecutivi','Riposi fissi','Reparti abilitati','Indennità cassa','Ore massime cassa','Escluso dal presidio','Chiusura come riposo','Note','Figura di responsabilità'];
// Colonne che un file può non avere: «Indennità cassa» non esiste più (D-407: basta l'abilitazione al reparto cassa, i file vecchi restano validi), «Figura di responsabilità» è nuova (D-405).
const optional=['Indennità cassa','Figura di responsabilità'];
const shifts=['Matricola','Schema','Giorno','Entrata 1','Uscita 1','Entrata 2','Uscita 2'];
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const restHeaders=days.map(d=>'Riposo '+d);
const peopleTemplate=[...people.slice(0,12),...restHeaders,...people.slice(13)].filter(h=>h!=='Indennità cassa');
const clean=v=>String(v??'').trim();
const key=v=>clean(v).normalize('NFC').replace(/\s+/g,' ').toLocaleUpperCase('it-IT');
const text=(v,field,max=100)=>{const s=clean(v);if(s.length>max||/[<>\u0000-\u001f]/.test(s))throw Error(field+': caratteri non ammessi o testo troppo lungo.');return s;};
const list=v=>clean(v).split(';').map(clean).filter(Boolean);
const unset=v=>!clean(v);
function numeric(v,label,min,max,integer=false){
  const s=clean(v);const n=/^\d+(?:[.,]\d+)?$/.test(s)?Number(s.replace(',','.')):NaN;
  if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw Error(label+': inserisci un numero '+(min===0?'da 0':'da '+min)+' a '+max+'.');
  return n;
}
function yesNo(v,label){
  const k=key(v);
  if(['SÌ','SI','TRUE','1','VERO'].includes(k))return true;
  if(['NO','FALSE','0','FALSO'].includes(k))return false;
  throw Error(label+': scrivi Sì oppure No.');
}
function time(v){
  if(unset(v))return '';
  if(typeof v==='number'&&v>=0&&v<1){
    const m=Math.round(v*1440);
    if(m<1440&&Math.abs(v*1440-m)<1e-5)return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  }
  const m=/^(\d{1,2}):?(\d{2})$/.exec(clean(v));
  if(!m||Number(m[1])>=24||Number(m[2])>=60)throw Error('Orario non valido: usa HH:MM, per esempio 09:00.');
  return m[1].padStart(2,'0')+':'+m[2];
}
function inspect(state,data){
  const errors=[],warnings=[],changes=new Map(),seen=new Set(),seenShifts=new Set();
  const roster=Object.entries(state.turni_db||{});
  const groups=new Map((state.gruppi_presidio||[]).map(g=>[key(g.nome),g.nome]));
  const byId=new Map(),byName=new Map();
  for(const [name,p] of roster){
    const id=key(p?.matricola);if(id)byId.set(id,byId.has(id)?null:[name,p]);
    byName.set(key(name),name);
  }
  const group=v=>{const name=groups.get(key(v));if(!name)throw Error('Reparto «'+clean(v)+'» non configurato nel negozio.');return name;};
  const matricola=v=>{const s=text(v,'Matricola',40);if(!s)throw Error('Matricola obbligatoria.');if(typeof v==='number'&&!Number.isSafeInteger(v))throw Error('Matricola non valida: inseriscila come testo.');return s;};
  const issue=(tab,row,error)=>errors.push({tab,row,message:error.message});
  for(const {row,values:v} of data.people)try{
    const id=matricola(v[0]),k=key(id);
    if(seen.has(k))throw Error('Matricola ripetuta nel foglio Dipendenti.');
    seen.add(k);
    const existing=byId.get(k);
    if(existing===null)throw Error('Matricola assegnata a più persone nel database. Correggila in Persone.');
    const [oldName,old]=existing||[];
    const surname=text(v[1],'Cognome')||old?.cognome||'',given=text(v[2],'Nome')||old?.nome_dip||'';
    const newName=surname+' '+given;
    if(!old&&(!surname||!given))throw Error('Nome e cognome sono obbligatori per un nuovo dipendente.');
    // RC (Fase 7, ciclo completo): schede senza cognome/nome separati (database vecchi) = stesso ripiego dell'esportazione
    // (prima parola = cognome): prima il file appena scaricato e ricaricato senza modifiche dava «nome diverso» su tutte le righe.
    const oldSp=clean(oldName).split(' '),oldSur=old?.cognome||oldSp[0]||'',oldGiv=old?.nome_dip||oldSp.slice(1).join(' ')||'';
    if(old&&((!unset(v[1])&&key(surname)!==key(oldSur))||(!unset(v[2])&&key(given)!==key(oldGiv))))throw Error('Nome o cognome diverso dalla scheda con questa matricola. Correggi la riga o modifica il nominativo dalla scheda del dipendente.');
    const name=oldName||newName;
    if(!old&&byName.has(key(name)))throw Error('Nominativo già presente con una matricola diversa o mancante. Controlla la scheda in Persone.');
    const p=old?structuredClone(old):{nome:name,cognome:surname,nome_dip:given,matricola:id,
      fless:true,chiavi_apertura:false,chiavi_chiusura:false,wk_disponibile:true,giorni_lav_contratto:0,
      riposi_consecutivi:true,off_days_fissi:[],reparti_abilitati:[],ore_cassa_max_sett:0,
      escluso_presidio:false,chiusura_come_riposo:false,note_scheduler:'',turni:{A:{},B:{},C:{}}};
    if(!unset(v[3]))p.fte=numeric(v[3],'Ore settimanali',0.01,168);
    if(!old&&p.fte===undefined)throw Error('Ore settimanali obbligatorie per un nuovo dipendente.');
    if(!unset(v[4]))p.gruppo_presidio=group(v[4]);
    if(!old&&!p.gruppo_presidio)throw Error('Reparto obbligatorio per un nuovo dipendente.');
    if(!unset(v[5])){
      const t=key(v[5]);if(!['FISSO','FLESSIBILE'].includes(t))throw Error('Tipo orario: scrivi Fisso o Flessibile.');
      p.fless=t==='FLESSIBILE';
    }
    for(const [i,prop] of [[6,'chiavi_apertura'],[7,'chiavi_chiusura'],[8,'wk_disponibile'],[11,'riposi_consecutivi'],[16,'escluso_presidio'],[17,'chiusura_come_riposo']])
      if(!unset(v[i]))p[prop]=yesNo(v[i],people[i]);
    if(!unset(v[9]))p.giorni_lav_contratto=key(v[9])==='AUTO'?0:numeric(v[9],people[9],0,7,true);
    const declared=Number(p.giorni_lav_contratto)||0;
    if(!unset(v[10]))p.riposi_min=numeric(v[10],people[10],0,6,true);
    else if(!old||!unset(v[9]))p.riposi_min=declared?7-declared:(p.riposi_min??2);
    if(declared&&!unset(v[10])&&p.riposi_min!==7-declared)throw Error('Con '+declared+' giorni di lavoro, i riposi minimi devono essere '+(7-declared)+'.');
    if(!unset(v[12])){
      p.off_days_fissi=key(v[12])==='NESSUNO'?[]:[...new Set(list(v[12]).map(key))];
      if(p.off_days_fissi.some(d=>!days.includes(d)))throw Error('Riposi fissi: usa LUN;MAR;MER;GIO;VEN;SAB;DOM oppure Nessuno.');
    }
    const rest=new Set(p.off_days_fissi||[]);
    days.forEach((d,i)=>{
      const value=v[people.length+i];
      if(!unset(value)){if(yesNo(value,restHeaders[i]))rest.add(d);else rest.delete(d);}
    });
    if(!old||!unset(v[9])||!unset(v[10])||!unset(v[12])||days.some((_,i)=>!unset(v[people.length+i]))){
      const working=declared||7-(p.riposi_min??2);
      if(rest.size>7-working)throw Error('Hai indicato '+rest.size+' riposi fissi, ma con '+working+' giorni di lavoro ne puoi fissare al massimo '+(7-working)+'.');
      p.off_days_fissi=days.filter(d=>rest.has(d));
    }
    if(!unset(v[13]))p.reparti_abilitati=key(v[13])==='NESSUNO'?[]:[...new Set(list(v[13]).map(group))].filter(g=>g!==p.gruppo_presidio);
    // D-407: file vecchi con «Indennità cassa» = Sì → abilitazione ai reparti cassa del negozio
    if(!unset(v[14])&&yesNo(v[14],people[14])){const C=(state.gruppi_presidio||[]).filter(g=>g.solo_cassa||key(g.nome)==='CASSA').map(g=>g.nome).filter(g=>g!==p.gruppo_presidio&&!(p.reparti_abilitati||[]).includes(g));
      if(C.length)p.reparti_abilitati=[...(p.reparti_abilitati||[]),...C];}
    if(!unset(v[15]))p.ore_cassa_max_sett=numeric(v[15],people[15],0,168);
    if(!unset(v[18]))p.note_scheduler=clean(v[18])==='-'?'':text(v[18],people[18],1000);
    if(!unset(v[19])){if(!/^(no|nessuna|nessuno|-)$/i.test(clean(v[19])))p.responsabilita=text(v[19],people[19],60);else if(p.responsabilita)p.responsabilita='';}
    if(!old)byName.set(key(name),name);
    changes.set(k,{name,old,person:p,row});
  }catch(e){issue('Dipendenti',row,e);}
  for(const {row,values:v} of data.shifts)try{
    const id=key(matricola(v[0])),letter=key(v[1]),day=key(v[2]),sig=[id,letter,day].join('|');
    if(!['A','B','C'].includes(letter)||!days.includes(day))throw Error('Usa schema A, B o C e un giorno da LUN a DOM.');
    if(seenShifts.has(sig))throw Error('Turno già indicato per questa matricola, schema e giorno.');
    seenShifts.add(sig);
    const item=changes.get(id);
    if(!item)throw Error('La matricola deve comparire anche nel foglio Dipendenti.');
    const p=item.person;
    if(p.fless)throw Error('I modelli A/B/C vanno compilati per dipendenti con tipo orario Fisso.');
    if(p.off_days_fissi?.includes(day))throw Error(day+' è un riposo fisso: togli questa riga o modifica il riposo nel foglio Dipendenti.');
    const [e1,u1,e2,u2]=v.slice(3,7).map(time);
    if(!e1||!u1)throw Error('Compila entrata e uscita della prima fascia.');
    if(u1<=e1||(!!e2!==!!u2)||(e2&&(u2<=e2||e2<u1)))throw Error('Fasce incomplete, invertite o sovrapposte.');
    p.turni??={A:{},B:{},C:{}};
    p.turni[letter]??={};
    p.turni[letter][day]={e1,u1,e2,u2};
  }catch(e){issue('Turni ABC',row,e);}
  for(const {name,person:p,row} of changes.values())if(!p.fless&&['A','B','C'].every(k=>!Object.values(p.turni?.[k]||{}).some(d=>d.e1&&d.u1)))
    errors.push({tab:'Dipendenti',row,message:name+': inserisci almeno un modello settimanale (anche solo A).'});
  if(!data.people.length)errors.push({tab:'Dipendenti',row:0,message:'Il foglio non contiene dipendenti da importare.'});
  return {errors,warnings,changes:[...changes.values()]};
}
function stage(state,report){
  if(report.errors.length)throw Error('Correggi le righe indicate prima di importare.');
  const next=structuredClone(state);
  next._dipOrdine=Array.isArray(next._dipOrdine)?next._dipOrdine:Object.keys(next.turni_db||{});
  next.turni_db??={};next.entries??={};
  for(const {name,person,old} of report.changes){
    const p=structuredClone(person);
    if(!old) p.employee_id='emp-'+root.crypto.randomUUID();
    Object.defineProperty(next.turni_db,name,{value:p,enumerable:true,writable:true,configurable:true});
    if(!next._dipOrdine.includes(name))next._dipOrdine.push(name);
    const group=next.gruppi_presidio?.find(g=>g.nome===p.gruppo_presidio);
    if(!group)continue;
    for(const d of days){
      const rows=next.entries[d]??(next.entries[d]=[]);
      const bare=r=>!r.turno&&!r.causale&&!r.note&&!r.pda&&![1,2,3,4].some(i=>r['e'+i]||r['u'+i]);
      const existing=rows.find(r=>r.dipendente===name);
      if(existing&&(existing._grp===group.nome||!bare(existing)||existing.solver_mode==='locked'||existing.generated_by_solver))continue;
      const slots=rows.filter(r=>r._grp===group.nome),empty=slots.find(r=>!r.dipendente&&bare(r));
      if(existing){
        if(empty){existing.dipendente='';empty.dipendente=name;empty.dept=group.nome;}
        else{
          existing._grp=group.nome;existing.dept=group.nome;
          existing._slot=slots.reduce((n,r)=>Math.max(n,Number(r._slot)||0),-1)+1;
          group.righe=Math.max(Number(group.righe)||0,slots.length+1);
        }
      }else if(empty){empty.dipendente=name;empty.dept=group.nome;}
      else{
        const slot=slots.reduce((n,r)=>Math.max(n,Number(r._slot)||0),-1)+1;
        rows.push({_grp:group.nome,_slot:slot,dept:group.nome,dipendente:name,solver_mode:'auto',turno:'',causale:'',note:'',pda:'',e1:'',u1:'',e2:'',u2:'',e3:'',u3:'',e4:'',u4:''});
        group.righe=Math.max(Number(group.righe)||0,slots.length+1);
      }
    }
  }
  if(['validata','pubblicata'].includes(next.week_status_by_week?.[next.week_start]||next.week_status)&&next.week_start){
    next.week_status='modificata';next.week_status_by_week??={};next.week_status_by_week[next.week_start]='modificata';
  }
  return next;
}
const direct=(node,name)=>Array.from(node.children).filter(c=>c.localName===name);
const child=(node,name)=>direct(node,name)[0];
const all=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
async function readWorkbook(bytes,Zip=root.JSZip,Parser=root.DOMParser){
  if(bytes.byteLength>5*1024*1024)throw Error('Il file Excel supera 5 MB.');
  if(!Zip||!Parser)throw Error('Lettura Excel non disponibile: apri Gestione Orari PV dal programma.');
  const zip=await Zip.loadAsync(bytes);
  const xml=async path=>{
    const item=zip.file(path);if(!item)throw Error('Parte Excel mancante: '+path);
    const raw=await new Promise((resolve,reject)=>{
      const stream=item.internalStream('uint8array'),chunks=[];
      let n=0;
      stream.on('data',chunk=>{n+=chunk.length;if(n>8*1024*1024){stream.pause();reject(Error('Il contenuto Excel è troppo grande.'));}else chunks.push(chunk);})
        .on('error',reject).on('end',()=>resolve(new TextDecoder().decode(join(chunks,n)))).resume();
    });
    if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Formato XML non consentito.');
    const doc=new Parser().parseFromString(raw,'application/xml');
    if(all(doc,'parsererror').length)throw Error('Il file Excel contiene dati non leggibili.');
    return doc;
  };
  const wb=await xml('xl/workbook.xml'),rel=await xml('xl/_rels/workbook.xml.rels');
  const relationships=new Map(all(rel,'Relationship').filter(x=>x.getAttribute('TargetMode')!=='External').map(x=>[x.getAttribute('Id'),x.getAttribute('Target')]));
  const strings=zip.file('xl/sharedStrings.xml')?all(await xml('xl/sharedStrings.xml'),'si').map(string):[];
  function string(node){return direct(node,'t').concat(direct(node,'r').flatMap(r=>direct(r,'t'))).map(t=>t.textContent).join('');}
  const read=async(name,headers,optional=false)=>{
    const sheet=all(wb,'sheet').find(s=>s.getAttribute('name')===name);
    if(!sheet&&optional)return [];
    if(!sheet)throw Error('Manca il foglio «'+name+'». Usa il modello fornito dal programma.');
    const ref=Array.from(sheet.attributes).find(a=>a.localName==='id')?.value;
    const target=relationships.get(ref)||'';
    const path=target.startsWith('/')?target.slice(1):'xl/'+target;
    if(!/^xl\/worksheets\/[\w.-]+\.xml$/.test(path))throw Error('Riferimento al foglio Excel non valido.');
    const doc=await xml(path),rows=[];
    let header=false,positions;
    for(const node of all(doc,'row')){
      const row=Number(node.getAttribute('r')), cells=[];
      for(const c of direct(node,'c')){
        const col=/^([A-Z]{1,3})\d+$/.exec(c.getAttribute('r')||'')?.[1];if(!col)continue;
        const i=[...col].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
        const v=child(c,'v')?.textContent??'', type=c.getAttribute('t');
        let value=v;
        if(type==='s')value=strings[Number(v)]??'';
        else if(type==='inlineStr')value=string(child(c,'is')||c);
        else if(type==='n'||!type)value=v===''?'':Number(v);
        cells[i]={value,invalid:!!child(c,'f')||type==='e'};
      }
      if(row===1){
        const names=cells.map(c=>key(c?.value)), isPeople=name==='Dipendenti';
        const legacy=isPeople&&names.includes(key(people[12]));
        const expected=isPeople&&!legacy?peopleTemplate:headers;
        const AN=root.GOPVAnagrafica,dove=h=>!isPeople&&AN?.colonna?AN.colonna(names,h):names.indexOf(key(h));
        if(expected.some(h=>(dove(h)<0&&!(isPeople&&optional.includes(h))&&!AN?.FACOLT?.includes(h))||names.indexOf(key(h))!==names.lastIndexOf(key(h))))throw Error('Intestazioni mancanti o duplicate nel foglio «'+name+'». Usa il modello fornito.');
        header=true;positions=(isPeople?[...people,...restHeaders]:headers).map(dove);
      }else if(header){
        if(positions.some(i=>cells[i]?.invalid))throw Error(name+', riga '+row+': incolla valori, senza formule o errori Excel.');
        const values=positions.map(i=>cells[i]?.value??'');
        if(values.some(v=>!unset(v)))rows.push({row,values});
        if(rows.length>10000)throw Error('Il foglio supera 10.000 righe da importare.');
      }
    }
    if(!header)throw Error('Non trovo le intestazioni nella prima riga del foglio «'+name+'».');
    return rows;
  };
  // Anagrafica completa (anagrafica98.js): fogli dei reparti facoltativi; con i reparti il foglio Dipendenti può mancare.
  const A=root.GOPVAnagrafica,out={reparti:[],fasce:[],regole:[]};
  if(A)for(const k of ['reparti','fasce','regole'])out[k]=await read(A.SHEETS[k],A.HEAD[k],true);
  const hasRep=all(wb,'sheet').some(s=>A&&s.getAttribute('name')===A.SHEETS.reparti);
  return {...out,people:await read('Dipendenti',people,hasRep),shifts:await read('Turni ABC',shifts,true)};
}
function join(chunks,n){const total=new Uint8Array(n);let offset=0;for(const c of chunks){total.set(c,offset);offset+=c.length;}return total;}
const api={headers:{people:peopleTemplate,shifts,peopleOrder:[...people,...restHeaders],optional},inspect,stage,readWorkbook};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.GOPVPeopleExcel=api;

function open(){
  if(!root.GOPVDesktop||root.__GOPV_LOAD_FAILED__){alert('Apri il programma installato per salvare l’anagrafica.');return;}
  if(document.getElementById('people82-modal'))return;
  const modal=document.createElement('dialog');modal.id='people82-modal';modal.setAttribute('aria-labelledby','people82-title');
  modal.style.cssText='width:min(680px,94vw);max-height:85vh;overflow-y:auto;margin:auto;padding:22px;border:1px solid #b7cddd;border-radius:12px;color:#18324a;font:inherit';
  modal.innerHTML='<h2 id="people82-title" style="margin:0 0 12px">Importa anagrafica da Excel</h2><p>Un solo file per reparti e dipendenti. Si importano nell’ordine: reparti (fasce e regole), dipendenti, reparti abilitati, turni A/B/C. Controlla l’anteprima: si salva tutto insieme o niente, dopo un punto di ripristino. Le celle vuote conservano i dati esistenti.</p><p><b>Reparti configurati:</b> <span id="people82-groups"></span></p><label class="a98-drop" id="people82-drop" style="margin:8px 0"><b>Trascina qui il file Excel</b><span>oppure clicca per sceglierlo (.xlsx)</span><input type="file" aria-label="File Excel dipendenti" id="people82-file" accept=".xlsx" style="position:absolute;width:1px;height:1px;opacity:0"></label><p id="people82-filename" aria-live="polite" style="margin:0 0 6px"></p><div id="people82-preview" aria-live="polite"></div><div id="people82-confirm"></div><p style="display:flex;gap:8px;justify-content:flex-end"><button class="v68-btn" type="button" id="people82-close">Chiudi</button><button class="v68-btn primary" type="button" id="people82-apply" disabled>Salva nel database</button></p>';
  document.body.appendChild(modal);
  const get=id=>modal.querySelector('#people82-'+id);
  get('groups').textContent=(D.gruppi_presidio||[]).map(g=>g.nome).join(', ')||'Nessuno: compilali nel foglio «Reparti» del modello, oppure il programma propone di crearli.';
  const preview=get('preview'),apply=get('apply'),file=get('file'),close=get('close');
  // Area di trascinamento grande (richiesta Marco 11/12): il file lasciato qui va al campo di scelta.
  const drop=get('drop');
  for(const t of ['dragenter','dragover'])drop.addEventListener(t,e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';drop.classList.add('on');});
  drop.addEventListener('dragleave',()=>drop.classList.remove('on'));
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('on');if(!e.dataTransfer?.files?.length)return;file.files=e.dataTransfer.files;file.dispatchEvent(new Event('change'));});
  let workbook,report,running=false,request=0;
  function show(message,items=[],isError=false){
    preview.replaceChildren();
    const p=document.createElement('p');p.textContent=message;preview.appendChild(p);
    if(isError&&items.length){
      const counts={};for(const item of items){const key=item.split(': ').slice(1).join(': ').replace(/:.*/,'')||'Formato';counts[key]=(counts[key]||0)+1;}
      const summary=document.createElement('p');summary.textContent=Object.entries(counts).slice(0,8).map(([k,n])=>n+' '+k).join(' · ');
      const down=document.createElement('button');down.type='button';down.className='v68-btn';down.textContent='Esporta errori CSV';
      down.onclick=()=>{const l=document.createElement('a'),v=URL.createObjectURL(new Blob(['\ufeffErrore\r\n',items.map(s=>'"'+s.replaceAll('"','""')+'"').join('\r\n')],{type:'text/csv'}));l.href=v;l.download='Errori_Anagrafica.csv';l.click();setTimeout(()=>URL.revokeObjectURL(v),3000);};
      preview.append(summary,down);
    }
    if(items.length){
      const ul=document.createElement('ul');ul.style.cssText='max-height:min(260px,35vh);overflow-y:auto;padding-left:23px';
      for(const msg of items.slice(0,100)){const li=document.createElement('li');li.textContent=msg;ul.appendChild(li);}
      if(items.length>100){const li=document.createElement('li');li.textContent='Altre '+(items.length-100)+' righe.';ul.appendChild(li);}
      preview.appendChild(ul);
    }
  }
  const A=root.GOPVAnagrafica,opt={createMissing:false,confirmChanges:false},conf=get('confirm');
  function refresh(){
    const fmt=x=>x.tab+(x.row?' · riga '+x.row:'')+': '+x.message;
    if(!A){
      report=inspect(D,workbook);
      const added=report.changes.filter(x=>!x.old).length,updated=report.changes.length-added;
      show(report.errors.length?report.errors.length+' errori da correggere. Nessun dato sarà importato.':
        added+' da aggiungere · '+updated+' da aggiornare'+(report.warnings.length?' · '+report.warnings.length+' avvisi':''),
        report.errors.length?report.errors.map(fmt):[...report.warnings.map(fmt),...report.changes.map(x=>(x.old?'Aggiorna: ':'Aggiungi: ')+x.name+' · '+x.person.matricola)],!!report.errors.length);
      apply.disabled=!!report.errors.length||!report.changes.length;return;
    }
    report=A.inspectAll(D,workbook,opt);const c=report.counts,R=report.reparti;
    const head='Reparti: '+c.repartiNuovi+' nuovi · '+c.repartiModificati+' modificati'+(c.repartiMancanti?' · '+c.repartiMancanti+' da creare':'')+' — Dipendenti: '+c.dipendentiNuovi+' da aggiungere · '+c.dipendentiAggiornati+' da aggiornare'+(report.warnings.length?' · '+report.warnings.length+' avvisi':'');
    const items=report.errors.length?report.errors.map(fmt):[
      ...R.created.map(n=>'Nuovo reparto: '+n),
      ...[...R.work.values()].filter(w=>w.diff).flatMap(w=>w.diff.map(d=>'Reparto '+w.name+' · '+d)),
      ...report.missing.map(x=>'Reparto da creare (citato in Dipendenti, righe '+x.rows.slice(0,6).join(', ')+(x.rows.length>6?'…':'')+'): '+x.name),
      ...report.warnings.map(fmt),
      ...report.people.changes.map(x=>(x.old?'Aggiorna: ':'Aggiungi: ')+x.name+' · '+x.person.matricola)];
    show(report.errors.length?report.errors.length+' errori da correggere. Nessun dato sarà importato.':head,items,!!report.errors.length);
    conf.replaceChildren();
    const box=(k,text)=>{const l=document.createElement('label');l.style.cssText='display:block;margin:6px 0';const i=document.createElement('input');i.type='checkbox';i.checked=opt[k];i.dataset.p82=k;i.onchange=()=>{opt[k]=i.checked;refresh();};l.append(i,' '+text);conf.appendChild(l);};
    if(!report.errors.length&&report.missing.length)box('createMissing','Crea i reparti mancanti ('+report.missing.map(x=>x.name).join(', ')+'), vuoti: le fasce si completano in Reparti e regole di reparto.');
    if(!report.errors.length&&R.changed.length)box('confirmChanges','Confermo le modifiche ai reparti esistenti ('+R.changed.join(', ')+').');
    apply.disabled=!report.ready;
  }
  file.onchange=async()=>{
    const token=++request;opt.createMissing=opt.confirmChanges=false;workbook=null;apply.disabled=true;
    if(!file.files[0]){preview.replaceChildren();return;}
    get('filename').textContent=file.files[0].name;show('Lettura del file…');
    try{
      const selected=file.files[0];
      if(!/\.xlsx$/i.test(selected.name)||selected.size>5*1024*1024)throw Error('Seleziona un file .xlsx di massimo 5 MB.');
      const parsed=await readWorkbook(await selected.arrayBuffer());
      if(token!==request||!modal.open)return;
      workbook=parsed;refresh();
    }catch(e){if(token===request)show('File non importato: '+e.message);}
  };
  close.onclick=()=>modal.close();
  modal.addEventListener('close',()=>modal.remove());
  modal.addEventListener('cancel',e=>{if(running)e.preventDefault();});
  apply.onclick=async()=>{
    if(!workbook||running)return;
    refresh();if(apply.disabled)return;
    const before=JSON.stringify(D);
    running=true;apply.disabled=file.disabled=close.disabled=true;show('Creazione backup e salvataggio…');
    try{
      await GOPVDesktop.saveState(before,'manual');
      await GOPVDesktop.createBackup('prima_import_dipendenti_excel',false);
      // The legacy UI can update its version/schema labels during startup.
      // Ignore only those metadata fields, and stage from the current state
      // so that those labels are not rolled back by the Excel import.
      const b=JSON.parse(before),metadata=new Set(['_app_version','_schema_version']);
      if(Object.keys({...b,...D}).some(k=>!metadata.has(k)&&JSON.stringify(b[k])!==JSON.stringify(D[k])))
        throw Error('I dati sono cambiati dall’anteprima. Controlla nuovamente prima di salvare.');
      const next=A?A.stageAll(D,report):stage(D,report);
      await GOPVDesktop.saveState(JSON.stringify(next),'import_dipendenti_excel');
      Object.keys(D).forEach(k=>delete D[k]);Object.assign(D,next);try{(typeof window!=="undefined"?window:globalThis).gopvHistorySync?.('sostituzione-dati');}catch(_){}/*RS-18*/
    }catch(e){
      running=false;file.disabled=close.disabled=false;apply.disabled=false;show('Importazione non riuscita: '+e.message);return;
    }
    running=false;modal.close();
    root.v81RenderWeekState?.();root.v68ShowPeople?.('db');if(typeof notify==='function')notify(A?'Anagrafica Excel salvata: '+(report.counts.repartiNuovi+report.counts.repartiMancanti)+' reparti nuovi, '+report.counts.repartiModificati+' modificati, '+(report.counts.dipendentiNuovi+report.counts.dipendentiAggiornati)+' schede dipendenti.':'Anagrafica Excel salvata: '+report.changes.length+' schede.');
  };
  apply.disabled=true;modal.showModal();
}
root.GOPVPeopleExcel&&(root.GOPVPeopleExcel.openImport=open);
function decorate(){
  const host=document.querySelector('#p-db .dbt');
  if(!host||document.getElementById('people82-tools'))return;
  const bar=document.createElement('div');bar.id='people82-tools';bar.className='v64-body';
  bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';
  bar.innerHTML='<b>Caricamento dipendenti da Excel</b> <span>Scarica il modello, compilalo e importa il file.</span> <a class="v68-btn" href="Modello_Dipendenti.xlsx" download>Scarica modello Excel</a> <button class="v68-btn" type="button">Importa Excel</button> <button class="v68-btn" type="button" data-p82="out">Esporta anagrafica</button>';
  bar.querySelector('button').onclick=open;bar.querySelector('[data-p82=out]').onclick=()=>root.GOPVAnagrafica?.download?.();
  host.before(bar);
}
document.addEventListener('DOMContentLoaded',()=>{
  const host=document.getElementById('panels');
  if(host)new MutationObserver(decorate).observe(host,{subtree:true,childList:true});
  decorate();
});
})(typeof window!=='undefined'?window:globalThis);
