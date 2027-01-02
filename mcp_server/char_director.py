"""Story-Based 3D Character Director, Review, Approval & Identity Lock (`mcp_server/char_director.py` v10.1).

Mandatory production workflow:
  VIDEO TOPIC -> REQUIREMENT ANALYSIS -> PROFILE GENERATION -> CHARACTER SHEETS ->
  AUTOMATED + VISUAL QA -> USER REVIEW -> APPROVAL / REVISION -> CHARACTER_LOCK.JSON ->
  STORYBOARD / SCENE / RENDER PRODUCTION (NO APPROVAL = NO PRODUCTION!).
"""

import copy
from datetime import datetime, timezone
import hashlib
import json
import os
import re
from .storyboard import compute_cast_signature

BODY_ROTATION = [
    "heavy", "tall_lean", "slim", "muscular", "athletic", "short_stocky",
    "slightly_heavy", "pear_shaped", "broad_shouldered", "round_bodied", "very_slim", "obese", "average",
]
HAIR_MALE = ["messy", "spiky", "side_part", "undercut", "quiff", "crew_cut", "slick_back", "short", "curly", "afro", "middle_part", "receding", "bald", "buzz"]
HAIR_FEMALE = ["ponytail", "low_ponytail", "high_ponytail", "bun", "low_bun", "top_knot", "bob", "braided", "double_braid", "long", "long_layered", "wavy", "curls", "pigtails", "very_long"]
TOP_ROTATION = [
    "shirt_half", "formal_shirt", "tunic", "denim_jacket", "kurta", "short_kurta", "cardigan",
    "sleeveless_top", "sweater", "blazer", "polo", "winter_coat", "nehru_jacket", "waistcoat",
    "leather_jacket", "varsity_jacket", "zip_hoodie", "police_uniform", "security_uniform",
    "sports_jersey", "raincoat",
]
BOT_ROTATION = [
    "straight_trousers", "slim_jeans", "regular_jeans", "pleated_skirt", "joggers", "pajamas",
    "skirt_long", "cargo_pants", "chinos", "formal_pants", "wide_leg_pants", "salwar", "dhoti",
    "knee_shorts", "school_shorts",
]
SHOE_ROTATION = [
    "sandals", "running_shoes", "sports_shoes", "slippers", "sneakers", "traditional_jutti",
    "loafers", "ankle_boots", "formal_shoes", "leather_shoes", "school_shoes", "boots",
]
TOP_COLORS = ["#e8d4ad", "#4c88c4", "#e07a96", "#2f7a60", "#f2e8d2", "#9c7eb8", "#4c5c40", "#c95b42", "#4f7bb0", "#d49a3a"]
BOT_COLORS = ["#524b42", "#364b6e", "#3d4f78", "#474c5e", "#5c5468", "#3a3d42", "#4e5c4a", "#5c4a3e"]

_CHARACTER_HINT_RE = re.compile(
    r"\b(shopkeeper|dukandaar|merchant|halwai|bachcha|bachchi|kid|child|school|student|college|toddler|baby|infant|shishu|tween|teen|teenager|kishor|"
    r"elderly|old|senior|grandma|grandpa|granny|dada(?:ji)?|dadi(?:ji)?|nana(?:ji)?|nani(?:ji)?|babaji|buddha|buddhi|buzurg|"
    r"man|male|boy|ladka|aadmi|woman|lady|female|girl|mahila|aurat|uncle|aunty|father|mother|maa|pita|mom|dad|sister|behen|brother|bhai|bride|homemaker|housewife|"
    r"doctor|scientist|teacher|boss|mayor|officer|inspector|police|security|guard|watchman|kaka|general|army|soldier|monk|fisherman|coach|chef|farmer|kisan|driver|pilot|delivery|mechanic|worker|businessman|executive|secretary|neighbor|neighbour|friend|dost|villain|rival|"
    r"fat|mota|moti|heavy|obese|chubby|plump|slim|patla|patli|thin|lean|athletic|fit|tall|lamba|lambi|short|chhota|chhoti|muscular|pehlwan|bodybuilder|stocky|broad|pear|round|"
    r"saree|sari|kurta|uniform|suit|blazer|dress|gown|lehenga|hoodie|varsity|nehru|waistcoat|raincoat|jersey)\b"
)

_LOCKED_IDENTITY_KEYS = (
    "id", "ageGroup", "genderPresentation", "bodyType", "heightProfile", "bodyProportions",
    "faceStyle", "faceIdentity", "skinTone", "hair", "wardrobe", "fabrics", "topColor", "bottomColor",
    "innerColor", "accentColor", "shoeColor", "accessories", "profession", "postureStyle", "childSafe", "version",
)


def canonical_char_hash(ch: dict) -> str:
    """Deterministic SHA-256 sealing a character's visual identity (ignores transient scene expr)."""
    payload = {k: ch.get(k) for k in _LOCKED_IDENTITY_KEYS if k in ch}
    blob = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()


def _now_utc() -> str:
    return datetime.now(timezone.utc).isoformat()


