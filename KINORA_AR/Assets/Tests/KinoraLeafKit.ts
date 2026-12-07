/**
 * KinoraLeafKit.ts - shared helpers for the KINORA LEAF scenarios (test-only).
 *
 * Interaction paths (every helper logs which one it used):
 *  - tap(objName)   : REAL LEAF pinch. DefaultLeafInteractor.trigger() on the
 *                     InteractionKit Interactable of the named SceneObject (UIKit
 *                     Btn_* buttons and Checkmark_<Step>_Hit). Drives hover ->
 *                     trigger start -> trigger end through InteractionKit.
 *  - api.*          : KinoraMain public test API (read-only getters, plus
 *                     pressButton for the "hidden label" guard check only).
 *  - view.*         : turns the seated view by writing the world rotation of
 *                     KINORA_SeatRig/Camera Object from inside the lens (the
 *                     same transform write LEAF's IK HeadController uses).
 *                     LEAF has no public mouse-look API, so this is NOT a
 *                     LEAF interactor action and is labelled VIEW-WRITE.
 */
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {KinoraMain} from "../Scripts/KinoraMain"

export const PANES = ["GreetingCard", "TaskCard", "MedicationCard", "WaitCard", "HelpCard", "FinishCard"]
export const CUES = ["Cue_Medication", "Cue_CombHair", "Cue_Glasses", "Cue_GetDressed"]
export const FAILURE_WORDS = /wrong|fail|error|missed|mistake|late|incorrect|overdue/i
export const VERIFY_WORDS = /verif/i

export class KinoraLeafKit {
  readonly k: KinoraMain
  readonly interactor: DefaultLeafInteractor
  readonly cam: SceneObject
  private tag: string
  private holdRot: quat | null = null
  private failures = 0

  constructor(private owner: BaseScriptComponent, tag: string) {
    this.tag = tag
    const root = findSceneObjectByName("KINORA")
    if (!root) throw new Error("SceneObject KINORA not found")
    const k = root.getComponent(KinoraMain.getTypeName()) as KinoraMain
    if (!k) throw new Error("KinoraMain component not found on KINORA")
    this.k = k
    const rig = findSceneObjectByName("KINORA_SeatRig")
    if (!rig || rig.getChildrenCount() < 1) throw new Error("KINORA_SeatRig/Camera Object not found")
    this.cam = rig.getChild(0)
    this.interactor = new DefaultLeafInteractor("KinoraLeafInteractor")
    // Keep a VIEW-WRITE rotation applied every frame (device tracking may write first).
    owner.createEvent("UpdateEvent").bind(() => this.applyHold())
    owner.createEvent("LateUpdateEvent").bind(() => this.applyHold())
  }

  log(msg: string): void {
    print(`[KINORA-LEAF][${this.tag}] ${msg}`)
  }

  /** Logged assertion: prints the observed value, then asserts with LEAF expect(). */
  check(label: string, actual: any, assert: (e: ReturnType<typeof expect>) => void): void {
    const shown = typeof actual === "string" ? JSON.stringify(actual) : JSON.stringify(actual)
    try {
      assert(expect(actual, label))
      this.log(`CHECK PASS | ${label} | observed=${shown}`)
    } catch (e) {
      this.failures++
      this.log(`CHECK FAIL | ${label} | observed=${shown} | ${e}`)
      throw e
    }
  }

  /** Soft check: logs PASS/FAIL but never throws (used for findings we report, not gate on). */
  observe(label: string, actual: any, ok: boolean): boolean {
    this.log(`${ok ? "OBSERVE OK" : "OBSERVE FINDING"} | ${label} | observed=${JSON.stringify(actual)}`)
    return ok
  }

  async waitForLensReady(): Promise<void> {
    await sleep(1500)
    await waitUntil(
      () => this.k.getActiveCardName() === "GreetingCard" && !!findInteractableByName("Btn_Start", undefined, true),
      10000,
      () => `card=${this.k.getActiveCardName()}`,
    )
    this.log(`lens ready: state=${this.k.getState()} card=${this.k.getActiveCardName()}`)
  }

  /** REAL LEAF pinch on the enabled Interactable named objName. */
  async tap(objName: string, settleMs: number = 400): Promise<void> {
    const target = findInteractableByName(objName, undefined, true)
    if (!target) throw new Error(`Interactable "${objName}" not found or not enabled (state=${this.k.getState()}, card=${this.k.getActiveCardName()})`)
    const before = this.k.getState()
    await this.interactor.trigger(target)
    await sleep(settleMs)
    this.log(`TAP[LEAF DefaultLeafInteractor.trigger] ${objName}: state ${before} -> ${this.k.getState()}`)
  }

  isInteractableEnabled(objName: string): boolean {
    return !!findInteractableByName(objName, undefined, true)
  }

