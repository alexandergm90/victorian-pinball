import { ClipOp, Skia, type SkCanvas, type SkPicture } from '@shopify/react-native-skia';
import type { SharedValue } from 'react-native-reanimated';
import { audio, type Sfx } from '../audio/audio';
import { DISPENSER, FIXED_DT, FIXED_PEGS, GRID, MAX_STEPS_PER_FRAME, ROTATION_STEP, WORLD_H, WORLD_W } from '../game/constants';
import { DEFS } from '../game/defs';
import { normDeg, snap, toWorld } from '../game/geom';
import { checkPlacement, footprintPoly, validateLayout } from '../game/placement';
import { marblesForRound, newId, targetForRound } from '../game/progression';
import { Simulation, type SimEvent, type SoundId } from '../game/Simulation';
import { COMPONENT_TYPES, type ComponentType, type Placement } from '../game/types';
import { buildCabinetPicture, buildGridPicture, drawGear } from '../render/cabinet';
import type { Fonts } from '../render/fonts';
import { inRect, toWorldPx, type Layout, type Rect } from '../render/layout';
import { drawComponent, drawFixedPeg, drawMarble, drawTrail } from '../render/mechanisms';
import { C, fill, glowPaint, glowStroke, path, rect, rrect, stroke, textCentered } from '../render/paint';
import { Particles } from '../render/particles';
import {
  brassPlateButton,
  brassRoundButton,
  drawDispenserGlobe,
  drawDrawerTile,
  drawFlipButton,
  drawHud,
  drawInfoText,
  drawReserveTube,
  drawSpeedLever,
  icons,
} from '../render/ui';
import { EDIT_BUTTONS, drawerTiles, hudLayout, panelLayout, type EditButton, type HudLayout, type PanelLayout } from '../render/uiLayout';
import { availableCounts, useGame } from '../state/store';

type DragKind = 'new' | 'move' | 'rotate';

interface Drag {
  kind: DragKind;
  pointer: number;
  placement: Placement;
  orig: Placement | null;
  offX: number;
  offY: number;
  valid: boolean;
  reason?: string;
  overDrawer: boolean;
  onBoard: boolean;
  moved: boolean;
}

const SOUND_MAP: Record<SoundId, Sfx> = {
  clack: 'clack',
  wood: 'wood',
  peg: 'peg',
  bumper: 'bumper',
  spring: 'spring',
  bell: 'bell',
  flipper: 'flipper',
  steam: 'steam',
  split: 'split',
  drain: 'drain',
  release: 'release',
  combo: 'combo',
};

/** Ghost offset so a part dragged out of the drawer is visible above the finger. */
const LIFT_OFFSET_PX = 56;

export class GameEngine {
  layout: Layout;
  private hl: HudLayout;
  private pl: PanelLayout;
  private cabinet: SkPicture;
  private grid: SkPicture;

  sim: Simulation | null = null;
  simKind: 'round' | 'test' | null = null;

  private selectedId: string | null = null;
  private drag: Drag | null = null;
  private undoStack: Placement[][] = [];
  private pressed = new Map<number, string>();
  private primary: number | null = null;
  private displayScore = 0;
  private lastTickScore = 0;
  private particles = new Particles();
  private message: { text: string; color: string; t: number } | null = null;
  private acc = 0;
  private last = 0;
  private raf: number | null = null;
  private gearAngle = 0;
  private comboFlash = 0;
  private finishTimer = -1;
  private simDone = false;
  private colliderSim: { key: string; sim: Simulation } | null = null;
  private unsub: (() => void) | null = null;
  private running = false;

  constructor(
    layout: Layout,
    private fonts: Fonts,
    private picture: SharedValue<SkPicture>,
  ) {
    this.layout = layout;
    this.hl = hudLayout(layout);
    this.pl = panelLayout(layout);
    this.cabinet = buildCabinetPicture(layout, fonts);
    this.grid = buildGridPicture(layout);
  }

  /** The static cabinet picture (drawn under the dynamic layer). */
  get cabinetPicture() {
    return this.cabinet;
  }

  resize(layout: Layout) {
    this.layout = layout;
    this.hl = hudLayout(layout);
    this.pl = panelLayout(layout);
    this.cabinet = buildCabinetPicture(layout, this.fonts);
    this.grid = buildGridPicture(layout);
  }

