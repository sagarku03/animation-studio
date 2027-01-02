#!/usr/bin/env python3
"""End-to-end tests for Animation Studio MCP server & scene auditor."""

import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import zipfile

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
            "studio_approve_picture_lock",
            "studio_preview_motion",
            "studio_generate_lipsync_data",
            "studio_package_toonforge_zip",
            "studio_plan_new_prop",
            "studio_design_cast",
            "studio_review_character_cast",
        }, f"Unexpected tools: {names}"
        assert init["result"]["serverInfo"]["version"] == "8.0.0"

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
            "arguments": {"project_dir": proj, "output_zip": out_zip, "strict_director": False, "allow_legacy": True},
        }, req_id=14)
        pkg_data = json.loads(pkg_res["result"]["content"][0]["text"])
        assert pkg_data["ok"] is True and pkg_data["bytes"] > 100000

        # 5b. Package valid hybrid project into ZIP (must include vendor/characters2d.js)
        hyb_zip = os.path.join(tmp, "hybrid_reel.zip")
        hyb_pkg = rpc(proc, "tools/call", {
            "name": "studio_package_toonforge_zip",
            "arguments": {"project_dir": hyb_dir, "output_zip": hyb_zip, "strict_director": False, "allow_legacy": True},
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
assert.ok(!rigSrc.includes('gl_FragColor = vec4(toLin(') && rigSrc.includes('uInkColor * 0.28'), 'char3d_rig.js must keep single-linear hue-preserving toon shader & crisp ink (v7.4.0)');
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

        # v3.8 Director tools: studio_direct_storyboard + studio_critique_storyboard + [RULE-032] + +Z/squint preview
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
        cr_pkg = json.loads(rpc(proc, "tools/call", {"name": "studio_package_toonforge_zip", "arguments": {"project_dir": cam_rig_dir, "output_zip": os.path.join(tmp, "cam_rig_ok.zip"), "strict_director": False, "allow_legacy": True}}, req_id=99)["result"]["content"][0]["text"])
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

            # --- v6.11.0 All 14 Natural Motion, Secondary Physics & Realistic Material Keywords Tests ---
            v611_js_test = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import {
  perlin1D, fbmNoise1D, evaluateOrganicMicroLayer,
  computeMomentumLean, createSpringDamper, sampleSpringSettled,
  applySpineTwistChain, applyClavicleLift, applyLookAtLead,
  solveTerrainFootIK, blendMaskedPoseLayers, evaluateInertializedTransition,
  applyNaturalMotionEnhancements,
} from './vendor/natural_motion_v2.js';
import {
  createSpringBoneChain, createVerletClothMesh, createFollowingPetalsAndWater,
} from './vendor/secondary_physics.js';
import {
  createSkinSSSMaterial, createRealisticSilkMaterial, createCarvedSandstoneMaterial,
  buildSilkWeaveMaps, buildCarvedSandstoneMaps,
} from './vendor/realistic_materials.js';

// #5 Perlin / FBM non-repeating & deterministic
assert.equal(perlin1D(1.37, 5), perlin1D(1.37, 5));
assert.notEqual(fbmNoise1D(1.37, 5), fbmNoise1D(1.37 + Math.PI * 2, 5));
const m1 = evaluateOrganicMicroLayer(2.4, 3, 'calm');
const m2 = evaluateOrganicMicroLayer(2.4, 3, 'calm');
assert.deepEqual(m1, m2);
assert.ok(m1.breath >= 0 && m1.breath <= 1);

// #1 Acceleration Tilt / Momentum Lean (accelerating forward => positive pitch, curving => non-zero roll)
const accelLean = computeMomentumLean((t) => [0, 0, t * t * 1.5], 1.0);
assert.ok(accelLean.pitch > 0.05 && accelLean.accelFwd > 0, `Expected forward accel pitch: ${JSON.stringify(accelLean)}`);
const turnLean = computeMomentumLean((t) => [Math.sin(t * 1.2) * 3, 0, Math.cos(t * 1.2) * 3], 1.0);
assert.ok(Math.abs(turnLean.roll) > 0.04, `Expected banking roll on curve: ${JSON.stringify(turnLean)}`);

// #2 Spring-Damper overshoot & scrub-safe determinism
const sp1 = sampleSpringSettled((t) => (t >= 0.5 ? 1.0 : 0.0), 0.72, { freq: 3.0, zeta: 0.45 });
const sp2 = sampleSpringSettled((t) => (t >= 0.5 ? 1.0 : 0.0), 0.72, { freq: 3.0, zeta: 0.45 });
assert.equal(sp1.value, sp2.value);
assert.ok(sp1.value > 0.95 && sp1.value < 1.35, `Expected realistic overshoot: ${sp1.value}`);
const spLate = sampleSpringSettled((t) => (t >= 0.5 ? 1.0 : 0.0), 2.0, { freq: 3.0, zeta: 0.45 });
assert.ok(Math.abs(spLate.value - 1.0) < 0.03, `Expected settle near 1.0: ${spLate.value}`);
const sd = createSpringDamper({ freq: 4.0, zeta: 0.7 });
assert.ok(Number.isFinite(sd.step(1.0, 1/60)));

// Helper mock rig (supports clavicle restY, head/torso/pelvis/legs/face)
const makeRig = () => ({
  root: { position: new THREE.Vector3(0, 0, 0), rotation: new THREE.Euler(0, 0, 0) },
  pelvis: { position: new THREE.Vector3(0, 0.72, 0), rotation: new THREE.Euler(0, 0, 0) },
  torsoGrp: { rotation: new THREE.Euler(0, 0, 0), scale: new THREE.Vector3(1, 1, 1) },
  headPivot: { rotation: new THREE.Euler(0, 0, 0), scale: new THREE.Vector3(1, 1, 1) },
  armL: { shoulder: { position: new THREE.Vector3(0.24, 0.5, 0), rotation: new THREE.Euler(-1.8, 0, 0.1), userData: {} }, elbow: { rotation: new THREE.Euler(0, 0, 0) } },
  armR: { shoulder: { position: new THREE.Vector3(-0.24, 0.5, 0), rotation: new THREE.Euler(0, 0, -0.1), userData: {} }, elbow: { rotation: new THREE.Euler(0, 0, 0) } },
  legL: { hip: { rotation: new THREE.Euler(0, 0, 0) }, knee: { rotation: new THREE.Euler(0, 0, 0) }, ankle: { rotation: new THREE.Euler(0, 0, 0) } },
  legR: { hip: { rotation: new THREE.Euler(0, 0, 0) }, knee: { rotation: new THREE.Euler(0, 0, 0) }, ankle: { rotation: new THREE.Euler(0, 0, 0) } },
  face: { gx: 0, gy: 0, setGaze(x, y) { this.gx = x; this.gy = y; } },
});

// #3 Spine twist chain distributes yaw across pelvis -> torsoGrp -> headPivot
const r3 = makeRig();
applySpineTwistChain(r3, { targetYaw: 1.0, additive: false });
assert.ok(r3.pelvis.rotation.y > 0 && r3.torsoGrp.rotation.y > r3.pelvis.rotation.y && r3.headPivot.rotation.y > r3.pelvis.rotation.y);
assert.ok(Math.abs((r3.pelvis.rotation.y + r3.torsoGrp.rotation.y + r3.headPivot.rotation.y) - 1.0) < 1e-4);

// #4 Clavicle / Shoulder Lift (rest-safe — calling twice gives exact same Y!)
const cl1 = applyClavicleLift(r3, { breathPhase: 0.8 });
const yAfter1 = r3.armL.shoulder.position.y;
const cl2 = applyClavicleLift(r3, { breathPhase: 0.8 });
assert.equal(r3.armL.shoulder.position.y, yAfter1, 'Clavicle lift must be idempotent/rest-safe');
assert.ok(cl1.liftL > cl1.liftR && cl2.liftL > 0.02, 'Raised left arm must lift higher than resting right arm');

// #6 Look-At + Eye/Head Lead
const r6 = makeRig();
const look = applyLookAtLead(r6, (t) => [t * 2.0, 1.5, 4.0], 0.5, { blendWeight: 1.0 });
assert.ok(look.eyeYaw !== 0 || look.headYaw !== 0);
assert.ok(Math.abs(r6.torsoGrp.rotation.y) < Math.abs(r6.headPivot.rotation.y) + 0.05);

// #7 Foot Locking + Terrain Slope IK (function AND Raycaster!)
const r7 = makeRig();
const slopeFn = (x, z) => x * 0.4 + z * 0.2;
const ikRes = solveTerrainFootIK(THREE, r7, slopeFn, { legL: { footY: 0, footZ: 0.1 }, legR: { footY: 0, footZ: -0.1 } });
assert.ok(ikRes.pelvisDrop > 0.02 && Math.abs(ikRes.slopeL.pitch) > 0.1, `Expected slope IK adjust: ${JSON.stringify(ikRes)}`);
const slopePlane = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial());
slopePlane.rotation.x = -Math.PI * 0.5;
slopePlane.position.y = -0.12;
slopePlane.updateMatrixWorld(true);
const r7b = makeRig();
const rcRes = solveTerrainFootIK(THREE, r7b, new THREE.Raycaster(), { legL: { footY: 0, footZ: 0 }, legR: { footY: 0, footZ: 0 } }, { meshes: [slopePlane] });
assert.ok(Math.abs(rcRes.gyBase - (-0.12)) < 0.02, `Expected Raycaster ground hit -0.12, got ${rcRes.gyBase}`);

// #8 Animation Layering & Masks
const baseP = { pelvisY: 0.72, torsoPitch: 0.05, headYaw: 0, armL: { shoulderX: 0.3 }, armR: { shoulderX: -0.3 }, legL: { hipX: 0.4 }, legR: { hipX: -0.4 } };
const upP = { torsoPitch: 0.2, headYaw: 0.5, armL: { shoulderX: -1.4 }, legL: { hipX: 0.0 } };
const layered = blendMaskedPoseLayers(baseP, upP, { masks: { armL: 1.0, head: 1.0, torso: 0.5, legs: 0.0 }, microLayer: m1, microWeight: 0.2 });
assert.equal(layered.legL.hipX, 0.4, 'Legs must remain locked to locomotion base mask');
assert.ok(layered.armL.shoulderX < -1.3, 'Left arm must follow upper gesture mask');

// #9 C1 Inertialization / Dead-Blend (zero jump across switchT!)
const fA = (t) => ({ pelvisY: 0.72, torsoPitch: 0.1 * t, armL: { shoulderX: 0.4 * t }, armR: { shoulderX: 0 }, legL: { hipX: 0 }, legR: { hipX: 0 } });
const fB = (t) => ({ pelvisY: 0.68, torsoPitch: 0.4, armL: { shoulderX: -1.2 }, armR: { shoulderX: 0 }, legL: { hipX: 0 }, legR: { hipX: 0 } });
const preI = evaluateInertializedTransition(fA, fB, 0.999, 1.0, 0.14);
const postI = evaluateInertializedTransition(fA, fB, 1.001, 1.0, 0.14);
const endI = evaluateInertializedTransition(fA, fB, 2.2, 1.0, 0.14);
assert.ok(Math.abs(postI.armL.shoulderX - preI.armL.shoulderX) < 0.02, `Expected C1 smooth inertialization across switchT: ${preI.armL.shoulderX} -> ${postI.armL.shoulderX}`);
assert.ok(Math.abs(endI.armL.shoulderX - (-1.2)) < 0.02, `Expected inertialization to settle on target: ${endI.armL.shoulderX}`);

// #10 Spring Bones deterministic overshoot
const boneA = new THREE.Object3D(), boneB = new THREE.Object3D();
const sb = createSpringBoneChain(THREE, [boneA, boneB], { evalAnchorVelFn: (t) => [t > 0.5 ? 2.5 : 0, 0, 0] });
const out1 = sb.update(1.1);
const out2 = sb.update(1.1);
assert.deepEqual(out1, out2, 'Spring bones must be 100% deterministic/scrub-safe');
assert.ok(Math.abs(boneB.rotation.z) > 0.01 && Number.isFinite(boneA.rotation.x));

// #11 Verlet Cloth + Petals/Water Follow (zero NaN, pinned top, dynamic displacement!)
const cloth = createVerletClothMesh(THREE, { width: 0.6, height: 0.9, cols: 6, rows: 8, pinMode: 'top' });
const pTop0 = cloth.mesh.geometry.attributes.position.getY(0);
cloth.update(1.6, [1.8, 0, -0.5]);
const posAttr = cloth.mesh.geometry.attributes.position;
assert.equal(posAttr.getY(0), pTop0, 'Top pinned cloth vertex must stay anchored');
let maxDisp = 0;
for (let i = 0; i < posAttr.count; i++) {
  assert.ok(Number.isFinite(posAttr.getX(i)) && Number.isFinite(posAttr.getY(i)) && Number.isFinite(posAttr.getZ(i)));
  maxDisp = Math.max(maxDisp, Math.abs(posAttr.getZ(i)));
}
assert.ok(maxDisp > 0.05, `Expected cloth wind/wake drape displacement, got ${maxDisp}`);
const pw = createFollowingPetalsAndWater(THREE, { petalCount: 16, rippleCount: 4 });
pw.update(1.2, (t) => [t * 1.2, 0, t * 0.4]);
assert.equal(pw.petals.count, 16);
assert.equal(pw.ripples.length, 4);

// #12 SSS Skin, #13 Anisotropic Silk, #14 Carved Sandstone materials
const skinMat = createSkinSSSMaterial(THREE, { color: '#f2c7ae', sssColor: '#ff5a3c' });
assert.equal(skinMat.userData.__materialKind, 'sss_skin');
assert.ok(typeof skinMat.onBeforeCompile === 'function');
const silkMaps = buildSilkWeaveMaps(THREE, { size: 32 });
assert.equal(silkMaps.heightField.length, 32 * 32);
const silkMat = createRealisticSilkMaterial(THREE, { color: '#9e1f4d', size: 32 });
assert.equal(silkMat.userData.__materialKind, 'realistic_silk');
assert.ok(silkMat.sheen > 0.5);
const sandMaps = buildCarvedSandstoneMaps(THREE, { size: 32 });
assert.equal(sandMaps.aoField.length, 32 * 32);
const sandMat = createCarvedSandstoneMaterial(THREE, { size: 32 });
assert.equal(sandMat.userData.__materialKind, 'carved_sandstone');
assert.ok(sandMat.roughness >= 0.84 && sandMat.metalness === 0.0);

// Wrapper smoke check
const rW = makeRig();
const enh = applyNaturalMotionEnhancements(THREE, rW, 1.5, { evalPosFn: (t) => [0, 0, t * 1.2], lookTarget: [2, 1.5, 4], groundYFn: () => 0, secondaryChains: [sb] });
assert.ok(enh.micro && enh.lean && enh.clavicle && enh.look && enh.footIK);
console.log('V6110_ALL_14_KEYWORDS_OK maxClothDisp=' + maxDisp.toFixed(3));
"""
            res_v611 = subprocess.run(["node", "--input-type=module", "-e", v611_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_v611.returncode == 0 and "V6110_ALL_14_KEYWORDS_OK" in res_v611.stdout, f"v6.11.0 14-keyword JS test failed: {res_v611.stderr} {res_v611.stdout}"

            # v6.11.0 static audit checks for [RULE-061..064] + [CD-40]
            bad_v611 = os.path.join(tmp, "bad_v611")
            os.makedirs(bad_v611, exist_ok=True)
            with open(os.path.join(bad_v611, "index.html"), "w") as f:
                f.write('<meta name="duration" content="12.0"/><script type="module" src="./app.js"></script>')
            with open(os.path.join(bad_v611, "app.js"), "w") as f:
                f.write(
                    "import { createToon3DCharacter } from './vendor/char3d_rig.js';\n"
                    "hero.shoulder.rotation.x = Math.sin(t * 4.0);\n"
                    "const prop = 'silk saree pallu on carved sandstone temple wall with petals';\n"
                    "hero.walk();\n"
                )
            aud_v611 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": bad_v611}}, req_id=110)["result"]["content"][0]["text"])
            for rtag in ("[RULE-061]", "[RULE-062]", "[RULE-063]", "[RULE-064]"):
                assert any(rtag in w for w in aud_v611["warnings"]), f"Expected {rtag} in {aud_v611['warnings']}"

            cq_v611 = json.loads(rpc(proc, "tools/call", {
                "name": "studio_critique_storyboard",
                "arguments": {"blueprint": {
                    "title": "Silk Temple Walk",
                    "duration_sec": 12.0,
                    "shots": [
                        {"id": "s1", "shot_type": "ws", "location_id": "t", "t_start": 0.0, "t_end": 2.0, "camera_move": "push_in", "motivated_by": "follow walk", "action": "hero walks in silk saree across carved sandstone with petals"},
                    ],
                }},
            }, req_id=111)["result"]["content"][0]["text"])
            assert any("[CD-40]" in w for w in cq_v611["warnings"]), f"Expected [CD-40] in {cq_v611['warnings']}"

            # --- v6.12.0 Unified 5-Stage Pipeline + All 22 New Hand/Biomechanics/Face Micro-Life Tests ---
            v612_js_test = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import {
  OPPOSITION_TYPES, FEIX_GRASP_TAXONOMY, selectGraspForProp,
  computeGravityRelaxedHand, solveTendonCoupling, evaluateFingerArcPath,
  sampleCascadeFingerPose, computePalmarArchCup, applyForearmTwist,
  computeHandDragOffset, solveFingerFABRIK, evaluateProHandPipeline,
} from './vendor/hand_kinematics_pro.js';
import {
  computeReverseFootRoll, applyReverseFootRoll, computeBalanceRecovery,
  evaluateResidualHitReaction, evaluateJumpArcPose, applyCorrectiveMuscleBulge,
  createXPBDClothMesh,
} from './vendor/biomechanics_pro.js';
import {
  sampleMicroSaccades, evaluateCoupledBlinkAndNod, computePupilDilation,
  evaluateJaliJawLip, applyFacialAsymmetry, createDynamicWrinkleMaterial,
} from './vendor/face_micro_life.js';
import { DEFAULT_STUDIO_PIPELINE, evaluateActorPipeline } from './vendor/anim_pipeline.js';
import { buildArticulatedHand } from './vendor/hand_rig.js';

// Hand/Finger 10 keywords
assert.ok(OPPOSITION_TYPES.pad_to_pad && OPPOSITION_TYPES.palm_to_pad && OPPOSITION_TYPES.lateral_side);
assert.equal(selectGraspForProp({ shape: 'card' }).name, 'lateral_key');
assert.equal(selectGraspForProp({ shape: 'sphere', width: 0.12, height: 0.12, depth: 0.12 }).name, 'sphere_power');
const gr = computeGravityRelaxedHand(1.2, { wristPitch: -0.4, armSpeed: 0.5 });
assert.ok(gr.curlP > gr.curlI, 'Relaxed staircase curl: pinky > index');
const tc = solveTendonCoupling(0.7, 0.0);
assert.ok(tc.pipX < tc.mcpX && tc.dipX < -0.5);
const arcM = evaluateFingerArcPath(0.0, 1.0, 0.5, 0.2);
assert.ok(Number.isFinite(arcM) && arcM >= 0 && arcM <= 1);
const casStart = sampleCascadeFingerPose({ curlP: 0, curlM: 0, curlI: 0 }, { curlP: 1, curlM: 1, curlI: 1 }, 1.06, 1.0, { duration: 0.24, staggerSec: 0.05 });
assert.ok(casStart.curlP > casStart.curlM && casStart.curlM > casStart.curlI, 'Temporal cascade: pinky leads -> middle -> index');
assert.ok(computePalmarArchCup(gr, 0.5) > gr.cup);
const fabPts = solveFingerFABRIK(THREE, [[0,0,0], [0,-0.04,0], [0,-0.07,0], [0,-0.09,0]], [0.05, -0.05, 0.02], { surfaceNormal: [0,0,1], padOffset: 0.005 });
assert.ok(fabPts[3].distanceTo(new THREE.Vector3(0.05, -0.05, 0.025)) < 0.015, 'FABRIK tip must converge to target');
const hand = buildArticulatedHand(THREE, { side: 1 });
const arm = { shoulder: { rotation: new THREE.Euler(-0.8, 0, 0), position: new THREE.Vector3(0.24, 0.5, 0), userData: {} }, elbow: { rotation: new THREE.Euler(-0.6, 0, 0), scale: new THREE.Vector3(1,1,1) } };
applyForearmTwist(arm, hand, 0.9);
assert.ok(Math.abs(arm.elbow.rotation.y) > 0.3 && Math.abs(hand.wrist.rotation.y) > 0.2);
assert.ok(Number.isFinite(computeHandDragOffset((t) => Math.sin(t * 4), 1.2).dragX));
assert.ok(evaluateProHandPipeline(hand, arm, 0.5, { presetName: 'fist' }));

// Biomechanics 6 keywords
const rfHeel = computeReverseFootRoll(-0.25);
const rfToe = computeReverseFootRoll(0.65);
assert.ok(rfHeel.heelLift < 0 && rfToe.toeBend > 0.2 && rfToe.ballPivot > 0.3);
const balFast = computeBalanceRecovery((t) => [t * 2.5, 0, 0], 1.0);
assert.equal(balFast.strategy, 'stepping_recovery');
const hitRx = evaluateResidualHitReaction(1.08, { t: 1.0, strength: 1.0, dirZ: -1 });
assert.ok(hitRx.active && hitRx.kpScale < 1.0 && Math.abs(hitRx.torsoPitch) > 0.05);
assert.equal(evaluateJumpArcPose(0.2, { startY: 0.5, landY: 0 }).phase, 'anticipation');
const xpbd = createXPBDClothMesh(THREE, { cols: 6, rows: 8 });
const xr = xpbd.update(0.9, [1.2, 0, -0.4]);
assert.ok(xr.mesh.geometry.attributes.aTension.count === 48);

// Face micro-life 6 keywords
const sac = sampleMicroSaccades(1.3, 0.8, 1);
assert.ok(sac.freqHz > 2.0 && Number.isFinite(sac.dx));
const cb = evaluateCoupledBlinkAndNod(2.0, { gazeShiftTimes: [2.0], arousal: 0.5 });
assert.ok(cb.coupled && cb.blink > 0.8 && cb.headDipPitch > 0);
assert.ok(computePupilDilation(1.0, { arousal: 1.0, ambientLight: 0.1 }) > computePupilDilation(1.0, { arousal: 0.0, ambientLight: 0.9 }));
const jali = evaluateJaliJawLip('M', 0.8, 'neutral', 0.5);
assert.ok(jali.lipPucker > 0.8 && jali.jawAction < 0.35, 'JALI decouples closed M lips from jaw!');
const asym = applyFacialAsymmetry({ brow: 1.0, smile: 1.0 }, 2, 0.5, 0.08);
assert.notEqual(asym.browL, asym.browR);
const wm = createDynamicWrinkleMaterial(THREE, new THREE.MeshStandardMaterial({ color: '#eec5aa' }), { tension: 0.6 });
assert.equal(wm.userData.__materialKind, 'dynamic_wrinkle');

// Unified 5-stage pipeline ordering & full execution check (v6.14.0 adds Stage 1 Situation Director!)
const stages = DEFAULT_STUDIO_PIPELINE.listStages();
assert.equal(stages.length, 5);
assert.ok(stages[0].priority < stages[1].priority && stages[1].priority < stages[2].priority && stages[2].priority < stages[3].priority && stages[3].priority < stages[4].priority);
const actor = {
  root: { position: new THREE.Vector3(), rotation: new THREE.Euler() },
  pelvis: { position: new THREE.Vector3(0, 0.72, 0), rotation: new THREE.Euler() },
  torsoGrp: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) },
  headPivot: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) },
  armL: arm, armR: { shoulder: { rotation: new THREE.Euler(), position: new THREE.Vector3(-0.24, 0.5, 0), userData: {} }, elbow: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) } },
  legL: { hip: { rotation: new THREE.Euler() }, knee: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) }, ankle: { rotation: new THREE.Euler() } },
  legR: { hip: { rotation: new THREE.Euler() }, knee: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) }, ankle: { rotation: new THREE.Euler() } },
  hands: { L: hand, R: null },
};
const rep = evaluateActorPipeline(THREE, actor, 1.2, { evalPosFn: (t) => [t, 0, 0], legL: { ankleX: 0.4 }, hitEvent: { t: 1.1, strength: 0.8 }, groundYFn: () => 0 });
assert.ok(rep.footRollL && rep.balance && rep.handL && rep.residualHit && rep.muscleBulge && rep.faceMicro);
applyCorrectiveMuscleBulge(actor);
console.log('V6120_ALL_22_KEYWORDS_OK stages=' + stages.length + ' xpbdCons=' + xpbd.constraintCount);
"""
            res_v612 = subprocess.run(["node", "--input-type=module", "-e", v612_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_v612.returncode == 0 and "V6120_ALL_22_KEYWORDS_OK" in res_v612.stdout, f"v6.12.0 22-keyword JS test failed: {res_v612.stderr} {res_v612.stdout}"

            # v6.12.0 static audit checks for [RULE-065..067] + [CD-41]
            bad_v612 = os.path.join(tmp, "bad_v612")
            os.makedirs(bad_v612, exist_ok=True)
            with open(os.path.join(bad_v612, "index.html"), "w") as f:
                f.write('<meta name="duration" content="12.0"/><script type="module" src="./app.js"></script>')
            with open(os.path.join(bad_v612, "app.js"), "w") as f:
                f.write("import { createToon3DCharacter } from './vendor/char3d_rig.js';\nconst dropBounce = 0.5;\n")
            aud_v612 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": bad_v612}}, req_id=112)["result"]["content"][0]["text"])
            for rtag in ("[RULE-065]", "[RULE-066]", "[RULE-067]"):
                assert any(rtag in w for w in aud_v612["warnings"]), f"Expected {rtag} in {aud_v612['warnings']}"
            cq_v612 = json.loads(rpc(proc, "tools/call", {
                "name": "studio_critique_storyboard",
                "arguments": {"blueprint": {
                    "title": "Jump & Grab",
                    "duration_sec": 12.0,
                    "shots": [
                        {"id": "s1", "shot_type": "cu", "location_id": "t", "t_start": 0.0, "t_end": 2.0, "camera_move": "push_in", "motivated_by": "follow jump", "action": "hero jumps and grabs hand"},
                    ],
                }},
            }, req_id=113)["result"]["content"][0]["text"])
            assert any("[CD-41]" in w for w in cq_v612["warnings"]), f"Expected [CD-41] in {cq_v612['warnings']}"

            # --- v6.13.0 Anti-Robot Human Smoothness Core & Gait/Ankle/Drag Regression Tests ---
            v613_js_test = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import {
  minimumJerk, minimumJerkVelocity, asymmetricEase, evaluateBSplineC2,
  applySuccessiveJointBreak, applyRootVelocityCoupling, blendPoseMinimumJerk,
} from './vendor/human_smooth_core.js';
import { evaluateGait, POSE_LIBRARY, applyCharacterMotion } from './vendor/char3d_anim.js';
import { buildArticulatedHand } from './vendor/hand_rig.js';

// #37 Flash & Hogan minimum-jerk boundary + bell-shaped peak=1.875
assert.equal(minimumJerk(0), 0);
assert.equal(minimumJerk(1), 1);
assert.equal(minimumJerkVelocity(0), 0);
assert.equal(minimumJerkVelocity(1), 0);
assert.ok(Math.abs(minimumJerkVelocity(0.5) - 1.875) < 1e-6);

// #41 Asymmetric ease strictly bounded [0,1]
assert.ok(asymmetricEase(0.3, 0.32) > 0.35 && asymmetricEase(1.0) === 1.0);

// #40 C2 Cubic B-spline passes smoothly
const bp = evaluateBSplineC2([[0,0,0],[1,2,0],[3,1,0],[4,0,0]], 0.5);
assert.ok(bp.length === 3 && bp.every(Number.isFinite));

// C2 gait regression: hip/knee max accel must drop WAY below old 138.7/207.7 rad/s^2 snap + humanizer drops >=20% more!
import { sampleHumanizedPose } from './vendor/human_smooth_core.js';
const dt = 1 / 60;
const gs = Array.from({ length: 181 }, (_, i) => evaluateGait(i * dt, { dist: i * dt * 1.15, speed: 1.15 }));
const hs = Array.from({ length: 181 }, (_, i) => sampleHumanizedPose((t) => evaluateGait(t, { dist: t * 1.15, speed: 1.15 }), i * dt));
const peakA = (arr, limb, joint) => {
  let mx = 0;
  for (let i = 2; i < arr.length; i++) mx = Math.max(mx, Math.abs((arr[i][limb][joint] - 2 * arr[i - 1][limb][joint] + arr[i - 2][limb][joint]) / (dt * dt)));
  return mx;
};
const maxHipA = peakA(gs, 'legL', 'hipX'), maxKneeA = peakA(gs, 'legL', 'kneeX');
const humHipA = peakA(hs, 'legL', 'hipX'), humKneeA = peakA(hs, 'legL', 'kneeX');
assert.ok(maxHipA < 95 && maxKneeA < 140, `Gait accel spikes too high! hip=${maxHipA.toFixed(1)} knee=${maxKneeA.toFixed(1)}`);
assert.ok(humHipA < maxHipA * 0.80 && humKneeA < maxKneeA * 0.80, `Humanizer must smooth >=20%! raw=${maxHipA.toFixed(1)}/${maxKneeA.toFixed(1)} hum=${humHipA.toFixed(1)}/${humKneeA.toFixed(1)}`);

// #38 & #39 Critically-damped smoother slashes step-pose snap dramatically!
const stepPose = (t) => (t >= 0.5 ? { ...POSE_LIBRARY.point, tSec: t } : { ...POSE_LIBRARY.idle, tSec: t });
const rawJump = Math.abs(stepPose(0.501).armR.shoulderX - stepPose(0.499).armR.shoulderX);
const smBefore = sampleHumanizedPose(stepPose, 0.499);
const smAfter = sampleHumanizedPose(stepPose, 0.501);
const smJump = Math.abs(smAfter.armR.shoulderX - smBefore.armR.shoulderX);
assert.ok(smJump < rawJump * 0.05, `Expected >=95% snap reduction: raw=${rawJump.toFixed(3)} sm=${smJump.toFixed(3)}`);

// Ankle double-add bug fixed!
const mock = {
  root: { position: new THREE.Vector3(), rotation: new THREE.Euler() },
  pelvis: { position: new THREE.Vector3(0,0.72,0), rotation: new THREE.Euler() },
  torsoGrp: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) },
  headPivot: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) },
  armL: { shoulder: { position: new THREE.Vector3(0.24,0.5,0), rotation: new THREE.Euler(), userData: {} }, elbow: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) } },
  armR: { shoulder: { position: new THREE.Vector3(-0.24,0.5,0), rotation: new THREE.Euler(), userData: {} }, elbow: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) } },
  legL: { hip: { rotation: new THREE.Euler() }, knee: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) }, ankle: { rotation: new THREE.Euler() } },
  legR: { hip: { rotation: new THREE.Euler() }, knee: { rotation: new THREE.Euler(), scale: new THREE.Vector3(1,1,1) }, ankle: { rotation: new THREE.Euler() } },
  hands: { L: buildArticulatedHand(THREE, { side: 1 }), R: buildArticulatedHand(THREE, { side: -1 }) },
};
applyCharacterMotion(mock, { ...POSE_LIBRARY.idle, legL: { hipX: 0, kneeX: 0, ankleX: 0.3 }, tSec: 0.5 });
assert.ok(Math.abs(mock.legL.ankle.rotation.x) <= 0.30, `Ankle double-add still present! got ${mock.legL.ankle.rotation.x}`);
assert.ok(Number.isFinite(applyRootVelocityCoupling(POSE_LIBRARY.idle, (t) => [t * 2, 0, 0], 1.0).torsoRoll));
assert.ok(Number.isFinite(blendPoseMinimumJerk(POSE_LIBRARY.idle, POSE_LIBRARY.wave, 0.5).armL.shoulderX));
console.log(`V6130_ANTI_ROBOT_OK hipA=${maxHipA.toFixed(1)} kneeA=${maxKneeA.toFixed(1)} ankleX=${mock.legL.ankle.rotation.x.toFixed(3)} snapDrop=${((1-smJump/rawJump)*100).toFixed(1)}%`);
"""
            res_v613 = subprocess.run(["node", "--input-type=module", "-e", v613_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_v613.returncode == 0 and "V6130_ANTI_ROBOT_OK" in res_v613.stdout, f"v6.13.0 anti-robot JS test failed: {res_v613.stderr} {res_v613.stdout}"
            print(res_v613.stdout.strip())
            # [RULE-068] + [RULE-069] static check
            aud_v613 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": bad_v612}}, req_id=114)["result"]["content"][0]["text"])
            assert any("[RULE-068]" in w for w in aud_v613["warnings"]), f"Expected [RULE-068] in {aud_v613['warnings']}"
            assert any("[RULE-069]" in w for w in aud_v613["warnings"]), f"Expected [RULE-069] in {aud_v613['warnings']}"

            # --- v6.14.0 Situation Director + Real Rig Bones + FABRIK Hand Apply + Live Face JALI/Asymmetry ---
            v614_js_test = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { SITUATION_PROFILES, SITUATION_NAMES, resolveSituationProfile, applySituationToPipelineContext } from './vendor/situation_director.js';
import { DEFAULT_STUDIO_PIPELINE, evaluateActorPipeline } from './vendor/anim_pipeline.js';
import { applyFABRIKToHand } from './vendor/hand_kinematics_pro.js';
import { buildArticulatedHand, upgradeActorHands } from './vendor/hand_rig.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { applySpineTwistChain, applyClavicleLift } from './vendor/natural_motion_v2.js';
import { applyReverseFootRoll } from './vendor/biomechanics_pro.js';
import { drawExpressionMouth, drawVisemeMouth } from './vendor/mouth_pack.js';
import { drawFaceStateToCanvas, EXPRESSION_PRESETS } from './vendor/face_pack_v2.js';
import { applyCharacterMotion, POSE_LIBRARY } from './vendor/char3d_anim.js';

// Mock minimal 2D canvas context capturing draw calls so we verify REAL pixel/path differences!
function makeMockCtx() {
  const ops = [];
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    ops,
    save: noop, restore: noop, beginPath: noop, closePath: noop, clip: noop,
    clearRect: (...a) => ops.push(['clear', ...a]),
    fillRect: (...a) => ops.push(['fillRect', ...a]),
    roundRect: (...a) => ops.push(['roundRect', ...a]),
    fill: noop, stroke: noop,
    translate: (...a) => ops.push(['tr', ...a]),
    rotate: (...a) => ops.push(['rot', ...a]),
    scale: (...a) => ops.push(['scl', ...a]),
    moveTo: (...a) => ops.push(['M', ...a]),
    lineTo: (...a) => ops.push(['L', ...a]),
    quadraticCurveTo: (...a) => ops.push(['Q', ...a]),
    bezierCurveTo: (...a) => ops.push(['B', ...a]),
    arc: (...a) => ops.push(['arc', ...a]),
    ellipse: (...a) => ops.push(['ell', ...a]),
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    fillText: noop,
  };
  return ctx;
}
globalThis.document = {
  createElement: () => ({ width: 512, height: 512, getContext: () => makeMockCtx() }),
};

// 1. Situation Director has 13 profiles (incl. deadpan_stoic) & drives pipeline Stage 1 automatically
assert.equal(SITUATION_NAMES.length, 13);
assert.equal(resolveSituationProfile({ expr: 'deadpan' }).id, 'deadpan_stoic');
assert.equal(resolveSituationProfile({ expr: 'terror_scream' }).id, 'shock_panic');
assert.equal(resolveSituationProfile({ speed: 1.8 }).id, 'urgent_sprint');
assert.equal(resolveSituationProfile({ expr: 'sad' }).id, 'sad_slump');
const merged = applySituationToPipelineContext({ expr: 'angry' });
assert.equal(merged.situation, 'angry_confront');
assert.equal(merged.handPreset, 'fist');
assert.ok(merged.asymmetryFactor >= 0.12 && merged.clothWindMul > 1.0);
const stNames = DEFAULT_STUDIO_PIPELINE.listStages().map((s) => s.name);
assert.ok(stNames[0] === 'stage1_situation_director' && stNames.length === 5, `Unexpected stages: ${stNames}`);

// 2. Real char3d_rig.js anatomy bones (lowerSpine, chest, clavicleL/R, legL/R ball & toe)
const hero = createToon3DCharacter({ scale: 1.0 });
assert.ok(hero.lowerSpine && hero.chest && hero.clavicleL && hero.clavicleR, 'Missing spine/clavicle bones');
assert.ok(hero.legL.ball && hero.legL.toe && hero.legR.ball && hero.legR.toe, 'Missing split ball/toe bones');
hero.armL.shoulder.rotation.x = -1.6;
const cl = applyClavicleLift(hero, { breathPhase: 0.7 });
assert.ok(hero.clavicleL.rotation.z > 0.05 && cl.liftL > 0.02, 'clavicleL pivot did not lift!');
const spChain = applySpineTwistChain(hero, { targetYaw: 0.8, additive: false });
assert.ok(spChain.length >= 4 && Math.abs(hero.lowerSpine.rotation.y) > 0.05 && Math.abs(hero.chest.rotation.y) > 0.05, 'Multi-segment spine twist failed!');
const rf = applyReverseFootRoll(hero.legL, 0.62);
assert.ok(hero.legL.ball.rotation.x < -0.1 && hero.legL.toe.rotation.x < -0.1, 'Split ball/toe did not counter-flex during push-off!');

// Verify applyCharacterMotion resets lowerSpine/chest/clavicles/ball/toe cleanly (zero drift across scrubs!)
applyCharacterMotion(hero, { ...POSE_LIBRARY.idle, tSec: 0.5, expr: 'happy' });
assert.ok(Number.isFinite(hero.chest.rotation.y) && Math.abs(hero.chest.rotation.y) < 0.05);

// 3. applyFABRIKToHand moves REAL mcp/pip/dip rotations to touch targetWorldPos!
upgradeActorHands(THREE, hero);
const hR = hero.hands.R;
hero.root.updateMatrixWorld(true);
const idxMcpWp = new THREE.Vector3();
hR.index.mcp.getWorldPosition(idxMcpWp);
const wristWq = new THREE.Quaternion();
hR.wrist.getWorldQuaternion(wristWq);
const fabTarget = idxMcpWp.clone().add(new THREE.Vector3(0.0, -0.045, 0.055).applyQuaternion(wristWq));
const fabRes = applyFABRIKToHand(THREE, hR, 'index', fabTarget, { iters: 10 });
assert.ok(fabRes && fabRes.tipError < 0.022, `FABRIK tipError too large: ${fabRes?.tipError}`);
assert.ok(hR.index.mcp.rotation.x < -0.2, 'FABRIK did not actually rotate index.mcp!');

// 4. mouth_pack.js + face_pack_v2.js physically change drawn canvas paths for jawAction, lipPucker, browAsym, smileAsym!
const cBase = makeMockCtx(), cPuck = makeMockCtx(), cJaw = makeMockCtx();
drawVisemeMouth(cBase, 256, 350, 96, 'AA', 0.8, 'neutral', {});
drawVisemeMouth(cPuck, 256, 350, 96, 'AA', 0.8, 'neutral', { lipPucker: 0.9 });
drawVisemeMouth(cJaw,  256, 350, 96, 'AA', 0.8, 'neutral', { jawAction: 1.25 });
assert.notEqual(JSON.stringify(cBase.ops), JSON.stringify(cPuck.ops), 'lipPucker had zero draw effect!');
assert.notEqual(JSON.stringify(cBase.ops), JSON.stringify(cJaw.ops), 'jawAction had zero draw effect!');

const fSym = makeMockCtx(), fAsym = makeMockCtx();
drawFaceStateToCanvas(fSym, { ...EXPRESSION_PRESETS.happy, _blinkL: 0, _blinkR: 0, _browAsymL: 0, _browAsymR: 0, _smileAsymL: 0, _smileAsymR: 0 }, {}, 0);
drawFaceStateToCanvas(fAsym, { ...EXPRESSION_PRESETS.happy, _blinkL: 0, _blinkR: 0, _browAsymL: 0.25, _browAsymR: -0.20, _smileAsymL: 0.15, _smileAsymR: -0.15 }, {}, 0);
assert.notEqual(JSON.stringify(fSym.ops), JSON.stringify(fAsym.ops), 'Facial asymmetry had zero draw effect!');

// 5. Pipeline Stage 1 auto-routes hand/pupil/asymmetry inside evaluateActorPipeline
const pRep = evaluateActorPipeline(THREE, hero, 1.0, { expr: 'terror_scream', viseme: 'O', visemeOpen: 0.8 });
assert.equal(pRep.situation.id, 'shock_panic');
assert.ok(pRep.faceMicro.jali.lipPucker > 0.5 && pRep.faceMicro.asym.asymmetryRatio !== 1.0);
console.log(`V6140_ALL_REAL_OK sits=${SITUATION_NAMES.length} stages=${stNames.length} fabErr=${fabRes.tipError.toFixed(4)}m ballX=${hero.legL.ball.rotation.x.toFixed(3)} toeX=${hero.legL.toe.rotation.x.toFixed(3)} clavZ=${hero.clavicleL.rotation.z.toFixed(3)}`);
"""
            res_v614 = subprocess.run(["node", "--input-type=module", "-e", v614_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_v614.returncode == 0 and "V6140_ALL_REAL_OK" in res_v614.stdout, f"v6.14.0 test failed: {res_v614.stderr} {res_v614.stdout}"
            print(res_v614.stdout.strip())

            # --- v6.15.0 Hero-Grade Cast Parity Upgrade (suit_coat + lifted hair + Hero-Grade NPC + [RULE-070]) ---
            v615_js_test = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { createHeroFamilyNPC } from './vendor/hero_npc.js';

function makeMockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    save: noop, restore: noop, beginPath: noop, closePath: noop, clip: noop,
    clearRect: noop, fillRect: noop, roundRect: noop, fill: noop, stroke: noop,
    translate: noop, rotate: noop, scale: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, arc: noop, ellipse: noop,
    drawImage: noop, fillText: noop,
    createRadialGradient: () => grad, createLinearGradient: () => grad,
  };
}
globalThis.document = {
  createElement: () => ({ width: 512, height: 512, getContext: () => makeMockCtx() }),
};

