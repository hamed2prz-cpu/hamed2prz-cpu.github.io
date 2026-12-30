# Carrot Squadron (اسکادران هویج) — Full Game Prompt / Spec
Version: build of 2026-12-29 (graphics phase 3). Owner: Hamed Zamani.
Use this document to review, rebuild, or continue the game with any AI coding tool or engine.

## 1. One-line pitch
A Persian-language, mobile-first 3D arcade flyer: a smug red panda pilot in a teal-and-cream whale-shaped toy plane flies through floating sky islands, throws homing carrots at crow pirates, collects carrots and golden rings, and takes back the stolen carrot harvest across 5 story chapters, ending with Captain Crow's airship.

## 2. LOCKED decisions (do not change without owner approval)
| ID | Decision |
|---|---|
| L-01 | Character = red-panda-pilot.png: brass aviator helmet + goggles, red/cream striped scarf, thumbs-up, teal/cream whale plane with wooden propeller, rivets, star on tail, paw-print flag, carrot bomb underneath. Thick black outlines, flat cel shading. Colours/proportions must match. |
| L-02 | Rigged character model red_panda_character_m2m_anim.glb (GameShipKit rig, Mixamo names, 10 CC0 clips). |
| L-03 | Concept "Carrot Squadron": sky islands, crow pirates. |
| L-04 | Chase camera behind the plane; plane TAIL toward camera at all times (180° flip was rejected). |
| L-05 | Persian (RTL) UI, Vazirmatn font, touch + keyboard. |
| L-06 | Skill-based aim: narrow lock cone, weak homing, aim dot in front of the plane. Not "hit from anywhere". |
| L-07 | Enemy birds = Carve "Alderwing Birds" CC0: Midnight Crow, Cream Barn Owl. |
OPEN (tunable): economy numbers, enemy HP, boss HP 40, combo bonus, levels 2–5 content, modes, weapons, abilities.

## 3. Art direction
Stylised-premium cartoon, NOT photoreal. Bright saturated palette per level, puffy clouds, floating islands with grass tops and jagged rock undersides, black inverted-hull outlines on characters and pickups (matching the 2D art), bloom only on emissive things (rings, coins, lanterns, lightning, sun core, explosions).

## 4. Tech stack and constraints
- HTML5 + three.js r147 (examples/js builds, all vendored locally; no CDN). Plain JS modules on `window.CS` namespace, loaded by `<script>` tags in index.html in a fixed order.
- Models are embedded as base64 GLB inside JS files (model_plane.js, model_panda.js, model_crow.js, model_owl.js), parsed with `GLTFLoader.parse`. Textures inside GLBs are data: URIs (blob URLs fail in sandboxed iframes); `createImageBitmap` disabled during parse.
- Never reference external .glb files or CDNs (they break on the published page).
- Target device: iPhone 13 Safari; also desktop. `100dvh`, safe areas, `webglcontextlost` overlay.
- Hosted as a Hark Page with a tiny backend (app/app.ts + schema.sql) for cloud saves of signed-in Hark users. Anonymous players save on device only.
- Test hooks with `?test=1`: `window.advanceTime(ms)` and `window.render_game_to_text()` (JSON state).

## 5. Controls
- Touch: left virtual joystick to steer; big orange carrot button bottom-right (hold to fire); ability buttons.
- Keyboard: arrows/WASD steer, Space fire (hold), E / Shift abilities, P/Esc pause.
- The plane auto-flies forward; steering moves it in X/Y inside a corridor, with visual banking.

## 6. Core loop
Fly forward → collect carrots (1 coin) and fly through golden rings (5) → lock onto crows inside the aim cone and throw homing carrots → avoid acorns thrown by crows and level hazards → reach the finish gate → results screen (score, coins, goals: carrots / rings / crows) → spend coins in the Hangar → next chapter.
- Hearts: 3 base (+1 per Hull level). 1.5 s invulnerability after a hit. Optional shield absorbs one hit and recharges.
- Combo: consecutive kills raise a combo; +5 coins per step.
- Hit feedback: hit sparks, screen shake (toggle for reduced motion), lock brackets, combo text.

