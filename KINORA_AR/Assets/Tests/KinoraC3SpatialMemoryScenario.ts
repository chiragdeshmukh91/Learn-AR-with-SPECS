/**
 * Done criterion 3 - Spatial memory ("Did I already do this?").
 * Card buttons and checkmark taps: REAL LEAF pinches (DefaultLeafInteractor.trigger
 * on Btn_* and on the runtime Checkmark_Medication_Hit / Checkmark_CombHair_Hit
 * Interactables). Turning back to the station: VIEW-WRITE (not a LEAF API).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {KinoraLeafKit, fmt} from "./KinoraLeafKit"

@component
export class KinoraC3SpatialMemoryScenario extends Scenario {
  async run(): Promise<void> {
    const t = new KinoraLeafKit(this, "C3")
    await t.waitForLensReady()
    await t.setView(0, 0)

    await t.tap("Btn_Start")
    t.k.setClockOverride("8:12")
    await t.tap("Btn_Yes")
    t.k.setClockOverride("8:20")
    await t.tap("Btn_Done") // CombHair -> Glasses
    t.log("clock overrides [API]: Medication 8:12, CombHair 8:20")
    t.check("Setup: completed", t.k.getCompletedSteps(), (e) => e.toEqual(["Medication", "CombHair"]))

    const cm = findSceneObjectByName("Checkmark_Medication")
    const posAtStart = cm.getTransform().getWorldPosition()
    t.check("Checkmark_Medication visible after task", t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(true))
    t.check("Checkmark_CombHair visible after task", t.k.isCheckmarkVisible("CombHair"), (e) => e.toBe(true))

    // Look away (toward the dressing table) and back: the checkmark must not follow the head.
    await t.setView(90, -20)
    await sleep(1200)
    const posLookingAway = cm.getTransform().getWorldPosition()
    t.check("Anchored: Checkmark_Medication moved (cm) while looking away", posLookingAway.distance(posAtStart), (e) => e.toBeLessThan(0.5))
    t.check("Anchored: still visible while looking away", t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(true))

    const hit = findSceneObjectByName("Checkmark_Medication_Hit")
    const hitPos = hit.getTransform().getWorldPosition()
    const look = await t.lookAt(hitPos)
    t.log(`Turned back to medication checkmark at ${fmt(hitPos)} (yaw=${look.yaw.toFixed(1)}, pitch=${look.pitch.toFixed(1)})`)
    await sleep(1000)
    const posBack = cm.getTransform().getWorldPosition()
    t.check("Anchored: Checkmark_Medication moved (cm) after turning back", posBack.distance(posAtStart), (e) => e.toBeLessThan(0.5))

    // Snapshot of state before opening the info card
    const stepBefore = t.k.getStepName()
    const doneBefore = JSON.stringify(t.k.getCompletedSteps())
    const statusBefore = t.k.getMedicationStatusText()
    const recBefore = JSON.stringify(t.k.getCompletionRecord("Medication"))

    // First pinch -> info card opens
    t.check("Info card closed before tap", t.k.isInfoCardOpen(), (e) => e.toBe(false))
    await t.tap("Checkmark_Medication_Hit")
    t.check("1st pinch on Checkmark_Medication_Hit: info card open", t.k.isInfoCardOpen(), (e) => e.toBe(true))
    t.check("Info card SceneObject enabled (real scene)", findSceneObjectByName("CheckmarkInfoCard").isEnabledInHierarchy, (e) => e.toBe(true))
    const info = t.k.getInfoCardTexts()
    t.log(`Info card texts: ${JSON.stringify(info)}`)
    t.check("Info card: task name", info.indexOf("Morning medication") >= 0, (e) => e.toBe(true))
    t.check("Info card: completion time 8:12", info.filter((s) => s.indexOf("8:12") >= 0).length, (e) => e.toBeGreaterThan(0))
    t.check("Info card: method 'You confirmed'", info.indexOf("You confirmed") >= 0, (e) => e.toBe(true))
    t.check("Info card: no /verif/i", info.filter((s) => /verif/i.test(s)), (e) => e.toEqual([]))
    const cardPos = findSceneObjectByName("CheckmarkInfoCard").getTransform().getWorldPosition()
    t.log(`Info card at ${fmt(cardPos)}; checkmark at ${fmt(posBack)}`)
    t.check("Info card opens beside the checkmark (cm)", cardPos.distance(posBack), (e) => e.toBeLessThan(35))

    // Opening never changes state
    t.check("Opening: step unchanged", t.k.getStepName(), (e) => e.toBe(stepBefore))
    t.check("Opening: completed unchanged", JSON.stringify(t.k.getCompletedSteps()), (e) => e.toBe(doneBefore))
    t.check("Opening: medication status unchanged", t.k.getMedicationStatusText(), (e) => e.toBe(statusBefore))
    t.check("Opening: record unchanged", JSON.stringify(t.k.getCompletionRecord("Medication")), (e) => e.toBe(recBefore))

    // Second pinch -> closes
    await t.tap("Checkmark_Medication_Hit")
    t.check("2nd pinch: info card closed", t.k.isInfoCardOpen(), (e) => e.toBe(false))
    t.check("Closing: step unchanged", t.k.getStepName(), (e) => e.toBe(stepBefore))
    t.check("Closing: completed unchanged", JSON.stringify(t.k.getCompletedSteps()), (e) => e.toBe(doneBefore))

    // Auto-hide (autoHideSec = 5) - re-open, wait, expect closed, state unchanged
    await t.tap("Checkmark_Medication_Hit")
    t.check("Re-open: info card open", t.k.isInfoCardOpen(), (e) => e.toBe(true))
    await sleep(6000)
    t.check("After 6 s: info card faded/closed", t.k.isInfoCardOpen(), (e) => e.toBe(false))
    t.check("After auto-hide: medication status unchanged", t.k.getMedicationStatusText(), (e) => e.toBe(statusBefore))

    // A second station (personal care) works the same way
    const hitC = findSceneObjectByName("Checkmark_CombHair_Hit").getTransform().getWorldPosition()
    await t.lookAt(hitC)
    await sleep(800)
    await t.tap("Checkmark_CombHair_Hit")
    const infoC = t.k.getInfoCardTexts()
    t.log(`CombHair info card texts: ${JSON.stringify(infoC)}`)
    t.check("CombHair info: task name", infoC.indexOf("Comb hair") >= 0, (e) => e.toBe(true))
    t.check("CombHair info: time 8:20", infoC.filter((s) => s.indexOf("8:20") >= 0).length, (e) => e.toBeGreaterThan(0))
    t.check("CombHair info: 'You confirmed'", infoC.indexOf("You confirmed") >= 0, (e) => e.toBe(true))
    t.check("CombHair info: step unchanged", t.k.getStepName(), (e) => e.toBe(stepBefore))
    t.releaseView()
  }
}