def _infer_fabrics(top: str, bottom: str, full_outfit: str | None, footwear: str) -> dict:
    te = str(full_outfit or top or "cotton").lower()
    be = str(full_outfit or bottom or "cotton").lower()
    fe = str(footwear or "sneakers").lower()
    top_f = (
        "silk" if ("saree" in te or "lehenga" in te)
        else "denim" if "denim" in te
        else "leather" if "leather" in te
        else "wool" if any(k in te for k in ("winter_coat", "blazer", "suit_coat"))
        else "knit" if any(k in te for k in ("sweater", "cardigan"))
        else "linen" if "kurta" in te
        else "polyester" if any(k in te for k in ("sleeveless", "polo"))
        else "traditional" if "tunic" in te
        else "cotton"
    )
    bot_f = (
        "silk" if ("saree" in be or "lehenga" in be)
        else "denim" if "jeans" in be
        else "linen" if any(k in be for k in ("dhoti", "pajamas", "salwar"))
        else "wool" if any(k in be for k in ("skirt_long", "skirt_midi", "pleated_skirt", "formal_pants"))
        else "polyester" if "joggers" in be
        else "cotton"
    )
    shoe_f = "leather" if any(k in fe for k in ("boots", "formal", "leather", "loafers", "sandals", "slippers")) else "polyester"
    return {"top": top_f, "bottom": bot_f, "footwear": shoe_f}


def _is_hero_only(text: str) -> bool:
    s = str(text or "").strip().lower()
    if not s:
        return True
    has_other_role = bool(_CHARACTER_HINT_RE.search(s))
    if re.search(r"\b(default hero|purple hero|only hero|hero v2|same hero)\b", s) and not has_other_role:
        return True
    return not has_other_role


