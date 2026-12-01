import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-commands/remote'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ISessions, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { IWorkspaces } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { IConversation } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { CommandContribution, CommandUiContract } from '@deepseek-ai/dsh-client-ui-commands/client'
import type { ModelDirectoryResolver } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { ISidebarRight } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { UiWorkspace } from '@deepseek-ai/dsh-client-ui-workspace/client'
import { API_CHANNEL, API_ENDPOINT, PRODUCT_ENTRY, PRODUCT_PANEL } from '../product/names.ts'
import { resumeTarget } from '../product/resume.ts'
import { normalizeBookmark } from '../product/bookmark.ts'
import { entryIssue } from '../product/wizard.ts'
import { SiteFavicon } from './favicon.tsx'
import { ensureWorkspace, openErpSite, watchWorkspaceSessions } from './open.ts'
import type { ErpSidebar, LayoutColumns, OpenSite } from './open.ts'

export { ensureWorkspace, openErpSite, watchWorkspaceSessions } from './open.ts'
export { PRODUCT_ENTRY, PRODUCT_PANEL }

const NS = 'erp-assistant'
const zh: Record<string, string> = {
  entry: PRODUCT_ENTRY.zh,
  title: PRODUCT_ENTRY.zh,
  firstRun: '粘贴 ERP 网址。显示名可以留空。',
  returning: '继续上次打开的站点，或从列表里打开另一个。每个站点有自己的工作区文件夹和本地索引。',
  name: '显示名',
  nameHint: '可留空，默认用主机名',
  url: '网址',
  add: '添加',
  save: '保存',
  cancel: '取消',
  edit: '编辑',
  open: '打开',
  continue: '继续',
  continueHint: '恢复该站点的对话。',
  explore: '一键探索',
  newChat: '新对话',
  newChatHint: '新对话使用同一个站点索引，可能需要在工具浏览器重新登录。',
  explorePaused: '还看不到已登录界面，探索已暂停。登录后在对话里继续这一轮。未完成的范围不会标成完成。',
  explorePartial: '探索已开始，这一轮还没有走完。已有结果可以读，未完成的范围保持未完成。',
  exploreRound: '这一轮已经走完。覆盖率只算这一轮。',
  exploreHint: '在工具使用的浏览器里登录 ERP，获取快照，再继续 /探索。',
  signInBrowser: '打开登录浏览器',
  takeSnapshot: '获取快照',
  continueExplore: '继续探索',
  signInPrompt: '请调用 erp_system_status 和 erp_native_status。仅在当前会话与该站点关联且 browserAvailable 为 true 时，使用 browserNavigationTool 打开该站点的 entryUrl。等我在工具浏览器窗口手动登录。请保留现有登录状态，停在打开页面这一步。不请求密码、不操作表单。若当前会话无法使用工具，说明原因。',
  snapshotPrompt: '请调用 erp_system_status 和 erp_native_status。仅在当前会话与该站点关联且 browserAvailable 为 true 时，使用 browserSnapshotTool 获取工具浏览器当前页面的快照。仅取快照，不进行导航、登录或其他操作。若已看到配置站点的登录后页面，请提示我点击「继续探索」，否则说明需要的步骤。',
  modelRequired: '请先在当前对话选择模型，再使用浏览器工具。',
  browserRequestFailed: '无法提交浏览器请求。请查看当前会话的提示。',
  exploreCommand: '探索',
  exploreCommandHint: '读取菜单和结构，深度停在 3。还没登录会暂停。',
  updateCommand: '更新探索',
  updateCommandHint: '再走一轮，覆盖这个站点上一次探索。',
  share: '分享',
  exportPack: '导出分享包',
  importPack: '导入分享包',
  chooseZip: '选择 .zip 文件',
  importDrop: '把 .zip 拖到这里，导入当前站点。',
  importing: '正在导入…',
  addSite: '添加站点',
  imported: '已导入分享包，记录待复核。导入不授予登录或写入权限。',
  packInvalid: '这份分享包无法读取。请换一份 schemaVersion 1 的 zip，或检查文件是否完整。',
  packLine: '第 {line} 行已跳过 {kind}（{reason}）。',
  packSkipped: '有些记录已跳过，待复核。',
  warnUnknownKind: '不认识的类型',
  warnInvalid: '记录不完整',
  warnDuplicate: '重复编号',
  warnDangling: '引用了未导入的记录',
  remove: '移除',
  firstHint: '粘贴 http 或 https 网址。深链会整理成站点入口。网址里的账号和密码不会保存。',
  editHint: '改显示名不会换成另一个站点。换成另一个 ERP 会另起一份索引，已经绑定的对话不会被挪过去。',
  saved: '添加站点时会建立它的工作区文件夹。移除只是从列表拿掉，索引还留在这台机器上。',
  working: '正在打开…',
  channel: '还连不上桌面里的 ERP 助手。重启 dsh 后再试。',
  browser: '官方右侧浏览器还不可用。',
  password: '密码请在登录浏览器里输入。',
  urlInvalid: '网址需要是 http 或 https。',
  baseRequired: '这个网址不能整理成站点入口。',
  unknownSite: '列表里没有这个站点。',
  session: '这段对话还不能绑到这个站点。',
  failed: '操作没有完成。请再试一次。',
  commandFailed: '无法确认探索命令的结果，请查看当前会话的命令记录。',
  commandUnavailable: '当前会话无法运行探索命令。',
  duplicate: '这个网址已经在列表里，已打开那个站点。',
}
const en: Record<string, string> = {
  entry: PRODUCT_ENTRY.en,
  title: PRODUCT_ENTRY.en,
  firstRun: 'Paste the ERP URL. The display name can stay empty.',
  returning: 'Continue the site you opened last, or open another from the list. Each site keeps its own workspace folder and local index.',
  name: 'Display name',
  nameHint: 'Optional. Defaults to the hostname',
  url: 'URL',
  add: 'Add',
  save: 'Save',
  cancel: 'Cancel',
  edit: 'Edit',
  open: 'Open',
  continue: 'Continue',
  continueHint: 'Restore this site’s conversation.',
  explore: 'Start exploring',
  newChat: 'New chat',
  newChatHint: 'A new chat uses the same site index and may need a fresh sign-in in its browser.',
  explorePaused: 'The logged-in page is not visible yet, so exploration is paused. Continue this round in the conversation after you sign in. Unfinished scope is not marked complete.',
  explorePartial: 'Exploration has started, and this round is not finished. Results so far stay readable. Unfinished scope stays unfinished.',
  exploreRound: 'This round is finished. Coverage counts this round only.',
  exploreHint: 'Sign in in the window used by the browser tools, take a snapshot, then continue with /探索.',
  signInBrowser: 'Open sign-in browser',
  takeSnapshot: 'Take snapshot',
  continueExplore: 'Continue exploring',
  signInPrompt: 'Call erp_system_status and erp_native_status. If this conversation is associated with that site and browserAvailable is true, use browserNavigationTool to open its entryUrl. Stop after opening the page so I can sign in manually in the tool browser. Preserve the browser’s sign-in state. Do not ask for credentials or interact with forms. If the tool is unavailable in this Session, explain why.',
  snapshotPrompt: 'Call erp_system_status and erp_native_status. If this conversation is associated with that site and browserAvailable is true, use browserSnapshotTool to capture the current page in the tool browser. Take a snapshot only. If the configured site’s signed-in page is visible, tell me to select Continue exploring. Otherwise explain what I need to do.',
  modelRequired: 'Select a model in this conversation to use the browser tools.',
  browserRequestFailed: 'The browser request could not be sent. Check this conversation for details.',
  exploreCommand: 'Explore',
  exploreCommandHint: 'Read the menu and structure, stopping at depth 3. It pauses until you are signed in.',
  updateCommand: 'Update explore',
  updateCommandHint: 'Run another round. This round covers the previous explore for this site.',
  share: 'Share',
  exportPack: 'Export share pack',
  importPack: 'Import share pack',
  chooseZip: 'Choose .zip',
  importDrop: 'Drop a .zip here to import it into the current site.',
  importing: 'Importing…',
  addSite: 'Add a site',
  imported: 'Share pack imported. Records need review. Import grants no login or write permission.',
  packInvalid: 'This share pack cannot be read. Use a schemaVersion 1 zip, or check that the file is intact.',
  packLine: 'Line {line}: skipped {kind} ({reason}).',
  packSkipped: 'Some records were skipped and still need review.',
  warnUnknownKind: 'unknown kind',
  warnInvalid: 'incomplete record',
  warnDuplicate: 'duplicate id',
  warnDangling: 'missing reference',
  remove: 'Remove',
  firstHint: 'Paste an http or https URL. A deep link becomes the site entry. A username or password in the URL is not saved.',
  editHint: 'Changing the display name keeps this site. A different ERP starts another index. Conversations already bound are not moved.',
  saved: 'Adding a site creates its workspace folder. Remove only takes it off this list. The index stays on this machine.',
  working: 'Opening…',
  channel: 'Adapt ERP is not connected in the desktop yet. Restart dsh and try again.',
  browser: 'The official browser on the right is not available yet.',
  password: 'Enter your password in the sign-in browser.',
  urlInvalid: 'The URL must be http or https.',
  baseRequired: 'This URL cannot be saved as a site entry.',
  unknownSite: 'That site is not in this list.',
  session: 'This conversation cannot be bound to this site.',
  failed: 'That action did not finish. Try again.',
  commandFailed: 'The exploration result could not be confirmed. Check this conversation’s command history.',
  commandUnavailable: 'This conversation cannot run the exploration command.',
  duplicate: 'This URL is already listed. Opened that site.',
}

