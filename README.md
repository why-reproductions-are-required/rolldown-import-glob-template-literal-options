# `import.meta.glob` ignores template-literal `import` and `query` options in build

Minimal reproduction with the unmodified npm releases of `vite@8.4.1` and
`rolldown@1.3.4`.

`import.meta.glob` accepts `import` and `query` options. When an option value is a
template literal without substitutions, such as `` import: `default` ``, Vite's dev
server reads it like the quoted string `'default'`. In a build, Rolldown's
`builtin:vite-import-glob` plugin ignores the option. Dev and build then give
different values for the same call:

- With `` import: `default` ``, the build returns the module namespace object
  instead of the default export. Since Rolldown 1.3.0, module namespace objects
  are not extensible, so code that adds a property to the value throws
  `TypeError: Cannot add property id, object is not extensible`.
- With `` query: `?raw` ``, the build loads the module without the query, so the
  value is the parsed JSON object instead of the file text.

## Run

Requires Node.js 22.12.0 or later and npm. The checked-in `.node-version` selects
Node.js 24.22.3.

```sh
git clone https://github.com/why-reproductions-are-required/rolldown-import-glob-template-literal-options.git
cd rolldown-import-glob-template-literal-options
npm ci
npm run repro
```

[`src/index.js`](src/index.js) calls `import.meta.glob` on
[`src/data/a.json`](src/data/a.json) four times: `import` as a template literal and
as a string, and `query` as a template literal and as a string.
[`repro.mjs`](repro.mjs) loads the module with `ssrLoadModule` from a Vite dev
server, then builds it with `vite build --ssr` (through the JavaScript API) and
imports the output. It needs no config file and no plugins.

## Observed behavior

```text
vite 8.4.1, rolldown 1.3.4, node v24.22.3

`import` option: the value should be the default export of a.json
┌─────────┬─────────┬─────────────────────┬───────────────┬────────────┬───────────────────────────────────────────────────────────────┐
│ (index) │ mode    │ option              │ hasDefaultKey │ extensible │ assignment                                                    │
├─────────┼─────────┼─────────────────────┼───────────────┼────────────┼───────────────────────────────────────────────────────────────┤
│ 0       │ 'dev'   │ 'import: `default`' │ false         │ true       │ 'ok'                                                          │
│ 1       │ 'dev'   │ "import: 'default'" │ false         │ true       │ 'ok'                                                          │
│ 2       │ 'build' │ 'import: `default`' │ true          │ false      │ 'TypeError: Cannot add property id, object is not extensible' │
│ 3       │ 'build' │ "import: 'default'" │ false         │ true       │ 'ok'                                                          │
└─────────┴─────────┴─────────────────────┴───────────────┴────────────┴───────────────────────────────────────────────────────────────┘

`query` option: with ?raw, the value should be the file text (a string)
┌─────────┬─────────┬─────────────────┬──────────┐
│ (index) │ mode    │ option          │ type     │
├─────────┼─────────┼─────────────────┼──────────┤
│ 0       │ 'dev'   │ 'query: `?raw`' │ 'string' │
│ 1       │ 'dev'   │ "query: '?raw'" │ 'string' │
│ 2       │ 'build' │ 'query: `?raw`' │ 'object' │
│ 3       │ 'build' │ "query: '?raw'" │ 'string' │
└─────────┴─────────┴─────────────────┴──────────┘

build ignores a template-literal `import`: true
build ignores a template-literal `query`: true
Reproduced: dev and build give different values for the same import.meta.glob call.
```

The reproduction exits with code 0 when it confirms the bug. A fix should make it
print `Not reproduced` and exit with code 1.

With `vite@8.3.8` (`rolldown@1.2.19`), the build also returns the namespace for
`` import: `default` `` and the object for `` query: `?raw` ``. The only difference is
that the namespace is extensible there, so the assignment does not throw. Rolldown
1.3.0 made namespace objects non-extensible
([rolldown/rolldown#11428](https://github.com/rolldown/rolldown/pull/11428)), which
turns the ignored option into a runtime error.

The GitHub Actions workflow runs the reproduction on Linux, macOS, and Windows.

## Relevant upstream code

In a bundled environment, Vite uses Rolldown's native plugin
([`importMetaGlob.ts`](https://github.com/vitejs/vite/blob/7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4/packages/vite/src/node/plugins/importMetaGlob.ts#L46-L52)).
The dev server uses the JavaScript plugin, which evaluates the options object with
[`evalValue`](https://github.com/vitejs/vite/blob/7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4/packages/vite/src/node/plugins/importMetaGlob.ts#L160),
so it accepts template literals.

In Rolldown's
[`utils.rs`](https://github.com/rolldown/rolldown/blob/82398239e4345212aa2adf488b88c0d4a0556c5e/crates/rolldown_plugin_vite_import_glob/src/utils.rs#L733-L823),
`base` accepts `Expression::TemplateLiteral` when it has no substitutions, but
`import` and `query` match only `Expression::StringLiteral`. Other value types are
skipped without a warning.

The expected behavior is that the build reads a no-substitution template literal
for `import` and `query` like `base`, or reports an error for an option value that
it cannot read.
