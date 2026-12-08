const a=require('node:assert/strict'),P=require('../app/productivity86'),vm=require('node:vm'),fs=require('fs');
for(const [v,x] of [['1.420',1420],['1.200',1200],['1.234.567',1234567],['1.420,25',1420.25],['1,420',1.420],['0.125',.125],['80.5',80.5],[1.420,1.420],['',null]])for(const k of ['traffic','itMoney'])a.equal(P.numeric(v,k),x);
a.equal(P.numeric('9.750','decimal'),9.75);a.equal(P.numeric('1.420','traffic','en'),1.42);
const mod=[['GOPV86-PROD-1'],['Anno',2026],['Negozio','X']],doc={Modello:mod,Ingressi:[P.extraHeaders.Ingressi,[1,'10:00','1.420',1.42]]};
const rows=P.changeSet(doc,P.book({}),2026,'X',()=>[540,1260]);a.deepEqual(rows.map(x=>x.value.value),[1420,1.42]);
const html=fs.readFileSync('app/index.html','utf8'),code=html.match(/function _schHandlePaste\(ev\)\{[\s\S]*?\n\}/)[0],cfg={};let input='2\t3',alerts=0;
const ctx={GOPV86:P,document:{activeElement:{dataset:{g:'LUN',k:'10:00'},classList:{contains:()=>true},closest:()=>({querySelector:()=>true})}},_schCfg:()=>cfg,setMod(){},_schBuildCassaGrid(){},alert(){alerts++},event:{preventDefault(){},clipboardData:{getData:()=>input}}};
vm.runInNewContext(code,ctx);const run=()=>vm.runInNewContext('_schHandlePaste(event)',ctx);run();a.equal(cfg.cassa_bdg.MAR['10:00'],3);a.equal(cfg.presidio_bdg,undefined);input='5\t1.420';run();a.equal(alerts,1);a.equal(cfg.cassa_bdg.LUN['10:00'],2);input='2,5';run();a.equal(alerts,2);
console.log('PASS separatori per tipo, archivio XLSX testo/numero, presidio cassa separato e rifiuto atomico');
const totals=[
['616 640 534 368 494 826 46',3524],
['954 942 752 484 674 1.420 1.518',6744],
['884 936 776 378 588 1.478 1.642',6682],
['664 674 510 264 424 814 934',4284],
['540 570 464 294 368 660 664',3560],
['828 840 642 428 570 1.042 1.200',5550],
['1.224 1.112 848 478 840 1.632 1.642',7776],
['1.168 1.148 904 552 948 1.868 1.884',8472],
['1.310 1.086 922 580 960 1.716 1.680',8254],
['1.080 948 686 556 720 1.092 1.088',6170],
['376 288 260 226 286 412 378',2226],
['2 _ _ _ _ 2 8',12]
];for(const [row,sum] of totals)a.equal(row.split(' ').map(x=>P.numeric(x==='_'?'':x,'traffic')).reduce((n,x)=>n+(x??0),0),sum);
console.log('PASS 12 totali orari trascritti dalla schermata Excel');
