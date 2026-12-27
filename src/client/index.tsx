import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Input, Tag, TextShimmer } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-commands/remote'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ISessions, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { IWorkspaces } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { IConversation, TurnLocation } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { CommandContribution, CommandUiContract } from '@deepseek-ai/dsh-client-ui-commands/client'
import type { ILayout } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { ModelDirectoryResolver } from '@deepseek-ai/dsh-client-ui-model-selection/client'
import type { ISidebarRight } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type { UiWorkspace } from '@deepseek-ai/dsh-client-ui-workspace/client'
import { API_CHANNEL, API_ENDPOINT, PRODUCT_ENTRY, PRODUCT_PANEL } from '../product/names.ts'
import { resumeTarget } from '../product/resume.ts'
import { normalizeBookmark } from '../product/bookmark.ts'
import { entryIssue } from '../product/wizard.ts'
import { SiteFavicon } from './favicon.tsx'
import { evidenceDefinition, EvidenceTail } from './evidence.tsx'
import { ensureWorkspace, openErpSite, sessionEntry, watchWorkspaceSessions } from './open.ts'
import type { ErpSidebar, OpenSite } from './open.ts'

export { ensureWorkspace, openErpSite, watchWorkspaceSessions } from './open.ts'
export { PRODUCT_ENTRY, PRODUCT_PANEL }