def _design_single_role(desc: str, idx: int, seed_offset: int = 0) -> dict:
    s = str(desc or "").lower()
    cid = f"CHAR-{re.sub(r'[^A-Z0-9]+', '_', desc.upper()).strip('_')[:12] or 'ROLE'}-{idx:03d}"

    age_group = "young_adult"
    if re.search(r"\b(toddler|baby|infant|shishu)\b", s):
        age_group = "toddler"
    elif re.search(r"\b(young child|bachchi|bachcha|kid|child|school ?boy|school ?girl|student kid|chhoti|chhota)\b", s):
        age_group = "young_child"
    elif re.search(r"\b(older child|tween)\b", s):
        age_group = "older_child"
    elif re.search(r"\b(teen|teenager|kishor|high school)\b", s):
        age_group = "teenager"
    elif re.search(r"\b(college girl|college boy|college student|university)\b", s):
        age_group = "young_adult"
    elif re.search(r"\b(elderly|old|senior|grandma|grandpa|granny|dada(?:ji)?|dadi(?:ji)?|nana(?:ji)?|nani(?:ji)?|babaji|buddha|buddhi|buzurg)\b", s):
        age_group = "elderly"
    elif re.search(r"\b(middle[- ]aged|uncle|aunty|dukandaar|shopkeeper|father|mother|maa|pita|boss|mayor|teacher|doctor|officer|inspector|police|guard|watchman|kaka|neighbor|neighbour|businessman|secretary|homemaker|housewife)\b", s):
        age_group = "middle_aged"

    gender = "neutral"
    if re.search(r"\b(woman|lady|female|girl|bachchi|mahila|aurat|dadi(?:ji)?|nani(?:ji)?|aunty|mother|maa|mom|granny|bride|behen|sister|homemaker|housewife|wife)\b", s):
        gender = "female"
    elif re.search(r"\b(man|male|boy|ladka|aadmi|dada(?:ji)?|nana(?:ji)?|babaji|uncle|father|pita|dukandaar|shopkeeper|general|monk|soldier|fisherman|guard|watchman|kaka|businessman|husband)\b", s):
        gender = "male"

    body_type = "average"
    if re.search(r"\b(very fat|very heavy|obese)\b", s):
        body_type = "obese"
    elif re.search(r"\b(fat|mota|moti|gol matol)\b", s):
        body_type = "fat"
    elif re.search(r"\b(heavy)\b", s):
        body_type = "heavy"
    elif re.search(r"\b(slightly heavy|chubby|plump)\b", s):
        body_type = "slightly_heavy"
    elif re.search(r"\b(muscular|gym|strong|pehlwan|bodybuilder)\b", s):
        body_type = "muscular"
    elif re.search(r"\b(athletic|fit|sporty)\b", s):
        body_type = "athletic"
    elif re.search(r"\b(stocky)\b", s):
        body_type = "short_stocky"
    elif re.search(r"\b(tall.*slim|lanky|lamba.*patla)\b", s):
        body_type = "tall_lean"
    elif re.search(r"\b(very slim|skinny)\b", s):
        body_type = "very_slim"
    elif re.search(r"\b(slim|patla|patli|thin|lean)\b", s):
        body_type = "slim"
    elif re.search(r"\b(broad)\b", s):
        body_type = "broad_shouldered"
    elif re.search(r"\b(pear)\b", s):
        body_type = "pear_shaped"
    elif re.search(r"\b(round)\b", s):
        body_type = "round_bodied"

    height_profile = "tall" if re.search(r"\b(tall|lamba|lambi)\b", s) else ("short" if re.search(r"\b(short|chhota|chhoti|naata)\b", s) else "average")

    top, bottom, full_outfit, footwear = "tshirt", "regular_jeans", None, "sneakers"
    hair = "ponytail" if gender == "female" else "short"
    facial_hair = "clean_shaven"
    accessories = []
    profession = None
    posture_style = "stooped" if age_group == "elderly" else ("confident" if body_type in ("muscular", "athletic") else "neutral")
    personality = "relatable, expressive"
    social_bg = "everyday modern setting"
    face_shapes = ["round", "oval", "square", "broad", "soft", "long", "narrow", "angular"]
    eye_shapes = ["oval", "almond", "round", "hooded", "sharp", "wide", "droopy"]
    brow_shapes = ["straight", "arched", "thick", "thin", "angled", "soft"]
    mouth_shapes = ["neutral", "wide", "compact", "upturned", "downturned"]
    ear_shapes = ["round", "prominent", "small", "pointed"]
    fi_h = (idx - 1 + seed_offset)
    face_id = {
        "faceShape": face_shapes[fi_h % len(face_shapes)],
        "eyeShape": eye_shapes[(fi_h * 2 + (1 if gender == "female" else 0)) % len(eye_shapes)],
        "browShape": brow_shapes[(fi_h + (1 if gender == "female" else 0)) % len(brow_shapes)],
        "mouthShape": mouth_shapes[fi_h % len(mouth_shapes)],
        "earShape": ear_shapes[fi_h % len(ear_shapes)],
        "lipDetail": (gender == "female" and age_group not in ("toddler", "young_child", "older_child")),
        "distinctiveFeatures": [],
    }
    if re.search(r"\b(police|cop|inspector|constable)\b", s):
        profession, posture_style = "police_officer", "authoritative"
        top, bottom, footwear = "police_uniform", "formal_pants", "boots"
        hair = "bun" if gender == "female" else "crew_cut"
        facial_hair = "moustache" if gender == "male" else "clean_shaven"
        accessories = ["police_cap", "belt", "watch", "badge"] + (["earrings", "headset"] if gender == "female" else [])
        face_id.update({"faceShape": "square", "eyeShape": "sharp", "browShape": "angled"})
        personality, social_bg = "authoritative, vigilant", "law enforcement"
    elif re.search(r"\b(security|guard|watchman|chowkidar)\b", s):
        profession, posture_style = "security_guard", "grounded"
        top, bottom, footwear, hair, facial_hair = "security_uniform", "formal_pants", "leather_shoes", "elderly_grey", "moustache"
        accessories = ["guard_cap", "belt", "watch", "whistle_lanyard"]
        face_id.update({"faceShape": "broad", "eyeShape": "hooded", "browShape": "thick"})
        personality, social_bg = "dutiful, experienced", "building security"
    elif re.search(r"\b(delivery|mechanic|worker|courier|handyman)\b", s):
        profession, posture_style = "delivery_worker", "grounded"
        top, bottom, footwear, hair, facial_hair = "zip_hoodie", "cargo_pants", "boots", "buzz", "short_beard"
        accessories = ["beanie", "belt"]
        face_id.update({"faceShape": "square", "browShape": "thick"})
        personality, social_bg = "street-smart, agile", "city logistics"
    elif re.search(r"\b(businessman|executive|secretary|manager|corporate|boss|broker)\b", s):
        profession, posture_style = "businessman", "confident"
        top, bottom, footwear, hair, facial_hair = "nehru_jacket", "chinos", "loafers", "side_part", "stubble"
        accessories = ["round_glasses", "watch", "belt"]
        face_id.update({"faceShape": "broad", "browShape": "thick", "mouthShape": "wide"})
        personality, social_bg = "composed, sharp", "corporate office / society"
    elif re.search(r"\b(neighbor|neighbour|padosi|resident)\b", s):
        profession, posture_style = "neighbor", "relaxed"
        top, bottom, footwear, hair, facial_hair = "short_kurta", "pajamas", "slippers", "receding", "handlebar_moustache"
        face_id.update({"faceShape": "round", "eyeShape": "hooded", "earShape": "prominent"})
        personality, social_bg = "curious, outspoken", "apartment residential block"
    elif re.search(r"\b(dukandaar|shopkeeper|merchant|halwai)\b", s):
        profession = "shopkeeper"
        top, bottom, footwear, hair, facial_hair = "shirt_half", "straight_trousers", "sandals", "messy", "moustache"
        accessories = ["watch", "belt"]
        personality, social_bg = "friendly, practical", "local neighborhood market"
    elif re.search(r"\b(school|student|uniform)\b", s) and age_group != "young_adult":
        profession = "student"
        top, bottom, footwear = "school_uniform_top", ("pleated_skirt" if gender == "female" else "school_shorts"), "school_shoes"
        hair = "double_braid" if gender == "female" else "fringe"
        accessories = ["backpack"]
        personality, social_bg = "curious, energetic", "school campus"
    elif re.search(r"\b(college girl|college boy|college student)\b", s):
        profession = "college_student"
        top = "hoodie" if gender == "female" else "varsity_jacket"
        bottom = "regular_jeans" if gender == "female" else "joggers"
        footwear = "sneakers" if gender == "female" else "running_shoes"
        hair = "ponytail" if gender == "female" else "curly"
        accessories = ["square_glasses"] if gender == "female" else []
        personality, social_bg = "observant, modern", "college campus"
    elif re.search(r"\b(saree|sari)\b", s):
        full_outfit, top, bottom, footwear, hair = "saree", "saree_blouse", "saree_drape", "slippers", "bun"
        accessories = ["bindi", "earrings", "necklace"]
        personality, social_bg = "warm, dignified", "traditional household"
    elif re.search(r"\b(kurta|traditional|indian|homemaker|housewife)\b", s):
        top = "kurta"
        bottom = "salwar" if gender == "female" else "pajamas"
        footwear = "traditional_jutti"
        hair = "braided" if gender == "female" else "side_part"
        if gender == "female":
            accessories = ["bindi", "earrings", "necklace"]
        personality, social_bg = "grounded, traditional", "village / family setting"
    elif re.search(r"\b(doctor|scientist|lab)\b", s):
        profession = "doctor"
        top, bottom, footwear, hair = "winter_coat", "formal_pants", "leather_shoes", "bob"
        accessories = ["square_glasses"]
        personality, social_bg = "analytical, calm", "clinic / laboratory"
    elif re.search(r"\b(general|army|soldier)\b", s):
        profession = "soldier"
        top, bottom, footwear, hair, facial_hair = "formal_shirt", "cargo_pants", "boots", "crew_cut", "moustache"
        accessories = ["officer_cap", "belt"]
        personality, social_bg = "authoritative, disciplined", "uniformed service"
    elif age_group == "elderly":
        if gender == "female":
            top, bottom, footwear, hair, accessories = "cardigan", "skirt_long", "loafers", "curls", ["round_glasses", "pearls"]
        else:
            top, bottom, footwear, hair, facial_hair, accessories = "kurta", "pajamas", "traditional_jutti", "receding", "walrus_moustache", ["round_glasses"]
        personality, social_bg = "wise, gentle", "senior family elder"
    elif gender == "female":
        top, bottom, footwear, hair, accessories = "tunic", "pleated_skirt", "sandals", "ponytail", ["earrings"]
        personality, social_bg = "expressive, cheerful", "everyday community"
    elif body_type in ("muscular", "athletic"):
        top, bottom, footwear, hair, facial_hair, accessories = "sports_jersey", "joggers", "sports_shoes", "quiff", "short_beard", ["watch", "belt"]
        personality, social_bg = "focused, athletic", "gym / training setting"
    elif age_group == "teenager":
        top, bottom, footwear, hair, accessories = "varsity_jacket", "joggers", "running_shoes", "bob" if gender == "female" else "curly", ["backpack"]
        personality, social_bg = "bold, energetic", "high school youth"

    if re.search(r"\bnehru jacket\b", s):
        top = "nehru_jacket"
    elif re.search(r"\bwaistcoat\b", s):
        top = "waistcoat"
    elif re.search(r"\bvarsity jacket\b", s):
        top = "varsity_jacket"
    elif re.search(r"\bzip hoodie\b", s):
        top = "zip_hoodie"
    elif re.search(r"\bhoodie\b", s):
        top = "hoodie"
    elif re.search(r"\braincoat\b", s):
        top = "raincoat"
    elif re.search(r"\bsports jersey\b", s):
        top = "sports_jersey"

    child_safe = age_group in ("toddler", "young_child", "older_child")
    if child_safe:
        facial_hair = "clean_shaven"
    face_style = "zoe_sparkle" if (gender == "female" or age_group in ("toddler", "young_child")) else ("sacha_rival" if age_group in ("middle_aged", "elderly") else "lucas_chill")
    cidx = (idx - 1 + seed_offset) % len(TOP_COLORS)
    hairline = "receding" if hair in ("receding", "balding", "partially_bald", "elderly_grey", "elderly_thin") else ("high" if age_group == "elderly" else "normal")

    return {
        "id": cid,
        "name": desc.strip()[:40],
        "role": desc.strip()[:80],
        "profession": profession,
        "postureStyle": posture_style,
        "ageGroup": age_group,
        "genderPresentation": gender,
        "bodyType": body_type,
        "heightProfile": height_profile,
        "facialStructure": f"toi_v9_{face_id['faceShape']}",
        "faceIdentity": face_id,
        "skinTone": "#f0c8a8" if profession in ("police_officer", "security_guard", "delivery_worker", "businessman", "neighbor") else "#faf8fc",
        "faceStyle": face_style,
        "hair": {
            "style": hair,
            "color": "#cfd3db" if (age_group == "elderly" or hair == "elderly_grey") else "#3a261f",
            "length": 1.0,
            "volume": 1.0,
            "hairline": hairline,
            "facialHair": facial_hair,
        },
        "wardrobe": {
            "top": top,
            "bottom": bottom,
            "fullOutfit": full_outfit,
            "footwear": footwear,
        },
        "fabrics": _infer_fabrics(top, bottom, full_outfit, footwear),
        "topColor": TOP_COLORS[cidx],
        "bottomColor": BOT_COLORS[(idx - 1 + seed_offset) % len(BOT_COLORS)],
        "accessories": accessories,
        "personality": personality,
        "socialBackground": social_bg,
        "expressionNeeds": ["happy", "surprised", "determined", "friendly"],
        "animationNeeds": ["idle", "walk", "gesture", "lip_sync"],
        "justification": f"Matched story role '{desc.strip()[:60]}' -> {age_group}/{body_type} ({profession or 'general'}) with {top}+{bottom}, hair={hair}, face={face_id['faceShape']}/{face_id['eyeShape']}.",
        "childSafe": child_safe,
        "version": 1,
        "approval_status": "PENDING_REVIEW",
        "qa_status": "PENDING",
        "technical_qa_status": "PENDING",
        "visual_qa_status": "PENDING",
        "validation_warnings": [],
        "qa_issues": [],
        "sheet_paths": {},
    }


