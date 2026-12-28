/* Stampe sulle persone (99.2.0, D-422): calendario ferie e assenze, presenze e festività.
 * Prima (index.html): il foglio del mese si fermava al giorno 17 (31 colonne con gli orari dentro non stanno in un A4) e le date
 * passavano dall'ora UTC, quindi in Italia ogni giorno leggeva i dati del giorno prima. Ora: date locali, un mese in un foglio,
 * con gli orari dei turni due fogli (1–15 e 16–fine). Assenze = calendario annuale delle ferie; turni = settimana aperta e storico. */
(function(root){
'use strict';
const DAYS=['LUN','MAR','MER','GIO','VEN','SAB','DOM'],DS=['lun','mar','mer','gio','ven','sab','dom'];
const MESI=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
const TIPI=[['ferie','F','Ferie'],['permesso','P','Permessi'],['malattia','M','Malattia'],['altro','A','Altre assenze']];
const ABS=[[/FERIE/i,'ferie'],[/MALATTIA/i,'malattia'],[/PERMESSO/i,'permesso'],[/CONGEDO|ASPETTATIVA|ASSENZA|MATERNIT/i,'altro']];
const st=()=>typeof D!=='undefined'?D:root.D,p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const day=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d);},wd=d=>(d.getDay()+6)%7;
const H=()=>root.GOPVHours||require('./hours.js');
const ASS=()=>root.GOPVAssenze||require('./assenze437.js');
const cat=t=>/^ferie$/i.test(t)?'ferie':/^perm/i.test(t)?'permesso':/^malattia$/i.test(t)?'malattia':'altro';
/** Riga dell'orario di una persona in una data: settimana aperta, altrimenti storico dei turni. */
function rowOn(S,name,d){const m=new Date(d);m.setDate(d.getDate()-wd(d));const w=iso(m),g=DAYS[wd(d)],src=S.week_start===w?S.entries:S.storico_turni?.[w];return (src?.[g]||[]).find(r=>r?.dipendente===name)||null;}
/** Cosa ha fatto la persona in una data: {tipo, ore, attesa, nota} per un'assenza, {segs, ore} per un turno, null se niente. */
function giorno(S,name,d,quota){const k=iso(d),x=S.ferie_annuali?.[k.slice(0,4)]?.[name]?.[k],row=rowOn(S,name,d),segs=row?H().segments(row):[];
 const no=x&&/richies/i.test(x.tipo||'')&&/respint/i.test(x.stato||'');
 // D-437: ore dalla stessa regola di Ferie e assenze e del controllo finale; indisponibilità e formazione non sono assenze
 const z=x?.tipo?ASS().giorno(S,name,k):null;
 if(z?.voce&&!no&&!/^respint/.test(z.motivo))return {tipo:z.voce,nome:x.sottotipo==='ferie'?'ferie a ore':x.tipo,ore:z.ore,giornata:z.giornata,attesa:/richies/i.test(x.tipo)&&!/approvat/i.test(x.stato||'')||x.stato==='da_approvare',nota:x.note||'',segs};
 if(z&&!z.voce&&!segs.length&&/^(formazione|indisp_giornata)$/i.test(x.tipo)&&!/^respint/.test(z.motivo))return {tipo:'altro',nome:/^form/i.test(x.tipo)?'formazione':'non disponibile',ore:0,giornata:false,nota:x.note||'',segs};
 const c=String(row?.causale||row?.turno||''),a=ABS.find(([re])=>re.test(c));if(a)return {tipo:a[1],nome:c.toLowerCase(),ore:Math.max(0,quota-H().rowHours(row)),nota:row.note||'',segs};
 return segs.length?{segs,ore:H().rowHours(row)}:null;}