  enabledPaneNames(): string[] {
    const out: string[] = []
    for (const n of PANES) {
      const o = findSceneObjectByName(n)
      if (o && o.isEnabledInHierarchy) out.push(n)
    }
    return out
  }

  /** Enabled Btn_* objects (with an enabled Interactable) under the given pane. */
  enabledButtonsIn(paneName: string): string[] {
    const pane = findSceneObjectByName(paneName)
    const out: string[] = []
    if (!pane) return out
    const walk = (o: SceneObject) => {
      if (o.name.indexOf("Btn_") === 0 && this.isInteractableEnabled(o.name) && o.isEnabledInHierarchy) out.push(o.name)
      for (let i = 0; i < o.getChildrenCount(); i++) walk(o.getChild(i))
    }
    walk(pane)
    return out
  }

  enabledCueObjects(): string[] {
    const out: string[] = []
    for (const n of CUES) {
      const o = findSceneObjectByName(n)
      if (o && o.isEnabledInHierarchy) out.push(n)
    }
    return out
  }

  allTexts(): string[] {
    return this.k.getAllVisibleTexts()
  }

  /** Scans the current visible texts for forbidden wording. */
  checkNoForbiddenWording(where: string): void {
    const texts = this.allTexts()
    this.check(`${where}: no visible text matches /verif/i`, texts.filter((t) => VERIFY_WORDS.test(t)), (e) => e.toEqual([]))
    this.check(`${where}: no failure/pressure wording`, texts.filter((t) => FAILURE_WORDS.test(t)), (e) => e.toEqual([]))
  }

  // ---------------- VIEW-WRITE (not a LEAF API) ----------------

  camPos(): vec3 {
    return this.cam.getTransform().getWorldPosition()
  }

  private applyHold(): void {
    if (this.holdRot) this.cam.getTransform().setWorldRotation(this.holdRot)
  }

  /** Re-applies the held view pose synchronously (call right before a view-dependent query). */
  applyNow(): void {
    this.applyHold()
  }

  /** Runtime-only: pause the camera's DeviceTracking so a VIEW-WRITE pose is not overwritten. */
  private setTrackingEnabled(on: boolean): void {
    const tr = this.cam.getComponent("Component.DeviceTracking") as DeviceTracking
    if (tr && tr.enabled !== on) {
      tr.enabled = on
      this.log(`DeviceTracking on Camera Object ${on ? "re-enabled" : "paused (runtime only) for VIEW-WRITE"}`)
    }
  }

  /** Yaw (deg, +left) and pitch (deg, +up) of the seated view. */
  async setView(yawDeg: number, pitchDeg: number = 0): Promise<void> {
    const d2r = Math.PI / 180
    const rot = quat.angleAxis(yawDeg * d2r, vec3.up()).multiply(quat.angleAxis(pitchDeg * d2r, vec3.right()))
    this.setTrackingEnabled(false)
    this.holdRot = rot
    this.applyHold()
    await sleep(250)
    this.applyHold()
    const f = this.cam.getTransform().forward // LS forward = +Z of object; camera looks along -forward
    const look = f.uniformScale(-1)
    const gotYaw = Math.atan2(-look.x, -look.z) / d2r
    const gotPitch = Math.asin(Math.max(-1, Math.min(1, look.y))) / d2r
    this.log(`VIEW-WRITE yaw=${yawDeg.toFixed(1)} pitch=${pitchDeg.toFixed(1)} -> readback yaw=${gotYaw.toFixed(1)} pitch=${gotPitch.toFixed(1)}`)
  }

  /** Turns the view to look straight at a world point (yaw + pitch). */
  async lookAt(p: vec3): Promise<{yaw: number; pitch: number}> {
    const c = this.camPos()
    const d = p.sub(c)
    const yaw = (Math.atan2(-d.x, -d.z) * 180) / Math.PI
    const pitch = (Math.atan2(d.y, Math.sqrt(d.x * d.x + d.z * d.z)) * 180) / Math.PI
    await this.setView(yaw, pitch)
    return {yaw, pitch}
  }

  /** Bearing of a world point from the camera: yaw (deg, +left), pitch (deg, +up). */
  bearing(p: vec3): {yaw: number; pitch: number} {
    const c = this.camPos()
    const d = p.sub(c)
    return {
      yaw: (Math.atan2(-d.x, -d.z) * 180) / Math.PI,
      pitch: (Math.atan2(d.y, Math.sqrt(d.x * d.x + d.z * d.z)) * 180) / Math.PI,
    }
  }

  releaseView(): void {
    this.holdRot = null
    this.setTrackingEnabled(true)
  }
}

export function fmt(v: vec3): string {
  return `(${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`
}
