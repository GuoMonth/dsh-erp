// Real DSH 0.4.0-rc.1 web UI, no model configured.
// Host command execution is independent of model selection.
import { expect, test } from 'vitest'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { site } from './fixtures/erp-site.mjs'

const repo = fileURLToPath(new URL('..', import.meta.url))
const node = process.execPath
const bin = join(repo, 'node_modules/@deepseek-ai/dsh/lib/bin.js')
const chrome = process.env.PLAYWRIGHT_CHROME ?? chromium.executablePath()
const shots = join(repo, 'artifacts', 'web-ui')

function environment(home) {
  return {
    ...process.env,
    DSH_HOME: home,
    PATH: [join(repo, 'node_modules/.bin'), dirname(node), process.env.PATH].filter(Boolean).join(delimiter),
  }
}

function command(executable, args, { cwd, env, timeout = 120_000 }) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error(`timed out: ${[executable, ...args].join(' ')}\n${out.slice(-2000)}`)) }, timeout)
    child.stdout.on('data', chunk => { out += chunk })
    child.stderr.on('data', chunk => { out += chunk })
    child.on('error', reject)
    child.on('close', code => {
      clearTimeout(timer)
      if (code === 0) resolve(out)
      else reject(new Error(`exit ${code}: ${[executable, ...args].join(' ')}\n${out.slice(-4000)}`))
    })
  })
}