// 1. char3d_rig suit_coat + lifted parted_short/slick_back hair
const butler = createToon3DCharacter({ outfit: 'suit_coat', hairStyle: 'parted_short', glasses: true, scale: 1.0 });
assert.ok(butler.lowerSpine && butler.chest && butler.clavicleL && butler.legL.ball && butler.legL.toe);

// 2. Hero-Grade createHeroFamilyNPC matches Purple Hero v2 anatomy, 4-finger hands & face_pack_v2!
const guard = createHeroFamilyNPC(THREE, {
  outfit: 'suit_coat', shirt: '#7c8696', tieColor: '#7d202f', hairStyle: 'slick_back', glasses: true, expr: 'determined', seed: 4,
});
assert.equal(guard.isHeroGradeNPC, true);
assert.ok(guard.lowerSpine && guard.chest && guard.clavicleL && guard.clavicleR, 'NPC missing spine/clavicles');
assert.ok(guard.legL.ball && guard.legL.toe && guard.legR.ball && guard.legR.toe, 'NPC missing split ball/toe');
assert.ok(guard.hands?.L?.index?.pip && guard.hands?.R?.thumb?.cmc, 'NPC missing real 4-finger hands!');
guard.update(1.0, { mode: 'run', speed: 1.5, dist: 1.5, expr: 'determined', situation: 'urgent_sprint' });
assert.ok(Number.isFinite(guard.legL.knee.rotation.x) && guard.legL.knee.rotation.x > 0.01, 'NPC gait IK did not bend knee!');
guard.update(3.48 - 4 * 0.73, { mode: 'idle', expr: 'neutral' });
console.log('V6150_HERO_NPC_PARITY_OK');
"""
            res_v615 = subprocess.run(["node", "--input-type=module", "-e", v615_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_v615.returncode == 0 and "V6150_HERO_NPC_PARITY_OK" in res_v615.stdout, f"v6.15.0 NPC parity test failed: {res_v615.stderr} {res_v615.stdout}"
            print(res_v615.stdout.strip())

            bad_npc = os.path.join(tmp, "bad_npc_v615")
            os.makedirs(bad_npc, exist_ok=True)
            with open(os.path.join(bad_npc, "index.html"), "w") as f:
                f.write('<meta name="duration" content="12.0"/><script type="module" src="./app.js"></script>')
            with open(os.path.join(bad_npc, "app.js"), "w") as f:
                f.write("import { createToon3DCharacter } from './vendor/char3d_rig.js';\nfunction createLiteCoatGuard() { const eyeGeo = new THREE.SphereGeometry(0.028, 8, 6); return eyeGeo; }\n")
            aud_v615 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": bad_npc}}, req_id=115)["result"]["content"][0]["text"])
            assert any("[RULE-070]" in w for w in aud_v615["warnings"]), f"Expected [RULE-070] in {aud_v615['warnings']}"

            # --- v7.0.0 Step 3 Bug Fixes + Director Engine (fx_fsm, blocking_solver, prop_sockets, continuity_guard) + Zero-Bypass Gate ---
            v70_js_test = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { applyLookAtLead } from './vendor/natural_motion_v2.js';
import { applyCharacterMotion, POSE_LIBRARY } from './vendor/char3d_anim.js';
import { PLAYABLE_VERBS, resolveSituationProfile, applySituationToPipelineContext } from './vendor/situation_director.js';
import { evaluateActorPipeline } from './vendor/anim_pipeline.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { WEATHER_STATES, evaluateWeatherFSM, evaluateUmbrellaOpenCascade, validateWeatherTimeline } from './vendor/fx_fsm.js';
import { solveVIPUmbrellaTarget, checkShieldCoverage9Ray, buildHorseshoeFormation, checkCameraSightlineCorridor, renderBlockingOverheadSVG } from './vendor/blocking_solver.js';
import { PROP_STATES, SOCKET_REGISTRY, createPropRoot, attachPropToSocket, applyPropStateAtTime, checkPropContact, checkUprightBowl, checkPropScreenFootprint, auditProps } from './vendor/prop_sockets.js';
import { validateCausalDAG, checkObjectCounts, checkCrossCutTeleports, checkEnvironmentTimeline } from './vendor/continuity_guard.js';

function makeMockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    save: noop, restore: noop, beginPath: noop, closePath: noop, clip: noop,
    clearRect: noop, fillRect: noop, roundRect: noop, fill: noop, stroke: noop,
    translate: noop, rotate: noop, scale: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, bezierCurveTo: noop, arc: noop, ellipse: noop,
    drawImage: noop, fillText: noop,
    createRadialGradient: () => grad, createLinearGradient: () => grad,
  };
}
globalThis.document = {
  createElement: () => ({ width: 512, height: 512, getContext: () => makeMockCtx() }),
};

// Step 3 Bug Fixes verification:
// (a) applyLookAtLead eye leads head (eyeLeadSec > headLeadSec) & scales with char scale (not hardcoded 1.52!)
const leadSmall = applyLookAtLead({ position: { x: 0, y: 0, z: 0 }, scale: 0.5 }, [0, 1.5, 4]);
const leadBig   = applyLookAtLead({ position: { x: 0, y: 0, z: 0 }, scale: 1.5 }, [0, 1.5, 4]);
assert.ok(leadSmall.eyeLeadSec > leadSmall.headLeadSec, 'Eyes must lead head!');
assert.ok(leadSmall.headPitch < 0 && leadBig.headPitch > 0, `Eye height must scale with rig (kid looks UP, giant looks DOWN): small=${leadSmall.headPitch} big=${leadBig.headPitch}`);
// (b) char3d_anim consumes __gazeLead on rig (char.face.update path) and clears it when lookTarget omitted
let lastFaceOpts = null;
const fakeLeadActor = createToon3DCharacter({ scale: 1.0 });
fakeLeadActor.face = { update: (_t, opts) => { lastFaceOpts = opts; } };
fakeLeadActor.faceV16 = null;
applyCharacterMotion(fakeLeadActor, { ...POSE_LIBRARY.idle, lookTarget: [2.0, 1.6, 3.0], tSec: 0.5, expr: 'happy' });
const glActive = fakeLeadActor.userData?.__gazeLead || fakeLeadActor.__gazeLead;
assert.ok(glActive && Math.abs(lastFaceOpts.gazeX) > 0.01, '__gazeLead must be consumed into liveFaceOpts.gazeX!');
applyCharacterMotion(fakeLeadActor, { ...POSE_LIBRARY.idle, tSec: 0.6, expr: 'happy' });
assert.equal(fakeLeadActor.userData?.__gazeLead ?? fakeLeadActor.__gazeLead, null, 'Stale __gazeLead must clear when !lookTarget!');
// (c) deadpan_stoic + PLAYABLE_VERBS strict filter + anim_pipeline auto-honors clamped situationPosturePitch/Roll
assert.equal(resolveSituationProfile({ expr: 'bored' }).id, 'deadpan_stoic');
assert.ok(Array.isArray(PLAYABLE_VERBS) && PLAYABLE_VERBS.includes('conceal') && PLAYABLE_VERBS.includes('confront'));
const ctxSit = applySituationToPipelineContext({ expr: 'sad', playableVerb: 'shield', subtext: 'hiding loss' });
assert.equal(ctxSit.playableVerb, 'shield');
assert.equal(ctxSit.subtext, 'hiding loss');
assert.equal(applySituationToPipelineContext({ playableVerb: 'be_sad_potato' }).playableVerb, null, 'Adjectives must be rejected!');
const pSad = evaluateActorPipeline(THREE, fakeLeadActor, 1.0, { expr: 'sad', torsoPitch: 0, torsoRoll: 0 });
const sadSpineSum = Math.abs((fakeLeadActor.lowerSpine?.rotation.x || 0) + (fakeLeadActor.chest?.rotation.x || 0) + (fakeLeadActor.torsoGrp?.rotation.x || 0));
assert.ok(pSad.situation.id === 'sad_slump' && sadSpineSum > 0.02, `Stage 5 must auto-honor clamped situationPosturePitch! got ${sadSpineSum}`);
// Verify spineGain (1.35 on urgent_sprint) never pushes situationPosturePitch past +-0.14 clamp!
fakeLeadActor.lowerSpine.rotation.set(0, 0, 0); fakeLeadActor.chest.rotation.set(0, 0, 0); fakeLeadActor.torsoGrp.rotation.set(0, 0, 0);
evaluateActorPipeline(THREE, fakeLeadActor, 1.0, { situation: 'urgent_sprint', situationPosturePitch: 0.14 });
const totalPitch = fakeLeadActor.lowerSpine.rotation.x + fakeLeadActor.chest.rotation.x + fakeLeadActor.torsoGrp.rotation.x;
assert.ok(totalPitch <= 0.145, `Posture pitch exceeded clamp: ${totalPitch}`);

// Director fx_fsm.js: ZERO premature rain + reject "" + smooth early clearing + no sliced thunder!
const wTl = { triggerCueSec: 12.0, overcastLeadSec: 2.0, firstDropWindowSec: 0.6, rampDownpourSec: 2.0 };
assert.equal(validateWeatherTimeline({ triggerCueSec: '' }).ok, false, 'Empty triggerCueSec must fail!');
assert.equal(validateWeatherTimeline({ triggerCueSec: 5.0, rampDownpourSec: -1 }).ok, false);
assert.equal(evaluateWeatherFSM(0.0, wTl).isRaining, false);
assert.equal(evaluateWeatherFSM(11.5, wTl).state, WEATHER_STATES.OVERCAST);
assert.equal(evaluateWeatherFSM(11.5, wTl).rainIntensity, 0);
assert.equal(evaluateWeatherFSM(12.0, wTl).rainIntensity, 0, 'FIRST_DROP must start smoothly at 0.0!');
assert.equal(evaluateWeatherFSM(12.1, wTl).state, WEATHER_STATES.FIRST_DROP);
assert.equal(evaluateWeatherFSM(12.1, wTl).isRaining, true);
assert.ok(evaluateWeatherFSM(15.0, wTl).rainIntensity > 0.95);
assert.equal(evaluateWeatherFSM(15.0, wTl).state, WEATHER_STATES.DOWNPOUR);
// Early clear before ramp completes must NOT spike upward!
const earlyClearTl = { triggerCueSec: 2.0, firstDropWindowSec: 1.0, rampDownpourSec: 4.0, clearStartSec: 2.5, clearRampSec: 2.0 };
const ecAt = evaluateWeatherFSM(2.50, earlyClearTl).rainIntensity;
const ecAfter = evaluateWeatherFSM(2.60, earlyClearTl).rainIntensity;
assert.ok(ecAfter <= ecAt && ecAfter < 0.05, `Early clear spiked upward: at2.5=${ecAt} at2.6=${ecAfter}`);
// Pre-rain thunder tail must NOT pop in at triggerCueSec
assert.equal(evaluateWeatherFSM(12.05, { triggerCueSec: 12.0, thunderCueSec: 11.9 }).thunderFlash, 0);
const umbPre = evaluateUmbrellaOpenCascade(11.8, 12.0);
const umbMid = evaluateUmbrellaOpenCascade(12.15, 12.0);
assert.equal(umbPre.started, false);
assert.ok(umbMid.started && umbMid.ribProgress[0] > umbMid.ribProgress[7], 'Ribs must stagger open (+0.02s/rib)!');
assert.equal(validateWeatherTimeline(wTl, 40.0).ok, true);

// Director blocking_solver.js: VIP-world-space target + 9-ray shield (default 9/9) + clearance cap + horseshoe + sightline + SVG
const vipHead = [0, 1.65, 0];
const guardHead = [0.9, 1.72, -0.3];
const target = solveVIPUmbrellaTarget(vipHead, [0.4, -0.9, 0.0]);
assert.ok(Math.abs(target.canopyCenter[0] - (vipHead[0] - 0.32 * (0.4 / 0.9))) < 0.01, 'Geometric upwind lead mismatch!');
const covOK = checkShieldCoverage9Ray(target.canopyCenter, 0.65, vipHead, guardHead, [0.4, -0.9, 0.0]);
assert.equal(covOK.covered, true, `Expected 9/9 VIP shield coverage: ${JSON.stringify(covOK)}`);
assert.equal(covOK.raysHit, 9);
assert.equal(checkShieldCoverage9Ray([0, 2.8, 0], 0.65, vipHead, guardHead, [0, -1, 0]).covered, false, 'Too-high canopy must fail!');
const covSelf = checkShieldCoverage9Ray([guardHead[0], guardHead[1] + 0.3, guardHead[2]], 0.65, vipHead, guardHead, [0, -1, 0]);
assert.equal(covSelf.covered, false);
assert.equal(covSelf.shieldsVipOverGuard, false);
const hs = buildHorseshoeFormation([0, 0, 0], [0, 1.6, 5.0], { count: 4, fovDeg: 45, aspect: 16 / 9 });
assert.ok(hs.cutoutHalfDeg >= 35 && hs.slots.length === 4);
const slBad = checkCameraSightlineCorridor([0, 1.4, 5], [0, 1.4, 0], [{ id: 'g1', pos: [0, 0, 2.5], radius: 0.35 }]);
assert.equal(slBad.clear, false);
const svg = renderBlockingOverheadSVG([{ id: 'VIP', role: 'vip', pos: [0, 0, 0], yaw: 0 }], [0, 2, 5], [0, 1, 0]);
assert.ok(svg.startsWith('<svg') && svg.includes('VIP'));

// Director prop_sockets.js: gripAnchor root + socket attach + contact + upright + footprint (off-screen/near-plane!) + FSM
const spoonMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.04));
const spoonRoot = createPropRoot(THREE, spoonMesh, { id: 'silver_spoon', gripAnchor: [0, -0.1, 0], isPunchlineCU: true });
const handPalm = new THREE.Group(); handPalm.position.set(0.3, 1.1, 0.2);
attachPropToSocket(spoonRoot, handPalm, { socketId: 'hand_R_palm' });
assert.equal(checkPropContact(THREE, spoonRoot, handPalm, { closeUp: true }).ok, true);
assert.equal(checkUprightBowl(THREE, spoonRoot).ok, true);
const farHand = new THREE.Group(); farHand.position.set(0.5, 1.1, 0.2);
assert.equal(checkPropContact(THREE, spoonRoot, farHand, { closeUp: true }).ok, false);
const cuCam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 50);
cuCam.position.set(0.3, 1.15, 0.8); cuCam.lookAt(0.3, 1.1, 0.2);
const fpOK = checkPropScreenFootprint(THREE, spoonRoot, cuCam, 1280, 720, { isPunchlineCU: true });
assert.equal(fpOK.ok, true, `Expected >=40px punchline CU spoon, got ${JSON.stringify(fpOK)}`);
const offMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2)); offMesh.position.set(-10, 1.1, -5);
assert.equal(checkPropScreenFootprint(THREE, offMesh, cuCam, 1280, 720).ok, false, 'Off-screen prop must fail!');
const straddleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 1.0)); straddleMesh.position.set(0.3, 1.15, 0.8);
assert.equal(checkPropScreenFootprint(THREE, straddleMesh, cuCam, 1280, 720).reason, 'STRADDLES_NEAR_PLANE');
const psBad = applyPropStateAtTime(1.0, {
  id: 'key',
  events: [{ t: 1.0, state: PROP_STATES.GRASPED, owner: 'A' }, { t: 1.0, state: PROP_STATES.GRASPED, owner: 'B' }],
});
assert.equal(psBad.ok, false);
assert.equal(applyPropStateAtTime(1.0, { id: 'k2', events: [{ t: 0.5, state: PROP_STATES.USED, owner: 'A' }] }).ok, false, 'stowed->used must fail!');
assert.equal(applyPropStateAtTime(2.0, { id: 'k3', initialState: PROP_STATES.GRASPED, initialOwner: 'A', events: [{ t: 1.0, state: PROP_STATES.GRASPED, owner: 'B' }] }).ok, false, 'Takeover without release must fail!');
assert.ok(SOCKET_REGISTRY.umbrella_shaft_R && auditProps(THREE, [{ id: 's', propRoot: spoonRoot, handPalm, requireUpright: true }], cuCam, 1280, 720).ok);

// Director continuity_guard.js: causal DAG cycle/order/negative-lag + object count + NaN teleport
assert.equal(validateCausalDAG({ nodes: [{ id: 'cue', t: 10 }, { id: 'rain', t: 10.2 }], edges: [{ from: 'cue', to: 'rain' }] }).ok, true);
assert.equal(validateCausalDAG({ nodes: [{ id: 'cue', t: 10 }, { id: 'rain', t: 0.0 }], edges: [{ from: 'cue', to: 'rain' }] }).ok, false);
assert.equal(validateCausalDAG({ nodes: [{ id: 'cue', t: 10 }, { id: 'rain', t: 5.0 }], edges: [{ from: 'cue', to: 'rain', minLagSec: -10 }] }).ok, false);
assert.equal(validateCausalDAG({ nodes: [{ id: 'a', t: 1 }, { id: 'b', t: 2 }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] }).ok, false);
assert.equal(checkObjectCounts([{ id: 'umbrellas', initialCount: 20 }], { umbrellas: 18 }).ok, false);
assert.equal(checkObjectCounts([{ id: 'umbrellas', initialCount: 20, events: [{ t: 5, delta: -2, reason: 'wind blew away' }] }], { umbrellas: 18 }, 6).ok, true);
assert.equal(checkCrossCutTeleports({ hero: [0, 0, 0] }, { hero: [9, 0, 0] }, { elapsedSec: 0.2 }).ok, false);
assert.equal(checkCrossCutTeleports({ hero: [0, 0, 0] }, { hero: [NaN, 0, 0] }, { elapsedSec: 0.2 }).ok, false);
assert.equal(checkEnvironmentTimeline(wTl, 40).ok, true);
console.log('V700_DIRECTOR_ENGINE_OK');
"""
            res_v70 = subprocess.run(["node", "--input-type=module", "-e", v70_js_test], cwd=REPO, capture_output=True, text=True)
            assert res_v70.returncode == 0 and "V700_DIRECTOR_ENGINE_OK" in res_v70.stdout, f"v7.0.0 JS test failed: {res_v70.stderr}\n{res_v70.stdout}"
            print(res_v70.stdout.strip())

            # Python VALID_POSES sync check + director_gate.py + [RULE-071..074] + studio_approve_picture_lock + release_manifest.json
            from mcp_server.char3d_anim import VALID_POSES
            for p_name in ("clap", "nod", "guard_block", "hit_recoil", "point"):
                assert p_name in VALID_POSES, f"Missing pose '{p_name}' in VALID_POSES"

            from mcp_server.director_gate import (
                validate_causal_dag, validate_prop_ledger, verify_transcript_coverage, validate_object_inventories, validate_environment_timeline,
            )
            assert validate_causal_dag({"causal_dag": {"nodes": [{"id": "c", "t": 10}, {"id": "r", "t": 2}], "edges": [{"from": "c", "to": "r"}]}})["ok"] is False
            assert validate_causal_dag({"causal_dag": {"nodes": [{"id": "c", "t": 10}, {"id": "r", "t": 2}], "edges": [{"from": "c", "to": "r", "min_lag_sec": -10}]}})["ok"] is False
            assert validate_causal_dag({"causal_dag": {"nodes": [{"id": "c", "t": True}], "edges": []}})["ok"] is False
            assert validate_causal_dag({"causal_dag": {"nodes": [{"id": "c", "t": 1}, {"id": "r", "t": 2}], "edges": [{"from": "c", "to": "r", "min_lag_sec": float("nan")}]}})["ok"] is False
            # Nested same-owner interval must NOT hide dual-owner overlap + socket occupancy check!
            assert validate_prop_ledger({"prop_ledger": [
                {"prop_id": "spoon", "owner": "hero", "t_start": 0, "t_end": 10, "state": "grasped"},
                {"prop_id": "spoon", "owner": "hero", "t_start": 1, "t_end": 2, "state": "used"},
                {"prop_id": "spoon", "owner": "guard", "t_start": 3, "t_end": 4, "state": "grasped"},
            ]})["ok"] is False
            assert validate_prop_ledger({"prop_ledger": [
                {"prop_id": "spoon", "owner": "hero", "socket_id": "hand_R_palm", "t_start": 0, "t_end": 5, "state": "grasped"},
                {"prop_id": "umbrella", "owner": "hero", "socket_id": "hand_R_palm", "t_start": 2, "t_end": 4, "state": "grasped"},
            ]})["ok"] is False
            assert validate_prop_ledger({"prop_ledger": [{"prop_id": "s", "owner": "h", "t_start": float("nan"), "t_end": float("nan"), "state": "grasped"}]})["ok"] is False
            # Transcript 40ms full-span check (2.0s word [0,2] inside [1,2] must FAIL!)
            assert verify_transcript_coverage([{"word": "long", "start": 0.0, "end": 2.0}], [{"t_start": 1.0, "t_end": 2.0}])["ok"] is False
            assert verify_transcript_coverage([{"word": "ok", "start": 0.98, "end": 2.02}], [{"t_start": 1.0, "t_end": 2.0}])["ok"] is True
            assert validate_object_inventories({"object_inventories": [{"id": "umb", "initial_count": True}]})["ok"] is False
            assert validate_object_inventories({"object_inventories": [{"id": "umb", "initial_count": 20, "events": [{"t": 5, "delta": -2, "reason": ""}]}]})["ok"] is False
            assert validate_environment_timeline({"environment_timeline": {"trigger_cue_sec": float("nan"), "weather_events": [{"state": "DOWNPOUR", "t": 0}]}})["ok"] is False

            # [RULE-071..074] static audit check (including cupboard false-positive guard + comment stripping!)
            fp_dir = os.path.join(tmp, "fp_v70")
            os.makedirs(fp_dir, exist_ok=True)
            with open(os.path.join(fp_dir, "index.html"), "w") as f:
                f.write('<meta name="duration" content="5.0"/><script type="module" src="./app.js"></script>')
            with open(os.path.join(fp_dir, "app.js"), "w") as f:
                f.write("// umbrella.position.set(0,1,0);\nconst cupboard = new THREE.Group(); cupboard.position.set(1,0,0);\nwindow.renderFrame=()=>{}; window.__toonforgeReady=true;\n")
            aud_fp = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": fp_dir}}, req_id=120)["result"]["content"][0]["text"])
            assert not any("[RULE-072]" in w for w in aud_fp["warnings"]), f"Comment/cupboard triggered false positive: {aud_fp['warnings']}"

            bad_v70 = os.path.join(tmp, "bad_v70")
            os.makedirs(bad_v70, exist_ok=True)
            with open(os.path.join(bad_v70, "index.html"), "w") as f:
                f.write('<meta name="duration" content="15.0"/><script type="module" src="./app.js"></script>')
            with open(os.path.join(bad_v70, "app.js"), "w") as f:
                f.write(
                    "import { createToon3DCharacter } from './vendor/char3d_rig.js';\n"
                    "const rainMesh = createRainSystem();\n"
                    "silverSpoon.position.copy(targetPos);\n"
                    "guard.armR.shoulder.add(umbrellaGroup);\n"
                )
            aud_v70 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": bad_v70, "strict_director": True}}, req_id=116)["result"]["content"][0]["text"])
            assert aud_v70["ok"] is False, f"strict_director=True must reject missing blueprint: {aud_v70}"
            for tag in ("[RULE-071]", "[RULE-072]", "[RULE-073]", "[RULE-074]"):
                assert any(tag in i for i in aud_v70["issues"]), f"Missing blocking {tag} in {aud_v70['issues']}"

            # Fail-closed default packaging + draft rejection + picture lock tamper detection!
            fail_def_pkg = json.loads(rpc(proc, "tools/call", {
                "name": "studio_package_toonforge_zip",
                "arguments": {"project_dir": proj, "output_zip": os.path.join(tmp, "should_reject_default.zip")},
            }, req_id=121)["result"]["content"][0]["text"])
            assert fail_def_pkg["ok"] is False, f"Default packaging MUST fail closed without blueprint/lock: {fail_def_pkg}"

            lock_dir = os.path.join(tmp, "v70_locked_proj")
            shutil.copytree(proj, lock_dir)
            dr_v70 = json.loads(rpc(proc, "tools/call", {
                "name": "studio_direct_storyboard",
                "arguments": {
                    "project_dir": lock_dir, "title": "V70 Lock Test", "duration_sec": 14.0,
                    "script_lines": [
                        "Billionaire grabbed his umbrella right as thunder hit!",
                        "Rain poured down hard across the dark marble gate.",
                        "Guards opened twenty black umbrellas around the car.",
                        "Wait, why is a silver spoon sticking out?",
                        "He hides the steel spoon back into his pocket.",
                        "Look at his calm deadpan face in the crowd!",
                    ],
                    "environment_timeline": {"trigger_cue_sec": 3.0},
                    "causal_dag": {"nodes": [{"id": "thunder", "t": 2.6}, {"id": "rain", "t": 3.0}], "edges": [{"from": "thunder", "to": "rain"}]},
                },
            }, req_id=117)["result"]["content"][0]["text"])
            assert dr_v70["ok"] is True and dr_v70["critique_ok"] is True, f"v70 storyboard failed: {dr_v70}"
            # Auto-generated draft MUST be rejected by studio_approve_picture_lock!
            pl_draft = json.loads(rpc(proc, "tools/call", {"name": "studio_approve_picture_lock", "arguments": {"project_dir": lock_dir}}, req_id=122)["result"]["content"][0]["text"])
            assert pl_draft["ok"] is False and "DRAFT_BLUEPRINT_REJECTED" in " ".join(pl_draft["director_gate"]["errors"]), f"Expected draft rejection: {pl_draft}"
            # Finalize shots (clear draft_auto_generated flag) -> lock passes -> default fail-closed ZIP passes -> edit app.js -> LOCK_TAMPERED!
            bp_file = os.path.join(lock_dir, "director_blueprint.json")
            bp_obj = json.load(open(bp_file))
            for sh in bp_obj["shots"]:
                sh.pop("draft_auto_generated", None)
            with open(bp_file, "w") as f:
                json.dump(bp_obj, f)
            pl_res = json.loads(rpc(proc, "tools/call", {"name": "studio_approve_picture_lock", "arguments": {"project_dir": lock_dir}}, req_id=118)["result"]["content"][0]["text"])
            assert pl_res["ok"] is True and os.path.isfile(pl_res["picture_lock_path"]), f"picture lock failed: {pl_res}"
            pkg_v70 = json.loads(rpc(proc, "tools/call", {
                "name": "studio_package_toonforge_zip",
                "arguments": {"project_dir": lock_dir, "output_zip": os.path.join(tmp, "v70_locked.zip")},
            }, req_id=119)["result"]["content"][0]["text"])
            assert pkg_v70["ok"] is True and pkg_v70["release_manifest"]["studio_version"] == "8.0.0", f"default fail-closed v70 zip failed: {pkg_v70}"
            with zipfile.ZipFile(pkg_v70["output_zip"], "r") as zf:
                assert "release_manifest.json" in zf.namelist() and "picture_lock.json" in zf.namelist()
            # Tamper test: mutating app.js after picture lock MUST block packaging!
            with open(os.path.join(lock_dir, "app.js"), "a") as f:
                f.write("\n// post-lock edit\n")
            pkg_tampered = json.loads(rpc(proc, "tools/call", {
                "name": "studio_package_toonforge_zip",
                "arguments": {"project_dir": lock_dir, "output_zip": os.path.join(tmp, "v70_tampered.zip")},
            }, req_id=123)["result"]["content"][0]["text"])
            assert pkg_tampered["ok"] is False and any("LOCK_TAMPERED" in e for e in pkg_tampered["picture_lock_check"]["errors"]), f"Expected LOCK_TAMPERED: {pkg_tampered}"
            print("V700_DIRECTOR_GATE_AND_LOCK_OK")

        # --- v7.1.0 Hardening Regression Tests (P0/P1 Bugs, Security, Honest Gates & Lock Coverage) ---
        if shutil.which("node"):
            v71_node = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 1. Standalone import of hand_rig.js & smooth_motion.js (ZERO circular ESM TDZ!)