interface ClientCtx extends Pick<Context, 'remote'> {
  effect(fn: () => (() => void) | void): void
  get(name: string): unknown
  locale: {
    register(ns: string, dicts: Record<string, Record<string, string>>): () => void
    bind(ns: string): (key: string) => string
  }
  slots: {
    inject(name: string, register: () => unknown): void
    register(options: Record<string, unknown>, component: unknown): () => void
  }
}

interface ListedSite extends OpenSite { name: string }
interface ExploreStatus { state: string; pausedUntilLogin: boolean; complete: boolean }
interface GuideValue { sites: ListedSite[]; lastOpenedId?: string; nativeBrowser?: boolean; explore?: ExploreStatus; pack?: { fileName: string; bytes: string }; imported?: { warnings: string[] } }
interface RpcResult { ok: boolean; value?: GuideValue; error?: { message?: string } }

export const inject = ['slots', 'locale', 'remote', 'remote.commands']

const STYLE = `
.erp-assistant{box-sizing:border-box;height:100%;overflow:auto;padding:28px 32px;color:var(--dsw-alias-label-primary,inherit);font:inherit}
.erp-assistant h1{margin:0 0 8px;font-size:22px;font-weight:600}
.erp-assistant h2{margin:0 0 10px;font-size:15px;font-weight:600}
.erp-assistant .lede,.erp-assistant>.note{margin:0 0 16px;max-width:42rem;color:var(--dsw-alias-label-secondary,inherit)}
.erp-assistant label{display:grid;gap:4px;font-size:12px}
.erp-assistant input,.erp-assistant button{font:inherit;color:inherit;background:transparent;border:1px solid var(--dsw-alias-separator,rgba(127,127,127,.45));border-radius:8px;padding:8px 10px}
.erp-assistant button{cursor:pointer}
.erp-assistant button:disabled{cursor:default;opacity:.55}
.erp-assistant button.primary{background:var(--dsw-alias-label-primary,#1c1c1c);color:Canvas;border-color:transparent;font-weight:600;white-space:nowrap}
.erp-assistant button.primary:hover:not(:disabled){opacity:.88}
.erp-assistant button.link{border:none;background:transparent;padding:2px 0;border-radius:0;color:var(--dsw-alias-label-secondary,inherit)}
.erp-assistant button.link:hover:not(:disabled){color:var(--dsw-alias-label-primary,inherit);text-decoration:underline}
.erp-assistant button.link.danger,.erp-assistant button.link.danger:hover:not(:disabled){color:var(--dsw-alias-danger,inherit)}
.erp-assistant button:focus-visible{outline:2px solid var(--dsw-alias-label-primary,currentColor);outline-offset:2px}
.erp-assistant .card,.erp-assistant .continue{border:1px solid var(--dsw-alias-separator,rgba(127,127,127,.45));border-radius:10px;padding:14px;background:transparent;min-width:0}
.erp-assistant .continue{display:flex;justify-content:space-between;gap:12px;align-items:center;margin:0 0 12px}
.erp-assistant .workspace{margin:0 0 16px}
.erp-assistant .card-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
.erp-assistant .identity{display:flex;gap:10px;align-items:flex-start;min-width:0}
.erp-assistant .continue .identity{flex:1}
.erp-assistant .identity .text{min-width:0}
.erp-assistant .identity strong,.erp-assistant .meta{overflow-wrap:anywhere}
.erp-assistant .mark{width:18px;height:18px;flex:none;display:inline-flex;align-items:center;justify-content:center;margin-top:1px}
.erp-assistant .mark img{width:18px;height:18px;object-fit:contain;border-radius:4px;display:block}
.erp-assistant .meta,.erp-assistant .hint{display:block;color:var(--dsw-alias-label-secondary,inherit);font-size:12px;line-height:1.45}
.erp-assistant .hint{margin:8px 0 0}
.erp-assistant .links{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:10px}
.erp-assistant .drop{position:relative;display:flex;justify-content:space-between;gap:12px;align-items:center;margin-top:14px;padding:12px;border:1px dashed var(--dsw-alias-separator,rgba(127,127,127,.45));border-radius:8px}
.erp-assistant .continue .primary,.erp-assistant .card-head .primary,.erp-assistant .drop .primary{flex:none}
.erp-assistant .drop.over{border-color:var(--dsw-alias-label-primary,inherit)}
.erp-assistant .drop-copy{display:grid;gap:4px;min-width:0}
.erp-assistant input.file-input{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;opacity:0;pointer-events:none}
.erp-assistant .sites{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
.erp-assistant .sites>li{display:block}
.erp-assistant .add-card{border-style:dashed}
.erp-assistant .add-card.open{grid-column:1/-1}
.erp-assistant .add-hit{display:flex;flex-direction:column;align-items:flex-start;gap:6px;width:100%;min-height:96px;border:none;background:transparent;padding:0;text-align:left;border-radius:0}
.erp-assistant .add-hit strong{font-size:15px}
.erp-assistant .add-card form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;align-items:end;margin:0 0 8px}
.erp-assistant .form-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.erp-assistant>.error{margin:0 0 12px}
.erp-assistant .error{color:var(--dsw-alias-danger,inherit)}
.erp-browser-dock{display:grid;gap:6px;padding:4px 0;color:var(--dsw-alias-label-secondary,inherit);font-size:13px;line-height:1.45}
.erp-browser-dock p{margin:0}
.erp-browser-actions{display:flex;flex-wrap:wrap;gap:4px}
`

