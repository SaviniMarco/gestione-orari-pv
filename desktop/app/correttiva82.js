(function(root){
'use strict';
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const fields=[1,2,3,4].flatMap(i=>['e'+i,'u'+i]);
const protectedEntry=(e,state)=>!!e.causale||e.solver_mode==='locked'||(state.causali_week||[]).some(c=>c.nome===e.turno);
const hasTimes=e=>fields.some(k=>e[k]);
function retained(state){
 const manual=new Set();let cells=0,protectedRows=0;
 for(const day of days)for(const e of state.entries?.[day]||[]){
  if(!e.dipendente||!hasTimes(e))continue;
  if(protectedEntry(e,state)){protectedRows++;continue;}
  if(e.generated_by_solver!==true){manual.add(e);cells+=fields.filter(k=>e[k]).length;}
 }
 return {manual,cells,protectedRows};
}
function prepareImport(state,mode,cleanup){
 const {manual}=retained(state);
 for(const day of days)for(const e of state.entries?.[day]||[]){
  if(!e.dipendente||protectedEntry(e,state)||(mode==='keep'&&manual.has(e)))continue;
  if(hasTimes(e)||e.generated_by_solver||e.turno){
   for(const k of fields)e[k]='';
   e.turno='';cleanup(e);
  }
 }
 return mode==='keep'?manual:new Set();
}
function timing(c,requested){
 const chosen=Number(requested);
 const max=(Number.isFinite(chosen)&&chosen>=5?chosen:25)*60;
 const reserve=Math.min(120,max*.2);
 const heavy=Number(c?.score)>220&&(Number(c?.dipendenti)>=18||Number(c?.gruppi)>=4)&&c?.gran_slot_min===15;
 const baseline=heavy?[18,25]:Number(c?.score)>110?[10,18]:[5,12];
 return {max,reserve,search:max-reserve,heavy,estimate:baseline.map(n=>Math.min(max/60,n))};
}
function profileUpdate(profile,draft,verified=false){
 const next={...profile,...draft};
 const changed=['date_format','delimiter','max_fasce','include_header'].some(k=>next[k]!==profile[k])||
 JSON.stringify(next.causali_map)!==JSON.stringify(profile.causali_map);
 next.confirmed=!!verified&&(!changed||verified==='mark');
 return next;
}
const api={retained,prepareImport,timing,profileUpdate};
if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.GOPV82=api;
function toast(message,persistent=/bloccat|errore|corrott|troncato|sconosciut|annullato|rifiutat|non valid|non leggib/i.test(String(message))){
 if(!document.body){document.addEventListener('DOMContentLoaded',()=>toast(message),{once:true});return;}
 // A2: gli avvisi stanno nel dock laterale, mai sopra i comandi.
 let host=root.GOPVDock?root.GOPVDock.toastHost():document.getElementById('gopv82-toasts');
 if(!host){host=document.createElement('div');host.id='gopv82-toasts';host.setAttribute('aria-live','polite');document.body.append(host);}
 if([...host.children].some(el=>el.dataset.message===String(message)))return;
 const item=document.createElement('div'),label=document.createElement('span'),close=document.createElement('button');
 item.dataset.message=String(message);label.textContent=String(message??'');close.type='button';close.textContent='×';close.setAttribute('aria-label','Chiudi avviso');
 close.onclick=()=>{item.remove();root.GOPVDock?.sync();};item.append(label,close);host.append(item);
 while(host.children.length>3)host.firstElementChild.remove();
 if(!persistent)setTimeout(()=>{item.remove();root.GOPVDock?.sync();},7000);
}
api.toast=toast;
// Central adapter for the application’s legacy alert calls. Always render plain text.
// D-430: i testi lunghi (elenchi, spiegazioni) si leggono in una finestra, non in un avviso laterale.
root.alert=message=>{const m=String(message??'');if(root.GOPVDialog&&m.split('\n').filter(x=>x.trim()).length>3)return void root.GOPVDialog.say(m);toast(m);};
api.chooseImport=state=>{
 const p=retained(state);
 if(!p.manual.size)return Promise.resolve('replace');
 return new Promise(resolve=>{
  const box=document.createElement('dialog');
  box.id='gopv82-import-mode';box.className='gopv82-dialog';
  const title=document.createElement('h2'),body=document.createElement('p'),actions=document.createElement('div');
  box.setAttribute('aria-labelledby','gopv82-import-title');title.id='gopv82-import-title';title.textContent='Come vuoi importare l’orario?';
  body.textContent='Conserva modifiche manuali mantiene '+p.manual.size+' turni ('+p.cells+' celle orarie) e può cambiare i totali rispetto al solver. Sostituisci tutto ricalca la soluzione. Assenze e turni bloccati restano protetti.';
  actions.className='gopv82-actions';
  for(const [value,label] of [['cancel','Annulla'],['keep','Conserva modifiche manuali'],['replace','Sostituisci tutto']]){
   const b=document.createElement('button');b.type='button';b.className='v68-btn'+(value==='replace'?' primary':'');b.textContent=label;b.onclick=()=>box.close(value);actions.append(b);
  }
  box.append(title,body,actions);document.body.append(box);
  box.addEventListener('close',()=>{const value=box.returnValue;box.remove();resolve(value);},{once:true});
  box.showModal();
 });
};
document.addEventListener('DOMContentLoaded',()=>{
 const improve=()=>{
  const panels=document.querySelectorAll('#panels > .panel.on');
  for(const panel of panels){
   for(const b of panel.querySelectorAll('button')){
    if(b.textContent.trim().toLocaleLowerCase('it-IT')==='controllo completo')b.hidden=true;
   }
   const primary=[...panel.querySelectorAll('.v68-btn.primary,.v65-btn.primary')].filter(b=>!b.hidden&&b.getClientRects().length);
   primary.slice(1).forEach(b=>b.classList.remove('primary'));
   for(const v of panel.querySelectorAll('.v68-kpi .v,.v69-day-kpi .v')){
    if(!v.classList.contains('gopv82-missing')&&/^(Inserisci|Servono|Imposta)/.test(v.textContent))v.classList.add('gopv82-missing');
   }
  }
 };
 let queued=false;
 const schedule=()=>{if(queued)return;queued=true;setTimeout(()=>{queued=false;improve();},40);};
 new MutationObserver(schedule).observe(document.getElementById('panels')||document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
 schedule();
 const tabs=document.getElementById('tabs');
 if(tabs&&!document.getElementById('gopv82-tabs-hint')){
  const hint=document.createElement('div');hint.id='gopv82-tabs-hint';hint.textContent='Scorri le schede →';tabs.after(hint);
 }
});
})(typeof window==='undefined'?globalThis:window);
