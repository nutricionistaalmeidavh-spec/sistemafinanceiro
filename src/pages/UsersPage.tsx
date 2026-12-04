import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Search, ShieldCheck, UserPlus, Pencil } from 'lucide-react';
import { can } from '../lib/format';

type Props = { token: string; session: FinanceiroSession };
type Catalog = Awaited<ReturnType<NonNullable<typeof window.financeiro>['auth']['permissionCatalog']>>;
const roleNames:Record<FinanceiroRole,string>={ADMIN:'Administrador',FINANCE:'Financeiro',MANAGER:'Gestor',READONLY:'Consulta',CRM:'Comercial'};
const groups=[
 {title:'CRM e vendas',items:[
  ['crm.view','Consultar CRM','Visualizar leads, funil, tarefas e relatórios comerciais.'],
  ['crm.manage','Gerenciar vendas','Cadastrar leads, oportunidades, tarefas e atividades; mover cards.'],
  ['crm.quotes','Gerenciar propostas','Criar e atualizar propostas comerciais.'],
  ['crm.convert','Converter leads em clientes','Criar clientes pelo fluxo do CRM.'],
  ['crm.billing.confirm','Confirmar recebíveis','Gerar contas a receber a partir de vendas aprovadas.'],
  ['crm.pipeline.manage','Configurar funis','Alterar etapas e configurações dos funis.'],
  ['crm.goals.manage','Gerenciar metas','Definir metas comerciais.']]},
 {title:'Financeiro',items:[
  ['finance.view','Consultar financeiro','Dashboard, contas, recorrências, DRE, extratos e relatórios financeiros. Inclui consulta aos cadastros necessários.'],
  ['finance.manage','Operar financeiro','Criar, editar, baixar e estornar lançamentos; administrar contas e planejamento.']]},
 {title:'Cadastros e administração',items:[
  ['registry.view','Consultar cadastros','Visualizar clientes, credores e categorias.'],
  ['registry.manage','Gerenciar cadastros','Criar e editar registros financeiros.'],
  ['users.view','Consultar usuários','Visualizar a lista de usuários, sem alterar acessos.']]}
];
const blank=()=>({name:'',login:'',password:'',role:'READONLY' as FinanceiroRole});
function normalize(items:string[]){
 const set=new Set(items);
 if([...set].some(p=>p.startsWith('crm.')&&p!=='crm.view'))set.add('crm.view');
 if(set.has('finance.manage'))set.add('finance.view');
 if(set.has('finance.view')||set.has('registry.manage'))set.add('registry.view');
 return [...set];
}
function togglePermission(items:string[],permission:string,checked:boolean){
 const set=new Set(items);
 if(checked)set.add(permission);
 else{
  set.delete(permission);
  if(permission==='crm.view')for(const key of set)if(key.startsWith('crm.'))set.delete(key);
  if(permission==='finance.view')set.delete('finance.manage');
  if(permission==='registry.view'){set.delete('registry.manage');set.delete('finance.view');set.delete('finance.manage');}
 }
 return normalize([...set]);
}
const same=(a:string[],b:string[])=>a.length===b.length&&a.every(p=>b.includes(p));

