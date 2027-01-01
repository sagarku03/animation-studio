"""AI Prop Artisan Blueprint & Starter Scaffold Generator (`mcp_server/prop_planner.py` v7.6.0).

Powers `studio_plan_new_prop`: checks existing `assets/prop_catalog.json` + `assets/world_blueprints.json`
first (reuse before rebuild!), and for ANY genuinely NEW future topic prop (cricket bat, DSLR camera,
guitar, stethoscope, telescope, spaceship, sword, etc.) produces a complete real-shape multi-part
construction spec, exact Three.js primitive recommendations, material recipe, pivot/socket contract,
4-angle Lavapipe visual audit plan, and optional zero-box ES module scaffold!
"""

import json
import os
import re

from .common import ASSETS_DIR

VALID_PROP_CATEGORIES = (
    "hand_prop",
    "set_prop",
    "decor_prop",
    "interactive_prop",
    "vehicle_prop",
    "food_prop",
    "special_prop",
)

# Domain anatomy templates so AI never falls back to a raw BoxGeometry for common topic props!
KNOWN_ANATOMY_TEMPLATES = {
    "cricket": {
        "bbox_m": [0.11, 0.85, 0.06],
        "defaultGrasp": "bar_grip",
        "gripAnchor": [0.0, 0.68, 0.0],
        "parts": [
            {"name": "willow_blade", "primitive": "createExtrudedShape", "note": "Tapered flat paddle profile w/ curved toe & beveled edges"},
            {"name": "spine_ridge", "primitive": "createBeveledBox", "note": "Raised central back ridge running down blade sweet-spot"},
            {"name": "rubber_handle", "primitive": "createLathedPart", "note": "Cylindrical turned handle w/ ribbed rubber grip rings"},
            {"name": "binding_collar", "primitive": "TorusGeometry", "note": "Twine shoulder collar connecting handle to blade"},
            {"name": "sticker_decal", "primitive": "makePropCanvasTex", "note": "Crisp sport brand decal on front face"},
        ],
    },
    "camera": {
        "bbox_m": [0.15, 0.11, 0.13],
        "defaultGrasp": "large_diameter",
        "gripAnchor": [0.05, 0.04, 0.0],
        "parts": [
            {"name": "camera_body", "primitive": "createBeveledBox", "note": "Matte dark alloy chassis w/ rounded shoulders"},
            {"name": "hand_grip", "primitive": "createBeveledBox", "note": "Protruding textured right-side finger grip"},
            {"name": "viewfinder_hump", "primitive": "createExtrudedShape", "note": "Trapezoid pentaprism top hump w/ hot-shoe rail"},
            {"name": "lens_barrel", "primitive": "createLathedPart", "note": "Stepped telescopic barrel w/ ribbed focus ring & knurled lip"},
            {"name": "lens_glass", "primitive": "makeClearGlassMat", "note": "Tinted curved front optical element"},
            {"name": "mode_dial_shutter", "primitive": "CylinderGeometry", "note": "Brass/silver mode dial + red shutter button"},
        ],
    },
    "guitar": {
        "bbox_m": [0.38, 1.02, 0.11],
        "defaultGrasp": "bar_grip",
        "gripAnchor": [0.0, 0.62, 0.0],
        "parts": [
            {"name": "figure8_body", "primitive": "createExtrudedShape", "note": "Hourglass curved body profile w/ circular sound-hole cutout"},
            {"name": "rosette_ring", "primitive": "TorusGeometry", "note": "Inlaid decorative ring around sound hole"},
            {"name": "tapered_neck", "primitive": "createBeveledBox", "note": "Long neck + darker rosewood fretboard + fret wire strips"},
            {"name": "headstock_pegs", "primitive": "createExtrudedShape", "note": "Angled headstock + 6 chrome tuning pegs"},
            {"name": "bridge_pins", "primitive": "createBeveledBox", "note": "Lower bridge saddle + 6 pin studs"},
            {"name": "strings_x6", "primitive": "CylinderGeometry", "note": "6 thin metallic strings spanning nut to bridge"},
        ],
    },
    "stethoscope": {
        "bbox_m": [0.22, 0.62, 0.05],
        "defaultGrasp": "tripod_pinch",
        "gripAnchor": [0.0, 0.12, 0.0],
        "parts": [
            {"name": "ear_tubes_x2", "primitive": "createTubeStroke", "note": "Paired curved chrome binaural tubes"},
            {"name": "ear_tips_x2", "primitive": "SphereGeometry", "note": "Soft dark rubber olive ear tips"},
            {"name": "acoustic_hose", "primitive": "createTubeStroke", "note": "Flexible curved rubber tubing from Y-splitter to chest piece"},
            {"name": "chest_diaphragm", "primitive": "createLathedPart", "note": "Brushed steel circular bell + flat membrane disc"},
        ],
    },
    "telescope": {
        "bbox_m": [0.68, 1.38, 0.68],
        "defaultGrasp": "bar_grip",
        "gripAnchor": [0.0, 0.0, 0.0],
        "parts": [
            {"name": "tripod_legs_x3", "primitive": "CylinderGeometry", "note": "3 splayed legs w/ rubber feet & spreader tray"},
            {"name": "yoke_pivot", "primitive": "createLocalHingePivot", "note": "Altitude-azimuth fork pivot allowing smooth sky tilt"},
            {"name": "optical_tube", "primitive": "createLathedPart", "note": "Stepped tapered white/brass barrel w/ dew shield hood"},
            {"name": "finder_scope", "primitive": "CylinderGeometry", "note": "Mini side spotting scope on dual bracket rings"},
            {"name": "eyepiece_dial", "primitive": "createLathedPart", "note": "Rear focus knob & eyepiece cup"},
        ],
    },
    "sword": {
        "bbox_m": [0.22, 0.96, 0.06],
        "defaultGrasp": "bar_grip",
        "gripAnchor": [0.0, 0.12, 0.0],
        "parts": [
            {"name": "tapered_blade", "primitive": "createExtrudedShape", "note": "Double-edged diamond cross-section steel blade w/ fuller groove"},
            {"name": "crossguard", "primitive": "createExtrudedShape", "note": "Curved brass/iron guard separating blade from grip"},
            {"name": "wrapped_grip", "primitive": "createLathedPart", "note": "Ribbed leather-wrapped handle shaft"},
            {"name": "pommel_cap", "primitive": "OctahedronGeometry", "note": "Weighted metallic pommel counter-balance"},
        ],
    },
}


