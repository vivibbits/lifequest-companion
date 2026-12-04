import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const pubkey = process.env.TAURI_UPDATE_PUBLIC_KEY?.trim();
if (!pubkey || !process.env.TAURI_SIGNING_PRIVATE_KEY) {
  throw new Error('Set TAURI_UPDATE_PUBLIC_KEY and TAURI_SIGNING_PRIVATE_KEY to the matching release keys.');
}
const updateConfig = {
  bundle: { createUpdaterArtifacts: true },
  plugins: {
    updater: {
      pubkey,
      endpoints: ['https://github.com/vivibbits/lifequest-companion/releases/latest/download/latest.json'],
    },
  },
};
const cli = fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url));
const result = spawnSync(process.execPath, [cli, 'build', '--bundles', 'nsis', '--config', JSON.stringify(updateConfig)], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
