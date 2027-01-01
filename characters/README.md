# Characters (`characters/`)

> Jab bhi **"main hero / NPC / outfit / hair / shoes / 2D cast sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`7` JS + Guides)
- **`char3d_rig.js`** — Organic zero-box Toon3D rig (`hoodie` | `varsity_jacket` | `suit_coat`, lifted `short_fluffy`/`parted_short`/`slick_back` hair) + **`MAIN_HERO_PRESET` (Purple Hero v2)** + shared ink cache
- **`char3d_archetypes.js`** — Secondary 3D cast archetype builder
- **`hero_npc.js`** — **Hero-Grade Shared-Geo NPCs (`v6.15.0`, `[RULE-070]`):** EXACT Purple Hero v2 proportions, `suit_coat`/`hoodie`, `lowerSpine`/`chest`/`clavicleL/R`/`ball`/`toe`, real 4-finger `hand_rig.js` hands, cached `face_pack_v2.js` expressions + auto-blink (`evaluateGait` + `situation_director`!)
- **`characters2d.js`** — Volumetric 2D cutout characters (`hybrid_2d_in_3d`)
- **`character360.js`** — `360°` 5-view/8-dir turnaround billboards
- **`paper_doll_rig.js`** — Modular layered 2D paper-doll outfits
- **`creatures2d.js`** — 2D animals & birds with real shadow cutouts
- **`char3d_guide.md`** · **`hybrid_2d_in_3d_guide.md`**

## Bahar Se Connected Files
- `assets/parts/*.json` & `assets/palettes.json` — Outfit/hair/shoe presets
- `mcp_server/char3d_preview.py` — 5-angle character preview PNGs
- `character_face/` & `character_motion/` — Attach face packs, hands & smooth acting
