/**
 * Done criterion 4 - Help without frustration (Help / Repeat / Wait / Resume).
 * All actions: REAL LEAF pinches on Btn_* (Btn_Help_Task, Btn_BackToStep,
 * Btn_Repeat, Btn_Wait, Btn_Resume). Read-back via KinoraMain getters.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {findSceneObjectByName} from "Leaf.lspkg/Utils/common/Utils"
import {KinoraLeafKit} from "./KinoraLeafKit"

@component
export class KinoraC4HelpRepeatWaitScenario extends Scenario {
  async run(): Promise<void> {
    const t = new KinoraLeafKit(this, "C4")
    await t.waitForLensReady()
    await t.setView(0, 0)

    await t.tap("Btn_Start")
    await t.tap("Btn_Yes")
    t.check("Setup: on CombHair", t.k.getStepName(), (e) => e.toBe("CombHair"))
    t.check("Setup: medication checkmark visible", t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(true))
    const progress = JSON.stringify(t.k.getCompletedSteps())

    const progressKept = (where: string) => {
      t.check(`${where}: step still CombHair`, t.k.getStepName(), (e) => e.toBe("CombHair"))
      t.check(`${where}: completed steps unchanged`, JSON.stringify(t.k.getCompletedSteps()), (e) => e.toBe(progress))
      t.check(`${where}: medication checkmark still visible`, t.k.isCheckmarkVisible("Medication"), (e) => e.toBe(true))
      t.check(`${where}: Checkmark_Medication SceneObject enabled (real scene)`, findSceneObjectByName("Checkmark_Medication").isEnabledInHierarchy, (e) => e.toBe(true))
      t.check(`${where}: medication still confirmed`, t.k.isMedicationConfirmed(), (e) => e.toBe(true))
    }

    // Help
    await t.tap("Btn_Help_Task")
    t.check("Help: state", t.k.getState(), (e) => e.toBe("Help"))
    t.check("Help: active card", t.k.getActiveCardName(), (e) => e.toBe("HelpCard"))
    const help = t.allTexts()
    t.log(`Help texts: ${JSON.stringify(help)}`)
    t.check("Help: reassurance text", help.indexOf("It's okay. Help is on the way.") >= 0, (e) => e.toBe(true))
    t.check("Help: ask-someone-nearby prompt", help.indexOf("Let someone nearby know you'd like help.") >= 0, (e) => e.toBe(true))
    t.check("Help: return button label", t.k.getVisibleButtonLabels(), (e) => e.toEqual(["Back to my step"]))
    t.checkNoForbiddenWording("Help card")
    progressKept("During Help")
    await t.tap("Btn_BackToStep")
    t.check("Back: state CombHair", t.k.getState(), (e) => e.toBe("CombHair"))
    t.check("Back: task card again", t.k.getActiveCardName(), (e) => e.toBe("TaskCard"))
    progressKept("After Help -> Back")

    // Repeat
    const rc = t.k.getRepeatCount()
    await t.tap("Btn_Repeat")
    t.check("Repeat: repeat count +1", t.k.getRepeatCount() - rc, (e) => e.toBe(1))
    t.check("Repeat: same instruction", t.k.getCurrentInstruction(), (e) => e.toBe("Let's comb your hair"))
    t.check("Repeat: state CombHair (no overlay)", t.k.getState(), (e) => e.toBe("CombHair"))
    t.check("Repeat: spoken instruction is the current step", t.k.getLastSpokenStep(), (e) => e.toBe("CombHair"))
    progressKept("After Repeat")

    // Wait / Resume
    t.check("Task card: Wait offered as secondary", t.k.getSecondaryButtonLabels(), (e) => e.toEqual(["Wait"]))
    await t.tap("Btn_Wait")
    t.check("Wait: state", t.k.getState(), (e) => e.toBe("Wait"))
    t.check("Wait: active card", t.k.getActiveCardName(), (e) => e.toBe("WaitCard"))
    const wait = t.allTexts()
    t.log(`Wait texts: ${JSON.stringify(wait)}`)
    t.check("Wait: 'Take your time' shown", wait.indexOf("Take your time") >= 0, (e) => e.toBe(true))
    t.check("Wait: Resume offered", t.k.getVisibleButtonLabels(), (e) => e.toEqual(["Resume"]))
    t.check("Wait: Btn_Resume enabled (real scene)", t.isInteractableEnabled("Btn_Resume"), (e) => e.toBe(true))
    t.checkNoForbiddenWording("Wait card")
    progressKept("During Wait")
    await t.tap("Btn_Resume")
    t.check("Resume: state CombHair", t.k.getState(), (e) => e.toBe("CombHair"))
    progressKept("After Resume")

    // Still able to continue normally afterwards
    await t.tap("Btn_Done")
    t.check("Continue after Help/Repeat/Wait: advanced to Glasses", t.k.getStepName(), (e) => e.toBe("Glasses"))
    t.check("Continue: completed", t.k.getCompletedSteps(), (e) => e.toEqual(["Medication", "CombHair"]))
    t.releaseView()
  }
}
