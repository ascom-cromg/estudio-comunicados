import {RoutineModel} from './routine-model.js';
import {HoursModel} from './hours-model.js';

export function drawRoutine(context,height,state,image,helpers,catalogue) {
  const {font,wrap,textBlock,rounded,defaultIntro}=helpers;
  const scale=1080/image.naturalWidth,topCut=image.naturalHeight*.245,footerStart=image.naturalHeight*.84;
  const topH=topCut*scale,footerH=(image.naturalHeight-footerStart)*scale;
  // Reuse the artwork's identity bands, keeping the middle fully editable.
  context.drawImage(image,0,0,image.naturalWidth,topCut,0,0,1080,topH);
  context.drawImage(image,0,topCut,image.naturalWidth,footerStart-topCut,0,topH,1080,height-topH-footerH);
  context.drawImage(image,0,footerStart,image.naturalWidth,image.naturalHeight-footerStart,0,height-footerH,1080,footerH);
  rounded(context,88,365,904,height-610,52,'#fff');
  let titleSize=54;font(context,800,titleSize);
  while(context.measureText('COMUNICADO OFICIAL').width>824){titleSize--;font(context,800,titleSize);}
  textBlock(context,'COMUNICADO OFICIAL',128,405,824,titleSize,800,'#600b14','center',1.2);
  const x=112,width=856,top=487,bottom=height-285;
  const view=RoutineModel.group(state.rows.map(row=>row.name),state.routineSchedules,catalogue);
  if(!view.complete){
    textBlock(context,'Preencha os horários de atendimento',x,top+60,width,34,700,'#741324','center',1.3);
    textBlock(context,view.error,x+25,top+145,width-50,27,400,'#615257','center',1.4);
    return {level:'warning',message:view.error,block:true,presentation:'routine'};
  }
  const intro=HoursModel.sameText(state.intro,defaultIntro)?'Informamos o horário de funcionamento:':state.intro.trim();
  const theme=HoursModel.isGenericTheme(state.theme)?'':state.theme.trim();
  const measure=(factor)=>{
    const sizes={name:34*factor,time:40*factor,status:42*factor,description:23*factor,intro:27*factor,period:29*factor,note:22*factor,theme:27*factor};
    const textHeight=(text,size,weight,room,leading=1.23)=>{font(context,weight,size);return text?wrap(context,text,room).length*size*leading:0;};
    const themeH=textHeight(theme,sizes.theme,700,width),introH=textHeight(intro,sizes.intro,400,width),periodH=textHeight(state.routinePeriod,sizes.period,700,width);
    const noteH=textHeight(state.note.trim(),sizes.note,600,width);
    const timeW=310,statusW=width-timeW-55;
    const groups=view.groups.map(group=>{
      const name=view.fullScope&&group.names.length===state.rows.length?'Todas as delegacias e Sede (BH)':HoursModel.joinLabels(group.names);
      const nameH=textHeight(name,sizes.name,800,width-30);
      const periods=group.periods.map(period=>{
        const display=time=>Number(time.slice(0,2))+'h'+(time.slice(3)==='00'?'':time.slice(3));
        const time=display(period.start)+' às '+display(period.end);
        const label=period.status==='open'?'ABERTO':'FECHADO';
        let timeSize=sizes.time;font(context,600,timeSize);
        while(timeSize>30&&context.measureText(time).width>timeW){timeSize-=.5;font(context,600,timeSize);}
        const timeH=textHeight(time,timeSize,600,timeW),statusH=textHeight(label,sizes.status,800,statusW);
        const descriptionH=textHeight(period.description,sizes.description,600,statusW);
        return {...period,time,timeH,timeSize,statusH,descriptionH,label,height:Math.max(98*factor,timeH+28*factor,statusH+(descriptionH?descriptionH+6*factor:0)+28*factor)};
      });
      return {name,nameH,periods,height:nameH+18*factor+periods.reduce((sum,period)=>sum+period.height,0)+(periods.length-1)*12*factor};
    });
    const total=(themeH?themeH+14*factor:0)+(introH?introH+18*factor:0)+(periodH?periodH+20*factor:0)+groups.reduce((sum,group)=>sum+group.height,0)+(groups.length-1)*30*factor+(noteH?noteH+22*factor:0);
    return {factor,sizes,groups,total,themeH,introH,periodH,noteH,timeW,statusW};
  };
  let layout=measure(state.textScale/100*(height>1500?1.5:1));
  while(layout.total>bottom-top&&layout.factor>.82)layout=measure(Math.max(.82,layout.factor-.025));
  if(layout.total>bottom-top){
    textBlock(context,'Este conteúdo precisa de mais espaço',x,top+60,width,34,700,'#741324','center',1.3);
    return {level:'error',message:'Use Story, selecione menos delegacias ou reduza as faixas. Nenhuma informação será cortada na exportação.',block:true,presentation:'routine'};
  }
  const {factor,sizes}=layout;
  let y=top+(state.position==='top'?0:Math.min(70,Math.max(0,(bottom-top-layout.total)/2)));
  context.save();context.beginPath();context.rect(x,top,width,bottom-top);context.clip();
  if(theme){textBlock(context,theme,x,y,width,sizes.theme,700,'#600b14',state.alignment,1.23);y+=layout.themeH+14*factor;}
  if(intro){textBlock(context,intro,x,y,width,sizes.intro,400,'#600b14',state.alignment,1.23);y+=layout.introH+18*factor;}
  if(state.routinePeriod){textBlock(context,state.routinePeriod,x,y,width,sizes.period,700,'#600b14',state.alignment,1.23);y+=layout.periodH+20*factor;}
  layout.groups.forEach((group,groupIndex)=>{
    textBlock(context,group.name,x+15,y,width-30,sizes.name,800,'#600b14','center',1.23);y+=group.nameH+18*factor;
    group.periods.forEach((period,periodIndex)=>{
      rounded(context,x,y,width,period.height,Math.min(52*factor,period.height/2),period.status==='open'?'#009846':'#d50716');
      textBlock(context,period.time,x+22,y+(period.height-period.timeH)/2,layout.timeW,period.timeSize,600,'#fff','center',1.23);
      const statusX=x+layout.timeW+35,statusH=period.statusH+(period.descriptionH?period.descriptionH+6*factor:0),statusY=y+(period.height-statusH)/2;
      textBlock(context,period.label,statusX,statusY,layout.statusW,sizes.status,800,'#fff','center',1.23);
      if(period.descriptionH)textBlock(context,period.description,statusX,statusY+period.statusH+6*factor,layout.statusW,sizes.description,600,'#fff','center',1.23);
      y+=period.height+(periodIndex<group.periods.length-1?12*factor:0);
    });
    if(groupIndex<layout.groups.length-1)y+=30*factor;
  });
  if(layout.noteH)textBlock(context,state.note.trim(),x,y+22*factor,width,sizes.note,600,'#600b14',state.alignment,1.23);
  context.restore();
  return {level:'ok',message:'Modelo por delegacia: nomes no branco, aberto em verde e fechado em vermelho.',block:false,presentation:'routine'};
}
