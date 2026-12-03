# LifeQuest Companion

A free, local desktop pet and focus timer for Windows. The Companion includes a roaming mint rabbit, a countdown with pause and resume, and a Workshop for your own 3D pet and item.

## Install

Download the Windows x64 setup executable from [GitHub Releases](https://github.com/vivibbits/lifequest-companion/releases) and run it. When Windows shows an unrecognized publisher, check that the download is from this repository. The setup uses WebView2 and can download its runtime if it is missing. The installed app runs locally.

Use the tray menu to show, hide, or quit Companion. Open **Workshop** on the timer orb to set its duration or load a model. The countdown uses the saved deadline so it can recover after sleep or a restart.

## Make a pet or item

1. Export a model from Blender as **glTF Binary (.glb)**, with its textures embedded. Keep it under 12 MB, 15,000 triangles, and 2048px per texture.
2. Open **Workshop** and use **Load item** or **Load pet**. **Load item** uses a GLB as a prop. **Load pet** recognizes GLB clips named `idle`, `walk`, `focus` and `celebrate`. An asset can have none of these clips and still appear.
3. For custom pet actions, put `model.glb` and `pet.json` in the root of a normal ZIP archive and rename it to `.petpack`. For a Workshop prop, use `model.glb` and `item.json` in a `.petitem` ZIP. The Orb displays one active pet and one active item. Keep your original pack files so you can swap them at any time.

The [Pip sample pet](examples/pip.petpack) and [amber sample prop](examples/amber-prop.glb) are ready to import. Regenerate both with `node tools/create-example.mjs`. [Creator manifest guide](docs/creator-packs.md)

## Move your look to LifeQuest

In Companion, open **Workshop → Export loadout**. In a LifeQuest desktop build that includes the Companion bridge, open **Orb → Settings → Import Companion loadout** and select the `.lqcompanion` file. The imported cosmetics use the existing LifeQuest Orb session to display focus and completion animations. The file carries your pet and item models and their metadata. LifeQuest keeps task history and official inventory in its own account data.

## Develop

Use Node.js 24, Rust stable, and the Windows MSVC C++ build tools for a Windows build.

```sh
npm ci
npm run check
npm test
npm run preview
npm run installer
```

The preview runs at `http://127.0.0.1:5178`. Use `npx tauri dev` for the native transparent overlay and tray. The NSIS installer is generated under `src-tauri/target/release/bundle/nsis/`.

The web entry point is `src/main.ts`, rendering lives in `src/stage.ts`, and the native overlay is in `src-tauri/src/main.rs`. The `src/workshop` modules decode the same item assets as LifeQuest. `src/loadout.ts` is the versioned transfer interface. Keep that interface backward compatible when changing the source format.

## Browser release check

```sh
npx playwright-core install chromium
npm run test:browser
```

The test builds and serves the static bundle on loopback, then checks timer persistence, creator asset import and loadout transfer. Set `LIFEQUEST_CHROMIUM` to use an existing Chromium executable.
