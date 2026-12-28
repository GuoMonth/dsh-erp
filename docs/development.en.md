# Development

[简体中文](development.md) · [Guides](index.md)

Use the Node and pnpm versions in [.node-version](https://github.com/GuoMonth/dsh-erp/blob/main/.node-version) (synced with [.nvmrc](https://github.com/GuoMonth/dsh-erp/blob/main/.nvmrc)) and [package.json](../package.json). DSH dependencies, `engines.dsh`, and `DSH_TARGET` pin the same upstream RC; keep `pnpm-lock.yaml` and both languages in step when changing it.

## Checks

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium --no-shell
pnpm run verify
pnpm pack
```

`verify` runs documentation checks, Oxlint formatting (`fmt:check`), type-aware Oxlint (`lint`), separate TypeScript 7.1.2 checks for the host and client, single-root `tsdown@0.23.13` host and client bundling, `publint` package export hygiene, Vitest, and artifact smoke. Use `pnpm run test:fast` for fast non-Chromium unit tests (also used by GitHub Actions PR CI and the `lefthook` `pre-push` hook), or `pnpm test -- tests/<name>.test.mjs` to select a suite. [Repository conventions](https://github.com/GuoMonth/dsh-erp/blob/main/AGENTS.md) cover TypeScript and tests. Tests cover the desktop client bundle, the ERP 助手 entry, resume and bookmark validation, index presentation, and separate indexes when two sites are switched. Smoke installs a tarball outside the repository and exercises real DSH, Chromium, IPC, approvals and local knowledge with a deterministic model. It does not call a live model or ERP. The build cleans `dist`; packages exclude fixtures and private user data.

For browser changes, run the affected headful tests:

```sh
ERP_TEST_HEADFUL=1 xvfb-run -a pnpm test -- tests/browser.test.mjs tests/read-navigation.test.mjs tests/scm-learning.test.mjs
```

The SCM fixture is a frozen regression baseline, not production integration. For native desktop changes, the opt-in test controls an isolated fixture window:

```sh
ERP_CUA_DESKTOP_E2E=1 xvfb-run -a -s '-screen 0 1920x1080x24' pnpm test -- tests/computer-desktop.integration.mjs
```

Documentation-only changes run `pnpm run docs:check`. Live-model vision, user macOS and current real-ERP business acceptance are outside `pnpm run verify`.

## Local package

Pack the checkout with `pnpm pack`. Use a unique tarball path and verify the installed bytes; pnpm may cache a reused path. Install into an isolated DSH profile:

```sh
npm exec --yes --package=@deepseek-ai/dsh@0.4.0-rc.1 --package=pnpm@11.28.5 -- dsh plugin --profile web add /absolute/path/guosheng_047-dsh-erp-0.1.8.tgz
```

`erp_runtime_status` and `erp_storage_status` report local process and storage health. `erp_model_probe` calls an existing model route and does not approve later business operations. After local validation, publish with the manual [Release Action](npm-publishing.en.md).
