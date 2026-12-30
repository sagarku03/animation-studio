#!/usr/bin/env python3
"""End-to-end tests for Animation Studio MCP server & scene auditor."""

import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVER = os.path.join(REPO, "mcp_server", "server.py")


def rpc(proc, method, params=None, req_id=1):
    msg = {"jsonrpc": "2.0", "id": req_id, "method": method}
    if params is not None:
        msg["params"] = params
    proc.stdin.write(json.dumps(msg) + "\n")
    proc.stdin.flush()
    line = proc.stdout.readline()
    assert line, f"No response for {method}"
    return json.loads(line)


def main():
    proc = subprocess.Popen(
        [sys.executable, SERVER],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    tmp = tempfile.mkdtemp(prefix="anim_studio_test_")
    try:
        init = rpc(proc, "initialize", {"protocolVersion": "2024-11-05"}, req_id=1)
        assert init["result"]["serverInfo"]["name"] == "animation-studio"

        tools = rpc(proc, "tools/list", {}, req_id=2)
        names = [t["name"] for t in tools["result"]["tools"]]
        assert set(names) == {
            "studio_scaffold_project",
            "studio_plan_film_storyboard",
            "studio_fetch_cc0_model",
            "studio_search_cc0_assets",
            "studio_fetch_cc0_kit_model",
            "studio_fetch_polyhaven_model",
            "studio_fetch_polyhaven_pbr",
            "studio_generate_audio_soundscape",
            "studio_align_voice_pauses",
            "studio_mix_audio_lufs",
            "studio_audit_scene",
            "studio_verify_keyframes",
            "studio_search_library",
            "studio_generate_character_part",
            "studio_register_asset",
            "studio_preview_char",
            "studio_package_toonforge_zip",
        }, f"Unexpected tools: {names}"
        assert init["result"]["serverInfo"]["version"] == "3.3.0"

        # 1. Scaffold default photoreal_3d project (now has full Studio Kit parity!)
        proj = os.path.join(tmp, "demo_reel")
        res = rpc(proc, "tools/call", {
            "name": "studio_scaffold_project",
            "arguments": {"project_dir": proj, "title": "Test Reel", "duration_sec": 5.0},
        }, req_id=3)
        data = json.loads(res["result"]["content"][0]["text"])
        assert data["threejs_bundled"], "Expected vendor/three.module.js in scaffold"
        assert data["studio_kit_bundled"] is True, f"Expected photoreal_3d Studio Kit parity: {data}"
        assert data["characters2d_bundled"] is False, "photoreal_3d should not bundle characters2d.js by default"

        # 2. Generate audio soundscape + clean-room Karplus-Strong plucked music + pause aligner
        aud_res = rpc(proc, "tools/call", {
            "name": "studio_generate_audio_soundscape",
            "arguments": {"output_path": os.path.join(proj, "audio.m4a"), "preset": "waterfall", "duration_sec": 2.0},
        }, req_id=4)
        aud_data = json.loads(aud_res["result"]["content"][0]["text"])
        assert aud_data["bytes"] > 5000

        mus_res = rpc(proc, "tools/call", {
            "name": "studio_generate_audio_soundscape",
            "arguments": {"output_path": os.path.join(proj, "music.wav"), "preset": "plucked_suspense", "duration_sec": 2.0, "seed": 42},
        }, req_id=41)
        mus_data = json.loads(mus_res["result"]["content"][0]["text"])
        assert mus_data["bytes"] > 100000 and mus_data["preset"] == "plucked_suspense"

        import math, struct, wave
        vo_wav = os.path.join(tmp, "vo_test.wav")
        with wave.open(vo_wav, "wb") as wf:
            wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(16000)
            buf = bytearray()
            for i in range(16000 * 2):
                amp = 12000 if (i < 11000 or i > 17000) else 0
                buf.extend(struct.pack("<h", int(amp * math.sin(2 * math.pi * 220 * i / 16000))))
            wf.writeframes(buf)
        al_res = json.loads(rpc(proc, "tools/call", {
            "name": "studio_align_voice_pauses",
            "arguments": {"audio_path": vo_wav, "lines": ["First line here.", "Second line follows."], "envelope_fps": 25},
        }, req_id=42)["result"]["content"][0]["text"])
        assert al_res["ok"] is True and len(al_res["segments"]) == 2 and al_res["pauses_found"] >= 1, f"Align failed: {al_res}"
        assert al_res["segments"][0]["end"] <= al_res["segments"][1]["start"] and len(al_res["envelope"]) >= 40
        assert len(al_res.get("viseme_track") or []) >= 2 and all(c["viseme"] in ("X", "A", "B", "C", "D", "E", "F") for c in al_res["viseme_track"]), f"Invalid viseme_track: {al_res}"

        # 2b. Asset Registry search, custom character part generator & New-Asset Contract (isolated temp copy!)
        lib_res = json.loads(rpc(proc, "tools/call", {"name": "studio_search_library", "arguments": {"query": "house"}}, req_id=44)["result"]["content"][0]["text"])
        assert lib_res["ok"] is True and lib_res["total_matches"] >= 2, f"Expected house prefabs: {lib_res}"
        hair_res = json.loads(rpc(proc, "tools/call", {"name": "studio_search_library", "arguments": {"category": "part_hair"}}, req_id=45)["result"]["content"][0]["text"])
        assert hair_res["total_matches"] >= 14, f"Expected 14 hair parts: {hair_res}"

        tmp_assets = os.path.join(tmp, "assets_copy")
        shutil.copytree(os.path.join(REPO, "assets"), tmp_assets)
        gen_part = json.loads(rpc(proc, "tools/call", {
            "name": "studio_generate_character_part",
            "arguments": {"slot": "top", "save": True, "assets_dir": tmp_assets, "spec": {"id": "rain_poncho", "base": "coat", "gender": "unisex", "pattern": "solid", "hem": "long_flare"}},
        }, req_id=46)["result"]["content"][0]["text"])
        assert gen_part["ok"] is True and gen_part["recipe"]["id"] == "rain_poncho"
        found_new = json.loads(rpc(proc, "tools/call", {"name": "studio_search_library", "arguments": {"query": "rain_poncho", "assets_dir": tmp_assets}}, req_id=47)["result"]["content"][0]["text"])
        assert found_new["total_matches"] == 1

        reg_bad = json.loads(rpc(proc, "tools/call", {
            "name": "studio_register_asset",
            "arguments": {"assets_dir": tmp_assets, "entry": {"id": "bad_prop", "category": "prop", "pivot": "center", "bbox_m": [1, -1, 1], "poly_est": 5000, "builder": "mkBad"}},
        }, req_id=48)["result"]["content"][0]["text"])
        assert reg_bad["ok"] is False and len(reg_bad["errors"]) >= 3, f"Expected contract rejections: {reg_bad}"

        reg_ok = json.loads(rpc(proc, "tools/call", {
            "name": "studio_register_asset",
            "arguments": {"assets_dir": tmp_assets, "entry": {"id": "mail_box", "category": "street_prop", "pivot": "bottom_center", "bbox_m": [0.5, 1.2, 0.4], "poly_est": 380, "builder": "createMailbox", "tags": ["mail", "street"]}},
        }, req_id=49)["result"]["content"][0]["text"])
        assert reg_ok["ok"] is True and reg_ok["asset_id"] == "mail_box"

        if shutil.which("ffmpeg"):
            mix_out = os.path.join(tmp, "mixed_lufs.m4a")
            mix_res = json.loads(rpc(proc, "tools/call", {
                "name": "studio_mix_audio_lufs",
                "arguments": {
                    "output_path": mix_out,
                    "voice_path": vo_wav,
                    "music_path": os.path.join(proj, "music.wav"),
                    "sfx": [{"path": os.path.join(proj, "audio.m4a"), "at_sec": 0.4, "gain_db": -6.0}],
                    "target_lufs": -14.0,
                    "duration_sec": 2.0,
                },
            }, req_id=43)["result"]["content"][0]["text"])
            assert mix_res["ok"] is True and mix_res["bytes"] > 5000 and mix_res["sfx_count"] == 1, f"LUFS mix failed: {mix_res}"

        # 3. Audit good scaffold
        audit_ok = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": proj},
        }, req_id=5)
        audit_data = json.loads(audit_ok["result"]["content"][0]["text"])
        assert audit_data["ok"] is True and not audit_data["warnings"], f"Audit failed unexpectedly: {audit_data}"
        assert audit_data["files_scanned"] >= 5, f"Expected recursive multi-file scan, got: {audit_data}"

        # 3b. Recursive audit catches bugs inside imported local sub-modules & vendor drift
        sub_dir = os.path.join(tmp, "sub_reel")
        shutil.copytree(proj, sub_dir)
        os.makedirs(os.path.join(sub_dir, "scenes"), exist_ok=True)
        with open(os.path.join(sub_dir, "scenes", "extra.js"), "w", encoding="utf-8") as f:
            f.write("export const bad = `smoothstep(1.0, 0.2, x)`;\nexport const nanV = Math.pow(1 - ny, 0.5);\n")
        with open(os.path.join(sub_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nimport { bad } from './scenes/extra.js'; console.log(bad);\n")
        with open(os.path.join(sub_dir, "vendor", "arch_kit.js"), "a", encoding="utf-8") as f:
            f.write("\n// simulated stale drift\n")
        sub_aud = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": sub_dir}}, req_id=51)["result"]["content"][0]["text"])
        assert sub_aud["ok"] is False and any("scenes/extra.js" in i for i in sub_aud["issues"]), f"Missed sub-module issue: {sub_aud}"
        assert any("scenes/extra.js" in w and "GLSL reversed" in w for w in sub_aud["warnings"]), f"Missed sub-module GLSL warning: {sub_aud}"
        assert any("Vendor drift" in w for w in sub_aud["warnings"]), f"Missed vendor drift warning: {sub_aud}"

        # 4. Audit catches reversed smoothstep & NaN Math.pow bugs
        bad_dir = os.path.join(tmp, "bad_reel")
        shutil.copytree(proj, bad_dir)
        with open(os.path.join(bad_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nconst b = smoothstep(5.0, 1.0, x) + Math.pow(1 - ny, 0.7);\n")
        audit_bad = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": bad_dir},
        }, req_id=6)
        bad_data = json.loads(audit_bad["result"]["content"][0]["text"])
        assert bad_data["ok"] is False and len(bad_data["issues"]) >= 2, f"Expected bug catches, got: {bad_data}"

        # 4b. Audit warns on non-AA WebGLRenderTarget + DepthTexture post-pipeline
        no_aa_dir = os.path.join(tmp, "noaa_reel")
        shutil.copytree(proj, no_aa_dir)
        with open(os.path.join(no_aa_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nconst rt = new THREE.WebGLRenderTarget(720, 1280, { depthTexture: new THREE.DepthTexture(720, 1280) });\n")
        audit_noaa = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": no_aa_dir},
        }, req_id=7)
        noaa_data = json.loads(audit_noaa["result"]["content"][0]["text"])
        assert any("jagged diagonal lines" in w for w in noaa_data["warnings"]), f"Expected AA warning, got: {noaa_data}"

        # 4c. Audit warns on articulated character with locked ankles
        robot_dir = os.path.join(tmp, "robot_reel")
        shutil.copytree(proj, robot_dir)
        with open(os.path.join(robot_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nconst kneeL = {}, ankleL = {}; kneeL.rotation = { x: 0.4 };\n")
        audit_robot = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": robot_dir},
        }, req_id=8)
        robot_data = json.loads(audit_robot["result"]["content"][0]["text"])
        assert any("locked ankles" in w for w in robot_data["warnings"]), f"Expected ankle warning, got: {robot_data}"

        # 4d. Audit catches treadmill locomotion ([RULE-001]) & untextured plastic metal ([RULE-003])
        tread_dir = os.path.join(tmp, "tread_reel")
        rpc(proc, "tools/call", {
            "name": "studio_scaffold_project",
            "arguments": {"project_dir": tread_dir, "title": "Tread Reel", "duration_sec": 5.0, "include_studio_kit": False},
        }, req_id=89)
        with open(os.path.join(tread_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nlegL.rotation.x = Math.sin(t * 6.0);\nconst ironMat = new THREE.MeshStandardMaterial({ metalness: 0.9, roughness: 0.2 });\n")
        audit_tread = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": tread_dir},
        }, req_id=9)
        tread_data = json.loads(audit_tread["result"]["content"][0]["text"])
        assert any("[RULE-001]" in w for w in tread_data["warnings"]), f"Expected treadmill warning, got: {tread_data}"
        assert any("[RULE-003]" in w for w in tread_data["warnings"]), f"Expected plastic metal warning, got: {tread_data}"

        # 4e. Audit catches uneven camCurve.getPoint() & reflCam.fov desync ([RULE-006])
        cam_dir = os.path.join(tmp, "cam_reel")
        shutil.copytree(proj, cam_dir)
        with open(os.path.join(cam_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nconst camCurve = { getPoint: (u) => new THREE.Vector3() }; camCurve.getPoint(0.5);\nconst reflCam = new THREE.PerspectiveCamera();\ncamera.fov = 58;\n")
        audit_cam = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": cam_dir},
        }, req_id=10)
        cam_data = json.loads(audit_cam["result"]["content"][0]["text"])
        assert sum(1 for w in cam_data["warnings"] if "[RULE-006]" in w) >= 2, f"Expected camera/mirror warnings, got: {cam_data}"

        # 4f. Hybrid 2D-in-3D scaffold bundles vendor/characters2d.js and passes audit with 0 warnings
        hyb_dir = os.path.join(tmp, "hybrid_reel")
        hyb_res = rpc(proc, "tools/call", {
            "name": "studio_scaffold_project",
            "arguments": {
                "project_dir": hyb_dir,
                "title": "Hybrid Test",
                "duration_sec": 6.0,
                "style_mode": "hybrid_2d_in_3d",
                "aspect": "16:9",
                "fps": 25,
            },
        }, req_id=11)
        hyb_data = json.loads(hyb_res["result"]["content"][0]["text"])
        assert hyb_data["characters2d_bundled"] is True, f"Expected characters2d.js bundled: {hyb_data}"
        assert hyb_data["studio_kit_bundled"] is True and hyb_data["character_mode"] == "character360", f"Expected full studio kit: {hyb_data}"
        assert hyb_data["style_mode"] == "hybrid_2d_in_3d" and hyb_data["aspect"] == "16:9" and hyb_data["fps"] == 25
        audit_hyb = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": hyb_dir},
        }, req_id=12)
        audit_hyb_data = json.loads(audit_hyb["result"]["content"][0]["text"])
        assert audit_hyb_data["ok"] is True and not audit_hyb_data["warnings"], f"Expected clean hybrid audit, got: {audit_hyb_data}"

        # 4f2. Director Blueprint validator checks style_bible, 30°-rule, portals & boxy vehicles
        bp_good = {
            "title": "Blueprint Test",
            "style_bible": {"mode": "illustrated_25d", "color_script": ["warm_morning", "golden_hour"], "key_to_fill": "3:1"},
            "locations": [{"id": "loc_a", "kind": "exterior_street", "portals": [{"id": "door_1", "leads_to": "loc_b"}]}, {"id": "loc_b", "kind": "interior"}],
            "assets": [{"id": "car_1", "kind": "vehicle", "builder": "glb"}],
            "shots": [
                {"id": "s1", "shot_type": "establishing_ws", "location_id": "loc_a", "t_start": 0.0, "t_end": 4.0, "lens_mm": 24, "camera_yaw_deg": 0, "camera_dist": 8, "composition": "rule_of_thirds_left", "fg_layer": "curb", "mg_layer": "hero", "bg_layer": "skyline", "time_mode": "realtime", "action": "walk"},
                {"id": "s2", "shot_type": "action_ms", "location_id": "loc_a", "t_start": 4.0, "t_end": 8.0, "lens_mm": 50, "camera_yaw_deg": 45, "camera_dist": 4, "composition": "rule_of_thirds_right", "fg_layer": "pole", "mg_layer": "hero", "bg_layer": "buildings", "time_mode": "realtime", "action": "turn"},
            ],
        }
        bp_ok = rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_good}}, req_id=16)
        bp_ok_data = json.loads(bp_ok["result"]["content"][0]["text"])
        assert bp_ok_data["ok"] is True and not bp_ok_data["warnings"] and os.path.isfile(bp_ok_data["blueprint_path"]), f"Expected clean valid blueprint: {bp_ok_data}"

        bp_jump = dict(bp_good, shots=[
            bp_good["shots"][0],
            dict(bp_good["shots"][1], camera_yaw_deg=10, camera_dist=7.2),
        ], assets=[{"id": "car_1", "kind": "vehicle", "builder": "glb", "source": "models/kenney_car/sedan.glb"}])
        bp_jw = rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_jump}}, req_id=161)
        bp_jw_data = json.loads(bp_jw["result"]["content"][0]["text"])
        assert bp_jw_data["ok"] is True and any("CUT_30_DEG_VIOLATION" in w for w in bp_jw_data["warnings"]), f"Expected 30-deg warning: {bp_jw_data}"
        assert any("[RULE-019]" in w for w in bp_jw_data["warnings"]), f"Expected [RULE-019] Kenney low-poly warning in cinematic mode: {bp_jw_data}"

        bp_arcade = dict(bp_good, style_bible={"mode": "lowpoly_arcade", "color_script": ["warm_morning"]}, assets=[{"id": "car_1", "kind": "vehicle", "builder": "glb", "source": "models/kenney_car/sedan.glb"}])
        bp_arc = rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_arcade}}, req_id=162)
        bp_arc_data = json.loads(bp_arc["result"]["content"][0]["text"])
        assert bp_arc_data["ok"] is True and not any("[RULE-019]" in w for w in bp_arc_data["warnings"]), f"Did not expect [RULE-019] in lowpoly_arcade mode: {bp_arc_data}"

        # Color-script continuity check ([RULE-023]): switching mood at same time_of_day warns unless time_jump/flashback!
        bp_cs_bad = dict(bp_good, shots=[
            dict(bp_good["shots"][0], lighting_mood="warm_morning", time_of_day="morning"),
            dict(bp_good["shots"][1], lighting_mood="golden_hour", time_of_day="morning"),
        ])
        bp_cs_w = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_cs_bad}}, req_id=163)["result"]["content"][0]["text"])
        assert any("[RULE-023]" in w for w in bp_cs_w["warnings"]), f"Expected [RULE-023] continuity warning: {bp_cs_w}"
        bp_cs_ok = dict(bp_good, shots=[
            dict(bp_good["shots"][0], lighting_mood="warm_morning", time_of_day="morning"),
            dict(bp_good["shots"][1], lighting_mood="golden_hour", time_of_day="morning", time_jump=True),
        ])
        bp_cs_ok_d = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_cs_ok}}, req_id=164)["result"]["content"][0]["text"])
        assert not any("[RULE-023]" in w for w in bp_cs_ok_d["warnings"]), f"Unexpected [RULE-023] with time_jump: {bp_cs_ok_d}"

        # Cast diversity check ([RULE-024]): duplicate signatures warn; differing accent or gear keeps them unique
        bp_dup_cast = dict(bp_good, cast=[
            {"id": "c1", "hair": "short", "outfit": "jacket", "top": "#e07a4f", "bot": "#223344", "accent": "#fff", "gear": ["bag"]},
            {"id": "c2", "hair": "short", "outfit": "jacket", "top": "#e07a4f", "bot": "#223344", "accent": "#fff", "gear": ["bag"]},
        ])
        bp_dup_d = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_dup_cast}}, req_id=165)["result"]["content"][0]["text"])
        assert any("[RULE-024]" in w for w in bp_dup_d["warnings"]), f"Expected [RULE-024] duplicate cast warning: {bp_dup_d}"
        bp_uniq_cast = dict(bp_good, cast=[
            {"id": "c1", "hair": "short", "outfit": "jacket", "top": "#e07a4f", "bot": "#223344", "accent": "#fff", "gear": ["bag", "hat"]},
            {"id": "c2", "hair": "short", "outfit": "jacket", "top": "#e07a4f", "bot": "#223344", "accent": "#000", "gear": ["hat"]},
        ])
        bp_uniq_d = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_uniq_cast}}, req_id=166)["result"]["content"][0]["text"])
        assert not any("[RULE-024]" in w for w in bp_uniq_d["warnings"]), f"Unexpected [RULE-024] with distinct accent/gear: {bp_uniq_d}"

        bp_bad = {
            "title": "Bad Blueprint",
            "style_bible": {"mode": "invalid_style"},
            "locations": [{"id": "loc_a", "kind": "interior", "portals": [{"id": "door_1", "leads_to": "wall"}]}],
            "assets": [{"id": "car_1", "kind": "vehicle", "builder": "extrude"}],
            "shots": [{"id": "s1", "shot_type": "bad_type", "location_id": "missing_loc", "t_start": 2.0, "t_end": 1.0, "fg_layer": "", "mg_layer": "hero", "bg_layer": "", "action": "stand"}],
        }
        bp_fail = rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_bad}}, req_id=17)
        bp_fail_data = json.loads(bp_fail["result"]["content"][0]["text"])
        assert bp_fail_data["ok"] is False and len(bp_fail_data["errors"]) >= 6, f"Expected blueprint rejections: {bp_fail_data}"

        # 4f3. Audit catches [RULE-012]..[RULE-023] on a bare project scaffolded without Studio Kit
        r12_dir = os.path.join(tmp, "r12_reel")
        rpc(proc, "tools/call", {
            "name": "studio_scaffold_project",
            "arguments": {"project_dir": r12_dir, "title": "Bare R12", "duration_sec": 30.0, "include_studio_kit": False},
        }, req_id=180)
        with open(os.path.join(r12_dir, "app.js"), "r", encoding="utf-8") as f:
            r12_src = f.read().replace("FogExp2", "NoFog")
        with open(os.path.join(r12_dir, "app.js"), "w", encoding="utf-8") as f:
            f.write(
                r12_src
                + "\nfunction makeCar() { return new THREE.ExtrudeGeometry(); }\n"
                "const secA = (totalMins * 60) % 60;\n"
                "const street = new THREE.Group();\n"
                "const hero2 = createCharacter360Billboard(THREE); const wallT = 'concrete_diff.jpg';\n"
                "const treeCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5), mat);\n"
                "const kUrl = './models/kenney_car/sedan.glb'; const skyCfg = { rayMarchedClouds: false, enableSSAO: false };\n"
                "scene.environment = env; const w = pbrMat(raw, 'plaster', 1, 1, 4, { roughness: 0.4 });\n"
                "const bt = { bloomThreshold: 0.72 };\n"
                "const mp = createParticleSystem(THREE, { mode: 'motes', count: 90, spread: 14 });\n"
                "post.setColorScript('warm_morning'); post.setColorScript('golden_hour');\n"
                "makeLightRig(sA, '#e8f1ff', '#8f745c', 0.76); makeLightRig(sB, '#dceeff', '#6f798c', 0.92);\n"
            )
        r12_aud = rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": r12_dir}}, req_id=18)
        r12_data = json.loads(r12_aud["result"]["content"][0]["text"])
        for rule in ("[RULE-012]", "[RULE-013]", "[RULE-014]", "[RULE-015]", "[RULE-016]", "[RULE-017]", "[RULE-018]", "[RULE-019]", "[RULE-020]", "[RULE-021]", "[RULE-022]", "[RULE-023]"):
            assert any(rule in w for w in r12_data["warnings"]), f"Expected {rule} warning, got: {r12_data}"
        assert sum(1 for w in r12_data["warnings"] if "[RULE-023]" in w) >= 2, f"Expected both colorScript and lightRig [RULE-023] warnings, got: {r12_data}"

        # 4f3b. Audit catches marble/wood roughnessMap multiplier trap ([RULE-021])
        mr_dir = os.path.join(tmp, "mr_reel")
        shutil.copytree(proj, mr_dir)
        with open(os.path.join(mr_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nscene.environment = env; if (name === 'marble') { m.roughness = 0.42; }\n")
        mr_data = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": mr_dir}}, req_id=185)["result"]["content"][0]["text"])
        assert any("[RULE-021]" in w for w in mr_data["warnings"]), f"Expected [RULE-021] marble multiplier warning, got: {mr_data}"

        # 4f4. Verify [RULE-003] does not false-positive when pbrMat() helper attaches maps centrally
        pbr_dir = os.path.join(tmp, "pbr_helper_reel")
        shutil.copytree(proj, pbr_dir)
        with open(os.path.join(pbr_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write(
                "\nfunction pbrMat(opts) { return new THREE.MeshStandardMaterial({ ...opts, roughnessMap: rMap, normalMap: nMap }); }\n"
                "const rail = pbrMat({ metalness: 0.85, roughness: 0.3 });\n"
            )
        pbr_aud = rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": pbr_dir}}, req_id=19)
        pbr_data = json.loads(pbr_aud["result"]["content"][0]["text"])
        assert not any("[RULE-003]" in w for w in pbr_data["warnings"]), f"False positive [RULE-003] on pbrMat helper: {pbr_data}"

        # 4f5. Unit-test GLB external URI parser & path-traversal guard directly
        sys.path.insert(0, os.path.dirname(SERVER))
        import server as srv
        import struct as st
        gj = json.dumps({"images": [{"uri": "Textures/colormap.png"}], "buffers": [{"uri": "data:application/octet-stream;base64,AA=="}]}).encode("utf-8")
        pad = (4 - (len(gj) % 4)) % 4
        gj_p = gj + b" " * pad
        fake_glb = b"glTF" + st.pack("<II", 2, 20 + len(gj_p)) + st.pack("<II", len(gj_p), 0x4E4F534A) + gj_p
        assert srv._parse_glb_external_uris(fake_glb) == ["Textures/colormap.png"]
        try:
            srv._safe_rel_path("../secret.png")
            raise AssertionError("Expected ValueError on traversal path")
        except ValueError:
            pass

        # 4g. Audit catches [RULE-008], [RULE-009], [RULE-010], [RULE-011]
        hyb_bad = os.path.join(tmp, "hybrid_bad")
        shutil.copytree(proj, hyb_bad)
        with open(os.path.join(hyb_bad, "app.js"), "a", encoding="utf-8") as f:
            f.write(
                "\nimport { createCharacterBillboard } from './vendor/characters2d.js';\n"
                "const tex = new THREE.CanvasTexture(c); const m = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.1 });\n"
                "const g = ctx.createRadialGradient(0,0,1,0,0,10); ctx.translate(10, 20);\n"
                "ctx.filter = 'blur(8px)';\n"
            )
        audit_hbad = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": hyb_bad},
        }, req_id=13)
        hbad_data = json.loads(audit_hbad["result"]["content"][0]["text"])
        assert hbad_data["ok"] is False and any("characters2d.js" in i for i in hbad_data["issues"]), f"Expected missing characters2d issue, got: {hbad_data}"
        for rule in ("[RULE-008]", "[RULE-009]", "[RULE-010]", "[RULE-011]"):
            assert any(rule in w for w in hbad_data["warnings"]), f"Expected {rule} warning, got: {hbad_data}"

        # Explicitly verify [RULE-025] draw-call budget & [RULE-026] cutout shadow depthMaterial warnings
        m25_dir = os.path.join(tmp, "r25_reel")
        rpc(proc, "tools/call", {"name": "studio_scaffold_project", "arguments": {"project_dir": m25_dir, "include_studio_kit": False}}, req_id=131)
        with open(os.path.join(m25_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\n" + "new THREE.Mesh(g, m);\n" * 85 + "const cMat = new THREE.MeshBasicMaterial({ alphaTest: 0.5 }); mm.castShadow = true;\n")
        m25_d = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": m25_dir}}, req_id=132)["result"]["content"][0]["text"])
        assert any("[RULE-025]" in w for w in m25_d["warnings"]), f"Expected [RULE-025]: {m25_d}"
        assert any("[RULE-026]" in w for w in m25_d["warnings"]), f"Expected [RULE-026]: {m25_d}"

        # Explicitly verify [RULE-027] Toon3D VRAM caps, unshared ink ShaderMaterial, and boxy character geometry
        m27_dir = os.path.join(tmp, "r27_reel")
        shutil.copytree(proj, m27_dir)
        with open(os.path.join(m27_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write(
                "\nimport { createToon3DCharacter } from './vendor/char3d_rig.js';\n"
                "const cfg = { ssScale: 1.80 };\n"
                "const reflRT = new THREE.WebGLRenderTarget(1024, 1024);\n"
                "function addInkPart(geo) { return new THREE.ShaderMaterial({ side: THREE.BackSide }); }\n"
                "const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.2), mat);\n"
            )
        m27_d = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": m27_dir}}, req_id=133)["result"]["content"][0]["text"])
        r27_warns = [w for w in m27_d["warnings"] if "[RULE-027]" in w]
        assert len(r27_warns) >= 4, f"Expected all 4 [RULE-027] warnings, got: {m27_d}"

        # Fast 2-angle smoke test for studio_preview_char (handles optional numpy/Pillow)
        prev_png = os.path.join(tmp, "toon3d_test.png")
        prev_rpc = rpc(proc, "tools/call", {
            "name": "studio_preview_char",
            "arguments": {
                "output_path": prev_png,
                "supersample": 1.0,
                "card_width": 240,
                "card_height": 300,
                "spec": {"name": "Test Blue", "palette": {"hoodie": "#1e6ef0", "hoodie_mid": "#1554c4", "hoodie_shadow": "#0c2b70"}, "headwear": "none"},
                "angles": [
                    {"label": "Front", "yaw": 0.0, "pitch": -2.0, "pose": "proud", "expr": "happy", "dist": 4.1, "target_y": 1.0},
                    {"label": "Back", "yaw": 180.0, "pitch": 4.0, "pose": "back", "expr": "proud", "dist": 4.2, "target_y": 1.0},
                ],
            },
        }, req_id=134)
        has_preview_deps = importlib.util.find_spec("numpy") is not None and importlib.util.find_spec("PIL") is not None
        if has_preview_deps:
            assert not prev_rpc["result"].get("isError"), f"Preview returned error: {prev_rpc}"
            prev_res = json.loads(prev_rpc["result"]["content"][0]["text"])
            assert prev_res["ok"] is True and prev_res["angles_rendered"] == 2 and prev_res["bytes"] > 5000, f"Preview failed: {prev_res}"
            # Also verify varsity_jacket + sculpted hair + glasses + scarf + backpack + boots archetype
            exp_png = os.path.join(tmp, "toon3d_explorer.png")
            exp_rpc = rpc(proc, "tools/call", {
                "name": "studio_preview_char",
                "arguments": {
                    "output_path": exp_png,
                    "supersample": 1.0,
                    "card_width": 240,
                    "card_height": 300,
                    "spec": {"name": "Test Explorer", "outfit": "varsity_jacket", "hair_style": "short_fluffy", "glasses": True, "has_scarf": True, "has_backpack": True, "footwear": "boots"},
                    "angles": [{"label": "Front", "yaw": 0.0, "pitch": -1.0, "pose": "friendly", "expr": "friendly", "dist": 4.28, "target_y": 1.03}],
                },
            }, req_id=135)
            exp_res = json.loads(exp_rpc["result"]["content"][0]["text"])
            assert exp_res["ok"] is True and exp_res["outfit"] == "varsity_jacket" and exp_res["hair_style"] == "short_fluffy" and exp_res["bytes"] > 4000, f"Explorer preview failed: {exp_res}"
        else:
            assert prev_rpc["result"].get("isError") is True, f"Expected clean missing-dep error: {prev_rpc}"
            err_txt = prev_rpc["result"]["content"][0]["text"]
            assert "numpy and Pillow" in err_txt, f"Unexpected missing-dep message: {err_txt}"

        # 5. Package valid project into ZIP
        out_zip = os.path.join(tmp, "demo_reel.zip")
        pkg_res = rpc(proc, "tools/call", {
            "name": "studio_package_toonforge_zip",
            "arguments": {"project_dir": proj, "output_zip": out_zip},
        }, req_id=14)
        pkg_data = json.loads(pkg_res["result"]["content"][0]["text"])
        assert pkg_data["ok"] is True and pkg_data["bytes"] > 100000

        # 5b. Package valid hybrid project into ZIP (must include vendor/characters2d.js)
        hyb_zip = os.path.join(tmp, "hybrid_reel.zip")
        hyb_pkg = rpc(proc, "tools/call", {
            "name": "studio_package_toonforge_zip",
            "arguments": {"project_dir": hyb_dir, "output_zip": hyb_zip},
        }, req_id=15)
        hyb_pkg_data = json.loads(hyb_pkg["result"]["content"][0]["text"])
        assert hyb_pkg_data["ok"] is True and hyb_pkg_data["files_count"] >= 4, f"Expected bundled hybrid zip, got: {hyb_pkg_data}"

        # 6. Node ES module unit tests (v2.5.0)
        if shutil.which("node"):
            node_test = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from './vendor/three.module.js';
import { createWeldedOutlineGeometry, createSdfFaceHead, attachPropToHandBone } from './vendor/toon_head_sdf.js';
import { createSmoothOutlineGeo, getSharedInkMaterial, createToon3ZoneMaterial, createToon3DCharacter } from './vendor/char3d_rig.js';
import { createWhipCameraPath, createSpeedStreaks, findDuplicateCastSignatures, computeCharacterSignature } from './vendor/motion_fx.js';
import { createSceneValidator } from './vendor/scene_validator.js';
import { FACS_EMOTIONS, VISEMES, computeAutoBlink, sampleVisemeTrack } from './vendor/face_anim_pack.js';
import { BODY_PRESETS, hashSeed, composeCharacterRecipe } from './vendor/paper_doll_rig.js';
import { QUADRUPED_SPECIES, BIRD_SPECIES } from './vendor/creatures2d.js';
import { poissonDiscSample, batchStaticMeshes, applyFlipAndReframe } from './vendor/poisson_scatter.js';
import { createParametricHouse, createParametricRoom, createParametricFurniture, createParametricRoadSegment, createParametricStreetProp } from './vendor/world_prefabs.js';

// Ensure no reversed GLSL smoothstep remains in toon_head_sdf.js
const sdfSrc = fs.readFileSync('./vendor/toon_head_sdf.js', 'utf8');
assert.ok(!sdfSrc.includes('smoothstep(1.0, 0.2'), 'Found reversed GLSL smoothstep in toon_head_sdf.js');

const box = new THREE.BoxGeometry(1, 1, 1);
const welded = createWeldedOutlineGeometry(THREE, box);
const sn = welded.attributes.aSmoothNormal;
const exp = 1 / Math.sqrt(3);
assert.ok(Math.abs(Math.abs(sn.getX(0)) - exp) < 0.01);

const head = createSdfFaceHead(THREE, { glasses: true });
head.setMood('happy', { gaze: [0.1, 0.2] });
assert.equal(head.uniforms.uHappyArc.value, 1.0);
const hand = new THREE.Object3D(), prop = new THREE.Object3D();
attachPropToHandBone(prop, hand, { scale: 1.25 });
assert.equal(prop.parent, hand);

const cam = createWhipCameraPath([{ t: 0, pos: [0, 1.5, 5], look: [0, 1, 0] }, { t: 1, pos: [6, 1.5, 2], look: [0, 1, 0] }]);
assert.ok(cam(0.86).suggestedBlurSamples >= 4);
const streaks = createSpeedStreaks(THREE, { count: 4 });
streaks.update(0.2, false);
assert.equal(streaks.group.visible, false);
assert.equal(findDuplicateCastSignatures([
  { id: 'a', hair: 'short', outfit: 'coat', accent: '#fff', gear: ['bag', 'hat'] },
  { id: 'b', hair: 'short', outfit: 'coat', accent: '#fff', gear: ['hat', 'bag'] },
]).length, 1);
assert.ok(computeCharacterSignature({ id: 'x' }).length > 0);

// 3-point capsule triangle collision check catches low feet clipping too
const validator = createSceneValidator(THREE);
const lowBar = new THREE.Mesh(new THREE.BoxGeometry(2, 0.15, 0.2), new THREE.MeshBasicMaterial());
lowBar.name = 'LowBar';
lowBar.position.set(0, 0.2, 0.18);
const hero = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.8, 0.4), new THREE.MeshBasicMaterial());
hero.name = 'Hero';
hero.position.set(0, 0.9, 0.0);
const errs = validator.checkTriangleCollisions([hero], [lowBar], { radius: 0.28, minDepth: 0.04 });
assert.ok(errs.some(e => e.type === 'TRIANGLE_COLLISION'), 'Expected low-bar capsule TRIANGLE_COLLISION');

// v3.1 modular asset library tests
assert.equal(Object.keys(FACS_EMOTIONS).length, 15);
assert.equal(Object.keys(VISEMES).length, 7);
assert.equal(sampleVisemeTrack([{ t_start: 0.2, t_end: 0.5, viseme: 'D' }], 0.35), 'D');
assert.equal(sampleVisemeTrack([{ t_start: 0.2, t_end: 0.5, viseme: 'D' }], 1.0), 'X');
assert.ok(computeAutoBlink(0.1, 1) === 0 || computeAutoBlink(0.1, 1) === 1);

const hair = JSON.parse(fs.readFileSync('./assets/parts/hair.json', 'utf8')).parts;
const tops = JSON.parse(fs.readFileSync('./assets/parts/tops.json', 'utf8')).parts;
const bottoms = JSON.parse(fs.readFileSync('./assets/parts/bottoms.json', 'utf8')).parts;
const footwear = JSON.parse(fs.readFileSync('./assets/parts/footwear.json', 'utf8')).parts;
const accessories = JSON.parse(fs.readFileSync('./assets/parts/accessories.json', 'utf8')).parts;
const pals = JSON.parse(fs.readFileSync('./assets/palettes.json', 'utf8'));
const parts = { hair, tops, bottoms, footwear, accessories };
const c1 = composeCharacterRecipe('teacher_01', parts, pals);
const c2 = composeCharacterRecipe('teacher_01', parts, pals);
const c3 = composeCharacterRecipe('runner_02', parts, pals);
assert.equal(c1.signature, c2.signature, 'Seeded recipe must be deterministic');
assert.notEqual(c1.signature, c3.signature, 'Different seeds must diversify characters');
assert.equal(Object.keys(BODY_PRESETS).length, 7);
assert.equal(hashSeed('abc'), hashSeed('abc'));
assert.ok(Object.keys(QUADRUPED_SPECIES).length >= 5 && Object.keys(BIRD_SPECIES).length >= 5);

// Poisson disc guarantees minDist clearance & respects exclusions
const pts = poissonDiscSample({ width: 24, depth: 24, minDist: 3.0, seed: 9, exclusions: [{ kind: 'circle', x: 0, z: 0, r: 4.0 }] });
assert.ok(pts.length >= 6, 'Expected poisson sample points');
for (let i = 0; i < pts.length; i++) {
  assert.ok(Math.hypot(pts[i][0], pts[i][1]) >= 4.0, 'Excluded center violated');
  for (let j = i + 1; j < pts.length; j++) {
    assert.ok(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) >= 2.99, 'minDist violated');
  }
}

// Parametric 3D prefabs obey bottom_center y=0 pivot contract
for (const obj of [
  createParametricHouse(THREE, { style: 'cottage' }),
  createParametricHouse(THREE, { style: 'shop' }),
  createParametricRoom(THREE, {}),
  createParametricRoadSegment(THREE, { crosswalk: true }),
  createParametricFurniture(THREE, 'bed'),
  createParametricFurniture(THREE, 'sofa'),
  createParametricStreetProp(THREE, 'lamp'),
]) {
  assert.equal(obj.userData.pivot, 'bottom_center');
  assert.ok(Array.isArray(obj.userData.bbox_m) && obj.userData.bbox_m.every(n => n > 0));
}
const bMat = new THREE.MeshBasicMaterial();
const batched = batchStaticMeshes(THREE, [new THREE.Mesh(new THREE.BoxGeometry(1,1,1), bMat), new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.4,1,8), bMat)], bMat);
assert.ok(batched);
const testCam = new THREE.PerspectiveCamera(45, 1, 0.2, 100); testCam.position.set(2, 2, 5);
applyFlipAndReframe(testCam, { mirrorX: true, yawOffsetDeg: 30, fovShift: 5 });
assert.equal(testCam.fov, 50);

// v3.3 char3d_rig zero-box shared ink cache check (Node-safe: skip canvas face textures cleanly if unavailable)
const mInk1 = getSharedInkMaterial('#160434', 0.014);
const mInk2 = getSharedInkMaterial('#160434', 0.014);
assert.equal(mInk1, mInk2, 'getSharedInkMaterial must reuse cached ShaderMaterial');
const smGeo = createSmoothOutlineGeo(new THREE.SphereGeometry(0.3, 12, 8));
assert.ok(smGeo.attributes.aSmoothNormal, 'Expected aSmoothNormal attribute');
const tMat = createToon3ZoneMaterial('#ffffff', '#eeeaf8', '#bcb2d6');
assert.ok(tMat.fragmentShader.includes('1.0 - smoothstep(-0.26, 0.28, vLocalY)'), 'Expected non-reversed smoothstep in char3d_rig.js');
assert.equal(typeof createToon3DCharacter, 'function');
const rigSrc = fs.readFileSync('./vendor/char3d_rig.js', 'utf8');
assert.ok(rigSrc.includes('armR.shoulder.rotation.x = -sL * 0.38'), 'Expected contralateral arm swing fix');
assert.ok(rigSrc.includes('legL.ankle.rotation.x = sL * 0.22'), 'Expected fixed heel-strike ankle rocker sign');
assert.ok(rigSrc.includes('buildSculptedHairShortFluffy') && rigSrc.includes('buildRoundGlasses') && rigSrc.includes('buildAdventureBoot'), 'Expected explorer archetype builders');

console.log('NODE_UNIT_OK');
"""
            nr = subprocess.run(["node", "--input-type=module", "-e", node_test], cwd=REPO, capture_output=True, text=True)
            assert nr.returncode == 0 and "NODE_UNIT_OK" in nr.stdout, f"Node unit tests failed: {nr.stderr}\n{nr.stdout}"

        print("ALL_MCP_AND_AUDIT_TESTS_PASSED")
    finally:
        proc.terminate()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
