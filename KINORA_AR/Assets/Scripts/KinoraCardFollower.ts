/**
 * KinoraCardFollower
 *
 * Owns:      the WORLD transform (position + yaw rotation) of its own SceneObject
 *            (MainCardAnchor). Acts as a lazy, yaw-only follower of the camera:
 *            the card stays put until the gaze drifts more than recenterAngleDeg
 *            away, then glides (ease-out cubic, no overshoot) back in front.
 * Expects:   cameraObject = the Camera SceneObject (DeviceTracking World).
 *            The card UI is a child of this object and faces the anchor's local +Z,
 *            so the anchor's +Z is oriented toward the eye (horizontal only).
 * Must not:  touch UI content (children, text, buttons, materials) or any other
 *            component. Only this SceneObject's transform is written.
 */
@component
export class KinoraCardFollower extends BaseScriptComponent {
  @input
  @hint("Camera Object (DeviceTracking World)")
  cameraObject: SceneObject;

  @input
  @hint("Card distance in front of the eye (cm)")
  distanceCm: number = 60;

  @input
  @hint("Card drop below eye height (cm)")
  belowEyeCm: number = 18;

  @input
  @hint("Yaw angle that triggers a re-center (deg)")
  recenterAngleDeg: number = 25;

  @input
  @hint("Re-center glide duration (s)")
  glideSec: number = 0.5;

  private ready: boolean = false;
  private selfTransform: Transform = null;
  private camTransform: Transform = null;

  private yawForward: vec3 = new vec3(0, 0, -1);

  private gliding: boolean = false;
  private glideT: number = 0;
  private startPos: vec3 = vec3.zero();
  private startRot: quat = quat.quatIdentity();

  private lastYawOffsetDeg: number = 0;

  onAwake(): void {
    if (!this.cameraObject) {
      print("[KinoraCardFollower] WARNING: cameraObject is not wired; card follower disabled.");
      return;
    }
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  private onStart(): void {
    this.selfTransform = this.getSceneObject().getTransform();
    this.camTransform = this.cameraObject.getTransform();
    this.ready = true;
    this.recenterNow();
  }

  // ---------------------------------------------------------------- public API

  /** Snap the card immediately to its target pose in front of the eye. */
  recenterNow(): void {
    if (!this.ready) {
      return;
    }
    this.updateYawForward();
    const pose = this.computeTarget();
    this.selfTransform.setWorldPosition(pose.pos);
    this.selfTransform.setWorldRotation(pose.rot);
    this.gliding = false;
    this.glideT = 0;
    this.lastYawOffsetDeg = 0;
  }

  /** True while a re-center glide is in progress. */
  isGliding(): boolean {
    return this.gliding;
  }

  /** Current world position of the card anchor. */
  getCardWorldPosition(): vec3 {
    if (!this.ready) {
      return this.getSceneObject().getTransform().getWorldPosition();
    }
    return this.selfTransform.getWorldPosition();
  }

  /** Current horizontal angle between the card direction and the gaze (deg). */
  getYawOffsetDeg(): number {
    return this.lastYawOffsetDeg;
  }

  // ---------------------------------------------------------------- internals

  private onUpdate(): void {
    if (!this.ready) {
      return;
    }
    this.updateYawForward();
    this.lastYawOffsetDeg = this.computeYawOffsetDeg();

    // The viewer's origin was re-established (e.g. the seat rig recentred at start):
    // the card is far from its intended distance, so place it again instead of stranding it.
    if (!this.gliding && this.isDisplaced()) {
      this.recenterNow();
      return;
    }

    if (!this.gliding) {
      if (this.lastYawOffsetDeg > this.recenterAngleDeg) {
        this.startGlide();
      } else {
        return;
      }
    }

    const dur = Math.max(0.0001, this.glideSec);
    this.glideT += getDeltaTime() / dur;
    const target = this.computeTarget();

    if (this.glideT >= 1) {
      this.selfTransform.setWorldPosition(target.pos);
      this.selfTransform.setWorldRotation(target.rot);
      this.gliding = false;
      this.glideT = 0;
      return;
    }

    const t = this.glideT;
    const e = 1 - Math.pow(1 - t, 3);
    this.selfTransform.setWorldPosition(vec3.lerp(this.startPos, target.pos, e));
    this.selfTransform.setWorldRotation(quat.slerp(this.startRot, target.rot, e));
  }

  private startGlide(): void {
    this.startPos = this.selfTransform.getWorldPosition();
    this.startRot = this.selfTransform.getWorldRotation();
    this.glideT = 0;
    this.gliding = true;
  }

  /** Horizontal projection of camera look direction (cameraTransform.back). */
  private updateYawForward(): void {
    const h = KinoraCardFollower.horizontal(this.camTransform.back);
    if (h) {
      this.yawForward = h;
    }
  }

  private computeTarget(): { pos: vec3; rot: quat } {
    const camPos = this.camTransform.getWorldPosition();
    const pos = camPos
      .add(this.yawForward.uniformScale(this.distanceCm))
      .add(new vec3(0, -this.belowEyeCm, 0));
    let toEye = KinoraCardFollower.horizontal(camPos.sub(pos));
    if (!toEye) {
      toEye = this.yawForward.uniformScale(-1);
    }
    const rot = quat.lookAt(toEye, vec3.up());
    return { pos: pos, rot: rot };
  }

  /** True when the card's horizontal distance from the eye is > 25 cm off its target. */
  private isDisplaced(): boolean {
    const d = this.selfTransform.getWorldPosition().sub(this.camTransform.getWorldPosition());
    const horiz = Math.sqrt(d.x * d.x + d.z * d.z);
    return Math.abs(horiz - this.distanceCm) > 25;
  }

  private computeYawOffsetDeg(): number {
    const camPos = this.camTransform.getWorldPosition();
    const cardDir = KinoraCardFollower.horizontal(this.selfTransform.getWorldPosition().sub(camPos));
    if (!cardDir) {
      return 0;
    }
    let d = cardDir.dot(this.yawForward);
    d = Math.max(-1, Math.min(1, d));
    return (Math.acos(d) * 180) / Math.PI;
  }

  /** Returns the normalized y=0 projection, or null when degenerate. */
  private static horizontal(v: vec3): vec3 | null {
    const h = new vec3(v.x, 0, v.z);
    const len = h.length;
    if (len < 1e-4) {
      return null;
    }
    return h.uniformScale(1 / len);
  }
}