## 7. Story mode — 5 chapters
| # | Name | Sky / look | Enemies | Crow HP | Unique mechanic | Coin × |
|---|---|---|---|---|---|---|
| 1 | دشت هویج Carrot Plains | bright noon blue | 10 balloon crows | 1 | tutorial tips; carrot farms, windmills, waterfalls | 1 |
| 2 | دره گردباد Tornado Valley | warm sunset | crows + 6 bees | 2 | tornadoes push you sideways; rings sit beside them | 1.3 |
| 3 | جزایر یخی Ice Islands | pale cold, snow | crows + bees + 3 armored owls | 3 | falling icicles with blue warning glow; frozen carrots need 2 shots | 1.6 |
| 4 | جنگل مه‌آلود Misty Forest | dim teal fog | crows, bees, owls, 3 bomber balloons | 3 | thick fog; follow firefly path, red eye glints warn, lanterns clear fog | 2 |
| 5 | قلعه طوفانی کلاغ‌ها Crows' Storm Castle | night storm, rain | all + boss | 4 | yellow circle = lightning strike there, dodge; boss Captain Crow airship (40 HP) | 2.5 |
Each chapter opens with a short comic intro card (Persian lines). Finishing unlocks the next chapter; first win gives 100 × chapter bonus coins.

## 8. Other modes
- Endless: waves of rising difficulty, wave bonus capped at 30.
- Time Attack: 90 seconds, score as much as possible.

## 9. Hangar (upgrades, 5 levels each)
Hull (+1 heart/level), Engine (+8% speed & handling/level), Ammo (fire interval ×0.88/level), Power (+0.5 damage/level), Magnet (+25% pickup radius/level), Shield (absorbs one hit; recharge 20 s, −3 s/level).
Paints: Teal (free), Red 60, Gold 120, Purple 120.

## 10. Weapons
| Weapon | Cost | Behaviour |
|---|---|---|
| Carrot gun | 0 | one homing carrot |
| Triple carrot | 150 | 3 carrots, 12° spread, 70% damage each |
| Pea machine gun | 250 | 3× fire rate, 35% damage |
| Radish rocket | 400 | homing rocket, 250% damage, 8 m blast, slow |
Each weapon has its own upgrade (+25% damage/level). (Laser was planned and dropped.)

## 11. Abilities
Turbo (120): 1 s dash, invulnerable, cooldown 8 s, FOV kick. Cloud Bomb: clears all acorns and damages crows within 30 m. Golden Magnet: pulls carrots and hearts within 80 m for 6 s.

## 12. Economy (v1, untested by players)
L1 run ≈ 250 coins; L5 run ≈ 700–900. Total sinks ≈ 9,200. Target: first purchase after run 1; full unlock in ~25 runs (~75–90 min).

## 13. Graphics system
- Quality tiers auto/low/mid/high (setting in Pause). Auto drops one tier if average frame time > 22 ms over 3 s; never rises again that session. DPR: low 1, mid ≤1.5, high ≤2.
- Renderer: sRGB output, ACES Filmic tone mapping, per-level exposure and colour grade.
- Sky: THREE.Sky per level (L5 = night dome + stars), sun disc + glare on mid/high.
- Lights: hemisphere + sun directional + rim light; PCF soft shadows on mid (1024) / high (2048) following the camera.
- Clouds: puffy merged-sphere clouds, fly-through white fade; animated sea of clouds far below; height-aware fog.
- Post: UnrealBloom (high threshold) → vignette → FXAA (high full, mid half-res bloom, low none).
- VFX (pooled): layered explosions (flash, sparks, smoke, shockwave ≤6× size), feathers from birds, carrot/pea/rocket trails, muzzle flash, hit sparks, pickup sparkles, wingtip contrails, propeller blur, turbo FOV kick, thin red damage edge (≤0.35 opacity), weather (L2 dust/leaves, L3 snow, L5 rain), toned-down lightning.
- Props per level (merged geometry): L1 carrot rows, fences, windmills, waterfalls; L2 wind-bent trees, arches, waterfalls; L3 ice crystals, snow caps; L4 glowing mushrooms, waterfalls; L5 crow towers with banners and torches.
- Toon outlines on closed meshes only (plane, panda, birds, boss crow, carrots), mid/high.
- Boss airship: plank hull, two sails with crow-skull emblem, rigging, spinning rear propeller, glowing lanterns.

## 14. Save
`save.js`: versioned save (v1) with migration and backup key, localStorage when available (blocked in the Page iframe), otherwise memory; cloud save through backend action `put_save` (newest wins) for signed-in Hark users; anonymous users see «ذخیره فقط روی این دستگاه · برای ذخیرهٔ ابری وارد Hark شو».

## 15. Audio
WebAudio synthesized SFX (shots, hits, pickups, explosions, lightning) with mute toggle.

## 16. Known issues / to test
- Not yet play-tested on a real iPhone after the graphics upgrade; frame rate unmeasured (L1 props ≈163k vertices on high).
- Balance numbers are guesses; L5 lightning may be harsh (≈2 hearts lost in 8 s of straight flight in tests).
- Resemblance of the 3D character to the 2D art was questioned earlier (IMG_0862/0863) and is unresolved.
- Tested only in headless Chromium with SwiftShader (scripts in tests/).

## 17. File map
See README.md in the package.
