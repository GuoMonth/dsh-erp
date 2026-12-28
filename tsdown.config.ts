import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { defineConfig, type TsdownPlugin, type UserConfig } from 'tsdown'

interface PackageManifest {
  readonly name: string
  readonly version?: string
  readonly dependencies?: Readonly<Record<string, string>>
  readonly peerDependencies?: Readonly<Record<string, string>>
  readonly optionalDependencies?: Readonly<Record<string, string>>
}

const packageDir = import.meta.dirname
const manifest = JSON.parse(readFileSync(resolve(packageDir, 'package.json'), 'utf8')) as PackageManifest

/**
 * Browser platform modules seeded by the DSH Web ModuleLoader.
 * Mirrors deepseek-harness/packages/client/web/src/platform.ts so external
 * module identities resolve through the loader injected `require`.
 */
const PLATFORM_MODULES: ReadonlySet<string> = new Set([
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
])

function stripClientSuffix(specifier: string): string {
  return specifier.endsWith('/client') ? specifier.slice(0, -'/client'.length) : specifier
}

function isClientExternal(specifier: string): boolean {
  return PLATFORM_MODULES.has(specifier) || PLATFORM_MODULES.has(stripClientSuffix(specifier))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function productionExternals(pkg: PackageManifest): readonly RegExp[] {
  const names = new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
    ...Object.keys(pkg.optionalDependencies ?? {}),
  ])
  return [...names].sort().map(name => new RegExp(`^${escapeRegExp(name)}(/|$)`))
}

const hostExternals = productionExternals(manifest)
const isHostExternal = (specifier: string): boolean =>
  hostExternals.some(pattern => pattern.test(specifier))

function findPackageRoot(filePath: string): { readonly dir: string; readonly name: string; readonly version: string } | undefined {
  if (!existsSync(filePath)) return undefined
  let current = dirname(realpathSync(filePath))
  const ownDir = realpathSync(packageDir)
  while (dirname(current) !== current) {
    if (current === ownDir) return undefined
    const pkgPath = join(current, 'package.json')
    if (existsSync(pkgPath)) {
      const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: unknown; version?: unknown }
      if (typeof parsed.name === 'string' && typeof parsed.version === 'string') {
        return { dir: current, name: parsed.name, version: parsed.version }
      }
    }
    current = dirname(current)
  }
  return undefined
}

/**
 * Emit third-party notices for code bundled into dist/schema-runtime.js
 * so isolated worker processes ship upstream licenses in the npm tarball.
 */
function schemaRuntimeLicensesPlugin(): TsdownPlugin {
  return {
    name: 'dsh-erp-schema-runtime-licenses',
    generateBundle(_options, bundle) {
      const packages = new Map<string, { readonly dir: string; readonly version: string }>()
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue
        for (const moduleId of Object.keys(output.modules)) {
          if (moduleId.startsWith('\0')) continue
          const owner = findPackageRoot(moduleId)
          if (owner !== undefined && !packages.has(owner.name)) {
            packages.set(owner.name, { dir: owner.dir, version: owner.version })
          }
        }
      }
      if (packages.size === 0) {
        throw new Error('tsdown: schema-runtime bundle resolved no third-party license notices')
      }
      const notices = [...packages.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([name, info]) => `${name}@${info.version}\n\n${readFileSync(join(info.dir, 'LICENSE'), 'utf8')}`)
      this.emitFile({
        type: 'asset',
        fileName: 'schema-runtime.LICENSE.txt',
        source: notices.join('\n\n---\n\n'),
      })
    },
  }
}

const nodeEnv = process.env.NODE_ENV ?? 'production'

const hostConfig: UserConfig = {
  name: `${manifest.name}/host`,
  entry: ['src/**/*.ts', '!src/client/**', '!src/schema-runtime.ts'],
  tsconfig: 'tsconfig.host.json',
  outDir: 'dist',
  unbundle: true,
  format: ['esm'],
  platform: 'node',
  target: 'es2024',
  fixedExtension: false,
  dts: false,
  clean: false,
  deps: {
    // Keep worker schema-runtime external in the host pass so only schemaRuntimeConfig emits dist/schema-runtime.js.
    neverBundle: (specifier: string) =>
      isHostExternal(specifier) || /(?:^|\/)schema-runtime(?:\.[jt]s)?$/.test(specifier),
    onlyBundle: false,
  },
}

// DSH resolves peer packages inside its own process; isolated workers need these pure helpers on disk.
const schemaRuntimeConfig: UserConfig = {
  name: `${manifest.name}/schema-runtime`,
  entry: { 'schema-runtime': 'src/schema-runtime.ts' },
  tsconfig: 'tsconfig.host.json',
  outDir: 'dist',
  format: ['esm'],
  platform: 'node',
  target: 'es2024',
  fixedExtension: false,
  dts: false,
  clean: false,
  deps: {
    neverBundle: (specifier: string) => isBuiltin(specifier),
    alwaysBundle: (specifier: string) => !isBuiltin(specifier),
    onlyBundle: false,
  },
  plugins: [schemaRuntimeLicensesPlugin()],
}

// Official DSH browser client plugin closure-factory format (window.__ModuleLoader__.load).
const clientConfig: UserConfig = {
  name: `${manifest.name}/client`,
  entry: { client: 'src/client/index.tsx' },
  tsconfig: 'tsconfig.client.json',
  outDir: 'dist',
  format: 'cjs',
  target: 'es2024',
  dts: false,
  sourcemap: true,
  minify: false,
  clean: false,
  deps: {
    neverBundle: isClientExternal,
    alwaysBundle: (specifier: string) => !isClientExternal(specifier),
    onlyBundle: false,
  },
  inputOptions: {
    platform: 'browser',
    resolve: {
      conditionNames: [
        nodeEnv === 'development' ? 'development' : 'production',
        'browser',
        'import',
        'module',
        'default',
      ],
    },
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify(nodeEnv),
    'import.meta.env.MODE': JSON.stringify(nodeEnv),
    'import.meta.env': JSON.stringify({ MODE: nodeEnv }),
  },
  outputOptions: {
    entryFileNames: 'client.js',
    sourcemapExcludeSources: false,
    banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(manifest.name)}, factory: (require) => {`,
    intro: 'var module = { exports: {} }; var exports = module.exports;',
    footer: 'return module.exports; } });',
  },
}

export default defineConfig([hostConfig, schemaRuntimeConfig, clientConfig])
