// KinoraSeatRig
// Owns:     the local position of its own SceneObject (KINORA_SeatRig, scene root),
//           lifted to (x, eyeHeightCm, z) so the seated viewer's eye sits above the floor.
//           With recenterOnStart, it also cancels the tracked head's horizontal start
//           offset during the first moments of the Lens, so the room is laid out around
//           wherever the seated person's head is when the Lens starts (the seated origin).
//           On Specs the tracking origin is already the start pose, so this is ~a no-op;
//           in a Lens Studio preview whose simulated head was walked away (WASD), it puts
//           the viewer back in the chair.
// Expects:  child Camera Object (DeviceTracking World); optionally wired as cameraObject,
//           whose LOCAL position is reset to (0,0,0) so the seated origin holds
//           (device tracking writes on top of it at runtime).
// Must not: call into any other ScriptComponent, subscribe to sibling events, or touch
//           any transform other than its own and the optional camera child.

@component
export class KinoraSeatRig extends BaseScriptComponent {
  @input
  @hint("Seated eye height above the floor (cm)")
  eyeHeightCm: number = 120;

  @input
  @allowUndefined
  @hint("Camera Object child; local position reset to 0")
  cameraObject: SceneObject;

  @input
  @hint("Lay the room out around the head's horizontal position when the Lens starts")
  recenterOnStart: boolean = true;

  @input
  @hint("How long after start the seated origin keeps settling (s)")
  recenterWindowSec: number = 0.5;

  private elapsed: number = 0;

  onAwake(): void {
    if (typeof this.eyeHeightCm !== "number" || !isFinite(this.eyeHeightCm)) {
      print("KinoraSeatRig: eyeHeightCm invalid, falling back to 120");
      this.eyeHeightCm = 120;
    }

    const t = this.getSceneObject().getTransform();
    const p = t.getLocalPosition();
    t.setLocalPosition(new vec3(p.x, this.eyeHeightCm, p.z));

    if (this.cameraObject && !isNull(this.cameraObject)) {
      this.cameraObject.getTransform().setLocalPosition(vec3.zero());
      if (this.recenterOnStart) {
        // Idempotent: the rig offset is derived from the camera's tracked LOCAL position,
        // so repeating it each frame of the settle window cannot drift.
        const upd = this.createEvent("UpdateEvent");
        upd.bind(() => {
          this.elapsed += getDeltaTime();
          this.recenter();
          if (this.elapsed >= Math.max(0, this.recenterWindowSec)) upd.enabled = false;
        });
      }
    }
  }

  private recenter(): void {
    if (!this.cameraObject || isNull(this.cameraObject)) return;
    const head = this.cameraObject.getTransform().getLocalPosition();
    this.getSceneObject().getTransform().setLocalPosition(new vec3(-head.x, this.eyeHeightCm, -head.z));
  }

  getEyeHeightCm(): number {
    return this.eyeHeightCm;
  }
}
