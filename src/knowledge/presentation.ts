import type { Output } from '../storage/contract.js'

function excerpt(value: string, limit = 240): string {
  const text = value.replace(/\s+/gu, ' ').trim()
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text
}

/** Presentation metadata is persisted by DSH separately from model-facing results. */
export function indexPresentation(value: Output<'indexRead'>) {
  const summary = value.summaries.length === 1 ? value.summaries[0] : undefined
  return {
    kind: 'erp-index-v1',
    title: excerpt(summary?.title ?? '', 100),
    summary: excerpt(summary?.summary ?? ''),
    rows: value.leaves.items.map(item => ({
      title: excerpt(item.name, 100),
      excerpt: excerpt(item.description),
      reference: '',
    })),
    more: value.leaves.hasMore,
    needsReview: false,
    recordedAt: '',
  }
}

export function knowledgePresentation(value: Output<'knowledgeGet'>) {
  const record = value?.record
  return {
    kind: 'erp-record-v1',
    title: excerpt(record?.name ?? '', 100),
    summary: excerpt(record?.description ?? ''),
    rows: (record?.evidence ?? []).slice(0, 10).map(item => ({
      title: '',
      excerpt: excerpt(item.quote),
      reference: item.observationId,
    })),
    more: (record?.evidence.length ?? 0) > 10,
    needsReview: record?.flags.includes('needs-review') === true || Boolean(value?.staleDependencies.length),
    recordedAt: record?.recordedAt ?? '',
  }
}
