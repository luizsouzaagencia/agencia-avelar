  async function round(room,role,message){
    if(!alive||!settings.ready||!model.value||!effort.value)throw Error('Conecte o serviço no chat e tente novamente.');
    if(!role||message.length>11000)throw Error('Confira o especialista e o tamanho do texto antes de continuar.');
    let r=await api('send',{id:uid(),chat:room,officeRound:true,agent:role,message,files:[],model:model.value,effort:effort.value,openLibrary:false,context:{brand:context().brand,products:[]}});
    const until=Date.now()+600000;
    while(alive&&r.state==='running'){
      activity(r);
      if(Date.now()>until)throw Error('Consulte a tarefa no chat. O acompanhamento excedeu dez minutos.');
      await new Promise(resolve=>setTimeout(resolve,900));
      if(!alive)throw Error('Sessão encerrada');
      r=await api('run',{id:r.id});
    }
    if(!alive)throw Error('Sessão encerrada');
    activity(r);refresh().catch(error);
    const result=r.tasks.find(t=>t.agent===role&&t.state==='done')?.text;
    if(r.state!=='done'||!result?.trim())throw Error('A etapa não entregou texto. Confira a conversa.');
    return result;
  }
