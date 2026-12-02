# 🌸 Kushwaha Family Tree

A living family tree painted on a textured plaster wall. The tree **grows** from its roots, **sways in the wind**, and sheds **cherry-blossom petals**. Every branch carries a fruit or leaf: a family member with their photo.

**Live site:** https://ajeet-iitk.github.io/family-tree/

| Day | Night (autumn) |
|---|---|
| ![Day](docs/day.png) | ![Night](docs/night.png) |

| Mobile | Explore |
|---|---|
| <img src="docs/mobile.png" width="260" alt="Mobile"> | ![Explore](docs/explore.png) |

## Photoreal look
- **Real surfaces:** the wall and floor are rendered live in WebGL from real CC0 photo textures (albedo + normal maps), so plaster, brick, stone, wood, worn plaster and concrete have true relief. The wall lamps rake light across it at night, and a window sunbeam with swaying leaf shadows falls on it by day.
- **Tree:** bark is a real cherry-bark photo (aligned along every branch) with cylindrical shading and tapering; blossoms and leaves are shaded, veined, with soft depth-of-field blur on some.
- **Family frames:** each member hangs from the branch in a brass or walnut oval portrait frame with glass glare, a brass nameplate, and cherries or leaves. Departed family get an ebony frame, a marigold garland and a black ribbon.
- **Room:** brass wall lanterns (frosted glass, filament glow), skirting board, terracotta and glazed pots with tulsi, marigold, roses and fern.
- **Fast:** about 0.5 MB on first load, textures load only for the style you pick, music loads after the page. Portrait frames, nameplates, pots and plants are baked into cached sprites (wind is a cheap shear), and an **auto-quality governor** steps graphics down on slow devices. Settings → Display → Performance: Auto / Best looks / Fast.

## Features
- 🌳 Procedural tree that grows branch by branch; new branches sprout live when you add them
- 🍃 Wind, random gusts (move the pointer to stir the air), falling petals that drift off the real branches
- 🧱 Generated plaster-wall texture, soft tree shadow, moon, fireflies at night
- 🍒 Members are fruits 🍒 or leaves 🍃 with round/leaf-shaped photo medallions; tap one for a card, and its lineage to the roots lights up
- 🌗 Day / Night with smooth transitions, 🍂 Spring / Summer / Autumn seasons
- 🌐 English · हिंदी · Hinglish
- 🎶 Cherry-blossom background music with controls, plus synthesised sound effects (pentatonic plucks, wind whoosh, chimes)
- ⚙️ Settings: wind, gusts, petals, falling speed, blossom density, growth speed, wall texture, names, fireflies, music/effects volume, reduce motion…
- 🧭 **Explore** page lists every creative interaction (replay growth, call the wind, petal storm, shake the tree, trace a lineage…)
- 📱 Mobile friendly (bottom tab bar, pinch-zoom, drag-pan)

## Family keepers (edit access)
Open **Edit** and enter the family password. Keepers can add a branch (select a member, press *Add branch* to grow from it, or *Add partner* to add a spouse; tick *Passed away* for a memorial portrait), update, move or **trim** branches, upload photos (resized in-browser), and **Save to GitHub**, which commits `data/tree.json` to this repo.

### How the password is protected
The password is **never in the source**. `js/config.js` holds only a salted PBKDF2-SHA256 hash (600,000 rounds). Saving to GitHub needs a token, which is also never stored in plain text.

**One-time setup to enable saving from the website**
1. GitHub → Settings → Developer settings → *Fine-grained personal access tokens* → create one limited to **this repository only**, permission **Contents: Read and write**.
2. On the site: Edit → unlock → *Connect GitHub* → paste the token → *Encrypt & connect*.
   The token is encrypted (AES-GCM) with a key derived from the family password and saved as `data/token.enc.json`, so any keeper can save from any device.

> ⚠️ **Security note:** a purely static site cannot hide secrets from a determined attacker. Anyone can download `token.enc.json` and try passwords offline; the 600k-round PBKDF2 makes each guess slow, but a short numeric password is still guessable. Because the token is limited to this one repo, the worst case is someone editing the tree files. For stronger protection use a long passphrase (regenerate `js/config.js` and re-run *Connect GitHub*), or put a tiny serverless function in front of the GitHub API.

## Project layout
```
index.html          page
css/style.css       theme, glass UI, responsive layout
js/engine.js        canvas: wall, tree growth, wind, petals, fruits
js/app.js           settings, navbar, explore, member card, editor
js/admin.js         password check, encrypted token, GitHub save
js/audio.js         music + synthesised effects
js/i18n.js          EN / HI / Hinglish strings
data/tree.json      the family data
music/              background music
```

## Run locally
```
python -m http.server 8000   # then open http://localhost:8000
```
(Any static server works; the Web Crypto API needs `https` or `localhost`.)

Music: *Cherry Blossoms* by Tomomi Kato (file supplied by the site owner).

**Credits:** wall, floor, bark and clay textures by [Poly Haven](https://polyhaven.com) (CC0): plastered_wall, brick_wall_02, medieval_blocks_03, hinoki_planks, worn_plaster_wall, concrete_wall_007, brown_floor_tiles, cobblestone_floor_01, sakura_bark, red_plaster_weathered.