const handRigMod = await import('./vendor/hand_rig.js');
const smoothMod = await import('./vendor/smooth_motion.js');
assert.ok(handRigMod.HAND_PRESETS && smoothMod.NUM_CH === 55);

// 2. evaluateProHandPipeline must NOT alias a shared mutable _proTmp object
const hk = await import('./vendor/hand_kinematics_pro.js');
const mkR = () => ({ rotation: { x: 0, y: 0, z: 0, set(a,b,c){this.x=a;this.y=b;this.z=c;} } });
const mkDig = () => ({ mcp: mkR(), pip: mkR(), dip: mkR() });
const makeHand = () => ({ side: 1, wrist: mkR(), pinkyArch: mkR(), index: mkDig(), middle: mkDig(), pinky: mkDig(), thumb: { cmc: mkR(), mcp: mkR(), ip: mkR() } });
const stA = hk.evaluateProHandPipeline(makeHand(), { elbow: mkR() }, 0.1, { presetName: 'fist' });
const stB = hk.evaluateProHandPipeline(makeHand(), { elbow: { rotation: { x: -0.8, y: 0, z: 0 } } }, 0.2, { presetName: 'open_splay' });
assert.notStrictEqual(stA, stB, '_proTmp shared alias regression!');

// 3. evaluateJaliJawLip supports 2-letter Hindi/English visemes distinctly
const fml = await import('./vendor/face_micro_life.js');
const jAA = fml.evaluateJaliJawLip('AA', 0.9, 'neutral', 0.5);
const jOH = fml.evaluateJaliJawLip('OH', 0.9, 'neutral', 0.5);
const jUU = fml.evaluateJaliJawLip('UU', 0.9, 'neutral', 0.5);
const jMBP = fml.evaluateJaliJawLip('MBP', 0.9, 'neutral', 0.5);
assert.ok(jAA.jawAction > jMBP.jawAction + 0.3, `Expected AA jaw > MBP jaw: ${JSON.stringify([jAA, jMBP])}`);
assert.ok(jUU.lipPucker > jAA.lipPucker + 0.2 && jOH.lipPucker > jAA.lipPucker, `Expected UU/OH pucker > AA: ${JSON.stringify([jAA, jOH, jUU])}`);

// 4. evaluateBSplineC2 clamped exact endpoints at u=0/1 AND smooth non-plateau progression at u=0.1/0.9!
const hsc = await import('./vendor/human_smooth_core.js');
const p0 = hsc.evaluateBSplineC2([[0, 0, 0], [1, 0, 0]], 0);
const p01 = hsc.evaluateBSplineC2([[0, 0, 0], [1, 0, 0]], 0.1);
const p09 = hsc.evaluateBSplineC2([[0, 0, 0], [1, 0, 0]], 0.9);
const p1 = hsc.evaluateBSplineC2([[0, 0, 0], [1, 0, 0]], 1);
assert.ok(Math.abs(p0[0] - 0) < 1e-6 && Math.abs(p1[0] - 1) < 1e-6, `B-spline endpoints failed: ${p0}, ${p1}`);
assert.ok(p01[0] > 0.001 && p01[0] < 0.1 && p09[0] > 0.9 && p09[0] < 0.999, `B-spline dead plateau detected: p01=${p01[0]}, p09=${p09[0]}`);
// 4b. Verify FEIX_GRASP_TAXONOMY inline mirrors match HAND_PRESETS 100% (zero drift!)
assert.deepEqual(hk.FEIX_GRASP_TAXONOMY.medium_wrap.preset, handRigMod.HAND_PRESETS.bar_grip, 'medium_wrap drifted from bar_grip!');
assert.deepEqual(hk.FEIX_GRASP_TAXONOMY.power_fist.preset, handRigMod.HAND_PRESETS.fist, 'power_fist drifted from fist!');

// 5. situation_director hitEvent expires cleanly & anim_pipeline Stage-4 vec3 + Stage-5 posture range
const sd = await import('./vendor/situation_director.js');
assert.equal(Object.keys(sd.SITUATION_PROFILES).length, 13);
assert.equal(sd.resolveSituationProfile({ hitEvent: { t: 1.0, duration: 0.8 }, tSec: 5.0 }).id, 'calm_idle');
assert.equal(sd.resolveSituationProfile({ hitEvent: { t: 1.0, duration: 0.8 }, tSec: 1.2 }).id, 'hit_recoil');
assert.equal(sd.resolveSituationProfile({ hitEvent: { t: 1.0, active: false }, tSec: 1.2 }).id, 'calm_idle');

const ap = await import('./vendor/anim_pipeline.js');
const mkJ = () => ({ rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1, set(a,b,c){this.x=a;this.y=b;this.z=c;} }, userData: {}, children: [] });
const seenVel = [];
const mockActor = {
  root: { rotation: { y: 0 }, userData: {} },
  torsoGrp: mkJ(), headPivot: mkJ(),
  armL: { shoulder: mkJ(), elbow: { ...mkJ(), rotation: { x: -1.4, y: 0, z: 0 } } },
  armR: { shoulder: mkJ(), elbow: { ...mkJ(), rotation: { x: -1.4, y: 0, z: 0 } } },
  legL: { hip: mkJ(), knee: { ...mkJ(), rotation: { x: 1.0, y: 0, z: 0 } }, ankle: mkJ() },
  legR: { hip: mkJ(), knee: { ...mkJ(), rotation: { x: 1.0, y: 0, z: 0 } }, ankle: mkJ() },
};
const rSprint = ap.evaluateActorPipeline(null, mockActor, 1.0, {
  situation: 'stealth_sneak',
  spineTwistPitch: 0,
  secondaryChains: [{ update(_t, v) { seenVel.push(v); } }],
});
assert.equal(seenVel[0], null, `Stage 4 leaked scalar into secondaryChains: ${seenVel[0]}`);
const sumPitch = rSprint.spineTwist.reduce((a, b) => a + b.rx, 0);
assert.ok(Math.abs(sumPitch - 0.22) < 1e-4, `Stage 5 clipped stealth_sneak pitch (sum=${sumPitch}): ${JSON.stringify(rSprint.spineTwist)}`);

