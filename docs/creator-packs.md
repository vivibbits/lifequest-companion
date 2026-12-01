# Creator packs

Creator packs are local data. Start with a self-contained GLB. The named clips and nodes in the GLB are referenced by the JSON manifest. Pack filenames have no effect on official LifeQuest inventory.

## Pet manifest

The archive root contains `model.glb` and `pet.json`. Clip names are case-sensitive when mapped explicitly. A missing mapping uses a GLB clip with the action’s name when available, then falls back to `idle`.

```json
{
  "schemaVersion": "1.0",
  "id": "example.pip",
  "name": "Pip",
  "clips": { "idle": "breathing", "walk": "hop", "focus": "rest", "celebrate": "jump" }
}
```

Blender authors can use in-place animations. The Companion controls desktop movement. For the preview, leave the floor at model Y=0 in the exported GLB.

## Item manifest

The archive root contains `model.glb` and optional `item.json`. A plain GLB gets the standard Workshop defaults. The desktop Companion plays `animations.onIdle` and switches to `animations.onInteractLoop` when the pet comes near. Other Workshop metadata can travel with the item for hosts that implement those features. The public [Workshop types](../src/workshop/types.ts) describe the existing fields.

```json
{
  "schemaVersion": "1.0",
  "id": "example.pinwheel",
  "name": "Pinwheel",
  "animations": { "onIdle": "turn_slowly", "onInteractLoop": "spin" }
}
```

The transfer archive `.lqcompanion` has `loadout.json` with `version` and `entries`, and one matching `pet.bin` or `item.bin` per entry. Each `filename` preserves the original `.glb`, `.petpack` or `.petitem` extension. This format is for moving cosmetics between desktop apps. Unity runtime import is planned separately.
