/**
 * Done criterion 5 - Calm, accessible, uncluttered.
 * The view is never turned and nothing but card buttons is used: every action is
 * a REAL LEAF pinch on a Btn_* of the visible card. At every state it counts the
 * enabled panes, enabled main buttons (Btn_Wait counted as secondary only), and
 * enabled cues, from the real scene and from the KinoraMain getters.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {KinoraLeafKit, fmt} from "./KinoraLeafKit"

@component
export class KinoraC5CalmUnclutteredScenario extends Scenario {
  async run(): Promise<void> {
    const t = new KinoraLeafKit(this, "C5")
    await t.waitForLensReady()

    // Card placement at start (view untouched)
    const cam = t.camPos()
    const camT = t.cam.getTransform()
    const card = t.k.getCardWorldPosition()
    const anchor = findSceneObjectByName("MainCardAnchor").getTransform().getWorldPosition()
    const local = camT.getInvertedWorldTransform().multiplyPoint(card)
    t.log(`camera at ${fmt(cam)}; card (getCardWorldPosition) ${fmt(card)}; MainCardAnchor ${fmt(anchor)}; card in camera space ${fmt(local)}`)
    t.check("Seated start: camera height (eye, cm)", cam.y, (e) => e.toBeWithinRange(110, 130))
    t.check("Seated start: camera horizontal offset from seated origin (cm)", Math.sqrt(cam.x * cam.x + cam.z * cam.z), (e) => e.toBeLessThan(10))
    t.check("Card world y below eye height", card.y < cam.y, (e) => e.toBe(true))
    t.check("Card drop below eye (cm)", cam.y - card.y, (e) => e.toBeWithinRange(8, 30))
    t.check("Card ahead of the viewer (camera-space -z, cm)", -local.z, (e) => e.toBeWithinRange(30, 80))
    t.check("Card centered left/right (camera-space |x|, cm)", Math.abs(local.x), (e) => e.toBeLessThan(8))
    t.check("Card below view center (camera-space y, cm)", local.y, (e) => e.toBeLessThan(-5))
    t.check("getCardWorldPosition matches MainCardAnchor (cm)", card.distance(anchor), (e) => e.toBeLessThan(1))

    let maxMain = 0
    const audit = async (label: string) => {
      await sleep(900) // let cue fades and pane switches settle
      const pane = t.k.getActiveCardName()
      const panes = t.enabledPaneNames()
      const mainApi = t.k.getVisibleButtonLabels()
      const secApi = t.k.getSecondaryButtonLabels()
      const realBtns = t.enabledButtonsIn(pane)
      const realMain = realBtns.filter((b) => b !== "Btn_Wait")
      maxMain = Math.max(maxMain, realMain.length, mainApi.length)
      t.log(`AUDIT ${label}: state=${t.k.getState()} pane=${pane} panes=${JSON.stringify(panes)} main=${JSON.stringify(mainApi)} secondary=${JSON.stringify(secApi)} realBtns=${JSON.stringify(realBtns)} cues=${JSON.stringify(t.k.getVisibleCueSteps())} cueObjs=${JSON.stringify(t.enabledCueObjects())} infoCard=${t.k.isInfoCardOpen()}`)
      t.check(`${label}: exactly one card visible`, panes.length, (e) => e.toBe(1))
      t.check(`${label}: main buttons (API) <= 3`, mainApi.length, (e) => e.toBeLessThan(4))
      t.check(`${label}: enabled main Btn_* in scene <= 3`, realMain.length, (e) => e.toBeLessThan(4))
      t.check(`${label}: secondary is only ever Wait`, secApi.filter((s) => s !== "Wait"), (e) => e.toEqual([]))
      t.check(`${label}: at most one cue (API)`, t.k.getVisibleCueSteps().length, (e) => e.toBeLessThan(2))
      t.check(`${label}: at most one Cue_* SceneObject enabled`, t.enabledCueObjects().length, (e) => e.toBeLessThan(2))
      t.check(`${label}: no info card competing`, t.k.isInfoCardOpen(), (e) => e.toBe(false))
      t.checkNoForbiddenWording(label)
    }

    await audit("Greeting")
    await t.tap("Btn_Start");          await audit("Medication")
    await t.tap("Btn_NotYet");         await audit("Medication pending")
    await t.tap("Btn_Help_Medication"); await audit("Help (medication)")
    await t.tap("Btn_BackToStep");     await audit("Medication again")
    await t.tap("Btn_Yes");            await audit("CombHair")
    await t.tap("Btn_Help_Task");      await audit("Help (task)")
    await t.tap("Btn_BackToStep");     await audit("CombHair again")
    await t.tap("Btn_Wait");           await audit("Wait")
    await t.tap("Btn_Resume");         await audit("CombHair resumed")
    await t.tap("Btn_Repeat");         await audit("CombHair repeated")
    await t.tap("Btn_Done");           await audit("Glasses")
    await t.tap("Btn_Done");           await audit("GetDressed")
    await t.tap("Btn_Done");           await audit("Finish")

    t.check("Routine completed using only card buttons from the seated start", t.k.getStepName(), (e) => e.toBe("Finish"))
    t.check("All four tasks recorded", t.k.getCompletedSteps(), (e) => e.toEqual(["Medication", "CombHair", "Glasses", "GetDressed"]))
    t.log(`max main buttons on any card = ${maxMain}`)
    const camEnd = t.camPos()
    t.check("Viewer never moved (camera displacement, cm)", camEnd.distance(cam), (e) => e.toBeLessThan(1))
  }
}