function serve(args, env) {
  const child = spawn(node, args, { cwd: repo, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  child.stdout.on('data', chunk => { out += chunk })
  child.stderr.on('data', chunk => { out += chunk })
  child.output = () => out
  return child
}

function waitFor(child, pattern, timeout) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${pattern}\n${child.output().slice(-3000)}`)), timeout)
    const read = () => {
      const match = child.output().match(pattern)
      if (!match) return
      clearTimeout(timer)
      resolve(match[1] ?? match[0])
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.on('exit', () => { clearTimeout(timer); reject(new Error(`server exited\n${child.output().slice(-3000)}`)) })
    read()
  })
}

async function shot(page, name) {
  mkdirSync(shots, { recursive: true })
  await page.screenshot({ path: join(shots, name), fullPage: true }).catch(() => {})
}

const DISMISS_BUTTON = /^(Continue|继续|Configure later|稍后配置|Close|关闭|Get started|开始设置)$/i

// DSH first-run onboarding mounts sequential blocking modals asynchronously (WelcomeNotice -> DeepSeek/account onboarding).
// Wait for each dialog to finish its RPC transition and unmount its backdrop mask before interacting with the page.
async function dismiss(page, { waitFirstMs = 0, waitNextMs = 0 } = {}) {
  const dialogs = page.locator('[role="dialog"][aria-modal="true"]')
  for (let step = 0; step < 6; step += 1) {
    const modal = dialogs.last()
    const waitMs = step === 0 ? waitFirstMs : waitNextMs
    if (waitMs > 0) {
      const appeared = await modal.waitFor({ state: 'visible', timeout: waitMs }).then(() => true, () => false)
      if (!appeared) break
    } else if (!(await modal.isVisible().catch(() => false))) {
      break
    }
    const label = await modal.getAttribute('aria-label').catch(() => null)
    const button = modal.getByRole('button', { name: DISMISS_BUTTON }).first()
    if (!(await button.isVisible().catch(() => false))) break
    await button.click()
    await page.waitForFunction(
      previousLabel => {
        const openDialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')]
        if (openDialogs.length === 0) return true
        return previousLabel !== null && !openDialogs.some(el => el.getAttribute('aria-label') === previousLabel)
      },
      label,
      { timeout: 15_000 },
    )
  }
  await page.waitForFunction(
    () => document.querySelectorAll('[role="dialog"][aria-modal="true"]').length === 0
      && document.getElementById('root')?.inert !== true,
    { timeout: 5_000 },
  ).catch(() => {})
}

async function openGuide(page) {
  const nav = page.getByRole('button', { name: /^(Adapt ERP|ERP 助手)$/ })
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await dismiss(page)
    try {
      await nav.first().click({ timeout: 2500 })
      break
    } catch (error) {
      if (attempt === 7) throw error
    }
  }
  await page.locator('section.erp-assistant').waitFor({ timeout: 15000 })
}

async function addSite(page, url, name) {
  await openGuide(page)
  const guide = page.locator('section.erp-assistant')
  const add = guide.locator('button.add-hit')
  const urlBox = guide.locator('input[type="url"]')
  await add.or(urlBox).waitFor()
  if (await add.isVisible()) await add.click()
  await urlBox.fill(url)
  const nameBox = guide.locator('form input').nth(1)
  if (name) await nameBox.fill(name)
  else await nameBox.fill('')
  await guide.locator('button[type="submit"]').click()
}

async function composerText(page) {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll('[contenteditable="true"]')]
      .filter(el => el.getBoundingClientRect().width > 40 && el.getBoundingClientRect().height > 8)
      .sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)
    return (nodes[0]?.innerText ?? '').replace(/\u00a0/g, ' ').trim()
  })
}

function nextExploreResult(page) {
  return page.waitForResponse(response => response.request().method() === 'POST'
    && new URL(response.url()).pathname.endsWith('/commands/execute'), { timeout: 15_000 })
}

async function assertPaused(response) {
  assert.equal(response.ok(), true, `command response: ${response.status()}`)
  const body = await response.json()
  assert.match(JSON.stringify(body), /Exploration is paused/)
}

async function hostTabs(page, host) {
  const prefix = host.split('.').slice(0, 3).join('.')
  return page.evaluate(start => {
    const tabs = [...document.querySelectorAll('span[data-sidebar-right-tab]')]
      .filter(el => (el.textContent || '').includes(start))
    const unique = []
    for (const el of tabs) {
      const id = el.getAttribute('data-sidebar-right-tab')
      if (unique.some(item => item.id === id)) continue
      unique.push({ id, text: (el.textContent || '').trim().slice(0, 40) })
    }
    return unique
  }, prefix)
}

async function waitTabs(page, host, count, timeout = 12_000) {
  const start = Date.now()
  let last = []
  while (Date.now() - start < timeout) {
    last = await hostTabs(page, host)
    if (last.length === count) return last
    await page.waitForTimeout(250)
  }
  return last
}

test.for([
  { profile: 'Web with sidebar Browser', preview: true },
  { profile: 'default Web', preview: false },
])('$profile opens ERP sessions and shows browser and exploration feedback', { timeout: 240_000 }, async ({ profile, preview }, t) => {
  const home = mkdtempSync(join(tmpdir(), 'dsh-erp-web-'))
  const fixture = await site()
  const children = []
  let browser
  t.onTestFinished(async () => {
    await browser?.close().catch(() => {})
    for (const child of children) {
      try { process.kill(-child.pid, 'SIGTERM') } catch { try { child.kill('SIGTERM') } catch { /* already gone */ } }
    }
    await fixture.close()
    rmSync(home, { recursive: true, force: true })
  })
  const env = environment(home)
  await command('npm', ['pack', '--pack-destination', home, '--ignore-scripts'], { cwd: repo, env })
  const tarball = readdirSync(home).find(name => name.endsWith('.tgz'))
  assert.ok(tarball, 'npm pack produced a tarball')
  await command(node, [bin, 'plugin', '--profile', 'web', 'add', join(home, tarball)], { cwd: repo, env, timeout: 180_000 })
  // The shipped web profile leaves the sidebar Browser disabled. The official opt-in is this profile patch.
  const browserPatch = join(home, 'browser.patch.yml')
  writeFileSync(browserPatch, '- id: ui-sidebar-browser\n  disabled: false\n')
  const web = serve([bin, '--profile', 'web', ...(preview ? ['--patch', browserPatch] : []), '--no-open', '--port', '0', '--host', '127.0.0.1'], env)
  children.push(web)
  const url = await waitFor(web, /dsh web: (http:\/\/\S+)/, 90_000)
  assert.match(url, /token=/)

  browser = await chromium.launch({
    headless: true,
    executablePath: chrome,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'en-US' })
  const pageErrors = []
  page.on('pageerror', error => { pageErrors.push(String(error)) })
  const fail = async message => {
    await shot(page, 'web-failure.png')
    const text = await page.locator('body').innerText().catch(() => '')
    throw new Error(`${message}\nmodel-less page:\n${text.slice(0, 1800)}\npageerrors: ${pageErrors.slice(0, 4).join(' | ')}`)
  }
  const guide = page.locator('section.erp-assistant')
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.getByText(/Adapt ERP|ERP 助手/).first().waitFor({ timeout: 30_000 })
    await dismiss(page, { waitFirstMs: 5_000, waitNextMs: 3_000 })
    const suite = `${fixture.origin}/suite/`
    const office = `${fixture.origin}/office/`
    if (!preview) {
      const endpoint = '**/api/erp-assistant'
      await page.route(endpoint, route => route.abort(), { times: 1 })
      await openGuide(page)
      await guide.getByRole('alert').waitFor()
      assert.equal(await guide.locator('form').count(), 0)
      await dismiss(page)
      await guide.getByRole('button', { name: /^(Retry|重试)$/ }).click()
    }
    await openGuide(page)
    await guide.getByRole('list', { name: /First-time setup|首次设置/ }).waitFor()
    await guide.getByText(/Writes require approval|写入需逐次审批/).waitFor()
    if (preview) await shot(page, 'web-first-run.png')
    await addSite(page, suite, 'Suite Local')
    await page.getByText('Suite Local').first().waitFor({ timeout: 20_000 })
    const dock = page.locator('.erp-browser-dock')
    await dock.getByText(/Writes require approval|写入需逐次审批/).waitFor()
    await dock.getByRole('button', { name: /^(Open sign-in browser|打开登录浏览器)$/ }).click()
    await dock.getByRole('status').filter({ hasText: /Select a model|选择模型/ }).waitFor()
    assert.equal(await composerText(page), '')
    const tabCount = preview ? 1 : 0
    const before = await waitTabs(page, '127.0.0.1', tabCount)
    assert.equal(before.length, tabCount, profile)

    const firstResult = nextExploreResult(page)
    const composer = page.locator('[contenteditable="true"]').first()
    await composer.fill('/探索')
    await composer.press('Enter')
    await assertPaused(await firstResult)

    const draft = 'Keep this ERP draft'
    await page.locator('[contenteditable="true"]').first().fill(draft)
    await expect.poll(() => composerText(page)).toBe(draft)
    await openGuide(page)
    const buttonResult = nextExploreResult(page)
    await page.locator('section.erp-assistant').getByRole('button', { name: /^(Start exploring|一键探索)$/ }).click()
    await assertPaused(await buttonResult)
    await dock.getByRole('status').filter({ hasText: /Exploration is paused|探索已暂停/ }).waitFor()
    assert.equal(await dock.getByText(/The sidebar preview has its own sign-in state|右栏预览的登录状态独立/).count(), preview ? 1 : 0)
    const resumeResult = nextExploreResult(page)
    await dock.getByRole('button', { name: /^(Continue exploring|继续探索)$/ }).click()
    await assertPaused(await resumeResult)
    await expect.poll(() => composerText(page)).toBe(draft)
    await shot(page, 'web-explore.png')
    const afterExplore = await waitTabs(page, '127.0.0.1', tabCount)
    assert.equal(afterExplore.length, tabCount, profile)

    await openGuide(page)
    await page.locator('section.erp-assistant').getByRole('button', { name: /^(Continue|继续)$/ }).click()
    await expect.poll(() => composerText(page)).toBe(draft)
    const afterOpen = await waitTabs(page, '127.0.0.1', tabCount)
    assert.equal(afterOpen.length, tabCount, profile)
    await shot(page, 'web-tabs.png')

    await addSite(page, office, 'Office Local')
    await page.getByText('Office Local').first().waitFor({ timeout: 20_000 })
    await openGuide(page)
    await addSite(page, office, '')
    const duplicate = dock.getByRole('status').filter({ hasText: /already listed|已经在列表里/ })
    try { await duplicate.waitFor({ timeout: 12_000 }) }
    catch { await fail('duplicate entry URL did not show the note on the opened site') }
    await page.getByText('Office Local').first().waitFor({ timeout: 10_000 })
    await openGuide(page)
    const cards = guide.locator('ul.sites > li.card h2')
    await cards.filter({ hasText: /^Suite Local$/ }).waitFor()
    assert.deepEqual(await cards.allInnerTexts(), ['Office Local', 'Suite Local'])
    const officeCard = guide.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Office Local', exact: true }) })
    await officeCard.getByRole('button', { name: /^(Continue|继续)$/ }).waitFor()

    if (preview) {
      await shot(page, 'web-guide-desktop.png')
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.emulateMedia({ colorScheme: 'dark' })
      await expect.poll(() => page.locator('body').getAttribute('data-ds-dark-theme')).not.toBeNull()
      await page.setViewportSize({ width: 320, height: 900 })
      await page.mouse.move(310, 890)
      await expect.poll(() => guide.evaluate(el => el.clientWidth)).toBeGreaterThan(240)
      await expect.poll(() => guide.evaluate(el => Array.from(el.querySelectorAll('.guide,.sites,.card,.drop,.form-actions'))
        .filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.className))).toEqual([])
      const manage = officeCard.locator('summary').filter({ hasText: /Manage site|站点管理/ })
      await manage.focus()
      await manage.press('Enter')
      await expect.poll(() => guide.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      await officeCard.getByRole('button', { name: /^(Choose \.zip|选择 \.zip 文件)$/ }).click({ trial: true })
      await shot(page, 'web-guide-narrow.png')
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        officeCard.getByRole('button', { name: /^(Export share pack|导出分享包)$/ }).click(),
      ])
      await officeCard.locator('input[type=file]').setInputFiles({
        name: 'erp-test.zip',
        mimeType: 'application/zip',
        buffer: readFileSync(await download.path()),
      })
      await officeCard.getByRole('status').filter({ hasText: /Share pack imported|已导入分享包/ }).waitFor()
      assert.equal(await guide.getByRole('status').count(), 1)
      const add = guide.getByRole('button', { name: /^(Add a site|添加站点)$/ })
      await add.click()
      await expect.poll(() => guide.locator('input[type=url]').evaluate(el => el === document.activeElement)).toBe(true)
      await expect.poll(() => guide.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      await shot(page, 'web-guide-narrow-form.png')
      await guide.getByRole('button', { name: /^(Cancel|取消)$/ }).click()
      await page.setViewportSize({ width: 1440, height: 900 })
      const suiteCard = guide.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Suite Local', exact: true }) })
      await suiteCard.getByRole('button', { name: /^(Open|打开)$/ }).click()
      await expect.poll(() => composerText(page)).toBe(draft)
      await openGuide(page)
      await suiteCard.getByRole('button', { name: /^(Continue|继续)$/ }).waitFor()
      assert.equal(await guide.getByText(/Share pack imported|已导入分享包/).count(), 0)
    }
    assert.equal(pageErrors.filter(error => !/favicon/i.test(error)).length, 0, pageErrors.join('\n'))
  } catch (error) {
    if (!String(error?.message ?? error).includes('model-less page')) await shot(page, 'web-failure.png')
    throw error
  }
})
