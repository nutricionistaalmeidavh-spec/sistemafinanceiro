import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createAuthService } = require('../electron/services/auth-service.cjs');

function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT, actor_id TEXT, actor_role TEXT, context_json TEXT, created_at TEXT NOT NULL);
  `);
  return db;
}

test('bootstrap admin, authenticate and enforce finance permission', () => {
  const db = setup();
  let n = 0;
  const adminPassword = ['Senha', 'Forte', '123'].join('');
  const analystPassword = ['Outra', 'Senha', '123'].join('');
  const auth = createAuthService({ db, now: () => '2026-09-12T17:00:00.000Z', tokenFactory: () => `token-${++n}`, idFactory: () => 'user-2' });
  assert.equal(auth.needsBootstrap(), true);
  const admin = auth.bootstrapAdmin({ password: adminPassword, name: 'Administrador' });
  assert.equal(admin.login, 'admin');
  assert.equal(auth.needsBootstrap(), false);
  const session = auth.authenticate('ADMIN', adminPassword);
  assert.equal(session.user.role, 'ADMIN');
  assert.equal(auth.require(session.token, 'finance.manage').id, 'local-admin');
  const analyst = auth.createUser(session.token, { name: 'Financeiro', login: 'financeiro', password: analystPassword, role: 'FINANCE' });
  assert.equal(analyst.role, 'FINANCE');
  const analystSession = auth.authenticate('financeiro', analystPassword);
  assert.equal(auth.require(analystSession.token, 'registry.manage').id, 'user-2');
  assert.throws(() => auth.require(analystSession.token, 'users.manage'), /permission denied/i);
  db.close();
});

test('recovery changes only primary admin credentials and revokes existing admin sessions',()=>{
  const db=setup();
  try{
    const auth=createAuthService({db,idFactory:()=> 'secondary-qa'});
    auth.bootstrapAdmin({password:'Old-password-2026',name:'Admin QA'});
    const old=auth.authenticate('admin','Old-password-2026');
    const secondary=auth.createUser(old.token,{name:'Finance QA',login:'financeqa',password:'Other-password-2026',role:'FINANCE'});
    const secondarySession=auth.authenticate('financeqa','Other-password-2026');
    assert.equal(auth.canRecoverPrimary(),true);
    auth.resetPrimaryPassword('New-password-2026');
    assert.throws(()=>auth.session(old.token),/authentication required/);
    assert.throws(()=>auth.authenticate('admin','Old-password-2026'),/invalid login or password/);
    assert.equal(auth.authenticate('admin','New-password-2026').user.id,'local-admin');
    assert.equal(auth.session(secondarySession.token).user.id,secondary.id);
    assert.equal(db.prepare("SELECT count(*) n FROM users").get().n,2);
    assert.equal(db.prepare("SELECT count(*) n FROM audit_log WHERE action='auth.password.recovery'").get().n,1);
  }finally{db.close();}
});
