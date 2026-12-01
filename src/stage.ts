import * as THREE from 'three';
import type { CreatorAsset, PackKind, PetAction } from './packs';
import { disposeWorkshopAsset } from './workshop/workshopLoader';

function starterPet(): THREE.Group {
  const pet = new THREE.Group();
  const mint = new THREE.MeshStandardMaterial({ color: 0x8ec8af, roughness: 0.8 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf0f7df, roughness: 0.9 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0x203f39 });
  const sphere = new THREE.SphereGeometry(1, 24, 16);
  const part = (material: THREE.Material, x: number, y: number, z: number, width: number, height: number, depth: number) => {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    pet.add(mesh);
  };
  part(mint, 0, 0.53, 0, 0.62, 0.5, 0.43);
  part(cream, 0, 0.38, 0.26, 0.45, 0.31, 0.25);
  for (const side of [-1, 1]) {
    const x = side * 0.34;
    part(mint, x, 0.95, 0, 0.18, 0.31, 0.17);
    part(cream, x, 1, 0.09, 0.1, 0.19, 0.09);
    part(eyes, side * 0.23, 0.65, 0.38, 0.043, 0.066, 0.03);
    part(mint, side * 0.3, 0.12, 0.22, 0.2, 0.12, 0.19);
  }
  return pet;
}

interface Visual {
  root: THREE.Group;
  mixer?: THREE.AnimationMixer;
  source?: CreatorAsset;
  playing?: string;
  clip?: THREE.AnimationAction;
}

export class CompanionStage {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly starter = starterPet();
  private readonly visuals: Partial<Record<PackKind, Visual>> = {};
  private frame = 0;
  private lastFrame = 0;
  private routeTime = 0;
  private time = 0;
  private celebration = 0;
  private focused = false;
  private width = 0;
  private height = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly showStarter = true) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    this.camera.position.z = 12;
    this.camera.near = 0.01;
    this.camera.far = 100;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9caa94, 2.1));
    const light = new THREE.DirectionalLight(0xfff1d2, 2.2);
    light.position.set(-3, 5, 5);
    this.scene.add(light, this.starter);
    this.starter.visible = showStarter;
    this.frame = requestAnimationFrame(this.draw);
  }

  setFocused(focused: boolean): void {
    this.focused = focused;
  }

  celebrate(): void {
    this.celebration = 2.4;
  }

  setAsset(kind: PackKind, source?: CreatorAsset): void {
    const previous = this.visuals[kind];
    if (previous?.source) {
      previous.mixer?.stopAllAction();
      previous.mixer?.uncacheRoot(previous.source.asset.root);
      previous.root.removeFromParent();
      disposeWorkshopAsset(previous.source.asset);
      delete this.visuals[kind];
    }
    if (kind === 'pet') this.starter.visible = this.showStarter && !source;
    if (!source) return;
    const { asset } = source;
    const width = Math.max(asset.size.x, asset.size.y, asset.size.z, 0.01);
    asset.root.scale.setScalar((kind === 'pet' ? 1.6 : 1.3) / width);
    const center = asset.bounds.getCenter(new THREE.Vector3());
    const visual = new THREE.Group();
    asset.root.position.set(-center.x * asset.root.scale.x, 0, -center.z * asset.root.scale.z);
    visual.add(asset.root);
    this.scene.add(visual);
    this.visuals[kind] = { root: visual, mixer: new THREE.AnimationMixer(asset.root), source };
  }

  private play(visual: Visual | undefined, action: PetAction | 'interact', delta: number): void {
    if (!visual?.source || !visual.mixer) return;
    const { source, mixer } = visual;
    const clipName = source.kind === 'pet'
      ? source.actions[action as PetAction] ?? source.actions.idle
      : (action === 'interact' ? source.asset.manifest.animations?.onInteractLoop : null) ?? source.asset.manifest.animations?.onIdle;
    const animation = clipName ? source.asset.clips.get(clipName) : undefined;
    if (animation?.name !== visual.playing) {
      visual.clip?.fadeOut(0.12);
      visual.playing = animation?.name;
      visual.clip = animation ? mixer.clipAction(animation).reset().fadeIn(0.12).play() : undefined;
    }
    mixer.update(delta);
  }

  private draw = (now: number): void => {
    this.frame = requestAnimationFrame(this.draw);
    if (document.hidden || now - this.lastFrame < 1000 / 30) return;
    const delta = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      this.renderer.setSize(width, height, false);
      this.camera.left = -width / 108;
      this.camera.right = width / 108;
      this.camera.top = height / 108;
      this.camera.bottom = -height / 108;
      this.camera.updateProjectionMatrix();
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.time += delta;
    this.celebration = Math.max(0, this.celebration - delta);
    if (!this.focused && !reduced && !this.celebration) this.routeTime += delta;
    const floor = this.camera.bottom + 0.25;
    const span = Math.max(0.4, Math.min(7, this.camera.right - 1.3));
    const travel = Math.sin(this.routeTime * 0.37);
    const nearToy = Boolean(this.visuals.item) && travel > 0.54;
    const pet = this.visuals.pet?.root ?? this.starter;
    pet.position.set(reduced ? 0 : travel * span, floor, 1);
    pet.rotation.y = reduced ? 0.13 : Math.cos(this.routeTime * 0.37) * 0.7;
    if (!reduced) pet.position.y += Math.sin(this.time * (this.celebration ? 9 : 5)) ** 2 * (this.celebration ? 0.42 : 0.06);
    this.play(this.visuals.pet, this.celebration ? 'celebrate' : this.focused ? 'focus' : reduced || nearToy ? 'idle' : 'walk', reduced ? 0 : delta);
    const item = this.visuals.item;
    if (item) {
      item.root.position.set(span * 0.83, floor, 0);
      item.root.rotation.y = 0.32;
      this.play(item, nearToy ? 'interact' : 'idle', reduced ? 0 : delta);
    }
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.setAsset('pet');
    this.setAsset('item');
    const disposed = new Set<THREE.BufferGeometry | THREE.Material>();
    this.starter.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      for (const resource of [node.geometry, node.material]) {
        if (disposed.has(resource)) continue;
        disposed.add(resource);
        resource.dispose();
      }
    });
    this.renderer.dispose();
  }
}
