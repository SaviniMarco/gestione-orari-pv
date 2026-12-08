// Uso: node fattibilita_programma.js input.json -> JSON {analisi, ore_nette:{nome:h}} (controllo fattibilita' del programma)
const fs=require('fs'),path=require('path');
const F=require(path.join(__dirname,'..','..','app','feasibility92.js'));
const p=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const M=F.model(p);
process.stdout.write(JSON.stringify({analisi:F.analyze(p),livelli:F.analyzeLevels(p),copertura:F.groupCoverage(p),ore_nette:Object.fromEntries(M.emps.map(e=>[e.nome,M.netHours(e)]))}));
