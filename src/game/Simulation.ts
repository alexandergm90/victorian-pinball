import { Body, Box, Circle, Contact, Edge, Fixture, Polygon, Vec2, World } from 'planck';
import {
  APRONS,
  ANTI_EXPLOIT,
  COMBO,
  DISPENSER,
  DRAIN_Y,
  FIXED_DT,
  FIXED_PEGS,
  FIXED_PEG_R,
  GRAVITY,
  MARBLE_R,
  MAX_MARBLES,
  MAX_SPEED,
  MIN_IMPACT,
  RELEASE_FIRST_DELAY,
  RELEASE_INTERVAL,
  ROUND_TIME_LIMIT,
  SCORE,
  TEST_TIME_LIMIT,
  WORLD_H,
  WORLD_W,
} from './constants';
import {
  BELL,
  BUMPER,
  DEFS,
  FLIPPER,
  LIFT,
  PEG,
  PINWHEEL,
  RAMP,
  SPLITTER,
  SPRING,
  flipperBladePoly,
} from './defs';
import { DEG, dirToWorld, makeRng, toLocal, toWorld } from './geom';
import type { ComponentType, Placement, Upgrades, Vec } from './types';

// ---------------------------------------------------------------------------
// Public types

export type SoundId =
  | 'clack'
  | 'wood'
  | 'peg'
  | 'bumper'
  | 'spring'
  | 'bell'
  | 'flipper'
  | 'steam'
  | 'split'
  | 'drain'
  | 'release'
  | 'combo';

export type SimEvent =
  | { t: 'score'; x: number; y: number; points: number; big: boolean }
  | { t: 'sound'; id: SoundId; vol: number }
  | { t: 'spark'; x: number; y: number; nx: number; ny: number; n: number }
  | { t: 'steam'; x: number; y: number }
  | { t: 'drain'; x: number }
  | { t: 'combo'; level: number }
  | { t: 'haptic'; strength: 'light' | 'medium' | 'heavy' };

export interface SimOptions {
  placements: Placement[];
  upgrades: Upgrades;
  mode: 'round' | 'test';
  marbles: number;
  seed?: number;
  timeLimit?: number;
}

export interface Marble {
  id: number;
  body: Body | null;
  /** When travelling inside a steam lift. */
  transit: { comp: number; t: number } | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  stillTime: number;
  nudges: number;
  activeTime: number;
  born: number;
  lastHit: Map<string, number>;
  trail: number[]; // x0,y0,x1,y1... most recent last
}

/** Per-component runtime state, also read by the renderer for animation. */
export interface CompRuntime {
  p: Placement;
  index: number;
  bodies: Body[];
  charges: number;
  maxCharges: number;
  readyAt: number;
  recentHits: number[];
  glow: number;
  /** Generic 0..1 animation value: spring compression, bumper squash, splitter flash. */
  anim: number;
  /** Bell swing state. */
  swing: number;
  swingVel: number;
  /** Flipper state. */
  flip: { phase: 'rest' | 'up' | 'hold' | 'down'; holdT: number; angle: number; auto?: boolean };
  /** Pinwheel / flipper kinematic body angle in radians (world). */
  angle: number;
}

type FixtureTag =
  | { k: 'marble'; id: number }
  | { k: 'wall' }
  | { k: 'fixedPeg'; i: number }
  | { k: 'comp'; i: number; part: 'solid' | 'sensor' | 'auto' };

interface PendingContact {
  marbleId: number;
  tag: FixtureTag;
  speed: number;
  nx: number; // normal pointing from the other object toward the marble
  ny: number;
  px: number;
  py: number;
}

export interface RoundStats {
  score: number;
  bestCombo: number;
  longestMarbleLife: number;
  marblesReleased: number;
  duration: number;
}

// ---------------------------------------------------------------------------

export class Simulation {
  readonly world: World;
  readonly mode: 'round' | 'test';
  readonly comps: CompRuntime[] = [];
  readonly marbles = new Map<number, Marble>();
  readonly fixedPegGlow: number[] = FIXED_PEGS.map(() => 0);
  events: SimEvent[] = [];

  time = 0;
  score = 0;
  combo = 0;
  comboTimer = 0;
  bestCombo = 0;
  bellBoost = 0;
  bellTimer = 0;
  reserve: number;
  released = 0;
  finished = false;
  longestLife = 0;

  private nextId = 1;
  private releaseTimer = RELEASE_FIRST_DELAY;
  private pending: PendingContact[] = [];
  private survivalAcc = 0;
  private rng: () => number;
  private timeLimit: number;
  private upgrades: Upgrades;
  private lastComboLevel = 0;
  private flipRequests: ('left' | 'right')[] = [];

