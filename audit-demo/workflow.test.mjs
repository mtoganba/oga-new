import {test} from "node:test";
import assert from "node:assert/strict";
import {acknowledge,seed,blank,lookup,current,dispatch,recordParty,today,upgradeAudits,requestTimeout,nextTask,openPoints} from "./src/audit/domain.ts";
import {provision,answerCommission,dueOn,provisionRecommendation,reviewRecommendation} from "./src/audit/commission.ts";
import {appealDeadline,appealInfo,saveAppealDraft,signWithObjection,submitAppeal,advanceAppeal} from "./src/audit/appeals.ts";
const file=new File(["test"],"file.pdf",{type:"application/pdf"});
function scenario(id="vga-38"){
 const s=seed(), c=s.cases.find(x=>x.id===id);
 const doc=kind=>c.documents.filter(d=>d.kind===kind&&!d.hidden).at(-1);
 const ack=d=>acknowledge(s,d.id);
 const act=(d,key,task,p={},expected=current(d,key)?.id)=>dispatch(s,d.id,key,task,{...blank(),...p},expected);
 return {s,c,doc,ack,act};
}
for(const id of ["vga-42","sva-41"])test(id+" — до ознакомления доступно только поручение",()=>{
 const {c,doc,s,ack}=scenario(id);
 assert.equal(c.documents.filter(x=>!x.hidden).length,1);
 assert.throws(()=>lookup(s,c.documents.find(d=>d.kind==="request").id));
 const a=ack(doc("instruction"));assert.deepEqual(ack(doc("instruction")),a);
 assert.equal(c.documents.filter(x=>!x.hidden).length,3);
 assert.equal(s.log.filter(x=>x.caseId===c.id&&x.label.includes("Подтверждено")).length,1);
});
test("Устаревшая редакция и закрытое дело доступны только для чтения",()=>{
 const {c,ack}=scenario();assert.throws(()=>ack(c.documents.find(x=>x.kind==="request")));
 const closed=scenario("sva-19");assert.throws(()=>closed.ack(closed.doc("report")));
});
test("Решение по отчёту однократно, отказ фиксирует аудитор",()=>{
 const {ack,act,doc}=scenario(),r=doc("report");
 assert.throws(()=>act(r,"reply","sign",{choice:"sign"}));
 ack(r);
 assert.throws(()=>act(r,"reply","sign",{choice:"refuse"}));
 assert.throws(()=>act(r,"reply","sign",{choice:"object",text:"  "}));
 act(r,"reply","sign",{choice:"sign"});assert.equal(current(r,"appeal"),undefined);
 assert.throws(()=>act(r,"reply","sign",{choice:"object",text:"Обоснование"}));
});
test("Проект возражений, проверка, подпись, отправка в АК и входящее решение",()=>{
 const {ack,act,doc}=scenario(),r=doc("report");ack(r);
 act(r,"reply","sign",{choice:"object",text:"Довод"});assert.equal(current(r,"appeal").stage,"draft");
 assert.throws(()=>act(r,"appeal","send"));
 act(r,"appeal","sign",{points:["0"],text:"Поставка подтверждена"});
 assert.throws(()=>act(r,"appeal","draft"));act(r,"appeal","send",{text:"Подмена"});
 assert.equal(current(r,"appeal").text,"Поставка подтверждена");
 assert.equal(doc("result"),undefined);act(r,"appeal","review");assert.equal(doc("result").receipt,null);
});
test("По каждому пункту требуется файл или мотивированный отказ",()=>{
 const {ack,act,doc}=scenario(),r=doc("request");ack(r);
 const rows=r.points.map(p=>({...p,files:[file],note:""}));rows[1].refused=true;rows[1].files=[];
 assert.throws(()=>act(r,"reply","send",{rows}));rows[1].note="Нет полномочий";
 act(r,"reply","send",{rows});assert.throws(()=>act(r,"reply","send",{rows}));act(r,"reply","review");
 assert.equal(current(r).stage,"partial");
 assert.deepEqual(current(r).rows.map(x=>x.outcome),["Сведения приняты","Отказ зафиксирован"]);
 assert.match(doc("obstruction").detail,/Нет полномочий/);
});
test("Новое требование относится только к недостающему пункту",()=>{
 const {ack,act,doc}=scenario("sva-37"),r=doc("request");
 const fill=d=>{ack(d);act(d,"reply","send",{rows:d.points.map(p=>({...p,files:[file],note:""}))});act(d,"reply","review")};
 fill(r);assert.equal(current(r).stage,"returned");const next=doc("request");
 assert.notEqual(next.sourceId,r.sourceId);assert.equal(next.points.length,1);
 fill(next);assert.equal(current(next).stage,"accepted");assert.equal(doc("request"),next);
});
test("Один ответ о мерах на дело. Возврат сохраняет подписанную версию",()=>{
 const {ack,act,doc}=scenario("sva-37"),r=doc("conclusion");ack(r);ack(doc("prescription"));
 assert.throws(()=>act(doc("prescription"),"measures","sign",{text:"Вторая форма"}));
 for(const value of ["Справка","Приказ № 1"]){
   act(r,"measures","sign",{text:value});act(r,"measures","send");act(r,"measures","review");
 }
 assert.equal(r.history.measures[0].stage,"returned");assert.ok(r.history.measures[0].reason);
 assert.equal(current(r,"measures").stage,"accepted");assert.equal(current(r,"measures").version,2);
});
test("Снятие с контроля происходит только по решению источника и по одному пункту",()=>{
 const {ack,act,doc}=scenario(),r=doc("prescription");ack(r);
 const key=r.points[0].id, data={text:"Исполнено",rows:[{id:key,date:today(),files:[]}]};
 assert.throws(()=>act(r,key,"send",data));act(r,key,"send",{...data,files:[file]});
 assert.equal(current(r,key).stage,"sent");act(r,key,"review");
 assert.equal(current(r,key).stage,"closed");assert.equal(current(r,r.points[1].id),undefined);
 assert.throws(()=>act(r,key,"send",{...data,files:[file]}));
});
test("Третьи лица связаны с актуальным отчётом и пунктами реестра",()=>{
 const {s,c,doc,ack}=scenario(),r=doc("report");
 const notice={name:"ТОО",bin:"",date:today(),ids:["0"],files:[file]};
 const none=()=>recordParty(s,r.id,"none",notice,"Не затронуты");
 assert.throws(none);ack(r);assert.throws(()=>recordParty(s,r.id,"add",{...notice,bin:"1"},""));
 recordParty(s,r.id,"add",notice,"");assert.throws(none);
 const row=c.parties[0];assert.throws(()=>recordParty(s,r.id,"position",row,"Согласны"));
 recordParty(s,r.id,"receipt",row,"");recordParty(s,r.id,"position",row,"Согласны");assert.equal(row.reply.text,"Согласны");
});
test("Встречные акты ВГА различаются по действиям и не создают возражение к основному отчёту",()=>{
 const {doc,ack,act}=scenario("vga-29");
 assert.equal(doc("inspection").action,null);assert.equal(doc("obstruction").action,null);
 const a=doc("act");ack(a);act(a,"reply","sign",{choice:"object",text:"Довод"});
 assert.equal(current(a,"appeal"),undefined);assert.equal(scenario("sva-28").doc("inspection"),undefined);
});
for (const id of ['sva-28','vga-29'])test(id+' — встречное требование и подписание акта',()=>{
 const {doc,ack,act}=scenario(id), d=doc('request'), a=doc('act');
 const rows=d.points.map(p=>({...p,files:[],note:''}));
 assert.throws(()=>ack(d));assert.throws(()=>act(d,'reply','send',{rows}));
 rows[0].note='Сведения по договору';act(d,'reply','send',{rows});act(d,'reply','review');
 assert.equal(current(d).stage,'accepted');assert.equal(d.receipt,null);
 assert.throws(()=>act(a,'reply','sign',{choice:'sign'}));ack(a);
 act(a,'reply','sign',{choice:'object',text:'Пересчитать объём'});
 assert.equal(current(a).choice,'object');assert.equal(current(a,'appeal'),undefined);
 assert.throws(()=>act(a,'appeal','draft'));
});
test('Отказ по всем пунктам сохраняет причины, без принятия сведений',()=>{
 const {doc,ack,act}=scenario(), d=doc('request');ack(d);
 act(d,'reply','send',{rows:d.points.map(p=>({...p,refused:true,note:'Документы не поступали',files:[]}))});
 act(d,'reply','review');assert.equal(current(d).stage,'registered');
 assert.ok(current(d).rows.every(x=>x.outcome==='Отказ зафиксирован'));
});
test('Для мер нужны обе отметки, изменение до отправки требует новой подписи',()=>{
 const {doc,ack,act}=scenario(), d=doc('conclusion');ack(d);
 const edit=task=>act(d,'measures',task,{text:'Сверка'});
 assert.throws(()=>edit('sign'));ack(doc('prescription'));
 edit('sign');const first=current(d,'measures');edit('reopen');
 assert.equal(current(d,'measures').stage,'draft');assert.throws(()=>edit('send'));
 act(d,'measures','sign',{text:'Уточнено'});edit('send');assert.throws(()=>edit('reopen'));edit('review');
 assert.equal(first.text,'Сверка');assert.equal(first.stage,'signed');
 assert.equal(current(d,'measures').version,2);assert.equal(current(d,'measures').stage,'accepted');
 assert.equal(current(doc('prescription'),doc('prescription').points[0].id),undefined);
});
const day='2026-12-31',at=day+'T06:00:00Z';
const answer={requestId:'id1',text:'Поставка подтверждена',leader:'Руководитель',position:'Директор',files:[file]};
test('АК — проект и срок замечаний, идемпотентность, запрет действия после закрытия',()=>{
 const s=seed();provision(s,at,day);
 const c=s.cases.find(c=>c.id==='ak-51'),d=c.documents[0];
 assert.throws(()=>acknowledge(s,d.id));assert.equal(d.attachments.length,1);
 for(const key of ['leader','position','requestId','text'])assert.throws(()=>answerCommission(s,d.id,{...answer,[key]:' '},at,day));
 assert.equal(nextTask(c,d),'commission');
 const send=()=>answerCommission(s,d.id,answer,at,day);
 assert.deepEqual(send(),send());assert.equal(c.documents.length,2);assert.equal(d.replies.length,1);
 assert.equal(d.replies[0].attachments.length,1);
 const draft=c.documents[1];assert.equal(draft.action.deadline,'2027-01-05');
 assert.equal(nextTask(c,d),undefined);assert.equal(nextTask(c,draft),undefined);
 const remark=date=>answerCommission(s,draft.id,{...answer,requestId:'remark'},at,date);
 assert.throws(()=>remark('2027-01-06'));remark(dueOn(day));
 assert.equal(c.status,'closed');assert.equal(c.documents.at(-1).kind,'final-answer');
 assert.throws(()=>answerCommission(s,draft.id,{...answer,requestId:'new'},at,day));
});
test('АК — адресату запроса по чужому обращению недоступны итог и срок дела',()=>{
 const s=seed();provision(s,at,day);
 const c=s.cases.find(c=>c.id==='ak-52'),d=c.documents[0];
 assert.equal(c.applicant,false);assert.equal(c.end,null);
 answerCommission(s,d.id,answer,at,day);assert.equal(c.documents.length,1);
 assert.throws(()=>answerCommission(s,d.id,{...answer,requestId:'new'},at,day));
});
test('Переход с первой версии сохраняет черновики, не дублирует обращения и приложения',()=>{
 const {s,doc,ack,act,c}=scenario('sva-37'), r=doc('report');ack(r);
 act(r,'reply','sign',{choice:'object',text:'Довод'});const before=structuredClone(r.history);
 c.documents.push({...r,kind:'registry',id:'old-register',sourceId:'registry'});
 for(let i=0;i<2;i++){upgradeAudits(s);provision(s,at,day)}
 assert.equal(s.cases.length,10);assert.equal(doc('registry'),undefined);
 assert.deepEqual(r.history,before);assert.equal(r.attachments.length,1);
 assert.ok(s.files[r.attachments[0].id].size>0);
});
test('Только СВА принимает самостоятельный ответ на предписание без изменения исполнения',()=>{
 const {doc,act}=scenario('sva-37'), d=doc('prescription');
 assert.throws(()=>act(d,'respond','send',{text:' '}));
 act(d,'respond','send',{files:[file]});assert.equal(current(d,'respond').stage,'delivered');
 act(d,'respond','send',{text:'Дополнение'});assert.equal(d.history.respond.length,2);
 assert.ok(d.points.every(p=>!current(d,p.id)));assert.equal(d.receipt,null);
 assert.equal(current(doc('conclusion'),'measures'),undefined);
 const v=scenario('vga-38'), order=v.doc('prescription');v.ack(order);
 assert.throws(()=>v.act(order,'respond','send',{text:'Ответ'}));
});
test('Срок обычного требования учитывается после ознакомления, встречного — сразу',()=>{
 const {c,doc,ack,act}=scenario(), d=doc('request');
 d.action.deadline='2020-01-01';
 assert.equal(requestTimeout(c,d),'');ack(d);
 assert.match(requestTimeout(c,d),/решение аудитора/);assert.throws(()=>act(d,'reply','draft'),/Срок истёк/);
 const cross=scenario('sva-28'), x=cross.doc('request');x.action.deadline='2020-01-01';
 assert.equal(requestTimeout(cross.c,x,Date.parse(x.action.deadline)-1),'');
 assert.match(requestTimeout(cross.c,x),/Отказ зарегистрирован автоматически/);
 assert.throws(()=>cross.act(x,'reply','send',{rows:[{...x.points[0],files:[file],note:''}]}),/Срок истёк/);
});
test('Срок, истёкший после отправки, не отменяет уже полученный ответ',()=>{
 const {doc,c,act}=scenario('vga-29'), d=doc('request');
 act(d,'reply','send',{rows:[{...d.points[0],files:[],note:'Доставлено'}]});
 d.action.deadline='2020-01-01';
 assert.equal(requestTimeout(c,d),'');act(d,'reply','review');assert.equal(current(d).stage,'accepted');
});

