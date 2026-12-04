import { FormEvent, useEffect, useState } from 'react';
import { LockKeyhole } from 'lucide-react';

type Props = { onAuthenticated: (token: string, session: FinanceiroSession) => void };

export default function AuthScreen({ onAuthenticated }: Props) {
  const [bootstrap, setBootstrap] = useState<boolean | null>(null);
  const [name, setName] = useState('Administrador');
  const [login, setLogin] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [recovery,setRecovery]=useState<'request'|'confirm'|null>(null);
  const [email,setEmail]=useState('');
  const [code,setCode]=useState('');
  const [newPassword,setNewPassword]=useState('');
  const [repeat,setRepeat]=useState('');
  const [notice,setNotice]=useState('');
  const [licenseId,setLicenseId]=useState('');
  function exitRecovery(){
    setRecovery(null);setError('');setCode('');setNewPassword('');setRepeat('');
  }
  async function submitRecovery(event:FormEvent){
    event.preventDefault();setBusy(true);setError('');setNotice('');
    try{
      if(recovery==='request'){
        await window.financeiro!.auth.recoveryRequest(email);
        setRecovery('confirm');
        setNotice('Se este for o e-mail vinculado à licença, você receberá um código. Verifique também o spam.');
      }else{
        if(newPassword!==repeat)throw Error('As senhas não coincidem.');
        await window.financeiro!.auth.recoveryConfirm({code,password:newPassword});
        exitRecovery();setPassword('');setLogin('admin');
        setNotice('Senha redefinida. Entre com a nova senha.');
      }
    }catch(err){setError(err instanceof Error?err.message:String(err));}
    finally{setBusy(false);}
  }

  useEffect(() => {
    window.financeiro!.auth.needsBootstrap().then(setBootstrap).catch((err) => setError(String(err?.message || err)));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      if (bootstrap) await window.financeiro!.auth.bootstrap({ name, password });
      const result = await window.financeiro!.auth.login(bootstrap ? 'admin' : login, password);
      sessionStorage.setItem('financeiro-token', result.token);
      onAuthenticated(result.token, { user: result.user, permissions: result.permissions });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally { setBusy(false); }
  }

  if(recovery)return <main className="auth-shell">
    <form className="auth-card" onSubmit={submitRecovery}>
      <div className="brand-mark"><LockKeyhole size={26}/></div>
      <p className="eyebrow">ArtiSys</p>
      <h1>Recuperar senha</h1>
      <p className="muted">{recovery==='request'?'Informe o e-mail vinculado à sua licença.':'Digite o código recebido e escolha uma nova senha.'}</p>
      {recovery==='request'?<label>E-mail<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254}/></label>:<>
        <label>Código de recuperação<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} pattern="[0-9]{6}" required/></label>
        <label>Nova senha<input type="password" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} minLength={10} maxLength={256} required/></label>
        <label>Confirme a senha<input type="password" autoComplete="new-password" value={repeat} onChange={e=>setRepeat(e.target.value)} minLength={10} maxLength={256} required/></label>
      </>}
      {notice&&<p role="status">{notice}</p>}
      {error&&<div className="error-box" role="alert">{error}</div>}
      <button className="primary-button" disabled={busy}>{busy?'Aguarde…':recovery==='request'?'Enviar código':'Redefinir senha'}</button>
      {recovery==='confirm'&&<button type="button" disabled={busy} onClick={()=>{setRecovery('request');setError('');setNotice('');setCode('');setNewPassword('');setRepeat('');}}>Solicitar outro código</button>}
      <button type="button" disabled={busy} onClick={()=>{exitRecovery();setNotice('');}}>Voltar ao login</button>
      {licenseId&&<small className="muted">Se ainda não tiver e-mail vinculado, contate o suporte e informe a licença: {licenseId}</small>}
    </form>
  </main>;

  return <main className="auth-shell">
    <form className="auth-card" onSubmit={submit}>
      <div className="brand-mark"><LockKeyhole size={26}/></div>
      <p className="eyebrow">ArtiSys</p>
      <h1>Sistema Financeiro</h1>
      <p className="muted">{bootstrap === null ? 'Preparando acesso…' : bootstrap ? 'Defina o administrador local para iniciar.' : 'Entre com seu usuário local.'}</p>
      {bootstrap && <label>Nome<input value={name} onChange={(e) => setName(e.target.value)} required /></label>}
      {!bootstrap && <label>Usuário<input value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" required /></label>}
      <label>Senha<input type="password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={bootstrap ? 'new-password' : 'current-password'} required /></label>
      {notice&&<p role="status">{notice}</p>}
      {error && <div className="error-box" role="alert">{error}</div>}
      <button className="primary-button" disabled={busy || bootstrap === null}>{busy ? 'Aguarde…' : bootstrap ? 'Criar administrador' : 'Entrar'}</button>
      {bootstrap===false&&<button type="button" disabled={busy} onClick={()=>{setRecovery('request');setError('');setNotice('');setPassword('');void window.financeiro!.license.status().then(s=>setLicenseId(s.licenseId||'')).catch(()=>{});}}>Esqueci minha senha</button>}
    </form>
  </main>;
}
