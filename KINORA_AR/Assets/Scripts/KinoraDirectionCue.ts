/**
 * KinoraDirectionCue
 *
 * Owns:
 *   - The off-screen direction cue: a softly breathing arrow at the left/right
 *     edge of the view plus a short prompt, shown only while the current target
 *     point is outside the horizontal view cone (yaw only, so a station low in
 *     front counts as "in view" without looking down). Fades out when in view;
 *     clearNow() hides it instantly (Help / Wait / Finish).
 *   - Per-frame pose of the arrow wrapper (arrowObject) and the prompt
 *     (promptObject), both camera-relative.
 *   - Cloned arrow materials (alpha via mainPass.baseColor).
 *
 * Expects:
 *   - Lives on the DirectionCue SceneObject (child of KINORA at origin).
 *   - cameraObject: the Specs camera; arrowObject: the arrow wrapper (the GLB
 *     prefab instance is a child and its transform is never touched);
 *     directionUI: KinoraDirectionUI on the DirectionPrompt object exposing
 *     setPrompt(text, side), setVisible(visible), setOpacity(alpha).
 *
 * Must not:
 *   - Create text components or import the UI kit (the prompt text lives in KinoraDirectionUI).
 *   - Call directionUI from onAwake (cross-component calls happen from OnStartEvent on).
 *   - Flash or move fast: only slow fades and a slow breath.
 */
import { KinoraDirectionUI } from "./KinoraDirectionUI";
import { KinoraTheme } from "./KinoraTheme";

const ARROW = requireAsset("../GeneratedMeshes/DirectionArrow.glb") as ObjectPrefab;

type CueSide = "left" | "right" | "none";

interface ViewState {
  hasTarget: boolean;
  outOfView: boolean;
  side: "left" | "right";
}

@component
export class KinoraDirectionCue extends BaseScriptComponent {
  @input
  @hint("Camera Object")
  cameraObject: SceneObject;

  @input
  @hint("DirectionArrow wrapper")
  arrowObject: SceneObject;

  @input
  @allowUndefined
  @hint("DirectionPrompt (has KinoraDirectionUI)")
  promptObject: SceneObject;

  @input
  @hint("KinoraDirectionUI component that renders the prompt text")
  directionUI: KinoraDirectionUI;

  @input
  @hint("Horizontal offset of the arrow from view center (cm, camera-local)")
  edgeOffsetXCm: number = 13;

  @input
  @hint("Vertical offset of the arrow (cm, camera-local)")
  arrowYOffsetCm: number = 4;

  @input
  @hint("Vertical offset of the prompt (cm, camera-local)")
  promptYOffsetCm: number = 4;

  @input
  @hint("Distance of the cue in front of the camera (cm)")
  distanceCm: number = 60;

  @input
  @hint("Horizontal half-angle of the view cone (degrees)")
  viewHalfAngleHDeg: number = 15;

  @input
  @hint("Hysteresis (deg): the arrow appears only beyond half-angle + this, and fades only inside half-angle - this")
  hysteresisDeg: number = 3;

  @input
  @hint("Unused: the in-view test is yaw-only (kept for scene compatibility)")
  viewHalfAngleVDeg: number = 17;

  @input
  @hint("Breathing period of the arrow (seconds)")
  breathePeriodSec: number = 3;

  @input
  @hint("Fade in/out duration (seconds)")
  fadeSec: number = 0.6;

  private ready: boolean = false;
  private started: boolean = false;
  private target: vec3 | null = null;
  private promptText: string = "";
  private fade: number = 0;
  private time: number = 0;
  private displaySide: "left" | "right" = "right";
  private lastPromptText: string | null = null;
  private lastPromptSide: "left" | "right" | null = null;
  private lastVisible: boolean | null = null;
  // Latched in/out-of-view state (with hysteresis) so the cue never flickers when the
  // station sits right on the edge of the forward view.
  private outLatched: boolean = false;

  private visuals: RenderMeshVisual[] = [];
  private baseColors: (vec4 | null)[] = [];
  private alphaSupported: boolean = false;
  private wrapperBaseScale: vec3 = vec3.one();

