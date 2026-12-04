import { invoke, isTauri } from '@tauri-apps/api/core';
import { importLocalPacks, readLocalPacks, removeLocalPack, saveLocalPack, type LocalPack } from './library';
import { createLoadout, readLoadout } from './loadout';
import { loadCreatorAsset, type CreatorAsset, type PackKind } from './packs';
import { CompanionStage } from './stage';
import { countdownAt, createCountdown, formatCountdown, remainingSeconds, restoreCountdown, toggleCountdown } from './timer';
import { disposeWorkshopAsset } from './workshop/workshopLoader';
import { connectUpdates } from './updates';
import './main.css';

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const target = document.getElementById(id);
  if (!target) throw new Error(`Missing element ${id}`);
  return target as T;
}

const timerKey = 'lifequest-companion-countdown-v1';
const toggle = element<HTMLButtonElement>('toggle');
const clock = element('clock');
const state = element('timer-state');
const duration = element<HTMLInputElement>('duration');
const workshop = element('workshop');
const orb = element('orb');
const openWorkshop = element<HTMLButtonElement>('open-workshop');
const status = element('workshop-status');
const labels = { ready: 'Ready', running: 'Focusing', paused: 'Paused', finished: 'Time’s up' } as const;
const actions = { ready: 'Start', running: 'Pause', paused: 'Resume', finished: 'Restart' } as const;
let timer = restoreCountdown(localStorage.getItem(timerKey));
let audio: AudioContext | undefined;
let stage: CompanionStage | undefined;

try {
  stage = new CompanionStage(element<HTMLCanvasElement>('stage'));
  window.addEventListener('pagehide', event => { if (!event.persisted) stage?.dispose(); });
} catch {
  status.textContent = 'The timer is available. Pet and item rendering needs WebGL.';
}

function finishCue(): void {
  stage?.celebrate();
  if (!audio || audio.state !== 'running') return;
  const context = audio;
  [523.25, 659.25, 783.99].forEach((note, index) => {
    const start = context.currentTime + index * 0.12;
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = note;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.09, start + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    oscillator.connect(volume).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.29);
  });
}

function drawTimer(now = Date.now()): void {
  const current = countdownAt(timer, now);
  if (current !== timer) {
    timer = current;
    localStorage.setItem(timerKey, JSON.stringify(timer));
    finishCue();
  }
  const text = formatCountdown(remainingSeconds(timer, now));
  if (clock.textContent !== text) clock.textContent = text;
  if (state.textContent !== labels[timer.phase]) state.textContent = labels[timer.phase];
  if (toggle.textContent !== actions[timer.phase]) toggle.textContent = actions[timer.phase];
  duration.disabled = timer.phase === 'running' || timer.phase === 'paused';
  stage?.setFocused(timer.phase === 'running');
}

function saveTimer(next: typeof timer): void {
  timer = next;
  localStorage.setItem(timerKey, JSON.stringify(timer));
  duration.value = String(timer.minutes);
  drawTimer();
}

toggle.onclick = () => {
  try {
    audio ??= new AudioContext();
    void audio.resume().catch(() => {});
  } catch { /* The visual focus cue still works. */ }
  saveTimer(toggleCountdown(timer, Date.now()));
};
element('reset').onclick = () => saveTimer(createCountdown(timer.minutes));
duration.onchange = () => saveTimer(createCountdown(duration.valueAsNumber));
duration.value = String(timer.minutes);
drawTimer();
window.setInterval(drawTimer, 200);
document.addEventListener('visibilitychange', () => drawTimer());

let hitAreas = '';
function syncHitAreas(): void {
  if (!isTauri()) return;
  const areas = [orb, ...(workshop.hidden ? [] : [workshop])].map(node => {
    const { left, top, right, bottom } = node.getBoundingClientRect();
    return { left, top, right, bottom };
  });
  const next = JSON.stringify(areas);
  if (hitAreas === next) return;
  hitAreas = next;
  void invoke('set_hit_areas', { areas }).catch(error => {
    hitAreas = '';
    console.error(error);
  });
}