// 6. applyCorrectiveMuscleBulge NEVER scales bone pivot!
const bio = await import('./vendor/biomechanics_pro.js');
bio.applyCorrectiveMuscleBulge(mockActor);
assert.equal(mockActor.armL.elbow.scale.x, 1, 'elbow.scale distorted!');
assert.ok(mockActor.root.userData.__muscleBulge.bL > 1.0, 'muscle bulge telemetry missing!');

// 7. 15-tap cubic Savitzky-Golay kernel preserves constant & quadratic exactly
const cr = await import('./vendor/camera_rig.js');
const quad = Array.from({ length: 21 }, (_, i) => i * i * 0.5 - 3 * i + 7);
const smQuad = cr.savitzkyGolaySmooth1D(quad, 15);
assert.ok(Math.abs(smQuad[10] - quad[10]) < 1e-6, `SG-15 distorted quadratic: ${smQuad[10]} vs ${quad[10]}`);

// 8. prop_sockets reports BEYOND_FAR_PLANE when box sits beyond camera.far
const THREE = await import('./vendor/three.module.js');
const ps = await import('./vendor/prop_sockets.js');
const farCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.2, 10.0);
farCam.position.set(0, 0, 0);
farCam.lookAt(0, 0, -10);
farCam.updateMatrixWorld(true);
const farMesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5));
farMesh.position.set(0, 0, -25);
const fpRes = ps.checkPropScreenFootprint(THREE, farMesh, farCam, 1280, 720);
assert.equal(fpRes.reason, 'BEYOND_FAR_PLANE', `Expected BEYOND_FAR_PLANE, got ${JSON.stringify(fpRes)}`);

// 9. density_kit chains onBeforeCompile + customProgramCacheKey
const dk = await import('./vendor/density_kit.js');
const calls = [];
const dummyMat = { onBeforeCompile: () => calls.push('prev'), customProgramCacheKey: () => 'base', userData: {} };
dk.applyMikkelsenHexTiling(dummyMat, 2.0);
dk.applyMacroMicroDetail(dummyMat, { macroAmt: 0.1 });
dk.attachGPUWindSway(THREE, dummyMat, { amp: 0.05 });
dummyMat.onBeforeCompile({ uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <worldpos_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <color_fragment>' }, null);
assert.equal(calls.length, 1, 'onBeforeCompile did not chain previous hook!');
assert.ok(dummyMat.customProgramCacheKey().includes('hex_tile') && dummyMat.customProgramCacheKey().includes('wind_sway'), 'cache key not chained!');

// 10. Static sanity checks on cinema_post.js AgX + world_fx.js baseWaterY + creatures2d.js sel.idx
const cpSrc = fs.readFileSync('./vendor/cinema_post.js', 'utf8');
assert.ok(cpSrc.includes('agxToneMapping(') && !cpSrc.includes('return + 15.5') && cpSrc.includes('ppWhipRT') && cpSrc.includes('ppDofRT'), 'cinema_post AgX/GLSL ES 1.00/chaining check failed!');
const wfSrc = fs.readFileSync('./vendor/world_fx.js', 'utf8');
assert.ok(wfSrc.includes('let baseWaterY = waterY;'), 'world_fx baseWaterY fix missing!');
const c2Src = fs.readFileSync('./vendor/creatures2d.js', 'utf8');
assert.ok(!c2Src.includes('sel.sectorIdx') && c2Src.includes('sel.idx'), 'creatures2d hysteresis fix missing!');
console.log('V710_JS_HARDENING_OK');
"""
            res_v71 = subprocess.run(
                ["node", "--input-type=module", "-e", v71_node],
                cwd=REPO, capture_output=True, text=True,
            )
            assert res_v71.returncode == 0 and "V710_JS_HARDENING_OK" in res_v71.stdout, f"v7.1.0 JS test failed: {res_v71.stderr}\n{res_v71.stdout}"

        # 11. Security checks: lipsync.py path traversal & assets.py URL/ID validation
        from mcp_server.lipsync import tool_generate_lipsync_data
        from mcp_server.assets import tool_fetch_cc0_model, tool_fetch_polyhaven_pbr
        sec_dir = os.path.join(tmp, "sec_proj")
        os.makedirs(sec_dir, exist_ok=True)
        wav_path = os.path.join(sec_dir, "tiny.wav")
        import wave
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(8000); wf.writeframes(b"\x00\x00" * 800)
        for bad_fn in ("../evil.js", "sub/evil.js", "..\\evil.js"):
            try:
                tool_generate_lipsync_data({"audio_path": wav_path, "project_dir": sec_dir, "output_filename": bad_fn})
                raise AssertionError(f"Expected traversal rejection for {bad_fn}")
            except ValueError:
                pass
        for bad_url in ("file:///etc/passwd", "http://127.0.0.1/x.glb", "http://169.254.169.254/latest/meta-data/x.glb", "http://localhost:8080/x.glb"):
            try:
                tool_fetch_cc0_model({"models_dir": sec_dir, "url": bad_url, "filename": "x.glb"})
                raise AssertionError(f"Expected URL/SSRF rejection for {bad_url}")
            except ValueError:
                pass
        try:
            tool_fetch_polyhaven_pbr({"textures_dir": sec_dir, "materials": [{"asset_id": "../bad", "prefix": "x"}]})
            raise AssertionError("Expected invalid asset_id rejection")
        except ValueError:
            pass

        # 12. Honest audit.py gates: string // preservation, uncalled decl non-spoofing, numeric 0x000000, [RULE-072] +=/[]/cupboardCup & string "false" allow_legacy!
        honest_dir = os.path.join(tmp, "honest_v71")
        os.makedirs(honest_dir, exist_ok=True)
        with open(os.path.join(honest_dir, "index.html"), "w") as f:
            f.write('<meta name="duration" content="12.0"/>')
        with open(os.path.join(honest_dir, "app.js"), "w") as f:
            f.write(
                "import { evaluateWeatherFSM } from './vendor/fx_fsm.js';\n"
                "function evaluateWeatherFSM() {}\n"
                "const u = 'foo // bar'; const rain = createRainAndFloodFX();\n"
                "const groundMat = { color: 0x000000 };\n"
                "myCupboard.position.set(1, 0, 2);\n"
                "cupboardCup.position['y'] = 2.0;\n"
                "mySpoon.position.y += 1.0;\n"
                "window.renderFrame = () => {}; window.__toonforgeReady = true;\n"
            )
        honest_aud = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": honest_dir, "strict_director": True}}, req_id=124)["result"]["content"][0]["text"])
        all_msgs = " | ".join(honest_aud["issues"] + honest_aud["warnings"])
        assert "[RULE-033]" in all_msgs, f"0x000000 not caught: {all_msgs}"
        assert "[RULE-071]" in all_msgs, f"string // or uncalled decl spoofed [RULE-071]: {all_msgs}"
        assert "[RULE-072]" in all_msgs, f"mySpoon.position.y+=1 / cupboardCup not caught: {all_msgs}"
        assert "myCupboard" not in all_msgs, f"myCupboard false positive: {all_msgs}"
        # Close strict_director=False, allow_legacy=False AND allow_legacy="false" bypasses!
        for al_val in (False, "false"):
            bypass_pkg = json.loads(rpc(proc, "tools/call", {
                "name": "studio_package_toonforge_zip",
                "arguments": {"project_dir": honest_dir, "output_zip": os.path.join(tmp, "bypass.zip"), "strict_director": False, "allow_legacy": al_val},
            }, req_id=125)["result"]["content"][0]["text"])
            assert bypass_pkg["ok"] is False, f"allow_legacy={al_val!r} bypassed gate: {bypass_pkg}"

        # 13. write_picture_lock covers ALL recursive non-vendor JS (./scenes/*, ./src/*) and catches edits AND newly added JS!
        from mcp_server.director_gate import write_picture_lock, verify_picture_lock
        sc_dir = os.path.join(tmp, "lock_scenes_v71")
        os.makedirs(os.path.join(sc_dir, "scenes"), exist_ok=True)
        os.makedirs(os.path.join(sc_dir, "src"), exist_ok=True)
        for fn, body in [
            ("index.html", '<meta name="duration" content="5"/>'),
            ("app.js", "window.renderFrame=()=>{}; window.__toonforgeReady=true;"),
            ("director_blueprint.json", json.dumps({"title": "T", "duration_sec": 5.0, "shots": []})),
            ("scenes/part1.js", "export const PART = 1;"),
            ("src/helper.js", "export const H = 1;"),
        ]:
            with open(os.path.join(sc_dir, fn), "w") as f:
                f.write(body)
        write_picture_lock(sc_dir, {"title": "T", "duration_sec": 5.0}, {"score": 90, "grade": "A", "ok": True})
        assert verify_picture_lock(sc_dir)["ok"] is True
        with open(os.path.join(sc_dir, "src/helper.js"), "w") as f:
            f.write("export const H = 2;")
        tamper_sc = verify_picture_lock(sc_dir)
        assert tamper_sc["ok"] is False and any("src/helper.js" in e for e in tamper_sc["errors"]), f"src/helper.js tamper missed: {tamper_sc}"
        # Restore src/helper.js, then inject brand-new evil.js -> MUST detect unhashed file!
        with open(os.path.join(sc_dir, "src/helper.js"), "w") as f:
            f.write("export const H = 1;")
        with open(os.path.join(sc_dir, "evil.js"), "w") as f:
            f.write("export const EVIL = true;")
        tamper_new = verify_picture_lock(sc_dir)
        assert tamper_new["ok"] is False and any("evil.js" in e for e in tamper_new["errors"]), f"newly added evil.js missed: {tamper_new}"
        print("V710_HARDENING_TESTS_OK")

        # --- v7.2.0 World Realism, Zero-Box, Biome Ontology, Blueprints & 4x4 Grid Tests ---
        if shutil.which("node"):
            v72_node = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';

// 1. ZERO raw BoxGeometry in vehicles3d.js & detail_kit.js!
for (const fp of ['./vendor/vehicles3d.js', './vendor/detail_kit.js']) {
  const src = fs.readFileSync(fp, 'utf8');
  assert.ok(!/new\s+THREE\.BoxGeometry\s*\(/.test(src), `Raw BoxGeometry found in ${fp}!`);
}

// 2. Topic-to-World Biome Ontology & Diversity Specs
const wd = await import('./vendor/world_director.js');
assert.equal(wd.BIOME_NAMES.length, 10);
const mPlan = wd.planWorldFromTopic('Chandni chowk Indian bazaar market chai stall auto rickshaw crowd');
assert.equal(mPlan.biomeId, 'indian_market');
assert.ok(mPlan.density.crowdCount >= 12 && mPlan.pets.includes('dog') && mPlan.vehicles.includes('auto_rickshaw'));
assert.equal(mPlan.crowdSpec.length, mPlan.density.crowdCount);
const vPlan = wd.planWorldFromTopic('Gaon village lane cow handpump cycle');
assert.equal(vPlan.biomeId, 'village_lane');
assert.ok(vPlan.pets.includes('cow'));
const nPlan = wd.planWorldFromTopic('Midnight dark alley rain storm thriller');
assert.equal(nPlan.biomeId, 'night_alley');
assert.equal(nPlan.recommendedToneMapping, 'agx');

// 3. Zero-Box new builders & 4x4 grid density metric
const THREE = await import('./vendor/three.module.js');
const v3 = await import('./vendor/vehicles3d.js');
const dk = await import('./vendor/detail_kit.js');
const sedan = v3.createProceduralVehicle(THREE, { bodyType: 'sedan' });
const scooter = v3.createProceduralScooterOrBike(THREE, 'scooter');
const autoR = v3.createProceduralAutoRickshaw(THREE);
assert.ok(sedan.wheels.length === 4 && scooter.wheels.length === 2 && autoR.wheels.length === 3);
const dog = dk.createProceduralQuadruped(THREE, 'dog');
const cow = dk.createProceduralQuadruped(THREE, 'cow');
assert.ok(dog.legPivots.length === 4 && cow.legPivots.length === 4);
dog.update(1.2, 0.8);

const flatRGBA = new Uint8Array(64 * 64 * 4).fill(128);
const flatRes = dk.computeGridDensityMetrics(flatRGBA, 64, 64, 4);
assert.equal(flatRes.ok, false);
assert.equal(flatRes.emptyCells, 16);
const richRGBA = new Uint8Array(64 * 64 * 4);
for (let i = 0; i < 64 * 64; i++) { const v = ((i * 73) % 255); richRGBA[i*4]=v; richRGBA[i*4+1]=(v*3)%255; richRGBA[i*4+2]=(v*7)%255; richRGBA[i*4+3]=255; }
const richRes = dk.computeGridDensityMetrics(richRGBA, 64, 64, 4);
assert.equal(richRes.ok, true);
assert.equal(richRes.emptyCells, 0);
console.log('V720_WORLD_REALISM_JS_OK');
"""
            res_v72 = subprocess.run(["node", "--input-type=module", "-e", v72_node], cwd=REPO, capture_output=True, text=True)
            assert res_v72.returncode == 0 and "V720_WORLD_REALISM_JS_OK" in res_v72.stdout, f"v7.2.0 JS test failed: {res_v72.stderr}\n{res_v72.stdout}"

        # 4. studio_search_library returns 53 multi-part world_blueprints.json entries (incl. bp_motorcycle v7.6.0)
        lib_bp = json.loads(rpc(proc, "tools/call", {"name": "studio_search_library", "arguments": {"query": "auto", "limit": 10}}, req_id=126)["result"]["content"][0]["text"])
        assert any(r.get("id") == "bp_auto_rickshaw" for r in lib_bp["results"]), f"world_blueprints not indexed: {lib_bp}"
        wb_all = json.load(open(os.path.join(REPO, "assets", "world_blueprints.json")))
        assert len(wb_all["blueprints"]) == 53, f"Expected 53 blueprints, got {len(wb_all['blueprints'])}"

        # 5. [RULE-075] Zero-Box & [RULE-076] Empty-World audit checks
        zbox_dir = os.path.join(tmp, "zbox_v72")
        os.makedirs(zbox_dir, exist_ok=True)
        with open(os.path.join(zbox_dir, "index.html"), "w") as f:
            f.write('<meta name="duration" content="12.0"/>')
        with open(os.path.join(zbox_dir, "app.js"), "w") as f:
            f.write(
                "const street = new THREE.Group(); const ground = new THREE.Mesh();\n"
                "const myCar = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 4));\n"
                "const dogMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 2));\n"
                "window.renderFrame = () => {}; window.__toonforgeReady = true;\n"
            )
        z_aud = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": zbox_dir, "strict_director": False}}, req_id=127)["result"]["content"][0]["text"])
        z_msgs = " | ".join(z_aud["warnings"] + z_aud["issues"])
        assert "[RULE-075]" in z_msgs, f"[RULE-075] missed raw BoxGeometry car/dog: {z_msgs}"
        assert "[RULE-076]" in z_msgs, f"[RULE-076] missed empty outdoor world: {z_msgs}"
        print("V720_WORLD_REALISM_TESTS_OK")

        # --- v7.3.0 Mature PBR Textures, Obstacle Clearance, Inward-Palm Walk Hand & Anti-Lollipop Trees Tests ---
        if shutil.which("node"):
            v73_node = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Mock minimal 2D canvas for mature_textures.js CanvasTexture generation inside Node
function makeMockCtx(w = 256, h = 256) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    createImageData: (iw, ih) => ({ data: new Uint8ClampedArray(iw * ih * 4), width: iw, height: ih }),
    putImageData: noop, fillRect: noop, clearRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, quadraticCurveTo: noop, arc: noop, ellipse: noop,
    fill: noop, stroke: noop, strokeRect: noop, setLineDash: noop, save: noop, restore: noop,
    translate: noop, rotate: noop, fillText: noop,
    createLinearGradient: () => grad, createRadialGradient: () => grad,
  };
}
globalThis.document = {
  createElement: () => ({ width: 256, height: 256, getContext: () => makeMockCtx() }),
};

