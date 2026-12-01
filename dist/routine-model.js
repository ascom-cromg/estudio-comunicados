const clean=value=>typeof value==='string'?value.trim():'';
const validTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export const RoutineModel={
  normalize(schedules){
    if(!Array.isArray(schedules))return [];
    const names=new Set();
    return schedules.slice(0,100).filter(schedule=>{
      const name=clean(schedule?.name).slice(0,50);
      if(!name||names.has(name))return false;
      names.add(name);return true;
    }).map(schedule=>({name:clean(schedule.name).slice(0,50),periods:Array.isArray(schedule.periods)?schedule.periods.slice(0,8).map(period=>({start:typeof period?.start==='string'?period.start.slice(0,5):'',end:typeof period?.end==='string'?period.end.slice(0,5):'',status:period?.status==='closed'?'closed':'open',description:clean(period?.description).slice(0,60)})):[]}));
  },
  validate(periods){
    if(!Array.isArray(periods)||!periods.length)return 'Cadastre ao menos uma faixa de horário.';
    if(periods.length>8)return 'Use até oito faixas por delegacia.';
    let previousEnd='';
    for(const period of periods){
      if(!validTime(period.start)||!validTime(period.end))return 'Preencha o início e o fim de todas as faixas.';
      if(period.end<=period.start)return 'O fim de cada faixa deve ser depois do início.';
      if(previousEnd&&period.start<previousEnd)return 'Organize as faixas em ordem, sem sobreposição de horários.';
      if(!['open','closed'].includes(period.status))return 'Selecione Aberto ou Fechado em cada faixa.';
      previousEnd=period.end;
    }
    return '';
  },
  group(names,schedules,catalogue=[]){
    if(!names.length)return {complete:false,error:'Selecione ao menos uma delegacia.',groups:[]};
    const patterns=new Map(),groups=[];
    for(const name of names){
      const periods=schedules.find(schedule=>schedule.name===name)?.periods||[];
      const error=this.validate(periods);
      if(error)return {complete:false,error:name+': '+error,groups:[]};
      const key=JSON.stringify(periods.map(period=>({start:period.start,end:period.end,status:period.status,description:clean(period.description)})));
      if(!patterns.has(key)){const group={names:[],periods};patterns.set(key,group);groups.push(group);}
      patterns.get(key).names.push(name);
    }
    const selected=new Set(names);
    const fullScope=catalogue.length>0&&names.length===catalogue.length&&selected.size===catalogue.length&&catalogue.every(name=>selected.has(name));
    return {complete:true,error:'',groups,fullScope};
  }
};
