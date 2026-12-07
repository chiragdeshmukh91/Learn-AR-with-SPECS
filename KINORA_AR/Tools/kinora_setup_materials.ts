// ExecuteEditorCode body (by path). Configures the shared M_K_* materials.
// args: { specs: { [matName]: { tex?, nrm?, color:[r,g,b,a], rough?, metal?, blend?: "Normal" } } }
const model = pluginSystem.findInterface(Editor.Model.IModel);
const am = model.project.assetManager;
const specs = (args as any).specs as { [k: string]: any };
if (!specs) return "Failed: args.specs missing";
const byName = (n: string, type: string) =>
  (am.assets as any[]).find((a) => a.name === n && a.isOfType(type));
const texParam = (name: string) => {
  const t = byName(name, "Texture");
  if (!t) throw new Error("texture not found: " + name);
  const p = new Editor.Assets.TextureParameter(t.id);
  p.sampler.wrapModeU = Editor.Assets.WrapMode.Repeat;
  p.sampler.wrapModeV = Editor.Assets.WrapMode.Repeat;
  p.sampler.mipmapsEnabled = true;
  p.sampler.filteringMode = Editor.Assets.FilteringMode.Trilinear;
  return p;
};
const report: string[] = [];
for (const name of Object.keys(specs)) {
  try {
    const s = specs[name];
    const m: any = byName(name, "Material");
    if (!m) { report.push(name + ": MISSING"); continue; }
    const p: any = m.passInfos[0];
    const names: string[] = p.getPropertyNames();
    if (s.unlit) {
      if (p.defines.indexOf("ENABLE_BASE_TEX") < 0) p.defines = p.defines.concat(["ENABLE_BASE_TEX"]);
    }
    p.baseTex = texParam(s.tex || "T_White");
    if (names.indexOf("normalTex") >= 0) p.normalTex = texParam(s.nrm || "T_FlatNormal");
    const c = s.color || [1, 1, 1, 1];
    p.baseColor = new vec4(c[0], c[1], c[2], c.length > 3 ? c[3] : 1);
    if (names.indexOf("roughness") >= 0 && s.rough !== undefined) p.roughness = s.rough;
    if (names.indexOf("metallic") >= 0) p.metallic = s.metal || 0;
    if (s.blend) {
      p.blendMode = (Editor.Assets.BlendMode as any)[s.blend];
      p.depthWrite = false;
    }
    if (s.twoSided) p.twoSided = true;
    report.push(name + ": ok " + JSON.stringify({ tex: p.baseTex ? "set" : "null", defines: p.defines.filter((d: string) => d.indexOf("ENABLE") === 0) }));
  } catch (e) {
    report.push(name + ": Failed " + (e as any).message);
  }
}
return report.join("\n");