  onAwake(): void {
    if (!this.cameraObject) {
      print("[KinoraDirectionCue] WARNING: cameraObject not wired; cue disabled.");
      return;
    }
    if (!this.arrowObject) {
      print("[KinoraDirectionCue] WARNING: arrowObject not wired; cue disabled.");
      return;
    }
    if (!this.directionUI) {
      print("[KinoraDirectionCue] WARNING: directionUI not wired; cue disabled.");
      return;
    }

    if (this.arrowObject.getChildrenCount() === 0) {
      try {
        const holder = global.scene.createSceneObject("DirectionArrow_Visual");
        holder.setParent(this.arrowObject);
        ARROW.instantiate(holder);
      } catch (e) {
        print("[KinoraDirectionCue] WARNING: failed to instantiate arrow: " + e);
      }
    }

    this.visuals = [];
    this.collectVisuals(this.arrowObject);
    this.wrapperBaseScale = this.arrowObject.getTransform().getLocalScale();
    this.arrowObject.enabled = false;

    this.ready = true;
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  // ---------- public API ----------

  setTarget(worldPoint: vec3 | null, prompt: string): void {
    // A NEW target (next step) must not inherit the old arrow mid-fade: it would keep
    // pointing at the previous station for the fade-out. Hide now; it fades in fresh.
    const prev = this.target;
    const changed =
      (prev === null) !== (worldPoint === null) ||
      (prev !== null && worldPoint !== null && prev.distance(worldPoint) > 1);
    if (changed) {
      this.fade = 0;
      if (this.ready) this.arrowObject.enabled = false;
      if (this.started) {
        this.directionUI.setOpacity(0);
        this.directionUI.setVisible(false);
        this.lastVisible = false;
      }
    }
    this.target = worldPoint;
    this.promptText = prompt ?? "";
    if (changed) this.outLatched = false;
    if (this.ready && worldPoint) {
      const v = this.computeView(changed);
      if (changed) this.outLatched = v.outOfView;
      if (v.outOfView) this.displaySide = v.side;
    }
  }

  /** Removes the target and hides arrow + prompt in the same frame (no fade-out linger). */
  clearNow(): void {
    this.target = null;
    this.promptText = "";
    this.fade = 0;
    this.outLatched = false;
    if (!this.ready) return;
    this.arrowObject.enabled = false;
    if (this.started) {
      this.directionUI.setOpacity(0);
      this.directionUI.setVisible(false);
      this.lastVisible = false;
    }
  }

  isArrowVisible(): boolean {
    if (!this.ready) return false;
    const v = this.computeView();
    return v.hasTarget && v.outOfView;
  }

  /** Rendered fade level of the arrow (0 hidden .. 1 fully shown), i.e. what the user sees. */
  getFade(): number {
    return this.ready ? this.fade : 0;
  }

  getSide(): CueSide {
    if (!this.ready) return "none";
    const v = this.computeView();
    return v.hasTarget && v.outOfView ? v.side : "none";
  }

  // ---------- lifecycle ----------

  private onStart(): void {
    this.baseColors = [];
    this.alphaSupported = this.visuals.length > 0;
    for (const vis of this.visuals) {
      let base: vec4 | null = null;
      try {
        if (vis.mainMaterial) {
          vis.mainMaterial = vis.mainMaterial.clone();
          const c = vis.mainMaterial.mainPass.baseColor as vec4;
          if (c !== undefined && c !== null) {
            // Theme tint: soft mint arrow, keeping the authored alpha.
            const m = KinoraTheme.mint;
            base = new vec4(m.x, m.y, m.z, c.w);
            vis.mainMaterial.mainPass.baseColor = base;
          }
        }
      } catch (e) {
        base = null;
      }
      if (!base) this.alphaSupported = false;
      this.baseColors.push(base);
    }
    this.directionUI.setVisible(false);
    this.lastVisible = false;
    this.started = true;
  }

  private onUpdate(): void {
    if (!this.ready || !this.started) return;
    const dt = getDeltaTime();
    this.time += dt;

    const v = this.computeView();
    this.outLatched = v.hasTarget && v.outOfView;
    const out = this.outLatched;
    if (out) this.displaySide = v.side;

    const rate = this.fadeSec > 0 ? dt / this.fadeSec : 1;
    if (out) this.fade = Math.min(1, this.fade + rate);
    else this.fade = Math.max(0, this.fade - rate);

    const period = this.breathePeriodSec > 0 ? this.breathePeriodSec : 3;
    const b = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((2 * Math.PI * this.time) / period));
    const alpha = this.fade * b;
    const visible = this.fade > 0.01;

    const camT = this.cameraObject.getTransform();
    const camWorld = camT.getWorldTransform();
    const camRot = camT.getWorldRotation();
    const side = this.displaySide;

    if (visible) {
      const at = this.arrowObject.getTransform();
      const x = side === "right" ? this.edgeOffsetXCm : -this.edgeOffsetXCm;
      at.setWorldPosition(camWorld.multiplyPoint(new vec3(x, this.arrowYOffsetCm, -this.distanceCm)));
      at.setWorldRotation(camRot.multiply(quat.angleAxis(side === "left" ? Math.PI : 0, vec3.forward())));

      if (this.promptObject) {
        const pt = this.promptObject.getTransform();
        pt.setWorldPosition(camWorld.multiplyPoint(new vec3(0, this.promptYOffsetCm, -this.distanceCm)));
        pt.setWorldRotation(camRot);
      }
    }

    this.applyArrowAlpha(alpha);
    this.arrowObject.enabled = visible;

    if (this.lastVisible !== visible) {
      this.directionUI.setVisible(visible);
      this.lastVisible = visible;
    }
    this.directionUI.setOpacity(alpha);

    if (v.hasTarget && (this.promptText !== this.lastPromptText || side !== this.lastPromptSide)) {
      this.directionUI.setPrompt(this.promptText, side);
      this.lastPromptText = this.promptText;
      this.lastPromptSide = side;
    }
  }