function installStyle(): () => void {
  if (typeof document === 'undefined') return () => {}
  const style = document.createElement('style')
  style.setAttribute('data-erp-assistant', 'style')
  style.textContent = STYLE
  document.head.appendChild(style)
  return () => { style.remove() }
}

async function guideOf(ctx: ClientCtx, payload: object): Promise<GuideValue> {
  const connection = ctx.get('connection') as { rpc?: { call(channel: string, endpoint: string, body: unknown): Promise<RpcResult> } } | undefined
  if (!connection?.rpc?.call) throw new Error('ERP_CHANNEL_UNAVAILABLE')
  const result = await connection.rpc.call(API_CHANNEL, API_ENDPOINT, payload)
  if (!result.ok || !result.value) throw new Error(result.error?.message ?? 'ERP_REQUEST_FAILED')
  return result.value
}

function message(t: (key: string) => string, error: unknown): string {
  const text = error instanceof Error ? error.message : ''
  const code = text.split(':')[0] ?? ''
  if (code === 'ERP_CHANNEL_UNAVAILABLE') return t('channel')
  if (code === 'ERP_BROWSER_UNAVAILABLE') return t('browser')
  if (code === 'ERP_EXPLORE_COMMAND_FAILED') return t('commandFailed')
  if (code === 'ERP_EXPLORE_COMMAND_UNAVAILABLE') return t('commandUnavailable')
  if (code === 'ERP_PASSWORD_REJECTED' || code === 'credentials') return t('password')
  if (code.startsWith('SHARE_PACK_')) return t('packInvalid')
  if (code === 'INVALID_ENTRY_URL' || code === 'INVALID_SITE_URL' || code === 'ERP_URL_REQUIRED' || code === 'url' || code === 'query' || code === 'empty') return t('urlInvalid')
  if (code === 'ERP_BASE_URL_REQUIRED' || code === 'ERP_BASE_URL_MUST_END_IN_SLASH' || code === 'ERP_ENTRY_OUTSIDE_BASE_URL' || code === 'slash') return t('baseRequired')
  if (code === 'ERP_UNKNOWN_SITE' || code === 'ERP_SITE_REJECTED') return t('unknownSite')
  if (code === 'ERP_SESSION_ID' || code === 'ERP_SESSION_BOUND' || code === 'ERP_NAVIGATION_SUPERSEDED') return t('session')
  return t('failed')
}