def _diversify_collision(ch: dict, used_sigs: set, salt: int) -> dict:
    """Resolve structural duplicate by changing body/hair/outfit/shoe — NEVER color alone!"""
    out = copy.deepcopy(ch)
    for step in range(len(BODY_ROTATION)):
        k = (salt + step) % len(BODY_ROTATION)
        out["bodyType"] = BODY_ROTATION[k]
        pool = HAIR_FEMALE if out.get("genderPresentation") == "female" else HAIR_MALE
        out["hair"]["style"] = pool[(salt + step) % len(pool)]
        if not out["wardrobe"].get("fullOutfit"):
            out["wardrobe"]["top"] = TOP_ROTATION[(salt + step) % len(TOP_ROTATION)]
            out["wardrobe"]["bottom"] = BOT_ROTATION[(salt + step) % len(BOT_ROTATION)]
        out["wardrobe"]["footwear"] = SHOE_ROTATION[(salt + step) % len(SHOE_ROTATION)]
        out["fabrics"] = _infer_fabrics(out["wardrobe"]["top"], out["wardrobe"]["bottom"], out["wardrobe"].get("fullOutfit"), out["wardrobe"]["footwear"])
        sig = compute_cast_signature(out)
        if sig not in used_sigs:
            return out
    return out


def validate_cast_uniqueness(cast: list[dict]) -> dict:
    """Validate structural uniqueness across a cast list (flags exact dupes & color-only clones)."""
    seen = {}
    duplicates = []
    signatures = []
    for ch in cast:
        sig = compute_cast_signature(ch)
        signatures.append({"id": ch.get("id"), "signature": sig})
        if sig in seen:
            duplicates.append({
                "id_a": seen[sig],
                "id_b": ch.get("id"),
                "reason": "STRUCTURAL_DUPLICATE_OR_COLOR_ONLY_CLONE",
                "signature": sig,
            })
        else:
            seen[sig] = ch.get("id")
    return {
        "ok": len(duplicates) == 0,
        "count": len(cast),
        "unique_signatures": len(seen),
        "duplicates": duplicates,
        "signatures": signatures,
    }