  // ---------- helpers ----------

  /**
   * Yaw-only view test against the CAMERA's forward direction (head pose from device
   * tracking). Pitch is ignored on purpose: a station ahead but low on the table counts
   * as in view, so a seated person never has to look down to dismiss the cue.
   * Hysteresis around viewHalfAngleHDeg: once shown, the arrow stays until the station is
   * clearly inside the view (< half-angle - hysteresis); once hidden, it returns only when
   * the station is clearly outside (> half-angle + hysteresis). With `fresh` the latch is
   * ignored and the plain half-angle decides (used when a new step's target is set).
   */
  private computeView(fresh: boolean = false): ViewState {
    if (!this.target || !this.cameraObject) {
      return { hasTarget: false, outOfView: false, side: this.displaySide };
    }
    const camT = this.cameraObject.getTransform();
    const local = camT.getInvertedWorldTransform().multiplyPoint(this.target);
    const toDeg = 180 / Math.PI;
    const absYaw = Math.abs(Math.atan2(local.x, -local.z) * toDeg);
    const h = Math.max(0, this.hysteresisDeg);
    let outOfView: boolean;
    if (fresh) outOfView = absYaw > this.viewHalfAngleHDeg;
    else if (this.outLatched) outOfView = absYaw > this.viewHalfAngleHDeg - h;
    else outOfView = absYaw > this.viewHalfAngleHDeg + h;
    // Behind the person (|yaw| near 180) left/right is ambiguous: keep the side already
    // shown instead of flipping the arrow back and forth.
    let side: "left" | "right" = local.x >= 0 ? "right" : "left";
    if (absYaw > 165 && this.fade > 0.01) side = this.displaySide;
    return { hasTarget: true, outOfView, side };
  }

  private applyArrowAlpha(alpha: number): void {
    if (this.alphaSupported) {
      for (let i = 0; i < this.visuals.length; i++) {
        const base = this.baseColors[i];
        if (!base) continue;
        try {
          this.visuals[i].mainMaterial.mainPass.baseColor = new vec4(base.x, base.y, base.z, base.w * alpha);
        } catch (e) {
          this.alphaSupported = false;
          break;
        }
      }
    }
    if (!this.alphaSupported) {
      const s = Math.max(alpha, 0.001);
      this.arrowObject.getTransform().setLocalScale(this.wrapperBaseScale.uniformScale(s));
    }
  }

  private collectVisuals(obj: SceneObject): void {
    const comps = obj.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[];
    for (const c of comps) this.visuals.push(c);
    const n = obj.getChildrenCount();
    for (let i = 0; i < n; i++) this.collectVisuals(obj.getChild(i));
  }
}