const NS = 'erp-assistant'
const zh: Record<string, string> = {
  entry: PRODUCT_ENTRY.zh,
  title: PRODUCT_ENTRY.zh,
  firstRun: '添加常用的 ERP 站点，在同一段对话里继续学习和查询。',
  returning: '选择一个站点，回到它的对话和本地索引。',
  loading: '正在读取站点…',
  retry: '重试',
  name: '显示名',
  nameHint: '可留空，默认用主机名',
  url: '网址',
  add: '添加',
  save: '保存',
  cancel: '取消',
  edit: '编辑',
  open: '打开',
  continue: '继续',
  explore: '一键探索',
  newChat: '新对话',
  newChatHint: '新对话使用同一个站点索引，可能需要在工具浏览器重新登录。',
  approvalPolicy: '写入需逐次审批',
  approvalPolicyHint: '探索读取页面结构。ERP 写入须由您逐次批准。',
  setupSite: '添加站点',
  setupLogin: '手动登录',
  setupExplore: '开始探索',
  setupLabel: '首次设置',
  browserTools: '登录与探索',
  exploreHint: '在登录浏览器里手动登录，获取页面快照，再继续探索。',
  browserPending: '正在提交浏览器请求…',
  explorePending: '正在启动探索…',
  saving: '正在保存…',
  siteActions: '站点管理',
  evidenceIndex: '站点知识索引',
  evidenceRecord: '本地知识记录',
  erpSources: '查看本次读取的 ERP 来源',
  noPageExcerpts: '本次读取的本地记录没有附带页面证据。',
  evidenceReview: '待复核',
  indexSources: '索引记录（{count}）',
  recordSources: '页面证据摘录（{count}）',
  indexEmpty: '本次查询没有返回索引记录。',
  recordEmpty: '暂无已保存的页面证据，请人工核对。',
  sourcesMore: '完整记录中还有更多内容。',
  recordUpdated: '记录更新于',
  sourceReference: '页面记录',
  previewSignInHint: '右栏预览的登录状态独立。请在「打开登录浏览器」打开的窗口登录。',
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
  exportPack: '导出分享包',
  importPack: '导入分享包',
  chooseZip: '选择 .zip 文件',
  importDrop: '将 .zip 拖到这里，或选择文件。',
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
  firstHint: '添加后在 ERP 浏览器里手动登录。',
  editHint: '改显示名不会换成另一个站点。换成另一个 ERP 会另起一份索引，已经绑定的对话不会被挪过去。',
  removeHint: '从列表移除，保留本地索引。',
  siteUpdated: '站点已更新。',
  siteRemoved: '已从列表移除站点。本地索引仍保留。',
  channel: '暂时连不上 ERP 助手。请重试，或检查插件是否已启用。',
  browser: '站点对话已打开，右栏预览暂时不可用。',
  workspaceUnavailable: '暂时无法打开站点对话。请重试。',
  password: '密码请在登录浏览器里输入。',
  urlInvalid: '网址需要是 http 或 https。',
  baseRequired: '这个网址不能整理成站点入口。',
  unknownSite: '列表里没有这个站点。',
  session: '这段对话还不能绑到这个站点。',
  failed: '操作没有完成。请再试一次。',
  commandFailed: '无法确认探索命令的结果，请查看当前会话的命令记录。',
  commandUnavailable: '当前会话无法运行探索命令。',
  duplicate: '这个网址已在列表中。已打开原有站点。',
}
const en: Record<string, string> = {
  entry: PRODUCT_ENTRY.en,
  title: PRODUCT_ENTRY.en,
  firstRun: 'Add an ERP site to learn its structure and ask questions in the same conversation.',
  returning: 'Choose a site to return to its conversation and local index.',
  loading: 'Loading sites…',
  retry: 'Retry',
  name: 'Display name',
  nameHint: 'Optional. Defaults to the hostname',
  url: 'URL',
  add: 'Add',
  save: 'Save',
  cancel: 'Cancel',
  edit: 'Edit',
  open: 'Open',
  continue: 'Continue',
  explore: 'Start exploring',
  newChat: 'New chat',
  newChatHint: 'A new chat uses the same site index and may need a fresh sign-in in its browser.',
  approvalPolicy: 'Writes require approval',
  approvalPolicyHint: 'Exploration reads the page structure. Each ERP write requires your approval.',
  setupSite: 'Add a site',
  setupLogin: 'Sign in manually',
  setupExplore: 'Start exploring',
  setupLabel: 'First-time setup',
  browserTools: 'Sign in and explore',
  exploreHint: 'Sign in manually in the ERP browser, take a page snapshot, then continue exploring.',
  browserPending: 'Sending the browser request…',
  explorePending: 'Starting exploration…',
  saving: 'Saving…',
  siteActions: 'Manage site',
  evidenceIndex: 'Site knowledge index',
  evidenceRecord: 'Local knowledge record',
  erpSources: 'View ERP sources read in this reply',
  noPageExcerpts: 'The local records read here had no saved page excerpts.',
  evidenceReview: 'Needs review',
  indexSources: 'Index records ({count})',
  recordSources: 'Saved page excerpts ({count})',
  indexEmpty: 'This lookup returned no index records.',
  recordEmpty: 'No saved page evidence. Verify this information manually.',
  sourcesMore: 'More detail is available in the full result.',
  recordUpdated: 'Record updated',
  sourceReference: 'Page record',
  previewSignInHint: 'The sidebar preview has its own sign-in state. Use Open sign-in browser to sign in.',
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
  exportPack: 'Export share pack',
  importPack: 'Import share pack',
  chooseZip: 'Choose .zip',
  importDrop: 'Drop a .zip here or choose a file.',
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
  firstHint: 'After adding the site, sign in manually in the ERP browser.',
  editHint: 'Changing the display name keeps this site. A different ERP starts another index. Conversations already bound are not moved.',
  removeHint: 'Remove from this list and keep the local index.',
  siteUpdated: 'Site updated.',
  siteRemoved: 'Site removed from the list. Its index is still on this machine.',
  channel: 'Adapt ERP is temporarily unavailable. Try again or check that the plugin is enabled.',
  browser: 'The site conversation is open. The sidebar preview is temporarily unavailable.',
  workspaceUnavailable: 'The site conversation could not be opened. Try again.',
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
interface GuideValue {
  sites: ListedSite[]
  lastOpenedId?: string
  nativeBrowser?: boolean
  pack?: { fileName: string; bytes: string }
  imported?: { warnings: string[] }
}
type ImportFeedback = { siteId: string }
  & ({ kind: 'pending'; fileName: string } | { kind: 'success' | 'error'; text: string })
interface RpcResult { ok: boolean; value?: GuideValue; error?: { message?: string } }

export const inject = ['slots', 'locale', 'remote', 'remote:commands']

const STYLE = `
.erp-assistant{box-sizing:border-box;height:100%;overflow:auto;padding:clamp(12px,3vw,32px);color:var(--dsw-alias-label-primary,inherit);font:inherit}
.erp-assistant .guide{display:grid;gap:16px;max-width:64rem;margin-inline:auto;min-width:0}
.erp-assistant h1{margin:0;font-size:22px;font-weight:600}
.erp-assistant h2{margin:0;font-size:15px;font-weight:600}
.erp-assistant p{margin:0;overflow-wrap:anywhere}
.erp-assistant .lede{margin-top:5px;color:var(--dsw-alias-label-secondary,inherit)}
.erp-assistant label{display:grid;gap:6px;min-width:0;font-size:13px}
.erp-assistant .card{display:grid;gap:12px;min-width:0;padding:clamp(12px,2vw,16px);border:1px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-lg)}
.erp-assistant .setup{display:flex;flex-wrap:wrap;gap:6px 18px;margin:0;padding:0;list-style-position:inside;color:var(--dsw-alias-label-secondary);font-size:13px}
.erp-assistant .setup [aria-current]{color:var(--dsw-alias-label-primary);font-weight:600}
.erp-assistant summary,.erp-browser-dock summary,.erp-evidence summary{cursor:pointer;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}
.erp-assistant summary:focus-visible,.erp-browser-dock summary:focus-visible,.erp-evidence summary:focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:2px}
.erp-assistant details[open] > summary,.erp-browser-dock details[open] > summary{margin-bottom:8px}
.erp-assistant .site-management{min-width:0}
.erp-assistant .site-management .drop{margin-top:8px}
.erp-assistant .card-head,.erp-assistant .guide-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:center}
.erp-assistant .identity{display:flex;flex:1 1 12rem;gap:10px;align-items:flex-start;min-width:0;overflow-wrap:anywhere}
.erp-assistant .identity > div{min-width:0}
.erp-assistant .mark{width:18px;height:18px;flex:none;display:inline-flex;align-items:center;justify-content:center;margin-top:1px}
.erp-assistant .mark img{width:18px;height:18px;object-fit:contain;border-radius:4px;display:block}
.erp-assistant .meta{color:var(--dsw-alias-label-secondary,inherit);font-size:12px;line-height:1.45;overflow-wrap:anywhere}
.erp-assistant .actions{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center}
.erp-assistant .drop{position:relative;display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center;padding:12px;border:1px dashed var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md)}
.erp-assistant .drop.over{border-color:var(--dsw-alias-label-primary,inherit)}
.erp-assistant .drop-copy{display:grid;gap:4px;flex:1 1 14rem;min-width:0}
.erp-assistant input.file-input{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;opacity:0;pointer-events:none}
.erp-assistant .sites{list-style:none;padding:0;margin:0;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}
.erp-assistant .sites > .card{box-sizing:border-box;flex:1 1 19rem}
.erp-assistant .sites > .current{flex-basis:100%}
.erp-assistant .add-card{max-inline-size:40rem}
.erp-assistant .add-card form{display:flex;flex-wrap:wrap;gap:12px;align-items:end}
.erp-assistant .add-card label{flex:1 1 12rem}
.erp-assistant .add-card label:first-child{flex:2 1 15rem}
.erp-assistant .form-actions{flex-basis:100%}
.erp-assistant .error{color:var(--dsw-alias-state-error-primary)}
.erp-browser-dock{display:grid;gap:6px;padding:4px 0;min-width:0;width:calc(100% - 32px);max-width:var(--dsh-chat-content-width);margin-inline:auto;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.45;overflow-wrap:anywhere}
.erp-browser-dock p{margin:0}
.erp-browser-dock .policy{justify-self:start;max-width:100%;white-space:normal}
.erp-browser-dock .preview-hint{margin-top:6px}
.erp-browser-actions{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.erp-evidence{min-width:0;max-width:100%;color:var(--dsw-alias-label-secondary);font-size:13px;overflow-wrap:anywhere}
.erp-evidence summary{display:list-item;padding-block:4px}
.erp-evidence ul,.erp-evidence ol{margin:6px 0;padding-inline-start:1.5em}
.erp-evidence li + li{margin-top:8px}
.erp-evidence p{margin:4px 0}
.erp-evidence > details > .erp-evidence{padding:8px 0;border-top:1px solid var(--dsw-alias-border-l3)}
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
  if (code === 'ERP_WORKSPACE_UNAVAILABLE') return t('workspaceUnavailable')
  if (code === 'ERP_EXPLORE_COMMAND_FAILED') return t('commandFailed')
  if (code === 'ERP_EXPLORE_COMMAND_UNAVAILABLE') return t('commandUnavailable')
  if (code === 'ERP_PASSWORD_REJECTED' || code === 'credentials') return t('password')
  if (code.startsWith('SHARE_PACK_')) return t('packInvalid')
  if (code === 'INVALID_ENTRY_URL' || code === 'INVALID_SITE_URL' || code === 'ERP_URL_REQUIRED' || code === 'url' || code === 'query' || code === 'empty') return t('urlInvalid')
  if (code === 'ERP_BASE_URL_REQUIRED' || code === 'ERP_BASE_URL_MUST_END_IN_SLASH' || code === 'ERP_ENTRY_OUTSIDE_BASE_URL' || code === 'slash') return t('baseRequired')
  if (code === 'ERP_UNKNOWN_SITE' || code === 'ERP_SITE_REJECTED') return t('unknownSite')
  if (code === 'ERP_SESSION_ID' || code === 'ERP_SESSION_BOUND') return t('session')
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

interface SessionFeedback { nativeBrowser?: boolean; note?: string; previewUnavailable?: boolean }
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

const emptySubscribe = () => () => {}

/** Cordis `get` returns `undefined` for a service this fiber did not inject. */
function readService(ctx: ClientCtx, name: string): unknown {
  return ctx.get(name)
}

function canPreviewSite(ctx: ClientCtx): boolean {
  const tabs = readService(ctx, 'sidebarRightTabs') as Context['sidebarRightTabs'] | undefined
  return !tabs || tabs.get('browser') !== undefined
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
  const [site, setSite] = useState<{ nativeBrowser: boolean }>()
  const [pending, setPending] = useState<'browserPending' | 'explorePending'>()
  const [toolsOpen, setToolsOpen] = useState(session.blank)
  const pendingRef = useRef(false)
  const sessions = readService(ctx, 'sessions') as ISessions | undefined
  const sessionList = sessions?.list
  const sessionSummary = useSyncExternalStore(
    sessionList ? listener => sessionList.subscribe(listener) : emptySubscribe,
    () => sessionList?.getSnapshot().byId[sessionId],
  )
  useEffect(() => {
    if (!sessionSummary || sessionSummary.origin === 'subagent') return
    let active = true
    void guideOf(ctx, { op: 'list' }).then((value) => {
      if (active && (value.sites.some(item => item.sessionId === sessionId) || sessionEntry(value.sites, sessionSummary.cwd))) {
        setSite({ nativeBrowser: value.nativeBrowser === true })
      }
    }, () => {})
    return () => { active = false }
  }, [ctx, sessionId, sessionSummary?.cwd, sessionSummary?.origin])
  const nativeBrowser = site?.nativeBrowser ?? state?.nativeBrowser
  if (nativeBrowser === undefined && !state?.note && !state?.previewUnavailable) return null

  async function browserPrompt(key: 'signInPrompt' | 'snapshotPrompt') {
    if (pendingRef.current) return
    const binding = sessions?.binding(sessionId)
    if (!binding) {
      updateFeedback(sessionId, { note: t('session') })
      return
    }
    pendingRef.current = true
    setPending('browserPending')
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
    } finally { pendingRef.current = false; setPending(undefined) }
  }
  async function resume() {
    if (pendingRef.current) return
    pendingRef.current = true
    setPending('explorePending')
    try { await executeExplore(ctx, sessionId, '/explore') }
    catch (cause) { updateFeedback(sessionId, { note: message(t, cause) }) }
    finally { pendingRef.current = false; setPending(undefined) }
  }
  const busy = Boolean(pending) || session.running || session.awaitingFirstTurn
  return <div className="erp-browser-dock">
    {nativeBrowser !== undefined ? <Tag tone="info" className="policy">{t('approvalPolicy')}</Tag> : null}
    {state?.previewUnavailable ? <p role="status">{t('browser')}</p> : null}
    {pending || state?.note ? <p role="status">{pending ? t(pending) : state?.note}</p> : null}
    {nativeBrowser ? <details open={toolsOpen} onToggle={(event) => { setToolsOpen(event.currentTarget.open) }}>
      <summary>{t('browserTools')}</summary>
      <p>{t('exploreHint')}</p>
      <div className="erp-browser-actions">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => { void browserPrompt('signInPrompt') }}>{t('signInBrowser')}</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => { void browserPrompt('snapshotPrompt') }}>{t('takeSnapshot')}</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => { void resume() }}>{t('continueExplore')}</Button>
      </div>
      {!state?.previewUnavailable && canPreviewSite(ctx) ? <p className="preview-hint">{t('previewSignInHint')}</p> : null}
    </details> : null}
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
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [importFeedback, setImportFeedback] = useState<ImportFeedback>()
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [nativeBrowser, setNativeBrowser] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const dragDepth = useRef(0)
  const urlRef = useRef<HTMLInputElement | null>(null)
  function applyGuide(value: GuideValue) {
    setSites(value.sites)
    setLastOpenedId(value.lastOpenedId ?? '')
    if (value.nativeBrowser !== undefined) setNativeBrowser(value.nativeBrowser)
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
    if (loadState !== 'loading') return
    let alive = true
    guideOf(ctx, { op: 'list' }).then((value) => {
      if (!alive) return
      applyGuide(value)
      setLoadState('ready')
    }, (cause: unknown) => {
      if (!alive) return
      setError(message(t, cause))
      setLoadState('error')
    })
    return () => { alive = false }
  }, [ctx, t, loadState])
  useEffect(() => {
    if (adding || editing) urlRef.current?.focus()
  }, [adding, editing])
  function clearMessages() {
    setError('')
    setStatus('')
  }
  async function submit(event: { preventDefault(): void }) {
    event.preventDefault()
    if (busy) return
    clearMessages()
    const issue = entryIssue(url)
    if (issue) { setError(message(t, new Error(issue))); return }
    const bookmark = normalizeBookmark(url)
    if (!editing) {
      const existing = sites.find((site) => {
        try { return normalizeBookmark(site.entryUrl).entryUrl === bookmark.entryUrl }
        catch { return false }
      })
      if (existing) {
        const sessionId = await open(existing)
        if (!sessionId) return
        clearForm()
        updateFeedback(sessionId, { note: t('duplicate') })
        return
      }
    }
    setBusy(true)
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
        setStatus(t('siteUpdated'))
      }
    } catch (cause) { setError(message(t, cause)) }
    finally { setBusy(false) }
  }
  async function open(site: ListedSite, fresh = false, follow?: { prefill?: string; explore?: true }): Promise<SessionId | undefined> {
    setBusy(true)
    clearMessages()
    try {
      const layout = readService(ctx, 'layout') as ILayout | undefined
      const sessions = readService(ctx, 'sessions') as ISessions | undefined
      const uiWorkspace = readService(ctx, 'uiWorkspace') as UiWorkspace | undefined
      const sidebar = readService(ctx, 'sidebarRight') as ErpSidebar | undefined
      const conversation = readService(ctx, 'conversation') as IConversation | undefined
      const hostWorkspaces = workspaces()
      if (!layout || !sessions || !uiWorkspace || !sidebar) throw new Error('ERP_WORKSPACE_UNAVAILABLE')
      let previewUnavailable = false
      const sessionId = await openErpSite({
        layout, sessions, uiWorkspace, sidebar,
        ...(conversation ? { conversation } : {}),
        ...(hostWorkspaces ? { workspaces: hostWorkspaces } : {}),
        bind: async (siteId, sessionId) => { await guideOf(ctx, { op: 'bind', siteId, sessionId }) },
        previewUnavailable: () => { previewUnavailable = true },
      }, site, { fresh, preview: canPreviewSite(ctx),
        ...(follow?.prefill ? { prefill: follow.prefill } : {}) })
      updateFeedback(sessionId, { nativeBrowser, previewUnavailable })
      applyGuide(await guideOf(ctx, { op: 'opened', id: site.id }))
      if (follow?.explore && sidebar.mounted.getSnapshot() === sessionId) {
        try { await executeExplore(ctx, sessionId, '/explore') }
        catch (cause) { updateFeedback(sessionId, { note: message(t, cause) }) }
      }
      return sessionId
    } catch (cause) {
      if (!(cause instanceof Error && cause.message === 'ERP_NAVIGATION_SUPERSEDED')) setError(message(t, cause))
      return undefined
    }
    finally { setBusy(false) }
  }
  async function remove(id: string) {
    setBusy(true)
    clearMessages()
    try {
      applyGuide(await guideOf(ctx, { op: 'remove', id }))
      if (editing === id) clearForm()
      if (importFeedback?.siteId === id) setImportFeedback(undefined)
      setStatus(t('siteRemoved'))
    } catch (cause) { setError(message(t, cause)) }
    finally { setBusy(false) }
  }
  function edit(site: ListedSite) {
    clearMessages()
    setEditing(site.id)
    setName(site.name)
    setUrl(site.entryUrl)
    setAdding(false)
  }
  async function share(site: ListedSite) {
    setBusy(true)
    clearMessages()
    try { applyGuide(await guideOf(ctx, { op: 'export-pack', id: site.id })) }
    catch (cause) { setError(message(t, cause)) }
    finally { setBusy(false) }
  }
  async function importPack(site: ListedSite, file: File) {
    setBusy(true)
    clearMessages()
    setImportFeedback({ siteId: site.id, fileName: file.name, kind: 'pending' })
    try {
      const bytes = await encodeFile(file)
      const value = await guideOf(ctx, { op: 'import-pack', id: site.id, bytes })
      applyGuide(value)
      const warnings = packWarnings(t, value.imported?.warnings ?? [])
      const text = warnings ? `${t('imported')} ${warnings}` : t('imported')
      setImportFeedback({ siteId: site.id, kind: 'success', text })
    } catch (cause) {
      setImportFeedback({ siteId: site.id, kind: 'error', text: message(t, cause) })
    } finally { setBusy(false) }
  }
  const firstRun = loadState === 'ready' && sites.length === 0
  const current = resumeTarget(sites, lastOpenedId)
  const orderedSites = current ? [current, ...sites.filter(site => site.id !== current.id)] : sites
  const formOpen = firstRun || adding || editing !== ''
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
    if (event.dataTransfer) event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
  }
  function acceptDrop(event: FileDrop) {
    event.preventDefault()
    dragDepth.current = 0
    setDragOver(false)
    pickPack(zipFrom(event.dataTransfer?.files), true)
  }
  function pickPack(file: File | undefined, dropped = false) {
    if (busy || !current?.sessionId || (!file && !dropped)) return
    if (!file || !isZip(file)) {
      setImportFeedback({ siteId: current.id, kind: 'error', text: t('packInvalid') })
      return
    }
    void importPack(current, file)
  }
  const importForCurrent = current?.id === importFeedback?.siteId ? importFeedback : undefined
  const page = loadState !== 'ready' ? loadState : firstRun ? 'first-run' : 'returning'
  return <section className="erp-assistant" data-dsh-plugin="@guosheng_047/dsh-erp" data-erp-assistant={page}>
    <div className="guide">
      <header className="guide-head">
        <div>
          <h1>{t('title')}</h1>
          {loadState === 'ready' ? <p className="lede">{firstRun ? t('firstRun') : t('returning')}</p> : null}
        </div>
        {loadState === 'ready' && !formOpen ? <Button type="button" variant="outline" className="add-hit" disabled={busy} onClick={() => {
          clearMessages()
          setAdding(true)
        }}>{t('addSite')}</Button> : null}
      </header>
      {loadState === 'ready' ? <div title={t('approvalPolicyHint')}><Tag tone="info">{t('approvalPolicy')}</Tag></div> : null}
      {loadState === 'loading' ? <p className="meta" role="status"><TextShimmer active>{t('loading')}</TextShimmer></p> : null}
      {error ? <p className="error" role="alert">{error}</p> : null}
      {loadState === 'error' ? <div>
        <Button type="button" variant="outline" onClick={() => {
          clearMessages()
          setLoadState('loading')
        }}>{t('retry')}</Button>
      </div> : null}
      {status ? <p className="meta" role="status">{status}</p> : null}
      {formOpen ? <div className="card add-card">
        {firstRun ? <ol className="setup" aria-label={t('setupLabel')}>
          <li aria-current="step">{t('setupSite')}</li>
          <li>{t('setupLogin')}</li>
          <li>{t('setupExplore')}</li>
        </ol> : <h2>{editing ? t('edit') : t('addSite')}</h2>}
        <form onSubmit={(event) => { void submit(event) }} autoComplete="off">
          <label>{t('url')}<Input ref={urlRef} value={url} onChange={(event) => { setUrl(event.target.value) }} type="url" inputMode="url" required autoComplete="off" disabled={busy} /></label>
          <label>{t('name')}<Input value={name} onChange={(event) => { setName(event.target.value) }} autoComplete="off" placeholder={t('nameHint')} disabled={busy} /></label>
          <div className="actions form-actions">
            <Button type="submit" variant="primary" disabled={busy || !url.trim()}>{busy ? t('saving') : editing ? t('save') : t('add')}</Button>
            {!firstRun ? <Button type="button" disabled={busy} onClick={() => {
              clearForm()
              clearMessages()
            }}>{t('cancel')}</Button> : null}
          </div>
        </form>
        <p className="meta">{editing ? t('editHint') : t('firstHint')}</p>
      </div> : null}
      {orderedSites.length ? <ul className="sites">
        {orderedSites.map((site) => {
          const recent = site.id === current?.id
          const canContinue = recent && Boolean(site.sessionId)
          return <li className={canContinue ? 'card current' : 'card'} key={site.id}>
            <div className="card-head">
              <div className="identity">
                <SiteFavicon entryUrl={site.entryUrl} fallback={<ErpIcon size={18} />} />
                <div><h2>{site.name}</h2><p className="meta">{site.entryUrl}</p></div>
              </div>
              <Button type="button" variant={canContinue ? 'primary' : 'outline'} disabled={busy} onClick={() => { void open(site) }}>
                {canContinue ? t('continue') : t('open')}
              </Button>
            </div>
            {canContinue ? <div className="actions">
              <Button size="sm" type="button" title={t('newChatHint')} disabled={busy} onClick={() => { void open(site, true) }}>{t('newChat')}</Button>
              <Button size="sm" type="button" disabled={busy} onClick={() => { void open(site, false, { explore: true }) }}>{t('explore')}</Button>
            </div> : null}
            <details className="site-management">
              <summary>{t('siteActions')}</summary>
              <div className="actions">
                <Button size="sm" type="button" disabled={busy} onClick={() => { void share(site) }}>{t('exportPack')}</Button>
                <Button size="sm" type="button" disabled={busy} onClick={() => { edit(site) }}>{t('edit')}</Button>
                <Button size="sm" type="button" title={t('removeHint')} disabled={busy} onClick={() => { void remove(site.id) }}>{t('remove')}</Button>
              </div>
              {canContinue ? <div className={dragOver ? 'drop over' : 'drop'} onDragEnter={enterDrag} onDragOver={allowDrag} onDragLeave={leaveDrag} onDrop={acceptDrop}>
                <div className="drop-copy">
                  <strong>{t('importPack')}</strong>
                  <p className="meta">{t('importDrop')}</p>
                  {importForCurrent?.kind === 'pending' ? <p className="meta" role="status">{t('importing')} {importForCurrent.fileName}</p> : null}
                  {importForCurrent?.kind === 'success' ? <p className="meta" role="status">{importForCurrent.text}</p> : null}
                  {importForCurrent?.kind === 'error' ? <p className="error" role="alert">{importForCurrent.text}</p> : null}
                </div>
                <Button type="button" variant="outline" disabled={busy} onClick={() => { fileRef.current?.click() }}>{t('chooseZip')}</Button>
                <input
                  ref={fileRef}
                  className="file-input"
                  type="file"
                  accept=".zip,application/zip"
                  tabIndex={-1}
                  aria-hidden="true"
                  disabled={busy}
                  onChange={(event) => {
                    const input = event.currentTarget
                    const file = input.files?.[0]
                    input.value = ''
                    pickPack(file)
                  }}
                />
              </div> : null}
            </details>
          </li>
        })}
      </ul> : null}
    </div>
  </section>
}

export function apply(ctx: ClientCtx): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }))
  ctx.effect(installStyle)
  ctx.effect(() => {
    const sessions = readService(ctx, 'sessions') as ISessions | undefined
    const sidebar = readService(ctx, 'sidebarRight') as ISidebarRight | undefined
    if (!sessions?.list || !sidebar?.openTab) return
    return watchWorkspaceSessions({
      sessions, sidebar,
      sites: async () => {
        try { return (await guideOf(ctx, { op: 'list' })).sites }
        catch { return undefined }
      },
    })
  })
  const t = ctx.locale.bind(NS)
  const host = ctx as ClientCtx & { inject?(names: string[], plugin: (scope: ClientCtx) => void): void }
  if (host.inject) host.inject(['commandUi'], (scope) => { registerSlash(scope, t) })
  else registerSlash(ctx, t)
  host.inject?.(['uiConversation'], (scope) => {
    const conversation = readService(scope, 'uiConversation') as Context['uiConversation'] | undefined
    if (!conversation) return
    conversation.events.register(evidenceDefinition)
    ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
      name: 'conversation.chat.turnTail', id: 'erp-evidence', locale: NS,
    }, function ErpEvidence(props: { turn: TurnLocation; t?: (key: string) => string }) {
      return <EvidenceTail turn={props.turn} t={props.t ?? t} />
    }))
  })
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
