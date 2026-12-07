/**
 * KinoraLineIcon.ts — consistent custom line icons for KINORA, drawn from UIKit
 * RoundedRectangle strokes (round-capped capsules + outline circles/capsules).
 * Owns: icon geometry on a 24-unit grid (y up, origin = icon center).
 * Expects: a parent SceneObject inside a UIKit canvas; the caller sizes the icon in cm.
 * Must not: hold state or touch anything outside the root it creates.
 */
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {createChildSceneObjectWithParentLayer} from "SpectaclesUIKit.lspkg/Scripts/Utility/SceneUtilities"

export type KinoraIconName = "sun" | "capsule" | "comb" | "glasses" | "hanger" | "pause" | "heart" | "check" | "close"

/** Maps the contract icon hints (STEP_ICONS / legacy material names) to KINORA icons. */
export const ICON_ALIASES: {[k: string]: KinoraIconName} = {
  wb_sunny: "sun",
  sun: "sun",
  medication: "capsule",
  face: "comb",
  brush: "comb",
  comb: "comb",
  eyeglasses: "glasses",
  glasses: "glasses",
  checkroom: "hanger",
  hanger: "hanger",
  pause: "pause",
  support_agent: "heart",
  heart: "heart",
  favorite: "check",
  check_circle: "check",
  check: "check",
  close: "close",
}

const GRID = 24
/** Strokes sit slightly in front of outline quads (whose transparent interiors still depth-test). */
const STROKE_LIFT_CM = 0.05

class Pen {
  constructor(
    private root: SceneObject,
    private unit: number,
    private stroke: number,
    private color: vec4
  ) {}

  line(x1: number, y1: number, x2: number, y2: number): void {
    const u = this.unit
    const dx = (x2 - x1) * u
    const dy = (y2 - y1) * u
    const len = Math.sqrt(dx * dx + dy * dy)
    const obj = createChildSceneObjectWithParentLayer("Stroke", this.root)
    const t = obj.getTransform()
    t.setLocalPosition(new vec3(((x1 + x2) / 2) * u, ((y1 + y2) / 2) * u, STROKE_LIFT_CM))
    t.setLocalRotation(quat.angleAxis(Math.atan2(dy, dx), vec3.forward()))
    const r = obj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    r.size = new vec2(len + this.stroke, this.stroke)
    r.cornerRadius = this.stroke / 2
    r.backgroundColor = this.color
  }

  poly(points: number[][], closed: boolean = false): void {
    for (let i = 0; i < points.length - 1; i++) this.line(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1])
    if (closed && points.length > 2) {
      const a = points[points.length - 1]
      this.line(a[0], a[1], points[0][0], points[0][1])
    }
  }

  /** Outline rounded shape (circle when w == h and radius == w/2), rotated by `deg`. */
  outline(cx: number, cy: number, w: number, h: number, radius: number, deg: number = 0): void {
    const u = this.unit
    const obj = createChildSceneObjectWithParentLayer("Outline", this.root)
    const t = obj.getTransform()
    t.setLocalPosition(new vec3(cx * u, cy * u, 0))
    if (deg !== 0) t.setLocalRotation(quat.angleAxis((deg * Math.PI) / 180, vec3.forward()))
    const r = obj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    r.cullWhenTransparent = false
    r.size = new vec2(w * u + this.stroke, h * u + this.stroke)
    r.cornerRadius = radius * u + this.stroke / 2
    r.backgroundColor = new vec4(0, 0, 0, 0)
    r.border = true
    r.borderSize = this.stroke
    r.borderColor = this.color
  }

  arc(cx: number, cy: number, rad: number, a0: number, a1: number, segments: number): void {
    const pts: number[][] = []
    for (let i = 0; i <= segments; i++) {
      const a = ((a0 + ((a1 - a0) * i) / segments) * Math.PI) / 180
      pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)])
    }
    this.poly(pts)
  }
}

function draw(p: Pen, name: KinoraIconName): void {
  switch (name) {
    case "sun": {
      p.outline(0, 0, 8, 8, 4)
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        p.line(6.6 * Math.cos(a), 6.6 * Math.sin(a), 9.2 * Math.cos(a), 9.2 * Math.sin(a))
      }
      break
    }
    case "capsule": {
      p.outline(0, 0, 17, 7.4, 3.7, 45)
      const c = Math.cos(Math.PI / 4)
      const s = Math.sin(Math.PI / 4)
      // divider perpendicular to the capsule axis
      p.line(-3.7 * -s, -3.7 * c, 3.7 * -s, 3.7 * c)
      break
    }
    case "comb": {
      p.line(-8.5, 3.5, 8.5, 3.5)
      p.line(-8.5, 5.6, 8.5, 5.6)
      p.line(-8.5, 3.5, -8.5, 5.6)
      p.line(8.5, 3.5, 8.5, 5.6)
      for (let i = 0; i < 7; i++) {
        const x = -7.2 + i * 2.4
        p.line(x, 3.5, x, i % 2 === 0 ? -5.5 : -3.5)
      }
      break
    }
    case "glasses": {
      p.outline(-5.2, -1, 7.2, 6.4, 3.0)
      p.outline(5.2, -1, 7.2, 6.4, 3.0)
      p.arc(0, -0.4, 1.6, 160, 20, 4)
      p.line(-8.8, 0.8, -10.6, 3.6)
      p.line(8.8, 0.8, 10.6, 3.6)
      break
    }
    case "hanger": {
      p.arc(0, 7.2, 2.2, 180, -90, 8)
      p.line(0, 5.0, 0, 4.0)
      p.poly([[0, 4.0], [-9.5, -3.8], [9.5, -3.8], [0, 4.0]])
      break
    }
    case "pause": {
      p.line(-3.2, -6, -3.2, 6)
      p.line(3.2, -6, 3.2, 6)
      break
    }
    case "heart": {
      const pts: number[][] = []
      const n = 22
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2
        const x = 16 * Math.pow(Math.sin(t), 3)
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
        pts.push([x * 0.5, y * 0.5 + 0.8])
      }
      p.poly(pts)
      break
    }
    case "check": {
      p.outline(0, 0, 18, 18, 9)
      p.poly([[-4.6, 0.2], [-1.3, -3.4], [5.0, 3.6]])
      break
    }
    case "close": {
      p.line(-6, -6, 6, 6)
      p.line(-6, 6, 6, -6)
      break
    }
  }
}

/**
 * Builds icon `name` under `parent`, fitting a `sizeCm` square, lifted `z` cm.
 * Returns the icon root (animate its scale; toggle it with `enabled`).
 */
export function buildLineIcon(
  parent: SceneObject,
  name: KinoraIconName,
  sizeCm: number,
  color: vec4,
  strokeCm: number,
  z: number = 0.02
): SceneObject {
  const root = createChildSceneObjectWithParentLayer("Icon_" + name, parent)
  root.getTransform().setLocalPosition(new vec3(0, 0, z))
  draw(new Pen(root, sizeCm / GRID, strokeCm, color), name)
  return root
}

export function resolveIcon(hint: string): KinoraIconName {
  return ICON_ALIASES[hint] || "sun"
}