  constructor(opts: SimOptions) {
    this.mode = opts.mode;
    this.upgrades = opts.upgrades;
    this.reserve = opts.marbles;
    this.rng = makeRng(opts.seed ?? 1234);
    this.timeLimit = opts.timeLimit ?? (opts.mode === 'test' ? TEST_TIME_LIMIT : ROUND_TIME_LIMIT);
    this.world = new World({ gravity: new Vec2(0, GRAVITY) });
    this.buildCabinet();
    opts.placements.forEach((p, i) => this.buildComponent(p, i));
    this.world.on('begin-contact', (c) => this.onBeginContact(c));
  }

  // -------------------------------------------------------------------------
  // Derived values

  get multiplier(): number {
    const combo = Math.min(COMBO.maxComboMultiplier - 1, Math.floor(this.combo / COMBO.hitsPerStep) * COMBO.stepBonus);
    return 1 + combo + this.bellBoost;
  }

  get comboWindow(): number {
    return COMBO.window + this.upgrades.comboWindow;
  }

  get activeCount(): number {
    return this.marbles.size;
  }

  stats(): RoundStats {
    return {
      score: Math.round(this.score),
      bestCombo: this.bestCombo,
      longestMarbleLife: this.longestLife,
      marblesReleased: this.released,
      duration: this.time,
    };
  }

  // -------------------------------------------------------------------------
  // Construction of physics bodies

  private buildCabinet() {
    const walls = this.world.createBody({ type: 'static' });
    const tag: FixtureTag = { k: 'wall' };
    const opts = { friction: 0.1, restitution: 0.45, userData: tag };
    walls.createFixture({ shape: new Edge(new Vec2(0, -2), new Vec2(0, WORLD_H + 3)), ...opts });
    walls.createFixture({ shape: new Edge(new Vec2(WORLD_W, -2), new Vec2(WORLD_W, WORLD_H + 3)), ...opts });
    walls.createFixture({ shape: new Edge(new Vec2(0, 0), new Vec2(WORLD_W, 0)), ...opts });
    // Rounded upper corners so marbles never wedge in them.
    walls.createFixture({ shape: new Edge(new Vec2(0, 1.0), new Vec2(1.0, 0)), ...opts });
    walls.createFixture({ shape: new Edge(new Vec2(WORLD_W, 1.0), new Vec2(WORLD_W - 1.0, 0)), ...opts });
    // Dispenser hood: two short guides either side of the outlet.
    const hx = DISPENSER.x;
    walls.createFixture({ shape: new Edge(new Vec2(hx - 0.55, 0), new Vec2(hx - 0.32, 0.42)), ...opts });
    walls.createFixture({ shape: new Edge(new Vec2(hx + 0.55, 0), new Vec2(hx + 0.32, 0.42)), ...opts });

    for (const ap of APRONS) {
      walls.createFixture({ shape: new Edge(new Vec2(ap.a.x, ap.a.y), new Vec2(ap.b.x, ap.b.y)), ...opts, restitution: 0.25 });
      walls.createFixture({ shape: new Edge(new Vec2(ap.b.x, ap.b.y), new Vec2(ap.b.x, WORLD_H + 2)), ...opts });
    }

    FIXED_PEGS.forEach((pg, i) => {
      const b = this.world.createBody({ type: 'static', position: new Vec2(pg.x, pg.y) });
      b.createFixture({
        shape: new Circle(FIXED_PEG_R),
        friction: 0.05,
        restitution: 0.55,
        userData: { k: 'fixedPeg', i } as FixtureTag,
      });
    });
  }

