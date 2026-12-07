import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {KinoraC1GuidedRoutineScenario} from "./KinoraC1GuidedRoutineScenario"
import {KinoraC2MedicationSafetyScenario} from "./KinoraC2MedicationSafetyScenario"
import {KinoraC3SpatialMemoryScenario} from "./KinoraC3SpatialMemoryScenario"
import {KinoraC4HelpRepeatWaitScenario} from "./KinoraC4HelpRepeatWaitScenario"
import {KinoraC5CalmUnclutteredScenario} from "./KinoraC5CalmUnclutteredScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "kinora_c1_guided_routine", typename: KinoraC1GuidedRoutineScenario.getTypeName()},
    {id: "kinora_c2_medication_safety", typename: KinoraC2MedicationSafetyScenario.getTypeName()},
    {id: "kinora_c3_spatial_memory", typename: KinoraC3SpatialMemoryScenario.getTypeName()},
    {id: "kinora_c4_help_repeat_wait", typename: KinoraC4HelpRepeatWaitScenario.getTypeName()},
    {id: "kinora_c5_calm_uncluttered", typename: KinoraC5CalmUnclutteredScenario.getTypeName()},
  ]
}