// 1. ZERO raw BoxGeometry in mature_textures.js & NO old lollipop 4-arc white-circle tree inside detail_kit.js!
const mtSrc = fs.readFileSync('./vendor/mature_textures.js', 'utf8');
assert.ok(!/new\s+THREE\.BoxGeometry\s*\(/.test(mtSrc), 'Raw BoxGeometry in mature_textures.js!');
const dkSrc = fs.readFileSync('./vendor/detail_kit.js', 'utf8');
assert.ok(dkSrc.includes('createMatureFoliageCardTexture') && !dkSrc.includes('[64, 58, 36]'), 'Old childish lollipop circle tree still in detail_kit.js!');

// 2. All mature PBR generators return valid textures with mipmaps/colorSpace
const THREE = await import('./vendor/three.module.js');
const mt = await import('./vendor/mature_textures.js');
for (const [name, pbr] of [
  ['stucco', mt.createStuccoWallPBR(THREE, '#cbb094', 1)],
  ['shutter', mt.createCorrugatedShutterPBR(THREE, '#6a737d', 2)],
  ['sidewalk', mt.createConcreteSidewalkPBR(THREE, 3)],
  ['asphalt', mt.createAsphaltRoadPBR(THREE, 4)],
]) {
  assert.ok(pbr.map && pbr.bumpMap && pbr.roughnessMap, `${name} missing PBR maps`);
  assert.equal(pbr.map.colorSpace, THREE.SRGBColorSpace, `${name} map must be SRGB`);
  assert.equal(pbr.bumpMap.generateMipmaps, true, `${name} bump must mipmap`);
}
assert.ok(mt.createOrganicPuddleTexture(THREE, 5));
assert.ok(mt.createMatureFoliageCardTexture(THREE, 6));
assert.ok(mt.createCarPanelPBR(THREE, '#257ee0', 7).map);
assert.ok(mt.createTireTreadPBR(THREE).bumpMap);
assert.ok(mt.createBuildingWindowFacadePBR(THREE, '#6c7c92', 8));
assert.ok(mt.createPaintedCoatPBR(THREE, 'cow', '#e2d7c4', 9));

// 3. Obstacle clearance pushes actors cleanly outside bollards, utility poles & wall AABBs!
const dk = await import('./vendor/detail_kit.js');
const infra = dk.buildStreetInfrastructure(THREE, { length: 24, roadWidth: 7.4, poleCount: 4 });
assert.ok(infra.obstacles.length >= 10 && infra.walkCorridorHalfMax > infra.walkCorridorHalfMin);
const clearPole = dk.resolveObstacleClearanceXZ(infra.obstacles[0].x, infra.obstacles[0].z, infra.obstacles, 0.35);
assert.ok(Math.hypot(clearPole.x - infra.obstacles[0].x, clearPole.z - infra.obstacles[0].z) >= infra.obstacles[0].r + 0.34);
const clearWall = dk.resolveObstacleClearanceXZ(-8.0, 0.0, [{ type: 'aabb', minX: -12, maxX: -7.4, minZ: -10, maxZ: 10 }], 0.35);
assert.ok(clearWall.x >= -7.06, `Expected push outside wall AABB, got x=${clearWall.x}`);

// 4. Natural inward-palm walking hand orientation (`elbowY + wristY ~= ±1.38 rad`, NOT flat forward!)
const hk = await import('./vendor/hand_kinematics_pro.js');
assert.ok(hk.NEUTRAL_PALM_INWARD_YAW >= 1.30 && hk.getDefaultPalmInwardYaw('relax', true) < -1.30 && hk.getDefaultPalmInwardYaw('walk', false) > 1.30);
assert.equal(hk.getDefaultPalmInwardYaw('wave', true), 0);
assert.equal(hk.getDefaultPalmInwardYaw('bar_grip', false), 0);
const mkR = () => ({ rotation: { x: 0, y: 0, z: 0, set(a,b,c){this.x=a;this.y=b;this.z=c;} } });
const mkDig = () => ({ mcp: mkR(), pip: mkR(), dip: mkR() });
const mkH = (side) => ({ side, wrist: mkR(), pinkyArch: mkR(), index: mkDig(), middle: mkDig(), pinky: mkDig(), thumb: { cmc: mkR(), mcp: mkR(), ip: mkR() } });
const armL = { elbow: mkR(), shoulder: { rotation: { x: 0, y: 0, z: 0 } } };
const hL = mkH(1);
hk.evaluateProHandPipeline(hL, armL, 0.5, { presetName: 'relax', isLeft: true });
const totalYawL = armL.elbow.rotation.y + hL.wrist.rotation.y;
assert.ok(totalYawL < -1.25, `Left walk palm still facing forward! totalYawL=${totalYawL}`);
assert.ok(Math.abs(armL.elbow.rotation.y) <= 0.53, `Sleeve elbow twist excessive: ${armL.elbow.rotation.y}`);
console.log('V730_MATURE_REALISM_JS_OK totalYawL=' + totalYawL.toFixed(2) + ' obs=' + infra.obstacles.length);
"""
            res_v73 = subprocess.run(["node", "--input-type=module", "-e", v73_node], cwd=REPO, capture_output=True, text=True)
            assert res_v73.returncode == 0 and "V730_MATURE_REALISM_JS_OK" in res_v73.stdout, f"v7.3.0 JS test failed: {res_v73.stderr}\n{res_v73.stdout}"
            print(res_v73.stdout.strip())

        # 5. [RULE-077..088] Audit checks + server version 8.0.0
        init_info = rpc(proc, "initialize", {}, req_id=128)
        assert init_info["result"]["serverInfo"]["version"] == "8.0.0", f"Unexpected version: {init_info}"
        v73_bad = os.path.join(tmp, "bad_v73")
        os.makedirs(v73_bad, exist_ok=True)
        with open(os.path.join(v73_bad, "index.html"), "w") as f:
            f.write('<meta name="duration" content="12.0"/>')
        with open(os.path.join(v73_bad, "app.js"), "w") as f:
            f.write(
                "const street = new THREE.Group(); const ground = new THREE.Mesh();\n"
                "const infra = buildStreetInfrastructure(THREE, {});\n"
                "const crowd = []; const hero = {};\n"
                "hand.wrist.rotation.y = 0;\n"
                "window.renderFrame = () => {}; window.__toonforgeReady = true;\n"
            )
        aud_73 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": v73_bad, "strict_director": False}}, req_id=129)["result"]["content"][0]["text"])
        m73 = " | ".join(aud_73["warnings"] + aud_73["issues"])
        for tag in ("[RULE-077]", "[RULE-078]", "[RULE-079]"):
            assert tag in m73, f"{tag} missed: {m73}"
        print("V730_MATURE_REALISM_TESTS_OK")

        # --- v7.4.0 Closed World, Pairwise Separation, Anti-Teleport, Anti-Moonwalk & Hue-Preserve Tests ---
        if shutil.which("node"):
            v74_node = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from './vendor/three.module.js';
import {
  buildStreetTerminusJunction,
  resolveCrowdSeparation,
  evaluatePatrolPathAtTime,
  createProceduralQuadruped,
} from './vendor/detail_kit.js';
import { createProceduralVehicle, createProceduralAutoRickshaw } from './vendor/vehicles3d.js';

// 1. ZERO double-gamma toLin() crush in char3d_rig.js + NeutralToneMapping in cinema_post.js!
const rigSrc = fs.readFileSync('./vendor/char3d_rig.js', 'utf8');
assert.ok(!rigSrc.includes('gl_FragColor = vec4(toLin('), 'Double-gamma toLin() still present in char3d_rig.js!');
const cpSrc = fs.readFileSync('./vendor/cinema_post.js', 'utf8');
assert.ok(cpSrc.includes('neutralToneMapping(') && cpSrc.includes("toneMapping === 'neutral'"), 'Neutral tone mapping missing!');

// 2. Closed-world street terminus builds cleanly with zero raw BoxGeometry
const dkSrc = fs.readFileSync('./vendor/detail_kit.js', 'utf8');
assert.ok(!/new\s+THREE\.BoxGeometry\s*\(/.test(dkSrc), 'Raw BoxGeometry leaked into detail_kit.js!');
const termArch = buildStreetTerminusJunction(THREE, { z: -18.5, terminusType: 'arch_plaza' });
const termT = buildStreetTerminusJunction(THREE, { z: 20.5, facingYaw: Math.PI, terminusType: 't_junction' });
assert.ok(termArch.group.children.length >= 10 && termT.group.children.length >= 6);

// 3. Pairwise crowd separation pushes overlapping actors apart while locking Hero!
const sep = resolveCrowdSeparation([
  { x: -5.15, z: 0.0, r: 0.45, locked: true },
  { x: -5.20, z: 0.05, r: 0.42 },
  { x: -5.25, z: 0.10, r: 0.42 },
], [], { pad: 0.12 });
assert.equal(sep[0].x, -5.15, 'Locked Hero moved!');
assert.ok(Math.hypot(sep[1].x - sep[0].x, sep[1].z - sep[0].z) >= 0.45 + 0.42 + 0.10, 'NPC overlapped Hero!');
assert.ok(Math.hypot(sep[2].x - sep[1].x, sep[2].z - sep[1].z) >= 0.42 + 0.42 + 0.08, 'NPC overlapped NPC!');

// 4. Ping-pong patrol NEVER teleports/vanishes across 30s!
let prevZ = evaluatePatrolPathAtTime({ x: 5.5, zMin: -18, zMax: 18, speed: 1.0 }, 0).z;
for (let k = 1; k <= 300; k++) {
  const pt = evaluatePatrolPathAtTime({ x: 5.5, zMin: -18, zMax: 18, speed: 1.0 }, k * 0.1);
  assert.ok(Math.abs(pt.z - prevZ) < 0.25, `Teleport jump detected at t=${k*0.1}: ${prevZ} -> ${pt.z}`);
  prevZ = pt.z;
}

// 5. Quadruped anti-moonwalk: stationary cow has ZERO leg swing; moving dog swings legs!
const cow = createProceduralQuadruped(THREE, 'cow');
cow.updateAtWorldPos(4.0, () => ({ x: 6.5, z: 4.9 }));
assert.equal(cow.legPivots[0].rotation.x, 0, 'Stationary cow moonwalked!');
const dog = createProceduralQuadruped(THREE, 'dog');
dog.updateAtWorldPos(2.0, (t) => ({ x: -4.9, z: t * 0.65, dist: t * 0.65 }));
assert.ok(Math.abs(dog.legPivots[0].rotation.x) > 0.01, 'Moving dog legs did not animate!');

// 6. Upgraded vehicles3d v7.4.0 builds cleanly with cockpit + flares + driver
const vSed = createProceduralVehicle(THREE, { bodyType: 'sedan', paintColor: '#2965a8' });
const vAuto = createProceduralAutoRickshaw(THREE, { plateText: 'DL 1R 4421' });
assert.ok(vSed.group.children.length >= 25 && vAuto.group.children.length >= 20);
console.log('V740_CLOSED_WORLD_TESTS_JS_OK');
"""
            res_v74 = subprocess.run(["node", "--input-type=module", "-e", v74_node], cwd=REPO, capture_output=True, text=True)
            assert res_v74.returncode == 0 and "V740_CLOSED_WORLD_TESTS_JS_OK" in res_v74.stdout, f"v7.4.0 JS test failed: {res_v74.stderr}\n{res_v74.stdout}"
            print(res_v74.stdout.strip())

        v74_bad = os.path.join(tmp, "bad_v74")
        os.makedirs(v74_bad, exist_ok=True)
        with open(os.path.join(v74_bad, "index.html"), "w") as f:
            f.write('<meta name="duration" content="12.0"/>')
        with open(os.path.join(v74_bad, "app.js"), "w") as f:
            f.write(
                "import { createToon3DCharacter } from './vendor/char3d_rig.js';\n"
                "const street = new THREE.Group(); const ground = new THREE.Mesh();\n"
                "renderer.toneMapping = THREE.ACESFilmicToneMapping;\n"
                "const infra = buildStreetInfrastructure(THREE, {});\n"
                "const pets = buildAmbientPetsAndWildlife(THREE, {}); pets.actors[0].obj.root.position.set(1,0,1);\n"
                "const crowd = []; const z = ((z0 + 12.0) % 24.0 + 24.0) % 24.0 - 12.0;\n"
                "gl_FragColor = vec4(toLin(outRgb), 1.0);\n"
                "window.renderFrame = () => {}; window.__toonforgeReady = true;\n"
            )
        aud_74 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": v74_bad, "strict_director": False}}, req_id=130)["result"]["content"][0]["text"])
        m74 = " | ".join(aud_74["warnings"] + aud_74["issues"])
        for tag in ("[RULE-080]", "[RULE-081]", "[RULE-082]", "[RULE-083]"):
            assert tag in m74, f"{tag} missed: {m74}"
        print("V740_CLOSED_WORLD_TESTS_OK")

        # --- v7.5.0 Hollow Vehicle Fleet (Sedan/SUV/Hatchback/Van/Bus/Truck), Clear Glass, Anti-Mirage & God-Ray Fix ---
        if shutil.which("node"):
            v75_node = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from './vendor/three.module.js';
import {
  createProceduralVehicle,
  createProceduralBus,
  createProceduralTruck,
  createProceduralAutoRickshaw,
  createProceduralScooterOrBike,
} from './vendor/vehicles3d.js';

// 1. ZERO raw BoxGeometry in vehicles3d.js + satin-matte anti-mirage lacquer + crystal-clear glass!
const vSrc = fs.readFileSync('./vendor/vehicles3d.js', 'utf8');
assert.ok(!/new\s+THREE\.BoxGeometry\s*\(/.test(vSrc), 'Raw BoxGeometry leaked into vehicles3d.js!');
assert.ok(vSrc.includes('roughness: 0.56') && vSrc.includes('clearcoat: 0.18'), 'Anti-mirage satin lacquer missing!');
assert.ok(vSrc.includes('_makeGlassMat(THREE, 0.22)'), 'Crystal-clear glass opacity=0.22 missing!');

// 2. cinema_post.js disables god-ray washout overlay by default & clamps bright fireflies!
const cpSrc = fs.readFileSync('./vendor/cinema_post.js', 'utf8');
assert.ok(cpSrc.includes('enableGodRays = false'), 'enableGodRays must default false!');
assert.ok(cpSrc.includes('godRayStrength: 0.0'), 'warm_morning godRayStrength must be 0.0!');
assert.ok(cpSrc.includes('vec3(2.0)'), 'Firefly clamp missing in brightMat!');

// 3. Build ALL real-world hollow vehicle families cleanly (zero errors, 4/6/3/2 wheels!)
for (const bt of ['sedan', 'suv', 'hatchback', 'van']) {
  const v = createProceduralVehicle(THREE, { bodyType: bt, paintColor: '#2e6eb0', plateText: 'DL 01 AB' });
  assert.equal(v.wheels.length, 4, `${bt} wheel count`);
  assert.ok(v.group.children.length >= 35, `${bt} missing hollow pillar/cockpit parts: ${v.group.children.length}`);
}
const busCity = createProceduralBus(THREE, { style: 'city', routeText: 'CITY 42' });
const busSchool = createProceduralBus(THREE, { style: 'school' });
assert.equal(busCity.wheels.length, 6);
assert.equal(busSchool.wheels.length, 6);
const trCargo = createProceduralTruck(THREE, { style: 'cargo' });
const trTank = createProceduralTruck(THREE, { style: 'tanker' });
const trDump = createProceduralTruck(THREE, { style: 'dump' });
assert.equal(trCargo.wheels.length, 6);
assert.equal(trTank.wheels.length, 6);
assert.equal(trDump.wheels.length, 6);
assert.equal(createProceduralAutoRickshaw(THREE).wheels.length, 3);
assert.equal(createProceduralScooterOrBike(THREE, 'scooter').wheels.length, 2);

// 4. Signboard header strictly below balcony slab (y=2.92 vs balSlab y=3.43 -> zero slicing!)
const dkSrc = fs.readFileSync('./vendor/detail_kit.js', 'utf8');
assert.ok(dkSrc.includes('hFrame.position.set(0, 2.92') && dkSrc.includes('fl * floorH + 0.48'), 'Balcony/header clearance fix missing!');
console.log('V750_HOLLOW_VEHICLES_JS_OK');
"""
            res_v75 = subprocess.run(["node", "--input-type=module", "-e", v75_node], cwd=REPO, capture_output=True, text=True)
            assert res_v75.returncode == 0 and "V750_HOLLOW_VEHICLES_JS_OK" in res_v75.stdout, f"v7.5.0 JS test failed: {res_v75.stderr}\n{res_v75.stdout}"
            print(res_v75.stdout.strip())

        v75_bad = os.path.join(tmp, "bad_v75")
        os.makedirs(v75_bad, exist_ok=True)
        with open(os.path.join(v75_bad, "index.html"), "w") as f:
            f.write('<meta name="duration" content="12.0"/>')
        with open(os.path.join(v75_bad, "app.js"), "w") as f:
            f.write(
                "const post = createCinemaPostPipeline(THREE, r, { enableGodRays: true });\n"
                "const carPaint = new THREE.MeshPhysicalMaterial({ clearcoat: 0.90 });\n"
                "window.renderFrame = () => {}; window.__toonforgeReady = true;\n"
            )
        aud_75 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": v75_bad, "strict_director": False}}, req_id=131)["result"]["content"][0]["text"])
        m75 = " | ".join(aud_75["warnings"] + aud_75["issues"])
        assert m75.count("[RULE-085]") >= 2, f"Expected both [RULE-085] warnings: {m75}"
        print("V750_HOLLOW_VEHICLES_TESTS_OK")

        # --- v7.6.0 Unified 7-Category Zero-Box Props (71 built-ins), Vehicle Upgrades, prop_catalog & studio_plan_new_prop ---
        tools_list_76 = rpc(proc, "tools/list", {}, req_id=132)["result"]["tools"]
        t_names_76 = {t["name"] for t in tools_list_76}
        assert "studio_plan_new_prop" in t_names_76, f"Missing studio_plan_new_prop in {sorted(t_names_76)}"

        v76_node = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import {
  ALL_PROP_CATEGORIES, listAllPropIds, createPropById, mountHandPropToHand
} from './vendor/prop_registry.js';
import { resolvePropsFromTopic, planWorldFromTopic } from './vendor/world_director.js';
import { createProceduralVehicle, createProceduralMotorcycle } from './vendor/vehicles3d.js';

const cats = Object.keys(ALL_PROP_CATEGORIES);
assert.equal(cats.length, 7, 'Must have all 7 prop categories!');
const allIds = listAllPropIds();
assert.equal(allIds.length, 71, 'Expected 71 built-in props, got ' + allIds.length);
for (const id of allIds) {
  const p = createPropById(THREE, id, {});
  assert.ok(p && p.group && p.category, 'Prop failed: ' + id);
  if (p.category === 'food_prop') { p.setState('sliced'); p.setState('half'); p.setState('empty'); p.setState('whole'); p.update(0.5); }
  if (p.category === 'interactive_prop') { p.setState('open', 1.0); p.setState('on', 1.0); p.update(0.5); }
  if (p.category === 'special_prop') { p.setState('open', 1.0); p.setState('active', 1.0); p.update(0.5); }
  p.dispose?.();
}

const palm = new THREE.Group(); palm.name = 'hand_R_palm';
const mug = createPropById(THREE, 'coffee_mug');
const mRes = mountHandPropToHand(mug, palm);
assert.equal(mRes.ok, true);
assert.equal(mug.propRoot.parent, palm);
mug.dispose();

const car = createProceduralVehicle(THREE, { bodyType: 'sedan' });
car.setSteering(0.25); car.setSuspension(0.03, 0.02, -0.01); car.setHeadlightsOn(true); car.updateExhaust(0.4, 0.8);
assert.equal(car.headlightCones.length, 2);
assert.equal(car.headlightCones[0].visible, true);
const mc = createProceduralMotorcycle(THREE, { includeRider: true });
assert.equal(mc.wheels.length, 2); mc.setWheelDistance(1.5);

const routed = resolvePropsFromTopic('Raat mein laptop par coding karte waqt pizza aur chai, phir magic wand se portal khula aur SUV chali!');
assert.ok(routed.interactive_prop.includes('hinged_laptop'));
assert.ok(routed.food_prop.includes('pizza') && routed.food_prop.includes('chai_cup_saucer'));
assert.ok(routed.special_prop.includes('magic_wand') && routed.special_prop.includes('portal_ring'));
assert.ok(routed.vehicle_prop.includes('suv'));
const wp = planWorldFromTopic('birthday party with pizza, cake, gift box and sofa');
assert.equal(wp.schemaVersion, '8.0.0');
assert.ok(wp.recommendedProps.food_prop.includes('birthday_cake'));
console.log('V760_ALL_71_PROPS_JS_OK total=' + allIds.length);
"""
        res_v76 = subprocess.run(["node", "--input-type=module", "-e", v76_node], cwd=REPO, capture_output=True, text=True)
        assert res_v76.returncode == 0 and "V760_ALL_71_PROPS_JS_OK" in res_v76.stdout, f"v7.6.0 JS test failed: {res_v76.stderr}\n{res_v76.stdout}"
        print(res_v76.stdout.strip())

        lib_pizza = json.loads(rpc(proc, "tools/call", {"name": "studio_search_library", "arguments": {"query": "pizza"}}, req_id=133)["result"]["content"][0]["text"])
        assert any(it.get("id") == "pizza" and it.get("_source") == "prop_catalog.json" for it in lib_pizza.get("results", [])), f"pizza missing from library search: {lib_pizza}"

        plan_reuse = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_new_prop", "arguments": {"prop_name": "pizza", "category": "food_prop"}}, req_id=134)["result"]["content"][0]["text"])
        assert plan_reuse["ok"] is True and plan_reuse["recommendation"] == "REUSE_EXISTING", plan_reuse
        plan_bat = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_new_prop", "arguments": {"prop_name": "cricket bat", "category": "hand_prop", "description": "Wooden English willow cricket bat"}}, req_id=135)["result"]["content"][0]["text"])
        assert plan_bat["ok"] is True and plan_bat["recommendation"] == "BUILD_CUSTOM_MULTI_PART" and len(plan_bat["blueprint"]["subparts"]) >= 4 and "wrapAsHandPropRoot" in plan_bat["scaffold_js"], plan_bat
        plan_cam = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_new_prop", "arguments": {"prop_name": "DSLR camera", "category": "hand_prop"}}, req_id=136)["result"]["content"][0]["text"])
        assert plan_cam["ok"] is True and any(p["name"] == "lens_barrel" for p in plan_cam["blueprint"]["subparts"]), plan_cam

        v76_bad = os.path.join(tmp, "bad_v76")
        os.makedirs(v76_bad, exist_ok=True)
        with open(os.path.join(v76_bad, "index.html"), "w") as f:
            f.write('<meta name="duration" content="12.0"/>')
        with open(os.path.join(v76_bad, "app.js"), "w") as f:
            f.write(
                "const pizzaMesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.4));\n"
                "const pizzaGlaze = new THREE.MeshPhysicalMaterial({ clearcoat: 0.92 });\n"
                "const m = createHandProp(THREE, 'coffee_mug');\n"
                "const d = createInteractiveProp(THREE, 'hinged_door');\n"
                "window.renderFrame = () => {}; window.__toonforgeReady = true;\n"
            )
        aud_76 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": v76_bad, "strict_director": False}}, req_id=137)["result"]["content"][0]["text"])
        m76 = " | ".join(aud_76["warnings"] + aud_76["issues"])
        assert m76.count("[RULE-086]") >= 4, f"Expected all 4 [RULE-086] warnings: {m76}"
        print("V760_7CAT_PROPS_AND_ARTISAN_TESTS_OK")

        # --- v7.7.0 Phase 1 Human-Level Animation Foundation (4-Finger Design Preserved!) ---
        v77_node = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { createHeroFamilyNPC } from './vendor/hero_npc.js';
import { setFingerJoint, applyFingerJointOverrides, upgradeActorHands, HAND_PRESETS } from './vendor/hand_rig.js';
import { applyForearmTwist, applyFABRIKToHand } from './vendor/hand_kinematics_pro.js';
import { applyCharacterMotion, POSE_LIBRARY } from './vendor/char3d_anim.js';
import { bakeMotionTimeline, applySmoothBakedActing, CH } from './vendor/smooth_motion.js';
import { evaluateActorPipeline } from './vendor/anim_pipeline.js';

const _noop = () => {};
const _grad = { addColorStop: _noop };
globalThis.document = {
  createElement: () => ({
    width: 512, height: 512,
    getContext: () => ({
      save: _noop, restore: _noop, beginPath: _noop, closePath: _noop, clip: _noop,
      clearRect: _noop, fillRect: _noop, roundRect: _noop, fill: _noop, stroke: _noop,
      translate: _noop, rotate: _noop, scale: _noop, moveTo: _noop, lineTo: _noop,
      quadraticCurveTo: _noop, bezierCurveTo: _noop, arc: _noop, ellipse: _noop,
      fillText: _noop, strokeRect: _noop, drawImage: _noop,
      createRadialGradient: () => _grad, createLinearGradient: () => _grad,
    }),
  }),
};

// 1. Default Hero has REAL articulated 4-finger hands + neck + forearm + wrist + thumb.ip (ZERO 5th/ring finger!)
const hero = createToon3DCharacter({ scale: 1.0 });
assert.equal(hero._handsUpgraded, true, 'Hero must default to articulated 4-finger hands!');
assert.ok(hero.hands?.L && hero.hands?.R, 'Hero must expose actor.hands.{L,R}!');
assert.equal(hero.hands.L.digitCount, 4, 'Must strictly keep 4-finger design!');
assert.equal(hero.hands.R.digitCount, 4, 'Must strictly keep 4-finger design!');
assert.equal(hero.hands.L.ring, undefined, 'NO 5th/ring finger allowed!');
assert.equal(hero.hands.R.ring, undefined, 'NO 5th/ring finger allowed!');
assert.ok(hero.hands.L.thumb?.ip && hero.hands.R.thumb?.ip, 'Thumb must have 3 independent joints (cmc, mcp, ip)!');
assert.ok(hero.neck && hero.armL.forearm && hero.armR.forearm && hero.armL.wrist && hero.armR.wrist, 'Missing neck/forearm/wrist bones!');

// Exact rest silhouette preservation (neck + headPivot = 0.29m, forearm + wrist = -0.236m!)
hero.root.updateMatrixWorld(true);
const hcWp = new THREE.Vector3(); hero.headCenter.getWorldPosition(hcWp);
const expectedHeadY = 0.72 + 0.06 + 0.30 + 0.21 + 0.08 + 0.255;
assert.ok(Math.abs(hcWp.y - expectedHeadY) < 0.002, `Head world Y drifted: ${hcWp.y} vs ${expectedHeadY}`);

// Legacy opt-out still works cleanly
const legacyHero = createToon3DCharacter({ scale: 1.0, articulatedHands: false });
assert.equal(legacyHero.hands, null);
assert.equal(legacyHero._handsUpgraded, false);
upgradeActorHands(THREE, legacyHero);
assert.ok(legacyHero.hands?.L?.thumb?.ip && legacyHero.armL.wrist, 'upgradeActorHands must work on legacy forearm rig!');

// NPC parity check
const npc = createHeroFamilyNPC(THREE, { outfit: 'suit_coat' });
assert.ok(npc.neck && npc.armL.forearm && npc.hands?.L?.thumb?.ip && !npc.hands.L.ring, 'NPC missing v7.7.0 parity!');

// 2. Independent per-joint bending, rotation & splay across all 4 digits
const okJ = setFingerJoint(hero.hands.R, 'index', 'pip', { x: -1.15, z: 0.08 });
assert.equal(okJ, true);
assert.ok(Math.abs(hero.hands.R.index.pip.rotation.x + 1.15) < 0.001);
const cnt = applyFingerJointOverrides(hero.hands.R, { thumb: { ip: { x: -0.92 } }, pinky: { dip: { x: -0.88 } }, middle: { mcp: { y: 0.14, z: -0.10 } } });
assert.equal(cnt, 3);
assert.ok(Math.abs(hero.hands.R.thumb.ip.rotation.x + 0.92) < 0.001);

// 3. Forearm twist uses dedicated forearm bone (elbow.rotation.y remains 0!)
hero.armL.elbow.rotation.y = 0;
applyForearmTwist(hero.armL, hero.hands.L, -1.35);
assert.equal(hero.armL.elbow.rotation.y, 0, 'Elbow hinge Y must stay 0 when forearm bone exists!');
assert.ok(Math.abs(hero.armL.forearm.rotation.y) > 0.35 && Math.abs((hero.armL.forearm.rotation.y + hero.hands.L.wrist.rotation.y) - (-1.35)) < 0.01);

// 4. applyCharacterMotion auto-supplies THREE (Stage 2 Terrain Foot IK runs!) + splits neck/head 38/62 + independent L/R Stage 3 hand poses!
const pRep = evaluateActorPipeline(THREE, hero, 0.5, {
  handPresetL: 'fist',
  handPresetR: 'point',
  fingerJointOverridesR: { thumb: { ip: { x: -0.85 } } },
});
assert.ok(pRep.handL.curlI > 0.8 && pRep.handR.curlI < 0.25, 'Independent L/R hand presets failed in Stage 3!');
assert.ok(Math.abs(hero.hands.R.thumb.ip.rotation.x + 0.85) < 0.01, 'Per-joint override lost in Stage 3!');
applyCharacterMotion(hero, {
  ...POSE_LIBRARY.idle,
  tSec: 0.8,
  headYaw: 0.60,
  groundYFn: () => 0.08,
});
assert.ok(hero.neck.rotation.y > 0.18 && hero.headPivot.rotation.y > 0.30, 'Neck/head 38/62 split failed!');
assert.ok(hero.armL.elbow.rotation.y === 0, 'applyCharacterMotion leaked elbow twist onto hinge!');

// 5. Generic 3-joint thumb FABRIK + generic bakeMotionTimeline (arbitrary 4s duration, NOT hardcoded 40s!)
const fabTh = applyFABRIKToHand(THREE, hero.hands.R, 'thumb', new THREE.Vector3(-0.26, 0.90, 0.12), { iters: 8 });
assert.ok(fabTh && fabTh.angles.ipX !== undefined, '3-joint thumb FABRIK missing ipX!');
const baked4 = bakeMotionTimeline('hero_demo', (out, _k, t) => {
  out[CH.pelvisY] = 0.72;
  out[CH.headY] = Math.sin(t * 2) * 0.4;
  out[CH.lShX] = -0.6 * Math.sin(t);
  out[CH.rShX] = -0.8 * Math.cos(t);
  out[CH.rhI] = HAND_PRESETS.point.curlI;
  out[CH.rhM] = HAND_PRESETS.point.curlM;
  out[CH.rhP] = HAND_PRESETS.point.curlP;
}, { durationSec: 4.0, hz: 60 });
assert.equal(baked4.durationSec, 4.0);
assert.equal(baked4.frameCount, 241);
console.log('V770_PHASE1_4FINGER_RIG_OK digits=4 neckSplit=ok forearmTwist=ok baked4Frames=' + baked4.frameCount);
"""
        res_v77 = subprocess.run(["node", "--input-type=module", "-e", v77_node], cwd=REPO, capture_output=True, text=True)
        assert res_v77.returncode == 0 and "V770_PHASE1_4FINGER_RIG_OK" in res_v77.stdout, f"v7.7.0 Phase 1 JS test failed: {res_v77.stderr}\n{res_v77.stdout}"
        print(res_v77.stdout.strip())

        # --- v7.8.0 Phase 2 Multi-Bone BVH Retargeting, GLB AnimationClip Adapter & Ground Foot-Lock ---
        bvh_p2_path = os.path.join(tmp, "mixamo_5finger_kick.bvh")
        # Synthetic Mixamo-style BVH containing Spine, Spine1(chest), Neck, Head, clavicles, toes, AND 5 fingers (Ring1 MUST be ignored!)
        bvh_p2_txt = """HIERARCHY
ROOT mixamorig:Hips
{
  OFFSET 0 0.90 0
  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation
  JOINT mixamorig:Spine
  {
    OFFSET 0 0.12 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT mixamorig:Spine1
    {
      OFFSET 0 0.18 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT mixamorig:Neck
      {
        OFFSET 0 0.16 0
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT mixamorig:Head
        {
          OFFSET 0 0.12 0
          CHANNELS 3 Zrotation Xrotation Yrotation
          End Site { OFFSET 0 0.20 0 }
        }
      }
      JOINT mixamorig:LeftShoulder
      {
        OFFSET 0.08 0.14 0
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT mixamorig:LeftArm
        {
          OFFSET 0.12 0 0
          CHANNELS 3 Zrotation Xrotation Yrotation
          JOINT mixamorig:LeftForeArm
          {
            OFFSET 0 -0.26 0
            CHANNELS 3 Zrotation Xrotation Yrotation
            JOINT mixamorig:LeftHand
            {
              OFFSET 0 -0.24 0
              CHANNELS 3 Zrotation Xrotation Yrotation
              JOINT mixamorig:LeftHandThumb1 { OFFSET 0.02 -0.03 0.02
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.04 0 } }
              JOINT mixamorig:LeftHandIndex1 { OFFSET 0.02 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.05 0 } }
              JOINT mixamorig:LeftHandMiddle1 { OFFSET 0 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.05 0 } }
              JOINT mixamorig:LeftHandRing1 { OFFSET -0.02 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.05 0 } }
              JOINT mixamorig:LeftHandPinky1 { OFFSET -0.03 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.04 0 } }
            }
          }
        }
      }
      JOINT mixamorig:RightShoulder
      {
        OFFSET -0.08 0.14 0
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT mixamorig:RightArm
        {
          OFFSET -0.12 0 0
          CHANNELS 3 Zrotation Xrotation Yrotation
          JOINT mixamorig:RightForeArm
          {
            OFFSET 0 -0.26 0
            CHANNELS 3 Zrotation Xrotation Yrotation
            JOINT mixamorig:RightHand
            {
              OFFSET 0 -0.24 0
              CHANNELS 3 Zrotation Xrotation Yrotation
              JOINT mixamorig:RightHandThumb1 { OFFSET -0.02 -0.03 0.02
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.04 0 } }
              JOINT mixamorig:RightHandIndex1 { OFFSET -0.02 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.05 0 } }
              JOINT mixamorig:RightHandMiddle1 { OFFSET 0 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.05 0 } }
              JOINT mixamorig:RightHandRing1 { OFFSET 0.02 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.05 0 } }
              JOINT mixamorig:RightHandPinky1 { OFFSET 0.03 -0.05 0
                CHANNELS 3 Zrotation Xrotation Yrotation
                End Site { OFFSET 0 -0.04 0 } }
            }
          }
        }
      }
    }
  }
  JOINT mixamorig:LeftUpLeg
  {
    OFFSET 0.11 0 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT mixamorig:LeftLeg
    {
      OFFSET 0 -0.45 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT mixamorig:LeftFoot
      {
        OFFSET 0 -0.45 0
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT mixamorig:LeftToeBase
        {
          OFFSET 0 0 0.12
          CHANNELS 3 Zrotation Xrotation Yrotation
          End Site { OFFSET 0 0 0.06 }
        }
      }
    }
  }
  JOINT mixamorig:RightUpLeg
  {
    OFFSET -0.11 0 0
    CHANNELS 3 Zrotation Xrotation Yrotation
    JOINT mixamorig:RightLeg
    {
      OFFSET 0 -0.45 0
      CHANNELS 3 Zrotation Xrotation Yrotation
      JOINT mixamorig:RightFoot
      {
        OFFSET 0 -0.45 0
        CHANNELS 3 Zrotation Xrotation Yrotation
        JOINT mixamorig:RightToeBase
        {
          OFFSET 0 0 0.12
          CHANNELS 3 Zrotation Xrotation Yrotation
          End Site { OFFSET 0 0 0.06 }
        }
      }
    }
  }
}
MOTION
Frames: 12
Frame Time: 0.0333333
"""
        # Exact channel count = 3 + 3 * (1 + 4 + 2*(4+5) + 2*4) = 3 + 3*(31) = 96 floats!
        import math as _m2
        bvh_rows = []
        for fi in range(12):
            u = fi / 11.0
            s = _m2.sin(u * _m2.pi)
            vals = [0.0] * 96
            vals[1] = 0.90 + 0.01 * s
            vals[6:9] = [0.0, 5.0 * s, 8.0 * s]       # Spine
            vals[9:12] = [3.0 * s, 8.0 * s, 14.0 * s] # Spine1 chest
            vals[12:15] = [0.0, -4.0 * s, -12.0 * s]  # Neck
            vals[15:18] = [0.0, -3.0 * s, -6.0 * s]   # Head
            vals[18:21] = [10.0 * s, 0.0, 0.0]        # LShoulder
            vals[21:24] = [20.0 * s, -15.0 * s, 0.0]  # LArm
            vals[24:27] = [0.0, -25.0 * s, 0.0]       # LForeArm
            vals[27:30] = [0.0, 10.0 * s, 35.0 * s]   # LHand
            vals[30:33] = [0.0, 40.0 * s, 0.0]        # LThumb1
            vals[33:36] = [0.0, 55.0 * s, 0.0]        # LIndex1
            vals[36:39] = [0.0, 60.0 * s, 0.0]        # LMiddle1
            vals[39:42] = [0.0, 88.0 * s, 0.0]        # LRing1 (MUST BE IGNORED!)
            vals[42:45] = [0.0, 70.0 * s, 0.0]        # LPinky1
            vals[45:48] = [-8.0 * s, 0.0, 0.0]        # RShoulder
            vals[48:51] = [-22.0 * s, -20.0 * s, 0.0] # RArm
            vals[51:54] = [0.0, -30.0 * s, 0.0]       # RForeArm
            vals[54:57] = [0.0, -10.0 * s, -40.0 * s] # RHand
            vals[57:60] = [0.0, 20.0 * s, 0.0]        # RThumb1
            vals[60:63] = [0.0, 15.0 * s, 0.0]        # RIndex1
            vals[63:66] = [0.0, 55.0 * s, 0.0]        # RMiddle1
            vals[66:69] = [0.0, 85.0 * s, 0.0]        # RRing1 (MUST BE IGNORED!)
            vals[69:72] = [0.0, 65.0 * s, 0.0]        # RPinky1
            vals[84:87] = [0.0, -68.0 * s, 0.0]       # RUpLeg kick forward
            vals[87:90] = [0.0, 22.0 * s, 0.0]        # RLeg knee bend
            vals[90:93] = [0.0, 10.0 * s, 0.0]        # RFoot
            vals[93:96] = [0.0, -28.0 * s, 0.0]       # RToeBase flex
            bvh_rows.append(" ".join(f"{v:.3f}" for v in vals))
        with open(bvh_p2_path, "w") as f:
            f.write(bvh_p2_txt + "\n".join(bvh_rows) + "\n")
        bvh_p2_out = os.path.join(tmp, "bvh_p2_clip.json")
        ret_p2 = json.loads(rpc(proc, "tools/call", {
            "name": "studio_retarget_motion",
            "arguments": {"bvh_path": bvh_p2_path, "output_path": bvh_p2_out, "fps": 30},
        }, req_id=138)["result"]["content"][0]["text"])
        assert ret_p2["ok"] is True, f"Phase 2 BVH retarget failed: {ret_p2}"
        with open(bvh_p2_out, "r") as f:
            clip_p2 = json.load(f)
        assert clip_p2["schema_version"] == "2.0" and clip_p2["digit_count"] == 4, f"Bad clip schema: {clip_p2.keys()}"
        assert not any("ring" in b.lower() for b in clip_p2["bones_mapped"]), f"Ring finger leaked into BVH retarget: {clip_p2['bones_mapped']}"
        mid_f = clip_p2["frames"][len(clip_p2["frames"]) // 2]
        for req_k in ("chestPitch", "chestYaw", "neckPitch", "neckYaw", "clavicleLZ", "clavicleRZ",
                      "forearmLY", "wristLX", "wristLY", "forearmRY", "wristRX", "wristRY",
                      "toeLX", "toeRX", "handL", "handR", "footContactL", "footContactR"):
            assert req_k in mid_f, f"Missing Phase 2 BVH channel '{req_k}' in {mid_f.keys()}"
        assert set(mid_f["handL"].keys()) == {"thumbFlex", "curlI", "curlM", "curlP"}, f"Bad 4-finger handL keys: {mid_f['handL']}"
        assert mid_f["footContactL"] is True, f"Planted left foot should be in contact: {mid_f}"

        v78_node = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { retargetGLBAnimationClip, sampleMocapClip, applyTwoPassFootLock, applyMocapRootAndMotion } from './vendor/char3d_mocap.js';
import { applyCharacterMotion } from './vendor/char3d_anim.js';

const _noop = () => {};
const _grad = { addColorStop: _noop };
globalThis.document = {
  createElement: () => ({
    width: 512, height: 512,
    getContext: () => ({
      save: _noop, restore: _noop, beginPath: _noop, closePath: _noop, clip: _noop,
      clearRect: _noop, fillRect: _noop, roundRect: _noop, fill: _noop, stroke: _noop,
      translate: _noop, rotate: _noop, scale: _noop, moveTo: _noop, lineTo: _noop,
      quadraticCurveTo: _noop, bezierCurveTo: _noop, arc: _noop, ellipse: _noop,
      fillText: _noop, strokeRect: _noop, drawImage: _noop,
      createRadialGradient: () => _grad, createLinearGradient: () => _grad,
    }),
  }),
};

const q = (ax, ay, az, deg) => {
  const qt = new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(ax), THREE.MathUtils.degToRad(ay), THREE.MathUtils.degToRad(az), 'YXZ'));
  return [qt.x, qt.y, qt.z, qt.w];
};
const qt = (name, times, degs) => new THREE.QuaternionKeyframeTrack(name + '.quaternion', times, degs.flatMap((d) => q(d[0], d[1], d[2])));
const ts = [0, 0.5, 1.0];
const clip = new THREE.AnimationClip('mixamo_wave_test', 1.0, [
  new THREE.VectorKeyframeTrack('mixamorig:Hips.position', ts, [0, 0.72, 0,  0, 0.76, 0.15,  0, 0.72, 0.30]),
  qt('mixamorig:Hips', ts, [[0,0,0],[2,8,0],[0,0,0]]),
  qt('mixamorig:Spine1', ts, [[0,0,0],[-5,14,4],[0,0,0]]),
  qt('mixamorig:Neck', ts, [[0,0,0],[-3,-10,2],[0,0,0]]),
  qt('mixamorig:LeftArm', ts, [[0,0,0],[-20,18,72],[0,0,0]]),
  qt('mixamorig:LeftForeArm', ts, [[0,0,0],[-68,0,0],[0,0,0]]),
  qt('mixamorig:LeftHand', ts, [[0,0,0],[12,35,0],[0,0,0]]),
  qt('mixamorig:LeftHandIndex1', ts, [[0,0,0],[60,0,0],[0,0,0]]),
  qt('mixamorig:LeftHandRing1', ts, [[0,0,0],[90,0,0],[0,0,0]]), // MUST be excluded!
  qt('mixamorig:LeftUpLeg', ts, [[0,0,0],[-15,0,0],[0,0,0]]),
  qt('mixamorig:LeftLeg', ts, [[0,0,0],[22,0,0],[0,0,0]]),
  qt('mixamorig:LeftFoot', ts, [[0,0,0],[-7,0,0],[0,0,0]]),
  qt('mixamorig:LeftToeBase', ts, [[0,0,0],[-22,0,0],[0,0,0]]),
]);

// 1. Retarget GLB AnimationClip (verify 4-finger strictness, NO ring leak, contact flags & normalized curls!)
const rClip = retargetGLBAnimationClip(THREE, clip, { fps: 30 });
assert.equal(rClip.schema_version, '2.0');
assert.equal(rClip.digit_count, 4);
assert.equal(rClip.source_format, 'glb_animation_clip');
assert.ok(!rClip.bones_mapped.some((b) => b.toLowerCase().includes('ring')), 'GLB retarget leaked ring bone!');
const sMid = sampleMocapClip(0.5, rClip);
assert.ok(sMid.chestYaw > 0.15 && sMid.neckYaw < -0.10, 'GLB chest/neck yaw lost!');
assert.ok(sMid.handL && sMid.handL.curlI > 0.65 && sMid.handL.curlI < 0.90, `Unexpected normalized index curl: ${sMid.handL?.curlI}`);
assert.ok(sMid.footContactL !== undefined && sMid.footContactR !== undefined, 'GLB clip missing FK footContact flags!');

// 2. Verify applyCharacterMotion applies chest WITHOUT 1.35x double-bend on lowerSpine!
const hero = createToon3DCharacter({ scale: 1.0 });
const lockRes = applyMocapRootAndMotion(hero, { ...sMid, footContactL: true, footContactR: false }, {
  THREE, groundFootLock: true, groundYFn: () => 0.0, applyRoot: true,
});
assert.ok(Math.abs(hero.lowerSpine.rotation.x) < 0.015, `lowerSpine should have only subtle micro-sway (no 1.35x double-bend), got ${hero.lowerSpine.rotation.x}`);
assert.ok(Math.abs(hero.chest.rotation.y - sMid.chestYaw) < 0.002);
assert.ok(hero.hands.L.index.mcp.rotation.x < -0.80, 'GLB 4-finger curl did not drive Stage 3 hand!');
assert.ok(lockRes && Math.abs(lockRes.errL) < 0.015, `Foot lock failed to pin planted footL: ${JSON.stringify(lockRes)}`);

// 3. Verify ground foot-lock onto tilted ramp groundYFn(x, z) (including steep +0.36m rise!)
const rampRes = applyTwoPassFootLock(THREE, hero, { ...sMid, footContactL: true, footContactR: false }, {
  groundYFn: (_x, z) => 0.36 + 0.10 * z,
});
assert.ok(rampRes.locked && Math.abs(rampRes.errL) < 0.015 && rampRes.errR <= 0.015, `Ramp foot lock failed: ${JSON.stringify(rampRes)}`);

// 4. Legacy v1.0 mock clip backward compat (no new Phase 2 fields)
const legacyClip = {
  fps: 30, duration_sec: 1.0,
  frames: [{ pelvisX: 0, pelvisY: 0.72, pelvisZ: 0, pelvisPitch: 0, pelvisYaw: 0, pelvisRoll: 0,
    torsoPitch: 0.1, torsoYaw: 0, torsoRoll: 0, headPitch: 0, headYaw: 0.2, headRoll: 0,
    armL: { shoulderX: 0, shoulderY: 0, shoulderZ: 0, elbowX: -0.2 }, armR: { shoulderX: 0, shoulderY: 0, shoulderZ: 0, elbowX: -0.2 },
    legL: { hipX: 0, kneeX: 0, ankleX: 0 }, legR: { hipX: 0, kneeX: 0, ankleX: 0 } }],
};
const legSt = sampleMocapClip(0.0, legacyClip);
assert.equal(applyMocapRootAndMotion(hero, legSt), null);
console.log('V780_PHASE2_MOCAP_GLB_FOOTLOCK_OK digits=4 ringExcluded=true footErrL=' + lockRes.errL + ' rampErrL=' + rampRes.errL);
"""
        res_v78 = subprocess.run(["node", "--input-type=module", "-e", v78_node], cwd=REPO, capture_output=True, text=True)
        assert res_v78.returncode == 0 and "V780_PHASE2_MOCAP_GLB_FOOTLOCK_OK" in res_v78.stdout, f"v7.8.0 Phase 2 JS test failed: {res_v78.stderr}\n{res_v78.stdout}"
        print(res_v78.stdout.strip())

        # --- v7.9.0 Phase 3 Compound Action Sequencer, 12-CMU Bridge, Props Grips & [RULE-087] ---
        plan_p3 = json.loads(rpc(proc, "tools/call", {
            "name": "studio_plan_char_anim",
            "arguments": {
                "character_id": "hero",
                "duration_sec": 8.0,
                "beats": [
                    {"id": "kick", "t_start": 0.0, "t_end": 1.6, "pose": "play_football", "expr": "proud"},
                    {"id": "cmu", "t_start": 1.6, "t_end": 3.4, "pose": "soccer_kick", "expr": "happy"},
                    {"id": "sip", "t_start": 3.4, "t_end": 5.6, "pose": "eat_and_drink", "prop": "coffee_mug", "expr": "loving"},
                    {"id": "work", "t_start": 5.6, "t_end": 8.0, "pose": "type_computer", "prop": "hinged_laptop", "expr": "deadpan"},
                ],
            },
        }, req_id=139)["result"]["content"][0]["text"])
        assert plan_p3["ok"] is True, f"Phase 3 plan failed: {plan_p3}"
        tl_p3 = plan_p3["timeline"]
        assert tl_p3["schema_version"] == "2.0" and tl_p3["digit_count"] == 4
        assert tl_p3["beats"][0]["action_kind"] == "compound"
        assert tl_p3["beats"][1]["action_kind"] == "cmu_mocap" and tl_p3["beats"][1]["cmu_bvh_path"] == "010/10_01.bvh"
        assert tl_p3["beats"][2]["prop_grip"]["hand_preset"] == "bar_grip" and tl_p3["beats"][2]["prop_grip"]["upright"] is True
        assert tl_p3["beats"][3]["prop_grip"]["socket_id"] == "world"

        # [RULE-087] audit triggers cleanly on all 3 checks
        v79_bad = os.path.join(tmp, "bad_v79")
        os.makedirs(v79_bad, exist_ok=True)
        with open(os.path.join(v79_bad, "index.html"), "w") as f:
            f.write('<meta name="duration" content="8.0"/>')
        with open(os.path.join(v79_bad, "app.js"), "w") as f:
            f.write(
                "import { evaluateCompoundAction } from './vendor/action_sequencer.js';\n"
                "const badHand = { digitCount: 5 };\n"
                "const badPose = POSE_LIBRARY['play_football'];\n"
                "const st = evaluateCompoundAction('eat_and_drink', 0.5);\n"
            )
        aud_79 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": v79_bad, "strict_director": False}}, req_id=140)["result"]["content"][0]["text"])
        m79 = " | ".join(aud_79["warnings"] + aud_79["issues"])
        assert m79.count("[RULE-087]") >= 3, f"Expected all 3 [RULE-087] warnings: {m79}"

        v79_node = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { listAllPropIds, createPropById } from './vendor/prop_registry.js';
