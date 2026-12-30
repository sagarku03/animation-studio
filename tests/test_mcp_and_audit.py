#!/usr/bin/env python3
"""End-to-end tests for Animation Studio MCP server & scene auditor."""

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
            "studio_audit_scene",
            "studio_package_toonforge_zip",
        }, f"Unexpected tools: {names}"

        # 1. Scaffold project
        proj = os.path.join(tmp, "demo_reel")
        res = rpc(proc, "tools/call", {
            "name": "studio_scaffold_project",
            "arguments": {"project_dir": proj, "title": "Test Reel", "duration_sec": 5.0},
        }, req_id=3)
        data = json.loads(res["result"]["content"][0]["text"])
        assert data["threejs_bundled"], "Expected vendor/three.module.js in scaffold"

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

        # 3. Audit good scaffold
        audit_ok = rpc(proc, "tools/call", {
            "name": "studio_audit_scene",
            "arguments": {"project_dir": proj},
        }, req_id=5)
        audit_data = json.loads(audit_ok["result"]["content"][0]["text"])
        assert audit_data["ok"] is True, f"Audit failed unexpectedly: {audit_data}"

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
        shutil.copytree(proj, tread_dir)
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

        # Cast diversity check ([RULE-024]): duplicate signatures warn
        bp_dup_cast = dict(bp_good, cast=[
            {"id": "c1", "hair": "short", "outfit": "jacket", "top": "#e07a4f", "bot": "#223344"},
            {"id": "c2", "hair": "short", "outfit": "jacket", "top": "#e07a4f", "bot": "#223344"},
        ])
        bp_dup_d = json.loads(rpc(proc, "tools/call", {"name": "studio_plan_film_storyboard", "arguments": {"project_dir": hyb_dir, "blueprint": bp_dup_cast}}, req_id=165)["result"]["content"][0]["text"])
        assert any("[RULE-024]" in w for w in bp_dup_d["warnings"]), f"Expected [RULE-024] duplicate cast warning: {bp_dup_d}"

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

        # 4f3. Audit catches [RULE-012]..[RULE-018]
        r12_dir = os.path.join(tmp, "r12_reel")
        shutil.copytree(proj, r12_dir)
        with open(os.path.join(r12_dir, "index.html"), "r", encoding="utf-8") as f:
            ih = f.read().replace('content="5.0"', 'content="30.0"')
        with open(os.path.join(r12_dir, "index.html"), "w", encoding="utf-8") as f:
            f.write(ih)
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

        print("ALL_MCP_AND_AUDIT_TESTS_PASSED")
    finally:
        proc.terminate()
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
