import { publint } from 'publint'
import { formatMessage } from 'publint/utils'

/**
 * Browser client bundles (dist/client.js) execute inside the DSH Web
 * ModuleLoader rather than Node ESM loader, so publint CJS-in-ESM format
 * diagnostic for that single browser script is a known false positive
 * (mirroring deepseek-harness/scripts/publint-browser-format.ts).
 * Every other publint diagnostic remains fatal.
 */
function isBrowserClientBundleFalsePositive(message) {
  if (message.code !== 'FILE_INVALID_FORMAT') return false
  const filePath = message.args?.actualFilePath ?? ''
  return /(^|\/)dist\/client\.js$/.test(filePath)
}

const { messages, pkg } = await publint({ pack: 'pnpm', strict: true })
const actionable = messages.filter(message => !isBrowserClientBundleFalsePositive(message))
for (const message of actionable) {
  console.error(formatMessage(message, pkg) ?? message.code)
}
if (actionable.length > 0) {
  process.exitCode = 1
} else {
  console.log(`publint passed for ${pkg.name}@${pkg.version}.`)
}