/** Mesi del periodo con i giorni compresi. */
function mesi(dal,al){const out=[],a=day(dal),b=day(al);for(let y=a.getFullYear(),m=a.getMonth();y<b.getFullYear()||y===b.getFullYear()&&m<=b.getMonth();m===11?(y++,m=0):m++){const L=[];for(let n=1;n<=new Date(y,m+1,0).getDate();n++){const d=new Date(y,m,n);if(d>=a&&d<=b)L.push(d);}out.push({y,m,giorni:L});}return out;}
if(typeof module==='object'&&module.exports)module.exports={giorno,rowOn,mesi,iso,day};
if(typeof document==='undefined')return;

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hm=v=>H().hm(v),t=m=>{const n=m%60;return Math.floor(m/60)+(n?':'+p2(n):'');};
const nomi=S=>root.GOPVWeek?.order?root.GOPVWeek.order(S):Object.keys(S.turni_db||{});
const quota=n=>typeof root._calOreGiorno==='function'?root._calOreGiorno(n):8;
const it=s=>day(s).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'});
const festa=k=>typeof root.isFestivo==='function'?root.isFestivo(k):null;
const doc=(...a)=>root.GOPVStampe.doc(...a);

function calendario(o){const S=st(),N=o.chi?[o.chi]:nomi(S),fogli=[];
 for(const M of mesi(o.dal,o.al)){const pezzi=o.turni&&M.giorni.length>16?[M.giorni.filter(d=>d.getDate()<=15),M.giorni.filter(d=>d.getDate()>15)]:[M.giorni];
  pezzi.forEach((G,z)=>{const tot={n:0,ferie:0,permesso:0,malattia:0,altro:0},ult=z===pezzi.length-1,TT=TIPI.filter(([k])=>o.tipi[k]);let rows='';
   for(const n of N){const q=quota(n),per={ferie:0,permesso:0,malattia:0,altro:0};let any=false;
    for(const d of M.giorni){const x=giorno(S,n,d,q);if(x?.tipo&&o.tipi[x.tipo]&&!x.attesa)per[x.tipo]+=x.ore;}
    const celle=G.map(d=>{const x=giorno(S,n,d,q),we=wd(d)>4||festa(iso(d))?' we':'';
     if(x?.tipo&&o.tipi[x.tipo]){any=true;const l=TIPI.find(y=>y[0]===x.tipo)[1];return `<td class="k ${x.tipo}${we}"><b>${l}${x.attesa?'?':''}</b>${x.ore&&Math.abs(x.ore-q)>.01?`<br><small>${hm(x.ore)}</small>`:''}</td>`;}
     if(o.turni&&x?.segs?.length){any=true;return `<td class="k${we}">${x.segs.map(s=>t(s.from)+'–'+t(s.to)).join('<br>')}</td>`;}return `<td class="k${we}"></td>`;}).join('');
    if(!any&&!o.tutti&&!Object.values(per).some(Boolean))continue;for(const k in per)tot[k]+=per[k];
    rows+=`<tr><td><b>${esc(n)}</b></td>${celle}${ult?TT.map(([k])=>`<td class="n">${per[k]?hm(per[k]):'—'}</td>`).join(''):''}</tr>`;}
   const w=(ult?70:84)/G.length;
   fogli.push(`<section class="${fogli.length?'pg':''}"><div class="p98d"><b style="font-size:15px">${MESI[M.m]} ${M.y}</b>${pezzi.length>1?` · dal ${G[0].getDate()} al ${G.at(-1).getDate()}`:''}</div>
    ${rows?`<table class="p98t p99c${o.turni?' tur':''}"><thead><tr><th>Persona</th>${G.map(d=>`<th class="k${wd(d)>4||festa(iso(d))?' we':''}" style="width:${w.toFixed(2)}%">${d.getDate()}<br><small>${DS[wd(d)]}</small></th>`).join('')}${ult?TT.map(([,,l])=>`<th class="n">${l.split(' ')[0]}</th>`).join(''):''}</tr></thead><tbody>${rows}</tbody>${ult?`<tfoot><tr><th colspan="${G.length+1}">Ore del mese</th>${TT.map(([k])=>`<td class="n">${tot[k]?hm(tot[k]):'—'}</td>`).join('')}</tr></tfoot>`:''}</table>`:'<p>Nessuna assenza in questo mese.</p>'}</section>`);});}
 const leg=TIPI.filter(([k])=>o.tipi[k]).map(([k,l,n])=>`<span class="k ${k}"><b>${l}</b></span> ${n.toLowerCase()}`).join(' &nbsp; ');
 return doc('Calendario ferie e assenze',(o.chi||'tutto il negozio')+' · dal '+it(o.dal)+' al '+it(o.al),
  `<style>.p99c{table-layout:auto;font-size:10px;line-height:1.15}.p99c .k{text-align:center;padding:2px 0}.p99c.tur .k{font-size:8.5px;white-space:nowrap}.p99c td:first-child{white-space:nowrap}.p99c .we{background:#eceff2}.k.ferie{background:#cfe8d4!important}.k.permesso{background:#d3e3f7!important}.k.malattia{background:#f6d5d3!important}.k.altro{background:#f3e6c0!important}.p99c small{font-size:8px;font-weight:400}p .k{padding:0 6px}</style>${fogli.join('')}<p>${leg} &nbsp; Colonne grigie: sabati, domeniche e festivi. Le ore sotto la lettera compaiono quando l’assenza non copre tutta la giornata; «?» = da approvare, fuori dai totali.</p>`);}

