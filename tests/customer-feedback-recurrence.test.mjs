import test from 'node:test';
import assert from 'node:assert/strict';
import { createHarness } from './helpers/test-harness.mjs';

test('registrar primeira parcela futura cria apenas compromisso da regra escolhida',()=>{
 const h=createHarness({now:()=> '2026-11-24T12:00:00.000Z'});
 try {
  const input={kind:'PAYABLE',description:'Contabilidade mensal',amountCents:21500,startDate:'2026-11-25',dueDay:25,maxOccurrences:2};
  const unrelated=h.recurrence.createRule({...input,description:'Outra regra'});
  const rule=h.recurrence.createCommittedRule(input);
  assert.equal(rule.generatedCount,1);
  const entries=h.finance.listEntries({recurrenceRuleId:rule.id});
  assert.equal(entries.length,1);
  assert.equal(entries[0].dueAt,'2026-11-25');
  assert.equal(entries[0].openCents,21500);
  assert.equal(h.finance.listEntries({recurrenceRuleId:unrelated.id}).length,0);
  assert.equal(h.recurrence.generateDue({asOf:'2026-11-25'}).filter(x=>x.recurrenceRuleId===rule.id).length,0);
 } finally {h.cleanup();}
});

test('gerar parcela por regra nao avanca duas vezes com a mesma data esperada',()=>{
 const h=createHarness();
 try {
  const rule=h.recurrence.createRule({kind:'PAYABLE',description:'Contrato',amountCents:21500,startDate:'2027-01-25',dueDay:25,maxOccurrences:2});
  assert.equal(h.recurrence.generateNext(rule.id,rule.nextDueAt).length,1);
  assert.equal(h.recurrence.generateNext(rule.id,rule.nextDueAt).length,0);
  assert.equal(h.finance.listEntries({recurrenceRuleId:rule.id}).length,1);
 } finally {h.cleanup();}
});
