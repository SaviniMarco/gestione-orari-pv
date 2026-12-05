(function(){
'use strict';
const days=['LUN','MAR','MER','GIO','VEN','SAB','DOM'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let decorating=false,timer;
function visible(el){return !!el&&!!el.getClientRects().length;}
function text(el,value){if(el&&el.textContent!==value)el.textContent=value;}
function fingerprint(){return JSON.stringify({week:D.week_start,entries:D.entries,people:D.turni_db,cfg:D.scheduler_cfg,calendar:D.ferie_annuali});}
// Home: unica implementazione in home89.js (B3). Qui resta solo l'aggiornamento quando il pannello è visibile.
function home(){window.GOPVHome?.render();}
window.v76Check=function(){v75Audit();D.ui_v76=D.ui_v76||{};D.ui_v76.checked_fingerprint=fingerprint();setModSilent();schedule();};
window.v76ImportData=()=>{document.getElementById('v76-tools-menu')?.removeAttribute('open');document.getElementById('fin').click();};
function header(){const h=document.querySelector('header');if(!h)return;let menu=document.getElementById('v76-tools-menu');if(!menu){menu=document.createElement('details');menu.id='v76-tools-menu';menu.innerHTML='<summary>File e strumenti</summary><div class="v76-menu-items"></div>';h.appendChild(menu);const open=document.createElement('button');open.className='bh';open.textContent='Apri dati JSON';open.onclick=v76ImportData;menu.lastElementChild.appendChild(open);}
const keep=new Set(['btn-undo','btn-redo','v63-week-state']);for(const b of [...h.querySelectorAll(':scope > button')]){if(keep.has(b.id))continue;if(b.id==='v60-local-status'||b.id==='v68-generate-head'){b.style.display='none';continue;}if(!b.dataset.v76proxy){const proxy=document.createElement('button');proxy.className='bh';proxy.textContent=b.textContent;proxy.onclick=()=>b.click();proxy.dataset.source=b.id||b.getAttribute('onclick')||b.textContent;menu.lastElementChild.appendChild(proxy);b.dataset.v76proxy='1';}b.style.display='none';}
text(document.getElementById('app-title'),GOPVVersion.title());document.title=GOPVVersion.title();
for(const b of menu.querySelectorAll('button')){const fn=b.dataset.source||'';if(fn==='salvaMaster()')text(b,'Esporta anagrafica e impostazioni');if(fn==='apriMenuSalva()')text(b,'Esporta settimana JSON');if(fn==='v64-desktop-btn')text(b,'Backup e ripristino');}
const bar=document.getElementById('v75-tools');if(bar){const save=bar.querySelector('[onclick="v75Save()"]');text(save,'Salva');const audit=bar.querySelector('[onclick="v75Audit()"]');if(audit)audit.setAttribute('onclick','v76Check()');}
const r=document.documentElement,top91=document.body.classList.contains('gopv-top91')&&document.getElementById('gopv-top');const a=top91?top91.offsetHeight:h.offsetHeight,b=top91?0:bar?.offsetHeight||0,c=document.getElementById('tabs')?.offsetHeight||0;for(const [key,value]of [['--v76-head',a+'px'],['--v76-bar',b+'px'],['--v76-tabs',c+'px']])if(r.style.getPropertyValue(key)!==value)r.style.setProperty(key,value);
}
function people(){const panel=document.getElementById('p-db');if(!panel?.classList.contains('on'))return;const intro=panel.querySelector('.v68-page-title');if(intro)intro.style.display='';const buttons=[...panel.querySelectorAll('button[onclick="openDip(null)"]')];const primary=panel.querySelector('#v76-add-person')||buttons.find(b=>visible(b))||buttons[0];for(const b of buttons){b.style.display=b===primary?'':'none';if(b===primary){b.id='v76-add-person';text(b,'Nuovo dipendente');}}
const modal=document.querySelector('#mbgDip .modal');if(!modal||document.getElementById('v76-templates'))return;
const first=modal.querySelector('fieldset');if(first){const d=document.createElement('details');d.id='v76-templates';d.innerHTML='<summary>Turni fissi A / B / C</summary><p>Per un orario fisso basta A. Compila B o C soltanto se esistono alternative. Lascia vuoti i giorni senza turno.</p>';first.before(d);for(const f of [...modal.querySelectorAll(':scope > fieldset')])d.appendChild(f);}
const flex=document.getElementById('md-fless');if(flex&&!flex.dataset.v76){flex.dataset.v76='1';flex.addEventListener('change',()=>{const d=document.getElementById('v76-templates');if(d)d.open=flex.value!== 'X';});}
text(document.querySelector('label[for="md-chiavi-ap"]'), 'Può aprire il negozio');
}
function modal(){if(!visible(document.getElementById('mbgDip'))){const t=document.getElementById('v76-templates');if(t)delete t.dataset.person;return;}const flex=document.getElementById('md-fless');const templates=document.getElementById('v76-templates');if(templates&&!templates.dataset.person){templates.open=flex.value!=='X';templates.dataset.person='1';for(const letter of ['B','C']){const field=document.getElementById('leg-turno'+letter)?.closest('fieldset');if(!field)continue;let group=field.closest('details.alt88');if(!group){group=document.createElement('details');group.className='alt88';field.before(group);const title=document.createElement('summary');title.textContent='Modello alternativo '+letter;group.append(title,field);}group.open=[...field.querySelectorAll('input')].some(i=>i.value.trim());}}}
function final(){const p=document.getElementById('p-controls');if(!p?.classList.contains('on'))return;for(const b of p.querySelectorAll('button')){const fn=b.getAttribute('onclick')||'';if(fn.startsWith('v70AuditScheduleHard')||fn==='_v61Precheck()'){b.setAttribute('onclick','v76Check()');text(b,'Controllo completo');}if(fn==='v63SetWeekStatus(\'pubblicata\');v68ShowFinal(\'controls\')'){b.title='Controlla, consolida storico e rotazioni, poi crea il backup';}}
}
function layout(){const active=document.querySelector('#panels>.panel.on')?.id||'';if(document.body.dataset.workspace!==active)document.body.dataset.workspace=active;
const bar=document.getElementById('v75-tools'),menu=document.querySelector('#v76-tools-menu .v76-menu-items');
if(menu&&bar&&!menu.querySelector('[data-help88]')){const b=document.createElement('button');b.type='button';b.dataset.help88='1';b.textContent='Guida al programma';b.onclick=()=>{menu.parentElement.open=false;v75Help()};menu.append(b);}
}
function decorate(){if(decorating||typeof D==='undefined')return;decorating=true;try{header();people();modal();final();home();layout();}finally{decorating=false;}}
function schedule(){clearTimeout(timer);timer=setTimeout(decorate,100);}
document.addEventListener('DOMContentLoaded',()=>{const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});window.addEventListener('resize',schedule);document.addEventListener('change',schedule);document.addEventListener('click',()=>setTimeout(schedule,0));setTimeout(decorate,9000);});
})();