  private buildComponent(p: Placement, i: number) {
    const def = DEFS[p.type];
    const rt: CompRuntime = {
      p,
      index: i,
      bodies: [],
      charges: def.charges !== undefined ? def.charges + this.upgrades.extraCharges : 0,
      maxCharges: def.charges !== undefined ? def.charges + this.upgrades.extraCharges : 0,
      readyAt: 0,
      recentHits: [],
      glow: 0,
      anim: 0,
      swing: 0,
      swingVel: 0,
      flip: { phase: 'rest', holdT: 0, angle: 0 },
      angle: p.rot * DEG,
    };
    this.comps.push(rt);
    const solid = (part: 'solid' | 'sensor' | 'auto' = 'solid'): FixtureTag => ({ k: 'comp', i, part });
    const a = p.rot * DEG;
    const pos = new Vec2(p.x, p.y);
    const local = (pts: Vec[]) => pts.map((v) => new Vec2(p.mirror ? -v.x : v.x, v.y));
    const mirrored = (pts: Vec[]) => (p.mirror ? local(pts).reverse() : local(pts));

    switch (p.type) {
      case 'ramp': {
        const b = this.world.createBody({ type: 'static', position: pos, angle: a });
        b.createFixture({
          shape: new Box(RAMP.halfLen, RAMP.halfThick),
          friction: 0.12,
          restitution: 0.3,
          userData: solid(),
        });
        // Rounded ends
        b.createFixture({ shape: new Circle(new Vec2(-RAMP.halfLen, 0), RAMP.halfThick), friction: 0.12, restitution: 0.3, userData: solid() });
        b.createFixture({ shape: new Circle(new Vec2(RAMP.halfLen, 0), RAMP.halfThick), friction: 0.12, restitution: 0.3, userData: solid() });
        rt.bodies.push(b);
        break;
      }
      case 'peg': {
        const b = this.world.createBody({ type: 'static', position: pos });
        b.createFixture({ shape: new Circle(PEG.r), friction: 0.05, restitution: 0.6, userData: solid() });
        rt.bodies.push(b);
        break;
      }
      case 'bumper': {
        const b = this.world.createBody({ type: 'static', position: pos });
        b.createFixture({ shape: new Circle(BUMPER.r), friction: 0.05, restitution: 0.85, userData: solid() });
        rt.bodies.push(b);
        break;
      }
      case 'spring': {
        const b = this.world.createBody({ type: 'static', position: pos, angle: a });
        const h = SPRING.housing;
        b.createFixture({ shape: new Box(h.hw, h.hh, new Vec2(h.cx, h.cy), 0), friction: 0.2, restitution: 0.2, userData: solid() });
        const s = SPRING.sensor;
        b.createFixture({ shape: new Box(s.hw, s.hh, new Vec2(s.cx, s.cy), 0), isSensor: true, userData: solid('sensor') });
        rt.bodies.push(b);
        break;
      }
      case 'pinwheel': {
        const b = this.world.createBody({ type: 'kinematic', position: pos, angle: a });
        b.createFixture({ shape: new Circle(PINWHEEL.hubR), friction: 0.2, restitution: 0.4, userData: solid() });
        for (let k = 0; k < PINWHEEL.blades; k++) {
          const ang = (k * 2 * Math.PI) / PINWHEEL.blades;
          const c = new Vec2(Math.cos(ang) * PINWHEEL.bladeLen * 0.5, Math.sin(ang) * PINWHEEL.bladeLen * 0.5);
          b.createFixture({
            shape: new Box(PINWHEEL.bladeLen * 0.5, PINWHEEL.bladeHalfThick, c, ang),
            friction: 0.25,
            restitution: 0.35,
            userData: solid(),
          });
        }
        b.setAngularVelocity(PINWHEEL.spin * (p.mirror ? -1 : 1));
        rt.bodies.push(b);
        break;
      }
      case 'bell': {
        const b = this.world.createBody({ type: 'static', position: pos, angle: a });
        b.createFixture({ shape: new Polygon(BELL.poly.map((v) => new Vec2(v.x, v.y))), friction: 0.1, restitution: 0.5, userData: solid() });
        rt.bodies.push(b);
        break;
      }
      case 'splitter': {
        const b = this.world.createBody({ type: 'static', position: pos, angle: a });
        b.createFixture({ shape: new Polygon(SPLITTER.housing.map((v) => new Vec2(v.x, v.y))), friction: 0.1, restitution: 0.3, userData: solid() });
        const s = SPLITTER.inlet;
        b.createFixture({ shape: new Box(s.hw, s.hh, new Vec2(s.cx, s.cy), 0), isSensor: true, userData: solid('sensor') });
        rt.bodies.push(b);
        break;
      }
      case 'lift': {
        const b = this.world.createBody({ type: 'static', position: pos, angle: a });
        const pp = LIFT.pipe;
        const pipeC = local([{ x: pp.cx, y: pp.cy }])[0];
        b.createFixture({ shape: new Box(pp.hw, pp.hh, pipeC, 0), friction: 0.1, restitution: 0.3, userData: solid() });
        const f = LIFT.funnel;
        const fc = local([{ x: f.cx, y: f.cy }])[0];
        b.createFixture({ shape: new Box(f.hw, f.hh, fc, 0), isSensor: true, userData: solid('sensor') });
        rt.bodies.push(b);
        break;
      }
      case 'flipper': {
        const pivot = toWorld(p, FLIPPER.pivot.x, FLIPPER.pivot.y);
        const rest = this.flipperAngle(p, false);
        const b = this.world.createBody({ type: 'kinematic', position: new Vec2(pivot.x, pivot.y), angle: rest });
        b.createFixture({
          shape: new Polygon(mirrored(flipperBladePoly())),
          friction: 0.3,
          restitution: 0.25,
          userData: solid(),
        });
        b.setBullet(true);
        rt.bodies.push(b);
        rt.angle = rest;
        rt.flip.angle = rest;
        break;
      }
    }
  }