for(const id of ['vga-38','sva-37'])test(id+' — после повторного входа видна подпись, затем подготовка и отправка возражений',()=>{
  const {c,s,doc,ack,act}=scenario(id), d=doc('report');
  const reload=()=>{const {c,d:report}=lookup(structuredClone(s),d.id);return nextTask(c,report)};
  assert.equal(reload(),undefined);ack(d);assert.equal(reload(),'signReport');
  assert.equal(nextTask(c,doc('instruction')),undefined);
  act(d,'reply','sign',{choice:'object',text:'Замечание'});assert.equal(reload(),'appealDraft');
  act(d,'appeal','sign',{points:['0'],text:'Поставка подтверждена'});assert.equal(reload(),'sendAppeal');
  assert.equal(current(d,'appeal').sentAt,undefined);
  act(d,'appeal','send');assert.equal(reload(),undefined);
  act(d,'appeal','review');assert.equal(reload(),undefined);
  assert.equal(nextTask(c,doc('result')),undefined);
});
test('Подпись без возражений завершает работу с отчётом, акт не порождает проект возражений',()=>{
  const main=scenario(), report=main.doc('report');
  main.ack(report);main.act(report,'reply','sign',{choice:'sign'});
  assert.equal(nextTask(main.c,report),undefined);
  const {c,doc,ack,act}=scenario('sva-28'),d=doc('act');
  assert.equal(nextTask(c,d),undefined);ack(d);assert.equal(nextTask(c,d),'signAct');
  act(d,'reply','sign',{choice:'object',text:'Уточнение'});assert.equal(nextTask(c,d),undefined);
});
test('Требования по актуальной версии, по встречному аудиту и по истечении срока',()=>{
  const {c,doc,ack,act}=scenario(),d=doc('request');
  assert.equal(nextTask(c,c.documents.find(x=>x.kind==='request')),undefined);
  assert.equal(nextTask(c,d),undefined);ack(d);assert.equal(nextTask(c,d),'answer');
  act(d,'reply','draft');assert.equal(nextTask(c,d),'requestDraft');
  d.action.deadline='2001-01-01';assert.equal(nextTask(c,d),undefined);
  const cross=scenario('vga-29'), request=cross.doc('request');
  assert.equal(nextTask(cross.c,request),'answer');
  cross.act(request,'reply','send',{rows:request.points.map(p=>({...p,note:'Сведения',files:[]}))});
  assert.equal(nextTask(cross.c,request),undefined);
});
test('Два основания, подпись, новая редакция, отправка и возврат ответа о мерах',()=>{
  const {c,doc,act,ack}=scenario('sva-37'),d=doc('conclusion'),order=doc('prescription');
  const step=()=>nextTask(c,d),edit=task=>act(d,'measures',task,{text:'Сведения'});
  ack(d);assert.equal(step(),undefined);ack(order);assert.equal(step(),'measures');
  edit('draft');assert.equal(step(),'measuresDraft');
  edit('sign');assert.equal(step(),'sendMeasures');
  edit('send');assert.equal(step(),undefined);
  edit('review');assert.equal(step(),'reviseMeasures');
  edit('sign');assert.equal(step(),'sendMeasures');edit('reopen');assert.equal(step(),'measuresDraft');
  edit('sign');edit('send');edit('review');assert.equal(step(),undefined);
});
test('Один документ учитывается один раз, возврат пункта возобновляет работу',()=>{
  const {c,doc,ack,act}=scenario('sva-37'),d=doc('prescription');
  act(d,'respond','draft',{text:'Черновик'});assert.equal(nextTask(c,d),'svaDraft');
  act(d,'respond','send',{text:'Ответ'});assert.equal(nextTask(c,d),undefined);
  ack(d);assert.equal(nextTask(c,d),'points');assert.equal(openPoints(d).length,2);
  assert.equal(c.documents.filter(x=>nextTask(c,x)).length,1);
  for(const {id} of d.points)act(d,id,'send',{text:'Исполнено',rows:[{id,date:today(),files:[]}],files:[file]});
  assert.equal(nextTask(c,d),undefined);
  act(d,d.points[0].id,'review');assert.equal(nextTask(c,d),'revisePoints');assert.equal(openPoints(d).length,1);
  act(d,'respond','draft',{text:'Дополнение'});assert.equal(nextTask(c,d),'revisePoints');
});
test('Закрытые дела, скрытые документы и недоступные действия не попадают в очередь',()=>{
  for(const id of ['sva-19','vga-20','sva-41','vga-42']){
    const {c}=scenario(id);assert.equal(c.documents.some(d=>nextTask(c,d)),false);
  }
  const {c,doc,ack}=scenario(),d=doc('report');ack(d);
  d.action.closed=true;assert.equal(nextTask(c,d),undefined);
});
test('Рекомендация ДАВГА не меняет дела аудита. Письмо о возврате повторно открывает один документ',()=>{
  const {s,ack,doc,act}=scenario();
  const report=doc('report');ack(report);act(report,'reply','sign',{choice:'object',text:'Сохранить'});
  const history=structuredClone(report.history);provision(s,at,day);
  provisionRecommendation(s,at,day);provisionRecommendation(s,at,day);
  assert.equal(s.cases.length,11);assert.deepEqual(report.history,history);
  const c=s.cases.find(c=>c.id==='ak-53'),d=c.documents[0], form={...answer,result:'training'};
  assert.equal(nextTask(c,d),'recommendation');
  assert.throws(()=>answerCommission(s,d.id,answer,at,day),/результат/);
  assert.throws(()=>answerCommission(s,d.id,{...form,kept:['foreign']},at,day),/недоступно/);
  assert.throws(()=>answerCommission(s,d.id,{...form,files:[new File(['test'],'test.exe')]},at,day));
  answerCommission(s,d.id,form,at,day);answerCommission(s,d.id,form,at,day);
  assert.equal(d.replies.length,1);assert.equal(nextTask(c,d),undefined);
  reviewRecommendation(s,d.id,at,day);
  const second=c.documents[1];
  assert.equal(second.version,2);assert.equal(nextTask(c,d),undefined);assert.equal(nextTask(c,second),'reviseRecommendation');
  assert.throws(()=>reviewRecommendation(s,d.id,at,day));
  const attachment=d.replies[0].attachments[0];
  answerCommission(s,second.id,{...form,files:[],kept:[attachment.id],requestId:'second'},at,day);
  assert.deepEqual(second.replies[0].attachments,[attachment]);
  assert.equal(nextTask(c,second),undefined);reviewRecommendation(s,second.id,at,day);
  assert.equal(second.executedOn,day);assert.equal(c.status,'closed');assert.equal(nextTask(c,second),undefined);
  assert.throws(()=>answerCommission(s,second.id,{...form,requestId:'repeat'},at,day));
});

