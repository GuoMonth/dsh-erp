#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const ci = process.env.CI?.trim().toLowerCase()
if (ci && ci !== '0' && ci !== 'false') process.exit(0)

const disabled = process.env.LEFTHOOK?.trim().toLowerCase()
if (disabled === '0' || disabled === 'false') process.exit(0)

// Consumer tarball installs and non-Git copies have no .git directory or file.
if (!existsSync(join(root, '.git'))) process.exit(0)

const binName = process.platform === 'win32' ? 'lefthook.cmd' : 'lefthook'
const lefthookBin = join(root, 'node_modules', '.bin', binName)
if (!existsSync(lefthookBin)) process.exit(0)

const result = spawnSync(lefthookBin, ['install'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
})

if (result.error) {
  console.error(`Failed to install lefthook hooks: ${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 0)
