/**
 * Done criterion 1 - Guided morning routine.
 * Card buttons: REAL LEAF pinches (DefaultLeafInteractor.trigger on Btn_*).
 * Direction arrow / turning: VIEW-WRITE on the seated Camera Object (not a LEAF API).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {KinoraLeafKit, fmt} from "./KinoraLeafKit"
import {STEP_INSTRUCTIONS} from "../Scripts/KinoraSceneContracts"

const ALL_INSTRUCTIONS = [
  STEP_INSTRUCTIONS.Greeting,
  STEP_INSTRUCTIONS.Medication,
  STEP_INSTRUCTIONS.CombHair,
  STEP_INSTRUCTIONS.Glasses,
  STEP_INSTRUCTIONS.GetDressed,
  STEP_INSTRUCTIONS.Finish,
]

@component
export class KinoraC1GuidedRoutineScenario extends Scenario {
  async run(): Promise<void> {
    const t = new KinoraLeafKit(this, "C1")
    await t.waitForLensReady()
    await t.setView(0, 0)

    const stepChecks = async (step: string, cueObj: string | null) => {
      t.check(`${step}: step name`, t.k.getStepName(), (e) => e.toBe(step))
      t.check(`${step}: exactly one card pane enabled`, t.enabledPaneNames().length, (e) => e.toBe(1))
      const shown = t.allTexts().filter((s) => ALL_INSTRUCTIONS.indexOf(s) >= 0)
      t.check(`${step}: exactly one routine instruction visible`, shown, (e) => e.toEqual([STEP_INSTRUCTIONS[step]]))
      t.check(`${step}: getCurrentInstruction`, t.k.getCurrentInstruction(), (e) => e.toBe(STEP_INSTRUCTIONS[step]))
      await sleep(900) // cue fade (0.6 s)
      t.check(`${step}: getVisibleCueSteps`, t.k.getVisibleCueSteps(), (e) => e.toEqual(cueObj ? [step] : []))
      t.check(`${step}: enabled Cue_* SceneObjects`, t.enabledCueObjects(), (e) => e.toEqual(cueObj ? [cueObj] : []))
    }

    // Greeting
    t.check("Greeting: active card", t.k.getActiveCardName(), (e) => e.toBe("GreetingCard"))
    await stepChecks("Greeting", null)

    // Medication
    await t.tap("Btn_Start")
    await stepChecks("Medication", "Cue_Medication")
    const medCue = findSceneObjectByName("Cue_Medication").getTransform().getWorldPosition()
    const medB = t.bearing(medCue)
    t.log(`Cue_Medication at ${fmt(medCue)} bearing yaw=${medB.yaw.toFixed(1)} pitch=${medB.pitch.toFixed(1)} cam=${fmt(t.camPos())}`)
    await t.setView(0, 0)
    t.check("Medication @start view (-Z): arrow visible", t.k.isDirectionArrowVisible(), (e) => e.toBe(true))
    t.check("Medication @start view (-Z): arrow side", t.k.getDirectionSide(), (e) => e.toBe("right"))

    await t.tap("Btn_Yes")
    // CombHair: dressing table 90 deg left
    await stepChecks("CombHair", "Cue_CombHair")
    const combCue = findSceneObjectByName("Cue_CombHair").getTransform().getWorldPosition()
    const anchorPC = findSceneObjectByName("Anchor_PersonalCare").getTransform().getWorldPosition()
    const combB = t.bearing(combCue)
    t.log(`Cue_CombHair at ${fmt(combCue)} (Anchor_PersonalCare ${fmt(anchorPC)}) bearing yaw=${combB.yaw.toFixed(1)} pitch=${combB.pitch.toFixed(1)}`)
    t.check("CombHair: cue sits at its station (horizontal distance to Anchor_PersonalCare, cm)",
      Math.sqrt(Math.pow(combCue.x - anchorPC.x, 2) + Math.pow(combCue.z - anchorPC.z, 2)), (e) => e.toBeLessThan(50))
    await t.setView(0, 0)
    t.check("CombHair @start view (-Z): arrow visible (station out of view)", t.k.isDirectionArrowVisible(), (e) => e.toBe(true))
    t.check("CombHair @start view (-Z): arrow points left", t.k.getDirectionSide(), (e) => e.toBe("left"))
    // Turn toward it: yaw only (head level)
    await t.setView(combB.yaw, 0)
    t.check("CombHair: yaw-only turn toward station (head level, no looking down) hides arrow", t.k.isDirectionArrowVisible(), (e) => e.toBe(false))
    await sleep(900)
    t.check("CombHair: arrow has faded out while station is in forward view", t.k.getDirectionArrowFade(), (e) => e.toBeLessThan(0.05))
    // Turn away again: the arrow must come back, on the correct side.
    await t.setView(0, 0)
    await sleep(900)
    t.check("CombHair: arrow reappears after the station leaves the view", t.k.isDirectionArrowVisible(), (e) => e.toBe(true))
    t.check("CombHair: reappeared arrow fully faded in", t.k.getDirectionArrowFade(), (e) => e.toBeGreaterThan(0.95))
    t.check("CombHair: reappeared arrow still points left", t.k.getDirectionSide(), (e) => e.toBe("left"))
    // Edge of the view cone: hold the head with the station right on the boundary and
    // sample every 50 ms; the latched (hysteresis) state must not flicker.
    await t.setView(combB.yaw - 15, 0)
    let toggles = 0
    let prev = t.k.isDirectionArrowVisible()
    for (let i = 0; i < 20; i++) {
      await sleep(50)
      const cur = t.k.isDirectionArrowVisible()
      if (cur !== prev) toggles++
      prev = cur
    }
    t.check("CombHair: no arrow flicker with the station on the view edge (toggles in 1 s)", toggles, (e) => e.toBe(0))
    // Turn toward it and look at the cue (yaw + natural downward look)
    await t.lookAt(combCue)
    t.check("CombHair: looking at the station cue hides the arrow", t.k.isDirectionArrowVisible(), (e) => e.toBe(false))
    t.check("CombHair: side reads none when in view", t.k.getDirectionSide(), (e) => e.toBe("none"))
    await t.setView(0, 0)
    await sleep(800) // card re-center glide

    await t.tap("Btn_Done")
    await stepChecks("Glasses", "Cue_Glasses")
    await t.setView(0, 0)
    t.check("Glasses @start view: arrow visible", t.k.isDirectionArrowVisible(), (e) => e.toBe(true))
    t.check("Glasses @start view: arrow points left", t.k.getDirectionSide(), (e) => e.toBe("left"))

    await t.tap("Btn_Done")
    await stepChecks("GetDressed", "Cue_GetDressed")
    const wardCue = findSceneObjectByName("Cue_GetDressed").getTransform().getWorldPosition()
    const wb = t.bearing(wardCue)
    t.log(`Cue_GetDressed at ${fmt(wardCue)} bearing yaw=${wb.yaw.toFixed(1)} pitch=${wb.pitch.toFixed(1)}`)
    await t.setView(0, 0)
    t.observe("GetDressed @start view: arrow visible", t.k.isDirectionArrowVisible(), true)
    t.observe("GetDressed @start view: arrow side", t.k.getDirectionSide(), true)
    if (Math.abs(wb.yaw) > 20 && Math.abs(wb.yaw) < 165) {
      t.check("GetDressed @start view: arrow side matches wardrobe bearing", t.k.getDirectionSide(), (e) => e.toBe(wb.yaw > 0 ? "left" : "right"))
    }
    await t.lookAt(wardCue)
    t.check("GetDressed: looking at the wardrobe cue hides the arrow", t.k.isDirectionArrowVisible(), (e) => e.toBe(false))
    await t.setView(0, 0)
    await sleep(800)

    await t.tap("Btn_Done")
    t.check("Finish: step", t.k.getStepName(), (e) => e.toBe("Finish"))
    t.check("Finish: active card", t.k.getActiveCardName(), (e) => e.toBe("FinishCard"))
    const finishTexts = t.allTexts()
    t.check("Finish: a visible text starts with \"You're ready\"", finishTexts.filter((s) => s.indexOf("You're ready") === 0).length, (e) => e.toBeGreaterThan(0))
    t.log(`Finish texts: ${JSON.stringify(finishTexts)}`)
    await sleep(900)
    t.check("Finish: no cue visible", t.k.getVisibleCueSteps(), (e) => e.toEqual([]))
    t.check("Finish: no arrow", t.k.isDirectionArrowVisible(), (e) => e.toBe(false))
    t.check("Finish: completed steps in order", t.k.getCompletedSteps(), (e) => e.toEqual(["Medication", "CombHair", "Glasses", "GetDressed"]))
    t.releaseView()
  }
}
