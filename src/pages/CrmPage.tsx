import {useCallback,useDeferredValue,useEffect,useMemo,useRef,useState,type FormEvent,type DragEvent,type ChangeEvent} from 'react';
import {ArrowRight,Check,Clock,FileDown,Handshake,Plus,Search,Users} from 'lucide-react';
import {brl,toCents,today,can} from '../lib/format';
import Papa from 'papaparse';
import CrmIntelligencePanel from './CrmIntelligencePanel';

type Props={token:string;session:FinanceiroSession;onOpenFinance:(entry:FinanceEntry)=>void;onOpenRegistry:()=>void;tourActive:boolean;tourRun:number;onStartTour:()=>void;onCloseTour:()=>void};
type Tab='pipeline'|'leads'|'tasks'|'quotes'|'agenda'|'reports'|'goals'|'pipelines';
const stages:CrmStage[]=['NEW','QUALIFIED','PROPOSAL','WON','LOST'];
const names:Record<CrmStage,string>={NEW:'Contato',QUALIFIED:'Qualificado',PROPOSAL:'Proposta',WON:'Ganho',LOST:'Perdido'};
const leadNames:Record<CrmLead['status'],string>={NEW:'Novo',QUALIFIED:'Qualificado',CONVERTED:'Cliente convertido',DISCARDED:'Descartado'};
const quoteNames:Record<CrmQuoteStatus,string>={DRAFT:'Rascunho',SENT:'Enviada',ACCEPTED:'Aceita',REJECTED:'Recusada'};
const activityNames:Record<CrmActivity['kind'],string>={CALL:'Ligação',EMAIL:'E-mail',WHATSAPP:'WhatsApp',MEETING:'Reunião',NOTE:'Nota'};
const financeNames:Record<FinanceEntry['status'],string>={OPEN:'Em aberto',PARTIAL:'Parcial',SETTLED:'Quitado',CANCELLED:'Cancelado'};
const emptyLead={name:'',document:'',phone:'',email:'',source:'MANUAL',notes:''};
const crmTourSteps=[
 {tab:'leads',title:'Cadastre um lead',detail:'Na aba Leads, use Novo lead para registrar um contato com nome e formas de contato. Você também pode importar CSV com prévia de duplicados.'},
 {tab:'pipeline',title:'Crie uma oportunidade',detail:'Em Nova oportunidade, escolha um lead ou cliente, informe o negócio, a estimativa e a previsão. O valor representa potencial comercial, não saldo financeiro.'},
 {tab:'pipeline',title:'Acompanhe o funil',detail:'O funil organiza negociações por etapa. Abra uma oportunidade ou arraste o cartão para avançar. Marcar como ganha não cria cobrança.'},
 {tab:'quotes',title:'Prepare uma proposta',detail:'Selecione uma oportunidade no funil para adicionar itens, gerar versões e salvar a proposta em PDF. A aba Propostas permite localizar negociações para revisar.'},
 {tab:'pipeline',title:'Confirme os recebíveis',detail:'Após ganhar a venda, converter o lead em cliente e selecionar uma proposta, abra a oportunidade. Visualize as parcelas e só depois use Confirmar e criar recebíveis. Sem esse clique, nada entra no Financeiro.'}
] as const;
const firstItem={description:'',quantity:'1',price:''};
type ItemDraft=typeof firstItem;
function errorMessage(error:unknown){return error instanceof Error?error.message:String(error);}
function niceDate(iso:string|null){if(!iso)return 'Sem prazo';const [y,m,d]=iso.slice(0,10).split('-');return [d,m,y].join('/');}

type CsvStreamParser={pause():void;resume():void;abort():void};
function streamCsv(file:File,processBatch:(rows:CrmImportRow[],start:number)=>Promise<void>):Promise<void> {
 return new Promise<void>((resolve,reject)=>{
  let pending:CrmImportRow[]=[],line=0,failed=false;
  const stop=(parser:CsvStreamParser,error:unknown)=>{if(failed)return;failed=true;parser.abort();reject(error);};
  Papa.parse(file,{
   header:true,skipEmptyLines:true,
   transformHeader:(h)=>h.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\s_-]/g,''),
   step:(result:{data:Record<string,string>;errors:Array<{message:string}>},parser:CsvStreamParser)=>{
    if(failed)return;
    if(result.errors.length){stop(parser,new Error('CSV inválido: '+result.errors[0].message));return;}
    const r=result.data;
    pending.push({name:r.nome||r.name||'',email:r.email||r.correio||'',phone:r.telefone||r.celular||r.phone||'',
      document:r.cpfcnpj||r.documento||r.document||'',source:r.origem||r.source||'CSV',
      notes:r.observacoes||r.notes||''});
    if(pending.length>=500){
     parser.pause();
     const batch=pending;pending=[];
     const start=line;line+=batch.length;
     Promise.resolve(processBatch(batch,start)).then(()=>parser.resume(),error=>stop(parser,error));
    }
   },
   complete:()=>{
    if(failed)return;
    const batch=pending;pending=[];
    Promise.resolve(batch.length?processBatch(batch,line):undefined).then(()=>resolve(),reject);
   },
   error:(error:Error)=>{if(!failed){failed=true;reject(error);}}
  });
 });
}

