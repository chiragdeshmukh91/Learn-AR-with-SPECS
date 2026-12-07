/**
 * KinoraStationLayout
 *
 * Owns:      World placement (position + yaw) of the three station pivots
 *            (Medication, PersonalCare, Clothing) — both the stand-in visual
 *            root and the matching anchor for each station.
 * Expects:   To sit on the KINORA root at world origin. The six pivot
 *            SceneObjects are wired via @input (each optional).
 * Must not:  Call into any other ScriptComponent or UI module, subscribe to
 *            sibling events, or touch anything other than the six pivot
 *            transforms. onAwake writes SceneObject transforms only.
 */

export type KinoraStationId = "Medication" | "PersonalCare" | "Clothing";

@component
export class KinoraStationLayout extends BaseScriptComponent {
  @input
  @hint("World-space center (cm) of the Medication station")
  medicationCenterCm: vec3 = new vec3(55, 0, -55);

  @input
  @hint("World yaw (degrees, about +Y) of the Medication station")
  medicationYawDeg: number = 0;

  @input
  @hint("World-space center (cm) of the Personal Care station")
  personalCareCenterCm: vec3 = new vec3(-70, 0, 0);

  @input
  @hint("World yaw (degrees, about +Y) of the Personal Care station")
  personalCareYawDeg: number = 90;

  @input
  @hint("World-space center (cm) of the Clothing station")
  clothingCenterCm: vec3 = new vec3(-35, 0, -80);

  @input
  @hint("World yaw (degrees, about +Y) of the Clothing station")
  clothingYawDeg: number = 0;

  @input
  @allowUndefined
  @hint("StandIn_MedicationStation pivot")
  standInMedication: SceneObject;

  @input
  @allowUndefined
  @hint("StandIn_PersonalCareStation pivot")
  standInPersonalCare: SceneObject;

  @input
  @allowUndefined
  @hint("StandIn_ClothingStation pivot")
  standInClothing: SceneObject;

  @input
  @allowUndefined
  @hint("Anchor_Medication pivot")
  anchorMedication: SceneObject;

  @input
  @allowUndefined
  @hint("Anchor_PersonalCare pivot")
  anchorPersonalCare: SceneObject;

  @input
  @allowUndefined
  @hint("Anchor_Clothing pivot")
  anchorClothing: SceneObject;

  private warnedMissing: boolean = false;

  onAwake(): void {
    this.applyLayout();
  }

  /** World-space center (cm) for the given station, as currently tuned. */
  getStationCenter(station: KinoraStationId): vec3 {
    switch (station) {
      case "Medication":
        return this.medicationCenterCm;
      case "PersonalCare":
        return this.personalCareCenterCm;
      case "Clothing":
        return this.clothingCenterCm;
    }
    return vec3.zero();
  }

  /** Applies tuned centers/yaws as WORLD position + rotation to all wired pivots. */
  applyLayout(): void {
    const missing: string[] = [];

    this.place(this.standInMedication, "standInMedication", this.medicationCenterCm, this.medicationYawDeg, missing);
    this.place(this.anchorMedication, "anchorMedication", this.medicationCenterCm, this.medicationYawDeg, missing);

    this.place(this.standInPersonalCare, "standInPersonalCare", this.personalCareCenterCm, this.personalCareYawDeg, missing);
    this.place(this.anchorPersonalCare, "anchorPersonalCare", this.personalCareCenterCm, this.personalCareYawDeg, missing);

    this.place(this.standInClothing, "standInClothing", this.clothingCenterCm, this.clothingYawDeg, missing);
    this.place(this.anchorClothing, "anchorClothing", this.clothingCenterCm, this.clothingYawDeg, missing);

    if (missing.length > 0 && !this.warnedMissing) {
      this.warnedMissing = true;
      print("[KinoraStationLayout] WARNING: unwired pivot(s) skipped: " + missing.join(", "));
    }
  }

  private place(obj: SceneObject, name: string, centerCm: vec3, yawDeg: number, missing: string[]): void {
    if (!obj || isNull(obj)) {
      missing.push(name);
      return;
    }
    const t = obj.getTransform();
    const c = centerCm ? centerCm : vec3.zero();
    t.setWorldPosition(new vec3(c.x, c.y, c.z));
    const yawRad = (yawDeg || 0) * MathUtils.DegToRad;
    t.setWorldRotation(quat.angleAxis(yawRad, vec3.up()));
  }
}