function presenze(o){const S=st(),N=o.chi?[o.chi]:nomi(S),G=mesi(o.dal,o.al).flatMap(m=>m.giorni).filter(d=>o.giorni[wd(d)]||o.festivi&&festa(iso(d))),schede=[];
 const T={n:0,sab:0,dom:0,fes:0,ore:0,ferie:0,permesso:0,malattia:0,altro:0},K=[['n','Giorni lavorati'],['ore','Ore lavorate'],['sab','Sabati lavorati'],['dom','Domeniche lavorate'],['fes','Festività lavorate'],['ferie','Giorni di ferie'],['permesso','Permessi'],['malattia','Malattia'],['altro','Altre assenze']];
 const righe=N.map(n=>{const r=Object.fromEntries(K.map(([k])=>[k,0])),q=quota(n),det=[];for(const d of G){const x=giorno(S,n,d,q),f=festa(iso(d)),lav=!!x?.segs?.length;let stato='riposo o nessun turno';
   if(x?.tipo){if(x.giornata!==false||x.tipo==='permesso'&&x.ore>0)r[x.tipo]++;stato=(TIPI.find(y=>y[0]===x.tipo)[0]==='altro'?String(x.nome).toLowerCase():{ferie:'ferie',permesso:'permesso',malattia:'malattia'}[x.tipo])+(x.attesa?' (da approvare)':'');}
   if(lav){r.n++;r.ore+=x.tipo?H().rowHours(rowOn(S,n,d)):x.ore;if(wd(d)===5)r.sab++;if(wd(d)===6)r.dom++;if(f)r.fes++;if(!x.tipo)stato='lavora';}
   det.push(`<tr${f||wd(d)===6?' class="we"':''}><td>${DS[wd(d)]} ${p2(d.getDate())}/${p2(d.getMonth()+1)}/${d.getFullYear()}</td><td>${esc(f||'')}</td><td>${esc(stato)}</td><td>${lav?x.segs.map(s=>t(s.from)+'–'+t(s.to)).join(' &nbsp; '):''}</td><td class="n">${lav?hm(H().rowHours(rowOn(S,n,d))):x?.tipo?hm(x.ore):''}</td></tr>`);}
  for(const k in T)T[k]+=r[k];
  schede.push(`<section class="pg"><div class="p98d"><b style="font-size:15px">${esc(n)}</b></div><table class="p98t p99d"><thead><tr><th>Data</th><th>Festività</th><th>Stato</th><th>Orario</th><th class="n">Ore</th></tr></thead><tbody>${det.join('')}</tbody></table></section>`);
  return `<tr><td><b>${esc(n)}</b></td>${K.map(([k])=>`<td class="n">${r[k]?k==='ore'?hm(r[k]):r[k]:'—'}</td>`).join('')}</tr>`;}).join('');
 const gg=o.giorni.every(Boolean)?'tutti i giorni':'solo '+[...DS.filter((_,i)=>o.giorni[i]),...(o.festivi?['festivi']:[])].join(', ');
 return doc('Presenze e festività','dal '+it(o.dal)+' al '+it(o.al)+' · '+gg,`<style>tr.we td{background:#eceff2}.p99d{font-size:10px;line-height:1.2}.p99d td{padding:2px 5px}</style><table class="p98t"><thead><tr><th>Persona</th>${K.map(([,l])=>`<th class="n">${l}</th>`).join('')}</tr></thead><tbody>${righe}</tbody><tfoot><tr><th>Totale</th>${K.map(([k])=>`<td class="n">${k==='ore'?hm(T[k]):T[k]}</td>`).join('')}</tr></tfoot></table>${o.dettaglio?schede.join(''):''}`);}

