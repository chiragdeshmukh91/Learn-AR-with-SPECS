// ExecuteEditorCode body (by path). Idempotent premium-bedroom scene build.
// args: { items: [{ prefab, parent, name, pos:[x,y,z], rot?:[x,y,z], replace?, shadow:"Caster"|"Receiver"|"None" }],
//         disable: [names under StandIn_Room to disable] }
const model = pluginSystem.findInterface(Editor.Model.IModel);
const scene = model.project.scene;
const am = model.project.assetManager;
const A = args as any;
const log: string[] = [];

const findIn = (root: any, name: string): any => {
  if (root.name === name) return root;
  for (const c of root.children) { const r = findIn(c, name); if (r) return r; }
  return null;
};
const standIn = scene.rootSceneObjects.find((o: any) => o.name === "StandIn_Room");
if (!standIn) return "Failed: StandIn_Room not found";

// shared material lookup (M_K_<slot>) – only the project materials under Materials/Kinora
const mats: { [k: string]: any } = {};
for (const a of am.assets as any[]) {
  if (a.isOfType("Material") && a.name.indexOf("M_K_") === 0) mats[a.name.substring(2)] = a; // "M_K_Oak" -> "K_Oak" (the glTF slot name)
}

const shadowMode = (s: string) => (Editor.Components.MeshShadowMode as any)[s || "None"];

const assign = (obj: any, shadow: string, stats: any) => {
  for (const comp of obj.components) {
    if (!comp.isOfType || !comp.isOfType("RenderMeshVisual")) continue;
    const list = comp.materials as any[];
    const out: any[] = [];
    for (const m of list) {
      const slot = m ? m.name : "";
      const shared = m ? mats[slot] : null;
      if (shared) { out.push(shared); stats.mapped++; } else { out.push(m); stats.unmapped.push(m ? m.name : "null"); }
    }
    comp.materials = out;
    comp.meshShadowMode = shadowMode(shadow);
    if (shadow === "Receiver") {
      // default receiver tint is white (= invisible shadow); use a soft warm-dark tint
      comp.shadowColor = new vec4(0.32, 0.27, 0.24, 1);
      comp.shadowDensity = 0.6;
    }
  }
  for (const c of obj.children) assign(c, shadow, stats);
};

// 1) disable old stand-in visuals (kept in the scene for rollback)
for (const n of A.disable || []) {
  const o = findIn(standIn, n);
  if (o) { o.enabled = false; log.push("disabled " + n); } else log.push("WARN not found " + n);
}

// 2) premium room group
let roomGroup = findIn(standIn, "Premium_Room");
if (!roomGroup) {
  roomGroup = scene.createSceneObject("Premium_Room");
  roomGroup.setParent(standIn, 0);
}

for (const it of A.items) {
  try {
    const parent = it.parent === "Premium_Room" ? roomGroup : findIn(standIn, it.parent);
    if (!parent) { log.push("WARN parent missing " + it.parent); continue; }
    const old = parent.children.find((c: any) => c.name === it.name);
    if (old) old.destroy();
    const prefab = (am.assets as any[]).find((a) => a.isOfType("ObjectPrefab") && a.name === it.prefab &&
      a.fileMeta && a.fileMeta.sourcePath.toString().indexOf("Premium") >= 0);
    if (!prefab) { log.push("WARN prefab missing " + it.prefab); continue; }
    const inst = scene.instantiatePrefab(prefab, parent);
    inst.name = it.name;
    const r = it.rot || [0, 0, 0];
    const sc = it.scale || [1, 1, 1];
    inst.localTransform = new Editor.Transform(new vec3(it.pos[0], it.pos[1], it.pos[2]), new vec3(r[0], r[1], r[2]), new vec3(sc[0], sc[1], sc[2]));
    const stats = { mapped: 0, unmapped: [] as string[] };
    assign(inst, it.shadow, stats);
    log.push(`placed ${it.name} under ${parent.name} mapped=${stats.mapped}` + (stats.unmapped.length ? " UNMAPPED=" + stats.unmapped.join(",") : ""));
  } catch (e) {
    log.push("Failed " + it.name + ": " + (e as any).message);
  }
}
return log.join("\n");
