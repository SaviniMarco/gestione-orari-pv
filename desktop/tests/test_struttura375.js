'use strict';
// Revisione straordinaria 17/12 (blocco A, docs/MAPPA_DIPENDENZE.md): guardia strutturale sul codice dell'app.
// Fallisce se compaiono ID HTML duplicati nel markup, gestori onclick/U.go verso funzioni inesistenti, o nuovi livelli
// di patch sulle funzioni globali già ridefinite più volte (limiti = situazione del 17/12).
const a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const B=path.join(__dirname,'..','app'),html=fs.readFileSync(path.join(B,'index.html'),'utf8');
const js=fs.readdirSync(B).filter(f=>f.endsWith('.js')).map(f=>fs.readFileSync(path.join(B,f),'utf8'));
const inline=[...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const all=inline.join('\n')+'\n'+js.join('\n');
const markup=html.replace(/<script[\s\S]*?<\/script>/g,'');const ids={};for(const m of markup.matchAll(/\sid="([^"$`{}]+)"/g))ids[m[1]]=(ids[m[1]]||0)+1;
a.deepEqual(Object.keys(ids).filter(k=>ids[k]>1),[],'ID HTML duplicati');
const defined=new Set([...all.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g),...all.matchAll(/(?:window|root)\.([A-Za-z_$][\w$]*)\s*=/g),...all.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function|\()/g)].map(m=>m[1]));
const calls=new Set([...html.matchAll(/on(?:click|change|input)="(?:[^"]*?;)?\s*([A-Za-z_$][\w$]*)\(/g),...all.matchAll(/on(?:click|change|input)=\\?"(?:[^"]*?;)?\s*([A-Za-z_$][\w$]*)\(/g),...all.matchAll(/U\.go\('([A-Za-z_$][\w$]*)'/g)].map(m=>m[1]));
const BUILTIN=new Set(['alert','confirm','prompt','event','this','document','window','setTimeout','if','return','JSON','Number','String','parseInt','parseFloat','Math','encodeURIComponent','location','history','print','open','close','GOPVDesktop','navigator','console','Object','Array']);
a.deepEqual([...calls].filter(c=>!defined.has(c)&&!BUILTIN.has(c)).sort(),[],'pulsanti verso funzioni inesistenti');
const count=n=>[...all.matchAll(new RegExp('window\\.'+n.replace('$','\\$')+'\\s*=\\s*(?:async\\s+)?function','g'))].length;
const LIMIT={buildTabs:10,_v62PrepareExportData:8,switchTab:7,v63BuildMaster:7,_schExportJSON:5,setMod:5,v63ApplyMaster:5,renderDashboard:4,salvaMaster:4,salvaFile:3,_v61EnsureRules:3,_v62UpdateRotazioniHistory:3,v63SetWeekStatus:2};
const over=Object.entries(LIMIT).filter(([n,l])=>count(n)>l).map(([n,l])=>n+' '+count(n)+'>'+l);
a.deepEqual(over,[],'nuovi livelli di patch: consolidare invece di aggiungere un altro wrapper');
console.log(`PASS struttura: 0 ID duplicati nel markup, ${calls.size} gestori tutti definiti, nessun nuovo livello di patch su ${Object.keys(LIMIT).length} funzioni ridefinite`);
