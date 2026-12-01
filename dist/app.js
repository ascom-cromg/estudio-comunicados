'use strict';
import {HoursModel} from './hours-model.js';
import {RoutineModel} from './routine-model.js';
import {drawRoutine} from './routine-renderer.js';

const $ = id => document.getElementById(id);
const CURRENT_KEY = 'cromg-comunicados-current-v1';
const DRAFTS_KEY = 'cromg-comunicados-drafts-v1';
const FONT = 'Montserrat, Arial, sans-serif';
const DELEGACIAS = ['Sede (BH)', 'Alfenas', 'Almenara', 'Diamantina', 'Divinópolis', 'Governador Valadares', 'Ipatinga', 'Juiz de Fora', 'Lavras', 'Montes Claros', 'Muriaé', 'Patos de Minas', 'Teófilo Otoni', 'Três Corações', 'Uberaba', 'Uberlândia'];
const delegaciaName = name => name === 'Sede' ? 'Sede (BH)' : name === 'Gov. Valadares' ? 'Governador Valadares' : name;
const defaults = {
  version: 1, mode: 'text', format: 'feed', theme: '',
  title: 'Informações importantes para você',
  body: 'O CRO-MG mantém seu compromisso com a orientação e o atendimento aos profissionais da Odontologia.\n\nInsira aqui as informações do seu comunicado e confira a prévia ao lado.',
  intro: 'Confira o funcionamento das delegacias e da Sede (BH) do CRO-MG nas datas indicadas abaixo.',
  note: '', alignment: 'center', position: 'center', textScale: 100, quality: 1, hoursView: 'auto',
  hoursTemplate: 'dates', routinePeriod: '', routineSchedules: [],
  columns: ['Data 1', 'Data 2', 'Data 3'],
  columnDates: ['', '', ''],
  rows: [
    { name: 'Sede (BH)', cells: ['Normal', 'Fechado', 'Normal'] },
    { name: 'Alfenas', cells: ['Normal', 'Fechado', 'Normal'] },
    { name: 'Divinópolis', cells: ['Até 15h', 'Fechado', 'Normal'] },
    { name: 'Juiz de Fora', cells: ['Normal', 'Fechado', 'Normal'] },
    { name: 'Montes Claros', cells: ['Normal', 'Fechado', 'Normal'] }
  ],
  hiddenRows: []
};
const clone = value => JSON.parse(JSON.stringify(value));
let storageOK = true;
let ready = false;
let renderTimer;
let toastTimer;
let blocking = false;
let state = clone(defaults);
let drafts = [];
const canvas = $('artboard');
const ctx = canvas.getContext('2d');
const background = new Image();
const hoursFeed = new Image();
const hoursStory = new Image();
const routineBackground = new Image();
let routineTarget='';

function normalize(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Projeto inválido');
  const s = clone(defaults);
  const limits = { theme:54, title:220, body:1200, intro:450, note:160 };
  for (const [key, limit] of Object.entries(limits)) if (typeof value[key] === 'string') s[key] = value[key].slice(0, limit);
  s.mode = value.mode === 'table' ? 'table' : 'text';
  s.format = value.format === 'story' ? 'story' : 'feed';
  s.alignment = value.alignment === 'left' ? 'left' : 'center';
  s.position = value.position === 'top' ? 'top' : 'center';
  s.textScale = Math.min(120, Math.max(80, Number(value.textScale) || 100));
  s.quality = Number(value.quality) === 2 ? 2 : 1;
  s.hoursView = value.hoursView === 'table' ? 'table' : 'auto';
  s.hoursTemplate = value.hoursTemplate === 'routine' ? 'routine' : 'dates';
  s.routinePeriod = typeof value.routinePeriod==='string'?value.routinePeriod.slice(0,70):'';
  s.routineSchedules = RoutineModel.normalize(value.routineSchedules);
  if (Array.isArray(value.columns) && value.columns.length >= 1 && value.columns.length <= 5 && value.columns.every(x=>typeof x === 'string')) {
    s.columns = value.columns.map(x=>x.slice(0,24));
  }
  s.columnDates = s.columns.map((_,i)=>validDate(value.columnDates?.[i]) ? value.columnDates[i] : '');
  const normalizeRows = rows => rows.map(row=>({ name:typeof row?.name === 'string' ? delegaciaName(row.name.slice(0,50)) : '', cells:s.columns.map((_,i)=>typeof row?.cells?.[i] === 'string' ? row.cells[i].slice(0,50) : '') }));
  if (Array.isArray(value.rows) && value.rows.length <= 50) s.rows = normalizeRows(value.rows);
  if (Array.isArray(value.hiddenRows) && value.hiddenRows.length <= 50) s.hiddenRows = normalizeRows(value.hiddenRows);
  return s;
}

try {
  const saved = localStorage.getItem(CURRENT_KEY);
  if (saved) state = normalize(JSON.parse(saved));
  const savedDrafts = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '[]');
  if (Array.isArray(savedDrafts)) drafts = savedDrafts.filter(d=>typeof d.id==='string'&&typeof d.createdAt==='string'&&d.state).slice(0,30);
} catch { storageOK = false; }

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>$('toast').classList.remove('visible'),3500);
}

function persist() {
  try {
    localStorage.setItem(CURRENT_KEY, JSON.stringify(state));
    storageOK = true;
    $('save-state').innerHTML = '<span class="status-dot"></span>Salvo neste navegador';
  } catch {
    storageOK = false;
    $('save-state').textContent = 'Salvamento indisponível';
  }
}

function scheduleRender() {
  persist();
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render,70);
}

function syncControls() {
  for (const id of ['theme','title','body','intro','note','alignment','position','quality']) $(id).value = state[id];
  $('hours-view').value = state.hoursView;
  $('hours-template').value=state.hoursTemplate;
  $('routine-period').value=state.routinePeriod;
  $('dated-fields').hidden=state.hoursTemplate==='routine';
  $('dated-editor').hidden=state.hoursTemplate==='routine';
  $('routine-fields').hidden=state.hoursTemplate!=='routine';
  $('text-scale').value = state.textScale;
  $('scale-value').textContent = state.textScale + '%';
  document.querySelectorAll('[data-mode]').forEach(button=>{
    const active = button.dataset.mode === state.mode;
    button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active));
  });
  document.querySelectorAll('[data-format]').forEach(button=>{
    const active = button.dataset.format === state.format;
    button.classList.toggle('active',active); button.setAttribute('aria-pressed',String(active));
  });
  $('text-fields').hidden = state.mode !== 'text';
  $('table-fields').hidden = state.mode !== 'table';
  canvas.setAttribute('aria-label',state.mode==='table'?'Prévia: Atenção ao horário de funcionamento do CRO-MG':'Prévia do comunicado oficial CRO-MG');
  document.querySelector('.preview-panel').classList.toggle('story-view',state.format === 'story');
  updateCounts(); buildTableEditor();
}

