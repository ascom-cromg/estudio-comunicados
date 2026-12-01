'use strict';
import test from 'node:test';
import assert from 'node:assert/strict';
import {HoursModel} from '../dist/hours-model.js';
const {summarize,joinLabels,isGenericTheme}=HoursModel;

function verifyCoverage(columns,rows,view) {
  assert.equal(view.complete,true);
  const restored=rows.map(()=>columns.map(()=>undefined));
  const put=(row,column,value)=>{assert.equal(restored[row][column],undefined,'Each cell must occur exactly once');restored[row][column]=value;};
  view.shared.forEach(entry=>rows.forEach((_,row)=>entry.columns.forEach(column=>put(row,column,entry.value))));
  view.groups.forEach(group=>group.entries.forEach(entry=>group.rows.forEach(row=>entry.columns.forEach(column=>put(row,column,entry.value)))));
  assert.deepEqual(restored,rows.map(row=>row.cells.map(value=>value.trim())));
}

test('common dates are shown once and exception scopes retain every selected delegation',()=>{
  const columns=['15/12','16/12','17/12'];
  const rows=[{name:'Sede (BH)',cells:['Normal','Fechado','Normal']},{name:'Alfenas',cells:['Normal','Fechado','Normal']},{name:'Divinópolis',cells:['Até 15h','Fechado','Normal']}];
  const view=summarize(columns,rows,['Sede (BH)','Alfenas','Divinópolis','Almenara']);
  verifyCoverage(columns,rows,view);
  assert.equal(view.reduced,true);assert.equal(view.fullScope,false);
  assert.equal(view.displayCount,4);assert.equal(view.originalCount,9);
  assert.deepEqual(view.groups.map(group=>group.names),[['Sede (BH)','Alfenas'],['Divinópolis']]);
});

test('identical dates stay explicit and never become an inferred date range',()=>{
  const columns=['15/12','17/12','22/12'];
  const rows=[{name:'Alfenas',cells:['Fechado','Normal','Fechado']}];
  const view=summarize(columns,rows);verifyCoverage(columns,rows,view);
  assert.deepEqual(view.shared[0].columns,[0,2]);
  assert.equal(joinLabels(view.shared[0].columns.map(index=>columns[index])),'15/12 e 22/12');
});

test('all-selected claim requires the exact catalogue and does not include hidden rows',()=>{
  const catalogue=['Sede (BH)','Alfenas','Almenara'];
  const rows=catalogue.map(name=>({name,cells:['Fechado']}));
  const view=summarize(['16/12'],rows,catalogue);verifyCoverage(['16/12'],rows,view);
  assert.equal(view.fullScope,true);assert.equal(view.displayCount,1);
  assert.equal(summarize(['16/12'],rows.slice(0,2),catalogue).fullScope,false);
  assert.equal(summarize(['16/12'],[rows[0],rows[1],rows[1]],catalogue).fullScope,false);
});

test('different attendance wording and all custom text remain distinct',()=>{
  const columns=['Manhã','Tarde'];
  const rows=[{name:'A',cells:['Normal','Atendimento remoto <a>']},{name:'B',cells:['Aberto','Atendimento remoto <a>']},{name:'C',cells:['normal','Atendimento remoto <a>']}];
  const view=summarize(columns,rows);verifyCoverage(columns,rows,view);
  assert.equal(view.groups.length,3);assert.equal(view.shared[0].value,'Atendimento remoto <a>');
});

test('unique schedules and incomplete inputs never produce a lossy summary',()=>{
  const columns=['Data 1','Data 2'];
  const rows=[{name:'A',cells:['Normal','Fechado']},{name:'B',cells:['Até 15h','Atendimento remoto']}];
  const view=summarize(columns,rows);verifyCoverage(columns,rows,view);assert.equal(view.reduced,false);
  assert.equal(summarize(columns,[{name:'A',cells:['Normal','']}]).complete,false);
  assert.equal(summarize([''],rows).complete,false);assert.equal(summarize(columns,[]).complete,false);
});

test('only generic heading labels are suppressed, not a specific reason or service',()=>{
  assert.equal(isGenericTheme(' Horário de funcionamento '),true);
  assert.equal(isGenericTheme('Funcionamento das delegacias'),true);
  assert.equal(isGenericTheme('Funcionamento em Alfenas — capacitação'),false);
});

test('all small schedule combinations reconstruct without omission or overlap',()=>{
  const columns=['15/12','16/12','17/12'],values=['Normal','Fechado','Até 15h'];
  for(let seed=0;seed<729;seed++){
    let value=seed;
    const rows=['A','B'].map(name=>({name,cells:columns.map(()=>{const cell=values[value%3];value=Math.floor(value/3);return cell;})}));
    verifyCoverage(columns,rows,summarize(columns,rows));
  }
});

function verifyDateCoverage(columns,rows) {
  const view=HoursModel.byDate(columns,rows);
  const restored=rows.map(()=>columns.map(()=>undefined));
  view.cards.forEach(card=>card.entries.forEach(entry=>entry.rows.forEach(row=>card.columns.forEach(column=>{
    assert.equal(restored[row][column],undefined,'A date band must not repeat an attendance');
    restored[row][column]=entry.value;
  }))));
  assert.deepEqual(restored,rows.map(row=>row.cells.map(value=>value.trim())));
  return view;
}

test('date bands keep special hours attached to their exact delegations',()=>{
  const columns=['15/12','16/12','22/12'];
  const rows=[{name:'Sede (BH)',cells:['Normal','Fechado','Normal']},{name:'Alfenas',cells:['Normal','Fechado','Normal']},{name:'Divinópolis',cells:['Até 15h','Fechado','Até 15h']}];
  const view=verifyDateCoverage(columns,rows);
  assert.deepEqual(view.cards.map(card=>card.columns),[[0,2],[1]]);
  assert.deepEqual(view.cards[0].entries.map(entry=>entry.names),[['Sede (BH)','Alfenas'],['Divinópolis']]);
  assert.equal(view.displayCount,3);
  assert.equal(HoursModel.byDate(columns,[{name:'A',cells:['Normal','','Normal']}]).complete,false);
});

test('all date-band combinations preserve every cell including custom wording',()=>{
  const columns=['15/12','16/12','22/12'],values=['Normal','Fechado','Até 15h'];
  for(let seed=0;seed<729;seed++){
    let value=seed;
    const rows=['A','B'].map(name=>({name,cells:columns.map(()=>{const cell=values[value%3];value=Math.floor(value/3);return cell;})}));
    verifyDateCoverage(columns,rows);
  }
  const view=verifyDateCoverage(['Manhã'],[{name:'A',cells:['Normal']},{name:'B',cells:['Aberto']},{name:'C',cells:['Atendimento remoto <a>']}]);
  assert.equal(view.cards[0].entries.length,3);
});