function setWorkshop(open: boolean): void {
  workshop.hidden = !open;
  openWorkshop.setAttribute('aria-expanded', String(open));
  if (open) element('close-workshop').focus();
  else openWorkshop.focus();
  syncHitAreas();
}

openWorkshop.onclick = () => setWorkshop(workshop.hidden);
element('close-workshop').onclick = () => setWorkshop(false);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !workshop.hidden) setWorkshop(false);
});
const resize = new ResizeObserver(syncHitAreas);
resize.observe(orb);
resize.observe(workshop);
window.addEventListener('resize', syncHitAreas);
syncHitAreas();
if (isTauri()) connectUpdates();
else document.body.classList.add('preview');

function showPack(kind: PackKind, name?: string): void {
  element(`${kind}-name`).textContent = name ?? (kind === 'pet' ? 'Mint rabbit' : 'No item installed');
  element(`${kind}-name`).title = name ?? '';
  element(`${kind === 'pet' ? 'remove-pet' : 'remove-item'}`).hidden = !name;
}

async function installPack(pack: LocalPack, persist: boolean): Promise<void> {
  if (!stage) throw new Error('Enable WebGL to load Workshop models.');
  const source = await loadCreatorAsset(pack.file, pack.filename, pack.kind);
  try {
    if (persist) await saveLocalPack(pack);
  } catch (error) {
    disposeWorkshopAsset(source.asset);
    throw error;
  }
  stage.setAsset(pack.kind, source);
  showPack(pack.kind, source.name);
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not load the local pack.';
}

const transfer = element<HTMLInputElement>('loadout-file');
element('import-loadout').onclick = () => transfer.click();
transfer.onchange = async () => {
  const file = transfer.files?.[0];
  transfer.value = '';
  if (!file || !stage) return;
  const sources: CreatorAsset[] = [];
  try {
    const packs = await readLoadout(file);
    for (const pack of packs) sources.push(await loadCreatorAsset(pack.file, pack.filename, pack.kind));
    await importLocalPacks(packs);
  } catch (error) {
    for (const source of sources) disposeWorkshopAsset(source.asset);
    status.textContent = message(error);
    return;
  }
  for (const source of sources) {
    stage.setAsset(source.kind, source);
    showPack(source.kind, source.name);
  }
  status.textContent = sources.length ? 'Loadout imported.' : 'The loadout contains no custom packs.';
};

element('export-loadout').onclick = async () => {
  try {
    const packs = await readLocalPacks();
    if (!packs.length) { status.textContent = 'Install a custom pet or item to make a loadout.'; return; }
    const url = URL.createObjectURL(await createLoadout(packs));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lifequest-loadout.lqcompanion';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    status.textContent = 'Loadout ready to import in LifeQuest.';
  } catch (error) { status.textContent = message(error); }
};

for (const kind of ['pet', 'item'] as const) {
  const input = element<HTMLInputElement>(`${kind}-file`);
  const importButton = element<HTMLButtonElement>(`import-${kind}`);
  const removeButton = element<HTMLButtonElement>(`remove-${kind}`);
  const busy = (value: boolean) => { importButton.disabled = value; removeButton.disabled = value; };
  importButton.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    busy(true);
    status.textContent = 'Loading model…';
    try {
      await installPack({ kind, file, filename: file.name }, true);
      status.textContent = 'Pack installed.';
    } catch (error) {
      status.textContent = message(error);
    } finally { busy(false); }
  };
  removeButton.onclick = async () => {
    busy(true);
    try {
      await removeLocalPack(kind);
      stage?.setAsset(kind);
      showPack(kind);
      status.textContent = 'Pack removed.';
    } catch (error) {
      status.textContent = message(error);
    } finally { busy(false); }
  };
}

void readLocalPacks().then(async packs => {
  for (const pack of packs) {
    try { await installPack(pack, false); }
    catch (error) { status.textContent = message(error); }
  }
}).catch(error => { status.textContent = message(error); });