function updateCounts() {
  $('title-count').textContent = state.title.length+'/220';
  $('body-count').textContent = state.body.length+'/1200';
}

function makeInput(value, label, max, onInput) {
  const input = document.createElement('input');
  input.value = value; input.setAttribute('aria-label',label); input.maxLength = max;
  input.addEventListener('input',()=>{onInput(input.value);scheduleRender();});
  return input;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value+'T12:00:00');
  return Number.isFinite(date.getTime()) && date.getFullYear()===Number(value.slice(0,4)) && date.getMonth()+1===Number(value.slice(5,7)) && date.getDate()===Number(value.slice(8,10));
}

function dateLabel(value) { return value.slice(8,10)+'/'+value.slice(5,7); }
function nextDate(value) {
  if (!validDate(value)) return '';
  const date = new Date(value+'T12:00:00');date.setDate(date.getDate()+1);
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

const ATTENDANCE = [['normal','Normal'],['open','Aberto'],['closed','Fechado'],['until','Até um horário'],['from','A partir de um horário'],['range','Horário específico'],['custom','Personalizado']];
const timeText = time => time.replace(':','h').replace(/h00$/,'h');
function parseAttendance(value) {
  const simple = {normal:'normal',aberto:'open',fechado:'closed'}[value.trim().toLowerCase()];
  if (simple) return {kind:simple};
  const timePattern='(\\d{1,2})(?:h|:)(\\d{2})?';
  const asTime=(h,m)=>Number(h)<24 && Number(m||0)<60 ? String(h).padStart(2,'0')+':'+(m||'00') : '';
  let match=value.match(new RegExp('^Até '+timePattern+'$','i'));
  if(match && asTime(match[1],match[2])) return {kind:'until',start:asTime(match[1],match[2])};
  match=value.match(new RegExp('^A partir de '+timePattern+'$','i'));
  if(match && asTime(match[1],match[2])) return {kind:'from',start:asTime(match[1],match[2])};
  match=value.match(new RegExp('^Das '+timePattern+' às '+timePattern+'$','i'));
  if(match && asTime(match[1],match[2]) && asTime(match[3],match[4])) return {kind:'range',start:asTime(match[1],match[2]),end:asTime(match[3],match[4])};
  return {kind:'custom',text:value};
}

function attendanceEditor(value, label, onChange) {
  const box=document.createElement('div');box.className='attendance-editor';
  const select=document.createElement('select');select.setAttribute('aria-label',label);
  ATTENDANCE.forEach(([key,text])=>{const option=document.createElement('option');option.value=key;option.textContent=text;select.append(option);});
  let data=parseAttendance(value);select.value=data.kind;
  const fields=document.createElement('div');fields.className='attendance-fields';
  const commit=()=>{
    const kind=select.value;
    if(kind==='normal'||kind==='open'||kind==='closed') {onChange({normal:'Normal',open:'Aberto',closed:'Fechado'}[kind]);return;}
    const inputs=[...fields.querySelectorAll('input')];
    inputs.forEach(input=>input.setCustomValidity(''));
    if(kind==='range' && inputs.every(input=>input.value) && inputs[1].value<=inputs[0].value) inputs[1].setCustomValidity('O encerramento deve ser depois da abertura.');
    if(inputs.some(input=>!input.checkValidity())) {onChange('');return;}
    if(kind==='custom') onChange(inputs[0].value.trim());
    if(kind==='until') onChange('Até '+timeText(inputs[0].value));
    if(kind==='from') onChange('A partir de '+timeText(inputs[0].value));
    if(kind==='range') onChange('Das '+timeText(inputs[0].value)+' às '+timeText(inputs[1].value));
  };
  const draw=()=>{
    fields.replaceChildren();
    const kind=select.value;
    if(['until','from','range'].includes(kind)) {
      const addTime=(caption,key)=>{
        const wrapper=document.createElement('label');wrapper.className='time-field';
        const text=document.createElement('span');text.textContent=caption;
        const input=document.createElement('input');input.type='time';input.required=true;input.value=data[key]||'';input.setAttribute('aria-label',caption+' · '+label);
        input.addEventListener('input',()=>{data[key]=input.value;commit();});wrapper.append(text,input);fields.append(wrapper);
      };
      addTime(kind==='until'?'Encerra às':kind==='from'?'Abre às':'Abertura','start');
      if(kind==='range') addTime('Encerramento','end');
    } else if(kind==='custom') {
      const input=document.createElement('input');input.maxLength=50;input.required=true;input.value=data.text||'';input.placeholder='Ex.: Atendimento remoto';input.setAttribute('aria-label','Texto personalizado · '+label);
      input.addEventListener('input',()=>{data.text=input.value;commit();});fields.append(input);
    }
  };
  select.addEventListener('change',()=>{data.kind=select.value;draw();commit();fields.querySelector('input')?.focus();});
  draw();box.append(select,fields);return box;
}

let fillValue='Fechado';
function updateFillTargets() {
  const scope=$('fill-scope').value,target=$('fill-target'),previous=target.value;
  target.hidden=$('fill-target-label').hidden=scope==='all';
  $('fill-target-label').textContent=scope==='date'?'Data':'Delegacia';
  const values=scope==='date'?state.columns:state.rows.map(row=>row.name);
  target.replaceChildren(...values.map((value,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=value;return option;}));
  if([...target.options].some(option=>option.value===previous))target.value=previous;
  $('apply-attendance').disabled=!state.rows.length;
}

function buildTableEditor() {
  buildDelegaciaPicker();
  const table = document.createElement('table'); table.className='table-editor';
  const caption = document.createElement('caption');caption.textContent='Funcionamento por delegacia e data';caption.hidden=true;table.append(caption);
  const head = document.createElement('thead'), hr = document.createElement('tr'), delegacia = document.createElement('th');
  delegacia.textContent = 'Delegacia'; delegacia.scope='col'; hr.append(delegacia);
  state.columns.forEach((value,i)=>{
    const th=document.createElement('th');th.scope='col';
    const date=document.createElement('input');date.type='date';date.value=state.columnDates[i]||'';date.setAttribute('aria-label',`Escolher data ${i+1}`);
    const weekday=document.createElement('small');weekday.className='date-weekday';
    const label=makeInput(value,`Rótulo da data ${i+1}`,24,v=>{state.columns[i]=v;updateFillTargets();});
    const refresh=()=>{weekday.textContent=date.value?new Intl.DateTimeFormat('pt-BR',{weekday:'long'}).format(new Date(date.value+'T12:00:00')):'Selecione no calendário';};
    date.addEventListener('change',()=>{if(!validDate(date.value))return;state.columnDates[i]=date.value;state.columns[i]=dateLabel(date.value);label.value=state.columns[i];refresh();updateFillTargets();scheduleRender();});
    refresh();th.append(date,weekday,label);hr.append(th);
  });
  const empty=document.createElement('th');empty.setAttribute('aria-label','Remover delegacia');hr.append(empty);head.append(hr);table.append(head);
  const body=document.createElement('tbody');
  state.rows.forEach((row,i)=>{
    const tr=document.createElement('tr'),name=document.createElement('th');name.scope='row';name.className='delegacia-name';name.textContent=row.name||'Delegacia sem nome';tr.append(name);
    state.columns.forEach((_,j)=>{
      const cell=document.createElement('td');cell.append(attendanceEditor(row.cells[j]||'',`Atendimento de ${row.name || 'delegacia '+(i+1)}, ${state.columns[j]}`,v=>{state.rows[i].cells[j]=v;scheduleRender();}));tr.append(cell);
    });
    const td=document.createElement('td'),remove=document.createElement('button');remove.className='row-remove';remove.setAttribute('aria-label',`Remover ${row.name || 'delegacia '+(i+1)}`);remove.innerHTML='<svg><use href="#i-close"/></svg>';
    remove.addEventListener('click',()=>{rememberRow(state.rows.splice(i,1)[0]);buildTableEditor();scheduleRender();});td.append(remove);tr.append(td);body.append(tr);
  });
  table.append(body);$('table-editor-wrap').replaceChildren(table);
  $('add-column').disabled=state.columns.length>=5;
  $('remove-column').disabled=state.columns.length<=1;
  $('table-tip').textContent=!state.rows.length?'Selecione ao menos uma delegacia na lista acima.':state.rows.length>8?'Para muitas delegacias, o formato Story oferece mais espaço.':`${state.rows.length} ${state.rows.length===1?'delegacia selecionada':'delegacias selecionadas'} · até 5 datas`;
  updateFillTargets();
  buildRoutineEditor();
}

function routinePeriods(name) {
  return clone(state.routineSchedules.find(schedule=>schedule.name===name)?.periods||[{start:'',end:'',status:'open',description:'Atendimento ao público'}]);
}

function setRoutine(name,periods) {
  state.routineSchedules=state.routineSchedules.filter(schedule=>schedule.name!==name);
  state.routineSchedules.push({name,periods:clone(periods)});
}

function buildRoutineEditor() {
  const target=$('routine-target');
  if(!state.rows.some(row=>row.name===routineTarget))routineTarget=state.rows[0]?.name||'';
  target.replaceChildren(...state.rows.map(row=>{const option=document.createElement('option');option.value=row.name;option.textContent=row.name;return option;}));
  target.value=routineTarget;target.disabled=!routineTarget;
  const list=$('routine-editor');list.replaceChildren();
  const periods=routinePeriods(routineTarget);
  if(routineTarget)periods.forEach((period,index)=>{
    const box=document.createElement('div');box.className='routine-slot';
    const header=document.createElement('div');header.className='routine-slot-heading';
    const title=document.createElement('strong');title.textContent='Faixa '+(index+1);
    const remove=document.createElement('button');remove.type='button';remove.className='text-button';remove.textContent='Remover';remove.setAttribute('aria-label',`Remover faixa ${index+1}`);remove.disabled=periods.length===1;
    remove.addEventListener('click',()=>{periods.splice(index,1);setRoutine(routineTarget,periods);buildRoutineEditor();scheduleRender();});header.append(title,remove);box.append(header);
    const times=document.createElement('div');times.className='routine-times';
    const commit=()=>{setRoutine(routineTarget,periods);$('routine-result').textContent='';scheduleRender();};
    for(const [key,caption] of [['start','Início'],['end','Fim']]){
      const label=document.createElement('label');label.textContent=caption;
      const input=document.createElement('input');input.type='time';input.required=true;input.value=period[key];input.setAttribute('aria-label',`${caption} da faixa ${index+1}`);
      input.addEventListener('input',()=>{period[key]=input.value;commit();});label.append(input);times.append(label);
    }
    box.append(times);
    const statusLabel=document.createElement('label');statusLabel.textContent='Situação';
    const status=document.createElement('select');status.setAttribute('aria-label',`Situação da faixa ${index+1}`);
    for(const [value,text] of [['open','Aberto · verde'],['closed','Fechado · vermelho']]){const option=document.createElement('option');option.value=value;option.textContent=text;status.append(option);}
    status.value=period.status;status.addEventListener('change',()=>{
      period.status=status.value;
      if(period.status==='closed'&&period.description==='Atendimento ao público'){period.description='';description.value='';}
      commit();
    });statusLabel.append(status);box.append(statusLabel);
    const descriptionLabel=document.createElement('label');descriptionLabel.textContent='Descrição opcional';
    const description=document.createElement('input');description.maxLength=60;description.value=period.description;description.placeholder='Ex.: atendimento ao público ou intervalo para almoço';description.setAttribute('aria-label',`Descrição da faixa ${index+1}`);
    description.addEventListener('input',()=>{period.description=description.value;commit();});descriptionLabel.append(description);box.append(descriptionLabel);list.append(box);
  });
  $('routine-add').disabled=!routineTarget||periods.length>=8;
  $('routine-copy').disabled=state.rows.length<2;
}

function rememberRow(row) {
  state.hiddenRows = state.hiddenRows.filter(saved=>saved.name!==row.name);
  state.hiddenRows.push(clone(row));
}

function selectDelegacia(name, selected) {
  if (selected && !state.rows.some(row=>row.name===name)) {
    const saved=state.hiddenRows.find(row=>row.name===name);
    state.rows.push(saved?clone(saved):{name,cells:state.columns.map(()=>'Normal')});
    state.hiddenRows=state.hiddenRows.filter(row=>row.name!==name);
  } else if (!selected) {
    state.rows.filter(row=>row.name===name).forEach(rememberRow);
    state.rows=state.rows.filter(row=>row.name!==name);
  }
}

function buildDelegaciaPicker() {
  const names=[...new Set([...DELEGACIAS,...state.rows.map(row=>row.name),...state.hiddenRows.map(row=>row.name)])];
  const selected=new Set(state.rows.map(row=>row.name));
  const all=$('select-all-delegacias'), selectedCount=names.filter(name=>selected.has(name)).length;
  all.checked=selectedCount===names.length;
  all.indeterminate=selectedCount>0&&!all.checked;
  $('delegacia-count').textContent=`${state.rows.length} selecionada${state.rows.length===1?'':'s'}`;
  const options=names.map(name=>{
    const label=document.createElement('label');label.className='delegacia-option';
    const input=document.createElement('input');input.type='checkbox';input.checked=selected.has(name);input.value=name;
    const text=document.createElement('span');text.textContent=name||'Delegacia sem nome';
    input.addEventListener('change',()=>{
      selectDelegacia(name,input.checked);buildTableEditor();scheduleRender();
      [...$('delegacia-list').querySelectorAll('input')].find(option=>option.value===name)?.focus();
    });
    label.append(input,text);return label;
  });
  $('delegacia-list').replaceChildren(...options);
}

function font(context, weight, size) { context.font=`${weight} ${size}px ${FONT}`; }

function wrap(context, text, width) {
  const lines=[];
  for (const paragraph of String(text).replace(/\r/g,'').split('\n')) {
    if (!paragraph.trim()) { lines.push(''); continue; }
    let line='';
    for (const word of paragraph.trim().split(/\s+/)) {
      const trial=line ? line+' '+word : word;
      if (context.measureText(trial).width<=width) { line=trial;continue; }
      if(line){lines.push(line);line='';}
      if(context.measureText(word).width>width){
        let chunk='';
        for(const letter of word){
          if(chunk&&context.measureText(chunk+letter).width>width){lines.push(chunk);chunk=letter;}else chunk+=letter;
        }
        line=chunk;
      }else line=word;
    }
    if(line)lines.push(line);
  }
  return lines;
}

function textBlock(context, text, x, y, width, size, weight, color, align='center', leading=1.35) {
  font(context,weight,size);const lines=wrap(context,text,width),step=size*leading;
  context.fillStyle=color;context.textAlign=align;context.textBaseline='top';
  const anchor=align==='left'?x:x+width/2;
  for(let i=0;i<lines.length;i++)context.fillText(lines[i],anchor,y+i*step);
  return {height:lines.length*step,lines};
}

function drawBackground(context,height) {
  if(height===1350){context.drawImage(background,0,0,1080,1350);return;}
  // Reflow the original artwork in three bands; header, logo and crest retain their proportions.
  context.drawImage(background,0,0,1080,480,0,0,1080,480);
  context.drawImage(background,0,480,1080,550,0,480,1080,height-800);
  context.drawImage(background,0,1030,1080,320,0,height-320,1080,320);
}

function rounded(context,x,y,w,h,r,fill) {
  context.beginPath();context.roundRect(x,y,w,h,r);context.fillStyle=fill;context.fill();
}

function measureTextLayout(context, factor, roomWidth, roomHeight) {
  const headline=state.title.trim(),message=state.body.trim(),note=state.note.trim();
  const titleSize=46*factor,bodySize=31*factor,noteSize=25*factor;
  font(context,800,titleSize);const titleLines=headline?wrap(context,headline,roomWidth):[];
  font(context,400,bodySize);const bodyLines=message?wrap(context,message,roomWidth):[];
  font(context,600,noteSize);const noteLines=note?wrap(context,note,roomWidth):[];
  const titleH=titleLines.length*titleSize*1.22,bodyH=bodyLines.length*bodySize*1.4,noteH=noteLines.length*noteSize*1.35;
  const gap=headline&&message?45*factor:0,noteGap=note&&(headline||message)?35*factor:0;
  return {titleSize,bodySize,noteSize,titleLines,bodyLines,noteLines,titleH,bodyH,noteH,gap,noteGap,total:titleH+bodyH+noteH+gap+noteGap,fits:titleH+bodyH+noteH+gap+noteGap<=roomHeight};
}

function drawText(context,height) {
  const x=135,width=810,top=493,bottom=height-330,room=bottom-top;
  let factor=state.textScale/100,layout=measureTextLayout(context,factor,width,room);
  while(!layout.fits&&factor>0.57){factor=Math.max(.57,factor-.015);layout=measureTextLayout(context,factor,width,room);}
  const fits=layout.fits;
  let y=state.position==='top'?top:top+Math.max(0,(room-layout.total)/2);
  context.save();context.beginPath();context.rect(95,465,890,height-765);context.clip();
  if(state.title.trim()){
    textBlock(context,state.title.trim(),x,y,width,layout.titleSize,800,'#a10009',state.alignment,1.22);y+=layout.titleH;
  }
  if(state.title.trim()&&state.body.trim()){
    y+=layout.gap/2;context.beginPath();context.moveTo(x+40,y);context.lineTo(x+width-40,y);context.strokeStyle='#c8babc';context.lineWidth=1.3;context.stroke();y+=layout.gap/2;
  }
  if(state.body.trim()){
    textBlock(context,state.body.trim(),x,y,width,layout.bodySize,400,'#292329',state.alignment,1.4);y+=layout.bodyH;
  }
  if(state.note.trim()){y+=layout.noteGap;textBlock(context,state.note.trim(),x,y,width,layout.noteSize,600,'#65545c',state.alignment,1.35);}
  context.restore();
  if(!state.title.trim()&&!state.body.trim())return {level:'warning',message:'Escreva um título ou uma mensagem para gerar o comunicado.',block:true};
  if(!fits)return {level:'error',message:'O texto excede a área da arte. Reduza a mensagem ou use o formato Story.',block:true};
  if(layout.bodySize<22&&state.body.trim())return {level:'warning',message:'O texto ficou pequeno. Prefira Story ou resuma a mensagem para facilitar a leitura.',block:false};
  return {level:'ok',message:'Seu conteúdo está dentro da área segura.',block:false};
}

function tableMeasure(context,size,cellWidths,rowHeight) {
  for(const row of state.rows){
    for(let i=0;i<cellWidths.length;i++){
      const textSize=i===0?size:Math.max(18,size-2);
      font(context,i===0?700:600,textSize);
      const lines=wrap(context,i===0?row.name:row.cells[i-1]||'',cellWidths[i]-28);
      if(lines.length*textSize*1.22>rowHeight-16)return false;
    }
  }
  return true;
}

function drawOperatingHoursBackground(context,height) {
  context.drawImage(height>1500?hoursStory:hoursFeed,0,0,1080,height);
}

function operatingHoursIntro() {
  return state.hoursView==='auto'&&HoursModel.sameText(state.intro,defaults.intro)?'':state.intro.trim();
}

function drawOperatingHoursTable(context,height) {
  drawOperatingHoursBackground(context,height);
  if(!state.rows.length)return {level:'warning',message:'Selecione ao menos uma delegacia para gerar a tabela.',block:true};
  const x=80,width=920,top=490,bottom=height-310;
  const introSize=30*state.textScale/100,intro=operatingHoursIntro();
  font(context,400,introSize);const introH=intro?wrap(context,intro,width).length*introSize*1.34:0;
  const noteSize=23*state.textScale/100,note=state.note.trim();
  font(context,600,noteSize);const noteH=note?wrap(context,note,width).length*noteSize*1.32:0;
  const headH=76,bodyTop=top+introH+(introH?30:0);
  const available=bottom-bodyTop-headH-(noteH?noteH+28:0);
  const rowH=Math.max(0,Math.min(height===1350?86:116,available/state.rows.length));
  const nameW=state.columns.length>3?290:300,colW=(width-nameW)/state.columns.length;
  const widths=[nameW,...state.columns.map(()=>colW)];
  let size=Math.max(20,Math.min(30*state.textScale/100,rowH*.46));
  while(size>20&&!tableMeasure(context,size,widths,rowH))size-=.5;
  const weekday=(column,i)=>validDate(state.columnDates[i])&&column===dateLabel(state.columnDates[i])
    ?new Intl.DateTimeFormat('pt-BR',{weekday:'short'}).format(new Date(state.columnDates[i]+'T12:00:00')).replace('.','').toLocaleUpperCase('pt-BR'):'';
  const headerSizes=state.columns.map((column,i)=>{
    let fontSize=26;font(context,700,fontSize);
    const room=headH-(weekday(column,i)?29:16);
    while(fontSize>17&&wrap(context,column,colW-22).length*fontSize*1.18>room){fontSize--;font(context,700,fontSize);}
    return fontSize;
  });
  const headersFit=state.columns.every((column,i)=>{
    font(context,700,headerSizes[i]);
    return wrap(context,column,colW-22).length*headerSizes[i]*1.18<=headH-(weekday(column,i)?29:16);
  });
  const fits=available>0&&rowH>=43&&headersFit&&tableMeasure(context,size,widths,rowH);
  const total=introH+(introH?30:0)+headH+rowH*state.rows.length+(noteH?noteH+28:0);
  const shift=state.position==='top'?0:Math.max(0,(bottom-top-total)/2);
  const gridY=bodyTop+shift;
  context.save();context.beginPath();context.rect(x,top,width,bottom-top);context.clip();
  if(intro)textBlock(context,intro,x,top+shift,width,introSize,400,'#55484d',state.alignment,1.34);
  rounded(context,x,gridY,width,headH,12,'#f6ebe9');
  context.textAlign='left';context.textBaseline='middle';context.fillStyle='#841728';font(context,700,18);context.fillText('DELEGACIA',x+14,gridY+headH/2);
  state.columns.forEach((column,j)=>{
    const cx=x+nameW+j*colW,day=weekday(column,j),headerSize=headerSizes[j];
    font(context,700,headerSize);const headerH=wrap(context,column,colW-22).length*headerSize*1.18;
    const groupH=headerH+(day?21:0),y=gridY+(headH-groupH)/2;
    textBlock(context,column,cx+11,y,colW-22,headerSize,700,'#841728','center',1.18);
    if(day)textBlock(context,day,cx+11,y+headerH+3,colW-22,14,600,'#9b747c','center',1.15);
    context.beginPath();context.moveTo(cx,gridY+17);context.lineTo(cx,gridY+headH-17);context.strokeStyle='#e5d5d5';context.lineWidth=1;context.stroke();
  });
  state.rows.forEach((row,i)=>{
    const rowY=gridY+headH+i*rowH;
    context.fillStyle=i%2===0?'#fff':'#faf7f6';context.fillRect(x,rowY,width,rowH);
    font(context,700,size);const nameH=wrap(context,row.name,nameW-28).length*size*1.22;
    textBlock(context,row.name,x+14,rowY+(rowH-nameH)/2,nameW-28,size,700,'#751727','left',1.22);
    row.cells.forEach((value,j)=>{
      const cx=x+nameW+j*colW,cellSize=Math.max(18,size-2),kind=value.trim().toLocaleLowerCase('pt-BR');
      const closed=kind==='fechado',open=kind==='normal'||kind==='aberto';
      font(context,600,cellSize);const cellH=wrap(context,value,colW-28).length*cellSize*1.22;
      if(closed||open){
        const pillW=Math.min(colW-20,context.measureText(value).width+24),pillH=cellSize*1.62;
        rounded(context,cx+(colW-pillW)/2,rowY+(rowH-pillH)/2,pillW,pillH,8,closed?'#f9ecec':'#edf4ee');
      }
      textBlock(context,value,cx+14,rowY+(rowH-cellH)/2,colW-28,cellSize,600,closed?'#a12534':open?'#35604a':'#4e4449','center',1.22);
    });
    context.beginPath();context.moveTo(x,rowY+rowH);context.lineTo(x+width,rowY+rowH);context.strokeStyle='#e9dfdd';context.lineWidth=1;context.stroke();
  });
  if(note)textBlock(context,note,x,gridY+headH+rowH*state.rows.length+28,width,noteSize,600,'#751727',state.alignment,1.32);
  context.restore();
  const blank=state.rows.some(row=>!row.name.trim())||state.columns.some(c=>!c.trim())||state.rows.some(row=>row.cells.some(c=>!c.trim()));
  if(!fits)return {level:'error',message:'A tabela precisa de mais espaço. Use Story, reduza delegacias ou encurte os textos.',block:true};
  if(blank)return {level:'error',message:'Complete as datas e os atendimentos. Nos horários específicos, informe horas válidas e encerramento após a abertura.',block:true};
  if(rowH<54||size<23)return {level:'warning',message:'A tabela está compacta. O formato Story melhora a leitura.',block:false};
  return {level:'ok',message:'A tabela está dentro da área segura da arte.',block:false};
}

function hoursArea(height) {
  return {x:90,width:900,top:height>1500?505:490,bottom:height-(height>1500?345:300)};
}

function attendanceStyle(value) {
  const kind=parseAttendance(value).kind;
  if(kind==='normal'||kind==='open')return {color:'#007b52',tint:'#eaf5ef',icon:'check',label:value};
  if(kind==='closed')return {color:'#971e32',tint:'#f9eef0',icon:'closed',label:'Fechado'};
  return {color:'#945016',tint:'#faf2e6',icon:'clock',label:value};
}

function measureSmartHours(context,view,height,factor) {
  const area=hoursArea(height),{width}=area,padding=18*factor,statusW=300,innerGap=20*factor;
  const scopeW=width-statusW-padding*2-innerGap;
  const sizes={intro:26*factor,heading:33*factor,scope:25*factor,value:29*factor,note:23*factor,theme:27*factor};
  const measure=(text,size,weight,room,leading=1.24)=>{
    font(context,weight,size);return text?wrap(context,text,room).length*size*leading:0;
  };
  const theme=HoursModel.isGenericTheme(state.theme)?'':state.theme.trim(),intro=operatingHoursIntro(),note=state.note.trim();
  const themeH=measure(theme,sizes.theme,700,width),introH=measure(intro,sizes.intro,400,width,1.32),noteH=measure(note,sizes.note,600,width,1.3);
  const cards=view.cards.map(card=>{
    const heading=HoursModel.joinLabels(card.columns.map(index=>{
      const label=state.columns[index],date=state.columnDates[index];
      return card.columns.length===1&&validDate(date)&&label===dateLabel(date)
        ?label+' · '+new Intl.DateTimeFormat('pt-BR',{weekday:'long'}).format(new Date(date+'T12:00:00')):label;
    }));
    const headingH=measure(heading,sizes.heading,800,width-68*factor);
    const headerH=Math.max(54*factor,headingH+14*factor);
    const entries=card.entries.map(entry=>{
      const scope=entry.rows.length===state.rows.length&&view.fullScope?'Todas as delegacias e Sede (BH)':HoursModel.joinLabels(entry.names);
      const style=attendanceStyle(entry.value),scopeH=measure(scope,sizes.scope,600,scopeW);
      const valueWidth=statusW-66*factor;
      let valueSize=sizes.value;
      font(context,800,valueSize);
      while(valueSize>22&&style.label.split(/\s+/).some(word=>context.measureText(word).width>valueWidth)){
        valueSize-=.5;font(context,800,valueSize);
      }
      const valueH=measure(style.label,valueSize,800,valueWidth);
      return {...entry,scope,style,scopeH,valueH,valueSize,height:Math.max(76*factor,scopeH+28*factor,valueH+26*factor)};
    });
    return {heading,headingH,headerH,entries,height:headerH+12*factor+entries.reduce((sum,entry)=>sum+entry.height,0)+Math.max(0,entries.length-1)*10*factor};
  });
  const gap=22*factor,total=(themeH?themeH+16*factor:0)+(introH?introH+22*factor:0)+cards.reduce((sum,card)=>sum+card.height,0)+Math.max(0,cards.length-1)*gap+(noteH?noteH+22*factor:0);
  return {...area,sizes,padding,statusW,scopeW,innerGap,theme,themeH,intro,introH,note,noteH,cards,gap,total,factor,fits:total<=area.bottom-area.top};
}

function hoursSymbol(context,icon,x,y,size,color) {
  context.save();context.strokeStyle=color;context.lineWidth=2.6;context.lineCap='round';context.lineJoin='round';
  context.beginPath();context.arc(x,y,size/2,0,Math.PI*2);context.stroke();
  context.beginPath();
  if(icon==='check'){context.moveTo(x-size*.23,y);context.lineTo(x-size*.05,y+size*.17);context.lineTo(x+size*.25,y-size*.19);}
  else if(icon==='closed'){context.moveTo(x-size*.22,y);context.lineTo(x+size*.22,y);}
  else {context.moveTo(x,y-size*.25);context.lineTo(x,y);context.lineTo(x+size*.2,y+size*.1);}
  context.stroke();context.restore();
}

function drawSmartHours(context,height,view,layout) {
  drawOperatingHoursBackground(context,height);
  const {x,width,top,bottom,sizes,padding,statusW,scopeW,innerGap,factor}=layout;
  let y=top+(state.position==='top'?0:Math.max(0,(bottom-top-layout.total)/2));
  context.save();context.beginPath();context.rect(x,top,width,bottom-top);context.clip();
  if(layout.theme){textBlock(context,layout.theme,x,y,width,sizes.theme,700,'#741324',state.alignment,1.24);y+=layout.themeH+16*factor;}
  if(layout.intro){textBlock(context,layout.intro,x,y,width,sizes.intro,400,'#504548',state.alignment,1.32);y+=layout.introH+22*factor;}
  layout.cards.forEach(card=>{
    // A date bar anchors the block. Each attendance band names its exact scope.
    rounded(context,x,y,width,card.headerH,13*factor,'#781328');
    const iconX=x+25*factor,iconY=y+card.headerH/2;
    context.strokeStyle='#fff';context.lineWidth=2.3;
    context.strokeRect(iconX-11*factor,iconY-9*factor,22*factor,20*factor);
    context.beginPath();context.moveTo(iconX-11*factor,iconY-2*factor);context.lineTo(iconX+11*factor,iconY-2*factor);
    for(const offset of [-6,6]){context.moveTo(iconX+offset*factor,iconY-13*factor);context.lineTo(iconX+offset*factor,iconY-6*factor);}context.stroke();
    textBlock(context,card.heading,x+50*factor,y+(card.headerH-card.headingH)/2,width-68*factor,sizes.heading,800,'#fff','left',1.24);
    let cy=y+card.headerH+12*factor;
    card.entries.forEach(entry=>{
      rounded(context,x,cy,width,entry.height,15*factor,entry.style.tint);
      rounded(context,x,cy,statusW,entry.height,15*factor,entry.style.color);
      hoursSymbol(context,entry.style.icon,x+25*factor,cy+entry.height/2,25*factor,'#fff');
      textBlock(context,entry.style.label,x+48*factor,cy+(entry.height-entry.valueH)/2,statusW-66*factor,entry.valueSize,800,'#fff','left',1.24);
      textBlock(context,entry.scope,x+statusW+innerGap,cy+(entry.height-entry.scopeH)/2,scopeW,sizes.scope,600,'#3f3438','left',1.24);
      cy+=entry.height+10*factor;
    });
    y+=card.height+layout.gap;
  });
  if(layout.note)textBlock(context,layout.note,x,y-layout.gap+22*factor,width,sizes.note,600,'#751727',state.alignment,1.3);
  context.restore();
  return {level:'ok',message:'Datas em destaque e faixas de atendimento com as delegacias correspondentes.',block:false,presentation:'summary',originalCount:view.originalCount,displayCount:view.displayCount};
}

function drawOperatingHours(context,height) {
  if(state.hoursTemplate==='routine')return drawRoutine(context,height,state,routineBackground,{font,wrap,textBlock,rounded,defaultIntro:defaults.intro},DELEGACIAS);
  const view=HoursModel.byDate(state.columns,state.rows,DELEGACIAS);
  if(state.hoursView==='auto'&&view.complete){
    let layout=measureSmartHours(context,view,height,state.textScale/100*(height>1500?1.4:1));
    while(!layout.fits&&layout.factor>.85)layout=measureSmartHours(context,view,height,Math.max(.85,layout.factor-.025));
    if(layout.fits)return drawSmartHours(context,height,view,layout);
  }
  return {...drawOperatingHoursTable(context,height),presentation:'table'};
}

function render(context=ctx, target=canvas, exporting=false) {
  if(!ready)return;
  const height=state.format==='story'?1920:1350,scale=exporting?state.quality:1;
  target.width=1080*scale;target.height=height*scale;context.setTransform(scale,0,0,scale,0,0);
  let status;
  if(state.mode==='table')status=drawOperatingHours(context,height);
  else {
    drawBackground(context,height);
    if(state.theme.trim()){
      let size=27; font(context,600,size);
      while(size>16&&context.measureText(state.theme.trim().toLocaleUpperCase('pt-BR')).width>595){size--;font(context,600,size);}
      context.fillStyle='#fff';context.textAlign='center';context.textBaseline='middle';context.fillText(state.theme.trim().toLocaleUpperCase('pt-BR'),540,370,600);
    }
    status=drawText(context,height);
  }
  if(exporting)return status;
  if(state.mode==='table'&&state.hoursTemplate==='dates')$('hours-view-hint').textContent=state.hoursView==='table'?'Cada delegacia e data aparece na tabela completa.':status.presentation==='summary'?`${status.originalCount} atendimentos em ${status.displayCount} ${status.displayCount===1?'faixa':'faixas'}. Datas iguais são agrupadas somente quando todos os atendimentos coincidem.`:'A tabela completa oferece mais espaço para esta quantidade de informações. Use Story ou reduza as datas para visualizar as faixas.';
  blocking=status.block;
  $('layout-status').className='layout-status'+(status.level==='ok'?'':' '+status.level);
  $('layout-status').querySelector('span').textContent=status.message;
  document.querySelectorAll('.export-button').forEach(button=>button.disabled=blocking);
  $('dimensions').textContent=`${1080*state.quality} × ${height*state.quality} px`;
  $('loading').hidden=true;
}

function downloadBlob(blob,name) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
}

