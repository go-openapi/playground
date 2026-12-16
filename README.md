# playground

[![Tests][test-badge]][test-url] [![Front-end tests][fe-test-badge]][fe-test-url] [![npm][npm-badge]][npm-url]
[![Release][release-badge]][release-url] [![GoDoc][godoc-badge]][godoc-url] [![License][license-badge]][license-url]

---

Building blocks for in-browser playgrounds that run a Go command compiled to `wasip1`.

The doc sites of [codescan], [go-yaml] and [go-swagger] each run their library in the reader's browser: a Go
command built with `GOOS=wasip1 GOARCH=wasm` runs in a web worker, and a Svelte 5 app draws its result. This repo
holds the parts they share:

| Part | Where | What it holds |
|---|---|---|
| `@go-openapi/playground/core` | npm | `RunLoop` (send, debounce, rerun a stale result), `TreeSync`, the `BaseEnvelope` type, formatting |
| `@go-openapi/playground/worker` | npm | `serve` for the worker, `ModuleCache`, `runCommand` on the WASI shim, `dir` for preopened files |
| `@go-openapi/playground/svelte` | npm | `WasiSession` (a `RunLoop` in runes), `createTheme`, `mountAll`, `contextPair` |
| `@go-openapi/playground/components` | npm | `Toolbar`, `Editor`, `FileTree`, `Tabs`, `SplitPane`, `StatusBar`, `DiagnosticsDrawer`, `OptionsPanel` and the rest |
| `@go-openapi/playground/components/diff` | npm | `DiffEditor`, apart because it pulls in `@codemirror/merge` |
| `@go-openapi/playground/styles/*.css` | npm | `tokens.css`, `base.css`, `page.css`: the `--pg-*` variables and the `pg-` classes |
| `@go-openapi/playground/vite` | npm | `playgroundConfig` for `vite.config.ts`, and the `playground-pack` command |
| `github.com/go-openapi/playground/envelope` | Go module | `envelope.Base`, `Write`, `Fail`: the Go side of the result |
| `playground` shortcode | release asset | `playground-hugo-vX.Y.Z.tar.gz`: mounts the app on a Hugo page |

Each playground keeps its own `App.svelte`, its worker handler, its envelope, its options and the panes that draw
its result. `web/demo` is a complete example: it runs `demo/cmd/echoplay`, a command that lists its input files.

## Status

First release.

API remains in flux: changes may still occur until the three playgrounds run on it.

## Write a playground

### The Go command

The command reads its input from preopened directories and writes one JSON object on stdout. Embed
`envelope.Base` in that object to get the memory figures and timings the status bar shows:

```cmd
go get github.com/go-openapi/playground/envelope
```

```go
type result struct {
	envelope.Base
	Spec any `json:"spec"`
}

func run() int {
	var env result
	start := time.Now()
	env.Spec = scan("/src")
	env.Since("scan", start)
	env.Runtime = envelope.Measure()

	if err := envelope.Write(os.Stdout, env); err != nil {
		return envelope.Fail(os.Stderr, err)
	}

	return 0
}
```

Report a failure of the user's input inside the envelope and exit 0. Exit non-zero only when no envelope could
be written: the page reads that as a failure of the playground itself.

Name your type something other than `envelope`, which would shadow the package.

To keep `github.com/go-openapi/playground` out of a module you release, give the command a `go.mod` of its own
with a `replace` to the parent module, and add it to your `go.work`. Go checks `internal/` imports by path, so the
nested module may still import the parent's internal packages. Build the `.wasm` from inside that module: with
`GOWORK=off`, `go build ./cmd/mytool` run from the parent does not find the package.

A test that compares your Go envelope with its TypeScript mirror should skip the embedded `envelope.Base`. Declare
the TypeScript type as `BaseEnvelope & { ... }`: the library tests `BaseEnvelope` against the Go package itself.

### The web app

```cmd
npm install @go-openapi/playground svelte @codemirror/state @codemirror/view @codemirror/language @codemirror/commands @lezer/highlight
```

