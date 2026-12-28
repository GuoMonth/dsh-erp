import type { Context } from '@deepseek-ai/cordis'
import type { ISessions, SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { IWorkspaces, WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { IConversation } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ILayout } from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-browser/client'
import type { ISidebarRight } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { UiWorkspace } from '@deepseek-ai/dsh-client-ui-workspace/client'

export interface OpenSite {
  id: string
  entryUrl: string
  workspaceDir: string
  sessionId?: string
  /** User-facing name. The workspace folder title follows this, not the path basename. */
  name?: string
}

export type ErpSidebar = Pick<ISidebarRight, 'openTab' | 'mounted' | 'focus'>
  & Partial<Pick<Context['sidebarRight'], 'tabsIn' | 'tabDomain'>>

export interface OpenDeps {
  sessions: Pick<ISessions, 'binding'>
  uiWorkspace: Pick<UiWorkspace, 'openSession' | 'openWorkspace'>
  layout: Pick<ILayout, 'beginNavigation'>
  sidebar: ErpSidebar
  workspaces?: IWorkspaces
  conversation?: Pick<IConversation, 'input'>
  bind(siteId: string, sessionId: string): Promise<void>
  previewUnavailable?(sessionId: SessionId): void
}

export interface ListedErpSite {
  workspaceDir: string
  entryUrl: string
}

export interface WatchDeps {
  sessions: Pick<ISessions, 'list'>
  sidebar: OpenDeps['sidebar']
  /** Current bookmarks. `undefined` means the list could not be read and the scan should retry. */
  sites(): readonly ListedErpSite[] | Promise<readonly ListedErpSite[] | undefined> | undefined
}

export interface OpenOptions {
  fresh?: boolean
  preview?: boolean
  /** Composer draft. Not sent. */
  prefill?: string
}

/**
 * Register the site folder and name it with the display name.
 * `create` accepts a path and resolves an existing folder. The title is `rename`.
 */
export async function ensureWorkspace(workspaces: OpenDeps['workspaces'], workspaceDir: string, title?: string): Promise<WorkspaceView | undefined> {
  if (!workspaces) return undefined
  let view: WorkspaceView | undefined
  try { view = await workspaces.create({ path: workspaceDir }) }
  catch { view = workspaces.list.getSnapshot().items.find(item => item.path === workspaceDir) }
  const name = title?.trim()
  if (!view || !name || view.title === name) return view
  try { return await workspaces.rename(view.workspaceId, name) }
  catch { return view }
}

/** Compare site entries without the query string. A trailing slash does not make a second page. */
function entryKey(url: string): string {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname.replace(/\/+$/, '')
    return `${parsed.origin}${path}/`
  } catch { return url }
}

function assertShown(sidebar: ErpSidebar, sessionId: SessionId): void {
  if (sidebar.mounted.getSnapshot() !== sessionId) throw new Error('ERP_NAVIGATION_SUPERSEDED')
}

/**
 * Browser pages are `multiple: true`, so `openTab('browser')` always mints a new tab.
 * The controller can still list the session's tabs and focus one whose opener URL is this entry.
 */
function revealSiteTab(sidebar: ErpSidebar, sessionId: SessionId, entryUrl: string): void {
  assertShown(sidebar, sessionId)
  const want = entryKey(entryUrl)
  if (sidebar.tabsIn && sidebar.tabDomain) {
    for (const tab of sidebar.tabsIn(sessionId)) {
      if (tab.kind !== 'browser') continue
      let current: unknown
      try {
        const params = sidebar.tabDomain.occurrence(sessionId, tab).navigation.getSnapshot().params
        if (params && 'url' in params) current = params.url
      } catch { continue }
      if (typeof current === 'string' && entryKey(current) === want) {
        assertShown(sidebar, sessionId)
        sidebar.focus(tab.id)
        return
      }
    }
  }
  assertShown(sidebar, sessionId)
  sidebar.openTab('browser', { params: { url: entryUrl } })
}

function waitUntilShown(sidebar: ErpSidebar, sessionId: SessionId): Promise<boolean> {
  const { mounted } = sidebar
  if (mounted.getSnapshot() === sessionId) return Promise.resolve(true)
  return new Promise((resolve) => {
    const timeout = setTimeout(() => { finish(false) }, 800)
    let stop = () => {}
    const state = { settled: false }
    stop = mounted.subscribe(() => {
      const shown = mounted.getSnapshot()
      if (shown !== undefined) finish(shown === sessionId)
    })
    if (state.settled) stop()
    function finish(shown: boolean): void {
      if (state.settled) return
      state.settled = true
      clearTimeout(timeout)
      stop()
      resolve(shown)
    }
  })
}

function prefillDraft(deps: OpenDeps, sessionId: SessionId, text: string): void {
  const binding = deps.sessions.binding(sessionId)
  if (!binding) return
  deps.conversation?.input.requestDraftInitialization(binding, { prompt: text, whenDraftExists: 'keep' })
}

