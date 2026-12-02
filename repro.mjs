import { rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, createServer, version as viteVersion } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = fileURLToPath(new URL('dist/', import.meta.url));
const requireFromVite = createRequire(import.meta.resolve('vite'));
const rolldownVersion = requireFromVite('rolldown/package.json').version;
const shared = { root, configFile: false, logLevel: 'silent' };

console.log(`vite ${viteVersion}, rolldown ${rolldownVersion}, node ${process.version}`);

// Dev: Vite's JavaScript import-glob plugin transforms the module.
const server = await createServer({
  ...shared,
  appType: 'custom',
  server: { middlewareMode: true, ws: false },
});
const dev = (await server.ssrLoadModule('/src/index.js')).check();
await server.close();

// Build: Rolldown's builtin:vite-import-glob plugin transforms the module.
await rm(outDir, { recursive: true, force: true });
await build({ ...shared, build: { ssr: 'src/index.js', outDir } });
const built = (await import(pathToFileURL(`${outDir}index.js`).href)).check();

function table(group) {
  const rows = [];
  for (const [mode, results] of [
    ['dev', dev],
    ['build', built],
  ]) {
    for (const [option, result] of Object.entries(results[group])) {
      rows.push({ mode, option, ...result });
    }
  }
  console.table(rows);
}

console.log('\n`import` option: the value should be the default export of a.json');
table('import');
console.log('\n`query` option: with ?raw, the value should be the file text (a string)');
table('query');

const importIgnored =
  !dev.import['import: `default`'].hasDefaultKey &&
  !built.import["import: 'default'"].hasDefaultKey &&
  built.import['import: `default`'].hasDefaultKey;
const queryIgnored =
  dev.query['query: `?raw`'].type === 'string' &&
  built.query["query: '?raw'"].type === 'string' &&
  built.query['query: `?raw`'].type !== 'string';

console.log(`\nbuild ignores a template-literal \`import\`: ${importIgnored}`);
console.log(`build ignores a template-literal \`query\`: ${queryIgnored}`);

if (importIgnored && queryIgnored) {
  console.log('Reproduced: dev and build give different values for the same import.meta.glob call.');
  process.exit(0);
}
console.log('Not reproduced: the build reads both options in both forms.');
process.exit(1);
