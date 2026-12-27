import { test } from 'vitest'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import SessionStore from '@deepseek-ai/dsh-session-store'
import Agents from '@deepseek-ai/dsh-agent'
import Loop from '@deepseek-ai/dsh-agent-loop'
import * as plugin from '../dist/index.js'
import { mount, exercise } from './harness.mjs'

test('real DSH 0.4.0-rc.1 tools, model service, schema and unload lifecycle', async () => { await exercise(plugin) })
test('cancelling execution worker leaves independent durable storage usable', async t => {
  const root = await mkdtemp(join(tmpdir(), 'erp-isolation-'))
  const host = await mount(plugin, undefined, { dataDir: join(root, 'data') })
  t.onTestFinished(async () => { await host.dispose(); await rm(root, { recursive: true, force: true }) })
  await host.run('erp_runtime_status')
  const controller = new AbortController()
  const interrupted = assert.rejects(host.ctx.erp.worker.health(controller.signal, 10_000), { code: 'CANCELLED' })
  const scope = { site: 'fixture', account: 'reader' }
  const saving = host.ctx.erp.storage.call('observe', { id: 'independent-commit', scope, url: 'https://example.invalid',
    title: 'Fixture', text: 'durable observation', context: 'test', locale: 'en', observedAt: '2026-09-11T00:00:00.000Z' })
  await delay(20); controller.abort(); await interrupted
  const saved = await saving
  assert.deepEqual(await host.ctx.erp.storage.call('observation', { id: saved.id, scope }), saved)
  assert.equal((await host.run('erp_storage_status')).isError, false)
})
test('plugin can be disabled and reloaded with a fresh worker', async t => {
  const host = await mount(plugin)
  t.onTestFinished(() => host.dispose())
  const first = await host.run('erp_runtime_status')
  await host.fiber.dispose()
  const reloaded = await host.ctx.plugin(plugin, { browserMode: 'managed' })
  t.onTestFinished(() => reloaded.dispose())
  const next = await host.run('erp_runtime_status')
  assert.equal(next.isError, false)
  assert.notEqual(next.value.pid, first.value.pid)
})
test('host approval grants once, rejects and leaves an audit trail', async t => {
  const host = await mount(plugin)
  t.onTestFinished(() => host.dispose())
  await host.ctx.plugin(SessionStore)
  await host.ctx.plugin(Agents)
  await host.ctx.plugin(Loop)
  const created = await host.ctx.agents.create({ sessionId: SessionId('approval-probe'), meta: { cwd: process.cwd() } })
  t.onTestFinished(() => created.dispose())
  await created.agent.whenIdle()
  created.agent.session.append('turn/start', { turn: 1 })
  let answer = 'allowed-once'
  const stop = host.ctx.on('approval/request', async () => answer)
  t.onTestFinished(stop)
  const agent = created.agent
  assert.equal((await host.run('erp_approval_probe', {}, { agent })).isError, false)
  answer = 'rejected'
  assert.equal((await host.run('erp_approval_probe', {}, { agent })).isError, true)
  const session = agent.session
  const events = []
  for (let seq = 0; seq < session.seq; seq += 1) events.push(session.eventAt(seq))
  assert.equal(events.filter(event => event.type === 'approval/asked').length, 2)
  assert.deepEqual(events.filter(event => event.type === 'approval/decided').map(event => event.data.outcome), ['allowed-once', 'rejected'])
})
test('model failure is reported as failure rather than a successful empty reply', async t => {
  class Failing extends LlmAdapter { async *stream() { throw new Error('provider failure') } }
  const host = await mount(plugin, new Failing())
  t.onTestFinished(() => host.dispose())
  assert.equal((await host.run('erp_model_probe', { provider: 'erp-test', model: 'fixture' })).isError, true)
})
test('unload aborts and drains active host model calls', async t => {
  let entered
  const ready = new Promise(resolve => { entered = resolve })
  let stopped = false
  class Waiting extends LlmAdapter {
    async *stream(options) {
      entered()
      try { await delay(30_000, undefined, { signal: options.signal }) }
      finally { stopped = true }
    }
  }
  const host = await mount(plugin, new Waiting())
  t.onTestFinished(() => host.dispose())
  const pending = host.run('erp_model_probe', { provider: 'erp-test', model: 'fixture' })
  await ready
  await host.fiber.dispose()
  assert.equal(stopped, true)
  assert.equal((await pending).isError, true)
})
