// Uso: node coperture_programma.js input.json decisioni.json -> payload con le decisioni del direttore applicate
// (stessa funzione usata dall'esportazione reale: GOPV92Coverage.applyToPayload). decisioni = {coperture:[], minimi:[]}
const fs=require('fs'),path=require('path');
const p=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),dec=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const w=p.week_start||'W';globalThis.D={week_start:w,coperture_forzate_v92:{[w]:dec.coperture||[]},minimi_fascia_v92:{[w]:dec.minimi||[]}};
require(path.join(__dirname,'..','..','app','feasibility92.js'));
const C=require(path.join(__dirname,'..','..','app','coverage92.js'))||globalThis.GOPV92Coverage;
process.stdout.write(JSON.stringify((C.applyToPayload?C:globalThis.GOPV92Coverage).applyToPayload(p)));