def _cast_path(project_dir: str) -> str:
    return os.path.join(os.path.abspath(project_dir), "character_cast.json")


def _lock_path(project_dir: str) -> str:
    return os.path.join(os.path.abspath(project_dir), "character_lock.json")


def _load_cast_doc(project_dir: str) -> dict:
    p = _cast_path(project_dir)
    if not os.path.isfile(p):
        raise FileNotFoundError(f"character_cast.json missing in {project_dir}; run studio_design_cast first.")
    with open(p, "r", encoding="utf-8") as f:
        return json.load(f)


def _registry_path(project_dir: str) -> str:
    return os.path.join(os.path.abspath(project_dir), "character_registry.json")


def _save_cast_doc(project_dir: str, doc: dict) -> str:
    os.makedirs(os.path.abspath(project_dir), exist_ok=True)
    p = _cast_path(project_dir)
    doc["updated_at_utc"] = _now_utc()
    with open(p, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2, ensure_ascii=False)
    # Sync persistent Character Identity Registry (`character_registry.json`) for cross-scene reuse!
    reg = {
        "schema_version": "11.0.0",
        "updated_at_utc": doc["updated_at_utc"],
        "topic": doc.get("topic") or "",
        "lock_status": doc.get("lock_status", "PENDING_USER_APPROVAL"),
        "characters": {
            c["id"]: {
                "id": c["id"],
                "name": c.get("name"),
                "role": c.get("role"),
                "profession": c.get("profession"),
                "postureStyle": c.get("postureStyle"),
                "ageGroup": c.get("ageGroup"),
                "bodyType": c.get("bodyType"),
                "heightProfile": c.get("heightProfile"),
                "faceIdentity": c.get("faceIdentity"),
                "hair": c.get("hair"),
                "wardrobe": c.get("wardrobe"),
                "fabrics": c.get("fabrics"),
                "accessories": c.get("accessories"),
                "validation_warnings": c.get("validation_warnings", []),
                "sheet_paths": c.get("sheet_paths", {}),
                "design_version": c.get("version", 1),
                "technical_qa_status": c.get("technical_qa_status", c.get("qa_status", "PENDING")),
                "visual_qa_status": c.get("visual_qa_status", "PENDING"),
                "approval_state": c.get("approval_status", "PENDING_REVIEW"),
                "revision_history": c.get("revision_history", []),
                "identity_sha256": canonical_char_hash(c),
            }
            for c in (doc.get("cast") or [])
        },
    }
    with open(_registry_path(project_dir), "w", encoding="utf-8") as rf:
        json.dump(reg, rf, indent=2, ensure_ascii=False)
    return p


def _invalidate_lock(project_dir: str):
    lp = _lock_path(project_dir)
    if os.path.isfile(lp):
        os.remove(lp)


def _write_character_lock(project_dir: str, doc: dict, approved_by: str = "user") -> dict:
    cast = doc.get("cast") or []
    chars_sha = {ch["id"]: canonical_char_hash(ch) for ch in cast}
    lock = {
        "schema_version": "10.1.0",
        "locked_at_utc": _now_utc(),
        "approved_by": approved_by,
        "topic": doc.get("topic") or "",
        "cast_count": len(cast),
        "all_approved": True,
        "characters_sha256": chars_sha,
        "characters": {ch["id"]: copy.deepcopy(ch) for ch in cast},
    }
    lp = _lock_path(project_dir)
    with open(lp, "w", encoding="utf-8") as f:
        json.dump(lock, f, indent=2, ensure_ascii=False)
    doc["lock_status"] = "LOCKED"
    doc["character_lock_path"] = lp
    return lock


def _default_hero_entry() -> dict:
    hero = {
        "id": "CHAR-HERO-DEFAULT",
        "name": "Purple Hero v2",
        "role": "Default main host/hero",
        "preset": "hero",
        "isDefaultHero": True,
        "ageGroup": "young_adult",
        "genderPresentation": "neutral",
        "bodyType": "average",
        "heightProfile": "average",
        "facialStructure": "round_chibi_toi_v9",
        "skinTone": "#faf8fc",
        "faceStyle": "lucas_chill",
        "hair": {"style": "none", "facialHair": "clean_shaven"},
        "wardrobe": {"top": "hoodie", "bottom": "regular_jeans", "footwear": "skate_sneaker"},
        "fabrics": {"top": "cotton", "bottom": "cotton", "footwear": "polyester"},
        "accessories": [],
        "childSafe": False,
        "version": 1,
        "approval_status": "APPROVED_DEFAULT",
        "qa_status": "PASS",
        "qa_issues": [],
        "sheet_paths": {},
    }
    hero["signature"] = compute_cast_signature(hero)
    return hero


