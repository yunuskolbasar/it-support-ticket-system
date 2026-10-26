const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateSla, worstState } = require('../src/sla');

const HOUR = 3600 * 1000;
const start = Date.parse('2026-10-01T09:00:00Z');
const policy = { response_hours: 4, resolution_hours: 24 };
const ticket = (fields = {}) => ({ created_at: new Date(start).toISOString(), first_response_at: null, resolved_at: null, ...fields });

test('SLA-01 due times are creation time plus the policy hours', () => {
  const sla = evaluateSla(ticket(), policy, start);
  assert.equal(sla.response.dueAt, '2026-10-01T13:00:00.000Z');
  assert.equal(sla.resolution.dueAt, '2026-10-02T09:00:00.000Z');
});

test('SLA-02 an open target is on track early, at risk in its last quarter, breached after the due time', () => {
  assert.equal(evaluateSla(ticket(), policy, start + 1 * HOUR).response.state, 'on_track');
  assert.equal(evaluateSla(ticket(), policy, start + 3.5 * HOUR).response.state, 'at_risk');
  assert.equal(evaluateSla(ticket(), policy, start + 5 * HOUR).response.state, 'breached');
});

test('SLA-03 a target achieved before the due time is met, after it is breached', () => {
  const early = ticket({ first_response_at: new Date(start + 2 * HOUR).toISOString() });
  const late = ticket({ first_response_at: new Date(start + 6 * HOUR).toISOString() });
  assert.equal(evaluateSla(early, policy, start + 100 * HOUR).response.state, 'met');
  assert.equal(evaluateSla(late, policy, start + 100 * HOUR).response.state, 'breached');
});

test('SLA-04 the worst state of the two targets is reported', () => {
  const sla = evaluateSla(ticket({ first_response_at: new Date(start + HOUR).toISOString() }), policy, start + 30 * HOUR);
  assert.equal(sla.response.state, 'met');
  assert.equal(sla.resolution.state, 'breached');
  assert.equal(worstState(sla), 'breached');
});

test('SLA-05 a higher priority policy shortens the targets', () => {
  const critical = { response_hours: 1, resolution_hours: 4 };
  assert.equal(evaluateSla(ticket(), policy, start + 2 * HOUR).response.state, 'on_track');
  assert.equal(evaluateSla(ticket(), critical, start + 2 * HOUR).response.state, 'breached');
});
