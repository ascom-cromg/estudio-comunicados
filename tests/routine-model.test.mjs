import test from 'node:test';
import assert from 'node:assert/strict';
import {RoutineModel as model} from '../dist/routine-model.js';

const morning={start:'08:00',end:'12:00',status:'open',description:'Atendimento ao público'};
const lunch={start:'12:00',end:'13:00',status:'closed',description:'Intervalo para almoço'};
const afternoon={start:'13:00',end:'17:00',status:'open',description:'Atendimento ao público'};

test('only identical hours and descriptions share the white delegation heading',()=>{
  const schedules=[{name:'Sede (BH)',periods:[morning,lunch,afternoon]},{name:'Alfenas',periods:[morning,lunch,afternoon]},{name:'Divinópolis',periods:[morning]}];
  const grouped=model.group(['Sede (BH)','Alfenas','Divinópolis'],schedules);
  assert.equal(grouped.complete,true);
  assert.deepEqual(grouped.groups.map(group=>group.names),[['Sede (BH)','Alfenas'],['Divinópolis']]);
  assert.deepEqual(grouped.groups[0].periods,[morning,lunch,afternoon]);
  assert.equal(model.group(['Sede (BH)'],schedules,['Sede (BH)','Alfenas']).fullScope,false);
  assert.equal(model.group(['Sede (BH)','Alfenas'],schedules,['Sede (BH)','Alfenas']).fullScope,true);
});

test('incomplete times, reversed intervals and overlaps block the art',()=>{
  for(const periods of [[],[{...morning,start:''}],[{...morning,start:'24:00'}],[{...morning,end:'07:00'}],[morning,{...lunch,start:'11:59'}],[afternoon,morning]])assert.notEqual(model.validate(periods),'');
  assert.equal(model.validate([morning,lunch,afternoon]),'');
  // Gaps are allowed and must never be filled by an inferred open/closed period.
  assert.equal(model.validate([morning,afternoon]),'');
  assert.equal(model.group(['Alfenas'],[]).complete,false);
});

test('normalization keeps unselected schedules and limits malformed imported data',()=>{
  const normalized=model.normalize([{name:'Alfenas',periods:[morning,lunch]},{name:'Muriaé',periods:[afternoon]},{name:'Alfenas',periods:[]},{name:'',periods:[]}]);
  assert.equal(normalized.length,2);
  assert.deepEqual(model.group(['Alfenas'],normalized).groups[0].periods,[morning,lunch]);
  assert.deepEqual(normalized[1].periods,[afternoon]);
  assert.deepEqual(model.normalize(null),[]);
});
