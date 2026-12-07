/**
 * Done criterion 2 - Medication safety.
 * Card buttons: REAL LEAF pinches (Btn_Start, Btn_NotYet, Btn_Help_Medication,
 * Btn_BackToStep, Btn_Yes). The "Done is not on the card" guard is checked two
 * ways: no enabled Btn_Done Interactable in the scene (real), and
 * KinoraMain.pressButton("Done") returning false (API).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {KinoraLeafKit, fmt} from "./KinoraLeafKit"

@component
export class KinoraC2MedicationSafetyScenario extends Scenario {
  async run(): Promise<void> {
    const t = new KinoraLeafKit(this, "C2")
    await t.waitForLensReady()
    await t.setView(0, 0)
    t.checkNoForbiddenWording("Greeting")

    await t.tap("Btn_Start")
    t.check("Medication: step", t.k.getStepName(), (e) => e.toBe("Medication"))
    t.check("Medication: active card", t.k.getActiveCardName(), (e) => e.toBe("MedicationCard"))
    t.check("Medication: main button labels", t.k.getVisibleButtonLabels(), (e) => e.toEqual(["Yes", "Not yet", "Help"]))
    t.check("Medication: secondary button labels (no Wait/Done)", t.k.getSecondaryButtonLabels(), (e) => e.toEqual([]))
    t.check("Medication: enabled Btn_* under MedicationCard (real scene)", t.enabledButtonsIn("MedicationCard"), (e) => e.toEqual(["Btn_Yes", "Btn_NotYet", "Btn_Help_Medication"]))
    t.check("Medication: Btn_Done Interactable is NOT enabled anywhere (real scene)", t.isInteractableEnabled("Btn_Done"), (e) => e.toBe(false))
    t.check("Medication: pressButton(\"Done\") returns false [API]", t.k.pressButton("Done"), (e) => e.toBe(false))
    t.check("Medication: after Done attempt, still Medication", t.k.getStepName(), (e) => e.toBe("Medication"))
    t.check("Medication: after Done attempt, not confirmed", t.k.isMedicationConfirmed(), (e) => e.toBe(false))
    t.checkNoForbiddenWording("Medication card")

    // Not yet
    await t.tap("Btn_NotYet")
    t.check("Not yet: pending", t.k.isMedicationPending(), (e) => e.toBe(true))
    t.check("Not yet: not confirmed", t.k.isMedicationConfirmed(), (e) => e.toBe(false))
    t.check("Not yet: status text", t.k.getMedicationStatusText(), (e) => e.toBe("Pending"))
    t.check("Not yet: step unchanged", t.k.getStepName(), (e) => e.toBe("Medication"))
    t.check("Not yet: no checkmark at Medication", t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(false))
    t.check("Not yet: Checkmark_Medication SceneObject disabled (real scene)", findSceneObjectByName("Checkmark_Medication").isEnabledInHierarchy, (e) => e.toBe(false))
    t.check("Not yet: completed steps empty", t.k.getCompletedSteps(), (e) => e.toEqual([]))
    t.check("Not yet: card still offers Yes / Not yet / Help", t.k.getVisibleButtonLabels(), (e) => e.toEqual(["Yes", "Not yet", "Help"]))
    const texts = t.allTexts()
    t.log(`Not yet visible texts: ${JSON.stringify(texts)}`)
    t.check("Not yet: calm message shown", texts.indexOf("That's okay. I'm here when you're ready.") >= 0, (e) => e.toBe(true))
    t.check("Not yet: pending status label visible", texts.indexOf("Pending") >= 0, (e) => e.toBe(true))
    t.checkNoForbiddenWording("After Not yet")

    // Time passing
    await sleep(5000)
    t.check("After 5 s: still pending", t.k.isMedicationPending(), (e) => e.toBe(true))
    t.check("After 5 s: still not confirmed", t.k.isMedicationConfirmed(), (e) => e.toBe(false))
    t.check("After 5 s: still Medication step", t.k.getStepName(), (e) => e.toBe("Medication"))
    t.check("After 5 s: still no checkmark", t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(false))

    // Help -> back
    await t.tap("Btn_Help_Medication")
    t.check("Help from Medication: state Help", t.k.getState(), (e) => e.toBe("Help"))
    t.check("Help: medication not confirmed", t.k.isMedicationConfirmed(), (e) => e.toBe(false))
    t.checkNoForbiddenWording("Help card")
    await t.tap("Btn_BackToStep")
    t.check("Back: state Medication", t.k.getState(), (e) => e.toBe("Medication"))
    t.check("Back: still pending", t.k.isMedicationPending(), (e) => e.toBe(true))
    t.check("Back: still not confirmed", t.k.isMedicationConfirmed(), (e) => e.toBe(false))
    t.check("Back: no checkmark", t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(false))

    // Yes
    t.k.setClockOverride("8:12")
    t.log("setClockOverride(\"8:12\") [API] so the time is deterministic")
    await t.tap("Btn_Yes")
    t.check("Yes: confirmed", t.k.isMedicationConfirmed(), (e) => e.toBe(true))
    t.check("Yes: no longer pending", t.k.isMedicationPending(), (e) => e.toBe(false))
    t.check("Yes: moved on to CombHair", t.k.getStepName(), (e) => e.toBe("CombHair"))
    t.check("Yes: checkmark visible at Medication", t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(true))
    const cm = findSceneObjectByName("Checkmark_Medication")
    t.check("Yes: Checkmark_Medication SceneObject enabled (real scene)", cm.isEnabledInHierarchy, (e) => e.toBe(true))
    const cmPos = cm.getTransform().getWorldPosition()
    const anchor = findSceneObjectByName("Anchor_Medication").getTransform().getWorldPosition()
    t.log(`Checkmark_Medication at ${fmt(cmPos)}, Anchor_Medication at ${fmt(anchor)}`)
    t.check("Yes: checkmark sits at the medication station (horizontal cm from Anchor_Medication)",
      Math.sqrt(Math.pow(cmPos.x - anchor.x, 2) + Math.pow(cmPos.z - anchor.z, 2)), (e) => e.toBeLessThan(40))
    const rec = t.k.getCompletionRecord("Medication")
    t.check("Yes: record method", rec ? rec.method : null, (e) => e.toBe("You confirmed"))
    t.check("Yes: record time", rec ? rec.time : null, (e) => e.toBe("8:12"))
    t.check("Yes: record task name", rec ? rec.taskName : null, (e) => e.toBe("Morning medication"))
    t.check("Yes: station status text", t.k.getMedicationStatusText(), (e) => e.toBe("You confirmed 8:12"))
    const after = t.allTexts()
    t.log(`After Yes visible texts: ${JSON.stringify(after)}`)
    t.check("Yes: station label 'You confirmed 8:12' visible", after.filter((s) => s.indexOf("You confirmed") >= 0 && s.indexOf("8:12") >= 0).length, (e) => e.toBeGreaterThan(0))
    t.checkNoForbiddenWording("After Yes")

    // Moving on never un-confirms or re-confirms anything else
    await t.tap("Btn_Done")
    t.check("After moving on (Done on CombHair): medication still confirmed exactly once", t.k.getCompletedSteps().filter((s) => s === "Medication").length, (e) => e.toBe(1))
    t.checkNoForbiddenWording("After moving on")
    t.releaseView()
  }
}
