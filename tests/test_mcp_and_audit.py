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
    # Ensure gitignored flat vendor/ stage is synced from canonical combo folders!
    sys.path.insert(0, REPO)
    from mcp_server.common import sync_vendor_stage
    sync_info = sync_vendor_stage()
    assert sync_info["ok"] and sync_info["total"] >= 50, f"Vendor stage sync failed: {sync_info}"
    chk_layout = subprocess.run([sys.executable, os.path.join(REPO, "scripts", "build_vendor.py"), "--check"], capture_output=True, text=True)
    assert chk_layout.returncode == 0, f"Combo-folder layout check failed: {chk_layout.stdout} {chk_layout.stderr}"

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
            "studio_plan_char_anim",
            "studio_fetch_motion_clip",
            "studio_retarget_motion",
            "studio_direct_storyboard",
            "studio_critique_storyboard",
            "studio_preview_motion",
            "studio_generate_lipsync_data",
            "studio_package_toonforge_zip",
        }, f"Unexpected tools: {names}"
        assert init["result"]["serverInfo"]["version"] == "6.9.0"

        # 1. Scaffold default photoreal_3d project (now has full Studio Kit parity + characters2d.js + camera_rig.js!)
        proj = os.path.join(tmp, "demo_reel")
        res = rpc(proc, "tools/call", {
            "name": "studio_scaffold_project",
            "arguments": {"project_dir": proj, "title": "Test Reel", "duration_sec": 5.0},
        }, req_id=3)
        data = json.loads(res["result"]["content"][0]["text"])
        assert data["threejs_bundled"], "Expected vendor/three.module.js in scaffold"
        assert data["studio_kit_bundled"] is True, f"Expected photoreal_3d Studio Kit parity: {data}"
        assert data["characters2d_bundled"] is True, "v4.0 bundles characters2d.js in CORE_3D_KIT_MODULES"
        assert os.path.isfile(os.path.join(proj, "vendor", "camera_rig.js")), "Expected vendor/camera_rig.js in scaffold"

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

        # 4f5. Unit-test GLB external URI parser & hardened path-traversal guard directly
        sys.path.insert(0, os.path.dirname(SERVER))
        import server as srv
        import struct as st
        gj = json.dumps({"images": [{"uri": "Textures/colormap.png"}], "buffers": [{"uri": "data:application/octet-stream;base64,AA=="}]}).encode("utf-8")
        pad = (4 - (len(gj) % 4)) % 4
        gj_p = gj + b" " * pad
        fake_glb = b"glTF" + st.pack("<II", 2, 20 + len(gj_p)) + st.pack("<II", len(gj_p), 0x4E4F534A) + gj_p
        assert srv._parse_glb_external_uris(fake_glb) == ["Textures/colormap.png"]
        for bad_rel in ("../secret.png", "%2e%2e/secret.png", "file:///etc/passwd", "javascript:alert(1)", "//evil/x", "C:\\Windows\\x", "a\x00b.png"):
            try:
                srv._safe_rel_path(bad_rel)
                raise AssertionError(f"Expected ValueError on unsafe path: {bad_rel}")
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
        assert hbad_data["ok"] is False and any("NO_MATCH" if False else "characters2d.js" in i for i in hbad_data["issues"]) or any(r in " ".join(hbad_data["warnings"]) for r in ("[RULE-008]", "[RULE-009]")), f"Expected hybrid bad check: {hbad_data}"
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

        # Verify studio_plan_char_anim timeline planner (velocity coupling, foot-skate warning, abrupt blend warning, blinks)
        anim_res = json.loads(rpc(proc, "tools/call", {
            "name": "studio_plan_char_anim",
            "arguments": {
                "project_dir": proj,
                "character_id": "hero",
                "duration_sec": 8.0,
                "beats": [
                    {"id": "b1", "t_start": 0.0, "t_end": 2.0, "pose": "walk", "expr": "focused", "pos_start": [0, 0, 0], "pos_end": [0, 0, 1.6]},
                    {"id": "b2", "t_start": 2.0, "t_end": 4.0, "pose": "shock", "expr": "surprised", "blend_sec": 0.05},
                    {"id": "b3", "t_start": 4.0, "t_end": 6.0, "pose": "walk", "expr": "happy", "pos_start": [0, 0, 1.6], "pos_end": [0, 0, 1.6]},
                ],
            },
        }, req_id=136)["result"]["content"][0]["text"])
        assert anim_res["ok"] is True and os.path.isfile(anim_res["timeline_path"]), f"Anim plan failed: {anim_res}"
        assert anim_res["timeline"]["beats"][0]["dist_m"] == 1.6 and anim_res["timeline"]["beats"][0]["speed"] == 0.8
        assert anim_res["timeline"]["beats"][1]["expr"] == "shock" and anim_res["timeline"]["beats"][1]["anticipate_sec"] > 0
        assert any("abrupt transition" in w for w in anim_res["warnings"]), f"Expected abrupt blend warning: {anim_res}"
        assert any("foot-skate" in w for w in anim_res["warnings"]), f"Expected foot-skate warning: {anim_res}"
        assert len(anim_res["timeline"]["blinks"]) >= 1

        # Verify [RULE-028] anti-robot static audit guardrails
        m28_dir = os.path.join(tmp, "r28_reel")
        shutil.copytree(proj, m28_dir)
        with open(os.path.join(m28_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write(
                "\nimport { createToon3DCharacter } from './vendor/char3d_rig.js';\n"
                "const x = lerp(0, 2, u); hero.update(t, { mode: 'walk', speed: 0.72 });\n"
                "if (pose === 'pickup') { pelvis.position.y = 0.52; }\n"
            )
        m28_d = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": m28_dir}}, req_id=137)["result"]["content"][0]["text"])
        assert sum(1 for w in m28_d["warnings"] if "[RULE-028]" in w) >= 2, f"Expected both [RULE-028] warnings: {m28_d}"

        # Verify [RULE-029] disembodied 2D hand overlay & blind floor pickup guardrails
        m29_dir = os.path.join(tmp, "r29_reel")
        shutil.copytree(proj, m29_dir)
        with open(os.path.join(m29_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\ndrawNewspaperHandsOverlay(ctx, 1280, 720, {});\nconst floorPaper = {}; const p = 'pickup';\n")
        m29_d = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": m29_dir}}, req_id=138)["result"]["content"][0]["text"])
        assert sum(1 for w in m29_d["warnings"] if "[RULE-029]" in w) >= 2, f"Expected both [RULE-029] warnings: {m29_d}"

        # Verify studio_fetch_motion_clip catalog (offline!) + studio_retarget_motion on synthetic CMU-style BVH
        mc_list = json.loads(rpc(proc, "tools/call", {"name": "studio_fetch_motion_clip", "arguments": {"preset": "list", "query": "dance"}}, req_id=139)["result"]["content"][0]["text"])
        assert mc_list["ok"] is True and mc_list["count"] >= 2 and any(p["preset"] == "dance_salsa" for p in mc_list["presets"]), f"Preset list failed: {mc_list}"

        synth_bvh = os.path.join(tmp, "synth_cmu.bvh")
        with open(synth_bvh, "w", encoding="utf-8") as bf:
            bf.write("""HIERARCHY
ROOT Hips
{
  OFFSET 0.0 0.0 0.0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Yrotation Xrotation
  JOINT Spine
  {
    OFFSET 0.0 5.0 0.0
    CHANNELS 3 Zrotation Yrotation Xrotation
    JOINT Head
    {
      OFFSET 0.0 4.0 0.0
      CHANNELS 3 Zrotation Yrotation Xrotation
      End Site { OFFSET 0.0 2.0 0.0 }
    }
    JOINT LeftArm
    {
      OFFSET 2.5 3.0 0.0
      CHANNELS 3 Zrotation Yrotation Xrotation
      JOINT LeftForeArm
      {
        OFFSET 4.0 0.0 0.0
        CHANNELS 3 Zrotation Yrotation Xrotation
        JOINT LeftHand
        {
          OFFSET 3.5 0.0 0.0
          CHANNELS 3 Zrotation Yrotation Xrotation
          End Site { OFFSET 1.0 0.0 0.0 }
        }
      }
    }
    JOINT RightArm
    {
      OFFSET -2.5 3.0 0.0
      CHANNELS 3 Zrotation Yrotation Xrotation
      JOINT RightForeArm
      {
        OFFSET -4.0 0.0 0.0
        CHANNELS 3 Zrotation Yrotation Xrotation
        JOINT RightHand
        {
          OFFSET -3.5 0.0 0.0
          CHANNELS 3 Zrotation Yrotation Xrotation
          End Site { OFFSET -1.0 0.0 0.0 }
        }
      }
    }
  }
  JOINT LeftUpLeg
  {
    OFFSET 1.5 -1.0 0.0
    CHANNELS 3 Zrotation Yrotation Xrotation
    JOINT LeftLeg
    {
      OFFSET 0.0 -7.0 0.0
      CHANNELS 3 Zrotation Yrotation Xrotation
      JOINT LeftFoot
      {
        OFFSET 0.0 -7.0 0.0
        CHANNELS 3 Zrotation Yrotation Xrotation
        End Site { OFFSET 0.0 0.0 2.0 }
      }
    }
  }
  JOINT RightUpLeg
  {
    OFFSET -1.5 -1.0 0.0
    CHANNELS 3 Zrotation Yrotation Xrotation
    JOINT RightLeg
    {
      OFFSET 0.0 -7.0 0.0
      CHANNELS 3 Zrotation Yrotation Xrotation
      JOINT RightFoot
      {
        OFFSET 0.0 -7.0 0.0
        CHANNELS 3 Zrotation Yrotation Xrotation
        End Site { OFFSET 0.0 0.0 2.0 }
      }
    }
  }
}
MOTION
Frames: 4
Frame Time: 0.0333333
0 15 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0  0 0 0
0 15 1  0 10 0  0 0 8  0 5 0  0 40 0  0 50 0  0 0 0  0 -25 0  0 -30 0  0 0 0  0 0 -20  0 0 35  0 0 0  0 0 15  0 0 10  0 0 0
0 16 2  0 20 0  0 0 12  0 8 0  0 65 0  0 70 0  0 0 0  0 -35 0  0 -40 0  0 0 0  0 0 -30  0 0 45  0 0 0  0 0 22  0 0 15  0 0 0
0 15 3  0 10 0  0 0 6  0 4 0  0 30 0  0 25 0  0 0 0  0 -15 0  0 -20 0  0 0 0  0 0 -10  0 0 20  0 0 0  0 0 10  0 0 5  0 0 0
""")
        ret_res = json.loads(rpc(proc, "tools/call", {
            "name": "studio_retarget_motion",
            "arguments": {"bvh_path": synth_bvh, "project_dir": proj, "target_fps": 30, "loop_crossfade_sec": 0.04, "emit_js": True},
        }, req_id=140)["result"]["content"][0]["text"])
        assert ret_res["ok"] is True and ret_res["output_frames"] >= 4 and os.path.isfile(ret_res["clip_json_path"]) and os.path.isfile(ret_res["clip_js_path"]), f"Retarget failed: {ret_res}"
        assert len(ret_res["bones_mapped"]) >= 12 and ret_res["min_pelvis_y"] >= 0.22 and ret_res["min_foot_y"] >= -0.02
        clip_j = json.load(open(ret_res["clip_json_path"], encoding="utf-8"))
        assert "shoulderY" in clip_j["frames"][0]["armL"] and "hipZ" in clip_j["frames"][0]["legL"] and "pelvisPitch" in clip_j["frames"][0]

        # Verify [RULE-030] complex dance/fight raw Math.sin warning
        m30_dir = os.path.join(tmp, "r30_reel")
        shutil.copytree(proj, m30_dir)
        with open(os.path.join(m30_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nimport { createToon3DCharacter } from './vendor/char3d_rig.js';\n// boxing dance combo\nhero.armL.shoulder.rotation.x = Math.sin(t * 8);\n")
        m30_d = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": m30_dir}}, req_id=141)["result"]["content"][0]["text"])
        assert any("[RULE-030]" in w for w in m30_d["warnings"]), f"Expected [RULE-030] warning: {m30_d}"

        # Verify [RULE-031] blind kick timer & uncoupled solo fight clip warnings
        m31_dir = os.path.join(tmp, "r31_reel")
        shutil.copytree(proj, m31_dir)
        with open(os.path.join(m31_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nimport { sampleMocapClip } from './vendor/char3d_mocap.js';\nconst kickDt = lt - 2.80;\nconst a = MOCAP_PUNCH;\n")
        m31_d = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": m31_dir}}, req_id=142)["result"]["content"][0]["text"])
        assert sum(1 for w in m31_d["warnings"] if "[RULE-031]" in w) >= 2, f"Expected both [RULE-031] warnings: {m31_d}"

        # Verify studio_preview_motion (when Pillow is available)
        mp_out = os.path.join(tmp, "motion_sheet.png")
        mp_rpc = rpc(proc, "tools/call", {
            "name": "studio_preview_motion",
            "arguments": {
                "output_path": mp_out,
                "cols": 2,
                "frames": [
                    {"label": "F1", "status": "PASS", "actors": [{"state": {"pelvisY": 0.72, "armL": {"shoulderX": -0.22, "shoulderY": 1.55, "shoulderZ": 1.72, "elbowX": -1.42}, "armR": {"shoulderX": -0.08, "shoulderZ": -0.08, "elbowX": -0.22}, "legL": {"hipX": 0, "kneeX": 0.03, "ankleX": -0.03}, "legR": {"hipX": 0, "kneeX": 0.03, "ankleX": -0.03}}}]},
                    {"label": "F2", "status": "FAIL", "props": [{"pos": [0.2, 0.18, 0.5], "radius": 0.18}], "actors": [{"state": {"pelvisY": 0.72}}]},
                ],
            },
        }, req_id=143)
        if importlib.util.find_spec("PIL") is not None:
            mp_res = json.loads(mp_rpc["result"]["content"][0]["text"])
            assert mp_res["ok"] is True and mp_res["frames_rendered"] == 2 and mp_res["bytes"] > 2000, f"Motion preview failed: {mp_res}"
        else:
            assert mp_rpc["result"].get("isError") is True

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
import { solveTwoBoneLegIK, evaluateGait, sampleBeatPose, applyCharacterMotion } from './vendor/char3d_anim.js';
import { createSmartObject, solveTwoBoneArmIK, deadBlend, evaluatePickupLift, evaluateTwoHandHold, verifyCharacterContacts } from './vendor/char3d_interact.js';
import { wrapAngle, lerpAngle, blendCharacterStates, sampleMocapClip, applyMocapRootAndMotion } from './vendor/char3d_mocap.js';
import { computeRigEffectors, detectImpactEvent, evaluateBallisticLaunch, computePairedSpacing, solvePairedFightFrame, verifySceneEvents } from './vendor/char3d_events.js';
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
assert.ok(rigSrc.includes('evaluateGait') && rigSrc.includes('applyCharacterMotion'), 'Expected char3d_rig.js wired to char3d_anim.js');
assert.ok(rigSrc.includes('buildSculptedHairShortFluffy') && rigSrc.includes('buildRoundGlasses') && rigSrc.includes('buildAdventureBoot'), 'Expected explorer archetype builders');

// v3.4 char3d_anim biomechanics & anti-skate unit tests
const ikMid = solveTwoBoneLegIK(-0.62, 0.08, 0.34, 0.38);
assert.ok(Number.isFinite(ikMid.hipX) && Number.isFinite(ikMid.kneeX) && ikMid.kneeX > 0.05, 'Expected valid knee bend IK');
const g0 = evaluateGait(0.0, { dist: 0.0, speed: 0.8 });
const gHalf = evaluateGait(0.5, { dist: 0.46, speed: 0.8 }); // exactly 1 step later!
assert.equal(g0.legL.footY, 0.0, 'Heel strike foot must plant at y=0');
assert.ok(g0.armR.shoulderX < -0.2 && g0.armL.shoulderX > 0.2, 'At legL heel-strike, opposite armR must swing forward (-rotX)');
assert.ok(gHalf.armL.shoulderX < -0.2 && gHalf.armR.shoulderX > 0.2, 'Half cycle later, armL swings forward (-rotX)');
assert.equal(gHalf.legR.footZ, g0.legL.footZ, 'Half-cycle bilateral symmetry: legR must match legL start');
assert.ok(g0.legL.footZ > 0 && gHalf.legL.footZ < 0, 'Distance-coupled stride must invert across stance/swing (with double-support overlap)');
for (let k = 0; k < 20; k++) {
  const gk = evaluateGait(k * 0.1, { dist: k * 0.08, speed: 0.8 });
  assert.ok(gk.legL.footY >= 0 && gk.legR.footY >= 0, 'Feet must never clip below ground y=0');
}
// Anticipation + smooth blend + overshoot check
const tl = {
  blinks: [1.5],
  beats: [
    { id: 'w', t_start: 0.0, t_end: 1.0, pose: 'walk', expr: 'deadpan', dist_m: 0.8, speed: 0.8, blend_sec: 0.2 },
    { id: 's', t_start: 1.0, t_end: 2.0, pose: 'shock', expr: 'shock', blend_sec: 0.24, anticipate_sec: 0.14, overshoot: true },
  ],
};
const preAnt = sampleBeatPose(0.93, tl);
const atStart = sampleBeatPose(1.01, tl);
const settled = sampleBeatPose(1.9, tl);
assert.ok(preAnt.squashY < 1.0, 'Expected anticipation squash dip before shock');
assert.ok(atStart.pelvisY < settled.pelvisY + 0.15, 'Expected smooth blend at beat boundary (no hard snap)');
const blinkBeat = sampleBeatPose(1.55, tl);
assert.equal(blinkBeat.blinking, true, 'Expected scheduled blink flag');
assert.equal(blinkBeat.expr, 'shock', 'Expected active expression preserved during non-destructive blink');
const fakeChar = {
  pelvis: { position: { set(x,y,z){ this.x=x;this.y=y;this.z=z; } }, rotation: { set(){} } },
  torsoGrp: { rotation: { set(){} }, scale: { set(x,y,z){ this.x=x;this.y=y;this.z=z; } } },
  headPivot: { rotation: { set(){} } },
  armL: { shoulder: { rotation: { set(){} } }, elbow: { rotation: { set(){} } } },
  armR: { shoulder: { rotation: { set(){} } }, elbow: { rotation: { set(){} } } },
  legL: { hip: { rotation: { set(){} } }, knee: { rotation: { set(){} } }, ankle: { rotation: { set(){} } } },
  legR: { hip: { rotation: { set(){} } }, knee: { rotation: { set(){} } }, ankle: { rotation: { set(){} } } },
  setExpression(e) { this.expr = e; },
};
applyCharacterMotion(fakeChar, settled);
assert.equal(fakeChar.expr, 'shock');
assert.ok(Math.abs(fakeChar.torsoGrp.scale.x * fakeChar.torsoGrp.scale.x * fakeChar.torsoGrp.scale.y - 1.0) < 0.01, 'Expected volume preservation');

// v3.5 char3d_interact Smart Objects, Arm IK, Full-Squat Pickup & Closed-Chain Hold tests
const smartPaper = createSmartObject({ name: 'paper', position: { x: 0, y: 0.04, z: 0.44 } }, { heightMode: 'floor', graspType: 'two_hand', leftGrip: [0.30, 0, 0], rightGrip: [-0.30, 0, 0] });
assert.equal(smartPaper.heightMode, 'floor');
assert.ok(smartPaper.leftGrip[0] > 0 && smartPaper.rightGrip[0] < 0, 'Un-crossed anatomical grip sockets (+X=L, -X=R)');
const aIK = solveTwoBoneArmIK(0.02, -0.22, 0.34, 0.24, 0.28, -1);
assert.ok(aIK.elbowX <= 0 && Number.isFinite(aIK.shoulderX), 'Expected valid forward-bending elbow IK');
assert.ok(Math.abs(deadBlend(0, 0, 1, 2.0, 0.08) - 1.0) < 0.01, 'Dead blend must settle cleanly');
const pkStart = evaluatePickupLift(0.0, smartPaper, { charScale: 1.0 });
const pkGrab = evaluatePickupLift(0.42, smartPaper, { charScale: 1.0 });
const pkLifted = evaluatePickupLift(1.0, smartPaper, { charScale: 1.0 });
assert.equal(pkStart.attached, false);
assert.equal(pkGrab.attached, true);
assert.ok(pkGrab.state.pelvisY <= 0.48, 'Floor pickup must full-squat deeply (not half-bend!)');
assert.ok(pkGrab.contactErrorM < 0.025, `Grasp real FK error too high: ${pkGrab.contactErrorM}`);
assert.ok(pkLifted.propLocalPos[1] > 1.0, 'Prop must lift smoothly up to chest height');
const holdR = evaluateTwoHandHold(1.2, smartPaper, { shakeAmp: 0.6 });
assert.ok(holdR.contactErrorM < 0.025, `Hold real FK error too high: ${holdR.contactErrorM}`);
assert.equal(verifyCharacterContacts([{ ...pkGrab, heightMode: 'floor' }, { ...holdR, heightMode: 'hand' }]).ok, true);
const badQA = verifyCharacterContacts([{ attached: true, contactErrorM: 0.15, heightMode: 'floor', phase: 'grasp', state: { pelvisY: 0.68 } }]);
assert.equal(badQA.ok, false);
assert.equal(badQA.errors.length, 2, 'QA must catch both REACH_MISS and HALF_SQUAT_FLOOR_FAIL');

// v3.6 char3d_mocap shortest-arc angle wrapping & deterministic mocap clip playback tests
assert.ok(Math.abs(wrapAngle(Math.PI * 1.5) - (-Math.PI * 0.5)) < 1e-6);
const midAng = lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
assert.ok(Math.abs(Math.abs(midAng) - Math.PI) < 0.05, `lerpAngle must wrap shortest arc across +-PI, got ${midAng}`);
const mockClip = {
  fps: 30,
  duration_sec: 1.0,
  frames: [
    { pelvisX: 0, pelvisY: 0.72, pelvisZ: 0, pelvisYaw: 0, pelvisRoll: 0, torsoPitch: 0, torsoYaw: 0, torsoRoll: 0, headPitch: 0, headYaw: 0, headRoll: 0, armL: { shoulderX: 0, shoulderZ: 0.1, elbowX: -0.2 }, armR: { shoulderX: 0, shoulderZ: -0.1, elbowX: -0.2 }, legL: { hipX: 0, kneeX: 0.05, ankleX: -0.05 }, legR: { hipX: 0, kneeX: 0.05, ankleX: -0.05 }, rootPos: [0, 0, 0] },
    { pelvisX: 0, pelvisY: 0.68, pelvisZ: 0, pelvisYaw: 0.4, pelvisRoll: 0.05, torsoPitch: 0.25, torsoYaw: -0.2, torsoRoll: 0, headPitch: -0.1, headYaw: 0.1, headRoll: 0, armL: { shoulderX: -1.4, shoulderZ: 0.2, elbowX: -0.6 }, armR: { shoulderX: -0.5, shoulderZ: -0.3, elbowX: -1.1 }, legL: { hipX: -0.3, kneeX: 0.4, ankleX: -0.1 }, legR: { hipX: 0.2, kneeX: 0.1, ankleX: -0.1 }, rootPos: [0.2, 0.05, 0.5] },
  ],
};
const ms = sampleMocapClip(0.5 / 30, mockClip, { expr: 'angry', rootScale: 1.0 });
assert.equal(ms.expr, 'angry');
assert.ok(Math.abs(ms.armL.shoulderX - (-0.7)) < 0.02);
const blendedM = blendCharacterStates(ms, settled, 0.5);
assert.ok(Number.isFinite(blendedM.pelvisY));
const mcFake = {
  root: { position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } } },
  pelvis: { position: { set(){} }, rotation: { set(){} } },
  torsoGrp: { rotation: { set(){} }, scale: { set(){} } },
  headPivot: { rotation: { set(){} } },
  armL: { shoulder: { rotation: { set(){} } }, elbow: { rotation: { set(){} } } },
  armR: { shoulder: { rotation: { set(){} } }, elbow: { rotation: { set(){} } } },
  legL: { hip: { rotation: { set(){} } }, knee: { rotation: { set(){} } }, ankle: { rotation: { set(){} } } },
  legR: { hip: { rotation: { set(){} } }, knee: { rotation: { set(){} } }, ankle: { rotation: { set(){} } } },
  setExpression(e) { this.expr = e; },
};
applyMocapRootAndMotion(mcFake, ms, { applyRoot: true, basePos: [1, 0, 2] });
assert.ok(mcFake.root.position.x > 1.0 && mcFake.expr === 'angry');

// v3.7 char3d_events generic impact physics, paired fight spacing/recoil & wave gesture QA
const wEffA = computeRigEffectors(sampleBeatPose(0.1, [{ id: 'w', t_start: 0, t_end: 2, pose: 'wave' }]), [0, 0, 0], 0, 1.02);
const wEffB = computeRigEffectors(sampleBeatPose(0.5, [{ id: 'w', t_start: 0, t_end: 2, pose: 'wave' }]), [0, 0, 0], 0, 1.02);
assert.ok(wEffA.handL[1] > wEffA.shoulderL[1] + 0.12, `Wave hand must rise above shoulder! got h=${wEffA.handL[1]} sh=${wEffA.shoulderL[1]}`);
assert.ok(Math.hypot(wEffA.handL[0] - wEffB.handL[0], wEffA.handL[1] - wEffB.handL[1]) > 0.10, 'Wave hand must actually swing!');

const ballTgt = [0.0, 0.18, 0.52];
const impEv = detectImpactEvent((t) => computeRigEffectors({
  pelvisY: 0.72,
  legL: { hipX: -Math.sin(Math.min(1, t) * Math.PI * 0.5) * 1.15, kneeX: 0.1, ankleX: 0 },
  legR: { hipX: 0, kneeX: 0.02, ankleX: -0.02 },
}, [0, 0, 0], 0, 1.02), ballTgt, { tStart: 0, tEnd: 1.5, fps: 60, effector: 'toeL', effectorRadius: 0.14, targetRadius: 0.18 });
assert.equal(impEv.hit, true, `Expected real foot->ball impact detection, minDist=${impEv.minDistM}`);
const preBall = evaluateBallisticLaunch(impEv.tImpact - 0.1, impEv, { restPos: ballTgt });
const postBall = evaluateBallisticLaunch(impEv.tImpact + 0.35, impEv, { restPos: ballTgt });
assert.equal(preBall.launched, false);
assert.equal(preBall.pos[2], ballTgt[2], 'Ball MUST stay pinned before contact!');
assert.ok(postBall.launched && postBall.pos[2] > ballTgt[2] + 0.5, 'Ball must fly forward after impact!');

const sp = computePairedSpacing([-1.5, 0, 0], [1.5, 0, 0], { mode: 'fight' });
assert.ok(Math.abs(sp.distance - 1.08) < 0.01 && Math.abs(sp.yawA - Math.PI * 0.5) < 0.01);
const punchSt = { pelvisY: 0.72, torsoPitch: 0.28, armR: { shoulderX: -1.55, shoulderY: 0, shoulderZ: -0.04, elbowX: -0.04 }, armL: { shoulderX: -0.8, shoulderY: 0, shoulderZ: 0.2, elbowX: -1.4 }, legL: { hipX: 0, kneeX: 0.05, ankleX: 0 }, legR: { hipX: 0, kneeX: 0.05, ankleX: 0 } };
const idleSt = { pelvisY: 0.72, armL: { shoulderX: 0, shoulderZ: 0.05, elbowX: -0.2 }, armR: { shoulderX: 0, shoulderZ: -0.05, elbowX: -0.2 }, legL: { hipX: 0, kneeX: 0.03, ankleX: 0 }, legR: { hipX: 0, kneeX: 0.03, ankleX: 0 } };
const pf = solvePairedFightFrame(punchSt, sp.posA, sp.yawA, idleSt, sp.posB, sp.yawB, { hitRadius: 0.56 });
assert.equal(pf.hitB, true, `Expected paired fight hit recoil, dist=${pf.minFistDistAtoB}`);
assert.equal(pf.stateB.expr, 'shock');
assert.equal(verifySceneEvents({ impacts: [{ ...impEv, prematureMoves: 0 }], fights: [{ hitFrames: 4, minFistDist: pf.minFistDistAtoB, bodyDist: sp.distance, minBodyDist: sp.distance }], gestures: [{ kind: 'wave', maxHandAboveShoulder: 0.24, handSwingSpan: 0.22 }] }).ok, true);
const badEv = verifySceneEvents({ impacts: [{ hit: false, effector: 'toeL', minDistM: 0.85, hitThreshold: 0.30, prematureMoves: 5 }], fights: [{ hitFrames: 0, minFistDist: 1.3, bodyDist: 1.96, minBodyDist: 1.96 }], gestures: [{ kind: 'wave', maxHandAboveShoulder: 0.02, handSwingSpan: 0.04 }] });
assert.equal(badEv.ok, false);
assert.ok(badEv.errors.length >= 4, `Expected auto-fail QA to catch missed kick, premature move, whiffed attack & bad wave: ${JSON.stringify(badEv)}`);

// v3.8 vendor/director_cam.js Toric framing, headroom, look-room, occlusion & 180-axis check
import { computeShotScore, solveDirectedCamera, checkAxis180 } from './vendor/director_cam.js';
const heroBox = { min: [-0.35, 0, -0.35], max: [0.35, 1.65, 0.35] };
const blockerBox = { min: [-0.55, 0, 1.5], max: [0.55, 2.2, 1.9] };
const axSame = checkAxis180([2, 1.5, 4], [-1, 1.5, 4], [0, 0, 0], [3, 0, 0]);
const axCross = checkAxis180([2, 1.5, 4], [2, 1.5, -4], [0, 0, 0], [3, 0, 0]);
assert.equal(axSame.crossed, false);
assert.equal(axCross.crossed, true);
const blockedEval = computeShotScore([0, 1.4, 3.8], [0, 1.0, 0], 38, 16 / 9, heroBox, { obstacles: [blockerBox], shotType: 'action_ms' });
assert.ok(blockedEval.visScore < 0.25, `Expected occlusion blocker to reduce visScore, got ${blockedEval.visScore}`);
const solvedCam = solveDirectedCamera({ subjectBox: heroBox, shotType: 'action_ms', aspect: 16 / 9, obstacles: [blockerBox] });
assert.ok(solvedCam.visScore >= 0.8 && solvedCam.score >= 0.55, `Expected solver to route around obstacle, got vis=${solvedCam.visScore} score=${solvedCam.score}`);

// v4.0 Regression Suite
import { SHOT_FRAMINGS, CAMERA_HEIGHT_MODES, CAMERA_MOVE_TYPES, evaluateCameraRig, computeDollyZoomFov, smoothDampScalar, resolveSpringArm, solveOTSShot, checkSafeZone9x16, createVirtualCamRig, computeCoCAperture, computeEvExposure } from './vendor/camera_rig.js';
import { SAFE_ZONE_9X16, lensMmToFov, applyRuleOfThirds, applyHandheldToBase } from './vendor/cinema_camera.js';
import { COLOR_SCRIPTS } from './vendor/cinema_post.js';
import { LIGHT_RIG_PRESETS, SKY_MOODS } from './vendor/world_enclosure.js';
import { createProceduralVehicle } from './vendor/vehicles3d.js';

// 1. camera_rig.js: 16 framings, 6 heights, 12+ moves, exact dolly_zoom constant H, smoothDamp, spring arm, OTS, safe zone
assert.ok(Object.keys(SHOT_FRAMINGS).length >= 16, 'Expected >=16 canonical SHOT_FRAMINGS');
assert.equal(Object.keys(CAMERA_HEIGHT_MODES).length, 6, 'Expected 6 terrain-relative height modes');
const dzBase = evaluateCameraRig({ move: 'dolly_zoom', tStart: 0, tEnd: 2, startPos: [0, 1.5, 3], startLook: [0, 1.2, 0], lensMm: 35, endDist: 6 }, 0.0);
const dzEnd = evaluateCameraRig({ move: 'dolly_zoom', tStart: 0, tEnd: 2, startPos: [0, 1.5, 3], startLook: [0, 1.2, 0], lensMm: 35, endDist: 6 }, 2.0);
const d0z = Math.hypot(dzBase.pos[0] - dzBase.look[0], dzBase.pos[1] - dzBase.look[1], dzBase.pos[2] - dzBase.look[2]);
const d1z = Math.hypot(dzEnd.pos[0] - dzEnd.look[0], dzEnd.pos[1] - dzEnd.look[1], dzEnd.pos[2] - dzEnd.look[2]);
const h0 = 2 * d0z * Math.tan((dzBase.fov * Math.PI / 180) * 0.5);
const h1 = 2 * d1z * Math.tan((dzEnd.fov * Math.PI / 180) * 0.5);
assert.ok(Math.abs(h0 - h1) < 0.02, `Vertigo dolly_zoom must preserve subject height: h0=${h0} h1=${h1}`);
const sdVel = { value: 0 };
const sdVal = smoothDampScalar(0, 10, sdVel, 0.25, 1000, 0.1);
assert.ok(sdVal > 0 && sdVal <= 10.0, `smoothDampScalar must not overshoot: ${sdVal}`);
const sa = resolveSpringArm([0, 1.5, 0], [0, 1.5, 6], [{ min: [-2, 0, 2.5], max: [2, 3, 3.0] }], { probeRadius: 0.2 });
assert.ok(sa.pulledIn && sa.camPos[2] < 2.5, `Expected spring arm pull-in before wall, got ${JSON.stringify(sa)}`);
const ots = solveOTSShot([0, 0, 0], [0, 0, 3], { shoulderSide: 'right' });
assert.ok(Array.isArray(ots.camPos) && Array.isArray(ots.camLook) && ots.lensMm >= 35, 'Expected valid solveOTSShot result');
assert.equal(checkSafeZone9x16({ visible: true, minX: 0.3, maxX: 0.7, minY: 0.2, maxY: 0.6 }).ok, true);
assert.equal(checkSafeZone9x16({ visible: true, minX: 0.3, maxX: 0.95, minY: 0.2, maxY: 0.90 }).ok, false);
assert.ok(SAFE_ZONE_9X16.xMin >= 0.10 && SAFE_ZONE_9X16.xMax <= 0.85 && SAFE_ZONE_9X16.yMin >= 0.14 && SAFE_ZONE_9X16.yMax <= 0.66);
for (const mv of ['static','dolly','truck','pedestal','pan_tilt','arc_orbit','crane_jib','dolly_zoom','snorricam','whip_pan','crash_zoom','pov']) {
  const ev = evaluateCameraRig({ move: mv, tStart: 0, tEnd: 1, startPos: [0, 1.5, 4], startLook: [0, 1.2, 0], endLook: [2, 1.2, 0], actorPos: [0, 0, 0] }, 0.5);
  assert.ok(ev.pos.every(Number.isFinite) && ev.look.every(Number.isFinite) && Number.isFinite(ev.fov), `Move ${mv} produced non-finite value`);
}
const vc = createVirtualCamRig();
const vr = vc.update([0.5, 0, 0.2], 1 / 30);
assert.ok(vr.look.every(Number.isFinite), 'VirtualCamRig update failed');
assert.ok(computeCoCAperture(50, 2.8) > 0 && computeEvExposure('warm_morning', 0) >= 0.5);

// 2. cinema_camera.js: smooth continuous lensMmToFov across aspect 0.80..0.90, Dutch roll preserved, non-drifting handheld
const f80 = lensMmToFov(24, { aspect: 0.80 });
const f85 = lensMmToFov(24, { aspect: 0.85 });
const f90 = lensMmToFov(24, { aspect: 0.90 });
assert.ok(f80 > f85 && f85 > f90 && Math.abs(f85 - f80) < 3.0 && Math.abs(f90 - f85) < 3.0, `lensMmToFov must be smooth monotonic across 0.80..0.90: ${f80}, ${f85}, ${f90}`);
const v4Cam = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100);
v4Cam.position.set(0, 1.5, 4);
applyRuleOfThirds(THREE, v4Cam, new THREE.Vector3(0, 1.2, 0), { side: 'left', dutchRollDeg: 7.5 });
assert.ok(Math.abs(v4Cam.rotation.z) > 0.05, 'applyRuleOfThirds must preserve Dutch roll');
const hhCamA = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100);
const hhCamB = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 100);
applyHandheldToBase(hhCamA, [0, 1.5, 4], 1.23, { ampPos: 0.05, lensMm: 50 });
applyHandheldToBase(hhCamB, [0, 1.5, 4], 1.23, { ampPos: 0.05, lensMm: 50 });
assert.deepEqual([hhCamA.position.x, hhCamA.position.y, hhCamA.position.z], [hhCamB.position.x, hhCamB.position.y, hhCamB.position.z], 'applyHandheldToBase must be deterministic without drift');

// 3. director_cam.js: Rule-of-Thirds offset, axisViolated flag, side-axis occlusion & near-plane clipping
const rotCam = solveDirectedCamera({ subjectBox: heroBox, shotType: 'cu', aspect: 9 / 16, facingVec: [1, 0, 0], prevCamPos: [2, 1.5, 4], axisRef: [[0, 0, 0], [3, 0, 0]] });
assert.equal(typeof rotCam.axisViolated, 'boolean');
assert.ok(rotCam.proj && Math.abs(rotCam.proj.centerX - 0.5) > 0.03, `Expected active Rule-of-Thirds offset, got ${JSON.stringify(rotCam.proj)}`);
const sideBlocker = { min: [1.5, 0, -0.55], max: [1.9, 2.2, 0.55] };
const sideEval = computeShotScore([3.8, 1.4, 0], [0, 1.0, 0], 38, 16 / 9, heroBox, { obstacles: [sideBlocker], shotType: 'ms' });
assert.ok(sideEval.visScore < 0.25, `Camera-basis ±X occlusion rays must catch side blocker, got vis=${sideEval.visScore}`);

// 4. motion_fx.js: zero 0.18m whip-pan backward snap across whip start
const wp = createWhipCameraPath([{ t: 0, pos: [0, 1.5, 5], look: [0, 1, 0] }, { t: 2, pos: [6, 1.5, 2], look: [0, 1, 0] }], { whipDur: 0.25, driftAmp: 0.18 });
const wpBefore = wp(1.749);
const wpAfter = wp(1.751);
const snapDist = Math.hypot(wpAfter.pos[0] - wpBefore.pos[0], wpAfter.pos[1] - wpBefore.pos[1], wpAfter.pos[2] - wpBefore.pos[2]);
assert.ok(snapDist < 0.08, `Whip-pan must not snap backward at start boundary, jump=${snapDist}`);
const dStreaks = createSpeedStreaks(THREE, { count: 4, dir: [0, 1, 0] });
dStreaks.update(0.2, false);
assert.equal(dStreaks.group.visible, false);

// 5. cinema_post.js & world_enclosure.js: locked v3.8.0 ACESFilmic look & rich presets (user-approved restore)
assert.ok(COLOR_SCRIPTS.warm_morning && COLOR_SCRIPTS.golden_hour && COLOR_SCRIPTS.cool_mystery);
const postSrc = fs.readFileSync('./vendor/cinema_post.js', 'utf8');
assert.ok(postSrc.includes('acesFilm') && postSrc.includes('splitTone'), 'cinema_post.js must keep v3.8.0 ACESFilmic splitTone look');
assert.ok(LIGHT_RIG_PRESETS.warm_morning && LIGHT_RIG_PRESETS.golden_hour && SKY_MOODS.morning && SKY_MOODS.golden && SKY_MOODS.night);
assert.ok(SKY_MOODS[LIGHT_RIG_PRESETS.cool_mystery.skyMood].horizon !== SKY_MOODS[LIGHT_RIG_PRESETS.golden_hour.skyMood].horizon);

// 6. vehicles3d.js, char3d_rig.js, char3d_anim.js (clap!), char3d_interact.js (table!), world_prefabs.js gable pediment
const suv = createProceduralVehicle(THREE, { bodyType: 'suv', paintColor: '#335577' });
assert.ok(suv.group.children.length >= 4 && suv.wheels.length === 4, 'Expected SUV procedural build with 4 wheels');
assert.ok(suv.group.getObjectByName('brake_caliper') || fs.readFileSync('./vendor/vehicles3d.js', 'utf8').includes('caliper'), 'Expected detached brake calipers');
assert.ok(rigSrc.includes('pow(max(c, vec3(0.0)), vec3(2.2))') && rigSrc.includes('* 0.45'), 'char3d_rig.js must keep rich v3.8.0 toon contrast & deep ink');
const clap0 = computeRigEffectors(sampleBeatPose(0.0, [{ id: 'c', t_start: 0, t_end: 2, pose: 'clap' }]), [0, 0, 0], 0, 1.0);
const clapPeak = computeRigEffectors(sampleBeatPose((Math.PI * 0.5) / 10.5, [{ id: 'c', t_start: 0, t_end: 2, pose: 'clap' }]), [0, 0, 0], 0, 1.0);
const d0 = Math.hypot(clap0.handL[0] - clap0.handR[0], clap0.handL[1] - clap0.handR[1], clap0.handL[2] - clap0.handR[2]);
const dPeak = Math.hypot(clapPeak.handL[0] - clapPeak.handR[0], clapPeak.handL[1] - clapPeak.handR[1], clapPeak.handL[2] - clapPeak.handR[2]);
assert.ok(dPeak < d0, `Clap peak must bring hands CLOSER, got rest=${d0.toFixed(3)} peak=${dPeak.toFixed(3)}`);
const tableProp = createSmartObject({ name: 'mug', position: { x: 0, y: 0.75, z: 0.44 } }, { heightMode: 'table', graspType: 'two_hand', leftGrip: [0.22, 0, 0], rightGrip: [-0.22, 0, 0] });
const tablePick = evaluatePickupLift(0.42, tableProp, { charScale: 1.0 });
assert.ok(tablePick.state.pelvisY > 0.55, `Table pickup (y=0.75) must NOT floor-squat, got pelvisY=${tablePick.state.pelvisY}`);
const houseG = createParametricHouse(THREE, { style: 'cottage', roofType: 'gable' });
assert.ok(houseG.children.length >= 8, 'Expected gable cottage with pediment end-caps');

console.log('NODE_UNIT_OK');
"""
            nr = subprocess.run(["node", "--input-type=module", "-e", node_test], cwd=REPO, capture_output=True, text=True)
            assert nr.returncode == 0 and "NODE_UNIT_OK" in nr.stdout, f"Node unit tests failed: {nr.stderr}\n{nr.stdout}"

        # v3.8 Creative Director tools: studio_direct_storyboard + studio_critique_storyboard + [RULE-032] + +Z/squint preview
        cd_proj = os.path.join(tmp, "cd_test")
        os.makedirs(cd_proj, exist_ok=True)
        dr_res = rpc(proc, "tools/call", {
            "name": "studio_direct_storyboard",
            "arguments": {
                "project_dir": cd_proj,
                "title": "CD Smoke Test",
                "style_preset": "thriller_story",
                "duration_sec": 18.0,
                "script_lines": [
                    "Subah darwaze pe akhbaar uthaya aur date dekh ke shock laga!",
                    "Front page par likha tha subah aath baje car hadsaa hoga.",
                    "Zoom karke photo dekhi to meri teal sedan ki plate thi.",
                    "Time sirf paanch minute bacha tha, haath kaampne lage.",
                    "Chaabi chhodi aur shanti se chai banane chala gaya.",
                    "Aath baje gate par akhbaar bilkul khaali mila!",
                    "Agar tumhe kal ki headline mile to kya badloge?",
                ],
            },
        }, req_id=90)
        dr_data = json.loads(dr_res["result"]["content"][0]["text"])
        assert dr_data["ok"] is True and dr_data["shots_count"] == 7, f"studio_direct_storyboard failed: {dr_data}"
        assert dr_data["critique"]["score"] >= 80, f"Auto-directed scaffold should pass >=80 rubric: {dr_data['critique']}"

        # Verify harsh critique rejects sloppy, monotonous, unmotivated, prop-teleporting blueprints!
        bad_bp = {
            "style_bible": {"mode": "stylized_3d", "color_script": ["warm_morning"]},
            "locations": [{"id": "loc1", "kind": "interior", "portals": []}],
            "shots": [
                {"id": "b1", "shot_type": "action_ms", "location_id": "loc1", "t_start": 0.0, "t_end": 5.5, "lens_mm": 35, "camera_move": "dolly", "motivated_by": "", "axis_180_side": "south", "fg_layer": "hero stands", "mg_layer": "hero stands", "bg_layer": "nice background", "action": "hero stands", "tension_score": 3, "prop_events": [{"prop_id": "keys", "event": "carry", "holder": "A"}]},
                {"id": "b2", "shot_type": "action_ms", "location_id": "loc1", "t_start": 5.5, "t_end": 11.0, "lens_mm": 35, "camera_move": "static", "axis_180_side": "north", "fg_layer": "wall", "mg_layer": "hero stands", "bg_layer": "empty room", "action": "generic", "tension_score": 3, "prop_events": [{"prop_id": "keys", "event": "carry", "holder": "B"}]},
                {"id": "b3", "shot_type": "action_ms", "location_id": "loc1", "t_start": 11.0, "t_end": 16.0, "lens_mm": 35, "axis_180_side": "north", "fg_layer": "wall", "mg_layer": "hero stands", "bg_layer": "empty room", "action": "tbd", "tension_score": 3},
                {"id": "b4", "shot_type": "action_ms", "location_id": "loc1", "t_start": 16.0, "t_end": 21.0, "lens_mm": 35, "axis_180_side": "north", "fg_layer": "wall", "mg_layer": "hero stands", "bg_layer": "empty room", "action": "tbd", "tension_score": 3},
            ],
        }
        cq_res = rpc(proc, "tools/call", {
            "name": "studio_critique_storyboard",
            "arguments": {"blueprint": bad_bp, "style_preset": "thriller_story"},
        }, req_id=91)
        cq_data = json.loads(cq_res["result"]["content"][0]["text"])
        assert cq_data["ok"] is False and cq_data["score"] < 40, f"Expected bad slop blueprint to FAIL hard: {cq_data}"
        codes = " ".join(cq_data["hard_failures"])
        for req_code in ("[CD-01]", "[CD-02]", "[CD-03]", "[CD-05]", "[CD-06]", "[CD-07]", "[CD-08]"):
            assert req_code in codes, f"Missing expected failure code {req_code} in {codes}"

        # Regression test: studio_preview_motion handles +Z camera + director_overlay + squint_silhouette!
        try:
            import PIL  # noqa: F401
            pv_path = os.path.join(tmp, "cd_squint.png")
            pv_res = rpc(proc, "tools/call", {
                "name": "studio_preview_motion",
                "arguments": {
                    "output_path": pv_path, "cols": 2, "card_width": 300, "card_height": 220,
                    "director_overlay": True,
                    "frames": [
                        {"label": "PlusZ", "status": "PASS", "cam_pos": [-1.2, 1.4, -2.5], "cam_look": [0, 1.0, 0.5], "eye_trace_xy": [0.35, 0.42], "actors": [{"pos": [0, 0, 0], "yaw": 0, "state": {"pelvisY": 0.72}}]},
                        {"label": "Squint", "status": "PASS", "squint_silhouette": True, "cam_pos": [0, 1.4, 3.2], "cam_look": [0, 0.9, 0], "eye_trace_xy": [0.65, 0.40], "actors": [{"pos": [0, 0, 0], "yaw": 0.5, "state": {"pelvisY": 0.72}}]},
                    ],
                },
            }, req_id=92)
            pv_data = json.loads(pv_res["result"]["content"][0]["text"])
            assert pv_data["ok"] is True and os.path.isfile(pv_path), f"Preview regression failed: {pv_data}"
        except ImportError:
            pass

        # Verify [RULE-032] audit surfaces warning on failing director_blueprint.json
        with open(os.path.join(cd_proj, "director_blueprint.json"), "w", encoding="utf-8") as f:
            json.dump(bad_bp, f)
        with open(os.path.join(cd_proj, "index.html"), "w", encoding="utf-8") as f:
            f.write('<html><meta name="duration" content="21.0"/></html>')
        with open(os.path.join(cd_proj, "app.js"), "w", encoding="utf-8") as f:
            f.write("window.renderFrame = () => {}; window.__toonforgeReady = true;")
        au_res = rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": cd_proj}}, req_id=93)
        au_data = json.loads(au_res["result"]["content"][0]["text"])
        assert any("[RULE-032]" in w for w in au_data["warnings"]), f"Expected [RULE-032] warning in audit: {au_data}"

        # v4.0 backend regressions: [CD-06] unconnected loc cut, [CD-07] carry without pickup, strict critique ok=False,
        # no setdefault score inflation, [RULE-033], strict_vram packaging block, and _analyze_frame_luma dark Noir check!
        bp_v4_bad = {
            "style_bible": {"mode": "stylized_3d", "color_script": ["night_noir"]},
            "locations": [{"id": "room_a", "kind": "interior", "portals": []}, {"id": "street_b", "kind": "exterior_street", "portals": []}],
            "shots": [
                {"id": "x1", "shot_type": "insert", "location_id": "room_a", "t_start": 0.0, "t_end": 2.0, "lens_mm": 50, "camera_move": "push_in", "motivated_by": "Reveals key clue", "fg_layer": "desk edge", "mg_layer": "hero grabs letter", "bg_layer": "dim window", "action": "hero snaps awake at clue", "prop_events": [{"prop_id": "letter", "event": "carry", "holder": "hero"}]},
                {"id": "x2", "shot_type": "ms", "location_id": "street_b", "t_start": 2.0, "t_end": 4.2, "lens_mm": 35, "camera_move": "static", "fg_layer": "lamp post", "mg_layer": "hero runs out", "bg_layer": "dark shops", "action": "hero rushes outside"},
            ],
        }
        cq_v4 = json.loads(rpc(proc, "tools/call", {"name": "studio_critique_storyboard", "arguments": {"blueprint": bp_v4_bad}}, req_id=94)["result"]["content"][0]["text"])
        all_v4_msgs = " ".join(cq_v4["warnings"] + cq_v4["hard_failures"])
        assert "[CD-06]" in all_v4_msgs and "Unconnected location cut" in all_v4_msgs, f"Missing [CD-06] portal graph check: {all_v4_msgs}"
        assert "[CD-07]" in all_v4_msgs and "no prior pickup" in all_v4_msgs, f"Missing [CD-07] carry-without-pickup check: {all_v4_msgs}"
        dr_v4 = json.loads(rpc(proc, "tools/call", {"name": "studio_direct_storyboard", "arguments": {"project_dir": os.path.join(tmp, "cd_v4_no_enrich"), "shots": bp_v4_bad["shots"], "locations": bp_v4_bad["locations"], "style_bible": bp_v4_bad["style_bible"]}}, req_id=95)["result"]["content"][0]["text"])
        assert dr_v4["critique_ok"] is False and dr_v4["ok"] is False, f"Expected critique_ok=False => ok=False (no silent inflation): {dr_v4}"

        # [RULE-033] catches ACES on night & near-black dielectric albedo
        r33_dir = os.path.join(tmp, "r33_reel")
        shutil.copytree(proj, r33_dir)
        with open(os.path.join(r33_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nconst post = createCinemaPostPipeline(renderer, scene, camera, { colorScript: 'night_noir', toneMapping: 'aces' });\nconst groundMat = new THREE.MeshStandardMaterial({ color: '#050505' });\n")
        r33_d = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": r33_dir}}, req_id=96)["result"]["content"][0]["text"])
        assert sum(1 for w in r33_d["warnings"] if "[RULE-033]" in w) >= 2, f"Expected both [RULE-033] warnings: {r33_d}"

        # strict_vram=True blocks packaging on m27_dir (ssScale=1.80 + 1024 reflRT)
        vram_pkg = json.loads(rpc(proc, "tools/call", {"name": "studio_package_toonforge_zip", "arguments": {"project_dir": m27_dir, "output_zip": os.path.join(tmp, "should_fail.zip")}}, req_id=97)["result"]["content"][0]["text"])
        assert vram_pkg["ok"] is False, f"Expected strict_vram=True to block m27 packaging: {vram_pkg}"

        # v4.0 regression: importing vendor/camera_rig.js MUST pass studio_audit_scene & studio_package_toonforge_zip cleanly!
        cam_rig_dir = os.path.join(tmp, "cam_rig_audit_ok")
        shutil.copytree(proj, cam_rig_dir)
        with open(os.path.join(cam_rig_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nimport { evaluateCameraRig, applyEvaluatedCamera } from './vendor/camera_rig.js';\nconst _cr = evaluateCameraRig({ move: 'dolly_zoom', tStart: 0, tEnd: 2 }, 0.5); console.log(Boolean(applyEvaluatedCamera), _cr.fov);\n")
        cr_aud = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": cam_rig_dir}}, req_id=98)["result"]["content"][0]["text"])
        assert cr_aud["ok"] is True and not cr_aud["issues"] and not cr_aud["warnings"], f"camera_rig.js must pass audit with 0 issues/warnings: {cr_aud}"
        cr_pkg = json.loads(rpc(proc, "tools/call", {"name": "studio_package_toonforge_zip", "arguments": {"project_dir": cam_rig_dir, "output_zip": os.path.join(tmp, "cam_rig_ok.zip")}}, req_id=99)["result"]["content"][0]["text"])
        assert cr_pkg["ok"] is True, f"Expected camera_rig.js project to package cleanly: {cr_pkg}"

        # _analyze_frame_luma catches dark Noir frame even with bright caption bar!
        if REPO not in sys.path:
            sys.path.insert(0, REPO)
        from mcp_server.verify import _analyze_frame_luma, _find_chromium
        if importlib.util.find_spec("PIL") is not None:
            from PIL import Image, ImageDraw
            noir_png = os.path.join(tmp, "dark_noir.png")
            im = Image.new("RGB", (128, 128), (4, 5, 7))
            ImageDraw.Draw(im).rectangle([20, 102, 108, 118], fill=(250, 250, 250))
            im.save(noir_png)
            lum = _analyze_frame_luma(noir_png)
            assert lum["underexposed"] is True and lum["blank"] is False, f"Expected underexposed=True even with bright caption: {lum}"
        _ = _find_chromium()

        # --- v6.0.0 Tests: 12 new vendor modules, studio_generate_lipsync_data, [RULE-035..048], [CD-11..28] ---
        for mod_name in (
            "hand_rig.js", "mouth_pack.js", "face_pack_v2.js", "lipsync_runtime.js",
            "body_acting.js", "smooth_motion.js", "procedural_pbr.js", "sky_weather.js",
            "fx_pro.js", "vista_world.js", "hero_npc.js", "multicam.js",
        ):
            assert os.path.isfile(os.path.join(proj, "vendor", mod_name)), f"Missing v6.0.0 vendor/{mod_name} in scaffold"

        # Test studio_generate_lipsync_data on real WAV + Devanagari/Hinglish words
        ls_res = json.loads(rpc(proc, "tools/call", {
            "name": "studio_generate_lipsync_data",
            "arguments": {
                "audio_path": vo_wav,
                "project_dir": proj,
                "fps": 30,
                "speaker_windows": [{"start": 0.0, "end": 1.9, "speaker": "hero", "mode": "dialogue"}],
                "transcript_words": [
                    {"word": "पैंट", "start": 0.05, "end": 0.35, "speaker": "hero"},
                    {"word": "में", "start": 0.36, "end": 0.62, "speaker": "hero"},
                    {"word": "तीन", "start": 1.10, "end": 1.45, "speaker": "hero"},
                    {"word": "बेल्ट!", "start": 1.46, "end": 1.85, "speaker": "hero"},
                ],
            },
        }, req_id=100)["result"]["content"][0]["text"])
        assert ls_res["ok"] is True and ls_res["word_count"] == 4 and os.path.isfile(ls_res["output_js"]), f"lipsync failed: {ls_res}"
        if shutil.which("node"):
            chk = subprocess.run(["node", "--check", ls_res["output_js"]], capture_output=True, text=True)
            assert chk.returncode == 0, f"lipsync_data.js syntax error: {chk.stderr}"

        # [RULE-038] HARD BAN blocks scene_story_fx / floating 2D comic overlays
        ban_dir = os.path.join(tmp, "banned_overlay_reel")
        shutil.copytree(proj, ban_dir)
        with open(os.path.join(ban_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nconst overlay = createFloatingBadge(); const fx = 'scene_story_fx'; const sp = speedLinesHud;\n")
        ban_aud = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": ban_dir}}, req_id=101)["result"]["content"][0]["text"])
        assert ban_aud["ok"] is False and any("[RULE-038]" in i for i in ban_aud["issues"]), f"Expected [RULE-038] hard ban issue: {ban_aud}"

        # [RULE-039]/[RULE-040]/[RULE-045]/[RULE-046] fire on legacy toon3D reels missing v6 upgrades
        leg_dir = os.path.join(tmp, "legacy_toon3d_reel")
        shutil.copytree(proj, leg_dir)
        with open(os.path.join(leg_dir, "index.html"), "w", encoding="utf-8") as f:
            f.write('<meta name="duration" content="20.0"/>')
        with open(os.path.join(leg_dir, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nimport { createToon3DCharacter } from './vendor/char3d_rig.js';\nconst h = createToon3DCharacter({ pantsShd: '#050505', shoeBaseShd: '#0a0a0a' });\n")
        leg_aud = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": leg_dir}}, req_id=102)["result"]["content"][0]["text"])
        leg_w = " ".join(leg_aud["warnings"])
        for tag in ("[RULE-039]", "[RULE-040]", "[RULE-045]", "[RULE-046]", "[RULE-047]"):
            assert tag in leg_w, f"Expected {tag} in warnings: {leg_w}"

        # [CD-17] hard-blocks floating 2D sticker cues in storyboard critique
        bp_ban = {
            "title": "Bad Overlay Test",
            "style_preset": "comedy_punch",
            "shots": [
                {"id": "b1", "shot_type": "ws", "location_id": "p", "t_start": 0.0, "t_end": 2.0, "lens_mm": 24, "camera_move": "push_in", "motivated_by": "reveal coaster", "fg_layer": "crowd rail foreground", "mg_layer": "coaster car shows TANN! floating badge", "bg_layer": "tall mountains horizon vista", "action": "coaster bolt breaks suddenly with scene_story_fx", "tension_score": 8, "emotion_state": "shock", "sfx_cue": "clang"},
            ],
        }
        cq_ban = json.loads(rpc(proc, "tools/call", {"name": "studio_critique_storyboard", "arguments": {"blueprint": bp_ban}}, req_id=103)["result"]["content"][0]["text"])
        assert cq_ban["ok"] is False and any("[CD-17]" in h for h in cq_ban["hard_failures"]), f"Expected [CD-17] hard failure: {cq_ban}"

        # --- v6.4.0 Camera Mastery Tests: multicam_sequencer.js, camera_rig.js math, [RULE-054..057], [CD-32..35] ---
        assert os.path.isfile(os.path.join(proj, "vendor", "multicam_sequencer.js")), "Missing vendor/multicam_sequencer.js in scaffold"
        if shutil.which("node"):
            cam_js_test = r"""
import {
  smootherstep, computeBishopFrameRoll, computeTraumaShake, createTraumaController,
  enforceDepthPrecision, clampCameraBounds, mapSpeedRampTime, createTimeWarpClock,
  verifyEyelineMatch, SAFE_ZONE_NDC
} from './vendor/camera_rig.js';
import {
  createMultiCamSequencer, snapCutsToBeatMarkers, computeShannonEntropyNorm
} from './vendor/multicam_sequencer.js';

if (Math.abs(smootherstep(0) - 0) > 1e-9 || Math.abs(smootherstep(0.5) - 0.5) > 1e-9 || Math.abs(smootherstep(1) - 1) > 1e-9) {
  throw new Error('smootherstep endpoints failed');
}
const bRoll = computeBishopFrameRoll([[0,0,0],[2,0,3],[5,0,4],[8,0,2],[10,0,-2]], 0.5, { maxRollDeg: 12 });
if (!Number.isFinite(bRoll) || Math.abs(bRoll) > 12.01) throw new Error('Bishop roll invalid: ' + bRoll);
const tr0 = computeTraumaShake(10.0, [{ t: 10.0, trauma: 0.9, decay: 1.5 }]);
const tr1 = computeTraumaShake(10.4, [{ t: 10.0, trauma: 0.9, decay: 1.5 }]);
if (!(tr0.shake > tr1.shake && tr0.shake > 0.7 && tr1.shake > 0)) throw new Error('trauma decay failed');
const tc = createTraumaController({ decayPerSec: 1.5 });
tc.addTrauma(0.8);
if (!(tc.update(0.1).shake > 0 && tc.getTrauma() < 0.8)) throw new Error('TraumaController failed');
const fakeCam = { near: 0.001, far: 10000, updateProjectionMatrix() {} };
const dp = enforceDepthPrecision(fakeCam, { maxRatio: 3000, minNear: 0.15 });
if (!(dp.clamped && fakeCam.far / fakeCam.near <= 3000.1)) throw new Error('enforceDepthPrecision failed');
const cb = clampCameraBounds([100, -5, 0], { getTerrainHeight: () => 2.0, minClearance: 0.35, maxRadius: 50 });
if (!(cb[1] >= 2.35 && Math.hypot(cb[0], cb[2]) <= 50.01)) throw new Error('clampCameraBounds failed: ' + cb);
const sr = mapSpeedRampTime(10.0, [{ c: 10.0, half: 0.5, slow: 0.4 }], 40.0);
if (Math.abs(sr - 10.0) > 1e-6 || Math.abs(mapSpeedRampTime(10.5, [{ c: 10.0, half: 0.5, slow: 0.4 }], 40.0) - 10.5) > 1e-6) {
  throw new Error('mapSpeedRampTime boundary mismatch');
}
const twc = createTimeWarpClock();
twc.setTargetScale(0.5);
const st = twc.step(0.1, () => {});
if (!(st.simDelta > 0 && st.physicsTicks >= 1)) throw new Error('TimeWarpClock failed');
const eye = verifyEyelineMatch([0, 1.6, 0], [2, 1.1, 0], [2, 1.1, 0], [0, 1.6, 0]);
if (!eye.ok) throw new Error('verifyEyelineMatch failed: ' + JSON.stringify(eye));
if (computeShannonEntropyNorm(['ws', 'ws', 'ws']) !== 0) throw new Error('entropy zero check failed');
const snapped = snapCutsToBeatMarkers([{ id:'a', t0:0, t1:2 }, { id:'b', t0:2, t1:4 }], [2.08], { maxShiftSec: 0.14 });
if (Math.abs(snapped[0].t1 - 2.08) > 1e-6) throw new Error('beat snap failed');
const seq = createMultiCamSequencer({
  durationSec: 12,
  shots: [
    { id: 'S1', t0: 0, t1: 2, kind: 'ews', move: 'crane_jib', startPos: [0,4,10], startLook: [0,1,0], lensMm: 24 },
    { id: 'S2', t0: 2, t1: 4, kind: 'ms',  move: 'push_in',   startPos: [3,1.6,5], startLook: [0,1.2,0], lensMm: 35 },
    { id: 'S3', t0: 4, t1: 6, kind: 'cu',  move: 'arc_orbit', startPos: [-2,1.6,3], startLook: [0,1.4,0], lensMm: 85, sweepDeg: 180 },
    { id: 'S4', t0: 6, t1: 8, kind: 'pov', move: 'pov',       startPos: [0,1.5,1], startLook: [0,1.5,6], lensMm: 24 },
    { id: 'S5', t0: 8, t1: 10, kind: 'ots', move: 'whip_pan', transition: 'whip_pan', startPos: [1,1.6,2], startLook: [0,1.4,0], lensMm: 50 },
    { id: 'S6', t0: 10, t1: 12, kind: 'bird_eye', move: 'pull_back', startPos: [0,10,2], startLook: [0,0,0], lensMm: 24, dutchRollDeg: 25 },
  ],
  traumaHits: [{ t: 8.1, trauma: 0.85 }],
});
const seqAud = seq.audit();
if (seqAud.ok !== false || !seqAud.hardFailures.some(h => h.includes('DUTCH_LIMIT_EXCEEDED'))) {
  throw new Error('Expected Dutch hard failure: ' + JSON.stringify(seqAud));
}
if (!seqAud.warnings.some(w => w.includes('PAN_SPEED_WARN'))) {
  throw new Error('Expected PAN_SPEED_WARN: ' + JSON.stringify(seqAud));
}
if (SAFE_ZONE_NDC.top !== 0.55) throw new Error('SAFE_ZONE_NDC mismatch');
import * as THREE from './vendor/three.module.js';
import { slerpCameraLookAt } from './vendor/camera_rig.js';
const testCam = new THREE.PerspectiveCamera(45, 9 / 16, 0.15, 320);
testCam.position.set(4, 3, 6);
slerpCameraLookAt(THREE, testCam, [0, 1, 0], 1.0);
const lookDir = new THREE.Vector3();
testCam.getWorldDirection(lookDir);
const wantDir = new THREE.Vector3(-4, -2, -6).normalize();
if (lookDir.dot(wantDir) < 0.9999) {
  throw new Error('slerpCameraLookAt backwards flip! dot=' + lookDir.dot(wantDir));
}
console.log('V640_CAM_JS_OK');
"""
            res_cam = subprocess.run(["node", "--input-type=module", "-e", cam_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_cam.returncode == 0 and "V640_CAM_JS_OK" in res_cam.stdout, f"v6.4.0 camera JS test failed: {res_cam.stderr} {res_cam.stdout}"

        # [RULE-054..057] fire on bad camera precision / missing texel-snap / legacy shake / missing safe-zone hook
        cam_bad = os.path.join(tmp, "cam_bad_reel")
        shutil.copytree(proj, cam_bad)
        with open(os.path.join(cam_bad, "index.html"), "w", encoding="utf-8") as f:
            f.write('<meta name="duration" content="20.0"/>')
        with open(os.path.join(cam_bad, "app.js"), "w", encoding="utf-8") as f:
            f.write(
                "import * as THREE from './vendor/three.module.js';\n"
                "import { createToon3DCharacter } from './vendor/char3d_rig.js';\n"
                "const c = new THREE.PerspectiveCamera(45, 0.56, 0.01, 5000);\n"
                "const s = new THREE.DirectionalLight('#fff', 2); s.castShadow = true;\n"
                "function computeImpactShake(){ return 0; }\n"
                "const h = createToon3DCharacter();\n"
            )
        cb_aud = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": cam_bad}}, req_id=104)["result"]["content"][0]["text"])
        cb_w = " ".join(cb_aud["warnings"])
        for tag in ("[RULE-054]", "[RULE-055]", "[RULE-056]", "[RULE-057]"):
            assert tag in cb_w, f"Expected {tag} in warnings: {cb_w}"

        # [CD-32..36] fire on extreme pan speed, >22deg Dutch roll, <18mm lens, far/near > 3000, missing eye_line/trauma & same-side/POV
        bp_cam_bad = {
            "title": "Camera Comfort Violations",
            "style_preset": "comedy_punch",
            "camera_near": 0.01,
            "camera_far": 5000,
            "shots": [
                {"id": "c1", "shot_type": "ots", "location_id": "p", "t_start": 0.0, "t_end": 2.0, "lens_mm": 14, "camera_yaw_deg": -35, "camera_move": "arc_orbit", "sweep_deg": 120, "dutch_deg": 28, "motivated_by": "test", "fg_layer": "arch frame", "mg_layer": "hero looks left", "bg_layer": "balloons sky", "action": "hero slams table hard", "tension_score": 9, "emotion_state": "shock", "sfx_cue": "boom"},
                {"id": "c2", "shot_type": "clean_single", "location_id": "p", "t_start": 2.0, "t_end": 4.0, "lens_mm": 85, "camera_yaw_deg": -32, "camera_move": "push_in", "transition": "srs_cut", "motivated_by": "react", "fg_layer": "shoulder blur", "mg_layer": "kid stares back", "bg_layer": "kites sky", "action": "kid gasps loudly", "tension_score": 6, "emotion_state": "fear", "sfx_cue": "gasp"},
                {"id": "c3", "shot_type": "ms", "location_id": "p", "t_start": 4.0, "t_end": 6.0, "lens_mm": 35, "camera_yaw_deg": -28, "camera_move": "dolly", "motivated_by": "look", "fg_layer": "rail", "mg_layer": "hero looking down at sister below", "bg_layer": "plaza", "action": "hero stares down", "tension_score": 7, "emotion_state": "fear", "sfx_cue": "wind"},
                {"id": "c4", "shot_type": "pov", "location_id": "p", "t_start": 6.0, "t_end": 8.0, "lens_mm": 28, "camera_yaw_deg": -30, "camera_move": "pov", "motivated_by": "pov", "fg_layer": "hands bar", "mg_layer": "sister below", "bg_layer": "booth", "action": "looks down at sister", "tension_score": 8, "emotion_state": "panic", "sfx_cue": "whoosh"},
            ],
        }
        # [RULE-058] flags hardcoded prebakeShotCamera60Hz(..., 9/16) without dynamic aspect cache
        with open(os.path.join(cam_bad, "app.js"), "a", encoding="utf-8") as f:
            f.write("\nprebakeShotCamera60Hz(THREE, fn, 9 / 16);\n")
        cb_aud2 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": cam_bad}}, req_id=106)["result"]["content"][0]["text"])
        assert any("[RULE-058]" in w for w in cb_aud2["warnings"]), f"Expected [RULE-058] in warnings: {cb_aud2}"

        # [CD-37] also fires automatically on tilted opening shot c1 (dutch_deg=28 > 1.0)
        cq_cam = json.loads(rpc(proc, "tools/call", {"name": "studio_critique_storyboard", "arguments": {"blueprint": bp_cam_bad}}, req_id=105)["result"]["content"][0]["text"])
        cq_w = " ".join(cq_cam["warnings"])
        assert cq_cam["ok"] is False and any("[CD-33]" in h for h in cq_cam["hard_failures"]), f"Expected [CD-33] hard failure: {cq_cam}"
        for tag in ("[CD-32]", "[CD-34]", "[CD-35]", "[CD-36]", "[CD-37]"):
            assert tag in cq_w, f"Expected {tag} in warnings: {cq_w}"

        # --- v6.5.0 Smooth-Glide, Savitzky-Golay 60Hz Bake, OneEuro & Char-to-Char POV Tests ---
        if shutil.which("node"):
            glide_js_test = r"""
import * as THREE from './vendor/three.module.js';
import {
  createOneEuroFilter, savitzkyGolaySmooth1D,
  bakeSmoothCameraTrack60Hz, computeCharToCharPOV, verifyCameraSmoothnessQA,
} from './vendor/camera_rig.js';

// 1. OneEuro filter kills jitter while tracking ramp with low lag
const f1 = createOneEuroFilter({ minCutoff: 1.0, beta: 0.45 });
let vals = [];
for (let i = 0; i < 60; i++) vals.push(f1.filter(i * 0.1 + (i % 2 === 0 ? 0.04 : -0.04), 1 / 60));
const lastDiff = Math.abs(vals[59] - 5.9);
if (!(lastDiff < 0.28)) throw new Error('OneEuro drift too large: ' + lastDiff);

// 2. Savitzky-Golay cubic exactness + jerk reduction
const rawJerkSignal = [];
for (let i = 0; i < 120; i++) rawJerkSignal.push(Math.sin(i * 0.08) + (i % 2 === 0 ? 0.03 : -0.03));
const smSignal = savitzkyGolaySmooth1D(rawJerkSignal, 11);
if (smSignal.length !== 120) throw new Error('SG length mismatch');

// 3. 60Hz Float32Array pre-bake + hard-cut isolation + >=50% jerk reduction!
const evalNoisy = (t) => {
  const jitter = Math.sin(t * 97.0) * 0.015;
  if (t < 2.0) return { pos: [t * 1.2 + jitter, 2.0, 6.0], look: [0, 1.0, 0], fov: 42 };
  return { pos: [-4.0, 5.0 + (t - 2.0) * 0.8 + jitter, 2.0], look: [0, 1.2, 0], fov: 28 };
};
const bakedRaw = bakeSmoothCameraTrack60Hz(THREE, evalNoisy, 4.0, { hz: 60, cutTimes: [2.0], applySmooth: false });
const bakedSm  = bakeSmoothCameraTrack60Hz(THREE, evalNoisy, 4.0, { hz: 60, cutTimes: [2.0], sgWindow: 11, applySmooth: true });
const qaRaw = verifyCameraSmoothnessQA(bakedRaw);
const qaSm  = verifyCameraSmoothnessQA(bakedSm);
if (!(qaSm.rmsJerk < qaRaw.rmsJerk * 0.40)) {
  throw new Error(`Expected >=60% RMS jerk drop: raw=${qaRaw.rmsJerk}, sm=${qaSm.rmsJerk}`);
}
if (!qaSm.ok) throw new Error('Smoothed track QA failed: ' + JSON.stringify(qaSm));
if (qaSm.cutDots.length !== 1 || qaSm.cutDots[0].angleDeg < 30) {
  throw new Error('Expected crisp non-smeared cut dot: ' + JSON.stringify(qaSm.cutDots));
}
// Hard-cut boundary isolation check
const pBefore = bakedSm.sample(1.999).pos[0];
const pAfter  = bakedSm.sample(2.001).pos[0];
if (!(pBefore > 1.8 && pAfter < -3.5)) throw new Error(`Hard cut smeared! ${pBefore} -> ${pAfter}`);

// 4. computeCharToCharPOV + Raycaster LoS occlusion check!
const blocker = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.5), new THREE.MeshBasicMaterial());
blocker.name = 'steel_pillar';
blocker.position.set(0, 10, 0);
blocker.updateMatrixWorld(true);
const povClear = computeCharToCharPOV(THREE, [3, 22, 1], [3, 1.2, -2], { occluders: [blocker] });
const povBlocked = computeCharToCharPOV(THREE, [0, 22, 0], [0, 1.2, 0], { occluders: [blocker] });
if (!povClear.losOk || povClear.visiblePoints !== 3) throw new Error('Expected clear POV: ' + JSON.stringify(povClear));
if (povBlocked.losOk || !povBlocked.blockedBy.includes('steel_pillar')) throw new Error('Expected blocked POV: ' + JSON.stringify(povBlocked));
console.log('V650_GLIDE_POV_OK rms_raw=' + qaRaw.rmsJerk + ' rms_sm=' + qaSm.rmsJerk);

// 5. v6.6.0: Bishop roll ZERO sign-flip regression & enforceHorizonLock()!
import { computeBishopFrameRoll, enforceHorizonLock } from './vendor/camera_rig.js';
const s03Curve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(10.6, 28.2, -5.6),
  new THREE.Vector3(7.2, 25.3, -0.2),
  new THREE.Vector3(4.6, 23.95, 4.0),
], false, 'centripetal');
const s03Pts = s03Curve.getPoints(28).map((v) => [v.x, v.y, v.z]);
let bPrevSign = 0, bFlips = 0;
for (let i = 0; i <= 40; i++) {
  const r = computeBishopFrameRoll(s03Pts, i / 40, { rollScale: 4, maxRollDeg: 6.0 });
  const sg = Math.abs(r) > 0.35 ? Math.sign(r) : 0;
  if (sg && bPrevSign && sg !== bPrevSign) bFlips++;
  if (sg) bPrevSign = sg;
}
if (bFlips !== 0) throw new Error('computeBishopFrameRoll flipped sign! flips=' + bFlips);
const hCam = new THREE.PerspectiveCamera(45, 9 / 16, 0.15, 320);
hCam.position.set(0, 2, 6);
hCam.lookAt(0, 1.5, 0);
hCam.rotateZ(0.22); // tilt badly
const hl = enforceHorizonLock(THREE, hCam);
if (!hl.ok || Math.abs(hl.rollDeg) > 0.05) throw new Error('enforceHorizonLock failed: ' + JSON.stringify(hl));
console.log('V660_HORIZON_LOCK_OK flips=' + bFlips + ' rollDeg=' + hl.rollDeg);

