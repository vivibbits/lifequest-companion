import { readFile, writeFile } from 'node:fs/promises';

const [signaturePath, outputPath = 'latest.json'] = process.argv.slice(2);
if (!signaturePath?.endsWith('.exe.sig')) {
  throw new Error('Pass the signed Windows installer’s .exe.sig path and an optional output path.');
}
const config = new URL('../src-tauri/tauri.conf.json', import.meta.url);
const { version } = JSON.parse(await readFile(config, 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('A stable Companion version is required.');
if (!signaturePath.endsWith('_' + version + '_x64-setup.exe.sig')) {
  throw new Error('The signature filename must match the configured Windows x64 version.');
}
const signature = (await readFile(signaturePath, 'utf8')).trim();
if (!signature) throw new Error('The installer signature is empty.');
const installer = 'LifeQuest-Companion_' + version + '_x64-setup.exe';
const url = 'https://github.com/vivibbits/lifequest-companion/releases/download/v' + version + '/' + installer;
const feed = { version, platforms: { 'windows-x86_64': { url, signature } } };
await writeFile(outputPath, JSON.stringify(feed, null, 2) + '\n', { flag: 'wx' });
console.log('Attach ' + installer + ' and ' + outputPath + ' to release v' + version + '.');
