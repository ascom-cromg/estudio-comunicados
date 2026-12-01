'use strict';

export const HoursModel = (()=>{
  const clean = value => typeof value==='string' ? value.trim() : '';
  const textKey = value => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const genericThemes = new Set(['funcionamento','funcionamento das delegacias','horario de funcionamento','atencao ao horario de funcionamento']);

  function groupDates(indices,cells) {
    const entries=new Map();
    indices.forEach(index=>{
      const value=clean(cells[index]);
      if(!entries.has(value))entries.set(value,{value,columns:[]});
      entries.get(value).columns.push(index);
    });
    return [...entries.values()];
  }

  function summarize(columns,rows,catalogue=[]) {
    const originalCount=rows.length*columns.length;
    const complete=columns.length>0&&rows.length>0&&columns.every(clean)&&rows.every(row=>clean(row.name)&&columns.every((_,i)=>clean(row.cells?.[i])));
    const view={complete,reduced:false,originalCount,displayCount:originalCount,shared:[],groups:[],fullScope:false};
    if(!complete)return view;
    // Compare exact trimmed values. In particular, "Normal" and "Aberto"
    // remain distinct; custom attendance text is never interpreted.
    const common=[],remaining=[];
    columns.forEach((_,index)=>{
      (rows.every(row=>clean(row.cells[index])===clean(rows[0].cells[index]))?common:remaining).push(index);
    });
    view.shared=groupDates(common,rows[0].cells);
    const groups=new Map();
    if(remaining.length)rows.forEach((row,index)=>{
      const key=JSON.stringify(remaining.map(column=>clean(row.cells[column])));
      if(!groups.has(key))groups.set(key,{rows:[],names:[],entries:groupDates(remaining,row.cells)});
      groups.get(key).rows.push(index);groups.get(key).names.push(clean(row.name));
    });
    view.groups=[...groups.values()];
    view.displayCount=view.shared.length+view.groups.reduce((count,group)=>count+group.entries.length,0);
    view.reduced=view.displayCount<originalCount;
    const selected=new Set(rows.map(row=>clean(row.name)));
    view.fullScope=catalogue.length>0&&rows.length===catalogue.length&&selected.size===catalogue.length&&catalogue.every(name=>selected.has(name));
    return view;
  }

  function joinLabels(labels) {
    if(labels.length<2)return labels[0]||'';
    return labels.slice(0,-1).join(', ')+' e '+labels.at(-1);
  }

  function byDate(columns,rows,catalogue=[]) {
    const summary=summarize(columns,rows,catalogue);
    const result={complete:summary.complete,fullScope:summary.fullScope,originalCount:summary.originalCount,displayCount:0,cards:[]};
    if(!result.complete)return result;
    const patterns=new Map();
    columns.forEach((_,column)=>{
      // Only dates with exactly the same attendance for every selected row
      // can share a card. Keep the explicit dates; never infer a date range.
      const key=JSON.stringify(rows.map(row=>clean(row.cells[column])));
      if(patterns.has(key)){patterns.get(key).columns.push(column);return;}
      const values=new Map();
      rows.forEach((row,index)=>{
        const value=clean(row.cells[column]);
        if(!values.has(value))values.set(value,{value,rows:[],names:[]});
        values.get(value).rows.push(index);values.get(value).names.push(clean(row.name));
      });
      const card={columns:[column],entries:[...values.values()]};
      patterns.set(key,card);result.cards.push(card);
    });
    result.displayCount=result.cards.reduce((count,card)=>count+card.entries.length,0);
    return result;
  }

  return {summarize,byDate,joinLabels,isGenericTheme:value=>genericThemes.has(textKey(value)),sameText:(a,b)=>textKey(a)===textKey(b)};
})();

