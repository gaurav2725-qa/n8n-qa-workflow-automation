'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const workflow = JSON.parse(fs.readFileSync(path.join(root, 'workflow.json'), 'utf8'));
const source = workflow.nodes.find((node) => node.name === 'Validate and Draft').parameters.jsCode;
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(root, 'fixtures', name), 'utf8'));

function runCodeNode(input) {
  const execute = vm.runInNewContext('(function ($input) {' + source + '\n})', {}, { timeout: 1000 });
  const output = execute({ first: () => ({ json: input }) });
  assert.equal(output.length, 1);
  return output[0].json;
}

test('valid fixture becomes a deterministic, traceable human-review draft', () => {
  const payload = fixture('qa-ticket-valid.json');
  const first = runCodeNode({ body: payload });
  const second = runCodeNode({ body: payload });
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.ok, true);
  assert.equal(first.body.requiresHumanApproval, true);
  assert.equal(first.body.draftStatus, 'pending_human_review');
  assert.equal(first.body.testCases.length, payload.acceptanceCriteria.length);
  first.body.testCases.forEach((testCase, index) => {
    assert.equal(testCase.testCaseId, `${payload.ticketId}-TC-${String(index + 1).padStart(2, '0')}`);
    assert.equal(testCase.expectedResult, payload.acceptanceCriteria[index]);
    assert.equal(JSON.stringify(testCase.traceability), JSON.stringify({
      ticketId: payload.ticketId,
      acceptanceCriterionIndex: index + 1,
      acceptanceCriterion: payload.acceptanceCriteria[index],
    }));
    assert.equal(testCase.requiresHumanApproval, true);
  });
  assert.match(first.body.notice, /No tests were executed/);
});

test('invalid fixture returns a client error without producing test cases', () => {
  const result = runCodeNode({ body: fixture('qa-ticket-invalid.json') });
  assert.equal(result.statusCode, 400);
  assert.equal(result.body.ok, false);
  assert.equal(result.body.requiresHumanApproval, true);
  assert.equal(result.body.testCases, undefined);
  assert.ok(result.body.errors.some((message) => message.includes('acceptanceCriteria')));
});

test('malformed JSON and non-object payloads are rejected', () => {
  assert.equal(runCodeNode({ body: '{broken' }).statusCode, 400);
  assert.equal(runCodeNode({ body: ['not', 'an', 'object'] }).statusCode, 400);
});

test('whitespace is normalized consistently while preserving criterion traceability', () => {
  const result = runCodeNode({
    ticketId: '  QA-7  ', title: '  Title  ', description: '  Context  ',
    acceptanceCriteria: ['  It works.  '],
  });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.source.ticketId, 'QA-7');
  assert.equal(result.body.testCases[0].expectedResult, 'It works.');
  assert.equal(result.body.testCases[0].traceability.acceptanceCriterion, 'It works.');
});