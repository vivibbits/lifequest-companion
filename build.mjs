import { cp, mkdir } from 'node:fs/promises';
import { build, context } from 'esbuild';

await mkdir('dist', { recursive: true });
await cp('index.html', 'dist/index.html');

const options = {
  entryPoints: ['src/main.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  outdir: 'dist',
  legalComments: 'linked',
  minify: !process.argv.includes('--serve'),
};

if (process.argv.includes('--serve')) {
  const preview = await context(options);
  await preview.watch();
  const server = await preview.serve({ host: '127.0.0.1', port: 5178, servedir: 'dist' });
  console.log(`LifeQuest Companion preview at http://127.0.0.1:${server.port}`);
} else {
  await build(options);
}