function finestra(id,titolo,corpo,ok){document.getElementById(id)?.remove();const S=st(),o=root.GOPVWeeks?.today?day(root.GOPVWeeks.today()):new Date(),d=document.createElement('dialog');d.id=id;d.className='p98 p98f';
 d.innerHTML=`<div class="p98-head"><h2>${titolo}</h2><button type="button" class="ds-btn link" data-x>Chiudi</button></div><form>
  <div class="p98-g"><label>Dal<input type="date" name="dal" value="${iso(new Date(o.getFullYear(),o.getMonth(),1))}" required></label><label>Al<input type="date" name="al" value="${iso(new Date(o.getFullYear(),o.getMonth()+1,0))}" required></label>
  <label>Persone<select name="chi"><option value="">Tutto il negozio</option>${nomi(S).map(n=>`<option>${esc(n)}</option>`).join('')}</select></label></div>${corpo}
  <p class="p98-err" role="alert"></p><div class="p98-act"><button type="submit" class="ds-btn">Apri anteprima</button></div></form>`;
 document.body.append(d);d.addEventListener('close',()=>d.remove());d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-x]'))d.close();});
 d.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const f=e.target.elements,err=x=>{d.querySelector('.p98-err').textContent=x;};
  if(!f.dal.value||!f.al.value||f.dal.value>f.al.value)return err('La data «Al» deve essere uguale o successiva a «Dal».');
  if(mesi(f.dal.value,f.al.value).length>24)return err('Scegli un periodo di al massimo 24 mesi.');
  const m=ok(f);if(m)return err(m);d.close();});
 d.showModal();return d;}
const chk=(n,l,on=true)=>`<label class="p98-c"><input type="checkbox" name="${n}"${on?' checked':''}> ${l}</label>`;
root.apriStampaCalendarioAvanzata=()=>finestra('p98-cal','Calendario ferie e assenze',`<fieldset><legend>Assenze da mostrare</legend>${TIPI.map(([k,,l])=>chk(k,l)).join('')}</fieldset>
 <fieldset><legend>Nel foglio</legend>${chk('turni','Anche gli orari dei turni (due fogli per mese)',false)}${chk('tutti','Anche chi non ha assenze',false)}</fieldset>`,
 f=>{const tipi=Object.fromEntries(TIPI.map(([k])=>[k,f[k].checked]));if(!Object.values(tipi).some(Boolean)&&!f.turni.checked)return 'Scegli almeno un tipo di assenza.';calendario({dal:f.dal.value,al:f.al.value,chi:f.chi.value,tipi,turni:f.turni.checked,tutti:f.tutti.checked});});
root.apriReportPresenze=()=>finestra('p98-pres','Presenze e festività',`<fieldset><legend>Giorni da contare</legend>${DS.map((g,i)=>chk('g'+i,g)).join('')}${chk('festivi','festivi')}</fieldset>
 <fieldset><legend>Nel foglio</legend>${chk('dettaglio','Dopo il riepilogo, il dettaglio giorno per giorno (un foglio a persona)')}</fieldset>`,
 f=>{const giorni=DS.map((_,i)=>f['g'+i].checked);if(!giorni.some(Boolean)&&!f.festivi.checked)return 'Scegli almeno un giorno.';presenze({dal:f.dal.value,al:f.al.value,chi:f.chi.value,giorni,festivi:f.festivi.checked,dettaglio:f.dettaglio.checked});});
})(typeof window!=='undefined'?window:globalThis);
