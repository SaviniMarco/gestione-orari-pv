/* D-430 — Finestre di conferma del programma (al posto di quelle di Windows).
 * ask(msg,opz)            → Promise<boolean>
 * prompt(msg,opz)         → Promise<string|null> (null = annullato)
 * say(msg,opz)            → Promise, finestra con un solo pulsante per i testi lunghi
 * gate(msg,opz,si,no)     → per il codice che deve decidere subito: la prima volta apre la finestra e risponde false;
 *                           se l'utente conferma richiama «si» e lì la stessa domanda risponde true, una volta sola.
 * Senza pagina (prove in Node) o durante la prova del file per Colab vale root.confirm, come prima. */
(function(root){'use strict';
const doc=root.document,queue=[];let open=null,pass=null;
const clean=s=>String(s??'').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u26D4]+\s?/gu,m=>/[✓✗]/.test(m)?m:'').trim();
/** Prima riga = titolo se è breve; il resto è testo, con le righe «• …» in elenco. */
function parts(msg,title){const L=clean(msg).split('\n').map(x=>x.trim());
 if(!title){const q=L[0]||'';if(q.length<=90){title=q.replace(/:$/,'');L.shift();}else title='Conferma';}
 const out=[];let ul=null;for(const l of L){const m=l.match(/^[•✓✗-]\s*(.*)$/);if(m){if(!ul)out.push(ul=[]);ul.push(m[1]);}else{ul=null;if(l)out.push(l);}}
 return {title,out};}
function build(q){
 const d=doc.createElement('dialog'),o=q.opz;d.className='gopv-dlg'+(o.danger?' danger':'');d.setAttribute('aria-labelledby','gopv-dlg-t');
 const {title,out}=parts(q.msg,o.title),el=(t,x,c)=>{const e=doc.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e;};
 const h=el('h2',title);h.id='gopv-dlg-t';d.append(h);const body=el('div',null,'gopv-dlg-b');
 for(const p of out){if(Array.isArray(p)){const u=el('ul');for(const x of p)u.append(el('li',x));body.append(u);}else body.append(el('p',p));}
 let inp=null;if(q.kind==='prompt'){inp=el('input');inp.type='text';inp.value=o.value||'';inp.maxLength=o.max||200;inp.setAttribute('aria-label',title);body.append(inp);}
 if(body.childNodes.length)d.append(body);
 const f=el('div',null,'gopv-dlg-f'),no=el('button',o.no||'Annulla','ds-btn sec'),si=el('button',o.ok||(q.kind==='say'?'Ho capito':'Conferma'),'ds-btn'+(o.danger?' danger':''));
 no.type=si.type='button';no.dataset.dlg='no';si.dataset.dlg='si';if(q.kind!=='say')f.append(no);f.append(si);d.append(f);
 d.__msg=q.msg;d.__kind=q.kind;
 const end=v=>{if(open!==d)return;open=null;const back=d.__back;try{d.close();}catch(_){}d.remove();try{if(back?.isConnected)back.focus({preventScroll:true});}catch(_){}
  q.done(v);if(!open)next();};
 si.onclick=()=>end(q.kind==='prompt'?inp.value:true);no.onclick=()=>end(q.kind==='prompt'?null:false);
 d.addEventListener('cancel',e=>{e.preventDefault();end(q.kind==='prompt'?null:q.kind==='say');});
 // I tasti restano nella finestra: le scorciatoie del programma (Annulla, Copia…) non devono agire sotto.
 d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'&&inp&&e.target===inp){e.preventDefault();si.click();}});
 d.__focus=()=>(inp||(o.danger?no:si)).focus();return d;}
function next(){if(open||!queue.length)return;const q=queue.shift(),d=build(q);open=d;d.__back=doc.activeElement;doc.body.append(d);d.showModal();d.__focus();}
function push(kind,msg,opz){return new Promise(done=>{queue.push({kind,msg:String(msg??''),opz:opz||{},done});next();});}
const page=()=>!!(doc?.body&&root.HTMLDialogElement&&!root.__gopv92Dry);
const old=(k,m,v)=>typeof root[k]==='function'?root[k](m,v):k==='confirm';
const ask=(msg,opz)=>page()?push('ask',msg,opz):Promise.resolve(!!old('confirm',msg));
const prompt=(msg,opz)=>page()?push('prompt',msg,opz):Promise.resolve(old('prompt',msg,opz?.value||''));
const say=(msg,opz)=>page()?push('say',msg,opz):Promise.resolve(old('alert',msg));
function gate(msg,opz,si,no){
 if(!page())return !!old('confirm',msg);
 if(pass===msg){pass=null;return true;}
 // Doppio clic: la stessa domanda già aperta non si ripete.
 if(open?.__msg===msg||queue.some(q=>q.msg===msg))return false;
 push('ask',msg,opz).then(v=>{if(!v)return no?.();pass=msg;try{return si?.();}finally{pass=null;}}).catch(e=>{console.error('conferma',e);root.alert?.('Operazione non riuscita: '+e.message);});
 return false;}
root.GOPVDialog={ask,prompt,say,gate,parts};
if(typeof module==='object'&&module.exports)module.exports=root.GOPVDialog;
})(typeof window!=='undefined'?window:globalThis);
