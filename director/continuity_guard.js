/**
 * Script Supervisor Continuity Guard & Causal DAG Validator (`director/continuity_guard.js` v7.0.0)
 * -------------------------------------------------------------------------------------------------
 * Prevents effects preceding causes (premature rain!), vanishing/duplicating props (20 umbrellas -> 18),
 * and unexplained cross-cut teleports (`director_formula.md` #94, #153-#156, #166, #168).
 */

import { validateWeatherTimeline } from './fx_fsm.js';

/**
 * Validate a causal DAG: `{ nodes: [{ id, t, label? }], edges: [{ from, to, minLagSec=0, label? }] }`.
 * Checks: missing endpoints, cycles (Kahn topological sort), and `cause.t + minLagSec <= effect.t`.
 */
export function validateCausalDAG(dag) {
  const errors = [];
  const cycles = [];
  const violations = [];
  if (!dag || typeof dag !== 'object') {
    return { ok: false, order: [], errors: ['Causal DAG must be an object.'], cycles, violations };
  }

  const nodes = Array.isArray(dag.nodes) ? dag.nodes : [];
  const edges = Array.isArray(dag.edges) ? dag.edges : [];
  const nodeMap = new Map();

  for (const n of nodes) {
    if (!n || !n.id) {
      errors.push('Every causal DAG node must define a string id.');
      continue;
    }
    const nid = String(n.id);
    if (nodeMap.has(nid)) {
      errors.push(`Duplicate causal DAG node id '${nid}'.`);
      continue;
    }
    if (typeof n.t === 'boolean' || n.t === '' || !Number.isFinite(Number(n.t))) {
      errors.push(`Causal DAG node '${nid}' missing finite timestamp 't'.`);
      continue;
    }
    nodeMap.set(nid, { id: nid, t: Number(n.t), label: n.label || '' });
  }

  const inDeg = new Map();
  const adj = new Map();
  for (const id of nodeMap.keys()) {
    inDeg.set(id, 0);
    adj.set(id, []);
  }

  for (const e of edges) {
    const from = String(e?.from || '');
    const to = String(e?.to || '');
    const rawLag = e?.minLagSec ?? e?.min_lag_sec ?? 0;
    const minLagSec = typeof rawLag === 'boolean' || rawLag === '' ? NaN : Number(rawLag);
    if (!Number.isFinite(minLagSec) || minLagSec < 0) {
      errors.push(`Causal DAG edge '${from}' -> '${to}' has invalid minLagSec (${rawLag}); must be finite >= 0.`);
      continue;
    }
    if (!nodeMap.has(from) || !nodeMap.has(to)) {
      errors.push(`Causal DAG edge '${from}' -> '${to}' references missing node.`);
      continue;
    }
    if (from === to) {
      cycles.push(from);
      errors.push(`Causal DAG self-cycle on '${from}'.`);
      continue;
    }
    adj.get(from).push(to);
    inDeg.set(to, (inDeg.get(to) || 0) + 1);

    const cause = nodeMap.get(from);
    const effect = nodeMap.get(to);
    if (cause.t + minLagSec > effect.t + 1e-6) {
      const msg = `CAUSAL_ORDER_VIOLATION: '${from}' (t=${cause.t}s + lag=${minLagSec}s) occurs after effect '${to}' (t=${effect.t}s).`;
      violations.push(msg);
      errors.push(msg);
    }
  }

  // Kahn topological sort
  const q = [];
  for (const [id, deg] of inDeg.entries()) {
    if (deg === 0) q.push(id);
  }
  const order = [];
  while (q.length > 0) {
    const cur = q.shift();
    order.push(cur);
    for (const nxt of adj.get(cur) || []) {
      const nd = inDeg.get(nxt) - 1;
      inDeg.set(nxt, nd);
      if (nd === 0) q.push(nxt);
    }
  }

  if (order.length < nodeMap.size) {
    for (const [id, deg] of inDeg.entries()) {
      if (deg > 0) cycles.push(id);
    }
    errors.push(`CAUSAL_DAG_CYCLE involving nodes: ${cycles.join(', ')}.`);
  }

  return { ok: errors.length === 0, order, errors, cycles, violations };
}

