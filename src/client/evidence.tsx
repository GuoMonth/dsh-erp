import { Tag } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ConversationNodeDefinition, TurnLocation } from '@deepseek-ai/dsh-client-ui-conversation/client'

function object(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function evidenceRow(value: unknown) {
  const row = object(value)
  if (typeof row?.title !== 'string' || typeof row.excerpt !== 'string' || typeof row.reference !== 'string') return undefined
  return { title: row.title, excerpt: row.excerpt, reference: row.reference }
}

function evidenceMeta(value: unknown) {
  const meta = object(value)
  if ((meta?.kind !== 'erp-index-v1' && meta?.kind !== 'erp-record-v1')
    || typeof meta.title !== 'string' || typeof meta.summary !== 'string' || !Array.isArray(meta.rows)) return undefined
  const rows = meta.rows.map(evidenceRow)
  if (!rows.every(row => row !== undefined)) return undefined
  return { index: meta.kind === 'erp-index-v1', title: meta.title, summary: meta.summary, rows,
    more: meta.more === true, needsReview: meta.needsReview === true,
    timestamp: typeof meta.recordedAt === 'string' ? Date.parse(meta.recordedAt) : NaN }
}

type Evidence = NonNullable<ReturnType<typeof evidenceMeta>>
interface EvidenceTurn { turn: number; reads: readonly Evidence[] }

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ConversationTurnDataMap {
    'erp-evidence': readonly Evidence[]
  }
}

/** Project persisted tool results onto their own completed turn. */
export const evidenceDefinition: ConversationNodeDefinition<EvidenceTurn> = {
  kind: 'erp-evidence',
  match(event) {
    if (event.type === 'turn/start') return { id: String(event.data.turn), role: 'start' }
    if (event.type !== 'tool/result' || !('turn' in event.data)) return null
    const kind = object(event.data.meta)?.kind
    if (kind === 'erp-index-v1' || kind === 'erp-record-v1') return { id: String(event.data.turn), role: 'update' }
    return null
  },
  start(_context, match) {
    if (match.event.type !== 'turn/start') throw new Error('ERP evidence requires a turn start')
    return { turn: match.event.data.turn, reads: [] }
  },
  update({ state }, { event }) {
    if (event.type !== 'tool/result' || !('message' in event.data) || event.data.message.isError) return state
    const evidence = evidenceMeta(event.data.meta)
    return evidence ? { ...state, reads: [...state.reads, evidence] } : state
  },
  buildLocationData({ state }, scope, previous) {
    if (scope !== 'turn' || !state?.reads.length) return null
    if (previous?.kind === 'turn' && previous.key === 'erp-evidence' && previous.value === state.reads) return previous
    return { kind: 'turn', turn: state.turn, key: 'erp-evidence', value: state.reads }
  },
}

function EvidenceRead({ meta, t }: { meta: Evidence; t: (key: string) => string }) {
  const index = meta.index
  const title = t(index ? 'evidenceIndex' : 'evidenceRecord')
  const count = meta.rows.length
  const label = count ? t(index ? 'indexSources' : 'recordSources').replace('{count}', String(count))
    : t(index ? 'indexEmpty' : 'recordEmpty')
  return <div className="erp-evidence">
    <strong>{meta.title || title}</strong>
    {meta.summary ? <p>{meta.summary}</p> : null}
    {meta.needsReview ? <p><Tag tone="warning">{t('evidenceReview')}</Tag></p> : null}
    {Number.isFinite(meta.timestamp) ? <p>
      {t('recordUpdated')} <time dateTime={new Date(meta.timestamp).toISOString()}>
        {new Date(meta.timestamp).toLocaleString(document.documentElement.lang || undefined)}
      </time>
    </p> : null}
    <p>{label}</p>
    {count ? <>
      <ol>
        {meta.rows.map((row, i) => <li key={i}>
          {row.title ? <strong>{row.title}</strong> : null}
          {row.excerpt ? <p>{row.excerpt}</p> : null}
          {row.reference ? <small>{t('sourceReference')} {row.reference}</small> : null}
        </li>)}
      </ol>
      {meta.more ? <p>{t('sourcesMore')}</p> : null}
    </> : null}
  </div>
}

export function EvidenceTail({ turn, t }: { turn: TurnLocation; t: (key: string) => string }) {
  const reads = turn.data.get('erp-evidence')
  if (!reads?.length) return null
  const hasExcerpts = reads.some(read => !read.index && read.rows.length)
  return <div className="erp-evidence">
    {hasExcerpts ? null : <p>{t('noPageExcerpts')}</p>}
    <details>
      <summary>{t('erpSources')}</summary>
      {reads.map((meta, index) => <EvidenceRead key={index} meta={meta} t={t} />)}
    </details>
  </div>
}