const PACK_WARN = /^line (\d+): skipped (\S+) \((unknown-kind|invalid-record|duplicate-id|dangling-reference)\)$/

function packWarnings(t: (key: string) => string, warnings: string[]): string {
  const lines: string[] = []
  let skipped = false
  for (const raw of warnings) {
    const match = PACK_WARN.exec(raw)
    if (!match) { skipped = true; continue }
    const reason = match[3] === 'unknown-kind' ? t('warnUnknownKind')
      : match[3] === 'invalid-record' ? t('warnInvalid')
        : match[3] === 'duplicate-id' ? t('warnDuplicate')
          : t('warnDangling')
    lines.push(t('packLine').replaceAll('{line}', match[1] ?? '').replaceAll('{kind}', match[2] ?? '').replaceAll('{reason}', reason))
  }
  if (skipped) lines.push(t('packSkipped'))
  return lines.join(' ')
}

function ErpIcon({ size = 16 }: { size?: number; active?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
    <rect x="2.2" y="2.2" width="11.6" height="11.6" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <path d="M2.2 6.2h11.6M6.2 6.2V13.8" fill="none" stroke="currentColor" strokeWidth="1.3" />
  </svg>
}

function exploreNote(t: (key: string) => string, explore: ExploreStatus): string {
  if (explore.pausedUntilLogin) return t('explorePaused')
  if (!explore.complete) return t('explorePartial')
  return t('exploreRound')
}

function downloadPack(fileName: string, bytes: string): void {
  const binary = atob(bytes)
  const data = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) data[index] = binary.charCodeAt(index)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/zip' }))
  link.download = fileName
  link.click()
  URL.revokeObjectURL(link.href)
}

async function encodeFile(file: File): Promise<string> {
  const data = new Uint8Array(await file.arrayBuffer())
  if (data.byteLength > 16_000_000) throw new Error('SHARE_PACK_LIMIT')
  let binary = ''
  for (let index = 0; index < data.length; index += 0x8000) binary += String.fromCharCode(...data.subarray(index, index + 0x8000))
  return btoa(binary)
}