def tool_design_cast(args: dict) -> dict:
    """Analyze story/topic/roles, emit unique 3D specs & persist `PENDING_REVIEW` cast if `project_dir` supplied."""
    topic = str(args.get("topic") or args.get("script") or "").strip()
    roles_in = list(args.get("roles") or [])
    include_hero = bool(args.get("include_hero", False))
    project_dir = args.get("project_dir")

    if not roles_in and _is_hero_only(topic):
        hero = _default_hero_entry()
        res = {
            "ok": True,
            "used_default_hero": True,
            "lock_status": "DEFAULT_HERO_ONLY",
            "cast": [hero],
            "uniqueness": validate_cast_uniqueness([hero]),
            "note": "No special character requirement detected — keeping Purple Hero v2 unchanged.",
        }
        if project_dir:
            _save_cast_doc(project_dir, {
                "schema_version": "10.1.0",
                "topic": topic,
                "used_default_hero": True,
                "lock_status": "DEFAULT_HERO_ONLY",
                "cast": [hero],
            })
            res["character_cast_path"] = _cast_path(project_dir)
        return res

    if not roles_in:
        raw_parts = [p.strip() for p in re.split(r"\b(?:aur|and|vs\.?|saath)\b|[,;\n]+", topic, flags=re.IGNORECASE) if p.strip()]
        # Split on "with" ONLY when the trailing clause introduces another character role (not a trait like "with moustache" / "with glasses"!)
        parts = []
        for rp in raw_parts:
            sub = [s.strip() for s in re.split(r"\bwith\b", rp, flags=re.IGNORECASE) if s.strip()]
            if len(sub) > 1 and all(_CHARACTER_HINT_RE.search(s.lower()) for s in sub):
                parts.extend(sub)
            else:
                parts.append(rp)
        roles_in = parts[:12] if parts else [topic]

    cast = []
    used_sigs = set()
    if include_hero:
        hero = _default_hero_entry()
        cast.append(hero)
        used_sigs.add(compute_cast_signature(hero))

    for i, role in enumerate(roles_in, 1):
        if isinstance(role, dict):
            spec = copy.deepcopy(role)
            spec.setdefault("version", 1)
            spec.setdefault("approval_status", "PENDING_REVIEW")
            spec.setdefault("qa_status", "PENDING")
            spec.setdefault("qa_issues", [])
            spec.setdefault("sheet_paths", {})
            spec.setdefault("fabrics", _infer_fabrics(
                (spec.get("wardrobe") or {}).get("top", "cotton"),
                (spec.get("wardrobe") or {}).get("bottom", "cotton"),
                (spec.get("wardrobe") or {}).get("fullOutfit"),
                (spec.get("wardrobe") or {}).get("footwear", "sneakers"),
            ))
        else:
            spec = _design_single_role(role, i)
        # Enforce mandatory PENDING_REVIEW on every non-default character — NEVER auto-approve!
        if not spec.get("isDefaultHero"):
            spec["approval_status"] = "PENDING_REVIEW"
        sig = compute_cast_signature(spec)
        if sig in used_sigs:
            spec = _diversify_collision(spec, used_sigs, i)
            sig = compute_cast_signature(spec)
        spec["signature"] = sig
        used_sigs.add(sig)
        cast.append(spec)

    res = {
        "ok": True,
        "used_default_hero": False,
        "lock_status": "PENDING_USER_APPROVAL",
        "production_blocked": True,
        "cast": cast,
        "uniqueness": validate_cast_uniqueness(cast),
        "recommended_module": "vendor/char3d_rig.js + vendor/char3d_archetypes.js + vendor/char3d_profiles.js + vendor/char3d_wardrobe.js",
        "next_required_step": "Generate character sheets & QA report -> run studio_review_character_cast(APPROVE_CHARACTER / APPROVE_ALL_CHARACTERS). NO APPROVAL = NO PRODUCTION.",
    }
    if project_dir:
        _invalidate_lock(project_dir)
        doc = {
            "schema_version": "10.1.0",
            "topic": topic,
            "used_default_hero": False,
            "lock_status": "PENDING_USER_APPROVAL",
            "cast": cast,
            "uniqueness": res["uniqueness"],
        }
        res["character_cast_path"] = _save_cast_doc(project_dir, doc)
    return res