def _slug(name: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "_", str(name or "custom_prop").strip().lower()).strip("_")
    return s or "custom_prop"


def _camel(slug: str) -> str:
    return "".join(w.capitalize() for w in slug.split("_") if w) or "CustomProp"


def _load_json(path: str, default):
    if not os.path.isfile(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def _match_existing(query: str, assets_dir: str) -> list:
    tokens = [t for t in re.split(r"[^a-z0-9]+", query.lower()) if len(t) >= 2]
    if not tokens:
        return []
    hits = []
    for fn, key in (("prop_catalog.json", "props"), ("world_blueprints.json", "blueprints")):
        data = _load_json(os.path.join(assets_dir, fn), {key: []})
        for item in data.get(key) or []:
            blob = " ".join([
                str(item.get("id", "")),
                str(item.get("label", "")),
                str(item.get("category", "")),
                " ".join(item.get("tags") or []),
            ]).lower()
            score = sum(2 if t == str(item.get("id", "")).lower() else 1 for t in tokens if t in blob)
            if score > 0:
                hits.append({
                    "score": score,
                    "source": fn,
                    "id": item.get("id"),
                    "category": item.get("category"),
                    "builder": item.get("builder"),
                    "module": item.get("module"),
                })
    hits.sort(key=lambda r: (-r["score"], r["id"]))
    return hits[:6]


def _pick_anatomy(name: str, desc: str, category: str, parts_hint: list) -> dict:
    combined = f"{name} {desc}".lower()
    for kw, tpl in KNOWN_ANATOMY_TEMPLATES.items():
        if kw in combined:
            return tpl
    if parts_hint:
        return {
            "bbox_m": [0.35, 0.35, 0.35],
            "defaultGrasp": "medium_wrap" if category == "hand_prop" else None,
            "gripAnchor": [0.0, 0.08, 0.0] if category == "hand_prop" else None,
            "parts": [
                {
                    "name": _slug(p),
                    "primitive": "createLathedPart" if any(w in str(p).lower() for w in ("wheel", "cup", "pipe", "barrel", "pot", "lens", "handle", "knob", "ring", "bottle", "jar")) else (
                        "createTubeStroke" if any(w in str(p).lower() for w in ("cable", "wire", "hose", "strap", "cord", "arm", "tube", "stem")) else (
                            "createExtrudedShape" if any(w in str(p).lower() for w in ("blade", "wing", "fin", "key", "sign", "shield", "leaf", "bracket")) else "createBeveledBox"
                        )
                    ),
                    "note": f"Sculpted sub-part matching real-world anatomy for '{p}'",
                }
                for p in parts_hint[:10]
            ],
        }
    if category == "food_prop":
        return {
            "bbox_m": [0.24, 0.14, 0.24],
            "defaultGrasp": None,
            "parts": [
                {"name": "serving_plate_or_bowl", "primitive": "createLathedPart", "note": "Glazed ceramic base vessel"},
                {"name": "primary_food_body", "primitive": "createLathedPart", "note": "Organic layered silhouette w/ micro-roughness noise"},
                {"name": "toppings_or_garnish", "primitive": "SphereGeometry", "note": "Varied glossy sauce/herb/seed detail"},
                {"name": "steam_pool", "primitive": "createSoftParticlePool", "note": "Optional gentle rising vapor if served hot"},
            ],
        }
    if category == "interactive_prop":
        return {
            "bbox_m": [0.65, 0.85, 0.45],
            "defaultGrasp": None,
            "parts": [
                {"name": "static_housing", "primitive": "createBeveledBox", "note": "Beveled frame/casing anchored to floor or wall"},
                {"name": "moving_leaf_or_drawer", "primitive": "createLocalHingePivot", "note": "Pivot placed right on hinge edge or slide rail"},
                {"name": "handle_or_knob", "primitive": "createTubeStroke", "note": "Ergonomic grab hardware for character IK reach"},
                {"name": "status_display_or_led", "primitive": "makeClampedEmissiveMat", "note": "HDR-clamped (<=2.0) LED or Canvas UI screen"},
            ],
        }
    if category == "vehicle_prop":
        return {
            "bbox_m": [1.85, 1.55, 4.1],
            "defaultGrasp": None,
            "parts": [
                {"name": "lofted_chassis_hull", "primitive": "createLoftedBodyGeometry", "note": "Multi-station silhouette shell with wheel cutouts"},
                {"name": "hollow_pillar_cabin", "primitive": "createTubeStroke", "note": "A/B/C structural pillars + clear glass (opacity 0.22)"},
                {"name": "wheels_and_spokes", "primitive": "createWheelAssembly", "note": "Spinning lathe tires + spoked rims + stationary calipers"},
                {"name": "interior_seats_dash", "primitive": "createBeveledBox", "note": "Dashboard, steering wheel, seats & seated driver"},
                {"name": "headlights_mirrors", "primitive": "createRecessedHeadlightAssembly", "note": "Proud LED lights, wipers, mirrors & plate texture"},
            ],
        }
    if category == "special_prop":
        return {
            "bbox_m": [0.42, 0.48, 0.42],
            "defaultGrasp": "bar_grip",
            "gripAnchor": [0.0, 0.08, 0.0],
            "parts": [
                {"name": "hero_core_body", "primitive": "createExtrudedShape", "note": "High-detail beveled silhouette (LOD0 hero quality)"},
                {"name": "trim_rings_and_filigree", "primitive": "TorusGeometry", "note": "Metallic brass/gold collars framing the core"},
                {"name": "rune_or_energy_core", "primitive": "makeClampedEmissiveMat", "note": "Pulsing HDR-clamped (<=2.0) shader core"},
                {"name": "fx_particle_emitter", "primitive": "createSoftParticlePool", "note": "Additive magic dust / spark trail socketed to tip"},
            ],
        }
    return {
        "bbox_m": [0.32, 0.36, 0.32],
        "defaultGrasp": "medium_wrap" if category == "hand_prop" else None,
        "gripAnchor": [0.0, 0.08, 0.0] if category == "hand_prop" else None,
        "parts": [
            {"name": "primary_silhouette", "primitive": "createLathedPart", "note": "Recognizable real-world outer form (zero raw box!)"},
            {"name": "secondary_assembly", "primitive": "createExtrudedShape", "note": "Contrasting sculpted flange, fin, collar or mount"},
            {"name": "handle_or_trim", "primitive": "createTubeStroke", "note": "Curved handle, bracket, cable or strap connector"},
            {"name": "surface_decal_or_hardware", "primitive": "makePropCanvasTex", "note": "Crisp logo, dial, wood grain or brass fastener"},
        ],
    }


def _build_scaffold_js(slug: str, camel: str, category: str, anatomy: dict, interactive: bool, emissive: bool) -> str:
    is_hand = category == "hand_prop" or (category == "special_prop" and bool(anatomy.get("gripAnchor")))
    lines = [
        f"// Custom Real-Shape Prop: {slug} ({category}) — generated by studio_plan_new_prop (v7.6.0)",
        "import {",
        "  attachPropContactAO, createBeveledBox, createExtrudedShape, createLathedPart,",
        "  createLocalHingePivot, createSoftParticlePool, createTubeStroke, disposePropGroup,",
        "  makeClampedEmissiveMat, makeClearGlassMat, makeGlazeMat, makeMatteMat, makeMetalMat,",
        "  makePropCanvasTex, snapPropToSurface, wrapAsHandPropRoot,",
        "} from './prop_core.js';",
        "",
        f"export function create{camel}Prop(THREE, opts = {{}}) {{",
        "  const g = new THREE.Group();",
        f"  g.name = '{category}_{slug}';",
        "  const bodyMat = makeMatteMat(THREE, opts.color || '#6d7785', 'stone');",
        "  const accentMat = makeMetalMat(THREE, opts.accentHex || '#c8a248');",
    ]
    if emissive:
        lines.append("  const glowMat = makeClampedEmissiveMat(THREE, '#7ef0ff', '#28c8ff', 1.45);")
    if interactive:
        lines.append("  const actionPivot = createLocalHingePivot(THREE, 'action_hinge', [0, 0.25, 0], 'y');")
        lines.append("  g.add(actionPivot);")
    for p in anatomy["parts"]:
        nm = _slug(p["name"])
        lines.append(f"  // TODO({p['primitive']}): {p['note']} -> mesh '{nm}'")
    lines.append("  const base = createLathedPart(THREE, [[0.001, 0], [0.06, 0], [0.055, 0.14], [0.001, 0.14]], 16, bodyMat);")
    lines.append("  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 8, 18).rotateX(Math.PI * 0.5), accentMat);")
    lines.append("  trim.position.y = 0.08;")
    lines.append("  const handle = createTubeStroke(THREE, [[0.05, 0.04, 0], [0.09, 0.07, 0], [0.05, 0.12, 0]], 0.008, accentMat, 10, 6);")
    if emissive:
        lines.append("  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.025, 0), glowMat); core.position.y = 0.16; g.add(core);")
    lines.append("  g.add(base, trim, handle);")
    if is_hand:
        ga = anatomy.get("gripAnchor") or [0.0, 0.06, 0.0]
        grasp = anatomy.get("defaultGrasp") or "medium_wrap"
        lines.append(f"  const propRoot = wrapAsHandPropRoot(THREE, g, {{ id: '{slug}', gripAnchor: {ga}, defaultGrasp: '{grasp}' }});")
        lines.append(f"  return {{ id: '{slug}', category: '{category}', group: propRoot, propRoot, gripAnchor: {ga}, defaultGrasp: '{grasp}', setState: () => {{}}, update: () => {{}}, dispose: () => disposePropGroup(propRoot) }};")
    else:
        lines.append("  attachPropContactAO(THREE, g, 0.28, 0.28, 0.26);")
        lines.append("  snapPropToSurface(THREE, g, opts.surfaceY ?? 0);")
        lines.append(f"  return {{ id: '{slug}', category: '{category}', group: g, setState: () => {{}}, update: () => {{}}, dispose: () => disposePropGroup(g) }};")
    lines.append("}")
    return "\n".join(lines) + "\n"


def tool_plan_new_prop(args: dict) -> dict:
    """Reuse-first planner & real-shape multi-part blueprint generator for ANY future topic prop."""
    prop_name = str(args.get("prop_name") or args.get("name") or "").strip()
    if not prop_name:
        return {"ok": False, "error": "prop_name is required."}
    category = str(args.get("category") or "hand_prop").strip().lower()
    if category not in VALID_PROP_CATEGORIES:
        return {"ok": False, "error": f"Invalid category '{category}'. Choose one of: {list(VALID_PROP_CATEGORIES)}"}
    desc = str(args.get("description") or "").strip()
    parts_hint = list(args.get("parts_hint") or [])
    interactive = bool(args.get("interactive", category == "interactive_prop"))
    emissive = bool(args.get("emissive", category == "special_prop"))
    assets_dir = os.path.abspath(args.get("assets_dir") or ASSETS_DIR)

    slug = _slug(prop_name)
    camel = _camel(slug)
    existing = _match_existing(f"{prop_name} {desc}", assets_dir)
    anatomy = _pick_anatomy(prop_name, desc, category, parts_hint)
    bbox = list(args.get("dimensions_m") or anatomy["bbox_m"])
    if len(bbox) != 3:
        bbox = list(anatomy["bbox_m"])

    scaffold_js = _build_scaffold_js(slug, camel, category, anatomy, interactive, emissive)
    written_to = None
    out_path = args.get("write_scaffold_path")
    if out_path:
        abs_out = os.path.abspath(str(out_path))
        if not abs_out.endswith(".js"):
            return {"ok": False, "error": "write_scaffold_path must end with .js"}
        os.makedirs(os.path.dirname(abs_out), exist_ok=True)
        with open(abs_out, "w", encoding="utf-8") as f:
            f.write(scaffold_js)
        written_to = abs_out

    return {
        "ok": True,
        "prop_id": slug,
        "category": category,
        "reuse_matches": existing,
        "recommendation": "REUSE_EXISTING" if existing and existing[0]["score"] >= 2 else "BUILD_CUSTOM_MULTI_PART",
        "skill_guide": "props/new_prop_builder_skill.md",
        "blueprint": {
            "id": slug,
            "category": category,
            "bbox_m": bbox,
            "pivot": "grip_anchor" if category == "hand_prop" else ("hinge_edge" if interactive else "bottom_center"),
            "defaultGrasp": anatomy.get("defaultGrasp"),
            "gripAnchor": anatomy.get("gripAnchor"),
            "subparts": anatomy["parts"],
            "material_rules": {
                "matte_surfaces": "makeMatteMat() -> enforceDielectricMatte",
                "wet_or_glaze": "makeGlazeMat() -> clearcoat <= 0.62, clearcoatRoughness >= 0.16",
                "glow_or_led": "makeClampedEmissiveMat() -> emissiveIntensity <= 2.0",
                "glass_or_water": "makeClearGlassMat() -> depthWrite: false, ior: 1.33..1.50",
            },
            "visual_qa_angles": ["front", "three_quarter_hero", "side_profile", "top_or_closeup"],
            "audit_gates": ["[RULE-075] zero single-box geometry", "[RULE-085] anti-mirage/god-ray clamp", "[RULE-086] prop taxonomy, pivot & gripAnchor"],
        },
        "scaffold_js": scaffold_js,
        "written_to": written_to,
    }
