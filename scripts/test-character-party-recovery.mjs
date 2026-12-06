import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const main = readFileSync(new URL('../client/build/main-BhDiOjbR.js', import.meta.url), 'utf8');
const reconnect = readFileSync(new URL('./reconnect-client.js', import.meta.url), 'utf8');
const section = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));
const ok = body => new Response(JSON.stringify(body));

function client(fetch, initial = {}) {
  let meta = {...initial};
  const context = vm.createContext({
    Yc: () => true, VC: () => '/api/', GR: () => fetch, Nc: () => false,
    location: {hostname: 'localhost'}, setTimeout, w: () => {},
    se: {id: 1, token: 'session'}, Tt: () => false, localSaveBeforeRun: async () => true,
    Wt: () => meta, Ua: (_id, value) => {meta = value;}, Rb: {date: 'test'}, Gx: 1,
    localSetProbabilities: () => {}, ka: null,
  });
  vm.runInContext(reconnect + '\n' + section('class Ot extends Error', 'function WC(') +
    section('async function X4(', 'const Gx='), context);
  return {context, meta: () => meta};
}

test('a lost save receipt retries the exact write and gets its committed revision', async () => {
  let receipt;
  let commits = 0;
  const {context} = client(async (url, options) => {
    assert.equal(url, '/api/save');
    assert.equal(options.headers['x-session'], 'session');
    if (receipt) {
      assert.equal(options.body, receipt);
      return ok({rev: 8});
    }
    receipt = options.body;
    commits++;
    throw new TypeError('Failed to fetch');
  });
  const reply = await context.et('PUT', 'save', {rev: 7, wid: 'one-save-intent', patch: {'characters.v1': '[]'}}, true);
  assert.equal(reply.rev, 8);
  assert.equal(commits, 1);
});

test('an active party run resumes after one transient error, preserving its checkpoint', async () => {
  const checkpoint = {secs: 24, kills: {goblin: 5}};
  const {context, meta} = client(async (url, options) => {
    assert.equal(url, '/api/op');
    const request = JSON.parse(options.body);
    if (!request.probabilityGroup) return new Response('{}', {status: 503});
    if (failures++ === 0) return new Response('{}', {status: 503});
    assert.equal(request.char, 'char-one');
    return ok({s: 'open', run: 'party-run', key: 'party-key', stage: 'goblin_camp', sl: true,
      gk: 'party-one', cap: {mob: 4}, checkpoint});
  }, {run: 'old-run', runStage: 'goblin_camp', seed: 11});
  let failures = 0;
  const result = await context.X4('goblin_camp', true, 1, 0, 'char-one', true, 'party-one', false, 1, 0, 'party-one');
  assert.equal(result.ok, true);
  assert.equal(result.seed, null);
  assert.equal(meta().run, 'party-run');
  assert.deepEqual(meta().rewardCheckpoint, checkpoint);
  assert.equal(failures, 2);
});

test('a save conflict and an unrelated mutation are not retried', async () => {
  const requests = [];
  const {context} = client(async url => {
    requests.push(url);
    return new Response('{}', {status: url.endsWith('/save') ? 409 : 503});
  });
  await assert.rejects(context.et('PUT', 'save', {wid: 'write-id'}), {status: 409});
  await assert.rejects(context.et('POST', 'name', {char: 'char-one', name: 'QA'}), {status: 503});
  assert.deepEqual(requests, ['/api/save', '/api/name']);
});