// Возражения на отчёт и жалобы на предписание, поданные из кабинета
const form=(points,part={})=>({id:'a1',revision:0,lang:'ru',place:'г. Астана',postalAddress:'г. Астана, ул. Учебная, 1',leader:'А. Сәрсенов',
  leaderPosition:'Руководитель',other:'',grounds:points.map((pointId,i)=>({id:'g'+i,pointId,circumstances:'Довод '+i,keep:[]})),...part});
const pack=points=>new Map(points.map((_,i)=>['g'+i,[new File(['x'],'file-'+i+'.pdf')]]));
test('Сроки: 10 рабочих дней со дня после поступления отчёта, 6 месяцев со дня ознакомления с предписанием',()=>{
  const {c,doc}=scenario(),r=doc('report'),p=doc('prescription');
  r.receivedAt='2026-12-24T06:00:00Z';assert.equal(appealDeadline(c,r),'2027-01-12');
  assert.equal(appealInfo(c,r,'2027-01-12','ru').available,true);assert.equal(appealInfo(c,r,'2027-01-13','ru').available,false);
  assert.equal(appealInfo(c,p,day,'ru').available,false);
  p.receipt={at:'2026-08-31T06:00:00Z',actor:'А'};assert.equal(appealDeadline(c,p),'2027-02-28');
  assert.equal(appealInfo(c,p,'2027-02-28','ru').available,true);assert.equal(appealInfo(c,p,'2027-03-01','ru').available,false);
  const sva=scenario('sva-37');assert.equal(appealInfo(sva.c,sva.doc('prescription'),day,'ru'),null);
  assert.equal(appealInfo(sva.c,sva.doc('report'),day,'ru').points.filter(x=>x.kind==='report-point').length,9);
});
test('Возражение: черновик, обязательные поля, ознакомление, повтор пакета, второе возражение',()=>{
  const {s,c,doc}=scenario(),r=doc('report'),points=['violation:2','report-item:12'];r.receivedAt=at;
  const saved=saveAppealDraft(s,r.id,form(points,{leader:''}),pack(points),at,day);
  assert.equal(saved.grounds[1].files[0].filename,'file-1.pdf');assert.equal(r.receipt,null);
  const keep=saved.grounds.map(g=>({id:g.id,pointId:g.pointId,circumstances:g.circumstances,keep:g.files.map(f=>f.id)}));
  const send=(part={},date=day)=>submitAppeal(s,r.id,form(points,{revision:1,grounds:keep,...part}),new Map(),at,date);
  assert.throws(()=>send({leader:' '}),/ФИО/);assert.throws(()=>send({place:''}),/место/);assert.throws(()=>send({leaderPosition:''}),/должность/);
  assert.throws(()=>send({grounds:[{...keep[0],keep:[]}]}),/Приложите/);
  assert.throws(()=>send({grounds:[keep[0],{...keep[1],pointId:'violation:2'}]}),/Выберите/);
  assert.throws(()=>send({revision:0}),/другой вкладке/);assert.throws(()=>send({},'2027-06-01'),/истёк/);
  const a=send();assert.equal(send(),a);
  assert.equal(s.appeals.submitted.length,1);assert.equal(s.appeals.drafts.length,0);assert.ok(r.receipt);
  assert.equal(a.postalAddress,'г. Астана');assert.equal(a.grounds[0].point.section,'11');
  const second=submitAppeal(s,r.id,form(['report-item:1'],{id:'a2'}),pack(['x']),at,day);assert.notEqual(second.number,a.number);
  // Подпись отчёта после подачи: только с возражениями, без нового проекта
  assert.throws(()=>dispatch(s,r.id,'reply','sign',{...blank(),choice:'sign'}),/уже подано/);
  dispatch(s,r.id,'reply','sign',{...blank(),choice:'object',text:'Довод'});
  assert.equal(current(r,'appeal').complaintId,'a2');assert.equal(nextTask(c,r),undefined);
});
test('Рассмотрение: строка запроса на каждый пункт, срок 20 рабочих дней, решение поступает в дело',()=>{
  const {s,doc,ack,act}=scenario(),r=doc('report');r.receivedAt=at;ack(r);
  act(r,'reply','sign',{choice:'object',text:'Довод'});
  const points=['report-item:11','violation:1'],a=submitAppeal(s,r.id,form(points),pack(points),at,day);
  assert.equal(current(r,'appeal').stage,'sent');
  advanceAppeal(s,a.id,at,day);assert.equal(a.status,'reviewing');assert.equal(a.dueOn,dueOn('2027-01-01',20));
  assert.throws(()=>advanceAppeal(s,a.id,at,day));
  const c=s.cases.find(c=>c.complaintId===a.id);
  assert.equal(c.documents[0].body.split('\n').length,3);assert.match(c.documents[0].body,/2\. Нарушение № 1, пункт 11 отчёта\. Расхождение/);
  answerCommission(s,c.documents[0].id,answer,at,day);
  assert.equal(c.documents[1].action.deadline,'2027-01-06');assert.throws(()=>advanceAppeal(s,a.id,at,'2027-01-06'));
  advanceAppeal(s,a.id,at,'2027-01-08');
  assert.equal(a.status,'finalReceived');assert.equal(current(r,'appeal').stage,'accepted');assert.ok(doc('result'));
});
test('Жалоба: только после ознакомления, адрес обязателен, пункты своего предписания, связанный отчёт',()=>{
  const {s,doc,ack}=scenario(),p=doc('prescription'),points=[p.points[1].id];
  assert.throws(()=>submitAppeal(s,p.id,form(points),pack(points),at,day),/недоступна/);ack(p);
  const today=dueOn(new Date().toISOString().slice(0,10),1);
  assert.throws(()=>submitAppeal(s,p.id,form(points,{postalAddress:''}),pack(points),at,today),/адрес/);
  assert.throws(()=>submitAppeal(s,p.id,form(['violation:1']),pack(points),at,today),/пункт/);
  const a=submitAppeal(s,p.id,form(points,{lang:'kk',other:'Дополнение'}),pack(points),at,today);
  assert.equal(a.target.relatedAct.number,doc('report').number);assert.equal(a.grounds[0].point.number,'2');assert.match(a.grounds[0].point.title,/ресімдеу/);
  assert.match(a.number,/^Ж-/);
});
test('Окно подписания: отчёт подписан с возражениями и возражение подано одним действием',()=>{
  const {s,c,doc,ack}=scenario(),r=doc('report'),points=['violation:1'];r.receivedAt=at;ack(r);
  assert.throws(()=>signWithObjection(s,r.id,form(points,{leader:''}),pack(points),at,day),/ФИО/);assert.equal(current(r),undefined);
  const a=signWithObjection(s,r.id,form(points),pack(points),at,day);
  assert.equal(signWithObjection(s,r.id,form(points),pack(points),at,day),a);
  assert.equal(current(r).choice,'object');assert.match(current(r).text,/ВЗ-/);assert.equal(r.history.reply.length,1);
  assert.equal(current(r,'appeal').complaintId,a.id);assert.equal(current(r,'appeal').stage,'sent');
  assert.equal(nextTask(c,r),undefined);assert.equal(r.action.pending,false);assert.equal(s.appeals.submitted.length,1);
});
