import test from 'node:test';
import assert from 'node:assert/strict';
import {createPasswordRecovery} from '../electron/services/password-recovery.cjs';
const email='cliente@example.test';
function setup({verified=true}={}){
 const calls=[],changes=[];
 const service=createPasswordRecovery({license:{getRecoveryProof:()=> 'signed-proof'},auth:{canRecoverPrimary:()=>true,resetPrimaryPassword:p=>changes.push(p)},fetchImpl:async(url,opts)=>{
  const body=JSON.parse(opts.body);calls.push({url,body});
  return {ok:true,json:async()=>url.endsWith('/request')?{accepted:true}:{verified}};
 }});
 return {service,calls,changes};
}
test('recovery keeps password local and requires positive verification',async()=>{
 const {service,calls,changes}=setup();
 await service.request(email);
 assert.deepEqual(changes,[]);
 await service.confirm({code:'123456',password:'New-password-2026'});
 assert.deepEqual(changes,['New-password-2026']);
 assert.equal(calls[0].body.email,email);
 assert.equal(calls[0].body.challenge,calls[1].body.challenge);
 assert.equal(calls[1].body.password,undefined);
 await assert.rejects(()=>service.confirm({code:'123456',password:'Other-password-2026'}));
});
test('unverified code cannot reset the local password',async()=>{
 const {service,changes}=setup({verified:false});
 await service.request(email);
 await assert.rejects(()=>service.confirm({code:'123456',password:'New-password-2026'}));
 assert.deepEqual(changes,[]);
});
test('confirmation without request or with short password is rejected',async()=>{
 const {service,calls}=setup();
 await assert.rejects(()=>service.confirm({code:'123456',password:'New-password-2026'}));
 await service.request(email);
 await assert.rejects(()=>service.confirm({code:'123456',password:'short'}));
 assert.equal(calls.length,1);
});
