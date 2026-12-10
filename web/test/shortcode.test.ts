// Builds a small Hugo site around hugo/layouts/shortcodes/playground.html and checks the HTML it
// writes. Skipped when hugo is not installed.

import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const shortcode = fileURLToPath(new URL('../../hugo/layouts/shortcodes/playground.html', import.meta.url));

function hasHugo(): boolean {
  try {
    execFileSync('hugo', ['version'], { stdio: 'ignore' });

    return true;
  } catch {
    return false;
  }
}

const config = `
baseURL: https://example.org/docs/
title: test
disableKinds: [rss, sitemap, taxonomy, term]
params:
  playground:
    mount: data-echoplay
    wasm: echoplay.wasm
    pack: play
    staticRoot: static
    build: Run <code>make pack</code>.
    noscript: echoplay needs JavaScript.
    scrollOn: '[#&]s='
`;

const pages: Record<string, string> = {
  'site.md': '{{< playground >}}',
  'override.md': '{{< playground height="25rem" mount="data-other" wasm="other.wasm" >}}',
  'missing.md': '{{< playground pack="nope" >}}',
  'two.md': 'one\n\n{{< playground >}}\n\ntwo\n\n{{< playground >}}',
};

describe.skipIf(!hasHugo())('the playground shortcode', () => {
  let root: string;
  const html = (page: string) => readFile(join(root, 'public', page, 'index.html'), 'utf8');

  async function write(path: string, text: string) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'pg-hugo-'));
    await write('hugo.yaml', config);
    await write('layouts/_default/single.html', '<main>{{ .Content }}</main>');
    await write('layouts/_default/list.html', '<main>{{ .Content }}</main>');
    await write('static/play/assets/playground.js', '');
    await mkdir(join(root, 'layouts/shortcodes'), { recursive: true });
    await copyFile(shortcode, join(root, 'layouts/shortcodes/playground.html'));
    for (const [name, body] of Object.entries(pages)) {
      await write(`content/${name}`, `---\ntitle: ${name}\n---\n${body}\n`);
    }

    execFileSync('hugo', ['--quiet', '--source', root], { stdio: 'pipe' });
  }, 60_000);

  afterAll(() => rm(root, { recursive: true, force: true }));

  it('takes its settings from params.playground, under the base path', async () => {
    const page = await html('site');

    expect(page).toContain('<div class="pg-mount" data-echoplay data-wasm="/docs/play/echoplay.wasm"></div>');
    expect(page).toContain('<link rel="stylesheet" href="/docs/play/assets/playground.css">');
    expect(page).toContain('<script type="module" src="/docs/play/assets/playground.js"></script>');
    expect(page).toContain('style="--pg-height: 38rem"');
    expect(page).toContain('const scrollOn = "[#\\u0026]s=";');
    expect(page).toContain('<div class="pg-missing">echoplay needs JavaScript.</div>');
  });

  it('lets the shortcode override a site setting', async () => {
    const page = await html('override');

    expect(page).toContain('<div class="pg-mount" data-other data-wasm="/docs/play/other.wasm"></div>');
    expect(page).toContain('style="--pg-height: 25rem"');
  });

  it('prints the build line when the pack is missing', async () => {
    const page = await html('missing');

    expect(page).toContain('The playground has not been built.');
    expect(page).toContain('Run <code>make pack</code>.');
    expect(page).not.toContain('pg-mount');
    expect(page).not.toContain('playground.js');
  });

  it('writes the assets with each box of a page', async () => {
    const page = await html('two');

    expect(page.match(/class="pg-mount"/g)).toHaveLength(2);
    expect(page.match(/assets\/playground\.js"/g)).toHaveLength(2);
    expect(page.match(/document\.readyState/g)).toHaveLength(2);
  });
});