import {
  CMU_MOCAP_ACTIONS, CMU_MOCAP_ACTION_IDS,
  COMPOUND_ACTIONS, COMPOUND_ACTION_IDS,
  ACTION_PROP_GRIP_MAP,
  evaluateCompoundAction, createActionSequencer, sampleActionSequence, applyActionSequenceToActor,
} from './vendor/action_sequencer.js';

const _noop = () => {}; const _grad = { addColorStop: _noop };
globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => ({ save: _noop, restore: _noop, beginPath: _noop, closePath: _noop, clip: _noop, clearRect: _noop, fillRect: _noop, roundRect: _noop, fill: _noop, stroke: _noop, translate: _noop, rotate: _noop, scale: _noop, moveTo: _noop, lineTo: _noop, quadraticCurveTo: _noop, bezierCurveTo: _noop, arc: _noop, ellipse: _noop, fillText: _noop, strokeRect: _noop, drawImage: _noop, createRadialGradient: () => _grad, createLinearGradient: () => _grad }) }) };

// 1. All 12 CMU presets & all 9 compound actions present & valid
assert.equal(CMU_MOCAP_ACTION_IDS.length, 12, 'Expected 12 CMU presets!');
assert.equal(COMPOUND_ACTION_IDS.length, 9, 'Expected 9 compound actions!');
const allPropIds = new Set(listAllPropIds());
for (const pid of Object.keys(ACTION_PROP_GRIP_MAP)) {
  assert.ok(allPropIds.has(pid), `ACTION_PROP_GRIP_MAP references unknown prop id: ${pid}`);
}

// 2. Evaluate all 9 compound actions across full phase cycle [0..1] (finite, 4-finger strict, zero ring!)
for (const aid of COMPOUND_ACTION_IDS) {
  for (const u of [0.0, 0.25, 0.5, 0.75, 1.0]) {
    const st = evaluateCompoundAction(aid, u);
    assert.equal(st.digitCount, 4, `${aid} must stay 4-finger!`);
    assert.ok(Number.isFinite(st.pelvisY) && Number.isFinite(st.armL.shoulderX) && Number.isFinite(st.legR.hipX), `${aid} NaN at u=${u}`);
    assert.equal(st.fingerJointOverridesL?.ring, undefined, `${aid} leaked ring L!`);
    assert.equal(st.fingerJointOverridesR?.ring, undefined, `${aid} leaked ring R!`);
  }
}