async function focusSession(
  deps: OpenDeps, site: OpenSite, view: WorkspaceView | undefined, options: OpenOptions | undefined,
): Promise<SessionId> {
  const member = options?.fresh ? undefined : view?.sessionIds.find(id => id === site.sessionId)
  if (member) {
    deps.uiWorkspace.openSession(member)
    if (options?.prefill) prefillDraft(deps, member, options.prefill)
    return member
  }
  if (!view) throw new Error('ERP_SESSION_ID')
  let opened: SessionId | undefined
  await deps.uiWorkspace.openWorkspace(view.workspaceId, (id) => {
    opened = id
    if (options?.prefill) prefillDraft(deps, id, options.prefill)
  })
  if (!opened) throw new Error('ERP_NAVIGATION_SUPERSEDED')
  if (opened !== site.sessionId) await deps.bind(site.id, opened)
  return opened
}

function normalizeDir(path: string): string {
  return path.replace(/[\\/]+/g, '/').replace(/\/+$/, '')
}

/** Entry URL when `cwd` is that site's workspace folder. */
export function sessionEntry(sites: readonly ListedErpSite[], cwd: string | undefined): string | undefined {
  if (!cwd) return undefined
  const actual = normalizeDir(cwd)
  return sites.find((site) => {
    const root = normalizeDir(site.workspaceDir)
    return actual === root || actual.startsWith(`${root}/`)
  })?.entryUrl
}

/**
 * Open the site entry when a session is created inside that site's workspace.
 * The host has no new-chat plugin hook. `sessions.list` is the catalog, and
 * `sidebar.mounted` is the session on screen. `openTab` only acts on that session,
 * so a new row waits until it is shown. Sessions already listed at startup are left alone.
 * A subagent is not a chat.
 */
export function watchWorkspaceSessions(deps: WatchDeps): () => void {
  const list = deps.sessions.list
  const seen = new Set<string>()
  const pending = new Map<string, string>()
  let seeded = false
  const state = { scanning: false, again: false, alive: true }
  const isAlive = (): boolean => state.alive
  const shouldRescan = (): boolean => state.again && state.alive
  const flush = () => {
    const current = deps.sidebar.mounted.getSnapshot()
    if (!current) return
    const url = pending.get(current)
    if (!url) return
    pending.delete(current)
    try { revealSiteTab(deps.sidebar, current, url) }
    catch { /* The official browser is not available in this host. */ }
  }
  const scan = async () => {
    if (!state.alive) return
    if (state.scanning) { state.again = true; return }
    state.scanning = true
    try {
      do {
        state.again = false
        const snap = list.getSnapshot()
        if (snap.phase !== 'ready') continue
        if (!seeded) {
          for (const id of snap.ids) seen.add(id)
          seeded = true
          continue
        }
        const fresh: SessionId[] = []
        for (const id of snap.ids) {
          if (seen.has(id)) continue
          seen.add(id)
          fresh.push(id)
        }
        if (!fresh.length) continue
        let sites: readonly ListedErpSite[] | undefined
        try { sites = await deps.sites() ?? undefined }
        catch { sites = undefined }
        if (!isAlive()) return
        if (!sites) {
          for (const id of fresh) seen.delete(id)
          continue
        }
        const current: SessionListState['byId'] = list.getSnapshot().byId
        for (const id of fresh) {
          const summary = current[id]
          if (!summary || summary.origin === 'subagent') continue
          const url = sessionEntry(sites, summary.cwd)
          if (url) pending.set(id, url)
        }
        flush()
      } while (shouldRescan())
    } finally { state.scanning = false }
  }
  const stopList = list.subscribe(() => { void scan() })
  const stopMounted = deps.sidebar.mounted.subscribe(flush)
  void scan()
  return () => {
    state.alive = false
    stopList()
    stopMounted()
  }
}

/**
 * Focus this site's conversation, then try to preview its entry in the official sidebar Browser.
 * `openWorkspace` attaches the session, so the composer is not left on "Choose a workspace".
 * Continue reopens the bound member. A new chat reuses that folder's blank session.
 */
export async function openErpSite(deps: OpenDeps, site: OpenSite, options?: OpenOptions): Promise<SessionId> {
  const navigation = deps.layout.beginNavigation()
  const view = await ensureWorkspace(deps.workspaces, site.workspaceDir, site.name)
  if (navigation.aborted) throw new Error('ERP_NAVIGATION_SUPERSEDED')
  const sessionId = await focusSession(deps, site, view, options)
  if (!(await waitUntilShown(deps.sidebar, sessionId))) throw new Error('ERP_NAVIGATION_SUPERSEDED')
  if (options?.preview === false) return sessionId
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      revealSiteTab(deps.sidebar, sessionId, site.entryUrl)
      return sessionId
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (message === 'ERP_NAVIGATION_SUPERSEDED') throw error
      if (!message.includes('no session surface is mounted')) break
      await new Promise((resolve) => { setTimeout(resolve, 100) })
    }
  }
  assertShown(deps.sidebar, sessionId)
  deps.previewUnavailable?.(sessionId)
  return sessionId
}