async function exportPNG() {
  if(!ready)return;
  render();if(blocking){toast('Ajuste o conteúdo indicado na prévia antes de baixar.');return;}
  document.querySelectorAll('.export-button').forEach(b=>b.disabled=true);
  try {
    await document.fonts.ready;
    const output=document.createElement('canvas');render(output.getContext('2d'),output,true);
    const blob=await new Promise((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(new Error('PNG indisponível')),'image/png'));
    const name=(state.theme||state.title||'funcionamento').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'comunicado';
    downloadBlob(blob,`cromg-${name}-${state.format}-${output.width}x${output.height}.png`);
    toast('PNG pronto. Confira o download no seu dispositivo.');
  } catch { toast('Não foi possível gerar o PNG. Tente novamente.'); }
  finally { render(); }
}

function openDrafts() {
  const list=$('draft-list');list.replaceChildren();
  if(!drafts.length){const p=document.createElement('p');p.className='draft-empty';p.textContent='Seu próximo comunicado começa aqui. Clique em “Salvar rascunho” para guardar uma versão.';list.append(p);}
  drafts.forEach(draft=>{
    const item=document.createElement('div');item.className='draft-item';
    const copy=document.createElement('div');copy.className='draft-copy';const title=document.createElement('h3'),meta=document.createElement('p');
    title.textContent=draft.state.theme||draft.state.title||(draft.state.mode==='table'?'Funcionamento das delegacias':'Sem título');
    const date=new Date(draft.createdAt);meta.textContent=`${draft.state.format==='story'?'Story':'Feed'} · ${Number.isNaN(date.getTime())?'Rascunho':date.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}`;copy.append(title,meta);
    const buttons=document.createElement('div');buttons.className='draft-buttons';const open=document.createElement('button');open.className='text-button';open.textContent='Abrir';open.addEventListener('click',()=>{
      try{state=normalize(draft.state);syncControls();persist();render();$('drafts-dialog').close();toast('Rascunho aberto.');}catch{toast('Este rascunho não pôde ser aberto.');}
    });
    const remove=document.createElement('button');remove.className='icon-button';remove.setAttribute('aria-label','Excluir rascunho '+title.textContent);remove.innerHTML='<svg><use href="#i-close"/></svg>';remove.addEventListener('click',()=>{
      if(!confirm('Excluir este rascunho salvo? O comunicado aberto no editor será mantido.'))return;
      const previous=drafts;drafts=drafts.filter(d=>d.id!==draft.id);if(saveDraftList()){openDrafts();toast('Rascunho excluído deste navegador.');}else drafts=previous;
    });buttons.append(open,remove);item.append(copy,buttons);list.append(item);
  });
  if(!$('drafts-dialog').open)$('drafts-dialog').showModal();
}