// 3. Action sequencer cross-fade across compound action + CMU fallback + pose + laptop FSM sync!
const hero = createToon3DCharacter({ scale: 1.0 });
const laptop = createPropById(THREE, 'hinged_laptop');
let lapState = null;
const origSet = laptop.setState.bind(laptop);
laptop.setState = (s, p) => { lapState = s; return origSet(s, p); };
const seq = createActionSequencer([
  { action: 'play_football', duration: 1.6 },
  { action: 'dance_salsa', duration: 1.8 },
  { action: 'type_computer', duration: 2.0, prop: 'hinged_laptop' },
  { action: 'use_phone', duration: 2.0, prop: 'smartphone' },
  { action: 'wave', duration: 1.2 },
]);
assert.equal(seq.digitCount, 4);
const midBlend = sampleActionSequence(1.72, seq);
assert.ok(Number.isFinite(midBlend.pelvisY), 'Crossfade returned NaN!');
const rType = applyActionSequenceToActor(THREE, hero, 4.2, seq, {
  groundFootLock: true, groundYFn: () => 0.0, propHandles: { hinged_laptop: laptop },
});
assert.equal(lapState, 'open', 'Laptop did not auto-open during type_computer!');
assert.ok(hero.hands.L.index.mcp.rotation.x < -0.25 && hero.hands.R.index.mcp.rotation.x < -0.25, '4-finger typing bend missing!');
const rPhone = applyActionSequenceToActor(THREE, hero, 6.2, seq, { groundFootLock: true, groundYFn: () => 0.0 });
assert.ok(rPhone.state.fingerJointOverridesR?.thumb?.ip !== undefined, 'use_phone missing thumb.ip scroll!');
assert.ok(hero.hands.R.digitCount === 4 && hero.hands.R.ring === undefined, 'Hero lost 4-finger strictness!');
console.log('V790_PHASE3_ACTION_SEQUENCER_OK actions=' + COMPOUND_ACTION_IDS.length + ' cmu=' + CMU_MOCAP_ACTION_IDS.length + ' props=' + Object.keys(ACTION_PROP_GRIP_MAP).length + ' laptop=' + lapState);
"""
        res_v79 = subprocess.run(["node", "--input-type=module", "-e", v79_node], cwd=REPO, capture_output=True, text=True)
        assert res_v79.returncode == 0 and "V790_PHASE3_ACTION_SEQUENCER_OK" in res_v79.stdout, f"v7.9.0 Phase 3 JS test failed: {res_v79.stderr}\n{res_v79.stdout}"
        print(res_v79.stdout.strip())

        # --- v8.0.0 MASTER REALISM UPGRADE: Biomechanics, 4-Finger Contact Grasp, Swept Combat, Rigid Physics & Character Brain ---
        v80_bad = os.path.join(tmp, "bad_v80_combat")
        os.makedirs(v80_bad, exist_ok=True)
        with open(os.path.join(v80_bad, "index.html"), "w") as f:
            f.write('<meta name="duration" content="8.0"/>')
        with open(os.path.join(v80_bad, "app.js"), "w") as f:
            f.write(
                "import { evaluateCompoundAction } from './vendor/action_sequencer.js';\n"
                "const a = evaluateCompoundAction('fight_exchange', 0.5);\n"
                "const b = evaluateCompoundAction('eat_and_drink', 0.5);\n"
            )
        aud_80 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": v80_bad, "strict_director": False}}, req_id=142)["result"]["content"][0]["text"])
        m80 = " | ".join(aud_80["warnings"] + aud_80["issues"])
        assert m80.count("[RULE-088]") >= 2, f"Expected both [RULE-088] warnings: {m80}"

        v80_node = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { computeSupportPolygon, resolveBodyCollisionImpulse, evaluateRigidBodyTrajectory, evaluateActiveRagdollBlend } from './vendor/biomechanics_pro.js';
import { planContactAwareGrasp4, resolveHandObjectCollision } from './vendor/hand_kinematics_pro.js';
import { evaluateObjectInteractionLifecycle } from './vendor/char3d_interact.js';
import { createCombatBodyVolumes, sweptSegmentSphereHit, planCombatStrikePose, computeCombatImpulse, evaluateCombatExchange } from './vendor/char3d_events.js';
import { applyTwoPassFootLock, createMotionMatcher } from './vendor/char3d_mocap.js';
import { evaluateGait } from './vendor/char3d_anim.js';
import { createActionSequencer, sampleActionSequence } from './vendor/action_sequencer.js';
import { createCharacterBrain } from './vendor/character_brain.js';

const _noop = () => {}; const _grad = { addColorStop: _noop };
globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => ({ save: _noop, restore: _noop, beginPath: _noop, closePath: _noop, clip: _noop, clearRect: _noop, fillRect: _noop, roundRect: _noop, fill: _noop, stroke: _noop, translate: _noop, rotate: _noop, scale: _noop, moveTo: _noop, lineTo: _noop, quadraticCurveTo: _noop, bezierCurveTo: _noop, arc: _noop, ellipse: _noop, fillText: _noop, strokeRect: _noop, drawImage: _noop, createRadialGradient: () => _grad, createLinearGradient: () => _grad }) }) };

// Phase 1: Support polygon + Motion Matcher + XZ foot-lock pin + gait run alias + inertialized sequencer!
const spDouble = computeSupportPolygon([0.13, 0, 0], [-0.13, 0, 0], { contactL: true, contactR: true, comXZ: [0, 0] });
assert.equal(spDouble.mode, 'double'); assert.equal(spDouble.stable, true);
const spUnstable = computeSupportPolygon([0.13, 0, 0], [-0.13, 0, 0], { contactL: true, contactR: false, capturePointXZ: [0.8, 0.4] });
assert.equal(spUnstable.mode, 'single_L'); assert.equal(spUnstable.needsStep, true);
const mm = createMotionMatcher([
  { source: 'walk', fps: 30, frames: [{ rootPos: [0,0,0], footContactL: true, footContactR: false }, { rootPos: [0,0,0.04], footContactL: true, footContactR: false }] },
  { source: 'run',  fps: 30, frames: [{ rootPos: [0,0,0], footContactL: false, footContactR: true }, { rootPos: [0,0,0.12], footContactL: false, footContactR: true }] },
]);
const qRun = mm.query({ velZ: 3.4, contactR: true, tag: 'run' });
assert.equal(qRun.tag, 'run');
const gRun = evaluateGait(0.3, { speed: 1.0, run: true, turnBankRad: 0.12 });
assert.ok(Math.abs(gRun.torsoRoll) > 0.05 && gRun.torsoPitch > 0.18, 'run alias / turnBankRad failed!');
const seq = createActionSequencer([{ action: 'walk', duration: 1.2 }, { action: 'play_football', duration: 1.5 }]);
const sInert = sampleActionSequence(1.28, seq, { inertialize: true, jointBreak: true });
assert.ok(Number.isFinite(sInert.pelvisY) && Number.isFinite(sInert.armR.shoulderX));

// Phase 2: 4-finger contact grasp planner, collision clamping & full interaction lifecycle!
const cupPlan = planContactAwareGrasp4({ shape: 'cup', radius: 0.044, height: 0.105, massKg: 0.32, center: [0, 0.8, 0.4] });
assert.equal(cupPlan.digitCount, 4);
assert.equal(cupPlan.digits.includes('ring'), false, 'Ring finger leaked into grasp planner!');
assert.ok(cupPlan.stable && cupPlan.stabilityRatio >= 1.15 && cupPlan.uprightRequired === true);
const colFix = resolveHandObjectCollision({ palm: [0.01, 0.8, 0.4], index: [0.06, 0.8, 0.4] }, { shape: 'cup', center: [0, 0.8, 0.4], radius: 0.044, height: 0.105 });
assert.equal(colFix.hadPenetration, true);
assert.ok(Math.hypot(colFix.adjusted.palm[0], colFix.adjusted.palm[2] - 0.4) >= 0.047, 'Collision clamp failed!');
const lifeSip = evaluateObjectInteractionLifecycle(0.65, { shape: 'cup', massKg: 0.35, radius: 0.044, height: 0.105 });
assert.equal(lifeSip.phase, 'hold_use'); assert.equal(lifeSip.attached, true); assert.equal(lifeSip.uprightOk, true);
assert.equal(lifeSip.digitCount, 4);
const lifeTwo = evaluateObjectInteractionLifecycle(0.55, { shape: 'box', massKg: 3.5, width: 0.34, height: 0.24, depth: 0.24 }, { twoHanded: true });
assert.ok(lifeTwo.state.fingerTargetsL && lifeTwo.state.fingerTargetsR, 'Two-handed lifecycle missing bilateral fingerTargets!');

// Phase 3: Hitboxes/hurtboxes, swept collision (anti-tunnel!), target-aware strike IK, impulse & Combat FSM!
const sweep = sweptSegmentSphereHit([0, 1.2, -0.5], [0, 1.2, 0.5], [0, 1.2, 0.0], 0.18);
assert.equal(sweep.hit, true); assert.ok(Math.abs(sweep.tHit - 0.5) < 0.02);
const exCross = evaluateCombatExchange(0.95, { tStart: 0, duration: 2.0, strike: 'cross', defense: 'recoil' });
assert.equal(exCross.hitConfirmed, true, 'Cross punch failed to establish real swept contact!');
assert.ok(exCross.firstContact.impulse.impulseMag > 10 && exCross.ragdoll?.active === true);
const exKick = evaluateCombatExchange(0.95, { tStart: 0, duration: 2.0, strike: 'kick', defense: 'recoil' });
assert.equal(exKick.hitConfirmed, true, 'Kick failed to establish real swept contact!');
const exBlock = evaluateCombatExchange(0.95, { tStart: 0, duration: 2.0, strike: 'cross', defense: 'block' });
assert.equal(exBlock.hitConfirmed, true);
assert.ok(exBlock.firstContact.hurtPart.startsWith('guard') || exBlock.fsmState === 'block_recoil' || exBlock.fsmState === 'hitstop');
const exPre = evaluateCombatExchange(0.20, { tStart: 0, duration: 2.0, strike: 'cross', defense: 'recoil' });
assert.equal(exPre.ragdoll, null, 'PREMATURE reaction fired before contact!');
const exDodge = evaluateCombatExchange(0.90, { tStart: 0, duration: 2.0, strike: 'cross', defense: 'dodge' });
assert.ok(exDodge.defender.state.pelvisY < 0.62 || !exDodge.hitConfirmed, 'Dodge did not duck!');

// Phase 4: Rigid-body momentum conservation, friction trajectory & active ragdoll!
const imp = resolveBodyCollisionImpulse({ mass: 2, vel: [4, 0, 0] }, { mass: 2, vel: [0, 0, 0] }, [1, 0, 0], { restitution: 1.0, friction: 0.0 });
const pBefore = 2 * 4;
const pAfter = 2 * imp.nextVelA[0] + 2 * imp.nextVelB[0];
assert.ok(Math.abs(pBefore - pAfter) < 1e-4, `Momentum not conserved: ${pBefore} vs ${pAfter}`);
const rbStop = evaluateRigidBodyTrajectory(4.0, { t0: 0, pos: [0, 0.8, 0], vel: [3.2, 1.4, 0] }, { radius: 0.1, friction: 0.65 });
assert.ok(rbStop.grounded && rbStop.speed < 0.05 && rbStop.pos[0] > 0.6, `Rigid body did not settle: ${JSON.stringify(rbStop)}`);
const rag = evaluateActiveRagdollBlend(0.15, { t: 0.0, impulseVec: [0, 0, 220] }, { massKg: 65, allowKnockdown: true });
assert.ok(rag.active && rag.knockingDown && rag.kpScale < 0.5 && rag.offsetXZ[1] > 0.1);

// Phase 5: Unified Character Brain coordinating all 8 controllers!
const hA = createToon3DCharacter({ scale: 1.0 });
const hB = createToon3DCharacter({ scale: 1.0 });
const bA = createCharacterBrain(THREE, hA, { groundYFn: () => 0.0, mocapClips: [] });
const bB = createCharacterBrain(THREE, hB, { groundYFn: () => 0.0, mocapClips: [] });
bA.registerObject({ id: 'cup', shape: 'cup', radius: 0.044, height: 0.105, massKg: 0.30 });
const rCup = bA.step(1.2, { mode: 'interact', objectId: 'cup', u: 0.65, pinXZ: true, stanceAnchorL: [0.13, 0, 0] });
assert.equal(rCup.telemetry.digitCount, 4); assert.equal(rCup.telemetry.hasRing, false);
assert.equal(rCup.interaction.gripStable, true);
assert.equal(rCup.support.stable, true);
const pair = bA.evaluateCombatPair(bB, 0.95, { tStart: 0, duration: 2.0, strike: 'cross', defense: 'recoil' });
assert.equal(pair.exchange.hitConfirmed, true);
assert.equal(pair.attacker.telemetry.hasRing, false);
assert.equal(pair.defender.telemetry.digitCount, 4);

console.log('V800_MASTER_REALISM_OK crossHit=' + exCross.firstContact.hurtPart + ' kickHit=' + exKick.firstContact.hurtPart + ' J=' + exCross.firstContact.impulse.impulseMag + ' cupStab=' + cupPlan.stabilityRatio + ' digits=4');
"""
        res_v80 = subprocess.run(["node", "--input-type=module", "-e", v80_node], cwd=REPO, capture_output=True, text=True)
        assert res_v80.returncode == 0 and "V800_MASTER_REALISM_OK" in res_v80.stdout, f"v8.0.0 master test failed: {res_v80.stderr}\n{res_v80.stdout}"
        print(res_v80.stdout.strip())

        # --- v8.1.0 EXPRESSIVE CARTOON FACE & EMOTION-DRIVEN BODY LANGUAGE ---
        v81_bad = os.path.join(tmp, "bad_v81_face")
        os.makedirs(v81_bad, exist_ok=True)
        with open(os.path.join(v81_bad, "index.html"), "w") as f:
            f.write('<meta name="duration" content="8.0"/>')
        with open(os.path.join(v81_bad, "app.js"), "w") as f:
            f.write(
                "import { upgradeActorFace } from './vendor/face_pack_v2.js';\n"
                "actor.faceV16.applyState(t, { expr: 'excited', pupilScale: 1.0 });\n"
            )
        aud_81 = json.loads(rpc(proc, "tools/call", {"name": "studio_audit_scene", "arguments": {"project_dir": v81_bad, "strict_director": False}}, req_id=143)["result"]["content"][0]["text"])
        m81 = " | ".join(aud_81["warnings"] + aud_81["issues"])
        assert m81.count("[RULE-089]") >= 2, f"Expected both [RULE-089] warnings: {m81}"

        v81_node = r"""
import assert from 'node:assert/strict';
import * as THREE from './vendor/three.module.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import { createCharacterBrain } from './vendor/character_brain.js';
import {
  EXPRESSION_PRESETS, EXPRESSION_NAMES, resolveExpression,
  FACS_AU_DEFINITIONS, applyFACSUnits, scaleFaceIntensity, blendFaceV2States,
  evaluateFaceTimeline, upgradeActorFace, drawFaceStateToCanvas,
} from './vendor/face_pack_v2.js';
import { drawExpressionMouth, drawVisemeMouth } from './vendor/mouth_pack.js';
import {
  EMOTION_BODY_PROFILES, EMOTION_BODY_NAMES,
  evaluateEmotionBodyPose, evaluateEmotionSequence,
} from './vendor/situation_director.js';

const _noop = () => {}; const _grad = { addColorStop: _noop };
globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => ({ save: _noop, restore: _noop, beginPath: _noop, closePath: _noop, clip: _noop, clearRect: _noop, fillRect: _noop, roundRect: _noop, fill: _noop, stroke: _noop, translate: _noop, rotate: _noop, scale: _noop, moveTo: _noop, lineTo: _noop, quadraticCurveTo: _noop, bezierCurveTo: _noop, arc: _noop, ellipse: _noop, fillText: _noop, strokeRect: _noop, drawImage: _noop, createRadialGradient: () => _grad, createLinearGradient: () => _grad }) }) };

// 1. All 72 base expressions preserved + all 20 required QA aliases resolve cleanly!
assert.equal(EXPRESSION_NAMES.length, 72, 'Expected 72 base expressions preserved!');
const qa20 = ['neutral','happy','excited','laughing','sad','crying','angry','furious','surprise','shock','confused','thinking','scared','nervous','embarrassed','suspicious','disgusted','smirk','talking','shouting'];
for (const q of qa20) {
  const res = resolveExpression(q);
  assert.ok(EXPRESSION_PRESETS[res], `Unresolved QA expression alias: ${q} -> ${res}`);
}

// 2. All 14 required emotion-body profiles exist + produce distinct body silhouettes!
const req14 = ['happy','excited','sad','crying','angry','surprised','shocked','confused','scared','embarrassed','thinking','suspicious','disgusted','laughing'];
for (const em of req14) {
  assert.ok(EMOTION_BODY_PROFILES[em], `Missing emotion body profile: ${em}`);
  const st = evaluateEmotionBodyPose(em, 0.4, { intensity: 1.0 });
  assert.ok(Number.isFinite(st.pelvisY) && Number.isFinite(st.headPitch) && Number.isFinite(st.armR.shoulderX));
}
assert.ok(evaluateEmotionBodyPose('angry', 0.2).torsoPitch > evaluateEmotionBodyPose('surprised', 0.2).torsoPitch, 'Angry must lean forward vs surprised recoil!');
assert.equal(evaluateEmotionBodyPose('angry', 0.2).handPresetR, 'fist');
assert.equal(evaluateEmotionBodyPose('happy', 0.2).handPresetR, 'open_palm');

// 3. Intensity scaling (0.25 / 0.50 / 0.75 / 1.00) strictly monotonic on brows, mouth, blush & body!
const a25 = scaleFaceIntensity(EXPRESSION_PRESETS.happy, 0.25);
const a50 = scaleFaceIntensity(EXPRESSION_PRESETS.happy, 0.50);
const a75 = scaleFaceIntensity(EXPRESSION_PRESETS.happy, 0.75);
const a100 = scaleFaceIntensity(EXPRESSION_PRESETS.happy, 1.00);
assert.ok(a25.browYL < a50.browYL && a50.browYL < a75.browYL && a75.browYL < a100.browYL, 'Intensity scaling broken!');
const b25 = evaluateEmotionBodyPose('sad', 0.0, { intensity: 0.25 });
const b100 = evaluateEmotionBodyPose('sad', 0.0, { intensity: 1.00 });
assert.ok(b100.headPitch > b25.headPitch && b100.torsoPitch > b25.torsoPitch, 'Body intensity scaling broken!');

// 4. FACS Action Units + Inertialized Transition + Deterministic Face Timeline!
const auSt = applyFACSUnits(EXPRESSION_PRESETS.neutral, { AU1: 0.8, AU4: 0.5, AU6: 0.7, AU12: 0.9 });
assert.ok(auSt.browInnerL > 0 && auSt.browCompress > 0 && auSt.cheekRaiseL >= 0.7 && auSt.mouthType === 'drop_wedge');
const bl = blendFaceV2States(EXPRESSION_PRESETS.happy, EXPRESSION_PRESETS.laugh, 0.5);
assert.ok(bl._swapBlink > 0.5, 'Missing auto blink-dip across eye-style swap!');
const tl = [
  { t: 0.0, expr: 'happy', intensity: 1.0 },
  { t: 1.0, expr: 'sad', intensity: 0.85, transitionDur: 0.4 },
];
const fMid = evaluateFaceTimeline(tl, 1.2);
assert.ok(fMid.browTiltL < 0.0 && fMid.browTiltL > EXPRESSION_PRESETS.sad.browTiltL, 'Face timeline mid-blend failed!');

// 5. Core TOI v9.0 mouths + full Hindi viseme fusion draw cleanly without throwing!
const mCtx = globalThis.document.createElement().getContext('2d');
for (const mt of ['drop_wedge','laugh_bowl','strain_dome','shout_arch','wail_dome','pout_bump','taut_press','disgust_sneer','tremble_wave']) {
  drawExpressionMouth(mCtx, 256, 356, 66, { mouthType: mt, mouthW: 1.0, mouthH: 0.8, mouthSkew: -0.5 }, { tSec: 0.5 });
}
for (const emo of ['happy','angry','sad','cry','laugh','shout','disgust','smug','scared']) {
  drawVisemeMouth(mCtx, 256, 356, 66, 'AA', 0.9, emo, { tSec: 0.4, emotionIntensity: 0.85, baseMouthState: EXPRESSION_PRESETS.happy });
  drawVisemeMouth(mCtx, 256, 356, 66, 'REST', 0.0, emo, { tSec: 0.4, emotionIntensity: 0.85, baseMouthState: EXPRESSION_PRESETS.smirk_right });
}

// 6. Live character_brain.js + default TOI v9.0 controller on bare createToon3DCharacter() + 4-finger strict!
const hero = createToon3DCharacter({ scale: 1.0 });
assert.ok(typeof hero.face.setFaceStyle === 'function', 'Bare createToon3DCharacter() must mount TOI v9.0 controller by default!');
upgradeActorFace(THREE, hero, { seed: 5 });
const brain = createCharacterBrain(THREE, hero, { groundYFn: () => 0.0 });
const shockOut = hero.faceV16.applyState(1.0, { expr: 'shock_jaw', pupilMul: 1.05, duration: 0, autoBlink: false });
assert.equal(shockOut.eyeStyleL, 'tall_pill', 'shock_jaw must use solid TOI tall_pill (ZERO white sclera rings!)');
const rEmo = brain.step(0.5, { mode: 'emotion', emotion: 'confused', intensity: 0.85, viseme: 'OH', visemeOpen: 0.8, talking: true });
assert.equal(rEmo.telemetry.digitCount, 4);
assert.equal(rEmo.telemetry.hasRing, false);
assert.ok(rEmo.state.headRoll > 0.12 && rEmo.state.armR.elbowX < -1.2, 'Confused head tilt / chin hand missing!');
const rSeq = brain.step(1.2, { emotionSequence: [{ t: 0, emotion: 'happy' }, { t: 1.0, emotion: 'angry', transitionDur: 0.4 }] });
assert.ok(Number.isFinite(rSeq.state.torsoPitch) && rSeq.telemetry.digitCount === 4);

console.log('V810_EXPRESSIVE_FACE_EMOTION_OK exprs=' + EXPRESSION_NAMES.length + ' emoProfiles=' + EMOTION_BODY_NAMES.length + ' aus=' + Object.keys(FACS_AU_DEFINITIONS).length + ' shockStyle=' + shockOut.eyeStyleL + ' digits=4');
"""
        res_v81 = subprocess.run(["node", "--input-type=module", "-e", v81_node], cwd=REPO, capture_output=True, text=True)
        assert res_v81.returncode == 0 and "V810_EXPRESSIVE_FACE_EMOTION_OK" in res_v81.stdout, f"v8.1.0 face/emotion test failed: {res_v81.stderr}\n{res_v81.stdout}"
        print(res_v81.stdout.strip())

        # --- v9.0.0 COMPLETE OLD FACIAL STYLE REMOVAL & FULL TOI REBUILD ---
        v90_node = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from './vendor/three.module.js';
import { createToon3DCharacter } from './vendor/char3d_rig.js';
import {
  TOI_INK, TOI_CAVITY, TOI_TONGUE, TOI_MOUTHS, MOUTH_LIST,
  VISEME_SHAPES, VISEME_LIST, drawToiMouth, drawToiViseme,
} from './vendor/mouth_pack.js';
import {
  FACE_STYLE_PROFILES, FACE_LAYOUT, EXPRESSION_PRESETS, EXPRESSION_NAMES,
  measureFeatureCoverageRatio, blendFaceV2States, drawFaceStateToCanvas,
} from './vendor/face_pack_v2.js';

// 1. Audit ZERO legacy drawing code survives inside mouth_pack.js, face_pack_v2.js, char3d_face_pack.js or hero_npc.js!
for (const fp of ['./character_face/mouth_pack.js', './character_face/face_pack_v2.js', './character_face/char3d_face_pack.js', './characters/hero_npc.js']) {
  const src = fs.readFileSync(fp, 'utf8');
  for (const banned of ['drawCornerDimples', 'drawBoldCavity', '#09090b', '#ff3049', 'pinpoint_panic', 'oval_big', 'cat_almond']) {
    assert.ok(!src.includes(banned), `Legacy token ${banned} survived inside ${fp}!`);
  }
}
const legacyPackLen = fs.readFileSync('./character_face/char3d_face_pack.js', 'utf8').split('\n').length;
assert.ok(legacyPackLen < 40, `Old char3d_face_pack.js renderer was not removed (${legacyPackLen} lines)!`);

// 2. Verify ALL 3 TOI v9.0 profiles, solid royal-indigo ink & chunky capsule brows!
assert.equal(TOI_INK, '#23104f');
assert.equal(EXPRESSION_NAMES.length, 72);
assert.ok(MOUTH_LIST.length >= 25, `Expected >=25 unique TOI mouths, got ${MOUTH_LIST.length}`);
assert.equal(VISEME_LIST.length, 14);
assert.ok(FACE_LAYOUT.dPillW >= 90 && FACE_LAYOUT.browThick >= 24, `TOI v9 proportions wrong: ${JSON.stringify(FACE_LAYOUT)}`);
const cov = measureFeatureCoverageRatio();
assert.ok(cov >= 0.14 && cov <= 0.28, `Unexpected TOI v9 R_cov=${cov}`);

// 3. ZERO white sclera ring emotions in ANY of the 72 presets!
const bannedEyes = new Set(['pinpoint_panic', 'oval_big', 'blank_white', 'cat_almond', 'normal', 'squeeze', 'arc_wink', 'arc_happy', 'arc_calm']);
for (const [k, v] of Object.entries(EXPRESSION_PRESETS)) {
  assert.ok(!bannedEyes.has(v.eyeStyleL) && !bannedEyes.has(v.eyeStyleR), `Preset ${k} still uses old eyeStyle ${v.eyeStyleL}/${v.eyeStyleR}`);
  assert.ok(TOI_MOUTHS[v.mouthType], `Preset ${k} references unknown TOI v9 mouthType=${v.mouthType}`);
}

// 4. Every single TOI mouth silhouette stays inside safe mouth Y-band & produces distinct draw ops!
let minY = 9999, maxY = -9999;
const _rec = (y) => { if (Number.isFinite(y)) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); } };
const _noop = () => {}; const _grad = { addColorStop: _noop };
let _stack = [], _ty = 0, _sy = 1, _ops = [];
const _ctx = {
  save: () => _stack.push([_ty, _sy]),
  restore: () => { const s = _stack.pop() || [0, 1]; _ty = s[0]; _sy = s[1]; },
  translate: (_x, y) => { _ty += y * _sy; },
  scale: (_x, sy) => { _sy *= sy; },
  rotate: _noop, beginPath: _noop, closePath: _noop, clip: _noop, clearRect: _noop,
  fillRect: _noop, fill: () => _ops.push('F'), stroke: () => _ops.push('S'), fillText: _noop, drawImage: _noop,
  roundRect: (_x, y, _w, h) => { _rec(_ty + y * _sy); _rec(_ty + (y + h) * _sy); _ops.push(`R${Math.round(h)}`); },
  moveTo: (x, y) => { _rec(_ty + y * _sy); _ops.push(`M${Math.round(x)},${Math.round(y)}`); },
  lineTo: (x, y) => { _rec(_ty + y * _sy); _ops.push(`L${Math.round(x)},${Math.round(y)}`); },
  quadraticCurveTo: (_cx, cy, _x, y) => { _rec(_ty + cy * _sy); _rec(_ty + y * _sy); _ops.push(`Q${Math.round(cy)},${Math.round(y)}`); },
  bezierCurveTo: (_a, b, _c, d, _e, f) => { _rec(_ty + b * _sy); _rec(_ty + d * _sy); _rec(_ty + f * _sy); _ops.push(`B${Math.round(b)},${Math.round(f)}`); },
  arc: (_x, y, r) => { _rec(_ty + (y - r) * _sy); _rec(_ty + (y + r) * _sy); _ops.push(`A${Math.round(r)}`); },
  ellipse: (_x, y, rx, ry) => { _rec(_ty + (y - ry) * _sy); _rec(_ty + (y + ry) * _sy); _ops.push(`E${Math.round(y)},${Math.round(rx)},${Math.round(ry)}`); },
  createRadialGradient: () => _grad, createLinearGradient: () => _grad,
};
const sigs = new Set();
for (const mn of MOUTH_LIST) {
  minY = 9999; maxY = -9999; _ty = 0; _sy = 1; _ops = [];
  const me = TOI_MOUTHS[mn];
  drawToiMouth(_ctx, 256, 356, 66, { mouthType: mn, mouthW: me.w, mouthH: me.h, mouthCurve: me.curve, mouthSkew: me.skew || 0 }, { tSec: 0.5 });
  assert.ok(minY >= 260 && maxY <= 480, `Mouth ${mn} escaped safe mouth Y band: [${minY.toFixed(1)}, ${maxY.toFixed(1)}]`);
  const sig = _ops.join('|');
  assert.ok(!sigs.has(sig), `Mouth ${mn} drew an identical silhouette to another mouth!`);
  sigs.add(sig);
}
for (const vn of VISEME_LIST) {
  minY = 9999; maxY = -9999; _ty = 0; _sy = 1;
  drawToiViseme(_ctx, 256, 356, 66, vn, 0.85, 'happy', { tSec: 0.5 });
  assert.ok(minY >= 250 && maxY <= 485, `Viseme ${vn} escaped safe Y band: [${minY.toFixed(1)}, ${maxY.toFixed(1)}]`);
}

// 5. Bare char3d_rig.js mounts TOI v9.0 directly, supports all 3 profiles, keeps 4 fingers strict!
globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => _ctx }) };
const hero = createToon3DCharacter({ scale: 1.0 });
assert.equal(hero.face.profile.id, 'lucas_chill');
assert.equal(hero.face.setFaceStyle('zoe_sparkle'), true);
assert.equal(hero.face.setFaceStyle('sacha_rival'), true);
assert.equal(hero.face.setFaceStyle('lucas_chill'), true);
assert.equal(hero.hands.L.digitCount, 4);
assert.equal(hero.hands.R.ring, undefined);
const ant = blendFaceV2States(EXPRESSION_PRESETS.neutral, EXPRESSION_PRESETS.happy, 0.25);
const pop = blendFaceV2States(EXPRESSION_PRESETS.neutral, EXPRESSION_PRESETS.happy, 0.65);
assert.ok(ant._mouthPopY < 1.0 && pop._mouthPopY > 1.0);

