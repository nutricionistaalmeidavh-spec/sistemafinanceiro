'use strict';
const {randomBytes}=require('node:crypto');
const BASE='https://pdv-artisys.sistema-artisys.workers.dev/v1/financeiro/password-recovery';
function createPasswordRecovery({license,auth,fetchImpl=globalThis.fetch,now=Date.now}){
 let pending=null,busy=false;
 const normalize=value=>String(value||'').trim().toLowerCase();
 async function remote(action,body){
  let response;
  try{response=await fetchImpl(BASE+'/'+action,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});}
  catch{throw Error('Não foi possível conectar ao serviço de recuperação. Confira a internet.');}
  if(!response.ok)throw Error(action==='confirm'&&response.status===400?'Código inválido, expirado ou já utilizado.':'Recuperação indisponível no momento. Tente novamente ou contate o suporte.');
  return response.json();
 }
 return {
  async request(input){
   const email=normalize(input);
   if(email.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Informe um e-mail válido.');
   if(busy)throw Error('Aguarde a solicitação atual.');
   if(!auth.canRecoverPrimary())throw Error('Recuperação disponível para o administrador principal ativo.');
   busy=true;
   try{
    const proof=license.getRecoveryProof(),challenge=randomBytes(32).toString('hex');
    const response=await remote('request',{email,proof,challenge});
    if(response.accepted!==true)throw Error('Solicitação não confirmada pelo serviço.');
    pending={email,challenge,proof,expires:now()+15*60000};
    return {accepted:true};
   }finally{busy=false;}
  },
  async confirm({code,password}={}){
   if(busy)throw Error('Aguarde a solicitação atual.');
   if(!pending||pending.expires<=now())throw Error('Solicite um novo código.');
   if(!/^\d{6}$/.test(String(code||'')))throw Error('Informe os seis dígitos do código.');
   if(typeof password!=='string'||password.length<10||password.length>256)throw Error('A senha deve ter entre 10 e 256 caracteres.');
   if(!auth.canRecoverPrimary()||license.getRecoveryProof()!==pending.proof)throw Error('Solicite um novo código.');
   busy=true;
   try{
    const {email,challenge,proof}=pending;
    const result=await remote('confirm',{email,challenge,proof,code:String(code)});
    if(result.verified!==true)throw Error('Código inválido ou expirado.');
    pending=null;
    auth.resetPrimaryPassword(password);
    return {reset:true};
   }finally{busy=false;}
  }
 };
}
module.exports={createPasswordRecovery};
