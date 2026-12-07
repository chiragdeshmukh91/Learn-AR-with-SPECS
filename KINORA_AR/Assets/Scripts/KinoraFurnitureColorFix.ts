/**
 * KinoraFurnitureColorFix
 *
 * Owns:
 *   - A colour-space correction for the stand-in furniture materials, so they
 *     render in their intended colours (birch, cream, oatmeal, pale blue, ...)
 *     instead of washed-out white.
 *
 * Why:
 *   The generated furniture GLBs carry no textures; each material is a flat
 *   glTF baseColorFactor. glTF defines baseColorFactor in LINEAR space, but the
 *   generator wrote sRGB design values (e.g. birch #E6CFA3 = 0.90/0.81/0.64).
 *   Read as linear, every colour displays lighter and less saturated
 *   (birch -> ~0.95/0.91/0.82), so the pale palette clips to white under the
 *   scene lighting. Converting each material's OWN factor sRGB -> linear makes
 *   it display exactly the colour the model was authored with.
 *
 * Expects:
 *   - Lives on the StandIn_Room SceneObject. Only RenderMeshVisuals under this
 *     object are touched (the KINORA arrow, cue ring and checkmark are not).
 *
 * Must not:
 *   - Modify the GLB files, mesh assets or shared material assets: each
 *     material is cloned once (per material name) and the clone is corrected.
 *   - Change alpha, geometry, transforms or anything outside StandIn_Room.
 *   - Talk to other components (self-contained, safe in onAwake).
 */

@component
export class KinoraFurnitureColorFix extends BaseScriptComponent {
  @input
  @hint("Convert each furniture material's baseColorFactor from sRGB to linear")
  enableCorrection: boolean = true;

  private corrected: string[] = [];

  onAwake(): void {
    if (!this.enableCorrection) return;
    const clones: { [name: string]: Material } = {};
    this.visit(this.getSceneObject(), clones);
    print("[KinoraFurnitureColorFix] corrected " + this.corrected.length + " furniture materials");
  }

  /** Names of the materials that were colour-corrected (for tests / debugging). */
  getCorrectedMaterialNames(): string[] {
    return this.corrected.slice();
  }

  private visit(obj: SceneObject, clones: { [name: string]: Material }): void {
    const visuals = obj.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[];
    for (const vis of visuals) {
      const n = vis.getMaterialsCount();
      if (n === 0) continue;
      const mats: Material[] = [];
      let changed = false;
      for (let i = 0; i < n; i++) {
        const src = vis.getMaterial(i);
        const fixed = src ? this.correctedFor(src, clones) : null;
        mats.push(fixed ?? src);
        if (fixed) changed = true;
      }
      if (changed) vis.materials = mats;
    }
    const count = obj.getChildrenCount();
    for (let i = 0; i < count; i++) this.visit(obj.getChild(i), clones);
  }

  private correctedFor(src: Material, clones: { [name: string]: Material }): Material | null {
    const key = src.name;
    if (clones[key] !== undefined) return clones[key];
    try {
      const factor = src.mainPass.baseColorFactor as vec4;
      if (factor === undefined || factor === null || factor.x === undefined) return null;
      const clone = src.clone();
      clone.mainPass.baseColorFactor = new vec4(
        KinoraFurnitureColorFix.srgbToLinear(factor.x),
        KinoraFurnitureColorFix.srgbToLinear(factor.y),
        KinoraFurnitureColorFix.srgbToLinear(factor.z),
        factor.w,
      );
      clones[key] = clone;
      this.corrected.push(key);
      return clone;
    } catch (e) {
      print("[KinoraFurnitureColorFix] skipped material " + key + ": " + e);
      return null;
    }
  }

  private static srgbToLinear(c: number): number {
    const v = Math.max(0, Math.min(1, c));
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
}
