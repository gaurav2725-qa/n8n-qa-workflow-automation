'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const workflow = JSON.parse(fs.readFileSync(path.join(root, 'workflow.json'), 'utf8'));
const nodes = workflow.nodes;
const byName = new Map(nodes.map((node) => [node.name, node]));

assert.equal(workflow.active, false, 'workflow must be imported inactive');
assert.deepEqual(nodes.map((node) => node.type).sort(), [
  'n8n-nodes-base.code',
  'n8n-nodes-base.respondToWebhook',
  'n8n-nodes-base.webhook',
].sort(), 'only local webhook, code, and response nodes are permitted');
assert.equal(nodes.length, 3, 'workflow must contain exactly three nodes');

const webhook = byName.get('QA-Ticket-Webhook');
const code = byName.get('Validate and Draft');
const respond = byName.get('Return JSON');
assert.ok(webhook && code && respond, 'required nodes must exist');
assert.equal(webhook.parameters.httpMethod, 'POST');
assert.equal(webhook.parameters.path, 'qa-ticket-draft');
assert.equal(webhook.parameters.responseMode, 'responseNode');
assert.equal(code.parameters.mode, 'runOnceForAllItems');
assert.equal(respond.parameters.respondWith, 'json');
assert.equal(respond.parameters.responseBody, '={{ $json.body }}');
assert.equal(respond.parameters.options.responseCode, '={{ $json.statusCode }}');
assert.deepEqual(workflow.connections['QA-Ticket-Webhook'].main[0][0], {
  node: 'Validate and Draft', type: 'main', index: 0,
});
assert.deepEqual(workflow.connections['Validate and Draft'].main[0][0], {
  node: 'Return JSON', type: 'main', index: 0,
});
assert.equal(Object.keys(workflow.connections).length, 2, 'no hidden side branches are permitted');
assert.equal(nodes.some((node) => node.credentials), false, 'workflow must not require credentials');
assert.doesNotMatch(code.parameters.jsCode, /\b(fetch|XMLHttpRequest|axios|https?\.request|child_process|execSync)\b/i,
  'Code node must not make network or process calls');

console.log('Workflow structure and local-only safety checks passed.');