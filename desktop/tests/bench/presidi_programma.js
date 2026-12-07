// Uso: node presidi_programma.js stato.json payload.json -> payload con i reparti compilati dal programma (presidi95.js)
// stato.json: {week_start, gruppi_presidio:[... con presidio_v95 ...]} come in D.
const fs=require('fs'),path=require('path');
const P=require(path.join(__dirname,'..','..','app','presidi95.js'));
const D=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),pl=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
process.stdout.write(JSON.stringify(P.compilePayload(D,pl)));