function isZip(file: File): boolean {
  return /\.zip$/i.test(file.name) || file.type === 'application/zip' || file.type === 'application/x-zip-compressed'
}

function zipFrom(list: ArrayLike<File> | undefined): File | undefined {
  if (!list) return undefined
  for (let index = 0; index < list.length; index += 1) {
    const file = list[index]
    if (file && isZip(file)) return file
  }
  return undefined
}

interface FileDrop {
  preventDefault(): void
  dataTransfer?: { files?: ArrayLike<File>; dropEffect?: string }
}

let parkedGuideError = ''
interface SessionFeedback { nativeBrowser?: boolean; note?: string }
const feedback = new Map<string, SessionFeedback>()
const feedbackListeners = new Set<() => void>()

function updateFeedback(sessionId: string, patch: SessionFeedback): void {
  feedback.set(sessionId, { ...feedback.get(sessionId), ...patch })
  for (const listener of feedbackListeners) listener()
}

function subscribeFeedback(listener: () => void): () => void {
  feedbackListeners.add(listener)
  return () => { feedbackListeners.delete(listener) }
}

/** Cordis `get` returns `undefined` for a service this fiber did not inject. */
function readService(ctx: ClientCtx, name: string): unknown {
  return (ctx.get as (service: string, strict?: boolean) => unknown).call(ctx, name, false)
}

async function executeExplore(ctx: ClientCtx, sessionId: SessionId, line: '/explore' | '/explore-update'): Promise<void> {
  const response = await ctx.remote.commands.execute(sessionId, line, [])
  if (!response.ok) throw new Error('ERP_EXPLORE_COMMAND_FAILED', { cause: response.error })
  if (!response.value) throw new Error('ERP_EXPLORE_COMMAND_UNAVAILABLE')
  updateFeedback(sessionId, { note: response.value.result.text ?? '' })
}

function BrowserDock({ ctx, session, t }: { ctx: ClientCtx; session: SessionSnapshot; t: (key: string) => string }) {
  const { sessionId } = session
  const state = useSyncExternalStore(subscribeFeedback, () => feedback.get(sessionId))
  const [pending, setPending] = useState(false)
  if (!state?.nativeBrowser && !state?.note) return null

  async function browserPrompt(key: 'signInPrompt' | 'snapshotPrompt') {
    const sessions = readService(ctx, 'sessions') as ISessions | undefined
    const binding = sessions?.binding(sessionId)
    if (!binding) {
      updateFeedback(sessionId, { note: t('session') })
      return
    }
    setPending(true)
    try {
      const models = readService(ctx, 'modelDirectories') as ModelDirectoryResolver | undefined
      const model = await models?.directoryFor(sessionId).load()
      if (model?.routable === false) {
        updateFeedback(sessionId, { note: t('modelRequired') })
        return
      }
      if (sessions?.binding(sessionId) !== binding) {
        updateFeedback(sessionId, { note: t('session') })
        return
      }
      const result = await binding.session.prompt([{ type: 'text', text: t(key) }], 'queue')
      const note = result.ok ? '' : t(result.error.code === 'session/model-unavailable' ? 'modelRequired' : 'browserRequestFailed')
      updateFeedback(sessionId, { note })
    } catch {
      updateFeedback(sessionId, { note: t('browserRequestFailed') })
    } finally { setPending(false) }
  }
  async function resume() {
    setPending(true)
    try { await executeExplore(ctx, sessionId, '/explore') }
    catch (cause) { updateFeedback(sessionId, { note: message(t, cause) }) }
    finally { setPending(false) }
  }
  const busy = pending || session.running || session.awaitingFirstTurn
  return <div className="erp-browser-dock">
    <p role="status">{state.note || (state.nativeBrowser ? t('exploreHint') : '')}</p>
    {state.nativeBrowser ? <div className="erp-browser-actions">
      <Button size="sm" variant="outline" disabled={busy} onClick={() => { void browserPrompt('signInPrompt') }}>{t('signInBrowser')}</Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => { void browserPrompt('snapshotPrompt') }}>{t('takeSnapshot')}</Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void resume() }}>{t('continueExplore')}</Button>
    </div> : null}
  </div>
}

