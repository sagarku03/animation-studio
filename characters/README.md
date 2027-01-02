# Characters (`characters/`)

> Jab bhi **"main hero / NPC / outfit / hair / shoes / 2D cast sahi karo"** bolna ho, sirf is folder ko kholo.

## Is Folder Me Kya Hai (`9` JS + Guides)
- **`char3d_profiles.js`** — **v10.1 Parametric Body/Age/Gender/Identity Engine**: 11 body types, 7 age groups (child-safe!), 3 gender presentations (decoupled from wardrobe), 16 independent proportions, body-aware arm clearance envelope, 9 fabric mappings, 13-dimension structural uniqueness signature & Hindi/Hinglish/English story-role resolver
- **`char3d_wardrobe.js`** — **v10.1 Zero-Box 3D Wardrobe, Fabrics, Hair & Accessories**: 9 cached procedural fabric materials (`cotton`/`denim`/`wool`/`leather`/`silk`/`linen`/`polyester`/`knit`/`traditional`), vertex-conformed pockets/plackets/lapels/ties, real sinusoidal pleated skirts/lehenga/saree pallu ribbon, 27 upper garments, 20 lower garments, 12 footwear shapes, 30 sculpted hairstyles (secondary `hairTailBones`!), 8 jawline-hugging facial hair styles, 19 anchored accessories & subtle elderly age lines
- **`char3d_rig.js`** — Organic zero-box Toon3D rig (default **`MAIN_HERO_PRESET` Purple Hero v2** pixel-identical!) + `_buildParametricCharacter()` v10.1 path, `mapMode: 'multiply'` fabric/hair shading, `auditCharacterGeometry()` 3D collision/hand/hair/sole QA, exact 4-finger hands, TOI v9.0 face, shared ink cache
- **`char3d_archetypes.js`** — 22 distinct 3D archetypes (ZERO hoodie clones! `hero` + 9-member diverse showcase cast + upgraded 12 legacy presets!)
- **`hero_npc.js`** — **Hero-Grade Shared-Geo NPCs (`v6.15.0`, `[RULE-070]`)** (fixed `faceStyle` passthrough!)
- **`characters2d.js`** — Volumetric 2D cutout characters (`hybrid_2d_in_3d`)
- **`character360.js`** — `360°` 5-view/8-dir turnaround billboards
- **`paper_doll_rig.js`** — Modular layered 2D paper-doll outfits
- **`creatures2d.js`** — 2D animals & birds with real shadow cutouts
- **`char3d_guide.md`** · **`hybrid_2d_in_3d_guide.md`**

## Bahar Se Connected Files
- `assets/parts/*.json` & `assets/palettes.json` — Outfit/hair/shoe presets
- `mcp_server/char3d_preview.py` — 5-angle character preview PNGs
- `character_face/` & `character_motion/` — Attach face packs, hands & smooth acting