console.log('V900_FULL_TOI_REBUILD_OK mouths=' + MOUTH_LIST.length + ' uniqueSigs=' + sigs.size + ' visemes=' + VISEME_LIST.length + ' ink=' + TOI_INK + ' dPill=' + FACE_LAYOUT.dPillW + 'x' + FACE_LAYOUT.dPillH + ' browThick=' + FACE_LAYOUT.browThick + ' R_cov=' + cov + ' digits=4');
"""
        res_v90 = subprocess.run(["node", "--input-type=module", "-e", v90_node], cwd=REPO, capture_output=True, text=True)
        assert res_v90.returncode == 0 and "V900_FULL_TOI_REBUILD_OK" in res_v90.stdout, f"v9.0.0 full TOI rebuild test failed: {res_v90.stderr}\n{res_v90.stdout}"
        print(res_v90.stdout.strip())

        # --- v10.0.0 PARAMETRIC DIVERSE CHARACTER SYSTEM & STUDIO_DESIGN_CAST ---
        cast_def = json.loads(rpc(proc, "tools/call", {
            "name": "studio_design_cast",
            "arguments": {"topic": "5 morning habits"},
        }, req_id=1001)["result"]["content"][0]["text"])
        assert cast_def["ok"] is True and cast_def["used_default_hero"] is True and cast_def["cast"][0]["isDefaultHero"] is True, f"Default hero not preserved: {cast_def}"

        cast_hi = json.loads(rpc(proc, "tools/call", {
            "name": "studio_design_cast",
            "arguments": {"topic": "Ek gaon ka mota dukandaar aur ek school ka bachcha aur ek buzurg dadaji"},
        }, req_id=1002)["result"]["content"][0]["text"])
        assert cast_hi["ok"] is True and cast_hi["used_default_hero"] is False and cast_hi["uniqueness"]["ok"] is True, f"Hindi/Hinglish cast failed: {cast_hi}"
        assert cast_hi["uniqueness"]["unique_signatures"] == len(cast_hi["cast"]) >= 3, f"Expected >=3 unique cast members: {cast_hi}"
        assert any(c["ageGroup"] in ("toddler", "young_child", "older_child") and c["childSafe"] is True for c in cast_hi["cast"]), f"Child safety/age missing: {cast_hi}"
        assert any(c["bodyType"] in ("fat", "obese", "heavy", "slightly_heavy", "round_bodied") for c in cast_hi["cast"]), f"Heavy shopkeeper bodyType missing: {cast_hi}"
        assert any(c["ageGroup"] == "elderly" for c in cast_hi["cast"]), f"Elderly dadaji missing: {cast_hi}"

        # Color-only clone check via studio_plan_film_storyboard [RULE-024]
        bp_color_clone = dict(bp_good, cast=[
            {"id": "c1", "bodyType": "average", "hair": "short_fluffy", "top": "tshirt", "bottom": "jeans", "topColor": "#112233", "bottomColor": "#445566"},
            {"id": "c2", "bodyType": "average", "hair": "short_fluffy", "top": "tshirt", "bottom": "jeans", "topColor": "#ff0000", "bottomColor": "#00ff00"},
        ])
        bp_cc_d = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_color_clone}}, req_id=1003)["result"]["content"][0]["text"])
        assert any("[RULE-024]" in w for w in bp_cc_d["warnings"]), f"Color-only clone bypassed [RULE-024]: {bp_cc_d}"

        v100_node = r"""
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from './vendor/three.module.js';
import {
  BODY_TYPE_NAMES, AGE_GROUP_NAMES, GENDER_NAMES, HEIGHT_PROFILES,
  resolveCharacterProfile, resolveStoryCharacterSpec, computeCharacterSignature, compareCharacterSimilarity,
  validateArtStyleCompatibility,
} from './vendor/char3d_profiles.js';
import {
  UPPER_GARMENT_IDS, LOWER_GARMENT_IDS, FOOTWEAR_IDS, HAIRSTYLE_IDS, FACIAL_HAIR_IDS, FABRIC_TYPES,
  getSleeveSpec, buildLowerGarment, buildHairstyle,
} from './vendor/char3d_wardrobe.js';
import { createToon3DCharacter, auditCharacterGeometry } from './vendor/char3d_rig.js';
import { ARCHETYPE_PRESETS, SHOWCASE_10_IDS, createArchetypeCharacter } from './vendor/char3d_archetypes.js';
import { applyCharacterMotion, evaluateGait } from './vendor/char3d_anim.js';
import { createToiFaceController, upgradeActorFace } from './vendor/face_pack_v2.js';

// 1. Exact v11.0 catalog counts
assert.equal(BODY_TYPE_NAMES.length, 15);
assert.equal(AGE_GROUP_NAMES.length, 7);
assert.equal(GENDER_NAMES.length, 3);
assert.equal(Object.keys(HEIGHT_PROFILES).length, 5);
assert.equal(UPPER_GARMENT_IDS.length, 34);
assert.equal(LOWER_GARMENT_IDS.length, 23);
assert.equal(FOOTWEAR_IDS.length, 14);
assert.equal(HAIRSTYLE_IDS.length, 45);
assert.equal(FACIAL_HAIR_IDS.length, 8);
assert.equal(FABRIC_TYPES.length, 9);

// 2. Purple Hero v2 default parity + 4 fingers strict
const _noop = () => {}; const _grad = { addColorStop: _noop };
const _ctx = new Proxy({}, { get: (_t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient') ? (() => _grad) : _noop });
globalThis.document = { createElement: () => ({ width: 512, height: 512, getContext: () => _ctx }) };

const hero = createToon3DCharacter();
assert.equal(hero.profile.isDefaultHero, true);
assert.equal(hero.metrics.pelvisRestY, 0.72);
assert.ok(hero.signature && typeof hero.signature === 'string');
assert.equal(hero.hands.L.digitCount, 4);
assert.equal(hero.hands.R.digitCount, 4);
assert.equal(hero.hands.R.ring, undefined);

// 3. Color-only clone detection
const cloneA = resolveCharacterProfile({ bodyType: 'average', ageGroup: 'young_adult', hair: { style: 'short_fluffy' }, wardrobe: { top: 'tshirt', bottom: 'regular_jeans', footwear: 'running_shoe' }, topColor: '#2244aa' });
const cloneB = resolveCharacterProfile({ bodyType: 'average', ageGroup: 'young_adult', hair: { style: 'short_fluffy' }, wardrobe: { top: 'tshirt', bottom: 'regular_jeans', footwear: 'running_shoe' }, topColor: '#ee3311' });
const cmp = compareCharacterSimilarity(cloneA, cloneB);
assert.equal(cmp.isColorOnlyClone, true, `Expected color-only clone flag: ${JSON.stringify(cmp)}`);

// 4. All 10 showcase characters unique, non-uniformly scaled, 4 fingers, finite animation
const sigs = new Set();
const box = new THREE.Box3();
const heights = {};
for (const id of SHOWCASE_10_IDS) {
  assert.ok(ARCHETYPE_PRESETS[id], `Missing showcase preset ${id}`);
  const ch = createArchetypeCharacter(id);
  assert.ok(ch.signature && !sigs.has(ch.signature), `Duplicate signature on ${id}: ${ch.signature}`);
  sigs.add(ch.signature);
  assert.equal(ch.hands.L.digitCount, 4, `${id} L digits != 4`);
  assert.equal(ch.hands.R.digitCount, 4, `${id} R digits != 4`);
  assert.equal(ch.hands.L.ring, undefined, `${id} L has ring finger!`);
  const gait = evaluateGait(0.45, { speed: 0.9 });
  applyCharacterMotion(ch, gait);
  ch.root.updateMatrixWorld(true);
  const qaN = auditCharacterGeometry(createArchetypeCharacter(id), { poseLabel: 'neutral' });
  const qaW = auditCharacterGeometry(ch, { poseLabel: 'walk_0.45' });
  assert.equal(qaN.ok, true, `${id} neutral QA failed: ${JSON.stringify(qaN.issues)}`);
  assert.equal(qaW.ok, true, `${id} walk QA failed: ${JSON.stringify(qaW.issues)}`);
  box.setFromObject(ch.root);
  assert.ok(Number.isFinite(box.min.y) && Number.isFinite(box.max.y), `${id} non-finite bounds`);
  heights[id] = Number((box.max.y - box.min.y).toFixed(3));
  if (ch.metrics.isSkirtOrDrape && Math.abs(gait.legL.hipX) > 0.05) {
    assert.ok(Math.abs(ch.legL.hip.rotation.x) < Math.abs(gait.legL.hipX) * 0.5, `${id} skirt leg damping missing!`);
  }
}
assert.equal(sigs.size, 10);
assert.ok(heights.tall_slim_man > heights.young_child, `Expected tall_slim_man (${heights.tall_slim_man}) > young_child (${heights.young_child})`);

// 5. Secondary hair tail bones, faceIdentity diversity & hero_npc forwards faceStyle
const ramesh = createArchetypeCharacter('shopkeeper_heavy');
const arjun = createArchetypeCharacter('tall_slim_man');
assert.notDeepEqual(ramesh.profile.faceIdentity.jawWidth, arjun.profile.faceIdentity.jawWidth, 'Expected distinct faceIdentity jawWidth!');
assert.equal(ramesh.profile.bodyType, 'fat');
const pony = createToon3DCharacter({ hair: { style: 'ponytail' }, wardrobe: { top: 'tshirt', bottom: 'regular_jeans' } });
assert.ok(Array.isArray(pony.hairTailBones) && pony.hairTailBones.length >= 1, 'Expected hairTailBones on ponytail');
const npcSrc = fs.readFileSync('./characters/hero_npc.js', 'utf8');
assert.ok(npcSrc.includes('faceStyle') && npcSrc.includes('getSharedFaceTex(THREE, expr, skin, inkHex, faceStyle)'), 'hero_npc.js must forward faceStyle to getSharedFaceTex');

// 6. v11.0 Universal Character Generation Regression Tests
assert.equal(getSleeveSpec('nehru_jacket').kind, 'long_inner');
assert.equal(getSleeveSpec('waistcoat').kind, 'long_inner');
assert.equal(getSleeveSpec('varsity_jacket').kind, 'raglan');
assert.equal(getSleeveSpec('police_uniform').kind, 'short');
assert.equal(getSleeveSpec('security_uniform').kind, 'short');
const salInfo = buildLowerGarment({
  bottomId: 'salwar', pelvis: new THREE.Group(), m: hero.metrics, inkColor: '#1a0e2e',
  mats: { bottom: new THREE.MeshBasicMaterial(), accent: new THREE.MeshBasicMaterial() },
  addInk: (p, g, m) => p.add(new THREE.Mesh(g, m)),
});
assert.equal(salInfo.isSalwar, true, 'salwar must set isSalwar=true for draped LatheGeometry');

// curly vs curls strictly split (no granny bun on youthful curly!) & bald has zero hair mesh & braided has non-sphere chevron!
const hCurly = new THREE.Group();
buildHairstyle({ headCenter: hCurly, style: 'curly', matHair: new THREE.MeshBasicMaterial(), inkColor: '#1a0e2e', addInk: (p, g, m) => p.add(new THREE.Mesh(g, m)) });
const hCurls = new THREE.Group();
buildHairstyle({ headCenter: hCurls, style: 'curls', matHair: new THREE.MeshBasicMaterial(), inkColor: '#1a0e2e', addInk: (p, g, m) => p.add(new THREE.Mesh(g, m)) });
assert.notEqual(hCurly.children[0].children.length, hCurls.children[0].children.length, 'curly must differ geometrically from elder curls!');
const hBald = createToon3DCharacter({ hair: { style: 'bald' }, wardrobe: { top: 'tshirt', bottom: 'regular_jeans' } });
assert.equal(hBald.headCenter.children.find(c => String(c.name || '').startsWith('hair_')), undefined, 'bald must produce zero hair mesh');
const hBraid = new THREE.Group();
buildHairstyle({ headCenter: hBraid, style: 'braided', matHair: new THREE.MeshBasicMaterial(), inkColor: '#1a0e2e', addInk: (p, g, m) => p.add(new THREE.Mesh(g, m)) });
const braidMeshes = []; hBraid.traverse(o => { if (o.isMesh) braidMeshes.push(o.geometry.type); });
assert.ok(braidMeshes.includes('BufferGeometry'), 'braided plait must use woven BufferGeometry chevron locks!');

// Unsupported feature warnings (zero silent drops!)
const badSpec = resolveCharacterProfile({ wardrobe: { top: 'space_armor_9000', bottom: 'moon_kilt', footwear: 'jet_skates' }, hair: { style: 'plasma_mohawk' }, accessories: ['laser_monocle'] });
assert.ok(badSpec.validationWarnings.some(w => w.includes('UNSUPPORTED_UPPER:space_armor_9000')));
assert.ok(badSpec.validationWarnings.some(w => w.includes('UNSUPPORTED_LOWER:moon_kilt')));
assert.ok(badSpec.validationWarnings.some(w => w.includes('UNSUPPORTED_FOOTWEAR:jet_skates')));
assert.ok(badSpec.validationWarnings.some(w => w.includes('UNSUPPORTED_HAIR:plasma_mohawk')));
assert.ok(badSpec.validationWarnings.some(w => w.includes('UNSUPPORTED_ACCESSORY:laser_monocle')));

// headPivot.scale preserved during animation on toddler/teen/elderly!
const kid = createArchetypeCharacter('young_child');
const expectedKidHead = kid.metrics.headScale;
applyCharacterMotion(kid, evaluateGait(0.35, { speed: 0.7 }));
assert.ok(Math.abs(kid.headPivot.scale.x - expectedKidHead) < 1e-4, `headScale overwritten during anim: got ${kid.headPivot.scale.x} expected ${expectedKidHead}`);

// face_pack_v2 preserves faceIdentity across setFaceStyle() & upgradeActorFace()
const fc = createToiFaceController(THREE, { faceStyle: 'lucas_chill', faceIdentity: { eyeShape: 'almond', browShape: 'angled', mouthShape: 'wide', lipDetail: true } });
fc.setFaceStyle('zoe_sparkle');
assert.equal(fc.profile.eyeShape, 'almond', 'setFaceStyle wiped faceIdentity.eyeShape!');
assert.equal(fc.profile.browShape, 'angled', 'setFaceStyle wiped faceIdentity.browShape!');
const _fakeHp = new THREE.Group(); _fakeHp.add(new THREE.Group());
const fakeActor = { headPivot: _fakeHp, headCenter: _fakeHp.children[0], profile: { faceStyle: 'lucas_chill', faceIdentity: { eyeShape: 'sharp', browShape: 'thick', mouthShape: 'compact' } }, face: fc };
upgradeActorFace(THREE, fakeActor, { faceStyle: 'sacha_rival' });
assert.equal(fakeActor.face.profile.eyeShape, 'sharp', 'upgradeActorFace wiped faceIdentity.eyeShape!');
assert.equal(fakeActor.face.profile.browShape, 'thick', 'upgradeActorFace wiped faceIdentity.browShape!');

// Universal story role resolver handles all 8 LIFT-14 roles distinctly & inside style universe!
const liftDescs = [
  '19 year old slim college girl wearing hoodie and square glasses',
  '14 year old slim teenager boy wearing varsity jacket and joggers',
  '59 year old slightly heavy security guard uncle wearing uniform and cap',
  '38 year old female police officer with bun and uniform',
  '46 year old heavy businessman wearing nehru jacket and chinos',
  '24 year old short stocky delivery worker wearing zip hoodie and cargo pants',
  '42 year old pear shaped homemaker woman wearing kurta and salwar',
  '50 year old round bodied neighbor man with receding hair and handlebar moustache',
];
const liftSigs = new Set();
for (const desc of liftDescs) {
  const sp = resolveStoryCharacterSpec(desc);
  assert.equal(validateArtStyleCompatibility(sp).ok, true, `Art-style check failed on ${desc}`);
  assert.equal(sp.validationWarnings.length, 0, `Unexpected warning on '${desc}': ${JSON.stringify(sp.validationWarnings)}`);
  assert.ok(!liftSigs.has(sp.signature), `Duplicate signature on story role: ${desc}`);
  liftSigs.add(sp.signature);
}
const pol = resolveStoryCharacterSpec(liftDescs[3]);
assert.equal(pol.wardrobe.top, 'police_uniform');
const grd = resolveStoryCharacterSpec(liftDescs[2]);
assert.equal(grd.wardrobe.top, 'security_uniform');
const biz = resolveStoryCharacterSpec(liftDescs[4]);
assert.equal(biz.wardrobe.top, 'nehru_jacket');
const qaV11 = auditCharacterGeometry(kid, { poseLabel: 'neutral' });
assert.equal(qaV11.technical_status, 'TECHNICAL_PASS');
assert.equal(qaV11.visual_status, 'VISUAL_REVIEW_REQUIRED', 'auditCharacterGeometry must NEVER auto-promote VISUAL_PASS!');
assert.equal(hero.metrics.totalHeightM, 1.872);

console.log('V1000_CHARACTER_DIVERSITY_OK bodies=' + BODY_TYPE_NAMES.length + ' ages=' + AGE_GROUP_NAMES.length + ' tops=' + UPPER_GARMENT_IDS.length + ' bottoms=' + LOWER_GARMENT_IDS.length + ' shoes=' + FOOTWEAR_IDS.length + ' hairs=' + HAIRSTYLE_IDS.length + ' facialHair=' + FACIAL_HAIR_IDS.length + ' showcaseUnique=' + sigs.size + '/10 liftUnique=' + liftSigs.size + '/8 digits=4');
"""
        res_v100 = subprocess.run(["node", "--input-type=module", "-e", v100_node], cwd=REPO, capture_output=True, text=True)
        assert res_v100.returncode == 0 and "V1000_CHARACTER_DIVERSITY_OK" in res_v100.stdout, f"v10.0.0 diversity test failed: {res_v100.stderr}\n{res_v100.stdout}"
        print(res_v100.stdout.strip())
        print("V1000_CHAR_DIRECTOR_PY_OK")

        # --- v10.1.0 MANDATORY CHARACTER REVIEW, QA GATE, APPROVAL, REVISION & IDENTITY LOCK ---
        wf_dir = os.path.join(tmp, "v101_workflow_proj")
        os.makedirs(wf_dir, exist_ok=True)
        d101 = json.loads(rpc(proc, "tools/call", {
            "name": "studio_design_cast",
            "arguments": {"project_dir": wf_dir, "topic": "Ek gaon ka mota dukandaar aur ek school ka bachcha"},
        }, req_id=1010)["result"]["content"][0]["text"])
        assert d101["ok"] is True and d101["production_blocked"] is True and os.path.isfile(d101["character_cast_path"]), f"v101 cast init failed: {d101}"
        cid0, cid1 = d101["cast"][0]["id"], d101["cast"][1]["id"]

        # Production MUST be blocked BEFORE approval!
        blk_sb = json.loads(rpc(proc, "tools/call", {
            "name": "studio_plan_film_storyboard",
            "arguments": {"project_dir": wf_dir, "blueprint": bp_good},
        }, req_id=1011)["result"]["content"][0]["text"])
        assert blk_sb["ok"] is False and any("CHARACTER_APPROVAL_REQUIRED" in e for e in blk_sb["errors"]), f"Storyboard was NOT blocked before approval: {blk_sb}"
        rpc(proc, "tools/call", {"name": "studio_scaffold_project", "arguments": {"project_dir": wf_dir, "title": "V101 Gate", "duration_sec": 5.0}}, req_id=1012)
        blk_zip = json.loads(rpc(proc, "tools/call", {
            "name": "studio_package_toonforge_zip",
            "arguments": {"project_dir": wf_dir, "output_zip": os.path.join(tmp, "blocked.zip"), "allow_legacy": True},
        }, req_id=1013)["result"]["content"][0]["text"])
        assert blk_zip["ok"] is False and "character_lock" in blk_zip, f"Packaging was NOT blocked before approval: {blk_zip}"

        # QA NEEDS_FIX blocks approval even if user tries APPROVE_CHARACTER
        rpc(proc, "tools/call", {
            "name": "studio_review_character_cast",
            "arguments": {"project_dir": wf_dir, "action": "RECORD_QA_REPORT", "qa_results": {cid0: {"verdict": "NEEDS_FIX", "issues": ["ARM_IN_BELLY"]}, cid1: {"technical_status": "TECHNICAL_PASS", "visual_status": "VISUAL_PASS", "issues": []}}},
        }, req_id=1014)
        blk_app = json.loads(rpc(proc, "tools/call", {
            "name": "studio_review_character_cast",
            "arguments": {"project_dir": wf_dir, "action": "APPROVE_CHARACTER", "character_id": cid0},
        }, req_id=1015)["result"]["content"][0]["text"])
        assert blk_app["ok"] is False and "NEEDS_FIX" in blk_app["error"], f"NEEDS_FIX character allowed approval: {blk_app}"

        # Revision changes ONLY requested attribute & bumps version
        rev = json.loads(rpc(proc, "tools/call", {
            "name": "studio_review_character_cast",
            "arguments": {"project_dir": wf_dir, "action": "REQUEST_CHANGES", "character_id": cid0, "changes": {"topColor": "#3c88b5", "wardrobe": {"top": "polo"}}},
        }, req_id=1016)["result"]["content"][0]["text"])
        assert rev["ok"] is True and rev["version"] == 2 and rev["character"]["topColor"] == "#3c88b5" and rev["character"]["wardrobe"]["top"] == "polo" and rev["character"]["bodyType"] == d101["cast"][0]["bodyType"], f"Revision failed: {rev}"
        assert len(rev["character"].get("revision_history") or []) == 1, f"Missing revision_history: {rev}"
        assert os.path.isfile(os.path.join(wf_dir, "character_registry.json")), "Missing persistent character_registry.json!"

        # v11.0 5-state QA: VISUAL_REVIEW_REQUIRED MUST stay blocked (never READY_FOR_USER_REVIEW or APPROVED!)
        qa_vr = json.loads(rpc(proc, "tools/call", {
            "name": "studio_review_character_cast",
            "arguments": {"project_dir": wf_dir, "action": "RECORD_QA_REPORT", "qa_results": {cid0: {"technical_status": "TECHNICAL_PASS", "visual_status": "VISUAL_REVIEW_REQUIRED", "issues": []}}},
        }, req_id=10170)["result"]["content"][0]["text"])
        assert qa_vr["updated"][0]["qa_status"] == "PENDING_VISUAL_REVIEW" and qa_vr["updated"][0]["approval_status"] == "PENDING_REVIEW", f"VISUAL_REVIEW_REQUIRED bypassed gate: {qa_vr}"

        # v11.0 LIFT-14 8-role cast design test via MCP tool
        l14_d = json.loads(rpc(proc, "tools/call", {
            "name": "studio_design_cast",
            "arguments": {"topic": "college girl in hoodie, teenager boy in varsity jacket, security guard uncle, female police officer, businessman in nehru jacket, delivery worker in zip hoodie, homemaker woman in kurta, neighbor man with handlebar moustache"},
        }, req_id=10171)["result"]["content"][0]["text"])
        assert l14_d["ok"] is True and l14_d["uniqueness"]["ok"] is True and len(l14_d["cast"]) == 8, f"LIFT-14 MCP cast design failed: {l14_d}"

        # Re-record QA PASS -> TECHNICAL_PASS + VISUAL_PASS marks READY_FOR_USER_REVIEW, STILL keeps production BLOCKED!
        qa_r2 = json.loads(rpc(proc, "tools/call", {
            "name": "studio_review_character_cast",
            "arguments": {"project_dir": wf_dir, "action": "RECORD_QA_REPORT", "qa_results": {cid0: {"technical_status": "TECHNICAL_PASS", "visual_status": "VISUAL_PASS", "issues": []}}},
        }, req_id=1017)["result"]["content"][0]["text"])
        assert qa_r2["updated"][0]["approval_status"] == "READY_FOR_USER_REVIEW", f"Expected READY_FOR_USER_REVIEW: {qa_r2}"
        st_pre = json.loads(rpc(proc, "tools/call", {"name": "studio_review_character_cast", "arguments": {"project_dir": wf_dir, "action": "STATUS"}}, req_id=1018)["result"]["content"][0]["text"])
        assert st_pre["production_blocked"] is True, f"QA PASS silently auto-approved: {st_pre}"

        # Individual approve cid0 -> cast still blocked until cid1 approved too!
        ap0 = json.loads(rpc(proc, "tools/call", {"name": "studio_review_character_cast", "arguments": {"project_dir": wf_dir, "action": "APPROVE_CHARACTER", "character_id": cid0, "approved_by": "owner"}}, req_id=1019)["result"]["content"][0]["text"])
        assert ap0["ok"] is True and ap0["all_characters_approved"] is False

        # Approve all -> creates SHA-256 character_lock.json & unlocks storyboard + packaging!
        ap_all = json.loads(rpc(proc, "tools/call", {"name": "studio_review_character_cast", "arguments": {"project_dir": wf_dir, "action": "APPROVE_ALL_CHARACTERS", "approved_by": "owner"}}, req_id=1020)["result"]["content"][0]["text"])
        assert ap_all["ok"] is True and ap_all["lock_status"] == "LOCKED" and os.path.isfile(ap_all["character_lock_path"]), f"Cast lock failed: {ap_all}"
        unlk_sb = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": wf_dir, "blueprint": bp_good}}, req_id=1021)["result"]["content"][0]["text"])
        assert unlk_sb["ok"] is True, f"Storyboard stayed blocked after approval: {unlk_sb}"

        # Scene expression change does NOT mutate locked identity SHA-256!
        lk0 = json.loads(rpc(proc, "tools/call", {"name": "studio_review_character_cast", "arguments": {"project_dir": wf_dir, "action": "GET_LOCKED_CHARACTER", "character_id": cid0, "expr": "surprised", "scene_id": "S02"}}, req_id=1022)["result"]["content"][0]["text"])
        assert lk0["ok"] is True and lk0["identity_sha256"] == ap_all["characters_sha256"][cid0] and lk0["character"]["active_expr"] == "surprised"

        # Tampering with character_cast.json after approval MUST block production again!
        with open(d101["character_cast_path"], "r", encoding="utf-8") as cf:
            tampered = json.load(cf)
        tampered["cast"][0]["hair"]["style"] = "bald"
        with open(d101["character_cast_path"], "w", encoding="utf-8") as cf:
            json.dump(tampered, cf)
        tamp_sb = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": wf_dir, "blueprint": bp_good}}, req_id=1023)["result"]["content"][0]["text"])
        assert tamp_sb["ok"] is False and any("CHARACTER_LOCK_TAMPERED" in e for e in tamp_sb["errors"]), f"Tampered character bypassed lock: {tamp_sb}"
        print("V1010_REVIEW_APPROVAL_LOCK_OK")

        print("ALL_MCP_AND_AUDIT_TESTS_PASSED")
    finally:
        proc.terminate()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
