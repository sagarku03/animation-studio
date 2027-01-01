/**
 * Unified 5-Stage Procedural Animation Middleware Pipeline (`vendor/anim_pipeline.js`)
 * ------------------------------------------------------------------------------------
 * Directly implements the industry execution order (Unreal Post-Process AnimGraph /
 * Unity RigBuilder, v6.12.0) so EVERY future video automatically evaluates ALL
 * character motion, foot roll, balance, hands/fingers, secondary physics, and
 * facial micro-life in strict zero-fight dependency order!
 *
 *   Stage 1 (priority 10): Base FK Pose / Inertialization / Layered Masks
 *   Stage 2 (priority 20): Terrain Foot IK + Reverse Foot Roll + CoM Balance Recovery
 *   Stage 3 (priority 30): Pro Hand & Finger Kinematics (Feix grasp, cascade, drag, twist)
 *   Stage 4 (priority 40): Secondary Physics & Residual PD Hit Reactions
 *   Stage 5 (priority 50): Post-Process Acting (Spine Twist, Clavicle Lift, Muscle Bulge,
 *                          Look-At Lead, Micro-Saccades, Coupled Blink, Pupil, JALI, Asymmetry)
 */

import {
  evaluateOrganicMicroLayer,
  computeMomentumLean,
  applySpineTwistChain,
  applyClavicleLift,
  applyLookAtLead,
  solveTerrainFootIK,
} from './natural_motion_v2.js';
import { evaluateProHandPipeline } from './hand_kinematics_pro.js';
import {
  applyReverseFootRoll,
  computeBalanceRecovery,
  evaluateResidualHitReaction,
  applyCorrectiveMuscleBulge,
} from './biomechanics_pro.js';
import {
  sampleMicroSaccades,
  evaluateCoupledBlinkAndNod,
  computePupilDilation,
  evaluateJaliJawLip,
  applyFacialAsymmetry,
} from './face_micro_life.js';
import { applyRootVelocityCoupling } from './human_smooth_core.js';
import { resolveSituationProfile, applySituationToPipelineContext } from './situation_director.js';

export function createAnimationPipeline() {
  const modules = [];
  const middleware = [];

  const api = {
    use(mod) {
      if (!mod || typeof mod.evaluate !== 'function') return api;
      modules.push({ enabled: true, priority: 100, ...mod });
      modules.sort((a, b) => a.priority - b.priority);
      return api;
    },
    addMiddleware(fn) {
      if (typeof fn === 'function') middleware.push(fn);
      return api;
    },
    listStages() {
      return modules.map((m) => ({ name: m.name, priority: m.priority, enabled: m.enabled }));
    },
    evaluate(THREE, actor, tSec, ctx = {}) {
      const state = {
        THREE,
        actor,
        tSec,
        ctx,
        report: {},
      };
      const runModules = () => {
        for (const m of modules) {
          if (m.enabled !== false) m.evaluate(state);
        }
      };
      let idx = 0;
      const next = () => {
        if (idx < middleware.length) middleware[idx++](state, next);
        else runModules();
      };
      next();
      return state.report;
    },
  };
  return api;
}

/**
 * Default Studio-Wide 5-Stage Character Pipeline (auto-runs inside `char3d_anim.js` & `smooth_motion.js`!).
 */