  /** World angle of the flipper blade (radians). */
  flipperAngle(p: Placement, up: boolean): number {
    const off = (up ? FLIPPER.upAngle : FLIPPER.restAngle) * DEG;
    return p.rot * DEG + (p.mirror ? -off : off);
  }

  // -------------------------------------------------------------------------
  // Marbles

  private spawnMarble(x: number, y: number, vx: number, vy: number, existing?: Marble): Marble {
    const body = this.world.createBody({
      type: 'dynamic',
      position: new Vec2(x, y),
      bullet: true,
      linearDamping: 0.05,
      angularDamping: 0.2,
    });
    const m: Marble =
      existing ??
      ({
        id: this.nextId++,
        body: null,
        transit: null,
        x,
        y,
        vx,
        vy,
        stillTime: 0,
        nudges: 0,
        activeTime: 0,
        born: this.time,
        lastHit: new Map(),
        trail: [],
      } as Marble);
    body.createFixture({
      shape: new Circle(MARBLE_R),
      density: 7.8,
      friction: 0.15,
      restitution: 0.35,
      userData: { k: 'marble', id: m.id } as FixtureTag,
    });
    body.setLinearVelocity(new Vec2(vx, vy));
    m.body = body;
    m.transit = null;
    m.x = x;
    m.y = y;
    m.vx = vx;
    m.vy = vy;
    this.marbles.set(m.id, m);
    return m;
  }

  private removeMarble(m: Marble, drained: boolean) {
    if (m.body) this.world.destroyBody(m.body);
    m.body = null;
    this.marbles.delete(m.id);
    const life = this.time - m.born;
    if (m.activeTime > this.longestLife) this.longestLife = m.activeTime;
    void life;
    if (drained) {
      this.events.push({ t: 'drain', x: m.x });
      this.events.push({ t: 'sound', id: 'drain', vol: 0.6 });
    }
  }

  /** Debug helper: spawn a marble at the dispenser regardless of reserve. */
  spawnTestMarble() {
    if (this.marbles.size >= MAX_MARBLES) return;
    this.released++;
    this.spawnMarble(DISPENSER.x + (this.rng() - 0.5) * 0.3, DISPENSER.y, (this.rng() - 0.5) * 1.2, 1);
    this.events.push({ t: 'sound', id: 'release', vol: 0.7 });
  }

  // -------------------------------------------------------------------------
  // Player input

  pressFlipper(side: 'left' | 'right') {
    this.flipRequests.push(side);
  }

  private triggerFlipper(rt: CompRuntime, auto = false) {
    if (rt.flip.phase !== 'rest' || this.time < rt.readyAt) return;
    rt.flip.phase = 'up';
    rt.flip.auto = auto;
    rt.readyAt = this.time + (auto ? FLIPPER.autoCooldown : (DEFS.flipper.cooldown ?? 0.3));
    this.events.push({ t: 'sound', id: 'flipper', vol: 0.8 });
    this.events.push({ t: 'haptic', strength: 'light' });
  }

  // -------------------------------------------------------------------------
  // Contacts

  private onBeginContact(c: Contact) {
    const fa = c.getFixtureA();
    const fb = c.getFixtureB();
    const ta = fa.getUserData() as FixtureTag | undefined;
    const tb = fb.getUserData() as FixtureTag | undefined;
    if (!ta || !tb) return;
    let mf: Fixture;
    let of: Fixture;
    let mt: { k: 'marble'; id: number };
    let ot: FixtureTag;
    if (ta.k === 'marble') {
      mf = fa;
      of = fb;
      mt = ta;
      ot = tb;
    } else if (tb.k === 'marble') {
      mf = fb;
      of = fa;
      mt = tb;
      ot = ta;
    } else return;

    const mb = mf.getBody();
    const ob = of.getBody();
    const mp = mb.getPosition();
    let nx = 0;
    let ny = -1;
    let px = mp.x;
    let py = mp.y;
    if (!of.isSensor() && !mf.isSensor()) {
      const wm = c.getWorldManifold(null);
      if (wm && wm.normal) {
        // Manifold normal points from A to B; we want it pointing toward the marble.
        const sign = mf === fa ? -1 : 1;
        nx = wm.normal.x * sign;
        ny = wm.normal.y * sign;
        if (wm.points && wm.points[0]) {
          px = wm.points[0].x;
          py = wm.points[0].y;
        }
      }
    }
    const vm = mb.getLinearVelocity();
    const vo = ob.getLinearVelocityFromWorldPoint(new Vec2(px, py));
    const speed = -((vm.x - vo.x) * nx + (vm.y - vo.y) * ny);
    this.pending.push({ marbleId: mt.id, tag: ot, speed: Math.max(0, speed), nx, ny, px, py });
  }

