(function(root){
'use strict';
function parse(value){
 if(typeof value==='number')return Number.isFinite(value)?value:NaN;
 let s=String(value??'').trim().replace(/[\u00a0\u202f]/g,' ');
 if(s.includes(' ')){if(!/^[+-]?\d{1,3}(?: \d{3})+(?:[,.]\d+)?$/.test(s))return NaN;s=s.replace(/ /g,'');}
 if(!s)return null;
 if(s.includes(',')&&s.includes('.')){
  const decimal=s.lastIndexOf(',')>s.lastIndexOf('.')?',':'.';
  const group=decimal===','?'.':',';
  const parts=s.split(decimal);
  if(parts.length!==2||!new RegExp('^[+-]?\\d{1,3}(?:'+(group==='.'?'\\.':',')+'\\d{3})+$').test(parts[0]))return NaN;
  s=parts[0].split(group).join('')+'.'+parts[1];
 }else s=s.replace(',','.');
 return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)&&Number.isFinite(Number(s))?Number(s):NaN;
}
const formatters=new Map();
function format(v,min=2,max=10){
 if(v==null)return '';
 const key=min+'|'+max;let f=formatters.get(key);
 if(!f){f=new Intl.NumberFormat('it-IT',{useGrouping:false,minimumFractionDigits:min,maximumFractionDigits:max});formatters.set(key,f);}
 return f.format(Number(v));
}

function allocate(slots,budget,min){
 budget=Math.max(0,budget||0);min=Math.max(0,min||0);
 const observed=slots.filter(x=>x.weight!=null),mean=observed.length?observed.reduce((a,x)=>a+x.weight,0)/observed.length:0;
 const s=slots.map(x=>({...x,missing:x.weight==null,weight:x.weight??mean,hours:Math.min(x.cap,min)*x.duration,limit:x.cap*x.duration}));
 const floor=s.reduce((a,x)=>a+x.hours,0);
 if(floor>budget)for(const x of s)x.hours*=budget/floor;
 let left=Math.max(0,budget-s.reduce((a,x)=>a+x.hours,0));
 let active=s.filter(x=>x.limit-x.hours>1e-10);
 while(left>1e-9&&active.length){
  const total=active.reduce((a,x)=>a+(x.weight>0?x.weight:0),0);
  const weight=x=>total>0?Math.max(0,x.weight||0):x.duration;
  const denom=total||active.reduce((a,x)=>a+x.duration,0);
  const fixed=active.filter(x=>left*weight(x)/denom>=x.limit-x.hours);
  if(!fixed.length){for(const x of active)x.hours+=left*weight(x)/denom;break;}
  for(const x of fixed){left-=x.limit-x.hours;x.hours=x.limit;}
  active=active.filter(x=>!fixed.includes(x));
 }
 return {values:Object.fromEntries(s.map(x=>[x.key,x.hours/x.duration])),distributed:s.reduce((a,x)=>a+x.hours,0),missing:s.filter(x=>x.missing).length,minimumShort:s.filter(x=>x.hours+1e-8<min*x.duration).length};
}
function patch(a,b){
 if(a.nodeType!==b.nodeType||a.nodeName!==b.nodeName){a.replaceWith(b.cloneNode(true));return;}
 if(a.nodeType===3||a.nodeType===8){if(a.data!==b.data)a.data=b.data;return;}
 if(a.nodeType!==1)return;
 const focused=a===document.activeElement, input=a.tagName==='INPUT';
 for(const attr of [...a.attributes])if(!b.hasAttribute(attr.name)&&!(input&&attr.name==='aria-invalid')&&!(a.tagName==='DETAILS'&&attr.name==='open'))a.removeAttribute(attr.name);
 for(const attr of [...b.attributes])if(!(focused&&input&&attr.name==='value')&&!(a.tagName==='DETAILS'&&attr.name==='open')&&a.getAttribute(attr.name)!==attr.value)a.setAttribute(attr.name,attr.value);
 if(input){if(!focused&&a.getAttribute('aria-invalid')!=='true'&&a.value!==b.value)a.value=b.value;return;}
 if(a.tagName==='CANVAS')return;
 const children=[...b.childNodes];
 for(let i=0;i<children.length;i++){if(a.childNodes[i])patch(a.childNodes[i],children[i]);else a.append(children[i].cloneNode(true));}
 while(a.childNodes.length>children.length)a.lastChild.remove();
}
function content(panel,html){
 let box=panel.querySelector(':scope > #prod85-content');
 if(!box){panel.innerHTML='';box=document.createElement('div');box.id='prod85-content';panel.append(box);box.innerHTML=html;return;}
 const next=document.createElement('div');next.id=box.id;next.innerHTML=html;patch(box,next);
}
const api={parse,format,allocate,content};
 if(typeof module!=='undefined')module.exports=api;else root.GOPV85=api;
})(typeof window!=='undefined'?window:globalThis);