export function buildDefaultStudioPipeline() {
  const pipe = createAnimationPipeline();

  // Stage 1 (priority 10): Situation-Based Auto-Director (tunes ALL mood/action parameters globally!)
  pipe.use({
    name: 'stage1_situation_director',
    priority: 10,
    evaluate({ ctx, report }) {
      const raw = ctx.poseState || {};
      const sit = resolveSituationProfile(raw);
      ctx.effectiveState = applySituationToPipelineContext(raw, sit);
      report.situation = sit;
    },
  });

  // Stage 2 (priority 20): Grounding, Terrain IK, Reverse Foot Roll & CoM Balance Recovery
  pipe.use({
    name: 'stage2_ik_footroll_balance',
    priority: 20,
    evaluate({ THREE, actor, tSec, ctx, report }) {
      const st = ctx.effectiveState || ctx.poseState || {};
      if (st.groundYFn || st.terrainRaycaster) {
        report.footIK = solveTerrainFootIK(THREE, actor, st.groundYFn || st.terrainRaycaster, st, { meshes: st.groundMeshes || [] });
      }
      if (st.legL?.ankleX !== undefined) report.footRollL = applyReverseFootRoll(actor.legL, st.legL.ankleX, st.legL.ankleZ ?? (actor.legL?.ankle?.rotation?.z || 0));
      if (st.legR?.ankleX !== undefined) report.footRollR = applyReverseFootRoll(actor.legR, st.legR.ankleX, st.legR.ankleZ ?? (actor.legR?.ankle?.rotation?.z || 0));
      if (typeof st.evalPosFn === 'function') {
        report.momentumLean = computeMomentumLean(st.evalPosFn, tSec, { headingYaw: actor.root?.rotation?.y });
        report.balance = computeBalanceRecovery(st.evalPosFn, tSec);
        // v6.13.0 Centroidal Root-Velocity Coupling (feeds torso + VOR head levelness!)
        const coupled = applyRootVelocityCoupling({ torsoPitch: actor.torsoGrp?.rotation?.x || 0, torsoRoll: actor.torsoGrp?.rotation?.z || 0, headPitch: actor.headPivot?.rotation?.x || 0, headRoll: actor.headPivot?.rotation?.z || 0 }, st.evalPosFn, tSec, { headingYaw: actor.root?.rotation?.y });
        if (actor.torsoGrp?.rotation) {
          actor.torsoGrp.rotation.x = coupled.torsoPitch + report.balance.torsoLeanX * 0.40;
          actor.torsoGrp.rotation.z = coupled.torsoRoll + report.balance.torsoLeanZ * 0.40;
        }
        if (actor.headPivot?.rotation) {
          actor.headPivot.rotation.x = coupled.headPitch;
          actor.headPivot.rotation.z = coupled.headRoll;
        }
      }
    },
  });

  // Stage 3 (priority 30): Pro 4-Finger Hand & Wrist/Forearm Kinematics (Feix, Cascade, Twist, Drag, Cupping, Per-Joint Overrides, FABRIK)
  pipe.use({
    name: 'stage3_pro_hands',
    priority: 30,
    evaluate({ THREE, actor, tSec, ctx, report }) {
      const st = ctx.effectiveState || ctx.poseState || {};
      if (st.skipAutoHands || !actor?.hands) return;
      const preset = st.handPreset || st.beatId || null;
      const common = {
        THREE,
        prevPresetName: st.prevHandPreset || null,
        switchT: st.handSwitchT ?? 0,
        tremor: st.handTremor || 0,
        drumAmt: st.drumAmt || 0,
        graspProp: st.graspProp || null,
        force: st.gripForce || 0,
        perFinger: st.perFinger || null,
      };
      report.handL = evaluateProHandPipeline(actor.hands.L, actor.armL, tSec, {
        ...common,
        presetName: st.handPresetL ?? preset,
        palmYaw: st.palmYawL ?? st.palmYaw,
        fingerJointOverrides: st.fingerJointOverridesL || st.fingerJointOverrides || null,
        fingerTargets: st.fingerTargetsL || null,
        isLeft: true,
        seed: 11,
      });
      report.handR = evaluateProHandPipeline(actor.hands.R, actor.armR, tSec, {
        ...common,
        presetName: st.handPresetR ?? preset,
        palmYaw: st.palmYawR ?? st.palmYaw,
        fingerJointOverrides: st.fingerJointOverridesR || st.fingerJointOverrides || null,
        fingerTargets: st.fingerTargetsR || null,
        isLeft: false,
        seed: 29,
      });
    },
  });

  // Stage 4 (priority 40): Secondary Physics & Residual PD Hit Reactions
  pipe.use({
    name: 'stage4_secondary_residual',
    priority: 40,
    evaluate({ actor, tSec, ctx, report }) {
      const st = ctx.effectiveState || ctx.poseState || {};
      if (st.hitEvent) {
        const rx = evaluateResidualHitReaction(tSec, st.hitEvent);
        report.residualHit = rx;
        if (rx.active && actor.torsoGrp?.rotation) {
          actor.torsoGrp.rotation.x += rx.torsoPitch;
          actor.torsoGrp.rotation.z += rx.torsoRoll;
          if (actor.headPivot?.rotation) actor.headPivot.rotation.x += rx.headPitch;
          if (actor.armL?.shoulder?.rotation) actor.armL.shoulder.rotation.z += rx.armFlail;
          if (actor.armR?.shoulder?.rotation) actor.armR.shoulder.rotation.z -= rx.armFlail;
        }
      }
      if (Array.isArray(st.secondaryChains)) {
        const actorVel = Array.isArray(st.actorVel) || (st.actorVel && typeof st.actorVel === 'object') ? st.actorVel : null;
        for (const ch of st.secondaryChains) {
          if (ch && typeof ch.update === 'function') ch.update(tSec, actorVel);
        }
      }
    },
  });

  // Stage 5 (priority 50): Post-Process Acting & Facial Micro-Life
  pipe.use({
    name: 'stage5_post_acting_micro_face',
    priority: 50,
    evaluate({ actor, tSec, ctx, report }) {
      const st = ctx.effectiveState || ctx.poseState || {};
      const micro = evaluateOrganicMicroLayer(tSec, st.seed ?? 1, st.mood ?? 'calm');
      report.micro = micro;
      const spineGain = st.spineTwistGain ?? 1.0;
      // v7.1.0 FIX: Allow full situation posture range (+-0.24 pitch / +-0.12 roll) so urgent_sprint/sad_slump/stealth_sneak aren't clipped!
      const useSitPosture = st.applySituationPosture !== false && (Boolean(st.situation) || Boolean(st.applySituationPosture));
      const pPosture = useSitPosture ? Math.max(-0.24, Math.min(0.24, st.situationPosturePitch || 0)) : 0;
      const rPosture = useSitPosture ? Math.max(-0.12, Math.min(0.12, st.situationPostureRoll || 0)) : 0;
      const effPitch = (st.spineTwistPitch || 0) * spineGain + pPosture;
      const effRoll = (st.spineTwistRoll || 0) * spineGain + rPosture;
      if (st.spineTwistYaw || effPitch || effRoll) {
        report.spineTwist = applySpineTwistChain(actor, {
          targetYaw: (st.spineTwistYaw || 0) * spineGain,
          targetPitch: effPitch,
          targetRoll: effRoll,
          additive: true,
        });
      }
      const bPhase = st.breathPhase ?? Math.min(1, Math.max(0, micro.breath * (st.breathDepth ?? 1.0)));
      report.clavicle = applyClavicleLift(actor, { breathPhase: bPhase, armGain: st.clavicleGain ?? 0.056 });
      report.muscleBulge = applyCorrectiveMuscleBulge(actor);

      if (st.lookTarget) {
        report.look = applyLookAtLead(actor, st.lookTarget, tSec, {
          actorPos: st.evalPosFn,
          actorYaw: actor.root?.rotation?.y || 0,
          blendWeight: st.lookWeight ?? 0.85,
          additive: true,
        });
      }
      const arousal = st.arousal ?? (st.mood === 'panic' ? 0.92 : (st.mood === 'excited' ? 0.65 : 0.25));
      const saccRaw = sampleMicroSaccades(tSec, arousal, st.seed ?? 1);
      const saccGain = st.saccadeGain ?? 1.0;
      const saccade = { ...saccRaw, dx: saccRaw.dx * saccGain, dy: saccRaw.dy * saccGain };
      const blinkInfo = evaluateCoupledBlinkAndNod(tSec, { gazeShiftTimes: st.gazeShiftTimes || [], arousal, seed: st.seed ?? 1 });
      const pupilRaw = computePupilDilation(tSec, { arousal, ambientLight: st.ambientLight ?? 0.55, seed: st.seed ?? 1 });
      const pupilScale = Math.max(0.55, Math.min(1.55, pupilRaw + (st.pupilBias ?? 0)));
      const jaliRaw = evaluateJaliJawLip(st.viseme || 'X', (st.visemeOpen ?? st.visemeWeight ?? 0) * (st.jaliEnergy ?? 1.0), st.expr || 'neutral', tSec);
      const asym = applyFacialAsymmetry({ brow: 1.0, smile: 1.0 }, st.seed ?? 1, tSec, st.asymmetryFactor ?? 0.08);

      report.faceMicro = { saccade, blinkInfo, pupilScale, jali: jaliRaw, asym, blinkRate: st.blinkRate ?? 17 };
      if (actor.headPivot?.rotation && blinkInfo.headDipPitch > 0) {
        actor.headPivot.rotation.x += blinkInfo.headDipPitch;
      }
    },
  });

  return pipe;
}

export const DEFAULT_STUDIO_PIPELINE = buildDefaultStudioPipeline();

/**
 * Convenience single-call entrypoint running the full 5-stage ordered pipeline!
 */
export function evaluateActorPipeline(THREE, actor, tSec, poseState = {}) {
  return DEFAULT_STUDIO_PIPELINE.evaluate(THREE, actor, tSec, { poseState });
}