export default function UsersPage({token,session}:Props){
 const api=window.financeiro!;
 const editable=can(session,'users.manage');
 const [users,setUsers]=useState<FinanceiroUser[]>([]);
 const [catalog,setCatalog]=useState<Catalog|null>(null);
 const [search,setSearch]=useState('');
 const [form,setForm]=useState(blank);
 const [permissions,setPermissions]=useState<string[]>([]);
 const [editing,setEditing]=useState<string|null>(null);
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const reset=()=>{setEditing(null);setForm(blank());setPermissions([]);setOpen(false);};
 const reload=useCallback(async()=>{
  try{const rows=await api.auth.listUsers(token);setUsers(rows);
   if(editable)setCatalog(await api.auth.permissionCatalog(token));setError('');
  }catch(err){setError(err instanceof Error?err.message:String(err));}
 },[api,token,editable]);
 useEffect(()=>{void reload();},[reload]);
 const choosePreset=(role:FinanceiroRole)=>{
  if(!catalog)return;
  if(!editing)setForm(old=>({...old,role}));
  setPermissions(normalize(catalog.presets[role]||[]));
 };
 function edit(user:FinanceiroUser){
  setEditing(user.id);setForm({name:user.name,login:user.login,password:'',role:user.role});
  setPermissions(user.permissions||catalog?.presets[user.role]||[]);setOpen(true);setNotice('');setError('');
 }
 async function save(event:FormEvent){
  event.preventDefault();if(busy||!catalog)return;setBusy(true);setError('');setNotice('');
  try{
   const access=form.role==='ADMIN'?{}:{permissions:normalize(permissions)};
   if(editing)await api.auth.updateUser(token,editing,{name:form.name,login:form.login,password:form.password||undefined,...access});
   else await api.auth.createUser(token,{...form,...access});
   setNotice(editing?'Usuário e acessos atualizados.':'Usuário criado com os acessos selecionados.');reset();await reload();
  }catch(err){setError(err instanceof Error?err.message:String(err));}finally{setBusy(false);}
 }
 async function toggle(user:FinanceiroUser){
  if(busy)return;setBusy(true);setError('');
  try{await api.auth.setUserActive(token,user.id,!user.active);await reload();setNotice(user.active?'Usuário desativado.':'Usuário reativado.');}
  catch(err){setError(err instanceof Error?err.message:String(err));}finally{setBusy(false);}
 }
 const filteredUsers=useMemo(()=>{const term=search.trim().toLocaleLowerCase('pt-BR');return users.filter(user=>[user.name,user.login,roleNames[user.role]].some(value=>String(value).toLocaleLowerCase('pt-BR').includes(term)));},[users,search]);
 const allowed=permissions.filter(p=>catalog?.delegable.includes(p));
 return <section className="page-stack" data-testid="page-users">
  <div className="page-header"><div><p className="eyebrow">Acessos</p><h2>Usuários e permissões</h2><p className="muted">Escolha o que cada pessoa pode consultar ou fazer no sistema.</p></div>{editable&&<button type="button" className="primary-button" onClick={()=>{reset();setOpen(true);setNotice('');}}><UserPlus size={16}/> Novo usuário</button>}</div>
  {error&&<div className="error-box" role="alert">{error}</div>}{notice&&<div className="success-box" role="status">{notice}</div>}
  {editable&&open&&<form className="panel form-grid" data-testid="user-access-form" onSubmit={save}>
   <h3 className="wide">{editing?'Editar usuário e acessos':'Novo usuário'}</h3>
   <label>Nome<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
   <label>Login<input required value={form.login} onChange={e=>setForm({...form,login:e.target.value})}/></label>
   <label>{editing?'Nova senha (opcional)':'Senha'}<input type="password" autoComplete="new-password" minLength={10} required={!editing} value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
   {!editing&&<label>Perfil inicial<select value={form.role} disabled={!catalog} onChange={e=>choosePreset(e.target.value as FinanceiroRole)}>{Object.entries(roleNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
   <div className="wide" style={{borderTop:'1px solid var(--border, #dce2ec)',paddingTop:12}}>
    <div className="panel-title"><div><h3><ShieldCheck size={18}/> Acessos individuais</h3><p className="muted">Use um modelo como ponto de partida ou marque somente o necessário.</p></div><span className="badge">{form.role==='ADMIN'?'Acesso completo':allowed.length+' permissões'}</span></div>
    {form.role==='ADMIN'?<p className="muted">Administradores têm acesso completo, inclusive a usuários, backups e configurações de segurança.</p>:<>
     <div className="chip-row" style={{display:'flex',gap:8,flexWrap:'wrap',marginBottom:12}}>
      {(['CRM','FINANCE','MANAGER','READONLY'] as FinanceiroRole[]).map(role=><button type="button" className="secondary-button small" disabled={!catalog} key={role} onClick={()=>choosePreset(role)}>{roleNames[role]}</button>)}
      <button type="button" className="secondary-button small" onClick={()=>setPermissions([])}>Limpar seleção</button>
     </div>
     <div className="dashboard-grid two" style={{alignItems:'start'}}>
      {groups.map(group=><fieldset key={group.title} style={{border:'1px solid var(--border, #dce2ec)',borderRadius:10,padding:12,minWidth:0}}>
       <legend><strong>{group.title}</strong></legend>
       {group.items.filter(([id])=>catalog?.delegable.includes(id)).map(([id,label,description])=><label key={id} style={{display:'flex',alignItems:'flex-start',gap:9,padding:'8px 0',cursor:'pointer'}}>
        <input type="checkbox" style={{width:16,height:16,flexShrink:0,marginTop:3}} checked={allowed.includes(id)} onChange={e=>setPermissions(old=>togglePermission(old,id,e.target.checked))}/>
        <span><strong>{label}</strong><small className="muted" style={{display:'block'}}>{description}</small></span>
       </label>)}
      </fieldset>)}
     </div>
     <p className="muted" style={{marginTop:10}}>Permissões de edição incluem as consultas necessárias. Administração de acessos e backups é exclusiva dos administradores.</p>
     {!allowed.length&&<p className="muted">Nenhum módulo selecionado. Este usuário poderá entrar, mas não visualizará módulos até receber acesso.</p>}
    </>}
   </div>
   <div className="inline-actions wide"><button className="primary-button" disabled={busy||!catalog}>{busy?'Salvando…':editing?'Salvar alterações':'Criar usuário'}</button><button type="button" className="secondary-button" disabled={busy} onClick={reset}>Cancelar</button></div>
  </form>}
  <div className="page-toolbar"><p className="section-caption">{users.filter(user=>user.active).length} usuários ativos</p><label className="search-control"><Search size={16}/><input data-testid="users-search" aria-label="Buscar usuários" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar nome, login ou perfil"/></label></div>
  <div className="panel table-panel table-scroll"><table><thead><tr><th>Nome</th><th>Login</th><th>Acessos</th><th>Status</th><th>Ações</th></tr></thead><tbody>{filteredUsers.map(user=>{
   const selected=user.permissions||catalog?.presets[user.role]||[];
   const customized=Boolean(catalog&&user.role!=='ADMIN'&&!same(selected,catalog.presets[user.role]||[]));
   return <tr key={user.id}><td>{user.name}</td><td>{user.login}</td><td><strong>{user.role==='ADMIN'?'Administrador':customized?'Personalizado':roleNames[user.role]}</strong><small style={{display:'block'}}>{user.role==='ADMIN'?'Acesso completo':selected.length+' permissões'}</small></td><td><span className={'badge '+(user.active?'badge-settled':'badge-cancelled')}>{user.active?'Ativo':'Inativo'}</span></td><td>{editable&&<div className="inline-actions"><button type="button" className="secondary-button small" disabled={busy||!catalog} onClick={()=>edit(user)}><Pencil size={14}/> Editar usuário e acessos</button>{user.id!==session.user.id&&<button type="button" className="secondary-button small" disabled={busy} onClick={()=>void toggle(user)}>{user.active?'Desativar':'Ativar'}</button>}</div>}</td></tr>;
  })}</tbody></table>{!filteredUsers.length&&<div className="empty-state">Nenhum usuário encontrado.</div>}</div>
 </section>;
}
