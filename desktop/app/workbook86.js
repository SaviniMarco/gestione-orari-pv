(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;else root.GOPVXlsx86=api;})(globalThis,function(){
'use strict';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships';
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const col=i=>i<26?String.fromCharCode(65+i):col(Math.floor(i/26)-1)+col(i%26);
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
async function write(tables,Zip=globalThis.JSZip,type='blob'){
 const zip=new Zip(), names=Object.keys(tables);
 zip.file('[Content_Types].xml',declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+names.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>');
 zip.file('_rels/.rels',declaration+'<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file('xl/workbook.xml',declaration+'<workbook xmlns="'+NS+'" xmlns:r="'+R+'"><sheets>'+names.map((n,i)=>'<sheet name="'+xml(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
 zip.file('xl/_rels/workbook.xml.rels',declaration+'<Relationships xmlns="'+P+'">'+names.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+R+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="style" Type="'+R+'/styles" Target="styles.xml"/></Relationships>');
 zip.file('xl/styles.xml',declaration+'<styleSheet xmlns="'+NS+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00##"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF20364D"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE6F4FF"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyNumberFormat="1" applyProtection="1"><protection locked="0"/></xf><xf numFmtId="49" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyNumberFormat="1" applyProtection="1"><protection locked="0"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
 names.forEach((name,ix)=>{
  const rows=tables[name], numStart=name==='Budget'||name==='Consuntivo'?4:name==='Ingressi'?2:-1, numEnd=name==='Ingressi'?8:rows[0].length-1;
  const wide=name==='Istruzioni'?'<col min="1" max="1" width="115" customWidth="1"/>':name==='Modello'?'<col min="1" max="1" width="28" customWidth="1"/><col min="2" max="2" width="38" customWidth="1"/>':'<col min="1" max="'+(name==='Ingressi'?9:Math.max(1,rows[0].length))+'" width="19" customWidth="1"/>'+(name==='Ingressi'?'<col min="10" max="23" hidden="1" width="12" customWidth="1"/>':'');
  const data=rows.map((row,i)=>'<row r="'+(i+1)+'">'+Array.from({length:row.length},(_,j)=>{
   const v=row[j],editable=i>0&&(numStart>=0&&j>=numStart&&j<=numEnd||name==='Eventi'||name==='Modello'&&i===4&&j===1);
   const style=i===0?1:editable?(name==='Eventi'&&j!==2?3:2):0,ref=col(j)+(i+1);
   if(v==null||v==='')return '<c r="'+ref+'" s="'+style+'"/>';
   if(typeof v==='number'&&Number.isFinite(v))return '<c r="'+ref+'" s="'+style+'"><v>'+v+'</v></c>';
   return '<c r="'+ref+'" t="inlineStr" s="'+style+'"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
  }).join('')+'</row>').join('');
  const protection=name==='Eventi'?'':'<sheetProtection sheet="1" objects="1" scenarios="1"/>';
  const val=numStart>=0&&rows.length>1?'<dataValidations count="1"><dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" error="Inserire un numero non negativo." sqref="'+col(numStart)+'2:'+col(numEnd)+rows.length+'"><formula1>0</formula1></dataValidation></dataValidations>':'';
  zip.file('xl/worksheets/sheet'+(ix+1)+'.xml',declaration+'<worksheet xmlns="'+NS+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+wide+'</cols><sheetData>'+data+'</sheetData>'+protection+val+'</worksheet>');
 });
 return zip.generateAsync({type,compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
async function read(bytes,Zip=globalThis.JSZip,Parser=globalThis.DOMParser){
 if(bytes.byteLength>8*1024*1024)throw Error('File Excel troppo grande (massimo 8 MB).');
 const z=await Zip.loadAsync(bytes), all=(d,k)=>Array.from(d.getElementsByTagNameNS('*',k)), direct=(d,k)=>Array.from(d.children||[]).filter(n=>n.localName===k);
 const parse=async path=>{
  const f=z.file(path);if(!f)throw Error('Parte del modello mancante: '+path);
  const raw=await new Promise((ok,fail)=>{let n=0,s='';const st=f.internalStream('string');st.on('data',v=>{n+=v.length;if(n>8e6){st.pause();fail(Error('Foglio Excel troppo grande.'));}else s+=v;}).on('end',()=>ok(s)).on('error',fail).resume();});
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('XML Excel non valido.');
  const d=new Parser().parseFromString(raw,'application/xml');if(all(d,'parsererror').length)throw Error('XML Excel non leggibile.');return d;
 };
 const text=n=>all(n,'t').map(t=>t.textContent).join('');
 const shared=z.file('xl/sharedStrings.xml')?all(await parse('xl/sharedStrings.xml'),'si').map(text):[];
 const wb=await parse('xl/workbook.xml'), rel=await parse('xl/_rels/workbook.xml.rels'), out={};
 for(const sh of all(wb,'sheet')){
  const name=sh.getAttribute('name');if(!['Modello','Budget','Consuntivo','Ingressi','Eventi'].includes(name))continue;
  if(Object.hasOwn(out,name))throw Error('Foglio duplicato: '+name);
  const id=sh.getAttributeNS(R,'id'), target=all(rel,'Relationship').find(r=>r.getAttribute('Id')===id&&r.getAttribute('TargetMode')!=='External')?.getAttribute('Target')||'';
  const p=target.startsWith('/')?target.slice(1):'xl/'+target;
  if(!/^xl\/worksheets\/[\w.-]+\.xml$/.test(p))throw Error('Riferimento Excel non supportato.');
  const rows=all(await parse(p),'row');if(rows.length>1500)throw Error('Troppe righe nel foglio '+name);
  out[name]=rows.map(r=>{
   const a=[];for(const c of direct(r,'c')){
    const cap=/^([A-Z]{1,2})\d+$/.exec(c.getAttribute('r'));if(!cap)continue;
    const i=[...cap[1]].reduce((n,k)=>n*26+k.charCodeAt(0)-64,0)-1;
    if(i>22){if((name==='Ingressi'||name==='Eventi')&&c.children.length)throw Error(name+' '+c.getAttribute('r')+': colonna inattesa.');continue;}
    const t=c.getAttribute('t'),v=direct(c,'v')[0]?.textContent??'';
    if(t==='e'||direct(c,'f').length)throw Error(name+' '+c.getAttribute('r')+': incolla valori senza formule o errori Excel.');
    a[i]=t==='s'?shared[+v]??'':t==='inlineStr'?text(c):(!t||t==='n')&&v!==''?Number(v):v;
   }return Array.from(a,x=>x??'');
  });
 }
 return out;
}
return {write,read};
});