The CodeMirror packages are needed by `Editor` and `DiffEditor` only. Add `@codemirror/merge` for `DiffEditor`.

The worker runs the command. `serve` measures the run and sends the reply:

```ts
// worker.ts
import { dir, failure, serve } from '@go-openapi/playground/worker';
import { isResult, type Request, type Result } from './types.js';

serve<Request, Result>(async (request, ctx) => {
  const src = await ctx.time('mount', () => dir('/src', request.files.map((f): [string, string] => [f.path, f.text])));
  const r = await ctx.exec({ wasm: request.wasm, args: ['mytool', ...request.flags], preopens: [src] });
  const result = r.json(isResult);
  if (!result) {
    throw failure('mytool', r); // the command's stderr, or its exit code
  }

  return result;
});
```

The app holds a `WasiSession`, builds each request from its own state, and draws the session with the
components:

```svelte
<!-- App.svelte -->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { WasiSession, createTheme, type MountProps } from '@go-openapi/playground/svelte';
  import { Booting, StatusBar, Toolbar } from '@go-openapi/playground/components';

  let { wasmUrl }: MountProps = $props();
  let files = $state([{ path: 'main.go', text: 'package main\n' }]);

  const session = new WasiSession<Request, Result>({
    spawn: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
    request: () => ({ wasm: wasmUrl!, files, flags: [] }),
  });
  $effect(() => session.run());
  onDestroy(() => session.dispose());

  const theme = createTheme({ storageKey: 'mytool-theme' });
</script>

<div class="pg-root" data-theme={theme.resolved}>
  <Toolbar brand="mytool" />
  <!-- your panes: Booting until session.settled, then session.result -->
  <StatusBar {session} guest={session.result} program="mytool" />
</div>
```

Call `session.schedule()` on each edit: it runs the command 700 ms after the last one. `createTheme` follows a
Relearn page's light or dark mode; elsewhere the reader picks, and `ThemeToggle` shows the choice.

`main.ts` loads the styles and mounts the app on each matching element:

```ts
import '@go-openapi/playground/styles/tokens.css';
import '@go-openapi/playground/styles/base.css';
import { mountAll } from '@go-openapi/playground/svelte';
import App from './App.svelte';

mountAll(App, { selector: '[data-mytool-playground]' });
```

Import `page.css` too when the app fills a page of its own. On a doc site the shortcode sizes the box.

Lay out each pane of `SplitPane` with the classes `pg-pane` (a column), `pg-pane-head` (a header bar as high as a
tab bar) and `pg-pane-foot` (one faint line under the body). Give `SplitPane` `stackBelow={720}` to stack the
panes when its own width drops under 720 px. Put controls at the right of a `Tabs` bar with its `end` snippet.

Diagnostics have four severities, worst first: `error`, `warning`, `info` (a run's summary) and `hint` (a choice
the program made).

The styles sit in the cascade layers `pg.tokens`, `pg.base` and `pg.page`, and every selector starts at
`.pg-root`. The app keeps its own colours on any site and takes only light or dark from it. To change a colour,
set its `--pg-*` variable in an unlayered rule: it wins without `!important`.

### Build and pack

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { playgroundConfig } from '@go-openapi/playground/vite';

export default defineConfig(playgroundConfig({ port: 5180, plugins: [svelte()] }));
```

`vite build` writes `dist/assets/playground.js` and `dist/assets/playground.css` under fixed names, so the
shortcode can find them. `playground-pack` copies them and the `.wasm` into the doc site's static tree:

```cmd
npx playground-pack --wasm public/mytool.wasm --to ../hugo/static/playground
```

It replaces `assets/` and the `.wasm` in the target and leaves every other file there alone.

## Put it on a Hugo page

Fetch the shortcode from the release in the doc site's CI, and check its hash, as for the Relearn theme:

```yaml
        env:
          PLAYGROUND_VERSION: v0.1.0
          PLAYGROUND_SHA256: <the content of playground-hugo-v0.1.0.tar.gz.sha256>
        run: |
          url="https://github.com/go-openapi/playground/releases/download/${PLAYGROUND_VERSION}/playground-hugo-${PLAYGROUND_VERSION}.tar.gz"
          curl -fsSL --proto '=https' --tlsv1.2 -o playground-hugo.tgz "${url}"
          echo "${PLAYGROUND_SHA256}  playground-hugo.tgz" | sha256sum -c -
          tar -xzf playground-hugo.tgz -C hack/doc-site/hugo   # adds layouts/shortcodes/playground.html