  start() {
    if (this.running) return;
    this.running = true;
    audio.init();
    const st = useGame.getState();
    audio.enabled = st.settings.sound;
    audio.hapticsEnabled = st.settings.haptics;
    if (st.phase === 'running') this.startRoundSim();
    this.unsub = useGame.subscribe((s, prev) => {
      audio.enabled = s.settings.sound;
      audio.hapticsEnabled = s.settings.haptics;
      if (s.phase !== prev.phase) this.onPhase(s.phase, prev.phase);
    });
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.frame(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.unsub?.();
    this.unsub = null;
  }

  // -------------------------------------------------------------------------
  // Phase handling

  private onPhase(phase: string, prev: string) {
    if (phase === 'running') {
      this.startRoundSim();
    } else if (phase === 'build') {
      this.sim = null;
      this.simKind = null;
      this.selectedId = null;
      this.drag = null;
      if (prev !== 'running') this.undoStack = [];
      this.displayScore = 0;
      this.particles.clear();
    }
  }

  private startRoundSim() {
    const { run } = useGame.getState();
    this.selectedId = null;
    this.drag = null;
    this.particles.clear();
    this.displayScore = 0;
    this.lastTickScore = 0;
    this.acc = 0;
    this.finishTimer = -1;
    this.sim = new Simulation({
      placements: run.placements,
      upgrades: run.upgrades,
      mode: 'round',
      marbles: marblesForRound(run.upgrades),
      seed: run.seed + run.round * 104729,
    });
    this.simDone = false;
    this.simKind = 'round';
    audio.play('switch');
    audio.haptic('medium');
  }

  private startTest() {
    const { run } = useGame.getState();
    this.selectedId = null;
    this.particles.clear();
    this.displayScore = 0;
    this.acc = 0;
    this.finishTimer = -1;
    this.sim = new Simulation({
      placements: run.placements,
      upgrades: run.upgrades,
      mode: 'test',
      marbles: 1,
      seed: Math.floor(Math.random() * 1e6),
    });
    this.simDone = false;
    this.simKind = 'test';
    audio.play('switch');
  }

  private endTest() {
    // Layout untouched; score, charges and temporary state are discarded with the sim.
    this.sim = null;
    this.simKind = null;
    this.particles.clear();
    this.displayScore = 0;
    this.finishTimer = -1;
  }

  // -------------------------------------------------------------------------
  // Frame loop

  private frame(now: number) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const st = useGame.getState();
    const paused = st.paused;
    const sim = this.sim;
    if (sim && !paused && !sim.finished) {
      const speed = this.simKind === 'round' ? st.settings.speed : 1;
      this.acc += dt * speed;
      let steps = 0;
      const maxSteps = MAX_STEPS_PER_FRAME * speed;
      while (this.acc >= FIXED_DT && steps < maxSteps) {
        sim.step();
        this.acc -= FIXED_DT;
        steps++;
        if (sim.finished) break;
      }
      if (steps >= maxSteps) this.acc = 0;
      this.handleEvents(sim.takeEvents());
      this.gearAngle += dt * 40 * speed;
    } else if (sim && sim.finished && !paused && !this.simDone) {
      // Brief pause so the last drain registers before the result appears.
      if (this.finishTimer < 0) this.finishTimer = this.simKind === 'test' ? 0.6 : 0.9;
      this.finishTimer -= dt;
      if (this.finishTimer <= 0) {
        this.simDone = true;
        this.onSimFinished();
      }
    }
    if (!paused) {
      this.particles.update(dt);
      this.comboFlash = Math.max(0, this.comboFlash - dt * 1.5);
    }
    if (this.message) {
      this.message.t -= dt;
      if (this.message.t <= 0) this.message = null;
    }

    const target = sim ? sim.score : 0;
    const diff = target - this.displayScore;
    if (Math.abs(diff) < 0.5) this.displayScore = target;
    else this.displayScore += diff * Math.min(1, dt * 7) + Math.sign(diff) * Math.min(Math.abs(diff), dt * 30);
    if (Math.floor(this.displayScore / 10) !== Math.floor(this.lastTickScore / 10)) {
      audio.play('tick', 0.25);
      this.lastTickScore = this.displayScore;
    }

    this.render();
  }

  private onSimFinished() {
    const sim = this.sim;
    if (!sim) return;
    this.finishTimer = -1;
    if (this.simKind === 'test') {
      this.endTest();
      return;
    }
    const stats = sim.stats();
    const target = targetForRound(useGame.getState().run.round);
    audio.play(stats.score >= target ? 'win' : 'lose');
    audio.haptic(stats.score >= target ? 'success' : 'error');
    useGame.getState().finishRound(stats);
  }

