import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHarness} from './helpers/test-harness.mjs';
const require=createRequire(import.meta.url);
const {createAuthService}=require('../electron/services/auth-service.cjs');

test('admin can edit credentials without changing user id and invalidates previous sessions',()=>{
 const h=createHarness();
 try{
  const auth=createAuthService({db:h.db});
  auth.bootstrapAdmin({password:'admin-test-password'});
  const admin=auth.authenticate('admin','admin-test-password');
  const user=auth.createUser(admin.token,{name:'Comercial',login:'old-login',password:'old-test-password',role:'MANAGER'});
  const previous=auth.authenticate('old-login','old-test-password');
  assert.throws(()=>auth.updateUser(previous.token,user.id,{login:'forbidden'}),/permission denied/i);
  const edited=auth.updateUser(admin.token,user.id,{name:'Comercial editado',login:'new-login',password:'new-test-password'});
  assert.equal(edited.id,user.id);
  assert.throws(()=>auth.session(previous.token),/authentication required/i);
  assert.throws(()=>auth.authenticate('old-login','old-test-password'),/invalid login/i);
  assert.equal(auth.authenticate('new-login','new-test-password').user.id,user.id);
 }finally{h.cleanup();}
});

test('commercial role can manage CRM but cannot access or mutate finance or users',()=>{
 const h=createHarness();
 try{
  const auth=createAuthService({db:h.db});
  auth.bootstrapAdmin({password:'admin-test-password'});
  const admin=auth.authenticate('admin','admin-test-password');
  const user=auth.createUser(admin.token,{name:'Vendas',login:'vendas',password:'sales-test-password',role:'CRM'});
  assert.equal(user.role,'CRM');
  const session=auth.authenticate('vendas','sales-test-password');
  assert.equal(session.user.role,'CRM');
  for(const permission of ['crm.view','crm.manage','crm.quotes','crm.convert'])assert.equal(auth.require(session.token,permission).id,user.id);
  for(const permission of ['finance.view','finance.manage','registry.manage','users.view','users.manage','crm.billing.confirm','system.manage'])assert.throws(()=>auth.require(session.token,permission),/permission denied/i);
 }finally{h.cleanup();}
});

test('admin can grant and revoke individual capabilities without changing the commercial preset',()=>{
 const h=createHarness();
 try{
  const auth=createAuthService({db:h.db});
  auth.bootstrapAdmin({password:'admin-test-password'});
  const admin=auth.authenticate('admin','admin-test-password');
  const user=auth.createUser(admin.token,{name:'Vendas',login:'vendas',password:'sales-test-password',role:'CRM',permissions:['crm.view','crm.manage','crm.billing.confirm']});
  const session=auth.authenticate('vendas','sales-test-password');
  assert.equal(auth.require(session.token,'crm.billing.confirm').id,user.id);
  assert.throws(()=>auth.require(session.token,'finance.view'),/permission denied/i);
  assert.throws(()=>auth.updateUser(session.token,user.id,{permissions:['*']}),/permission denied/i);
  assert.throws(()=>auth.updateUser(admin.token,user.id,{permissions:['*']}),/invalid permission/i);
  assert.throws(()=>auth.updateUser(admin.token,user.id,{permissions:['users.manage']}),/invalid permission/i);
  auth.updateUser(admin.token,user.id,{permissions:['crm.view','finance.view']});
  assert.throws(()=>auth.require(session.token,'crm.billing.confirm'),/permission denied/i);
  assert.equal(auth.require(session.token,'finance.view').id,user.id);
  assert.deepEqual(auth.session(session.token).permissions.sort(),['crm.view','finance.view','registry.view'].sort());
  assert.throws(()=>auth.updateUser(admin.token,admin.user.id,{permissions:[]}),/administrator/i);
 }finally{h.cleanup();}
});

test('write permissions require their corresponding read permission; empty access is valid',()=>{
 const h=createHarness();
 try{
  const auth=createAuthService({db:h.db});
  auth.bootstrapAdmin({password:'admin-test-password'});
  const admin=auth.authenticate('admin','admin-test-password');
  const user=auth.createUser(admin.token,{name:'Teste',login:'teste',password:'test-user-password',role:'READONLY',permissions:['crm.quotes']});
  const session=auth.authenticate('teste','test-user-password');
  assert.deepEqual(session.permissions.sort(),['crm.quotes','crm.view']);
  auth.updateUser(admin.token,user.id,{permissions:[]});
  assert.deepEqual(auth.session(session.token).permissions,[]);
 }finally{h.cleanup();}
});