function registerSlash(ctx: ClientCtx, t: (key: string) => string): void {
  const commandUi = readService(ctx, 'commandUi') as CommandUiContract | undefined
  if (!commandUi) return
  const action = (hostLine: '/explore' | '/explore-update') => (session: { sessionId?: string }) => {
    if (!session.sessionId) return
    const sessionId = SessionId(session.sessionId)
    void executeExplore(ctx, sessionId, hostLine).catch((cause: unknown) => { updateFeedback(sessionId, { note: message(t, cause) }) })
  }
  ctx.effect(() => {
    const stop = [
      commandUi.register({
        name: '探索', label: () => t('exploreCommand'), description: () => t('exploreCommandHint'), available: () => true,
        ui: { kind: 'action', run: action('/explore') },
      } satisfies CommandContribution),
      commandUi.register({
        name: '更新探索', label: () => t('updateCommand'), description: () => t('updateCommandHint'), available: () => true,
        ui: { kind: 'action', run: action('/explore-update') },
      } satisfies CommandContribution),
    ]
    return () => { for (const dispose of stop) dispose() }
  })
}

function Guide({ ctx, t }: { ctx: ClientCtx; t: (key: string) => string }) {
  const [sites, setSites] = useState<ListedSite[]>([])
  const [lastOpenedId, setLastOpenedId] = useState('')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [editing, setEditing] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!parkedGuideError) return
    setError(parkedGuideError)
    parkedGuideError = ''
  }, [])
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [importFile, setImportFile] = useState('')
  const [importNote, setImportNote] = useState('')
  const [importBad, setImportBad] = useState(false)
  const [ready, setReady] = useState(false)
  const [nativeBrowser, setNativeBrowser] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const dragDepth = useRef(0)
  const addRef = useRef<HTMLLIElement | null>(null)
  function applyGuide(value: GuideValue) {
    setSites(value.sites)
    setLastOpenedId(value.lastOpenedId ?? '')
    if (value.nativeBrowser !== undefined) setNativeBrowser(value.nativeBrowser)
    if (value.explore) setStatus(exploreNote(t, value.explore))
    if (value.imported) {
      const warnings = packWarnings(t, value.imported.warnings)
      setImportNote(warnings ? `${t('imported')} ${warnings}` : t('imported'))
      setImportBad(false)
    }
    if (value.pack) downloadPack(value.pack.fileName, value.pack.bytes)
  }
  function clearForm() {
    setEditing('')
    setName('')
    setUrl('')
    setAdding(false)
  }
  function workspaces() {
    return readService(ctx, 'workspaces') as IWorkspaces | undefined
  }
  useEffect(() => {
    let alive = true
    guideOf(ctx, { op: 'list' }).then(value => { if (alive) { applyGuide(value); setReady(true) } }, (cause: unknown) => { if (alive) { setError(message(t, cause)); setReady(true) } })
    return () => { alive = false }
  }, [ctx, t])
  async function submit(event: { preventDefault(): void }) {
    event.preventDefault()
    const issue = entryIssue(url)
    if (issue) { setError(message(t, new Error(issue))); return }
    const bookmark = normalizeBookmark(url)
    setBusy(true)
    setError('')
    if (!editing) {
      const existing = sites.find(site => {
        try { return normalizeBookmark(site.entryUrl).entryUrl === bookmark.entryUrl }
        catch { return false }
      })
      if (existing) {
        const text = t('duplicate')
        setStatus(text)
        clearForm()
        try {
          const sessionId = await open(existing)
          if (sessionId) updateFeedback(sessionId, { note: text })
        } finally { setBusy(false) }
        return
      }
    }
    const fields = { url: bookmark.entryUrl, ...(name.trim() ? { name: name.trim() } : editing ? { name: '' } : {}) }
    try {
      const value = await guideOf(ctx, editing ? { op: 'update', id: editing, ...fields } : { op: 'add', ...fields })
      applyGuide(value)
      const edited = editing
      clearForm()
      if (!edited) {
        const created = value.sites.find(site => site.entryUrl === bookmark.entryUrl)
        if (created) await open(created, false, nativeBrowser ? undefined : { prefill: '/探索' })
      } else {
        const saved = value.sites.find(site => site.id === edited)
        if (saved) await ensureWorkspace(workspaces(), saved.workspaceDir, saved.name)
      }
    } catch (cause) { setError(message(t, cause)) }
    finally { setBusy(false) }
  }
  async function open(site: ListedSite, fresh = false, follow?: { prefill?: string; explore?: true }): Promise<SessionId | undefined> {
    setBusy(true)
    setError('')
    try {
      const layout = readService(ctx, 'layout') as LayoutColumns | undefined
      const sessions = readService(ctx, 'sessions') as ISessions | undefined
      const uiWorkspace = readService(ctx, 'uiWorkspace') as UiWorkspace | undefined
      const sidebar = readService(ctx, 'sidebarRight') as ErpSidebar | undefined
      const conversation = readService(ctx, 'conversation') as IConversation | undefined
      const hostWorkspaces = workspaces()
      if (!layout || !sessions || !uiWorkspace || !sidebar) throw new Error('ERP_BROWSER_UNAVAILABLE')
      const tabs = readService(ctx, 'sidebarRightTabs') as Context['sidebarRightTabs'] | undefined
      const sessionId = await openErpSite({
        layout, sessions, uiWorkspace, sidebar, ...(conversation ? { conversation } : {}), ...(hostWorkspaces ? { workspaces: hostWorkspaces } : {}),
        bind: async (siteId, sessionId) => { await guideOf(ctx, { op: 'bind', siteId, sessionId }) },
      }, site, { fresh, preview: !tabs || tabs.get('browser') !== undefined,
        ...(follow?.prefill ? { prefill: follow.prefill } : {}) })
      if (nativeBrowser) updateFeedback(sessionId, { nativeBrowser: true })
      applyGuide(await guideOf(ctx, { op: 'opened', id: site.id }))
      if (follow?.explore && sidebar.mounted.getSnapshot() === sessionId) {
        try { await executeExplore(ctx, sessionId, '/explore') }
        catch (cause) { updateFeedback(sessionId, { note: message(t, cause) }) }
      }
      return sessionId
    } catch (cause) {
      parkedGuideError = message(t, cause)
      setError(parkedGuideError)
      return undefined
    }
    finally { setBusy(false) }
  }
  async function remove(id: string) {
    setError('')
    try {
      applyGuide(await guideOf(ctx, { op: 'remove', id }))
      if (editing === id) clearForm()
    } catch (cause) { setError(message(t, cause)) }
  }
  function edit(site: ListedSite) {
    setEditing(site.id)
    setName(site.name)
    setUrl(site.entryUrl)
    setError('')
    setAdding(false)
    queueMicrotask(() => addRef.current?.scrollIntoView({ block: 'nearest' }))
  }
  async function explore(site: ListedSite) {
    await open(site, false, { explore: true })
  }
  async function share(site: ListedSite) {
    setBusy(true)
    setError('')
    try { applyGuide(await guideOf(ctx, { op: 'export-pack', id: site.id })) }
    catch (cause) { setError(message(t, cause)) }
    finally { setBusy(false) }
  }
  async function importPack(site: ListedSite, file: File) {
    setBusy(true)
    setError('')
    setImportFile(file.name)
    setImportNote('')
    setImportBad(false)
    try {
      const bytes = await encodeFile(file)
      applyGuide(await guideOf(ctx, { op: 'import-pack', id: site.id, bytes }))
    } catch (cause) {
      setImportNote(message(t, cause))
      setImportBad(true)
    } finally { setBusy(false) }
  }
  function rejectPack() {
    setImportFile('')
    setImportNote(t('packInvalid'))
    setImportBad(true)
  }
  const firstRun = sites.length === 0
  const current = resumeTarget(sites, lastOpenedId)
  const formOpen = (ready && firstRun) || adding || editing !== ''
  function enterDrag(event: FileDrop) {
    event.preventDefault()
    if (busy) return
    dragDepth.current += 1
    setDragOver(true)
  }
  function leaveDrag(event: FileDrop) {
    event.preventDefault()
    if (busy) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragOver(false)
  }
  function allowDrag(event: FileDrop) {
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  }
  function acceptDrop(event: FileDrop) {
    event.preventDefault()
    dragDepth.current = 0
    setDragOver(false)
    if (busy || !current?.sessionId) return
    const file = zipFrom(event.dataTransfer?.files)
    if (!file) { rejectPack(); return }
    void importPack(current, file)
  }
  function pickPack(file: File | undefined) {
    if (!file || !current?.sessionId) return
    if (!isZip(file)) { rejectPack(); return }
    void importPack(current, file)
  }
  return <section className="erp-assistant" data-dsh-plugin="@guosheng_047/dsh-erp" data-erp-assistant={firstRun ? 'first-run' : 'returning'}>
    <h1>{t('title')}</h1>
    <p className="lede">{firstRun ? t('firstRun') : t('returning')}</p>
    {current && !firstRun ? <div className="card continue">
      <span className="identity">
        <SiteFavicon entryUrl={current.entryUrl} fallback={<ErpIcon size={18} />} />
        <span className="text"><strong>{current.name}</strong><span className="meta">{current.entryUrl}</span><span className="meta">{t('continueHint')}</span></span>
      </span>
      <button type="button" className="primary" disabled={busy} onClick={() => { void open(current) }}>{busy ? t('working') : t('continue')}</button>
    </div> : null}
    {current?.sessionId ? <article className="card workspace">
      <div className="card-head">
        <span className="identity">
          <SiteFavicon entryUrl={current.entryUrl} fallback={<ErpIcon size={18} />} />
          <span className="text"><strong>{current.name}</strong><span className="meta">{current.entryUrl}</span></span>
        </span>
      </div>
      <p className="hint">{t('newChatHint')}</p>
      <div className="links">
        <button type="button" className="link" title={t('newChatHint')} disabled={busy} onClick={() => { void open(current, true) }}>{t('newChat')}</button>
        <button type="button" className="link" disabled={busy} onClick={() => { void explore(current) }}>{t('explore')}</button>
        <button type="button" className="link" disabled={busy} onClick={() => { void share(current) }}>{t('exportPack')}</button>
      </div>
      <div className={dragOver ? 'drop over' : 'drop'} onDragEnter={enterDrag} onDragOver={allowDrag} onDragLeave={leaveDrag} onDrop={acceptDrop}>
        <div className="drop-copy">
          <strong>{t('importPack')}</strong>
          <span className="meta">{t('importDrop')}</span>
          {importFile ? <span className="meta">{busy ? `${t('importing')} ${importFile}` : importFile}</span> : null}
          {importNote ? <span className={importBad ? 'error' : 'meta'}>{importNote}</span> : null}
        </div>
        <button type="button" className="primary" disabled={busy} onClick={() => { fileRef.current?.click() }}>{t('chooseZip')}</button>
        <input
          ref={fileRef}
          className="file-input"
          type="file"
          accept=".zip,application/zip"
          tabIndex={-1}
          aria-hidden="true"
          disabled={busy}
          onChange={event => {
            const input = event.currentTarget
            const file = input.files?.[0]
            input.value = ''
            pickPack(file)
          }}
        />
      </div>
    </article> : null}
    {error ? <p className="error">{error}</p> : null}
    {status ? <p className="note">{status}</p> : null}
    <ul className="sites">
      {sites.map(site => <li className="card" key={site.id}>
        <div className="card-head">
          <span className="identity">
            <SiteFavicon entryUrl={site.entryUrl} fallback={<ErpIcon size={18} />} />
            <span className="text"><strong>{site.name}</strong><span className="meta">{site.entryUrl}</span></span>
          </span>
          <button type="button" className="primary" disabled={busy} onClick={() => { void open(site) }}>{busy ? t('working') : t('open')}</button>
        </div>
        <div className="links">
          <button type="button" className="link" disabled={busy} onClick={() => { void share(site) }}>{t('share')}</button>
          <button type="button" className="link" onClick={() => { edit(site) }}>{t('edit')}</button>
          <button type="button" className="link danger" onClick={() => { void remove(site.id) }}>{t('remove')}</button>
        </div>
      </li>)}
      <li className={formOpen ? 'card add-card open' : 'card add-card'} ref={addRef}>
        {formOpen ? <>
          <h2>{editing ? t('edit') : t('addSite')}</h2>
          <form onSubmit={event => { void submit(event) }} autoComplete="off">
            <label>{t('url')}<input value={url} onChange={event => setUrl(event.target.value)} type="url" inputMode="url" required autoComplete="off" /></label>
            <label>{t('name')}<input value={name} onChange={event => setName(event.target.value)} autoComplete="off" placeholder={t('nameHint')} /></label>
            <div className="form-actions">
              <button type="submit" className="primary" disabled={busy || !url.trim()}>{editing ? t('save') : t('add')}</button>
              {editing || (adding && !firstRun) ? <button type="button" onClick={clearForm}>{t('cancel')}</button> : null}
            </div>
          </form>
          <p className="meta">{editing ? t('editHint') : t('saved')}</p>
          {firstRun && !editing ? <p className="meta">{t('firstHint')}</p> : null}
        </> : <button type="button" className="add-hit" onClick={() => { setAdding(true) }}>
          <strong>{t('addSite')}</strong>
          <span className="meta">{t('saved')}</span>
        </button>}
      </li>
    </ul>
  </section>
}