  private handleEvents(events: SimEvent[]) {
    for (const e of events) {
      switch (e.t) {
        case 'score':
          this.particles.score(e.x, e.y, e.points, e.big);
          break;
        case 'sound':
          audio.play(SOUND_MAP[e.id], e.vol);
          break;
        case 'spark':
          this.particles.spark(e.x, e.y, e.nx, e.ny, e.n);
          break;
        case 'steam':
          this.particles.steam(e.x, e.y);
          break;
        case 'drain':
          this.particles.steam(e.x, WORLD_H - 0.1, 3);
          break;
        case 'combo':
          this.comboFlash = 1;
          this.particles.ring(WORLD_W / 2, WORLD_H * 0.52, 1.2 + e.level * 0.2);
          break;
        case 'haptic':
          audio.haptic(e.strength);
          break;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Editing helpers

  private placements(): Placement[] {
    return useGame.getState().run.placements;
  }

  private commit(next: Placement[]) {
    this.undoStack.push(this.placements());
    if (this.undoStack.length > 60) this.undoStack.shift();
    useGame.getState().setPlacements(next);
  }

  private selected(): Placement | null {
    if (!this.selectedId) return null;
    return this.placements().find((p) => p.id === this.selectedId) ?? null;
  }

  private flash(text: string, color: string = C.danger) {
    this.message = { text, color, t: 2.2 };
  }

  private editSelected(change: (p: Placement) => Placement, sound: Sfx = 'switch') {
    const sel = this.selected();
    if (!sel) return;
    const next = change(sel);
    const others = this.placements().filter((p) => p.id !== sel.id);
    const chk = checkPlacement(next, others);
    if (!chk.ok) {
      this.flash(chk.reason ?? 'Does not fit');
      audio.haptic('error');
      return;
    }
    this.commit(this.placements().map((p) => (p.id === sel.id ? next : p)));
    audio.play(sound);
    audio.haptic('light');
  }

  private rotationHandle(p: Placement) {
    const f = DEFS[p.type].footprint;
    return toWorld(p, 0, -(f.h / 2 + 0.45));
  }

  private hitPlacement(wx: number, wy: number): Placement | null {
    let best: Placement | null = null;
    let bestArea = Infinity;
    for (const p of this.placements()) {
      const poly = footprintPoly(p, 0.12);
      if (pointInPoly(wx, wy, poly)) {
        const f = DEFS[p.type].footprint;
        const area = f.w * f.h;
        if (area < bestArea) {
          best = p;
          bestArea = area;
        }
      }
    }
    return best;
  }

  private drawerTypes(): ComponentType[] {
    const inv = useGame.getState().run.inventory;
    return COMPONENT_TYPES.filter((t) => inv[t] > 0);
  }

  // -------------------------------------------------------------------------
  // Input

  private simControlsActive() {
    return this.sim !== null;
  }

  onTouchDown(id: number, x: number, y: number) {
    const st = useGame.getState();
    if (st.paused || (st.phase !== 'build' && st.phase !== 'running')) return;
    const l = this.layout;

    if (inRect(this.hl.pause, x, y, 6)) {
      this.pressed.set(id, 'pause');
      audio.play('switch', 0.6);
      return;
    }

    if (this.simControlsActive()) {
      const pl = this.pl;
      if (inRect(pl.flipL, x, y, 4)) {
        this.pressed.set(id, 'flipL');
        this.sim?.pressFlipper('left');
        return;
      }
      if (inRect(pl.flipR, x, y, 4)) {
        this.pressed.set(id, 'flipR');
        this.sim?.pressFlipper('right');
        return;
      }
      if (inRect(pl.speed, x, y, 4)) {
        this.pressed.set(id, 'speed');
        return;
      }
      if (inRect(pl.centerButton, x, y, 4) && this.simKind === 'test') {
        this.pressed.set(id, 'reset');
        return;
      }
      return;
    }

    if (st.phase !== 'build') return;
    // Editing is single-touch. A repeated id means its touch-up was lost, so take it over.
    if (this.primary !== null && this.primary !== id) return;
    this.drag = null;
    this.primary = id;

    // Panel buttons
    const pl = this.pl;
    for (let i = 0; i < EDIT_BUTTONS.length; i++) {
      if (inRect(pl.editButtons[i], x, y, 4)) {
        this.pressed.set(id, EDIT_BUTTONS[i]);
        return;
      }
    }
    if (inRect(pl.test, x, y, 4)) {
      this.pressed.set(id, 'test');
      return;
    }
    if (inRect(pl.release, x, y, 4)) {
      this.pressed.set(id, 'release');
      return;
    }

    // Drawer tiles
    const types = this.drawerTypes();
    const tiles = drawerTiles(pl.drawer, types.length);
    const avail = availableCounts(st.run);
    for (let i = 0; i < tiles.length; i++) {
      if (inRect(tiles[i], x, y, 2)) {
        const type = types[i];
        if (avail[type] <= 0) {
          this.flash('None left in the drawer');
          return;
        }
        const w = toWorldPx(l, x, y - LIFT_OFFSET_PX);
        const p: Placement = { id: newId(type), type, x: snap(w.x, GRID), y: snap(w.y, GRID), rot: 0, auto: type === 'flipper' ? true : undefined };
        this.drag = { kind: 'new', pointer: id, placement: p, orig: null, offX: 0, offY: 0, valid: false, overDrawer: true, onBoard: false, moved: false };
        this.selectedId = null;
        audio.play('switch', 0.5);
        audio.haptic('light');
        return;
      }
    }

    // Board
    if (inRect(l.board, x, y, 12)) {
      const w = toWorldPx(l, x, y);
      const sel = this.selected();
      if (sel) {
        const h = this.rotationHandle(sel);
        const r = Math.max(0.5, 26 / l.ppm);
        if (Math.hypot(w.x - h.x, w.y - h.y) < r) {
          this.drag = { kind: 'rotate', pointer: id, placement: sel, orig: sel, offX: 0, offY: 0, valid: true, overDrawer: false, onBoard: true, moved: false };
          return;
        }
      }
      const hit = this.hitPlacement(w.x, w.y);
      if (hit) {
        if (this.selectedId !== hit.id) audio.play('switch', 0.5);
        this.selectedId = hit.id;
        this.drag = { kind: 'move', pointer: id, placement: hit, orig: hit, offX: w.x - hit.x, offY: w.y - hit.y, valid: true, overDrawer: false, onBoard: true, moved: false };
        return;
      }
      this.selectedId = null;
    }
  }

  onTouchMove(id: number, x: number, y: number) {
    const d = this.drag;
    if (!d || d.pointer !== id) return;
    const l = this.layout;
    const others = this.placements().filter((p) => p.id !== d.placement.id);
    if (d.kind === 'rotate') {
      const w = toWorldPx(l, x, y);
      const ang = (Math.atan2(w.y - d.placement.y, w.x - d.placement.x) * 180) / Math.PI + 90;
      const rot = normDeg(snap(ang, ROTATION_STEP));
      if (rot !== d.placement.rot) {
        d.placement = { ...d.placement, rot };
        d.moved = true;
        audio.play('tick', 0.4);
      }
      const chk = checkPlacement(d.placement, others);
      d.valid = chk.ok;
      d.reason = chk.reason;
      return;
    }
    const lift = d.kind === 'new' ? LIFT_OFFSET_PX : 0;
    const w = toWorldPx(l, x, y - lift);
    const nx = snap(w.x - d.offX, GRID);
    const ny = snap(w.y - d.offY, GRID);
    d.overDrawer = y > l.board.y + l.board.h + l.frame;
    d.onBoard = inRect(l.board, x, y - lift);
    if (nx !== d.placement.x || ny !== d.placement.y) {
      d.placement = { ...d.placement, x: nx, y: ny };
      d.moved = true;
    }
    const chk = checkPlacement(d.placement, others);
    d.valid = chk.ok && d.onBoard && !d.overDrawer;
    d.reason = d.overDrawer ? undefined : chk.reason;
  }

  onTouchUp(id: number, x: number, y: number) {
    const pressed = this.pressed.get(id);
    if (pressed) {
      this.pressed.delete(id);
      const r = this.buttonRect(pressed);
      if (r && inRect(r, x, y, 14)) this.activate(pressed);
    }
    if (this.primary === id) this.primary = null;
    const d = this.drag;
    if (!d || d.pointer !== id) return;
    this.drag = null;
    const current = this.placements();
    if (d.kind === 'new') {
      if (d.valid) {
        this.commit([...current, d.placement]);
        this.selectedId = d.placement.id;
        audio.play('wood', 0.8);
        audio.haptic('medium');
      } else if (!d.overDrawer) {
        this.flash(d.reason ?? 'Drop it on the playfield');
        audio.haptic('error');
      }
      return;
    }
    if (d.kind === 'move' && d.overDrawer && d.orig) {
      this.commit(current.filter((p) => p.id !== d.placement.id));
      this.selectedId = null;
      audio.play('switch');
      audio.haptic('light');
      return;
    }
    if (!d.moved) return;
    if (d.valid) {
      this.commit(current.map((p) => (p.id === d.placement.id ? d.placement : p)));
      audio.play(d.kind === 'rotate' ? 'switch' : 'wood', 0.7);
      audio.haptic('light');
    } else {
      this.flash(d.reason ?? 'Does not fit there');
      audio.haptic('error');
    }
  }

  private buttonRect(id: string): Rect | null {
    const pl = this.pl;
    const i = EDIT_BUTTONS.indexOf(id as EditButton);
    if (i >= 0) return pl.editButtons[i];
    switch (id) {
      case 'pause':
        return this.hl.pause;
      case 'test':
        return pl.test;
      case 'release':
        return pl.release;
      case 'flipL':
        return pl.flipL;
      case 'flipR':
        return pl.flipR;
      case 'speed':
        return pl.speed;
      case 'reset':
        return pl.centerButton;
    }
    return null;
  }

  private activate(id: string) {
    const st = useGame.getState();
    switch (id) {
      case 'pause':
        st.setPaused(true);
        return;
      case 'speed':
        st.setSpeed(st.settings.speed === 1 ? 2 : 1);
        audio.play('switch');
        return;
      case 'reset':
        this.endTest();
        audio.play('switch');
        return;
      case 'flipL':
      case 'flipR':
        return;
      case 'undo': {
        const prev = this.undoStack.pop();
        if (prev) {
          st.setPlacements(prev);
          if (this.selectedId && !prev.some((p) => p.id === this.selectedId)) this.selectedId = null;
          audio.play('switch');
        }
        return;
      }
      case 'rotL':
        this.editSelected((p) => ({ ...p, rot: normDeg(p.rot - ROTATION_STEP) }));
        return;
      case 'rotR':
        this.editSelected((p) => ({ ...p, rot: normDeg(p.rot + ROTATION_STEP) }));
        return;
      case 'mirror': {
        const sel = this.selected();
        if (sel && DEFS[sel.type].mirrorable) this.editSelected((p) => ({ ...p, mirror: !p.mirror }));
        return;
      }
      case 'auto': {
        const sel = this.selected();
        if (sel && DEFS[sel.type].autoToggle) this.editSelected((p) => ({ ...p, auto: !p.auto }));
        return;
      }
      case 'stow': {
        const sel = this.selected();
        if (sel) {
          this.commit(this.placements().filter((p) => p.id !== sel.id));
          this.selectedId = null;
          audio.play('switch');
        }
        return;
      }
      case 'test':
        if (this.sim) this.endTest();
        else this.startTest();
        return;
      case 'release': {
        const v = validateLayout(this.placements());
        if (!v.ok) {
          this.flash(v.reason ?? 'Fix the machine first');
          return;
        }
        st.startRound();
        return;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Debug

  debugSpawnMarble() {
    if (this.sim) this.sim.spawnTestMarble();
    else this.startTest();
  }

  // -------------------------------------------------------------------------
  // Rendering

  private render() {
    const l = this.layout;
    const st = useGame.getState();
    const rec = Skia.PictureRecorder();
    const canvas = rec.beginRecording(rect(0, 0, l.W, l.H));
    const sim = this.sim;
    const building = st.phase === 'build' && !sim;

    // ---- Playfield contents
    canvas.save();
    canvas.clipRRect(rrect(l.board.x, l.board.y, l.board.w, l.board.h, 4), ClipOp.Intersect, true);
    if (building) canvas.drawPicture(this.grid);
    canvas.translate(l.board.x, l.board.y);
    canvas.scale(l.ppm, l.ppm);

    // decorative gears in the aprons
    drawGear(canvas, 1.05, 13.2, 0.55, 12, this.gearAngle);
    drawGear(canvas, 1.95, 13.65, 0.36, 9, -this.gearAngle * 1.5 + 10);
    drawGear(canvas, WORLD_W - 1.05, 13.2, 0.55, 12, -this.gearAngle);
    drawGear(canvas, WORLD_W - 1.95, 13.65, 0.36, 9, this.gearAngle * 1.5 + 10);

    FIXED_PEGS.forEach((pg, i) => drawFixedPeg(canvas, pg.x, pg.y, sim ? sim.fixedPegGlow[i] : 0));

    const drag = this.drag;
    if (sim) {
      for (const rt of sim.comps) drawComponent(canvas, rt.p, rt);
    } else {
      for (const p of this.placements()) {
        if (drag && drag.kind !== 'new' && drag.placement.id === p.id) continue;
        drawComponent(canvas, p, null);
      }
      if (drag && drag.kind !== 'new' && !drag.overDrawer) this.drawCandidate(canvas, drag.placement, drag.valid);
      else if (drag && drag.kind === 'move' && drag.overDrawer) this.drawCandidate(canvas, drag.placement, false, 0.35);
      const sel = this.selected();
      if (sel && !(drag && drag.kind === 'move' && drag.overDrawer)) {
        const shown = drag && drag.placement.id === sel.id ? drag.placement : sel;
        this.drawSelection(canvas, shown, drag ? drag.valid : true);
      }
    }

    if (sim) {
      for (const m of sim.marbles.values()) {
        if (m.transit) {
          drawMarble(canvas, m.x, m.y, 0.6);
          canvas.drawCircle(m.x, m.y, 0.22, fill('#9fd8d8', 0.25));
        } else {
          drawTrail(canvas, m.trail);
        }
      }
      for (const m of sim.marbles.values()) if (!m.transit) drawMarble(canvas, m.x, m.y);
    }
    this.particles.drawWorld(canvas);
    if (st.settings.showColliders) this.drawColliders(canvas);
    canvas.restore();

    // new part being dragged from the drawer (can hover over the panel)
    if (drag && drag.kind === 'new') {
      canvas.save();
      canvas.translate(l.board.x, l.board.y);
      canvas.scale(l.ppm, l.ppm);
      this.drawCandidate(canvas, drag.placement, drag.valid, drag.onBoard ? 0.95 : 0.55);
      canvas.restore();
    }

    this.particles.drawText(canvas, l, this.fonts);

    // ---- Dispenser globe
    const reserve = sim ? sim.reserve : marblesForRound(st.run.upgrades);
    drawDispenserGlobe(canvas, DISPENSER.x, reserve, this.fonts, l.ppm, l.board.x, l.board.y, 0);

    // ---- HUD
    drawHud(
      canvas,
      this.hl,
      {
        round: st.run.round,
        displayScore: this.displayScore,
        target: targetForRound(st.run.round),
        score: sim ? sim.score : 0,
        pausePressed: this.isPressed('pause'),
      },
      this.fonts,
    );

    // ---- Panel
    if (sim) this.drawSimPanel(canvas, sim);
    else this.drawBuildPanel(canvas);

    this.picture.value = rec.finishRecordingAsPicture();
  }

  private isPressed(id: string) {
    for (const v of this.pressed.values()) if (v === id) return true;
    return false;
  }

  private drawCandidate(canvas: SkCanvas, p: Placement, valid: boolean, alpha = 0.9) {
    canvas.saveLayer(fill('#000000', alpha));
    drawComponent(canvas, p, null);
    canvas.restore();
    const poly = footprintPoly(p, 0.05);
    const outline = path((b) => b.addPoly(poly.map((v) => Skia.Point(v.x, v.y)), true));
    const col = valid ? C.mint : C.danger;
    canvas.drawPath(outline, stroke(col, 2 / this.layout.ppm, 0.9));
    if (!valid) canvas.drawPath(outline, fill(C.danger, 0.15));
  }

  private drawSelection(canvas: SkCanvas, p: Placement, valid: boolean) {
    const ppm = this.layout.ppm;
    const col = valid ? C.mint : C.danger;
    const poly = footprintPoly(p, 0.08);
    const outline = path((b) => b.addPoly(poly.map((v) => Skia.Point(v.x, v.y)), true));
    canvas.drawPath(outline, glowStroke(col, 0.7, 3 / ppm, 4 / ppm));
    canvas.drawPath(outline, stroke(col, 2 / ppm));
    const f = DEFS[p.type].footprint;
    const top = toWorld(p, 0, -(f.h / 2 + 0.08));
    const h = this.rotationHandle(p);
    canvas.drawLine(top.x, top.y, h.x, h.y, stroke(col, 1.5 / ppm));
    // orientation chevron
    const tip = toWorld(p, 0, -(f.h / 2 + 0.2));
    const l1 = toWorld(p, -0.15, -(f.h / 2 + 0.05));
    const r1 = toWorld(p, 0.15, -(f.h / 2 + 0.05));
    canvas.drawPath(path((b) => b.moveTo(l1.x, l1.y).lineTo(tip.x, tip.y).lineTo(r1.x, r1.y)), stroke(col, 2 / ppm));
    // rotation knob
    const kr = Math.max(0.2, 11 / ppm);
    canvas.drawCircle(h.x, h.y, kr * 1.15, glowStroke(col, 0.6, 3 / ppm, 3 / ppm));
    canvas.drawCircle(h.x, h.y, kr, fill(C.brass));
    canvas.drawCircle(h.x, h.y, kr, stroke(col, 2 / ppm));
    canvas.drawPath(
      path((b) => b.addArc(rect(h.x - kr * 0.55, h.y - kr * 0.55, kr * 1.1, kr * 1.1), -40, 260)),
      stroke(C.ink, 1.6 / ppm),
    );
  }

  private drawColliders(canvas: SkCanvas) {
    let sim = this.sim;
    if (!sim) {
      const placements = this.placements();
      const key = JSON.stringify(placements);
      if (!this.colliderSim || this.colliderSim.key !== key) {
        const { run } = useGame.getState();
        this.colliderSim = { key, sim: new Simulation({ placements, upgrades: run.upgrades, mode: 'test', marbles: 0 }) };
      }
      sim = this.colliderSim.sim;
    }
    const lw = 1.2 / this.layout.ppm;
    for (let b = sim.world.getBodyList(); b; b = b.getNext()) {
      for (let f = b.getFixtureList(); f; f = f.getNext()) {
        const col = f.isSensor() ? '#ffd400' : b.isDynamic() ? '#ff4fd8' : '#4fd8ff';
        const sh = f.getShape() as any;
        const type = f.getType();
        if (type === 'circle') {
          const c = b.getWorldPoint(sh.getCenter());
          canvas.drawCircle(c.x, c.y, sh.getRadius(), stroke(col, lw));
        } else if (type === 'polygon') {
          const vs = (sh.m_vertices as { x: number; y: number }[]).map((v) => b.getWorldPoint(v));
          canvas.drawPath(path((pb) => pb.addPoly(vs.map((v) => Skia.Point(v.x, v.y)), true)), stroke(col, lw));
        } else if (type === 'edge') {
          const a = b.getWorldPoint(sh.m_vertex1);
          const c = b.getWorldPoint(sh.m_vertex2);
          canvas.drawLine(a.x, a.y, c.x, c.y, stroke(col, lw));
        }
      }
    }
  }

  private drawBuildPanel(canvas: SkCanvas) {
    const st = useGame.getState();
    const pl = this.pl;
    const fonts = this.fonts;
    const sel = this.selected();
    const d = this.drag;

    // info line
    if (d && d.kind === 'move' && d.overDrawer) drawInfoText(canvas, pl.info, 'Release to return this part to the drawer', fonts, C.mint);
    else if (d && !d.valid && d.reason) drawInfoText(canvas, pl.info, d.reason, fonts, C.danger);
    else if (this.message) drawInfoText(canvas, pl.info, this.message.text, fonts, this.message.color);
    else if (d && d.kind === 'new') drawInfoText(canvas, pl.info, DEFS[d.placement.type].blurb, fonts, C.cream, DEFS[d.placement.type].name);
    else if (sel) {
      let extra = '';
      if (sel.type === 'flipper') extra = sel.auto ? ' Auto mode ON.' : ' Manual mode.';
      drawInfoText(canvas, pl.info, DEFS[sel.type].blurb + extra, fonts, C.cream, DEFS[sel.type].name);
    } else drawInfoText(canvas, pl.info, 'Drag parts onto the board. Tap a part to edit it.', fonts, C.creamDark);

    // edit buttons
    const has = !!sel;
    const def = sel ? DEFS[sel.type] : null;
    EDIT_BUTTONS.forEach((b, i) => {
      const r = pl.editButtons[i];
      const look = { pressed: this.isPressed(b), enabled: true, lit: false };
      switch (b) {
        case 'undo':
          look.enabled = this.undoStack.length > 0;
          brassRoundButton(canvas, r, look, (cx, cy, s, c) => icons.undo(canvas, cx, cy, s, c));
          break;
        case 'rotL':
          look.enabled = has;
          brassRoundButton(canvas, r, look, (cx, cy, s, c) => icons.rot(canvas, cx, cy, s, c, -1));
          break;
        case 'rotR':
          look.enabled = has;
          brassRoundButton(canvas, r, look, (cx, cy, s, c) => icons.rot(canvas, cx, cy, s, c, 1));
          break;
        case 'mirror':
          look.enabled = !!def?.mirrorable;
          look.lit = !!sel?.mirror;
          brassRoundButton(canvas, r, look, (cx, cy, s, c) => icons.mirror(canvas, cx, cy, s, c));
          break;
        case 'auto':
          look.enabled = !!def?.autoToggle;
          look.lit = !!sel?.auto && !!def?.autoToggle;
          brassRoundButton(canvas, r, look, (cx, cy, s, c) => icons.text(fonts, 'AUTO')(canvas, cx, cy, s, c));
          break;
        case 'stow':
          look.enabled = has;
          brassRoundButton(canvas, r, look, (cx, cy, s, c) => icons.stow(canvas, cx, cy, s, c));
          break;
      }
    });

    brassPlateButton(canvas, pl.test, { pressed: this.isPressed('test') }, 'TEST', fonts, '1 marble');

    // drawer
    const dr = pl.drawer;
    canvas.drawRRect(rrect(dr.x, dr.y, dr.w, dr.h, 8), fill('#120804', 0.9));
    canvas.drawRRect(rrect(dr.x, dr.y, dr.w, dr.h, 8), stroke(C.brass, 1.5));
    const types = this.drawerTypes();
    const avail = availableCounts(st.run);
    drawerTiles(dr, types.length).forEach((r, i) => {
      drawDrawerTile(canvas, r, types[i], avail[types[i]], fonts, !!d && d.kind === 'new' && d.placement.type === types[i]);
    });
    // drawer pull handle
    const hx = dr.x + dr.w / 2;
    canvas.drawRRect(rrect(hx - 16, dr.y + dr.h - 4, 32, 5, 2.5), fill(C.brass));

    brassPlateButton(canvas, pl.release, { pressed: this.isPressed('release') }, 'RELEASE', fonts, `Round ${st.run.round}`, 'red');
  }

  private drawSimPanel(canvas: SkCanvas, sim: Simulation) {
    const st = useGame.getState();
    const pl = this.pl;
    const fonts = this.fonts;
    const info = pl.info;

    // combo / multiplier strip
    const glow = this.comboFlash;
    if (glow > 0) canvas.drawRRect(rrect(info.x, info.y, info.w, info.h, 6), glowPaint('#ffd36b', glow * 0.6, 6));
    const base = info.y + info.h / 2 + 5;
    const f = fonts.display(14);
    canvas.drawText(`Combo ${sim.combo}`, info.x + 10, base, fill(sim.combo >= 10 ? '#ffe39a' : C.cream), f);
    const remaining = Math.max(0, (this.simKind === 'test' ? 25 : 90) - sim.time);
    const mm = Math.floor(remaining / 60);
    const ss = Math.floor(remaining % 60)
      .toString()
      .padStart(2, '0');
    textCentered(canvas, this.simKind === 'test' ? `Test run  ${mm}:${ss}` : `${mm}:${ss}`, info.x + info.w / 2, base, fonts.body(13), fill(C.creamDark));
    const mult = sim.multiplier;
    const ml = `×${mult.toFixed(1)}`;
    const mf = fonts.display(16 + Math.min(6, (mult - 1) * 3));
    const mw = mf.getTextWidth(ml);
    if (mult > 1) canvas.drawCircle(info.x + info.w - 12 - mw / 2, base - 5, 14 + mult * 2, glowPaint('#ffb84a', 0.25 + glow * 0.4, 8));
    canvas.drawText(ml, info.x + info.w - 10 - mw, base + 1, fill(mult > 1 ? '#ffe39a' : C.cream), mf);
    if (sim.bellBoost > 0) {
      const bl = `Bell +${sim.bellBoost.toFixed(1)}`;
      const bf = fonts.body(11);
      canvas.drawText(bl, info.x + info.w - 16 - mw - bf.getTextWidth(bl), base, fill(C.brassLight), bf);
    }

    const hasFlippers = sim.comps.some((c) => c.p.type === 'flipper');
    drawFlipButton(canvas, pl.flipL, this.isPressed('flipL'), hasFlippers, 'left', fonts);
    drawFlipButton(canvas, pl.flipR, this.isPressed('flipR'), hasFlippers, 'right', fonts);
    drawReserveTube(canvas, pl.reserve, sim.reserve, sim.activeCount, fonts);
    if (this.simKind === 'test') {
      drawSpeedLever(canvas, pl.speed, 1, false, fonts);
      canvas.drawRRect(rrect(pl.speed.x, pl.speed.y + 4, pl.speed.w, pl.speed.h - 8, 8), fill('#000000', 0.45));
      brassPlateButton(canvas, pl.centerButton, { pressed: this.isPressed('reset') }, 'RESET', fonts);
    } else {
      drawSpeedLever(canvas, pl.speed, st.settings.speed, this.isPressed('speed'), fonts);
      const cb = pl.centerButton;
      canvas.drawRRect(rrect(cb.x, cb.y + 4, cb.w, cb.h - 8, 8), fill('#000000', 0.3));
      canvas.drawRRect(rrect(cb.x, cb.y + 4, cb.w, cb.h - 8, 8), stroke(C.brass, 1, 0.6));
      textCentered(canvas, 'Score', cb.x + cb.w / 2, cb.y + cb.h * 0.42, fonts.body(11), fill(C.creamDark));
      textCentered(canvas, Math.round(this.displayScore).toLocaleString('en-US'), cb.x + cb.w / 2, cb.y + cb.h * 0.75, fonts.display(15), fill(C.cream));
    }
  }
}

function pointInPoly(x: number, y: number, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