function saveDraftList() {
  try{localStorage.setItem(DRAFTS_KEY,JSON.stringify(drafts));return true;}catch{toast('O navegador não permitiu salvar. Use “Exportar projeto” para guardar seu texto.');return false;}
}

function saveDraft() {
  const previous=clone(drafts);
  if(drafts.length>=30){toast('Você atingiu 30 rascunhos. Exporte ou exclua uma versão para salvar outra.');return;}
  const id=typeof crypto.randomUUID==='function'?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  drafts.unshift({id,createdAt:new Date().toISOString(),state:clone(state)});
  if(saveDraftList())toast('Versão salva em Meus rascunhos.');else drafts=previous;
}

for(const id of ['theme','title','body','intro','note']){
  $(id).addEventListener('input',()=>{state[id]=$(id).value;updateCounts();scheduleRender();});
}
for(const id of ['alignment','position','quality'])$(id).addEventListener('change',()=>{state[id]=id==='quality'?Number($(id).value):$(id).value;scheduleRender();});
$('hours-view').addEventListener('change',()=>{state.hoursView=$('hours-view').value;scheduleRender();});
$('hours-template').addEventListener('change',()=>{state.hoursTemplate=$('hours-template').value;syncControls();scheduleRender();});
$('routine-period').addEventListener('input',()=>{state.routinePeriod=$('routine-period').value;scheduleRender();});
$('routine-target').addEventListener('change',()=>{routineTarget=$('routine-target').value;buildRoutineEditor();});
$('routine-add').addEventListener('click',()=>{if(!routineTarget)return;const periods=routinePeriods(routineTarget);if(periods.length>=8)return;periods.push({start:'',end:'',status:'open',description:'Atendimento ao público'});setRoutine(routineTarget,periods);buildRoutineEditor();scheduleRender();});
$('routine-copy').addEventListener('click',()=>{
  const periods=routinePeriods(routineTarget),error=RoutineModel.validate(periods);
  if(error){$('routine-result').textContent=error;return;}
  state.rows.forEach(row=>setRoutine(row.name,periods));scheduleRender();
  $('routine-result').textContent=`Horários copiados para ${state.rows.length} delegacias. Se necessário, selecione uma delas para ajustar a exceção.`;
});
$('text-scale').addEventListener('input',()=>{state.textScale=Number($('text-scale').value);$('scale-value').textContent=state.textScale+'%';scheduleRender();});
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{state.mode=button.dataset.mode;syncControls();scheduleRender();}));
document.querySelectorAll('[data-format]').forEach(button=>button.addEventListener('click',()=>{state.format=button.dataset.format;syncControls();scheduleRender();}));
for(const name of ['content','style'])$(name+'-tab').addEventListener('click',()=>{
  for(const tab of ['content','style']){const active=tab===name;$(tab+'-tab').classList.toggle('active',active);$(tab+'-tab').setAttribute('aria-selected',String(active));$(tab+'-panel').hidden=!active;}
});
document.querySelectorAll('[role=tab]').forEach(tab=>tab.addEventListener('keydown',event=>{
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();const other=$(tab.id==='content-tab'?'style-tab':'content-tab');other.click();other.focus();}
}));
$('select-all-delegacias').addEventListener('change',()=>{
  const selected=$('select-all-delegacias').checked;
  [...$('delegacia-list').querySelectorAll('input')].forEach(input=>selectDelegacia(input.value,selected));
  buildTableEditor();scheduleRender();
});
$('fill-attendance').append(attendanceEditor(fillValue,'Funcionamento para preenchimento em lote',value=>{fillValue=value;$('fill-result').textContent='';}));
$('fill-scope').addEventListener('change',updateFillTargets);
$('apply-attendance').addEventListener('click',()=>{
  const invalid=[...$('fill-attendance').querySelectorAll('input')].find(input=>!input.checkValidity());
  if(invalid){invalid.reportValidity();return;}
  if(!fillValue || !state.rows.length)return;
  const scope=$('fill-scope').value,index=Number($('fill-target').value);
  if(scope==='date' && !state.columns[index] || scope==='row' && !state.rows[index])return;
  let count=0;
  state.rows.forEach((row,i)=>state.columns.forEach((_,j)=>{
    if(scope==='all'||scope==='date'&&j===index||scope==='row'&&i===index){row.cells[j]=fillValue;count++;}
  }));
  buildTableEditor();scheduleRender();
  $('fill-result').textContent=`${count} atendimento${count===1?'':'s'} atualizado${count===1?'':'s'}. Ajuste as exceções abaixo.`;
});
$('add-column').addEventListener('click',()=>{if(state.columns.length<5){const date=nextDate(state.columnDates.at(-1));state.columnDates.push(date);state.columns.push(date?dateLabel(date):'Nova data');[...state.rows,...state.hiddenRows].forEach(r=>r.cells.push('Normal'));buildTableEditor();scheduleRender();}});
$('remove-column').addEventListener('click',()=>{if(state.columns.length>1){state.columns.pop();state.columnDates.pop();[...state.rows,...state.hiddenRows].forEach(r=>r.cells.pop());buildTableEditor();scheduleRender();}});
$('load-example').addEventListener('click',()=>{
  if(!confirm('Carregar um exemplo nos campos de conteúdo? O texto atual será substituído. Salve um rascunho se quiser mantê-lo.'))return;
  if(state.mode==='text'){
    state.theme='Atendimento';state.title='Acompanhe os canais oficiais do CRO-MG';
    state.body='Para receber informações e orientações atualizadas sobre os serviços do Conselho, acompanhe os canais oficiais do CRO-MG.\n\nAntes de se dirigir a uma delegacia ou à Sede (BH), consulte os horários de atendimento.';state.note='Exemplo editável. Revise e adapte antes de publicar.';
  }else if(state.hoursTemplate==='routine'){
    if(!state.rows.length)state.rows=[clone(defaults.rows[0])];
    const periods=[{start:'08:00',end:'12:00',status:'open',description:'Atendimento ao público'},{start:'12:00',end:'13:00',status:'closed',description:'Intervalo para almoço'},{start:'13:00',end:'17:00',status:'open',description:'Atendimento ao público'}];
    state.rows.forEach(row=>setRoutine(row.name,periods));state.theme='';state.intro=defaults.intro;state.routinePeriod='';state.note='Exemplo editável. Confirme os horários antes de publicar.';state.format='story';
  }else{
    state.theme='Funcionamento das delegacias';state.intro=defaults.intro;state.columns=clone(defaults.columns);state.columnDates=clone(defaults.columnDates);state.rows=clone(defaults.rows);state.hiddenRows=[];state.note='Exemplo editável: substitua as datas e confirme os atendimentos.';state.format='story';
  }
  syncControls();scheduleRender();toast('Exemplo carregado. Edite com as informações do seu comunicado.');
});
$('show-editor').addEventListener('click',()=>{document.body.classList.remove('preview-mode');$('show-editor').classList.add('active');$('show-preview').classList.remove('active');});
$('show-preview').addEventListener('click',()=>{document.body.classList.add('preview-mode');$('show-preview').classList.add('active');$('show-editor').classList.remove('active');render();});
$('export-top').addEventListener('click',exportPNG);$('export-mobile').addEventListener('click',exportPNG);
$('save-draft').addEventListener('click',saveDraft);$('drafts-open').addEventListener('click',openDrafts);
$('help-open').addEventListener('click',()=>$('help-dialog').showModal());
document.querySelectorAll('.dialog-close').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}}));
$('project-export').addEventListener('click',()=>{downloadBlob(new Blob([JSON.stringify({app:'cromg-comunicados',version:1,state},null,2)],{type:'application/json'}),'cromg-comunicado-projeto.json');toast('Projeto exportado com o texto e os ajustes editáveis.');});
$('project-import').addEventListener('click',()=>$('project-file').click());
$('project-file').addEventListener('change',async()=>{
  const file=$('project-file').files[0];if(!file)return;
  try{
    if(file.size>400000)throw new Error('Arquivo muito grande');
    const json=JSON.parse(await file.text());if(json.app!=='cromg-comunicados'||json.version!==1)throw new Error('Formato inválido');
    const imported=normalize(json.state);
    if(!confirm('Abrir este projeto no editor? Salve um rascunho do texto atual se quiser mantê-lo.'))return;
    state=imported;syncControls();persist();render();$('drafts-dialog').close();toast('Projeto importado.');
  }catch{toast('Não foi possível importar. Escolha um projeto JSON exportado por este gerador.');}
  finally{$('project-file').value='';}
});

syncControls();
if(!storageOK)$('save-state').textContent='Salvamento indisponível';

async function initialize() {
  try {
    background.src='assets/fundo-oficial.png';
    hoursFeed.src='assets/funcionamento-feed.png';
    hoursStory.src='assets/funcionamento-story.png';
    routineBackground.src='assets/funcionamento-delegacia.png';
    await Promise.all([background.decode(),hoursFeed.decode(),hoursStory.decode(),routineBackground.decode(),document.fonts.load('400 31px Montserrat'),document.fonts.load('600 27px Montserrat'),document.fonts.load('700 29px Montserrat'),document.fonts.load('800 46px Montserrat')]);
    ready=true;render();
  }catch{
    $('loading').textContent='Não foi possível carregar a arte. Recarregue a página para tentar novamente.';
    $('layout-status').className='layout-status error';$('layout-status').querySelector('span').textContent='O fundo ou as fontes não carregaram. A exportação aguarda o carregamento completo.';
  }
}
initialize();