```

Set the site's values once in the Hugo config. Every key is optional:

```yaml
params:
  playground:
    mount: data-mytool-playground   # the attribute your mountAll selects
    wasm: mytool.wasm               # the .wasm file name in the pack
    pack: playground                # the pack's URL path under the site root
    staticRoot: static              # the static tree holding the pack, from the project root
    build: Run <code>npm run dist</code> in <code>hack/doc-site/playground</code>.
    height: 38rem
    scrollOn: '[#&]s='              # a URL fragment that scrolls the page to the playground
```

Then write `{{< playground >}}` on a page. A shortcode argument overrides the site's value:
`{{< playground height="40rem" >}}`. When the pack is missing, the page shows the `build` line instead of an empty
box. The box has Expand and Full screen buttons.

## Work on this repo

```cmd
cd web
npm ci
npx playwright install --only-shell chromium   # once per machine, for the browser tests
npm run check      # svelte-check
npm test           # unit tests, then the demo in headless Chromium
npm run dev        # the demo on http://localhost:5180
```

The tests build `web/demo/public/echoplay.wasm` with Go when it is missing. After a change to
`demo/cmd/echoplay`, rebuild it with `npm run demo:wasm`. The Go side runs with `go test ./...` from the root.

To try a change in a playground before a release, build the package and point the playground at it:

```cmd
cd web && npm run package
cd ../../codescan/hack/doc-site/genspec-wasi && npm install ../../../../playground/web
```

## Cutting a new release

Push a tag `vX.Y.Z`. `tag-release.yml` then:

1. creates the GitHub release with its notes;
2. publishes `@go-openapi/playground@X.Y.Z` to npm, with provenance. The version comes from the tag:
   `web/package.json` stays at `0.0.0` in git. A tag with a `-`, such as `v0.2.0-rc.1`, publishes under the
   `next` dist-tag. A version npm already holds is skipped;
3. attaches `playground-hugo-vX.Y.Z.tar.gz` and its `.sha256` file to the release.

npm accepts the publish from this workflow only: the package trusts `go-openapi/playground`'s `tag-release.yml`,
and the repo holds no npm token.

## Licensing

This library ships under the [SPDX-License-Identifier: Apache-2.0](./LICENSE).

[codescan]: https://github.com/go-openapi/codescan
[go-yaml]: https://github.com/go-openapi/go-yaml
[go-swagger]: https://github.com/go-swagger/go-swagger
[test-badge]: https://github.com/go-openapi/playground/actions/workflows/go-test.yml/badge.svg
[test-url]: https://github.com/go-openapi/playground/actions/workflows/go-test.yml
[fe-test-badge]: https://github.com/go-openapi/playground/actions/workflows/front-end-test.yml/badge.svg
[fe-test-url]: https://github.com/go-openapi/playground/actions/workflows/front-end-test.yml
[npm-badge]: https://img.shields.io/npm/v/@go-openapi/playground
[npm-url]: https://www.npmjs.com/package/@go-openapi/playground
[release-badge]: https://badge.fury.io/gh/go-openapi%2Fplayground.svg
[release-url]: https://badge.fury.io/gh/go-openapi%2Fplayground
[godoc-badge]: https://pkg.go.dev/badge/github.com/go-openapi/playground
[godoc-url]: http://pkg.go.dev/github.com/go-openapi/playground
[license-badge]: http://img.shields.io/badge/license-Apache%20v2-orange.svg
[license-url]: https://github.com/go-openapi/playground/?tab=Apache-2.0-1-ov-file#readme
