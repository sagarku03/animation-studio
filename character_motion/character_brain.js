/**
 * Unified Character Motion Brain (`vendor/character_brain.js` v8.0.0)
 * -------------------------------------------------------------------
 * Single central coordinator uniting ALL 8 upgraded controllers WITHOUT duplicating any math:
 *   1. motion             -> `evaluateGait`, `createMotionMatcher`, `sampleActionSequence`
 *   2. balance            -> `computeBalanceRecovery`, `computeSupportPolygon`
 *   3. handInteraction    -> `planContactAwareGrasp4`, `resolveHandObjectCollision` (4-finger STRICT!)
 *   4. objectManipulation -> `evaluateObjectInteractionLifecycle`, `evaluatePickupLift`, `evaluateTwoHandHold`
 *   5. contact            -> `applyTwoPassFootLock` (Y + XZ pin), `createCombatBodyVolumes`, `sweptSegmentSphereHit`
 *   6. combat             -> `evaluateCombatExchange`, `planCombatStrikePose`, `computeCombatImpulse`
 *   7. physics            -> `evaluateActiveRagdollBlend`, `evaluateRigidBodyTrajectory`, `resolveBodyCollisionImpulse`
 *   8. acting             -> `applyCharacterMotion` (runs full 5-stage `anim_pipeline.js` + `situation_director.js`)
 *
 * Strictly preserves intentional 4-finger design (`thumb`, `index`, `middle`, `pinky` — NO ring finger!).
 */

import { applyCharacterMotion, evaluateGait, POSE_LIBRARY } from './char3d_anim.js';
import { applyTwoPassFootLock, createMotionMatcher, blendCharacterStates } from './char3d_mocap.js';
import { computeSupportPolygon, computeBalanceRecovery, evaluateActiveRagdollBlend, evaluateRigidBodyTrajectory, resolveBodyCollisionImpulse } from './biomechanics_pro.js';
import { planContactAwareGrasp4, resolveHandObjectCollision } from './hand_kinematics_pro.js';
import { evaluateObjectInteractionLifecycle, evaluatePickupLift, evaluateTwoHandHold } from './char3d_interact.js';
import { createCombatBodyVolumes, sweptSegmentSphereHit, planCombatStrikePose, computeCombatImpulse, evaluateCombatExchange, computeRigEffectors } from './char3d_events.js';
import { sampleActionSequence, createActionSequencer } from './action_sequencer.js';
import { evaluateEmotionBodyPose, evaluateEmotionSequence } from './situation_director.js';