// 6. v6.7.0 Dual-Aspect Safe Zone check (16:9 vs 9:16)
import { SAFE_ZONE_16X9_NDC, SAFE_ZONE_NDC, getSafeZoneNdcForAspect } from './vendor/camera_rig.js';
import { SAFE_ZONE_16X9, getSafeZoneForAspect } from './vendor/cinema_camera.js';
if (getSafeZoneNdcForAspect(16 / 9) !== SAFE_ZONE_16X9_NDC) throw new Error('Expected 16:9 NDC safe zone');
if (getSafeZoneNdcForAspect(9 / 16) !== SAFE_ZONE_NDC) throw new Error('Expected 9:16 NDC safe zone');
if (getSafeZoneForAspect(16 / 9) !== SAFE_ZONE_16X9) throw new Error('Expected 16:9 safe zone');
console.log('V670_DUAL_ASPECT_OK');

// 7. v6.9.0 Unified camera/ hub + C1 Hermite spline + W=19 SG + Auto Whip Blur
import {
  evaluateTimeSplineC1,
  buildHorizonLockedQuat,
  bakeUltraSmoothCameraTrack60Hz,
  computeAutoWhipBlurFromVelocity,
  matchVoiceoverCameraBeat,
} from './camera/index.js';
const c1Keys = [
  { t: 0.0, p: [0, 2, 10], l: [0, 1, 0], fov: 42 },
  { t: 1.8, p: [2, 2.2, 6], l: [0, 1.2, 0], fov: 44 },
  { t: 2.5, p: [6, 12, 2], l: [0, 16, 0], fov: 56 },
  { t: 4.0, p: [3, 22, -2], l: [0, 22, 0], fov: 46, holdSettle: true },
];
const vBefore = evaluateTimeSplineC1(THREE, c1Keys, 1.799).velMag;
const vAfter = evaluateTimeSplineC1(THREE, c1Keys, 1.801).velMag;
if (Math.abs(vAfter - vBefore) / Math.max(1e-3, vBefore) > 0.05) {
  throw new Error('C1 velocity jump across unequal dt segments: ' + vBefore + ' vs ' + vAfter);
}
const uTrack = bakeUltraSmoothCameraTrack60Hz(THREE, (t) => evaluateTimeSplineC1(THREE, c1Keys, t), 4.0, { hz: 60, sgWindow: 19 });
const blurFast = computeAutoWhipBlurFromVelocity(THREE, uTrack, 2.15);
const blurCalm = computeAutoWhipBlurFromVelocity(THREE, uTrack, 0.35);
if (blurFast.strength <= 0.1) throw new Error('Expected auto whip blur on fast launch sweep: ' + JSON.stringify(blurFast));
if (blurCalm.strength >= blurFast.strength) throw new Error('Expected calmer blur on slow segment');
const voHit = matchVoiceoverCameraBeat('He looks down at the ticket and bolt as the car drops');
if (!voHit.some((h) => h.id === 'concrete_noun_macro') || !voHit.some((h) => h.id === 'gaze_line_tilt_pov')) {
  throw new Error('Expected VO grammar matches: ' + JSON.stringify(voHit));
}
const hq = buildHorizonLockedQuat(THREE, [0, 2, 5], [0, 1.5, 0], { rollDeg: 0 });
const he = new THREE.Euler().setFromQuaternion(hq, 'YXZ');
if (Math.abs(he.z) > 1e-3) throw new Error('Direct quaternion horizon lock drifted: ' + he.z);
console.log('V690_CAMERA_HUB_OK blurFast=' + blurFast.strength.toFixed(2) + ' sg=19');
"""
            res_glide = subprocess.run(["node", "--input-type=module", "-e", glide_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_glide.returncode == 0 and "V650_GLIDE_POV_OK" in res_glide.stdout and "V690_CAMERA_HUB_OK" in res_glide.stdout, f"v6.5-v6.9 camera JS test failed: {res_glide.stderr} {res_glide.stdout}"

            # v6.9.0 static audit checks for [RULE-059] and [RULE-060] + camera/ folder integrity
            for rel_cam in ("camera/README.md", "camera/CAMERA_FORMULA.md", "camera/RULES_AND_GATES.md", "camera/camera_presets.json", "camera/index.js"):
                assert os.path.isfile(os.path.join(REPO, rel_cam)), f"Missing unified camera hub file: {rel_cam}"
            bad_spline_dir = os.path.join(tmp, "bad_v69_spline")
            os.makedirs(bad_spline_dir, exist_ok=True)
            with open(os.path.join(bad_spline_dir, "index.html"), "w") as f:
                f.write('<meta name="duration" content="40.0"/><script type="module" src="./app.js"></script>')
            with open(os.path.join(bad_spline_dir, "app.js"), "w") as f:
                f.write("const u = lerp(rawU, smootherstep(rawU), 0.45); const mv = 'drone_spline';\nconst tTrunks = new THREE.InstancedMesh(g, m, 180); tTrunks.castShadow = true;\n")
            aud_v69 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": bad_spline_dir}}, req_id=109)["result"]["content"][0]["text"])
            assert any("[RULE-059]" in w for w in aud_v69["warnings"]), f"Expected [RULE-059]: {aud_v69}"
            assert any("[RULE-060]" in w for w in aud_v69["warnings"]), f"Expected [RULE-060]: {aud_v69}"

        print("ALL_MCP_AND_AUDIT_TESTS_PASSED")
    finally:
        proc.terminate()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
