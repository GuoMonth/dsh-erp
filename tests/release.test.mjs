import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { releaseIdentity, checkRegistry, registryTarballIsReady } from '../scripts/release.mjs'

const source = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const pkg = { ...source, version: '1.2.3-alpha.1', publishConfig: { ...source.publishConfig, tag: 'latest' } }

test('release accepts latest and refuses wrong branch, package, version and unknown tag', () => {
  const identity = releaseIdentity(pkg, pkg.version, 'refs/heads/main')
  assert.equal(identity.npmTag, 'latest')
  assert.equal(identity.prerelease, true)
  assert.throws(() => releaseIdentity(pkg, pkg.version, 'refs/heads/feature'))
  assert.throws(() => releaseIdentity(pkg, '9.9.9', 'refs/heads/main'))
  assert.throws(() => releaseIdentity({ ...pkg, name: 'dsh-erp' }, pkg.version, 'refs/heads/main'))
  assert.throws(() => releaseIdentity({ ...pkg, publishConfig: { ...pkg.publishConfig, tag: 'alpha' } }, pkg.version, 'refs/heads/main'))
})

test('supported release stages retain GitHub prerelease status and can publish to latest', () => {
  for (const version of ['1.2.3-alpha.10', '1.2.3-beta.2', '1.2.3-rc.1', '1.2.3']) {
    const identity = releaseIdentity({ ...pkg, version }, version, 'refs/heads/main')
    assert.equal(identity.npmTag, 'latest')
    assert.equal(identity.prerelease, version.includes('-'))
  }
})

test('next is opt-in for prereleases and has its own rollback and retry checks', () => {
  const preview = { ...pkg, version: '1.2.3-rc.2', publishConfig: { ...pkg.publishConfig, tag: 'next' } }
  const identity = releaseIdentity(preview, preview.version, 'refs/heads/main')
  assert.deepEqual(identity, { version: preview.version, npmTag: 'next', tag: 'v1.2.3-rc.2', prerelease: true })
  assert.throws(() => releaseIdentity({ ...preview, version: '1.2.3' }, '1.2.3', 'refs/heads/main'), /next for an explicit prerelease/)
  const integrity = 'sha512-example'
  const tags = { latest: '1.2.3', next: '1.2.3-rc.1' }
  assert.equal(checkRegistry({ versions: {}, 'dist-tags': tags }, identity, integrity).publishNeeded, true)
  assert.throws(() => checkRegistry({ versions: {}, 'dist-tags': { ...tags, next: '1.2.3-rc.3' } }, identity, integrity), /move next backwards/)
  const versions = { [preview.version]: { dist: { integrity } } }
  assert.throws(() => checkRegistry({ versions, 'dist-tags': tags }, identity, integrity), /current dist-tag/)
  const published = { versions, 'dist-tags': { ...tags, next: preview.version } }
  assert.equal(checkRegistry(published, identity, integrity).publishNeeded, false)
  assert.throws(() => checkRegistry(published, identity, 'sha512-other'), /different bytes/)
})

test('release distinguishes missing package, new version and exact retry; refuses different bytes or tag rollback', () => {
  const identity = releaseIdentity(pkg, pkg.version, 'refs/heads/main')
  assert.deepEqual(checkRegistry(null, identity, 'sha512-example'), { publishNeeded: true, packageExists: false })
  assert.deepEqual(checkRegistry({ versions: {} }, identity, 'sha512-example'), { publishNeeded: true, packageExists: true })
  const metadata = { versions: { [pkg.version]: { dist: { integrity: 'sha512-example' } } }, 'dist-tags': { latest: pkg.version } }
  assert.deepEqual(checkRegistry(metadata, identity, 'sha512-example'), { publishNeeded: false, packageExists: true })
  assert.throws(() => checkRegistry(metadata, identity, 'sha512-different'))
  assert.throws(() => checkRegistry({ ...metadata, 'dist-tags': { latest: '9.0.0-alpha.1' } }, identity, 'sha512-example'))
  assert.throws(() => checkRegistry({ ...metadata, 'dist-tags': { alpha: pkg.version } }, identity, 'sha512-example'), /current dist-tag/)
})

test('new publications cannot roll latest backwards; version components and preview stages compare numerically', () => {
  for (const [latest, next, allowed] of [
    ['0.1.0-alpha.6', '0.1.0-alpha.7', true],
    ['1.2.3-alpha.9', '1.2.3-alpha.10', true],
    ['1.2.3-alpha.10', '1.2.3-alpha.9', false],
    ['1.2.3-alpha.10', '1.2.3-beta.1', true],
    ['1.2.3-beta.1', '1.2.3-rc.1', true],
    ['1.2.3-rc.1', '1.2.3', true],
    ['1.2.3', '1.2.3-rc.2', false],
    ['1.2.3', '1.2.4-alpha.1', true],
    ['1.9.9', '1.10.0-alpha.1', true],
    ['2.0.0', '1.99.99', false],
  ]) {
    const identity = releaseIdentity({ ...pkg, version: next }, next, 'refs/heads/main')
    const check = () => checkRegistry({ versions: {}, 'dist-tags': { latest } }, identity, 'sha512-example')
    if (allowed) assert.equal(check().publishNeeded, true, `${latest} -> ${next}`)
    else assert.throws(check, /backwards/, `${latest} -> ${next}`)
  }
})

test('registry verification waits for the tarball after metadata appears and rejects different bytes', async () => {
  const version = '0.1.7'
  const bytes = Buffer.from('published package')
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`
  const tarball = 'https://registry.npmjs.org/@guosheng_047/dsh-erp/-/dsh-erp-0.1.7.tgz'
  const state = { ...releaseIdentity({ ...pkg, version }, version, 'refs/heads/main'), integrity }
  const metadata = { versions: { [version]: { dist: { integrity, tarball } } }, 'dist-tags': { latest: version } }
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(bytes))
    .mockResolvedValueOnce(new Response('different package'))
  vi.stubGlobal('fetch', fetch)
  try {
    assert.equal(await registryTarballIsReady(null, state), false)
    assert.equal(fetch.mock.calls.length, 0)
    assert.equal(await registryTarballIsReady(metadata, state), false)
    assert.equal(await registryTarballIsReady(metadata, state), true)
    await assert.rejects(registryTarballIsReady(metadata, state), /Downloaded registry bytes mismatch/)
  } finally {
    vi.unstubAllGlobals()
  }
})