export function createCharacterBrain(THREE, actor, opts = {}) {
  const worldObjects = new Map();
  const mocapLibrary = Array.isArray(opts.mocapClips) ? opts.mocapClips : [];
  const matcher = createMotionMatcher(mocapLibrary);
  const groundYFn = typeof opts.groundYFn === 'function' ? opts.groundYFn : () => (opts.groundY ?? 0);
  const massKg = Math.max(20, Number(opts.massKg ?? 65));
  let lastTelemetry = null;

  const brain = {
    actor,
    digitCount: 4,
    controllers: {
      motion: { matcher, evaluateGait, sampleActionSequence, createActionSequencer },
      balance: { computeSupportPolygon, computeBalanceRecovery },
      handInteraction: { planContactAwareGrasp4, resolveHandObjectCollision },
      objectManipulation: { evaluateObjectInteractionLifecycle, evaluatePickupLift, evaluateTwoHandHold },
      contact: { applyTwoPassFootLock, createCombatBodyVolumes, sweptSegmentSphereHit },
      combat: { evaluateCombatExchange, planCombatStrikePose, computeCombatImpulse },
      physics: { evaluateActiveRagdollBlend, evaluateRigidBodyTrajectory, resolveBodyCollisionImpulse },
      acting: { applyCharacterMotion, evaluateEmotionBodyPose, evaluateEmotionSequence },
    },

    registerObject(spec = {}) {
      const id = String(spec.id || `obj_${worldObjects.size + 1}`);
      worldObjects.set(id, { ...spec, id });
      return worldObjects.get(id);
    },

    /**
     * Step this actor deterministically at `tSec` given a high-level intent:
     *   - `{ mode: 'locomotion', pos, yaw, dist, speed, isRun, turnBankRad }`
     *   - `{ mode: 'interact', objectId, propSpec, u, twoHanded, isLeft }`
     *   - `{ mode: 'sequence', sequence, loop, inertialize, jointBreak }`
     *   - `{ mode: 'state', state, pos, yaw }`
     */
    step(tSec, intent = {}) {
      const pos = intent.pos || [actor?.root?.position?.x || 0, actor?.root?.position?.y || 0, actor?.root?.position?.z || 0];
      const yaw = intent.yaw ?? (actor?.root?.rotation?.y || 0);
      let st;
      let interaction = null;
      let activeHit = intent.hitEvent || null;
      let ragdoll = null;

      if (intent.mode === 'interact') {
        const spec = intent.propSpec || worldObjects.get(intent.objectId) || {};
        interaction = evaluateObjectInteractionLifecycle(intent.u ?? 0.5, spec, {
          twoHanded: intent.twoHanded,
          isLeft: intent.isLeft,
          charScale: actor?.root?.scale?.y ?? 1.0,
        });
        st = { ...interaction.state, tSec };
      } else if (intent.mode === 'sequence' && intent.sequence) {
        st = sampleActionSequence(tSec, intent.sequence, {
          loop: intent.loop,
          inertialize: intent.inertialize !== false,
          jointBreak: Boolean(intent.jointBreak),
        });
      } else if (intent.mode === 'emotion' || intent.emotionSequence) {
        st = Array.isArray(intent.emotionSequence)
          ? evaluateEmotionSequence(intent.emotionSequence, tSec, {
              intensity: intent.intensity,
              viseme: intent.viseme,
              visemeOpen: intent.visemeOpen,
              talking: intent.talking,
            })
          : evaluateEmotionBodyPose(intent.emotion || intent.expr || 'neutral', tSec, {
              intensity: intent.intensity ?? 1.0,
              prevEmotion: intent.prevEmotion,
              prevIntensity: intent.prevIntensity,
              transitionU: intent.transitionU,
              viseme: intent.viseme,
              visemeOpen: intent.visemeOpen,
              talking: intent.talking,
              gazeX: intent.gazeX,
              gazeY: intent.gazeY,
            });
        if (intent.au) st.au = intent.au;
      } else if (intent.mode === 'locomotion') {
        const g = evaluateGait(tSec, {
          dist: intent.dist,
          speed: intent.speed ?? 0.85,
          isRun: intent.isRun ?? intent.run,
          turnBankRad: intent.turnBankRad ?? 0,
        });
        st = {
          ...g,
          tSec,
          expr: intent.expr || 'neutral',
          handPresetL: intent.isRun ? 'fist' : 'relax',
          handPresetR: intent.isRun ? 'fist' : 'relax',
          footContactL: g.legL.hipX >= g.legR.hipX,
          footContactR: g.legR.hipX > g.legL.hipX,
        };
      } else {
        st = { ...(intent.state || POSE_LIBRARY.idle), tSec };
      }

      // Layer active ragdoll physics reaction when struck!
      if (activeHit && tSec >= (activeHit.t ?? Infinity)) {
        ragdoll = evaluateActiveRagdollBlend(tSec, activeHit, { massKg, allowKnockdown: intent.allowKnockdown });
        if (ragdoll.active) {
          st = {
            ...st,
            pelvisY: Math.max(0.24, (st.pelvisY ?? 0.72) - ragdoll.pelvisDrop),
            torsoPitch: (st.torsoPitch || 0) + ragdoll.torsoPitch,
            torsoRoll: (st.torsoRoll || 0) + ragdoll.torsoRoll,
            headPitch: (st.headPitch || 0) + ragdoll.headPitch,
            expr: activeHit.blocked ? 'teeth' : 'shock',
          };
        }
      }

      if (actor?.root) {
        const off = ragdoll?.offsetXZ || [0, 0];
        actor.root.position.set(pos[0] + off[0], pos[1] || 0, pos[2] + off[1]);
        actor.root.rotation.y = yaw;
      }

      applyCharacterMotion(actor, { ...st, THREE, groundYFn: intent.applyTerrainIK ? groundYFn : undefined });
      const footLock = intent.groundFootLock !== false && !ragdoll?.knockingDown && !(st.footContactL === false && st.footContactR === false)
        ? applyTwoPassFootLock(THREE, actor, st, {
            groundYFn,
            pinXZ: Boolean(intent.pinXZ),
            stanceAnchorL: intent.stanceAnchorL,
            stanceAnchorR: intent.stanceAnchorR,
          })
        : null;
      // Floor-clamp lowest shoe sole/ankle/knee on knockdown so legs NEVER sink below ground plane!
      if (actor?.root && (ragdoll?.knockingDown || (st.footContactL === false && st.footContactR === false))) {
        actor.root.updateMatrixWorld(true);
        let minY = Infinity;
        for (const fNode of [actor.shoeL, actor.shoeR, actor.legL?.ankle, actor.legR?.ankle, actor.legL?.knee, actor.legR?.knee, actor.footL, actor.footR]) {
          if (fNode?.getWorldPosition) {
            const p = new THREE.Vector3();
            fNode.getWorldPosition(p);
            const gY = groundYFn(p.x, p.z) ?? 0;
            if (p.y - gY < minY) minY = p.y - gY;
          }
        }
        if (Number.isFinite(minY) && minY < 0.04) {
          actor.root.position.y += (0.04 - minY);
        }
      }

      // Support polygon & balance telemetry from real live effectors!
      const effs = computeRigEffectors(st, [pos[0], pos[1] || 0, pos[2]], yaw, actor?.root?.scale?.y ?? 1.0);
      const balance = computeBalanceRecovery(intent.evalPosFn || (() => pos), tSec);
      const support = computeSupportPolygon(effs.footL, effs.footR, {
        contactL: st.footContactL !== false,
        contactR: st.footContactR !== false,
        comXZ: [effs.pelvis[0], effs.pelvis[2]],
        capturePointXZ: [effs.pelvis[0] + balance.capturePoint[0], effs.pelvis[2] + balance.capturePoint[1]],
      });

      const matchRes = matcher.entryCount > 0
        ? matcher.query({ velX: intent.velX || 0, velZ: intent.velZ || (intent.speed || 0), contactL: st.footContactL, contactR: st.footContactR, tag: intent.matchTag || '' })
        : null;

      lastTelemetry = {
        tSec,
        digitCount: actor?.hands?.L?.digitCount ?? 4,
        hasRing: Boolean(actor?.hands?.L?.ring || actor?.hands?.R?.ring),
        mode: intent.mode || 'state',
        footLock,
        support,
        balance,
        interaction: interaction ? { phase: interaction.phase, attached: interaction.attached, contactErrorM: interaction.contactErrorM, gripStable: interaction.gripStable, uprightOk: interaction.uprightOk } : null,
        ragdoll: ragdoll ? { active: ragdoll.active, ragdollWeight: ragdoll.ragdollWeight, kpScale: ragdoll.kpScale } : null,
        motionMatch: matchRes,
      };
      return { state: st, interaction, ragdoll, footLock, support, balance, telemetry: lastTelemetry };
    },

    /**
     * Coordinate a full contact-driven combat exchange between `this` brain (attacker)
     * and `opponentBrain` (defender) — hit reactions fire strictly on swept collision!
     */
    evaluateCombatPair(opponentBrain, tSec, spec = {}) {
      const ex = evaluateCombatExchange(tSec, {
        ...spec,
        charScale: actor?.root?.scale?.y ?? 1.0,
      });
      const rA = brain.step(tSec, { mode: 'state', pos: ex.attacker.pos, yaw: ex.attacker.yaw, state: ex.attacker.state, groundFootLock: spec.groundFootLock !== false });
      const rB = opponentBrain.step(tSec, { mode: 'state', pos: ex.defender.pos, yaw: ex.defender.yaw, state: ex.defender.state, groundFootLock: spec.groundFootLock !== false });
      return { exchange: ex, attacker: rA, defender: rB };
    },

    getTelemetry() {
      return lastTelemetry;
    },
  };
  return brain;
}
