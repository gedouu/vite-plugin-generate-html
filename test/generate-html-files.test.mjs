import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import generateHtmlFiles from "../dist/index.js";

/** @typedef {import("rollup").OutputBundle} OutputBundle */
/** @typedef {import("rollup").OutputChunk} OutputChunk */
/** @typedef {import("rollup").Plugin} Plugin */

/**
 * @typedef {OutputChunk & {
 *   viteMetadata: {
 *     importedCss: Set<string>;
 *   };
 * }} ViteChunkData
 */

/**
 * @param {{ name: string; fileName: string; cssFiles?: string[] }} options
 * @returns {ViteChunkData}
 */
function createEntryChunk({ name, fileName, cssFiles = [] }) {
  return /** @type {ViteChunkData} */ ({
    type: "chunk",
    isEntry: true,
    name,
    fileName,
    viteMetadata: {
      importedCss: new Set(cssFiles),
    },
  });
}

/**
 * @param {Plugin} plugin
 * @param {OutputBundle} bundle
 */
async function generateBundle(plugin, bundle) {
  if (typeof plugin.generateBundle !== "function") {
    throw new TypeError("Expected plugin.generateBundle to be a function.");
  }

  await plugin.generateBundle.call(
    // The plugin does not use the Rollup context in these tests.
    /** @type {import("rollup").PluginContext} */ ({}),
    /** @type {import("rollup").NormalizedOutputOptions} */ ({}),
    bundle,
    true,
  );
}

test("writes default script and link tags", async () => {
  const tempDir = await mkdtemp(join(tmpdir(), "vgh-default-"));
  const jsEntryFile = join(tempDir, "scripts.html");
  const cssEntryFile = join(tempDir, "styles.html");

  try {
    const plugin = generateHtmlFiles({
      publicDir: "/assets/",
      jsEntryFile,
      cssEntryFile,
    });

    await generateBundle(plugin, {
      main: createEntryChunk({
        name: "main",
        fileName: "main.abc123.js",
        cssFiles: ["main.abc123.css"],
      }),
    });

    const scriptHtml = await readFile(jsEntryFile, "utf8");
    const cssHtml = await readFile(cssEntryFile, "utf8");

    assert.equal(
      scriptHtml,
      '<script type="module" src="/assets/main.abc123.js"></script>',
    );
    assert.equal(
      cssHtml,
      '<link href="/assets/main.abc123.css" rel="stylesheet" media="all" />',
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("writes tags with custom attributes from output config", async () => {
  const tempDir = await mkdtemp(join(tmpdir(), "vgh-custom-"));
  const jsEntryFile = join(tempDir, "scripts.html");
  const cssEntryFile = join(tempDir, "styles.html");

  try {
    const plugin = generateHtmlFiles({
      publicDir: "/dist/",
      jsEntryFile,
      cssEntryFile,
      output: [
        {
          app: {
            attrs: ['type="module"', "defer", 'data-test="yes"'],
            linkAttrs: ['rel="preload"', 'as="style"'],
          },
        },
      ],
    });

    await generateBundle(plugin, {
      app: createEntryChunk({
        name: "app",
        fileName: "app.hash.js",
        cssFiles: ["app.hash.css"],
      }),
    });

    const scriptHtml = await readFile(jsEntryFile, "utf8");
    const cssHtml = await readFile(cssEntryFile, "utf8");

    assert.equal(
      scriptHtml,
      '<script type="module" defer data-test="yes" src="/dist/app.hash.js"></script>',
    );
    assert.equal(
      cssHtml,
      '<link href="/dist/app.hash.css" rel="preload" as="style" />',
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test("throws a config error when jsEntryFile is missing", () => {
  assert.throws(
    () =>
      generateHtmlFiles(
        /** @type {any} */ ({
          cssEntryFile: "styles.html",
        }),
      ),
    /Configuration error: 'jsEntryFile' is required\./,
  );
});

test("filters generated output using chunks option", async () => {
  const tempDir = await mkdtemp(join(tmpdir(), "vgh-chunks-"));
  const jsEntryFile = join(tempDir, "scripts.html");
  const cssEntryFile = join(tempDir, "styles.html");

  try {
    const plugin = generateHtmlFiles({
      publicDir: "/dist/",
      jsEntryFile,
      cssEntryFile,
      chunks: ["app"],
    });

    await generateBundle(plugin, {
      app: createEntryChunk({
        name: "app",
        fileName: "app.hash.js",
        cssFiles: ["app.hash.css"],
      }),
      admin: createEntryChunk({
        name: "admin",
        fileName: "admin.hash.js",
        cssFiles: ["admin.hash.css"],
      }),
    });

    const scriptHtml = await readFile(jsEntryFile, "utf8");
    const cssHtml = await readFile(cssEntryFile, "utf8");

    assert.equal(
      scriptHtml,
      '<script type="module" src="/dist/app.hash.js"></script>',
    );
    assert.equal(
      cssHtml,
      '<link href="/dist/app.hash.css" rel="stylesheet" media="all" />',
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});