export default function CrmPage({token,session,onOpenFinance,onOpenRegistry,tourActive,tourRun,onStartTour,onCloseTour}:Props){
 const api=window.financeiro!;
 const editable=can(session,'crm.manage'),quotesAllowed=can(session,'crm.quotes');
 const convertible=can(session,'crm.convert'),billingAllowed=can(session,'crm.billing.confirm');
 const [tab,setTab]=useState<Tab>('pipeline');
 const [tourStep,setTourStep]=useState(0);
 useEffect(()=>{
  if(!tourActive)return;
  setTourStep(0);setTab('leads');
 },[tourActive,tourRun]);
 function goTourStep(index:number){
  if(index<0||index>=crmTourSteps.length)return;
  setTourStep(index);
  setTab(crmTourSteps[index].tab);
  setQuery('');
 }
 function finishTour(){
  window.localStorage.setItem('artisys-financeiro-crm-tour-v1:'+session.user.id,'done');
  onCloseTour();
 }
 const [leads,setLeads]=useState<CrmLead[]>([]);
 const [leadCursor,setLeadCursor]=useState<string|null>(null);
 const [leadTotal,setLeadTotal]=useState(0);
 const [leadOptions,setLeadOptions]=useState<CrmLead[]>([]);
 const [leadLookup,setLeadLookup]=useState('');
 const [pickedParty,setPickedParty]=useState<{value:string;name:string}|null>(null);
 const deferredLeadLookup=useDeferredValue(leadLookup);
 const [opportunityCursor,setOpportunityCursor]=useState<string|null>(null);
 const [opportunityTotal,setOpportunityTotal]=useState(0);
 const [stageTotals,setStageTotals]=useState<Record<string,{count:number;amountCents:number}>>({});
 const [refreshVersion,setRefreshVersion]=useState(0);
 const leadRequest=useRef(0),opportunityRequest=useRef(0);
 const [focusedDeal,setFocusedDeal]=useState<CrmOpportunity|null>(null);
 const [pipelines,setPipelines]=useState<CrmPipeline[]>([]);
 const [owners,setOwners]=useState<CrmOwner[]>([]);
 const [pipelineFilter,setPipelineFilter]=useState('');
 const [opportunities,setOpportunities]=useState<CrmOpportunity[]>([]);
 const [tasks,setTasks]=useState<CrmTask[]>([]);
 const [taskCursor,setTaskCursor]=useState<string|null>(null);
 const [taskTotal,setTaskTotal]=useState(0);
 const [customers,setCustomers]=useState<PartyRecord[]>([]);
 const [accounts,setAccounts]=useState<FinanceAccount[]>([]);
 const [categories,setCategories]=useState<FinancialCategory[]>([]);
 const [metrics,setMetrics]=useState<CrmMetrics|null>(null);
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [activities,setActivities]=useState<CrmActivity[]>([]);
 const [history,setHistory]=useState<CrmStageHistory[]>([]);
 const [quotes,setQuotes]=useState<CrmQuote[]>([]);
 const [billingLinks,setBillingLinks]=useState<CrmBillingLink[]>([]);
 const [selectedQuoteId,setSelectedQuoteId]=useState('');
 const [preview,setPreview]=useState<CrmBillingPreview|null>(null);
 const [query,setQuery]=useState('');
 const deferredQuery=useDeferredValue(query);
 const [leadForm,setLeadForm]=useState(emptyLead);
 const [editingLeadId,setEditingLeadId]=useState<string|null>(null);
 const [importFile,setImportFile]=useState<File|null>(null);
 const [importProgress,setImportProgress]=useState('');
 const [importPreview,setImportPreview]=useState<CrmImportPreview|null>(null);
 const [dealForm,setDealForm]=useState({party:'',title:'',amount:'0',ownerId:'',expectedCloseAt:'',pipelineId:''});
 const [note,setNote]=useState('');
 const [activityKind,setActivityKind]=useState<CrmActivity['kind']>('NOTE');
 const [taskForm,setTaskForm]=useState({title:'',dueAt:''});
 const [quoteItems,setQuoteItems]=useState<ItemDraft[]>([firstItem]);
 const [quoteNotes,setQuoteNotes]=useState('');
 const [billing,setBilling]=useState({installments:'1',firstDueAt:today(),accountId:'',categoryId:''});
 const [message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const deal=useMemo(()=>opportunities.find(o=>o.id===selectedId)||((focusedDeal?.id===selectedId)?focusedDeal:null),[opportunities,selectedId,focusedDeal]);
 const selectedQuote=quotes.find(q=>q.id===selectedQuoteId)||quotes[0]||null;
 const hasConfirmedBilling=billingLinks.length>0;
 const activePipeline=pipelines.find(p=>p.id===pipelineFilter)||pipelines.find(p=>p.isDefault)||pipelines[0];
 const activeStages=useMemo(()=>(activePipeline?.stages||[]).filter(s=>s.active).sort((a,b)=>a.position-b.position),[activePipeline]);

 const load=useCallback(async()=>{
  const [l,o,t,c,a,cats,m,pipelinesData,ownersData]=await Promise.all([
   api.crm.listLeadsPage(token,{limit:100}),api.crm.listOpportunitiesPage(token,{limit:100}),api.crm.listTasksPage(token,{limit:100}),
   api.registry.listCustomersPage(token,{limit:100}),can(session,'finance.view')?api.finance.listAccounts(token):Promise.resolve([] as FinanceAccount[]),can(session,'registry.view')?api.registry.listCategories(token):Promise.resolve([] as FinancialCategory[]),
   api.crm.metrics(token),api.crmIntelligence.listPipelines(token),api.crmIntelligence.listOwners(token)
  ]);
  setLeads(l.items);setLeadCursor(l.nextCursor);setLeadTotal(l.total||0);
  setLeadOptions(l.items);
  setOpportunities(o.items);setOpportunityCursor(o.nextCursor);setOpportunityTotal(o.total||0);setStageTotals(o.stageTotals);
  setTasks(t.items);setTaskCursor(t.nextCursor);setTaskTotal(t.total||0);setCustomers(c.items);setAccounts(a);
  setCategories(cats.filter(x=>x.nature==='REVENUE'));setMetrics(m);
  setPipelines(pipelinesData);setOwners(ownersData);
 },[api,token,session]);
 const loadDetail=useCallback(async(id:string)=>{
  const [a,q,b,h]=await Promise.all([
   api.crm.listActivities(token,id),api.crm.listQuotes(token,id),api.crm.listBillingLinks(token,id),api.crm.listStageHistory(token,id)
  ]);
  setActivities(a);setQuotes(q);setBillingLinks(b);setHistory(h);
 },[api,token]);
 useEffect(()=>{void load().catch(e=>setError(errorMessage(e)));},[load]);
 useEffect(()=>{
  setPreview(null);setSelectedQuoteId('');
  if(!selectedId){setActivities([]);setQuotes([]);setBillingLinks([]);setHistory([]);return;}
  void loadDetail(selectedId).catch(e=>setError(errorMessage(e)));
 },[selectedId,loadDetail]);
 async function run(fn:()=>Promise<unknown>,success:string|(()=>string)){
  setBusy(true);setError('');setMessage('');
  try{await fn();await load();setRefreshVersion(v=>v+1);if(selectedId)await loadDetail(selectedId);setMessage(typeof success==='function'?success():success);}
  catch(e){setError(errorMessage(e));}finally{setBusy(false);}
 }


 useEffect(()=>{
  if(tab!=='leads')return;
  const request=++leadRequest.current;
  void api.crm.listLeadsPage(token,{query:deferredQuery,limit:100}).then(page=>{
   if(request!==leadRequest.current)return;
   setLeads(page.items);setLeadCursor(page.nextCursor);setLeadTotal(page.total||0);
  }).catch(e=>{if(request===leadRequest.current)setError(errorMessage(e));});
 },[api,token,tab,deferredQuery,refreshVersion]);
 useEffect(()=>{
  if(tab!=='pipeline'&&tab!=='quotes')return;
  const request=++opportunityRequest.current;
  void api.crm.listOpportunitiesPage(token,{query:deferredQuery,pipelineId:tab==='pipeline'?(activePipeline?.id||''):'',quoteOnly:tab==='quotes',limit:100}).then(page=>{
   if(request!==opportunityRequest.current)return;
   setOpportunities(page.items);setOpportunityCursor(page.nextCursor);setOpportunityTotal(page.total||0);setStageTotals(page.stageTotals);
  }).catch(e=>{if(request===opportunityRequest.current)setError(errorMessage(e));});
 },[api,token,tab,deferredQuery,activePipeline?.id,refreshVersion]);
 useEffect(()=>{
  if(tab!=='pipeline')return;
  let cancelled=false;
  void Promise.all([
   api.crm.listLeadsPage(token,{query:deferredLeadLookup,limit:100}),
   api.registry.listCustomersPage(token,{query:deferredLeadLookup,limit:100})
  ]).then(([leadsPage,customersPage])=>{
   if(!cancelled){setLeadOptions(leadsPage.items);setCustomers(customersPage.items);}
  }).catch(e=>{if(!cancelled)setError(errorMessage(e));});
  return ()=>{cancelled=true;};
 },[api,token,tab,deferredLeadLookup,refreshVersion]);
 useEffect(()=>{
  if(!selectedId||opportunities.some(o=>o.id===selectedId))return;
  let cancelled=false;
  void api.crm.getOpportunity(token,selectedId).then(row=>{if(!cancelled)setFocusedDeal(row);}).catch(e=>{if(!cancelled)setError(errorMessage(e));});
  return ()=>{cancelled=true;};
 },[api,token,selectedId,opportunities]);

 async function loadMoreLeads(){
  if(!leadCursor)return;
  const request=leadRequest.current;
  try{
   const page=await api.crm.listLeadsPage(token,{query:deferredQuery,limit:100,cursor:leadCursor});
   if(request!==leadRequest.current)return;
   setLeads(prev=>{const ids=new Set(prev.map(item=>item.id));return [...prev,...page.items.filter(item=>!ids.has(item.id))];});
   setLeadCursor(page.nextCursor);setLeadTotal(page.total||0);
  }catch(e){if(request===leadRequest.current)setError(errorMessage(e));}
 }
 async function loadMoreTasks(){
  if(!taskCursor)return;
  try{
   const page=await api.crm.listTasksPage(token,{limit:100,cursor:taskCursor});
   setTasks(old=>{const ids=new Set(old.map(item=>item.id));return [...old,...page.items.filter(item=>!ids.has(item.id))];});
   setTaskCursor(page.nextCursor);setTaskTotal(page.total||0);
  }catch(e){setError(errorMessage(e));}
 }
 async function loadMoreOpportunities(){
  if(!opportunityCursor)return;
  const request=opportunityRequest.current;
  try{
   const page=await api.crm.listOpportunitiesPage(token,{query:deferredQuery,pipelineId:tab==='pipeline'?(activePipeline?.id||''):'',quoteOnly:tab==='quotes',limit:100,cursor:opportunityCursor});
   if(request!==opportunityRequest.current)return;
   setOpportunities(prev=>{const ids=new Set(prev.map(item=>item.id));return [...prev,...page.items.filter(item=>!ids.has(item.id))];});
   setOpportunityCursor(page.nextCursor);setOpportunityTotal(page.total||0);setStageTotals(page.stageTotals);
  }catch(e){if(request===opportunityRequest.current)setError(errorMessage(e));}
 }

 async function loadCsv(e:ChangeEvent<HTMLInputElement>){
  const file=e.target.files?.[0];setError('');setMessage('');setImportPreview(null);setImportFile(null);setImportProgress('');
  if(!file)return;
  try{
   const seen=new Set<string>(),sample:CrmImportPreview['rows']=[];
   let ready=0,duplicates=0,invalid=0,processed=0;
   await streamCsv(file,async(rows,start)=>{
    const result=await api.crm.previewLeadImport(token,rows);
    for(let i=0;i<result.rows.length;i++){
     const row=result.rows[i];
     const keys=[row.email?'e:'+row.email:'',row.document?'d:'+row.document:''].filter(Boolean);
     if(!keys.length&&row.phone)keys.push('p:'+row.phone.replace(/\D/g,''));
     const duplicateAcross=keys.some(key=>seen.has(key));
     keys.forEach(key=>seen.add(key));
     const status=row.status==='READY'&&duplicateAcross?'DUPLICATE':row.status;
     const normalized={...row,index:start+i+1,status:status as CrmImportPreview['rows'][number]['status'],
      reason:duplicateAcross&&row.status==='READY'?'Duplicado dentro do arquivo':row.reason};
     if(status==='READY')ready++;else if(status==='DUPLICATE')duplicates++;else invalid++;
     if(status!=='READY'&&sample.length<5)sample.push(normalized);
    }
    processed+=rows.length;
    setImportProgress('Analisados '+processed.toLocaleString('pt-BR')+' registros...');
   });
   setImportFile(file);setImportPreview({rows:sample,ready,duplicates,invalid});
   setImportProgress('Prévia concluída: '+processed.toLocaleString('pt-BR')+' registros.');
  }catch(err){setError(errorMessage(err));}
 }
 async function importCsv(){
  if(!importPreview?.ready||!importFile)return;
  let created=0,skipped=0,processed=0;
  const seen=new Set<string>();
  await run(async()=>{
   await streamCsv(importFile,async rows=>{
    // Preserve cross-batch duplicate semantics without holding the entire CSV in memory.
    const candidates=rows.filter(row=>{
      const keys=[row.email?'e:'+row.email.trim().toLowerCase():'',row.document?'d:'+row.document.replace(/\D/g,''):''].filter(Boolean);
      if(!keys.length&&row.phone)keys.push('p:'+row.phone.replace(/\D/g,''));
      if(keys.some(key=>seen.has(key))){skipped++;return false;}
      keys.forEach(key=>seen.add(key));
      return true;
    });
    if(candidates.length){
      const result=await api.crm.commitLeadImport(token,candidates);
      created+=result.created;skipped+=result.skipped;
    }
    processed+=rows.length;
    setImportProgress('Processados '+processed.toLocaleString('pt-BR')+' registros; cadastrados '+created.toLocaleString('pt-BR')+'.');
   });
   setImportFile(null);setImportPreview(null);
  },()=>created.toLocaleString('pt-BR')+' leads cadastrados, '+skipped.toLocaleString('pt-BR')+' duplicados/inválidos ignorados.');
 }

 async function addLead(e:FormEvent){
  e.preventDefault();
  await run(async()=>{await api.crm.saveLead(token,{...leadForm,id:editingLeadId||undefined});setLeadForm(emptyLead);setEditingLeadId(null);},'Lead cadastrado.');
 }
 async function addDeal(e:FormEvent){
  e.preventDefault();
  await run(async()=>{
   const [kind,id]=dealForm.party.split(':');
   const created=await api.crm.saveOpportunity(token,{
    ...(kind==='lead'?{leadId:id}:{customerId:id}),
    title:dealForm.title,amountCents:dealForm.amount.trim()&&dealForm.amount.trim()!=='0'?toCents(dealForm.amount):0,
    ownerId:dealForm.ownerId||undefined,expectedCloseAt:dealForm.expectedCloseAt||undefined,pipelineId:dealForm.pipelineId||activePipeline?.id
   });
   setSelectedId(created.id);setDealForm({party:'',title:'',amount:'0',ownerId:'',expectedCloseAt:'',pipelineId:''});setTab('pipeline');
  },'Oportunidade criada.');
 }
 async function changeStage(id:string,stage:CrmStage){
  const item=opportunities.find(o=>o.id===id)||((focusedDeal?.id===id)?focusedDeal:null);
  if(!item||item.stage===stage)return;
  let lossReason='';
  if(stage==='LOST'){
   const reason=window.prompt('Qual o motivo da perda?');
   if(!reason?.trim())return;
   lossReason=reason;
  }
  await run(()=>api.crm.moveOpportunity(token,id,stage,{lossReason}),
   stage==='WON'?'Venda marcada como ganha. O recebível continua pendente de confirmação.':'Etapa atualizada.');
 }
 async function addActivity(e:FormEvent){
  e.preventDefault();if(!deal)return;
  await run(async()=>{await api.crm.addActivity(token,{opportunityId:deal.id,kind:activityKind,note});setNote('');},'Atividade registrada.');
 }
 async function addTask(e:FormEvent){
  e.preventDefault();if(!deal)return;
  await run(async()=>{await api.crm.saveTask(token,{opportunityId:deal.id,title:taskForm.title,dueAt:taskForm.dueAt||undefined});setTaskForm({title:'',dueAt:''});},'Tarefa adicionada.');
 }
 async function createQuote(e:FormEvent){
  e.preventDefault();if(!deal)return;
  await run(async()=>{
   const q=await api.crm.createQuote(token,{opportunityId:deal.id,
    items:quoteItems.map(i=>({description:i.description,quantity:Number(i.quantity),unitPriceCents:toCents(i.price)})),
    notes:quoteNotes});
   setQuoteItems([firstItem]);setQuoteNotes('');setSelectedQuoteId(q.id);
  },'Proposta criada. Revise e salve o PDF.');
 }
 async function previewBilling(){
  if(!selectedQuote)return;
  setBusy(true);setError('');
  try{
   setPreview(await api.crm.previewReceivables(token,{
    quoteId:selectedQuote.id,installments:Number(billing.installments),firstDueAt:billing.firstDueAt
   }));
  }catch(e){setError(errorMessage(e));}finally{setBusy(false);}
 }
 async function confirmBilling(){
  if(!preview)return;
  let alreadyConfirmed=false;
  await run(async()=>{
   const result=await api.crm.confirmReceivables(token,{
    quoteId:preview.quoteId,installments:preview.installments.length,firstDueAt:billing.firstDueAt,
    expectedTotalCents:preview.totalCents,categoryId:billing.categoryId||undefined,accountId:billing.accountId||undefined
   });
   alreadyConfirmed=result.alreadyConfirmed;
   setPreview(null);
  },()=>alreadyConfirmed?'Recebíveis já existentes; nenhuma parcela foi duplicada.':'Recebíveis criados e vinculados ao Financeiro.');
 }
 function dragStart(e:DragEvent<HTMLElement>,id:string){e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';}
 async function changeCustomStage(id:string,stage:CrmPipelineStage){
  const item=opportunities.find(o=>o.id===id);
  if(!item||item.stageId===stage.id)return;
  let lossReason='';
  if(stage.legacyStage==='LOST'){
   const reason=window.prompt('Qual o motivo da perda?');if(!reason?.trim())return;
   lossReason=reason;
  }
  await run(()=>api.crmIntelligence.moveToStage(token,id,stage.id,{lossReason}),
   stage.legacyStage==='WON'?'Venda ganha. Confirme o recebível apenas quando desejar.':'Etapa comercial atualizada.');
 }
 function dropStage(e:DragEvent<HTMLElement>,stage:CrmPipelineStage){
  e.preventDefault();if(!editable)return;
  const id=e.dataTransfer.getData('text/plain');
  if(opportunities.some(x=>x.id===id))void changeCustomStage(id,stage);
 }
 // Both filters are applied by SQLite before paging. No hidden results or truncated in-memory search.
 const filtered=opportunities;
 return <section className="page-stack crm-page" data-testid="page-crm">
  <div className="page-header"><div><p className="eyebrow">Comercial</p><h2>CRM — Vendas e prospecção</h2><p className="muted">Relacionamentos e propostas conectados ao Financeiro, sem gerar recebíveis automaticamente.</p></div>
  <button type="button" className="secondary-button" data-testid="crm-tour-restart" onClick={onStartTour}>Ver tour do CRM</button>
  </div>
  {tourActive&&<section className="panel crm-tour" role="region" aria-label="Tour guiado do CRM" data-testid="crm-tour">
   <div className="crm-tour-top"><strong>Conhecendo o CRM · {tourStep+1} de {crmTourSteps.length}</strong><button type="button" className="secondary-button small" onClick={finishTour}>Pular tour</button></div>
   <div aria-live="polite" aria-atomic="true"><h3>{crmTourSteps[tourStep].title}</h3><p className="muted">{crmTourSteps[tourStep].detail}</p></div>
   {!editable&&<p className="muted">Seu perfil possui acesso de consulta. Para cadastrar ou alterar registros, é necessária permissão comercial.</p>}
   <div className="crm-tour-actions"><button type="button" className="secondary-button" disabled={tourStep===0} onClick={()=>goTourStep(tourStep-1)}>Anterior</button>
   <button type="button" className="primary-button" onClick={()=>tourStep===crmTourSteps.length-1?finishTour():goTourStep(tourStep+1)}>{tourStep===crmTourSteps.length-1?'Concluir tour':'Próxima etapa'}</button></div>
  </section>}
  {error&&<div role="alert" className="error-box">{error}</div>}
  {message&&<div role="status" className="success-box">{message}</div>}
  <div className="crm-metrics">
   <div className="metric-card"><span>Leads cadastrados</span><strong>{metrics?.leadCount??leads.length}</strong></div>
   <div className="metric-card"><span>Em negociação</span><strong>{brl((metrics?.stageTotalsCents.NEW||0)+(metrics?.stageTotalsCents.QUALIFIED||0)+(metrics?.stageTotalsCents.PROPOSAL||0))}</strong></div>
   <div className="metric-card"><span>Vendas ganhas</span><strong>{brl(metrics?.stageTotalsCents.WON||0)}</strong><small>Indicador comercial, não saldo bancário</small></div>
   <div className="metric-card"><span>Tarefas atrasadas</span><strong>{metrics?.overdueTasks||0}</strong></div>
  </div>
  <div className="page-toolbar crm-toolbar">
   <div className="segmented" role="tablist" aria-label="Áreas do CRM">
    {([['pipeline','Funil'],['leads','Leads'],['tasks','Tarefas'],['quotes','Propostas'],['agenda','Agenda'],['reports','Indicadores'],['goals','Metas'],['pipelines','Configurar funis']] as const).map(([value,label])=><button key={value} type="button" role="tab" aria-selected={tab===value} tabIndex={tab===value?0:-1} className={(tab===value?'active':'')+(tourActive&&crmTourSteps[tourStep].tab===value?' crm-tour-tab-focus':'')} onClick={()=>{setTab(value);setQuery('');}} onKeyDown={e=>{
     if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
     const items=Array.from(e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')||[]);
     const index=items.indexOf(e.currentTarget);
     const next=e.key==='Home'?0:e.key==='End'?items.length-1:(index+(e.key==='ArrowRight'?1:-1)+items.length)%items.length;
     e.preventDefault();items[next]?.focus();items[next]?.click();
    }}>{label}</button>)}
   </div>
   {(tab==='pipeline'||tab==='leads')&&<label className="search-control"><Search size={16}/><input aria-label={tab==='pipeline'?'Buscar oportunidades':'Buscar leads'} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tab==='pipeline'?'Buscar oportunidades':'Buscar leads'}/></label>}
  </div>
  {(['agenda','reports','goals','pipelines'] as const).includes(tab as 'agenda'|'reports'|'goals'|'pipelines')&&
   <CrmIntelligencePanel mode={tab as 'agenda'|'reports'|'goals'|'pipelines'} token={token} session={session} opportunities={opportunities} pipelines={pipelines} owners={owners} refresh={load}/>}
  {tab==='leads'&&<div className="panel crm-import">
   <div><h3>Importar leads por CSV</h3><p className="muted">Colunas aceitas: nome, email, telefone, cpfcnpj, origem e observacoes. Prévia antes de qualquer cadastro.</p></div>
   <input type="file" accept=".csv,text/csv" aria-label="Arquivo CSV de leads" onChange={e=>void loadCsv(e)}/>
   {importProgress&&<p aria-live="polite" className="muted">{importProgress}</p>}
   {importPreview&&<div className="crm-import-preview">
    <span>Prontos: <strong>{importPreview.ready}</strong></span>
    <span>Duplicados: <strong>{importPreview.duplicates}</strong></span>
    <span>Inválidos: <strong>{importPreview.invalid}</strong></span>
    {importPreview.rows.filter(r=>r.status!=='READY').slice(0,5).map(r=><small key={r.index}>Linha {r.index}: {r.reason}</small>)}
    {editable&&<button type="button" className="primary-button" disabled={busy||importPreview.ready===0} onClick={()=>void importCsv()}>Confirmar importação de {importPreview.ready} lead(s)</button>}
   </div>}
  </div>}
  {tab==='leads'&&<div className={'crm-split'+(tourActive&&tourStep===0?' crm-tour-focus':'')}>
   {editable&&<form className="panel crm-form" onSubmit={e=>void addLead(e)}><h3><Users size={18}/> {editingLeadId?"Editar lead":"Novo lead"}</h3>
    <label>Nome<input required maxLength={240} value={leadForm.name} onChange={e=>setLeadForm({...leadForm,name:e.target.value})}/></label>
    <label>Telefone<input value={leadForm.phone} onChange={e=>setLeadForm({...leadForm,phone:e.target.value})}/></label>
    <label>E-mail<input type="email" value={leadForm.email} onChange={e=>setLeadForm({...leadForm,email:e.target.value})}/></label>
    <label>CPF/CNPJ<input value={leadForm.document} onChange={e=>setLeadForm({...leadForm,document:e.target.value})}/></label>
    <label>Origem<select value={leadForm.source} onChange={e=>setLeadForm({...leadForm,source:e.target.value})}>{['MANUAL','INDICACAO','SITE','INSTAGRAM','WHATSAPP','OUTROS'].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
    <label>Observações<textarea value={leadForm.notes} onChange={e=>setLeadForm({...leadForm,notes:e.target.value})}/></label>
    <button disabled={busy} className="primary-button">{editingLeadId?"Salvar alterações":"Cadastrar lead"}</button>
    {editingLeadId&&<button type="button" className="secondary-button" onClick={()=>{setEditingLeadId(null);setLeadForm(emptyLead);}}>Cancelar edição</button>}
   </form>}
   <div className="panel table-panel table-scroll"><table><thead><tr><th>Lead</th><th>Contato</th><th>Origem</th><th>Situação</th><th>Ações</th></tr></thead><tbody>
    {leads.map(l=><tr key={l.id}><td><strong>{l.name}</strong><small>{l.document||'Sem documento'}</small></td><td>{l.phone||l.email||'—'}</td><td>{l.source}</td><td>{leadNames[l.status]}</td><td><div className="crm-lead-actions">
      {editable&&l.status!=='CONVERTED'&&<button type="button" className="secondary-button small" onClick={()=>{setEditingLeadId(l.id);setLeadForm({name:l.name,document:l.document||'',phone:l.phone||'',email:l.email||'',source:l.source,notes:l.notes||''});}}>Editar</button>}{l.status==='CONVERTED'&&can(session,'registry.manage')&&<button type="button" className="secondary-button small" onClick={onOpenRegistry}>Editar cliente em Cadastros</button>}
      {editable&&l.status!=='CONVERTED'&&<select aria-label={'Status de '+l.name} disabled={busy} value={l.status} onChange={e=>void run(()=>api.crm.setLeadStatus(token,l.id,e.target.value as 'NEW'|'QUALIFIED'|'DISCARDED'),'Status do lead atualizado.')}><option value="NEW">Novo</option><option value="QUALIFIED">Qualificado</option><option value="DISCARDED">Descartado</option></select>}
      {convertible&&!l.customerId&&l.status!=='DISCARDED'&&<button type="button" className="secondary-button small" disabled={busy} onClick={()=>void run(()=>api.crm.convertLead(token,l.id,{}),'Lead convertido usando o cadastro canônico.')}>Converter</button>}
    </div></td></tr>)}
   </tbody></table>{!leads.length&&<div className="empty-state">Cadastre o primeiro lead para começar a prospecção.</div>}</div>
   <div className="table-more" aria-live="polite">Exibindo {leads.length} de {leadTotal} leads. {leadCursor&&<button type="button" className="secondary-button" onClick={()=>void loadMoreLeads()}>Carregar mais leads</button>}</div>
  </div>}
  {tab==='pipeline'&&<>
   {editable&&<form className={'panel crm-newdeal'+(tourActive&&tourStep===1?' crm-tour-focus':'')} onSubmit={e=>void addDeal(e)}>
    <h3><Plus size={18}/> Nova oportunidade</h3>
    <label>Buscar lead ou cliente<input aria-label="Buscar lead para oportunidade" value={leadLookup} onChange={e=>setLeadLookup(e.target.value)} placeholder="Pesquise um nome, email ou telefone"/></label>
    <label>Lead ou cliente<select required value={dealForm.party} onChange={e=>{const value=e.target.value;setDealForm({...dealForm,party:value});const name=leadOptions.find(l=>'lead:'+l.id===value)?.name||customers.find(c=>'customer:'+c.id===value)?.name||'';setPickedParty(value?{value,name}:null);}}><option value="">Selecione</option>{pickedParty?.value&&!([...leadOptions.map(l=>'lead:'+l.id),...customers.map(c=>'customer:'+c.id)].includes(pickedParty.value))&&<option value={pickedParty.value}>{pickedParty.name}</option>}<optgroup label="Leads">{leadOptions.map(l=><option key={l.id} value={'lead:'+l.id}>{l.name}</option>)}</optgroup><optgroup label="Clientes">{customers.map(c=><option key={c.id} value={'customer:'+c.id}>{c.name}</option>)}</optgroup></select></label>
    <label>Nome da oportunidade<input required value={dealForm.title} onChange={e=>setDealForm({...dealForm,title:e.target.value})}/></label>
    <label>Estimativa (R$)<input value={dealForm.amount} onChange={e=>setDealForm({...dealForm,amount:e.target.value})} inputMode="decimal"/></label>
    <label>Responsável<select value={dealForm.ownerId} onChange={e=>setDealForm({...dealForm,ownerId:e.target.value})}><option value="">Sem responsável</option>{owners.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
    <label>Fechamento previsto<input type="date" value={dealForm.expectedCloseAt} onChange={e=>setDealForm({...dealForm,expectedCloseAt:e.target.value})}/></label>
    <button className="primary-button" disabled={busy}>Adicionar</button>
   </form>}
   <label className="crm-pipeline-picker">Funil comercial <select aria-label="Filtrar funil comercial" value={activePipeline?.id||''} onChange={e=>{setPipelineFilter(e.target.value);setSelectedId(null);}}>{pipelines.map(p=><option key={p.id} value={p.id}>{p.name}{p.isDefault?' (principal)':''}</option>)}</select></label>
   <div className={'crm-kanban'+(tourActive&&tourStep===2?' crm-tour-focus':'')} aria-label="Funil de vendas">
    {activeStages.map(stage=><section key={stage.id} className="crm-stage" aria-label={stage.name} onDragOver={e=>{if(editable)e.preventDefault();}} onDrop={e=>dropStage(e,stage)}>
     <header><strong>{stage.name}</strong><span>{stageTotals[stage.id]?.count||0}</span></header>
     <small>{brl(stageTotals[stage.id]?.amountCents||0)}</small>
     {filtered.filter(o=>o.stageId===stage.id).map(o=><button key={o.id} type="button" draggable={editable} onDragStart={e=>dragStart(e,o.id)} className={'crm-deal '+(selectedId===o.id?'crm-deal-selected':'')} onClick={()=>setSelectedId(o.id)}>
      <strong>{o.title}</strong><span>{brl(o.amountCents)}</span><small>{o.partyName||leads.find(l=>l.id===o.leadId)?.name||customers.find(c=>c.id===o.customerId)?.name||'Cliente'}</small>
     </button>)}
    </section>)}
   </div>
   <div className="table-more" aria-live="polite">Exibindo {opportunities.length} de {opportunityTotal} oportunidades. {opportunityCursor&&<button type="button" className="secondary-button" onClick={()=>void loadMoreOpportunities()}>Carregar mais oportunidades</button>}</div>
  </>}
  {tab==='tasks'&&<div className="panel table-panel"><table><thead><tr><th>Concluída</th><th>Tarefa</th><th>Oportunidade</th><th>Prazo</th></tr></thead><tbody>
   {tasks.map(t=><tr key={t.id}><td><input type="checkbox" checked={t.done} disabled={!editable||busy} aria-label={'Concluir '+t.title} onChange={e=>void run(()=>api.crm.setTaskDone(token,t.id,e.target.checked),'Tarefa atualizada.')}/></td><td>{t.title}</td><td><button type="button" className="secondary-button small" onClick={()=>{setSelectedId(t.opportunityId);setTab('pipeline');}}>{opportunities.find(o=>o.id===t.opportunityId)?.title||'Abrir'}</button></td><td>{niceDate(t.dueAt)}</td></tr>)}
   </tbody></table>{!tasks.length&&<div className="empty-state">Nenhuma tarefa cadastrada.</div>}<div className="table-more" aria-live="polite">Exibindo {tasks.length} de {taskTotal} tarefas. {taskCursor&&<button type="button" className="secondary-button" onClick={()=>void loadMoreTasks()}>Carregar mais tarefas</button>}</div></div>}
  {tab==='quotes'&&<div className={'panel'+(tourActive&&tourStep===3?' crm-tour-focus':'')}><h3>Propostas comerciais</h3><p className="muted">Selecione uma oportunidade no funil para criar, revisar, baixar em PDF ou faturar uma proposta.</p>
   <label className="search-control"><Search size={16}/><input aria-label="Buscar propostas comerciais" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar por oportunidade ou cliente"/></label>
   <div className="crm-quote-list">{opportunities.map(o=><button type="button" className="crm-quote-row" key={o.id} onClick={()=>{setSelectedId(o.id);setTab('pipeline');}}>{o.title}<span>{brl(o.amountCents)} <ArrowRight size={15}/></span></button>)}</div>
   <div className="table-more" aria-live="polite">Consultando {opportunities.length} de {opportunityTotal} oportunidades. {opportunityCursor&&<button type="button" className="secondary-button" onClick={()=>void loadMoreOpportunities()}>Carregar mais oportunidades</button>}</div>
  </div>}
  {deal&&tab==='pipeline'&&<div className="panel crm-detail" data-testid="crm-opportunity-detail">
   <div className="crm-detail-heading"><div><p className="eyebrow">Oportunidade</p><h3>{deal.title}</h3><p className="muted">{brl(deal.amountCents)} · {activeStages.find(s=>s.id===deal.stageId)?.name||names[deal.stage]}</p></div><button type="button" className="secondary-button small" onClick={()=>setSelectedId(null)}>Fechar</button></div>
   <div className="crm-detail-grid">
    <div className="crm-detail-left">
     <div className="crm-section">
      <h3><Handshake size={18}/> Etapa comercial</h3>
      <label>Mover oportunidade<select value={deal.stage} disabled={!editable||busy} onChange={e=>void changeStage(deal.id,e.target.value as CrmStage)}>{stages.map(s=><option key={s} value={s}>{names[s]}</option>)}</select></label>
      {activeStages.length>5&&<label>Etapa personalizada<select aria-label="Mover para etapa personalizada" value={deal.stageId||''} disabled={!editable||busy} onChange={e=>{const stage=activeStages.find(s=>s.id===e.target.value);if(stage)void changeCustomStage(deal.id,stage);}}>{activeStages.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      <label>Responsável comercial<select aria-label="Responsável comercial" value={deal.ownerId||''} disabled={!editable||busy} onChange={e=>void run(()=>api.crmIntelligence.assignOwner(token,deal.id,e.target.value||null),'Responsável atualizado.')}><option value="">Sem responsável</option>{owners.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <label>Previsão de fechamento<input type="date" aria-label="Previsão de fechamento" value={deal.expectedCloseAt||''} disabled={!editable||busy} onChange={e=>void run(()=>api.crmIntelligence.setExpectedClose(token,deal.id,e.target.value||null),'Previsão atualizada.')} /></label>
      <label>Transferir para funil<select aria-label="Transferir funil" value={deal.pipelineId||''} disabled={!editable||busy} onChange={e=>void run(()=>api.crmIntelligence.assignPipeline(token,deal.id,e.target.value),'Funil alterado.')} >{pipelines.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {deal.stage==='WON'&&<p className="success-box">Venda ganha. Nenhum recebível é criado sem sua confirmação.</p>}
      {history.length>0&&<div className="crm-stage-history"><strong>Histórico do funil</strong>{history.map(h=><p key={h.id}>{h.fromStage?names[h.fromStage]:'Novo'} → {names[h.toStage]} · {niceDate(h.changedAt)}</p>)}</div>}
      {deal.leadId&&!deal.customerId&&convertible&&<button type="button" disabled={busy} className="secondary-button" onClick={()=>void run(()=>api.crm.convertLead(token,deal.leadId!,{}),'Cliente vinculado ao Financeiro.')}>Converter lead em cliente</button>}
     </div>
     <div className="crm-section"><h3><Clock size={18}/> Atividades e retornos</h3>
      {editable&&<form onSubmit={e=>void addActivity(e)} className="crm-form">
       <select value={activityKind} onChange={e=>setActivityKind(e.target.value as CrmActivity['kind'])}>{([['NOTE','Nota'],['CALL','Ligação'],['WHATSAPP','WhatsApp'],['EMAIL','E-mail'],['MEETING','Reunião']] as const).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select>
       <textarea required value={note} onChange={e=>setNote(e.target.value)} placeholder="Registre uma interação com o cliente"/>
       <button disabled={busy} className="secondary-button">Registrar interação</button>
      </form>}
      <div className="crm-timeline">{activities.map(a=><div key={a.id}><strong>{activityNames[a.kind]}</strong><small>{niceDate(a.occurredAt)}</small><p>{a.note}</p></div>)}{!activities.length&&<p className="muted">Sem interações registradas.</p>}</div>
      {editable&&<form className="crm-task-entry" onSubmit={e=>void addTask(e)}><input required value={taskForm.title} onChange={e=>setTaskForm({...taskForm,title:e.target.value})} placeholder="Próxima tarefa"/><input type="date" value={taskForm.dueAt} onChange={e=>setTaskForm({...taskForm,dueAt:e.target.value})}/><button className="secondary-button" disabled={busy}>Adicionar tarefa</button></form>}
     </div>
    </div>
    <div className="crm-detail-right">
     <div className="crm-section">
      <h3>Propostas</h3>
      {quotes.length>0&&<label>Versão<select value={selectedQuote?.id||''} onChange={e=>{setSelectedQuoteId(e.target.value);setPreview(null);}}>{quotes.map(q=><option key={q.id} value={q.id}>v{q.version} — {brl(q.totalCents)} ({quoteNames[q.status]})</option>)}</select></label>}
      {selectedQuote&&<div className="crm-quote-actions">
       <strong>{brl(selectedQuote.totalCents)}</strong>
       <button type="button" className="secondary-button small" disabled={busy} onClick={()=>void run(()=>api.crm.saveQuotePdf(token,selectedQuote.id),'PDF processado; confira a janela de salvamento.')}><FileDown size={16}/> Salvar PDF</button>
       {quotesAllowed&&<select aria-label="Situação da proposta" disabled={busy} value={selectedQuote.status} onChange={e=>void run(()=>api.crm.setQuoteStatus(token,selectedQuote.id,e.target.value as CrmQuoteStatus),'Status da proposta atualizado.')}>{(['DRAFT','SENT','ACCEPTED','REJECTED'] as const).map(status=><option key={status} value={status}>{quoteNames[status]}</option>)}</select>}
      </div>}
      {hasConfirmedBilling&&<p className="muted" role="status">Proposta já vinculada a recebíveis. Valores e condições estão preservados; uma nova versão exige revisão financeira explícita.</p>}
      {quotesAllowed&&!hasConfirmedBilling&&<form className="crm-form" onSubmit={e=>void createQuote(e)}>
       <strong>Nova versão de proposta</strong>
       {quoteItems.map((item,i)=><div className="crm-item" key={i}>
        <input required placeholder="Produto ou serviço" value={item.description} onChange={e=>setQuoteItems(v=>v.map((x,j)=>j===i?{...x,description:e.target.value}:x))}/>
        <input required type="number" min="1" max="100000" aria-label="Quantidade" value={item.quantity} onChange={e=>setQuoteItems(v=>v.map((x,j)=>j===i?{...x,quantity:e.target.value}:x))}/>
        <input required placeholder="Preço (R$)" aria-label="Valor unitário" inputMode="decimal" value={item.price} onChange={e=>setQuoteItems(v=>v.map((x,j)=>j===i?{...x,price:e.target.value}:x))}/>
        {quoteItems.length>1&&<button type="button" className="secondary-button small" aria-label="Remover item" onClick={()=>setQuoteItems(v=>v.filter((_,j)=>i!==j))}>Remover</button>}
       </div>)}
       <button type="button" className="secondary-button small" onClick={()=>setQuoteItems(v=>[...v,{...firstItem}])}><Plus size={14}/> Item</button>
       <textarea placeholder="Condições e observações" value={quoteNotes} onChange={e=>setQuoteNotes(e.target.value)}/>
       <button className="primary-button" disabled={busy}>Criar proposta</button>
      </form>}
     </div>
     {deal.stage==='WON'&&selectedQuote&&<div className={'crm-section'+(tourActive&&tourStep===4?' crm-tour-focus':'')}>
      <h3>Gerar recebível com confirmação</h3>
      {billingLinks.length>0?<><p className="success-box"><Check size={15}/> {billingLinks.length} parcela(s) vinculada(s) ao Financeiro.</p>
       {billingLinks.some(l=>!l.entry||l.entry.amountCents!==l.amount_cents||l.entry.dueAt!==l.due_at)&&<p className="error-box" role="alert">Há divergência histórica entre o vínculo CRM e o lançamento financeiro. Verifique os documentos originais antes de corrigir.</p>}
       {billingLinks.map(l=><div key={l.id} className="crm-billing-row"><span>Parcela {l.installment_no} · {niceDate(l.entry?.dueAt||l.due_at)} <small>({l.entry?financeNames[l.entry.status]:'Não localizada'})</small></span><div className="crm-billing-actions"><strong>{brl(l.entry?.amountCents??l.amount_cents)}</strong>{l.entry&&can(session,'finance.view')&&<button type="button" className="secondary-button small" onClick={()=>onOpenFinance(l.entry!)}>Abrir no Financeiro</button>}</div></div>)}</>:<>
       {!deal.customerId&&<p className="muted">Converta o lead em cliente antes de preparar a cobrança.</p>}
       <div className="crm-billing-inputs">
        <label>Parcelas<select value={billing.installments} onChange={e=>{setBilling({...billing,installments:e.target.value});setPreview(null);}}>{Array.from({length:24},(_,i)=>i+1).map(v=><option key={v} value={v}>{v}x</option>)}</select></label>
        <label>Primeiro vencimento<input type="date" value={billing.firstDueAt} onChange={e=>{setBilling({...billing,firstDueAt:e.target.value});setPreview(null);}}/></label>
        <label>Conta financeira<select value={billing.accountId} onChange={e=>{setBilling({...billing,accountId:e.target.value});setPreview(null);}}><option value="">Selecionar depois</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label>Categoria de receita<select value={billing.categoryId} onChange={e=>{setBilling({...billing,categoryId:e.target.value});setPreview(null);}}><option value="">Sem categoria</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
       </div>
       <button type="button" className="secondary-button" disabled={busy||!deal.customerId} onClick={()=>void previewBilling()}>Visualizar recebíveis</button>
       {preview&&<div className="crm-preview"><strong>Prévia, sem lançamento financeiro</strong><p>{preview.customerName} · {brl(preview.totalCents)}</p>{preview.installments.map(p=><div key={p.number} className="crm-billing-row"><span>{p.number}ª · {niceDate(p.dueAt)}</span><strong>{brl(p.amountCents)}</strong></div>)}
        {billingAllowed?<button className="primary-button" type="button" disabled={busy} onClick={()=>void confirmBilling()}>Confirmar e criar {preview.installments.length} recebível(is)</button>:<p className="muted">Seu perfil não tem permissão para confirmar cobranças.</p>}
        <button type="button" className="secondary-button" onClick={()=>setPreview(null)}>Agora não</button>
       </div>}
      </>}
     </div>}
    </div>
   </div>
  </div>}
 </section>;
}