export function apply(ctx: ClientCtx): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }))
  ctx.effect(installStyle)
  ctx.effect(() => {
    const sessions = readService(ctx, 'sessions') as ISessions | undefined
    const sidebar = readService(ctx, 'sidebarRight') as ISidebarRight | undefined
    const layout = readService(ctx, 'layout') as LayoutColumns | undefined
    if (!sessions?.list || !sidebar?.openTab || !layout) return
    return watchWorkspaceSessions({
      sessions, sidebar, layout,
      sites: async () => {
        try { return (await guideOf(ctx, { op: 'list' })).sites }
        catch { return undefined }
      },
    })
  })
  const t = ctx.locale.bind(NS)
  const host = ctx as ClientCtx & { inject?(names: string[], plugin: (scope: ClientCtx) => void): void }
  if (host.inject) host.inject(['commandUi'], scope => { registerSlash(scope, t) })
  else registerSlash(ctx, t)
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'erp-browser', order: 20, locale: NS,
  }, function ErpBrowserDock(props: { session: SessionSnapshot; t?: (key: string) => string }) {
    return <BrowserDock key={props.session.sessionId} ctx={ctx} session={props.session} t={props.t ?? t} />
  }))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist', id: PRODUCT_PANEL, order: 8, locale: NS, label: () => t('entry'),
  }, ErpIcon))
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main', key: PRODUCT_PANEL, locale: NS,
  }, function ErpGuide(props: { t?: (key: string) => string }) {
    return <Guide ctx={ctx} t={props.t ?? t} />
  }))
}