/**
 * Conservation check: e.g., 20 umbrellas stay 20 unless explicit timestamped `delta` events explain changes.
 * `inventories`: `[{ id, initialCount, events?: [{ t, delta, reason }] }]`
 * `frameCounts`: `{ [id]: count }` (evaluated at `atSec`).
 */
export function checkObjectCounts(inventories = [], frameCounts = {}, atSec = Infinity, opts = {}) {
  const mismatches = [];
  const t = Number.isFinite(Number(atSec)) ? Number(atSec) : Infinity;
  for (const inv of inventories || []) {
    if (!inv || !inv.id) continue;
    let expected = Number(inv.initialCount ?? inv.initial_count ?? 0);
    for (const ev of inv.events || []) {
      const delta = Number(ev.delta || 0);
      if (delta !== 0 && !String(ev.reason || '').trim()) {
        mismatches.push({ id: inv.id, expected, actual: frameCounts[inv.id] ?? null, reason: 'MISSING_DELTA_REASON' });
      }
      if (Number(ev.t ?? 0) <= t) {
        expected += delta;
      }
    }
    if (expected < 0) {
      mismatches.push({ id: inv.id, expected, actual: frameCounts[inv.id] ?? null, reason: 'NEGATIVE_EXPECTED_COUNT' });
      continue;
    }
    if (inv.id in frameCounts) {
      const actual = Number(frameCounts[inv.id]);
      if (!Number.isFinite(actual) || actual !== expected) {
        mismatches.push({
          id: inv.id,
          expected,
          actual,
          reason: `COUNT_DRIFT (expected ${expected}, got ${actual})`,
        });
      }
    } else if (opts.requireAllCounts) {
      mismatches.push({ id: inv.id, expected, actual: null, reason: 'MISSING_FRAME_COUNT' });
    }
  }
  return { ok: mismatches.length === 0, mismatches };
}

/**
 * Detect unexplained character teleportation across adjacent cuts.
 * `prevActors`/`nextActors`: `{ [actorId]: [x, y, z] }`.
 */
export function checkCrossCutTeleports(prevActors = {}, nextActors = {}, opts = {}) {
  const maxSpeedMps = Math.max(0.5, Number(opts.maxSpeedMps ?? 3.2));
  const elapsedSec = Math.max(0, Number(opts.elapsedSec ?? 0));
  const baseSlackM = Math.max(0.05, Number(opts.baseSlackM ?? 0.35));
  const timeJump = Boolean(opts.timeJump);
  const justified = new Set(opts.justifiedIds || []);
  const teleports = [];

  if (timeJump) {
    return { ok: true, teleports };
  }

  const maxAllowed = baseSlackM + maxSpeedMps * elapsedSec;
  for (const id of Object.keys(nextActors || {})) {
    if (!(id in (prevActors || {})) || justified.has(id)) continue;
    const p0 = prevActors[id];
    const p1 = nextActors[id];
    if (!Array.isArray(p0) || !Array.isArray(p1) || p0.length < 3 || p1.length < 3) continue;
    const dist = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    if (!Number.isFinite(dist) || dist > maxAllowed) {
      teleports.push({
        id,
        distM: Number.isFinite(dist) ? Number(dist.toFixed(3)) : null,
        maxAllowedM: Number(maxAllowed.toFixed(3)),
        reason: Number.isFinite(dist) ? 'TELEPORT' : 'NON_FINITE_COORDS',
      });
    }
  }

  return { ok: teleports.length === 0, teleports };
}

/**
 * Validate environment/weather timeline (monotonic transitions & zero rain before triggerCueSec).
 */
export function checkEnvironmentTimeline(timeline, durationSec = null) {
  return validateWeatherTimeline(timeline, durationSec);
}
