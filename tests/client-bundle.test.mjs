import { test } from 'vitest'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const beginNavigation = () => new AbortController().signal
const mountedSession = id => ({ getSnapshot: () => id, subscribe() { return () => {} } })

test('the client bundle registers ERP 助手 and opens the official sidebar browser', async () => {
  const code = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8')
  assert.doesNotMatch(code, /账户标签|Account label|应用根地址|Application root/)
  assert.doesNotMatch(code, /type:"password"|type: "password"/)
  let registered
  const context = { window: { innerWidth: 1400, __ModuleLoader__: { load(entry) { registered = entry } } }, console, setTimeout, clearTimeout, URL }
  vm.createContext(context)
  vm.runInContext(code, context)
  assert.equal(registered.id, '@guosheng_047/dsh-erp')
  const seen = new Set()
  const react = { useEffect() {}, useState(value) { return [value, () => {}] } }
  const exports = registered.factory(spec => {
    seen.add(spec)
    if (spec === 'react') return react
    if (spec === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: Symbol.for('react.fragment') }
    if (spec === '@deepseek-ai/dsh-client-ui-primitives/client') return { Button: () => null, Input: () => null }
    throw new Error(`unexpected require ${spec}`)
  })
  assert.deepEqual([...seen].sort(), ['@deepseek-ai/dsh-client-ui-primitives/client', 'react', 'react/jsx-runtime'])
  assert.equal(typeof exports.apply, 'function')
  assert.equal(exports.inject.join(','), 'slots,locale,remote,remote:commands')
  const dict = {}
  let lang = 'zh'
  let evidence
  const regs = []
  const ctx = {
    effect(fn) { fn() },
    inject(_names, plugin) { plugin(ctx) },
    get(name) { return name === 'uiConversation' ? { events: { register(definition) { evidence = definition } } } : undefined },
    locale: {
      register(_ns, dicts) { Object.assign(dict, dicts); return () => {} },
      bind() { return key => dict[lang][key] },
    },
    slots: {
      inject(_name, register) { register() },
      register(options, component) { regs.push({ options, component }); return () => {} },
    },
  }
  exports.apply(ctx)
  const entry = regs.find(item => item.options.name === 'sidebar.panellist')
  const guide = regs.find(item => item.options.name === 'main')
  assert.equal(entry.options.id, 'erp-assistant')
  assert.equal(entry.options.label(), 'ERP 助手')
  assert.notEqual(dict.zh.firstRun, dict.zh.returning)
  assert.equal(dict.zh.continue, '继续')
  assert.equal(dict.zh.explore, '一键探索')
  assert.equal(dict.en.explore, 'Start exploring')
  assert.match(dict.zh.exploreHint, /手动登录.*快照/)
  assert.match(dict.en.exploreHint, /manually.*snapshot/)
  assert.equal(regs.find(item => item.options.name === 'conversation.chat.turnTail').options.id, 'erp-evidence')
  const start = { type: 'turn/start', data: { turn: 1 } }
  const meta = { kind: 'erp-record-v1', title: 'Inventory', summary: 'Saved inventory',
    rows: [{ title: '', excerpt: '580 units', reference: 'stock-page' }] }
  const result = { type: 'tool/result', data: { turn: 1, message: { isError: false }, meta } }
  const initial = evidence.start({}, { event: start })
  const projected = evidence.update({ state: initial }, { event: result })
  assert.equal(evidence.buildLocationData({ state: projected }, 'turn', null).value[0].rows[0].reference, 'stock-page')
  assert.equal(evidence.buildLocationData({ state: initial }, 'turn', null), null)
  assert.equal(evidence.update({ state: initial }, { event: { ...result, data: { ...result.data, message: { isError: true } } } }), initial)
  assert.equal(dict.zh.exploreCommand, '探索')
  assert.equal(dict.en.exploreCommand, 'Explore')
  assert.match(dict.zh.updateCommandHint, /覆盖/)
  assert.match(dict.en.updateCommandHint, /covers the previous explore/)
  assert.doesNotMatch(code, /setRightbar/)
  assert.match(code, /explore-update/)
  assert.match(code, /更新探索/)
  assert.equal(dict.zh.newChat, '新对话')
  assert.match(dict.zh.newChatHint, /重新登录/)
  assert.match(dict.en.newChatHint, /fresh sign-in/)
  assert.equal(dict.zh.password.includes('密码'), true)
  const slots = value => [...value.matchAll(/\{[a-z]+\}/g)].map(match => match[0]).sort()
  assert.deepEqual(Object.keys(dict.zh).sort(), Object.keys(dict.en).sort())
  for (const key of Object.keys(dict.zh)) {
    assert.equal(dict.zh[key].trim().length > 0, true, key)
    assert.equal(dict.en[key].trim().length > 0, true, key)
    assert.deepEqual(slots(dict.zh[key]), slots(dict.en[key]), key)
  }
  assert.equal(dict.zh.importPack, '导入分享包')
  assert.equal(dict.en.importPack, 'Import share pack')
  assert.equal(dict.zh.chooseZip, '选择 .zip 文件')
  assert.equal(dict.en.chooseZip, 'Choose .zip')
  assert.equal(dict.zh.exportPack, '导出分享包')
  assert.equal(dict.en.exportPack, 'Export share pack')
  assert.equal(dict.zh.addSite, '添加站点')
  assert.equal(dict.en.addSite, 'Add a site')
  assert.match(dict.zh.newChatHint, /站点索引/)
  assert.match(dict.en.newChatHint, /site index/)
  assert.match(dict.zh.importDrop, /\.zip/)
  assert.match(dict.en.importDrop, /\.zip/)
  assert.equal(dict.zh.url, '网址')
  assert.equal(dict.en.url, 'URL')
  assert.equal(dict.zh.name, '显示名')
  assert.equal(dict.en.name, 'Display name')
  assert.match(dict.zh.channel, /ERP 助手/)
  assert.match(dict.en.channel, /Adapt ERP/)
  assert.equal(code.includes('Choose File'), false)
  assert.equal(code.includes('No file chosen'), false)
  assert.match(code, /file-input/)
  assert.match(code, /opacity:0/)
  assert.match(code, /onDrop/)
  assert.match(code, /data-erp-favicon/)
  assert.match(code, /\/favicon\.ico/)
  assert.match(code, /credentials:\s*["']omit["']/)
  assert.match(code, /no-referrer/)
  assert.doesNotMatch(code, /credentials:\s*["']include["']/)
  lang = 'en'
  assert.equal(entry.options.label(), 'Adapt ERP')
  assert.equal(dict.en.continue, 'Continue')
  assert.notEqual(dict.en.firstRun, dict.en.returning)
  assert.equal(guide.options.key, 'erp-assistant')
  const calls = []
  const sessionId = await exports.openErpSite({
    sessions: { binding() { return undefined } },
    uiWorkspace: {
      openSession() { throw new Error('a new site uses openWorkspace') },
      async openWorkspace(id, before) { calls.push(['open', id]); before('sess-1') },
    },
    layout: { beginNavigation, selectPanel(id) { calls.push(['panel', id]) } },
    sidebar: { mounted: mountedSession('sess-1'), openTab(kind, options) { calls.push(['tab', kind, options]) } },
    workspaces: {
      async create(input) { return { workspaceId: 'ws-1', path: input.path, title: '', sessionIds: [] } },
    },
    async bind(siteId, id) { calls.push(['bind', siteId, id]) },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', name: 'Alpha', account: 'work' })
  assert.equal(sessionId, 'sess-1')
  assert.equal(JSON.stringify(calls), JSON.stringify([
    ['open', 'ws-1'],
    ['bind', 'site_a', 'sess-1'],
    ['tab', 'browser', { params: { url: 'https://erp.example/app/' } }],
  ]))
  calls.length = 0
  await exports.openErpSite({
    sessions: { binding() { return undefined } },
    uiWorkspace: {
      openSession(id) { calls.push(['session', id]) },
      async openWorkspace() { throw new Error('a member session stays open') },
    },
    layout: { beginNavigation, selectPanel(id) { calls.push(['panel', id]) } },
    sidebar: { mounted: mountedSession('sess-2'), openTab(kind, options) { calls.push(['tab', kind, options]) } },
    workspaces: {
      async create() { return { workspaceId: 'ws-b', path: '/tmp/erp-b', title: '', sessionIds: ['sess-2'] } },
    },
    async bind() { throw new Error('should not rebind') },
  }, { id: 'site_b', entryUrl: 'https://other.example/app/', workspaceDir: '/tmp/erp-b', sessionId: 'sess-2' })
  assert.equal(JSON.stringify(calls.map(call => call[0] === 'tab' ? call[2].params.url : call[1])), JSON.stringify(['sess-2', 'https://other.example/app/']))
  calls.length = 0
  const fresh = []
  await exports.openErpSite({
    sessions: { binding() { return undefined } },
    uiWorkspace: {
      openSession() { throw new Error('a new chat uses openWorkspace') },
      async openWorkspace(_id, before) { calls.push(['open']); before('sess-3') },
    },
    layout: { beginNavigation, selectPanel(id) { calls.push(['panel', id]) } },
    sidebar: { mounted: mountedSession('sess-3'), openTab(kind, options) { calls.push(['tab', kind, options]) } },
    workspaces: {
      async create(input) { fresh.push(input.path); return { workspaceId: 'ws-a', path: input.path, title: 'Alpha', sessionIds: ['sess-1'] } },
    },
    async bind(siteId, id) { calls.push(['bind', siteId, id]) },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', name: 'Alpha', sessionId: 'sess-1' }, { fresh: true })
  assert.deepEqual(fresh, ['/tmp/erp-a'])
  assert.equal(calls[1][2], 'sess-3')
  const titled = []
  const drafted = []
  const opened = await exports.openErpSite({
    sessions: {
      async create() { throw new Error('openWorkspace creates the session') },
      binding(id) { return { id } },
    },
    uiWorkspace: {
      openSession() { throw new Error('a new site is not a member yet') },
      async openWorkspace(id, before) { titled.push(['open', id]); before('sess-new') },
    },
    layout: {
      beginNavigation,
      selectPanel(id) { titled.push(['panel', id]) },
    },
    sidebar: { mounted: mountedSession('sess-new'), openTab(kind, options) { titled.push(['tab', kind, options.params.url]) } },
    workspaces: {
      async create(input) { return { workspaceId: 'ws-1', path: input.path, title: 'site_abc', sessionIds: [] } },
      async rename(id, title) { titled.push(['rename', id, title]); return { workspaceId: id, path: '/tmp/erp-a', title, sessionIds: [] } },
    },
    conversation: { input: { requestDraftInitialization(binding, options) { drafted.push([binding.id, options.prompt, options.whenDraftExists]) } } },
    async bind(siteId, id) { titled.push(['bind', siteId, id]) },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', name: 'Alpha' }, { prefill: '/探索' })
  assert.equal(opened, 'sess-new')
  assert.deepEqual(titled, [
    ['rename', 'ws-1', 'Alpha'],
    ['open', 'ws-1'],
    ['bind', 'site_a', 'sess-new'],
    ['tab', 'browser', 'https://erp.example/app/'],
  ])
  assert.deepEqual(drafted, [['sess-new', '/探索', 'keep']])
  await exports.openErpSite({
    sessions: { async create() { throw new Error('member session is restored') } },
    uiWorkspace: {
      openSession(id) { titled.push(['session', id]) },
      async openWorkspace() { throw new Error('member session stays open') },
    },
    layout: { beginNavigation, selectPanel(id) { titled.push(['panel', id]) } },
    sidebar: { mounted: mountedSession('sess-1'), openTab(_kind, options) { titled.push(['tab', options.params.url]) } },
    workspaces: {
      async create() { return { workspaceId: 'ws-1', path: '/tmp/erp-a', title: 'Alpha', sessionIds: ['sess-1'] } },
      async rename() { throw new Error('title already matches') },
    },
    async bind() { throw new Error('already bound') },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', name: 'Alpha', sessionId: 'sess-1' })
  assert.deepEqual(titled.slice(-2), [['session', 'sess-1'], ['tab', 'https://erp.example/app/']])
  const focused = []
  await exports.openErpSite({
    sessions: { binding() { return undefined } },
    uiWorkspace: {
      openSession(id) { focused.push(['session', id]) },
      async openWorkspace() { throw new Error('member session stays open') },
    },
    layout: { beginNavigation, selectPanel() {} },
    sidebar: {
      openTab() { focused.push(['tab']) },
      mounted: { getSnapshot: () => 'sess-1', subscribe() { return () => {} } },
      tabsIn() { return [{ id: 'tab-1', kind: 'browser' }, { id: 'tab-2', kind: 'browser' }] },
      tabDomain: { occurrence(_id, tab) { return { navigation: { getSnapshot: () => ({ params: { url: tab.id === 'tab-1' ? 'https://erp.example/app' : 'https://other.example/' } }) } } } },
      focus(id) { focused.push(['focus', id]) },
    },
    workspaces: { async create() { return { workspaceId: 'ws-1', path: '/tmp/erp-a', title: 'Alpha', sessionIds: ['sess-1'] } } },
    async bind() { throw new Error('already bound') },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', name: 'Alpha', sessionId: 'sess-1' })
  assert.deepEqual(focused, [['session', 'sess-1'], ['focus', 'tab-1']])
  const withoutPreview = []
  const restored = await exports.openErpSite({
    sessions: { binding() { return undefined } },
    uiWorkspace: { openSession(id) { withoutPreview.push(['session', id]) } },
    layout: { beginNavigation, selectPanel(id) { withoutPreview.push(['panel', id]) } },
    sidebar: {
      mounted: mountedSession('sess-1'),
      openTab() { throw new Error('Browser renderer is unavailable') },
    },
    workspaces: { async create() { return { workspaceId: 'ws-1', sessionIds: ['sess-1'] } } },
    async bind() { throw new Error('already bound') },
    previewUnavailable(id) { withoutPreview.push(['unavailable', id]) },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', sessionId: 'sess-1' })
  assert.equal(restored, 'sess-1')
  assert.deepEqual(withoutPreview, [['session', 'sess-1'], ['unavailable', 'sess-1']])
  let shownAfterSwitch = 'initial'
  let switched
  let subscribed
  const waitingForSession = new Promise(resolve => { subscribed = resolve })
  const navigation = exports.openErpSite({
    sessions: { binding() { return undefined } },
    uiWorkspace: { openSession() { focused.push(['session', 'sess-1']) } },
    layout: { beginNavigation, selectPanel(id) { focused.push(['panel', id]) } },
    sidebar: {
      mounted: {
        getSnapshot: () => shownAfterSwitch,
        subscribe(listener) {
          switched = listener
          subscribed()
          return () => { switched = undefined }
        },
      },
      openTab() { focused.push(['wrong-tab']) },
      focus() { focused.push(['wrong-focus']) },
    },
    workspaces: { async create() { return { workspaceId: 'ws-1', sessionIds: ['sess-1'] } } },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', sessionId: 'sess-1' })
  await waitingForSession
  shownAfterSwitch = 'another-session'
  switched()
  await assert.rejects(navigation, /ERP_NAVIGATION_SUPERSEDED/)
  assert.equal(switched, undefined)
  assert.deepEqual(focused, [['session', 'sess-1'], ['focus', 'tab-1'], ['session', 'sess-1']])
  const timedOut = exports.openErpSite({
    sessions: { binding() { return undefined } },
    uiWorkspace: { openSession() {} },
    layout: { beginNavigation, selectPanel(id) { focused.push(['panel', id]) } },
    sidebar: {
      mounted: mountedSession('stale-session'),
      openTab() { focused.push(['wrong-tab']) },
      focus() { focused.push(['wrong-focus']) },
    },
    workspaces: { async create() { return { workspaceId: 'ws-1', sessionIds: ['sess-1'] } } },
  }, { id: 'site_a', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/erp-a', sessionId: 'sess-1' })
  await assert.rejects(timedOut, /ERP_NAVIGATION_SUPERSEDED/)
  assert.deepEqual(focused.slice(-1), [['session', 'sess-1']])
  const openedTabs = []
  let snapshot = { phase: 'pending', ids: [], byId: {} }
  let shown
  const listListeners = new Set()
  const shownListeners = new Set()
  const stopWatch = exports.watchWorkspaceSessions({
    sessions: { list: {
      getSnapshot: () => snapshot,
      subscribe(listener) { listListeners.add(listener); return () => listListeners.delete(listener) },
    } },
    sidebar: {
      openTab(kind, options) { openedTabs.push([shown, kind, options.params.url]) },
      mounted: {
        getSnapshot: () => shown,
        subscribe(listener) { shownListeners.add(listener); return () => shownListeners.delete(listener) },
      },
    },
    async sites() { return [{ workspaceDir: '/tmp/erp-a/', entryUrl: 'https://erp.example/app/' }] },
  })
  const drain = () => new Promise(resolve => { setImmediate(resolve) })
  snapshot = { phase: 'ready', ids: ['old'], byId: { old: { cwd: '/tmp/erp-a' } } }
  for (const listener of listListeners) listener()
  await drain()
  assert.deepEqual(openedTabs, [])
  snapshot = {
    phase: 'ready',
    ids: ['old', 'new', 'other', 'child'],
    byId: {
      old: { cwd: '/tmp/erp-a' },
      new: { cwd: '/tmp/erp-a' },
      other: { cwd: '/tmp/other' },
      child: { cwd: '/tmp/erp-a', origin: 'subagent' },
    },
  }
  shown = 'old'
  for (const listener of listListeners) listener()
  await drain()
  assert.deepEqual(openedTabs, [])
  shown = 'new'
  for (const listener of shownListeners) listener()
  assert.deepEqual(openedTabs, [['new', 'browser', 'https://erp.example/app/']])
  shown = 'other'
  for (const listener of shownListeners) listener()
  shown = 'child'
  for (const listener of shownListeners) listener()
  assert.equal(openedTabs.length, 1)
  stopWatch()
})

test('the guide panel is cards and the share pack control is not the browser file chrome', async () => {
  const code = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8')
  let registered
  const context = {
    window: { innerWidth: 1400, __ModuleLoader__: { load(entry) { registered = entry } } },
    console,
    btoa: globalThis.btoa,
    atob: globalThis.atob,
    Uint8Array,
  }
  vm.createContext(context)
  vm.runInContext(code, context)
  let preset = null
  let cursor = 0
  const react = {
    useEffect() {},
    useRef(value) { return { current: value } },
    useState(initial) {
      if (!preset) return [typeof initial === 'function' ? initial() : initial, () => {}]
      const value = cursor < preset.length ? preset[cursor] : (typeof initial === 'function' ? initial() : initial)
      cursor += 1
      return [value, () => {}]
    },
  }
  function element(type, props) {
    return { type, props: props ?? {} }
  }
  const exports = registered.factory(spec => {
    if (spec === 'react') return react
    if (spec === 'react/jsx-runtime') return { jsx: element, jsxs: element, Fragment: Symbol.for('react.fragment') }
    if (spec === '@deepseek-ai/dsh-client-ui-primitives/client') return { Button: props => element('button', props), Input: props => element('input', props) }
    throw new Error(`unexpected require ${spec}`)
  })
  const dict = {}
  let guide
  const calls = []
  const ctx = {
    effect(fn) { fn() },
    get(name) {
      if (name === 'connection') return { rpc: { async call(_channel, _endpoint, body) {
        calls.push(body)
        return { ok: true, value: { sites: [], imported: { warnings: [] } } }
      } } }
      return undefined
    },
    locale: {
      register(_ns, dicts) { Object.assign(dict, dicts); return () => {} },
      bind() { return key => dict.zh[key] },
    },
    slots: {
      inject(_name, register) { register() },
      register(options, component) {
        if (options.name === 'main') guide = component
        return () => {}
      },
    },
  }
  exports.apply(ctx)
  const site = { id: 'site_a', name: 'sg-pf', entryUrl: 'https://pftest.example/manage/', workspaceDir: '/tmp/a', sessionId: 'sess-1' }
  // Guide's useState order: sites, lastOpenedId, name, url, editing, error, status, busy, adding, dragOver, importFeedback, loadState.
  const guideState = (sites, lastOpenedId = '', loadState = 'ready') => [sites, lastOpenedId, '', '', '', '', '', false, false, false, undefined, loadState]
  function collect(next) {
    preset = next
    cursor = 0
    const nodes = []
    const walk = node => {
      if (node == null || typeof node !== 'object') return
      if (Array.isArray(node)) { for (const item of node) walk(item); return }
      if (typeof node.type === 'function') { walk(node.type(node.props ?? {})); return }
      nodes.push(node)
      walk(node.props.children)
    }
    walk(element(guide, {}))
    return nodes
  }
  const text = node => {
    if (node == null || node === false || node === true) return ''
    if (typeof node === 'string' || typeof node === 'number') return String(node)
    if (Array.isArray(node)) return node.map(text).join('')
    if (typeof node.type === 'function') return ''
    return text(node.props?.children)
  }
  const buttons = nodes => nodes.filter(node => node.type === 'button').map(node => ({ label: text(node), ...node.props }))
  const loading = collect(guideState([], '', 'loading'))
  assert.ok(loading.some(node => node.props.role === 'status' && text(node) === dict.zh.loading))
  assert.equal(loading.some(node => node.type === 'form'), false)
  const failed = collect(guideState([], '', 'error'))
  assert.equal(buttons(failed).some(button => button.label === dict.zh.retry), true)
  assert.equal(failed.some(node => node.type === 'form'), false)
  const first = collect(guideState([]))
  assert.equal(first.some(node => node.type === 'input' && node.props.type === 'file'), false)
  assert.equal(buttons(first).find(button => button.label === '添加').variant, 'primary')
  assert.ok(first.some(node => node.type === 'input' && node.props.type === 'url'))
  const other = { ...site, id: 'site_b', name: 'Office Local', sessionId: 'sess-2' }
  const nodes = collect(guideState([other, site], site.id))
  assert.deepEqual(nodes.filter(node => node.type === 'li').map(node => node.props.className), ['card current', 'card'])
  assert.deepEqual(nodes.filter(node => node.type === 'h2').map(text), ['sg-pf', 'Office Local'])
  const labels = buttons(nodes)
  const byLabel = label => labels.find(button => button.label === label)
  assert.equal(labels.filter(button => button.label === '继续').length, 1)
  assert.equal(byLabel('继续').variant, 'primary')
  assert.equal(labels.filter(button => button.label === '打开').length, 1)
  assert.equal(byLabel('打开').variant, 'outline')
  assert.equal(byLabel('选择 .zip 文件').variant, 'outline')
  assert.equal(byLabel('新对话').title, dict.zh.newChatHint)
  assert.ok(byLabel('一键探索'))
  assert.equal(labels.filter(button => button.label === '导出分享包').length, 2)
  assert.ok(byLabel('编辑'))
  assert.equal(byLabel('移除').title, dict.zh.removeHint)
  assert.equal(byLabel('添加'), undefined)
  assert.equal(byLabel('添加站点').className, 'add-hit')
  const file = nodes.find(node => node.type === 'input' && node.props.type === 'file')
  assert.equal(file.props.className, 'file-input')
  assert.equal(file.props.accept, '.zip,application/zip')
  assert.equal(String(file.props['aria-hidden']), 'true')
  assert.equal(file.props.tabIndex, -1)
  const zone = nodes.find(node => String(node.props.className ?? '').split(' ').includes('drop'))
  assert.equal(typeof zone.props.onDrop, 'function')
  const joined = nodes.map(text).join('\n')
  assert.equal(joined.includes('Choose File'), false)
  assert.equal(joined.includes('No file chosen'), false)
  assert.ok(joined.includes(dict.zh.importDrop))
  function zip(name, size = 4) {
    return { name, type: name.endsWith('.zip') ? 'application/zip' : 'text/plain', async arrayBuffer() { return new Uint8Array(size).buffer } }
  }
  const flush = () => new Promise(resolve => setImmediate(resolve))
  await zone.props.onDrop({ preventDefault() {}, dataTransfer: { files: [zip('notes.txt')] } })
  await flush()
  assert.equal(calls.length, 0)
  await zone.props.onDrop({ preventDefault() {}, dataTransfer: { files: [zip('pack.zip')] } })
  await flush()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].op, 'import-pack')
  assert.equal(calls[0].id, 'site_a')
  assert.equal(typeof calls[0].bytes, 'string')
  assert.equal(calls[0].bytes.length > 0, true)
  const target = { files: [zip('again.zip')], value: 'picked' }
  await file.props.onChange({ currentTarget: target })
  await flush()
  assert.equal(target.value, '')
  assert.equal(calls[1].op, 'import-pack')
  assert.equal(calls.length, 2)
  await file.props.onChange({ currentTarget: { files: [zip('huge.zip', 16_000_001)], value: 'huge' } })
  await flush()
  assert.equal(calls.length, 2)
})

test('login and explore actions use the exact DSH session without editing the composer', async () => {
  const code = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8')
  let registered
  const vmContext = { window: { __ModuleLoader__: { load(entry) { registered = entry } } }, console, setTimeout, clearTimeout, URL }
  vm.runInNewContext(code, vmContext)
  const site = { id: 'site_a', name: 'Suite Local', entryUrl: 'https://erp.example/app/', workspaceDir: '/tmp/a', sessionId: 'sess-1' }
  const guideState = [[site], site.id, '', '', '', '', '', false, false, false, undefined, 'ready', true]
  let cursor = 0
  const react = {
    useEffect() {},
    useRef(value) { return { current: value } },
    useState(initial) { return [cursor < guideState.length ? guideState[cursor++] : initial, () => {}] },
    useSyncExternalStore(_subscribe, read) { return read() },
  }
  const element = (type, props) => ({ type, props: props ?? {} })
  const bundle = registered.factory(spec => {
    if (spec === 'react') return react
    if (spec === 'react/jsx-runtime') return { jsx: element, jsxs: element, Fragment: Symbol.for('react.fragment') }
    if (spec === '@deepseek-ai/dsh-client-ui-primitives/client') return { Button: props => element('button', props), Input: props => element('input', props) }
    throw new Error(`unexpected require ${spec}`)
  })
  const dict = {}
  const slash = new Map()
  const calls = []
  const prompts = []
  let routable = true
  const binding = {
    session: {
      async prompt(content, mode) { prompts.push(['sess-1', content[0].text, mode]); return { ok: true } },
    },
  }
  let guide
  let dock
  let mounted = 'sess-1'
  let result = { ok: true, value: { result: { kind: 'success' } } }
  const ctx = {
    remote: { commands: { async execute(id, line, attachments) {
      calls.push([id, line, [...attachments]])
      return result
    } } },
    effect(fn) { fn() },
    inject(_names, plugin) { plugin(ctx) },
    get(name) {
      if (name === 'connection') return { rpc: { async call() {
        return { ok: true, value: { sites: [site], lastOpenedId: site.id } }
      } } }
      if (name === 'commandUi') return { register(command) { slash.set(command.name, command.ui); return () => {} } }
      if (name === 'layout') return { beginNavigation, selectPanel() {} }
      if (name === 'uiWorkspace') return { openSession() { mounted = 'sess-1' } }
      if (name === 'sidebarRight') return { openTab() {}, mounted: { getSnapshot: () => mounted, subscribe() { return () => {} } } }
      if (name === 'workspaces') return { async create() { return { workspaceId: 'ws-1', title: site.name, sessionIds: ['sess-1'] } } }
      if (name === 'modelDirectories') return { directoryFor(id) {
        assert.equal(id, 'sess-1')
        return { async load() { return { routable } } }
      } }
      if (name === 'sessions') return { binding(id) {
        assert.equal(id, 'sess-1')
        return binding
      } }
      return undefined
    },
    locale: {
      register(_ns, langs) { Object.assign(dict, langs); return () => {} },
      bind() { return key => dict.zh[key] },
    },
    slots: {
      inject(_name, register) { register() },
      register(options, component) {
        if (options.name === 'main') guide = component
        if (options.name === 'conversation.input.dock') dock = component
        return () => {}
      },
    },
  }
  function button(node, label) {
    if (Array.isArray(node)) return node.map(child => button(child, label)).find(Boolean)
    if (node == null || typeof node !== 'object') return undefined
    if (typeof node.type === 'function') return button(node.type(node.props), label)
    if (node.type === 'button' && node.props.children === label) return node
    return button(node.props.children, label)
  }
  bundle.apply(ctx)
  button(element(guide, {}), '一键探索').props.onClick()
  await new Promise(resolve => { setImmediate(resolve) })
  slash.get('探索').run({ sessionId: 'sess-2' })
  slash.get('更新探索').run({ sessionId: 'sess-3' })
  await new Promise(resolve => { setImmediate(resolve) })
  assert.deepEqual(calls, [
    ['sess-1', '/explore', []],
    ['sess-2', '/explore', []],
    ['sess-3', '/explore-update', []],
  ])
  result = { ok: false, error: { code: 'DISCONNECTED' } }
  slash.get('探索').run({ sessionId: 'sess-2' })
  await new Promise(resolve => { setImmediate(resolve) })
  assert.deepEqual(calls.at(-1), ['sess-2', '/explore', []])
  assert.equal(calls.length, 4, 'an uncertain result is never submitted again')
  assert.deepEqual(prompts, [], 'explore does not send a model prompt')
  const session = element(dock, { session: { sessionId: 'sess-1' } })
  button(session, '打开登录浏览器').props.onClick()
  await new Promise(resolve => { setImmediate(resolve) })
  button(session, '获取快照').props.onClick()
  await new Promise(resolve => { setImmediate(resolve) })
  assert.deepEqual(prompts, [
    ['sess-1', dict.zh.signInPrompt, 'queue'],
    ['sess-1', dict.zh.snapshotPrompt, 'queue'],
  ])
  routable = false
  button(session, '打开登录浏览器').props.onClick()
  await new Promise(resolve => { setImmediate(resolve) })
  assert.equal(prompts.length, 2, 'an unavailable model does not queue a turn')
})