  /** Diminishing-returns factor for a component, also records the hit. */
  private diminish(rt: { recentHits: number[] }): number {
    const now = this.time;
    const w = ANTI_EXPLOIT.recentWindow;
    while (rt.recentHits.length && rt.recentHits[0] < now - w) rt.recentHits.shift();
    const f = Math.max(ANTI_EXPLOIT.minFactor, 1 / (1 + ANTI_EXPLOIT.diminishK * rt.recentHits.length));
    rt.recentHits.push(now);
    return f;
  }

  private fixedPegHits: { recentHits: number[] }[] = FIXED_PEGS.map(() => ({ recentHits: [] }));

  private award(base: number, factor: number, x: number, y: number, combo = true) {
    if (base <= 0) return 0;
    if (combo) {
      this.combo++;
      this.comboTimer = this.comboWindow;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      const level = Math.floor(this.combo / COMBO.hitsPerStep);
      if (level > this.lastComboLevel) {
        this.lastComboLevel = level;
        this.events.push({ t: 'combo', level });
        this.events.push({ t: 'sound', id: 'combo', vol: Math.min(1, 0.5 + level * 0.1) });
        this.events.push({ t: 'haptic', strength: 'medium' });
      }
    }
    const pts = Math.max(1, Math.round(base * factor * this.multiplier));
    this.score += pts;
    this.events.push({ t: 'score', x, y, points: pts, big: pts >= 100 });
    return pts;
  }

  private pairReady(m: Marble, key: string): boolean {
    const last = m.lastHit.get(key);
    if (last !== undefined && this.time - last < ANTI_EXPLOIT.pairCooldown) return false;
    m.lastHit.set(key, this.time);
    return true;
  }

  private processContacts() {
    const list = this.pending;
    this.pending = [];
    for (const c of list) {
      const m = this.marbles.get(c.marbleId);
      if (!m || !m.body) continue;
      const tag = c.tag;
      if (tag.k === 'marble') {
        if (c.speed > 1.2) this.events.push({ t: 'sound', id: 'clack', vol: Math.min(1, c.speed / 10) });
        continue;
      }
      if (tag.k === 'wall') {
        if (c.speed > 2) this.events.push({ t: 'sound', id: 'clack', vol: Math.min(0.7, c.speed / 14) });
        continue;
      }
      if (tag.k === 'fixedPeg') {
        if (c.speed < MIN_IMPACT.fixedPeg) continue;
        this.fixedPegGlow[tag.i] = 1;
        this.events.push({ t: 'sound', id: 'peg', vol: Math.min(1, c.speed / 8) });
        if (this.pairReady(m, `f${tag.i}`)) {
          this.award(SCORE.fixedPeg * this.upgrades.pegScore, this.diminish(this.fixedPegHits[tag.i]), c.px, c.py);
        }
        continue;
      }
      const rt = this.comps[tag.i];
      if (!rt) continue;
      this.handleComponentContact(m, rt, tag.part, c);
    }
  }

