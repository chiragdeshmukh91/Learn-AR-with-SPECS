/**
 * KinoraLeafRunner - LEAF ScenarioClient (local preview run).
 * Starts ONE registered LEAF scenario through DefaultScenarioManager when
 * `scenarioId` is set; does nothing when it is empty (the default), so it never
 * interferes with the LEAF panel runner. One scenario per lens start keeps every
 * scenario independent (each starts from a fresh lens).
 */
import {DefaultScenarioManager} from "Leaf.lspkg/Scenarios/scenario/manager/DefaultLeafScenarioManager"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"

@component
export class KinoraLeafRunner extends BaseScriptComponent {
  @input
  @hint("LEAF scenario id to auto-run in preview (empty = do nothing)")
  scenarioId: string = ""

  onAwake(): void {
    if (!this.scenarioId) return
    this.createEvent("OnStartEvent").bind(() => {
      this.runOne(this.scenarioId)
    })
  }

  private async runOne(id: string): Promise<void> {
    const manager = DefaultScenarioManager.getInstance()
    print(`[KINORA-LEAF-RUNNER] registered: ${JSON.stringify(manager.listScenarioIds())}`)
    await sleep(500)
    try {
      await manager.startScenario(id)
      print(`[KINORA-LEAF-RUNNER] RESULT ${id} PASSED KINORA_LEAF_DONE`)
    } catch (e) {
      print(`[KINORA-LEAF-RUNNER] RESULT ${id} FAILED: ${e} KINORA_LEAF_DONE`)
    }
  }
}