def tool_review_character_cast(args: dict) -> dict:
    """Mandatory Character Review, Revision, QA Recording, Approval & Lock tool (v10.1)."""
    project_dir = os.path.abspath(args["project_dir"])
    action = str(args.get("action") or "STATUS").strip().upper()
    doc = _load_cast_doc(project_dir)
    cast = doc.get("cast") or []
    by_id = {c["id"]: c for c in cast}
    cid = args.get("character_id")

    if action == "STATUS":
        pending = [c["id"] for c in cast if c.get("approval_status") not in ("APPROVED", "APPROVED_DEFAULT")]
        needs_fix = [c["id"] for c in cast if c.get("qa_status") == "NEEDS_FIX"]
        return {
            "ok": True,
            "action": "STATUS",
            "lock_status": doc.get("lock_status", "PENDING_USER_APPROVAL"),
            "production_blocked": len(pending) > 0 or len(needs_fix) > 0 or (not doc.get("used_default_hero") and not os.path.isfile(_lock_path(project_dir))),
            "pending_approval": pending,
            "needs_fix": needs_fix,
            "cast_summary": [
                {"id": c["id"], "name": c.get("name"), "version": c.get("version", 1), "qa_status": c.get("qa_status"), "approval_status": c.get("approval_status")}
                for c in cast
            ],
            "lock_exists": os.path.isfile(_lock_path(project_dir)),
        }

    if action == "RECORD_QA_REPORT":
        # Two-Level QA: records TECHNICAL_PASS vs VISUAL_PASS vs NEEDS_FIX separately — NEVER auto-approves!
        results = args.get("qa_results") or {}
        if isinstance(results, list):
            results = {r["id"]: r for r in results if isinstance(r, dict) and r.get("id")}
        updated = []
        for ch_id, rep in results.items():
            if ch_id not in by_id:
                continue
            ch = by_id[ch_id]
            verdict = str(rep.get("verdict") or ("PASS" if rep.get("ok") else "NEEDS_FIX")).upper()
            tech_st = str(rep.get("technical_status") or ("TECHNICAL_PASS" if verdict in ("PASS", "TECHNICAL_PASS", "VISUAL_PASS", "VISUAL_REVIEW_REQUIRED", "READY_FOR_USER_REVIEW") else "NEEDS_FIX")).upper()
            vis_st = str(rep.get("visual_status") or ("VISUAL_PASS" if verdict == "VISUAL_PASS" else ("VISUAL_FAIL" if verdict in ("NEEDS_FIX", "VISUAL_FAIL") else "VISUAL_REVIEW_REQUIRED"))).upper()
            ch["technical_qa_status"] = tech_st
            ch["visual_qa_status"] = vis_st
            ch["validation_warnings"] = list(rep.get("visual_warnings") or rep.get("validation_warnings") or ch.get("validation_warnings") or [])
            failed = tech_st in ("NEEDS_FIX", "TECHNICAL_FAIL") or vis_st in ("NEEDS_FIX", "VISUAL_FAIL")
            if failed:
                ch["qa_status"] = "NEEDS_FIX"
            elif vis_st == "VISUAL_REVIEW_REQUIRED" and tech_st == "TECHNICAL_PASS":
                ch["qa_status"] = "PENDING_VISUAL_REVIEW"
            else:
                ch["qa_status"] = "PASS" if tech_st == "TECHNICAL_PASS" else tech_st
            ch["qa_issues"] = list(rep.get("issues") or [])
            if isinstance(rep.get("sheet_paths"), dict):
                ch["sheet_paths"] = {**(ch.get("sheet_paths") or {}), **rep["sheet_paths"]}
            if ch["qa_status"] == "NEEDS_FIX" and not ch.get("isDefaultHero"):
                ch["approval_status"] = "NEEDS_FIX"
                _invalidate_lock(project_dir)
                doc["lock_status"] = "PENDING_USER_APPROVAL"
            elif tech_st == "TECHNICAL_PASS" and vis_st == "VISUAL_PASS" and not ch.get("isDefaultHero") and ch.get("approval_status") != "APPROVED":
                ch["approval_status"] = "READY_FOR_USER_REVIEW"
            elif vis_st == "VISUAL_REVIEW_REQUIRED" and not ch.get("isDefaultHero") and ch.get("approval_status") != "APPROVED":
                ch["approval_status"] = "PENDING_REVIEW"
            updated.append({
                "id": ch_id,
                "technical_qa_status": ch["technical_qa_status"],
                "visual_qa_status": ch["visual_qa_status"],
                "qa_status": ch["qa_status"],
                "approval_status": ch["approval_status"],
            })
        _save_cast_doc(project_dir, doc)
        return {
            "ok": True,
            "action": "RECORD_QA_REPORT",
            "note": "Two-level QA recorded (TECHNICAL_PASS != VISUAL_PASS != USER_APPROVED). Explicit user approval still required!",
            "updated": updated,
            "lock_status": doc.get("lock_status"),
        }

    if action == "REQUEST_CHANGES":
        if not cid or cid not in by_id:
            return {"ok": False, "error": f"Unknown character_id: {cid!r}"}
        ch = by_id[cid]
        changes = args.get("changes") or {}
        if not isinstance(changes, dict) or not changes:
            return {"ok": False, "error": "REQUEST_CHANGES requires a non-empty 'changes' dict."}
        # Revise ONLY explicitly requested attributes; preserve the rest of the identity intact!
        for k, v in changes.items():
            if k in ("id", "approval_status", "qa_status", "version"):
                continue
            if k in ("wardrobe", "hair", "fabrics", "bodyProportions") and isinstance(v, dict):
                ch[k] = {**(ch.get(k) or {}), **v}
            else:
                ch[k] = v
        if ch.get("childSafe"):
            ch.setdefault("hair", {})["facialHair"] = "clean_shaven"
        ch["signature"] = compute_cast_signature(ch)
        ch["version"] = int(ch.get("version", 1)) + 1
        ch.setdefault("revision_history", []).append({
            "version": ch["version"],
            "at_utc": _now_utc(),
            "changes": list(changes.keys()),
            "notes": str(args.get("notes") or ""),
        })
        ch["approval_status"] = "PENDING_REVIEW"
        ch["qa_status"] = "PENDING"
        ch["technical_qa_status"] = "PENDING"
        ch["visual_qa_status"] = "PENDING"
        ch["qa_issues"] = []
        ch["last_revision_notes"] = str(args.get("notes") or "")
        _invalidate_lock(project_dir)
        doc["lock_status"] = "PENDING_USER_APPROVAL"
        doc["uniqueness"] = validate_cast_uniqueness(cast)
        _save_cast_doc(project_dir, doc)
        return {
            "ok": True,
            "action": "REQUEST_CHANGES",
            "character_id": cid,
            "version": ch["version"],
            "approval_status": ch["approval_status"],
            "lock_invalidated": True,
            "uniqueness": doc["uniqueness"],
            "character": ch,
        }

    if action == "REGENERATE_CHARACTER":
        if not cid or cid not in by_id:
            return {"ok": False, "error": f"Unknown character_id: {cid!r}"}
        old = by_id[cid]
        seed = int(args.get("seed", int(old.get("version", 1)) + 1))
        other_sigs = {compute_cast_signature(c) for c in cast if c["id"] != cid}
        fresh = _design_single_role(old.get("role") or old.get("name") or cid, 1, seed_offset=seed)
        fresh["id"] = cid
        fresh["name"] = old.get("name") or fresh["name"]
        fresh["role"] = old.get("role") or fresh["role"]
        fresh["ageGroup"] = old.get("ageGroup") or fresh["ageGroup"]
        fresh["genderPresentation"] = old.get("genderPresentation") or fresh["genderPresentation"]
        fresh["childSafe"] = bool(old.get("childSafe", fresh["childSafe"]))
        fresh = _diversify_collision(fresh, other_sigs, seed)
        fresh["signature"] = compute_cast_signature(fresh)
        fresh["version"] = int(old.get("version", 1)) + 1
        fresh["approval_status"] = "PENDING_REVIEW"
        fresh["qa_status"] = "PENDING"
        idx_c = cast.index(old)
        cast[idx_c] = fresh
        _invalidate_lock(project_dir)
        doc["lock_status"] = "PENDING_USER_APPROVAL"
        doc["uniqueness"] = validate_cast_uniqueness(cast)
        _save_cast_doc(project_dir, doc)
        return {
            "ok": True,
            "action": "REGENERATE_CHARACTER",
            "character_id": cid,
            "version": fresh["version"],
            "approval_status": fresh["approval_status"],
            "lock_invalidated": True,
            "character": fresh,
        }

    if action == "APPROVE_CHARACTER":
        if not cid or cid not in by_id:
            return {"ok": False, "error": f"Unknown character_id: {cid!r}"}
        ch = by_id[cid]
        require_qa = bool(args.get("require_qa_pass", True))
        if ch.get("qa_status") == "NEEDS_FIX":
            return {"ok": False, "error": f"APPROVAL_BLOCKED: '{cid}' has qa_status=NEEDS_FIX ({ch.get('qa_issues')}). Fix visual defects first."}
        if require_qa and ch.get("qa_status") != "PASS":
            return {"ok": False, "error": f"APPROVAL_BLOCKED: '{cid}' requires qa_status=PASS before approval (got {ch.get('qa_status')})."}
        ch["approval_status"] = "APPROVED"
        ch["approved_at_utc"] = _now_utc()
        ch["approved_by"] = str(args.get("approved_by") or "user")
        all_ok = all(c.get("approval_status") in ("APPROVED", "APPROVED_DEFAULT") and c.get("qa_status") != "NEEDS_FIX" for c in cast)
        lock_out = None
        if all_ok:
            lock_out = _write_character_lock(project_dir, doc, approved_by=ch["approved_by"])
        _save_cast_doc(project_dir, doc)
        return {
            "ok": True,
            "action": "APPROVE_CHARACTER",
            "character_id": cid,
            "approval_status": "APPROVED",
            "all_characters_approved": all_ok,
            "lock_status": doc.get("lock_status"),
            "character_lock_path": _lock_path(project_dir) if lock_out else None,
        }

    if action == "APPROVE_ALL_CHARACTERS":
        require_qa = bool(args.get("require_qa_pass", True))
        blocked = []
        for c in cast:
            if c.get("qa_status") == "NEEDS_FIX":
                blocked.append({"id": c["id"], "reason": "NEEDS_FIX", "issues": c.get("qa_issues")})
            elif require_qa and not c.get("isDefaultHero") and c.get("qa_status") != "PASS":
                blocked.append({"id": c["id"], "reason": f"QA_NOT_PASSED({c.get('qa_status')})"})
        if blocked:
            return {"ok": False, "error": "APPROVE_ALL_BLOCKED: resolve QA issues before approving cast.", "blocked": blocked}
        uniq = validate_cast_uniqueness(cast)
        if not uniq["ok"]:
            return {"ok": False, "error": "APPROVE_ALL_BLOCKED: duplicate/color-only clone characters detected.", "uniqueness": uniq}
        who = str(args.get("approved_by") or "user")
        now = _now_utc()
        for c in cast:
            if not c.get("isDefaultHero"):
                c["approval_status"] = "APPROVED"
                c["approved_at_utc"] = now
                c["approved_by"] = who
        lock = _write_character_lock(project_dir, doc, approved_by=who)
        _save_cast_doc(project_dir, doc)
        return {
            "ok": True,
            "action": "APPROVE_ALL_CHARACTERS",
            "lock_status": "LOCKED",
            "production_blocked": False,
            "character_lock_path": _lock_path(project_dir),
            "cast_count": len(cast),
            "characters_sha256": lock["characters_sha256"],
        }

    if action == "GET_LOCKED_CHARACTER":
        lp = _lock_path(project_dir)
        if not os.path.isfile(lp):
            return {"ok": False, "error": "CHARACTER_LOCK_MISSING: cast is not approved/locked yet."}
        with open(lp, "r", encoding="utf-8") as f:
            lock = json.load(f)
        if cid not in (lock.get("characters") or {}):
            return {"ok": False, "error": f"Character '{cid}' not found in character_lock.json."}
        locked = copy.deepcopy(lock["characters"][cid])
        # Scene-specific expression / lighting never mutates the locked identity hash!
        if args.get("expr"):
            locked["active_expr"] = str(args["expr"])
        if args.get("scene_id"):
            locked["active_scene_id"] = str(args["scene_id"])
        return {
            "ok": True,
            "action": "GET_LOCKED_CHARACTER",
            "identity_sha256": lock["characters_sha256"][cid],
            "character": locked,
        }

    return {"ok": False, "error": f"Unsupported action: {action!r}"}