  private handleComponentContact(m: Marble, rt: CompRuntime, part: 'solid' | 'sensor' | 'auto', c: PendingContact) {
    const type: ComponentType = rt.p.type;
    const key = `c${rt.index}${part}`;
    const body = m.body!;
    switch (type) {
      case 'ramp': {
        if (c.speed < MIN_IMPACT.ramp) return;
        this.events.push({ t: 'sound', id: 'wood', vol: Math.min(1, c.speed / 10) });
        if (this.pairReady(m, key)) this.award(SCORE.ramp * this.upgrades.pegScore, this.diminish(rt), c.px, c.py);
        rt.glow = 0.6;
        return;
      }
      case 'peg': {
        if (c.speed < MIN_IMPACT.peg) return;
        rt.glow = 1;
        this.events.push({ t: 'sound', id: 'peg', vol: Math.min(1, c.speed / 8) });
        this.events.push({ t: 'spark', x: c.px, y: c.py, nx: c.nx, ny: c.ny, n: 3 });
        if (this.pairReady(m, key)) this.award(SCORE.peg * this.upgrades.pegScore, this.diminish(rt), c.px, c.py);
        return;
      }
      case 'bumper': {
        if (c.speed < MIN_IMPACT.bumper) return;
        // Outward kick from the bumper centre.
        const dx = m.x - rt.p.x;
        const dy = m.y - rt.p.y;
        const d = Math.hypot(dx, dy) || 1;
        const v = body.getLinearVelocity();
        body.setLinearVelocity(new Vec2(v.x + (dx / d) * BUMPER.kick, v.y + (dy / d) * BUMPER.kick));
        rt.anim = 1;
        rt.glow = 1;
        this.events.push({ t: 'sound', id: 'bumper', vol: 0.8 });
        this.events.push({ t: 'spark', x: c.px, y: c.py, nx: dx / d, ny: dy / d, n: 5 });
        if (this.pairReady(m, key)) this.award(SCORE.bumper * this.upgrades.bumperScore, this.diminish(rt), c.px, c.py);
        return;
      }
      case 'spring': {
        if (part !== 'sensor') {
          if (c.speed > 2) this.events.push({ t: 'sound', id: 'clack', vol: 0.4 });
          return;
        }
        if (rt.charges <= 0 || this.time < rt.readyAt) return;
        rt.charges--;
        rt.readyAt = this.time + (DEFS.spring.cooldown ?? 0.5);
        rt.anim = 1;
        const dir = dirToWorld(rt.p, 0, -1);
        const power = SPRING.power * this.upgrades.springPower;
        const v = body.getLinearVelocity();
        const tangential = v.x * -dir.y + v.y * dir.x;
        body.setLinearVelocity(new Vec2(dir.x * power + -dir.y * tangential * 0.2, dir.y * power + dir.x * tangential * 0.2));
        this.events.push({ t: 'sound', id: 'spring', vol: 1 });
        this.events.push({ t: 'haptic', strength: 'light' });
        this.award(SCORE.spring, this.diminish(rt), m.x, m.y);
        return;
      }
      case 'pinwheel': {
        if (c.speed < MIN_IMPACT.pinwheel) return;
        rt.glow = 1;
        this.events.push({ t: 'sound', id: 'peg', vol: Math.min(0.8, c.speed / 10) });
        this.events.push({ t: 'spark', x: c.px, y: c.py, nx: c.nx, ny: c.ny, n: 3 });
        if (this.pairReady(m, key)) this.award(SCORE.pinwheel, this.diminish(rt), c.px, c.py);
        return;
      }
      case 'bell': {
        if (c.speed < MIN_IMPACT.bell) return;
        rt.swingVel += (c.nx > 0 ? -1 : 1) * Math.min(6, c.speed * 0.6);
        if (this.time < rt.readyAt) {
          this.events.push({ t: 'sound', id: 'clack', vol: 0.3 });
          return;
        }
        rt.readyAt = this.time + (DEFS.bell.cooldown ?? 0.6);
        rt.glow = 1;
        this.bellBoost = Math.min(1.5, this.bellBoost + 0.5);
        this.bellTimer = 6 + this.upgrades.bellDuration;
        this.events.push({ t: 'sound', id: 'bell', vol: Math.min(1, 0.5 + c.speed / 10) });
        this.events.push({ t: 'haptic', strength: 'medium' });
        this.events.push({ t: 'spark', x: c.px, y: c.py, nx: c.nx, ny: c.ny, n: 8 });
        this.award(SCORE.bell, this.diminish(rt), c.px, c.py);
        return;
      }
      case 'splitter': {
        if (part !== 'sensor') {
          if (c.speed > 2) this.events.push({ t: 'sound', id: 'clack', vol: 0.4 });
          return;
        }
        if (rt.charges <= 0 || this.time < rt.readyAt) return;
        if (this.marbles.size >= MAX_MARBLES) return;
        if (!this.pairReady(m, key)) return;
        rt.charges--;
        rt.readyAt = this.time + (DEFS.splitter.cooldown ?? 0.3);
        rt.anim = 1;
        this.removeMarble(m, false);
        const outs = SPLITTER.outlets;
        outs.forEach((o, k) => {
          const pos = toWorld(rt.p, o.x, o.y);
          const d = dirToWorld(rt.p, o.dx, o.dy);
          const sp = SPLITTER.exitSpeed;
          let nm: Marble;
          if (k === 0) {
            // Original marble continues out of the first outlet.
            nm = this.spawnMarble(pos.x, pos.y, d.x * sp, d.y * sp, m);
          } else {
            nm = this.spawnMarble(pos.x, pos.y, d.x * sp, d.y * sp);
            this.released++;
          }
          nm.lastHit.set(key, this.time + 0.4);
        });
        this.events.push({ t: 'sound', id: 'split', vol: 0.9 });
        this.events.push({ t: 'haptic', strength: 'light' });
        this.award(SCORE.splitter, 1, rt.p.x, rt.p.y);
        return;
      }
      case 'lift': {
        if (part !== 'sensor') {
          if (c.speed > 2) this.events.push({ t: 'sound', id: 'clack', vol: 0.4 });
          return;
        }
        if (rt.charges <= 0 || this.time < rt.readyAt) return;
        rt.charges--;
        rt.readyAt = this.time + (DEFS.lift.cooldown ?? 0.4);
        this.world.destroyBody(body);
        m.body = null;
        m.transit = { comp: rt.index, t: 0 };
        m.trail.length = 0;
        rt.anim = 1;
        const f = toWorld(rt.p, LIFT.funnel.cx, LIFT.funnel.cy);
        this.events.push({ t: 'steam', x: f.x, y: f.y });
        this.events.push({ t: 'sound', id: 'steam', vol: 0.8 });
        this.award(SCORE.lift, this.diminish(rt), f.x, f.y);
        return;
      }
      case 'flipper': {
        if (part === 'auto') {
          if (m.vy > -0.5) this.triggerFlipper(rt);
          return;
        }
        if (c.speed > 2) this.events.push({ t: 'sound', id: 'clack', vol: 0.5 });
        return;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Stepping

  /** Advance exactly one fixed physics step. */
  step(dt: number = FIXED_DT) {
    if (this.finished) return;
    this.time += dt;

    // Release marbles from the dispenser.
    if (this.reserve > 0) {
      this.releaseTimer -= dt;
      if (this.releaseTimer <= 0 && this.marbles.size < MAX_MARBLES) {
        this.reserve--;
        this.released++;
        this.releaseTimer = RELEASE_INTERVAL;
        this.spawnMarble(DISPENSER.x + (this.rng() - 0.5) * 0.3, DISPENSER.y, (this.rng() - 0.5) * 1.4, 1.5);
        this.events.push({ t: 'sound', id: 'release', vol: 0.7 });
      }
    }

    this.updateMechanisms(dt);
    this.world.step(dt, 8, 3);
    this.processContacts();
    this.updateMarbles(dt);
    this.updateTimers(dt);

    const roundOver = this.reserve === 0 && this.marbles.size === 0;
    if (roundOver || this.time >= this.timeLimit) {
      for (const m of [...this.marbles.values()]) this.removeMarble(m, false);
      this.finished = true;
    }
  }

  private updateMechanisms(dt: number) {
    // Manual flipper requests
    if (this.flipRequests.length) {
      const reqs = this.flipRequests;
      this.flipRequests = [];
      const flippers = this.comps.filter((c) => c.p.type === 'flipper');
      for (const rt of flippers) {
        const side: 'left' | 'right' = rt.p.x < WORLD_W / 2 ? 'left' : 'right';
        const onlyOne = flippers.length === 1;
        if (onlyOne || reqs.includes(side)) this.triggerFlipper(rt);
      }
    }

    for (const rt of this.comps) {
      rt.glow = Math.max(0, rt.glow - dt * 3);
      rt.anim = Math.max(0, rt.anim - dt * 4);
      if (rt.p.type === 'bell') {
        // Damped pendulum swing
        rt.swingVel += -rt.swing * 40 * dt - rt.swingVel * 2.2 * dt;
        rt.swing += rt.swingVel * dt;
      } else if (rt.p.type === 'pinwheel') {
        rt.angle = rt.bodies[0].getAngle();
      } else if (rt.p.type === 'flipper') {
        const b = rt.bodies[0];
        const f = rt.flip;
        const rest = this.flipperAngle(rt.p, false);
        const up = this.flipperAngle(rt.p, true);
        let target = rest;
        if (f.phase === 'up' || f.phase === 'hold') target = up;
        const cur = b.getAngle();
        let w = (target - cur) / dt;
        const maxW = FLIPPER.speed * (f.phase === 'down' || f.phase === 'rest' ? 0.45 : f.auto ? FLIPPER.autoSpeedFactor : 1);
        w = Math.max(-maxW, Math.min(maxW, w));
        b.setAngularVelocity(w);
        if (f.phase === 'up' && Math.abs(target - cur) < 0.02) {
          f.phase = 'hold';
          f.holdT = FLIPPER.holdTime;
        } else if (f.phase === 'hold') {
          f.holdT -= dt;
          if (f.holdT <= 0) f.phase = 'down';
        } else if (f.phase === 'down' && Math.abs(rest - cur) < 0.02) {
          f.phase = 'rest';
        }
        rt.angle = cur;
        if (rt.p.auto && f.phase === 'rest' && this.time >= rt.readyAt) this.autoFlipCheck(rt);
      }
    }
  }

  /** Auto flippers fire when a marble is above the blade and not rising. */
  private autoFlipCheck(rt: CompRuntime) {
    const pivot = toWorld(rt.p, FLIPPER.pivot.x, FLIPPER.pivot.y);
    const frame: Placement = { ...rt.p, x: pivot.x, y: pivot.y };
    const s = FLIPPER.autoSensor;
    for (const m of this.marbles.values()) {
      if (!m.body) continue;
      const l = toLocal(frame, m.x, m.y);
      if (l.x > s.x0 && l.x < s.x1 && l.y > s.y0 && l.y < s.y1 && m.vy > -0.5) {
        this.triggerFlipper(rt, true);
        return;
      }
    }
  }

  private updateMarbles(dt: number) {
    for (const m of [...this.marbles.values()]) {
      if (m.transit) {
        m.transit.t += dt;
        m.activeTime += dt;
        this.survivalAcc += dt * SCORE.survivalPerSec;
        const rt = this.comps[m.transit.comp];
        const prog = Math.min(1, m.transit.t / LIFT.travelTime);
        const a = toWorld(rt.p, LIFT.pipe.cx, LIFT.pipe.cy + LIFT.pipe.hh);
        const b = toWorld(rt.p, LIFT.pipe.cx, LIFT.pipe.cy - LIFT.pipe.hh);
        m.x = a.x + (b.x - a.x) * prog;
        m.y = a.y + (b.y - a.y) * prog;
        if (prog >= 1) {
          const o = LIFT.outlet;
          const pos = toWorld(rt.p, o.x, o.y);
          const d = dirToWorld(rt.p, o.dx, o.dy);
          const nm = this.spawnMarble(pos.x, pos.y, d.x * LIFT.exitSpeed, d.y * LIFT.exitSpeed, m);
          nm.lastHit.set(`c${rt.index}sensor`, this.time + 0.5);
          this.events.push({ t: 'steam', x: pos.x, y: pos.y });
          this.events.push({ t: 'sound', id: 'release', vol: 0.6 });
        }
        continue;
      }
      const body = m.body;
      if (!body) continue;
      let v = body.getLinearVelocity();
      const sp = Math.hypot(v.x, v.y);
      if (sp > MAX_SPEED) {
        body.setLinearVelocity(new Vec2((v.x / sp) * MAX_SPEED, (v.y / sp) * MAX_SPEED));
        v = body.getLinearVelocity();
      }
      const pos = body.getPosition();
      m.x = pos.x;
      m.y = pos.y;
      m.vx = v.x;
      m.vy = v.y;
      m.trail.push(pos.x, pos.y);
      if (m.trail.length > 16) m.trail.splice(0, 2);

      if (sp > ANTI_EXPLOIT.activeSpeed) {
        m.activeTime += dt;
        this.survivalAcc += dt * SCORE.survivalPerSec;
      }

      // Stuck detection: resting marbles get nudged, then removed.
      if (sp < ANTI_EXPLOIT.stillSpeed) {
        m.stillTime += dt;
        if (m.stillTime > ANTI_EXPLOIT.stillTime) {
          m.stillTime = 0;
          if (m.nudges >= ANTI_EXPLOIT.maxNudges) {
            this.events.push({ t: 'steam', x: m.x, y: m.y });
            this.removeMarble(m, true);
            continue;
          }
          m.nudges++;
          body.setLinearVelocity(new Vec2((this.rng() - 0.5) * 5, -4 - this.rng() * 2));
          this.events.push({ t: 'steam', x: m.x, y: m.y });
          this.events.push({ t: 'sound', id: 'steam', vol: 0.4 });
        }
      } else if (sp > 1.5) {
        m.stillTime = Math.max(0, m.stillTime - dt * 2);
      }

      if (m.y > DRAIN_Y || m.x < -1 || m.x > WORLD_W + 1 || m.y < -2) {
        this.removeMarble(m, true);
      }
    }
    if (this.survivalAcc >= 1) {
      const whole = Math.floor(this.survivalAcc);
      this.survivalAcc -= whole;
      this.score += whole;
    }
  }

  private updateTimers(dt: number) {
    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.lastComboLevel = 0;
      }
    }
    if (this.bellTimer > 0) {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) this.bellBoost = 0;
    }
    for (let i = 0; i < this.fixedPegGlow.length; i++) {
      this.fixedPegGlow[i] = Math.max(0, this.fixedPegGlow[i] - dt * 3);
    }
  }

  /** Drain the event queue. */
  takeEvents(): SimEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** Point used by the renderer for marbles inside a lift. */
  static liftLocal(p: Placement, wx: number, wy: number) {
    return toLocal(p, wx, wy);
  }
}
