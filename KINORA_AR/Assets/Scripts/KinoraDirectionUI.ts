import {addContentToElement} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContent"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {CanvasController} from "SpectaclesUIKit.lspkg/Scripts/Utility/CanvasController"
import {KinoraTheme as T, withAlpha} from "./KinoraTheme"
import {createChildSceneObjectWithParentLayer} from "SpectaclesUIKit.lspkg/Scripts/Utility/SceneUtilities"

type PromptSide = "left" | "right"

const DEFAULT_WIDTH_CM = 18
const DEFAULT_HEIGHT_CM = 3
const OPACITY_EPSILON = 0.005

/**
 * Passive direction prompt pill ("<  text" / "text  >").
 * Lives on the scene-authored DirectionPrompt object, whose transform is driven by
 * KinoraDirectionCue every frame. This module never writes that transform; it builds
 * one runtime child host "PromptContent" (Canvas + Backing + label) and hides/shows
 * by toggling PromptContent.enabled. Holds no domain state.
 */
@component
export class KinoraDirectionUI extends BaseScriptComponent {
  @input
  @hint("Prompt pill width in cm (<= 0 uses 18)")
  promptWidthCm: number = DEFAULT_WIDTH_CM

  @input
  @hint("Prompt pill height in cm (<= 0 uses 3)")
  promptHeightCm: number = DEFAULT_HEIGHT_CM

  private _built = false
  private _host: SceneObject | null = null
  private _backing: RoundedRectangle | null = null
  private _label: ElementContent | null = null

  // Requested state (stored before build, applied after build).
  private _text = ""
  private _side: PromptSide = "right"
  private _visible = false
  private _opacity = 1
  private _appliedOpacity = -1

  private readonly _textColor = T.ivory
  private readonly _glassColor = T.panel
  private readonly _borderColor = withAlpha(T.mint, 0.8)
  private readonly _backingBaseOpacity = 1

  onAwake(): void {
    this.build()
  }

  // ---------- Public API ----------

  public setPrompt(text: string, side: "left" | "right"): void {
    this._text = text ?? ""
    this._side = side === "left" ? "left" : "right"
    if (this._built) this.applyText()
  }

  public setVisible(visible: boolean): void {
    this._visible = !!visible
    if (this._built && this._host) this._host.enabled = this._visible
  }

  public setOpacity(alpha: number): void {
    let a = typeof alpha === "number" && !isNaN(alpha) ? alpha : 1
    if (a < 0) a = 0
    else if (a > 1) a = 1
    this._opacity = a
    if (this._built) this.applyOpacity()
  }

  public getVisibleTexts(): string[] {
    if (!this.isVisible() || this._text.length === 0) return []
    return [this.displayText()]
  }

  public isVisible(): boolean {
    if (!this._built || !this._host) return this._visible
    return this._host.enabled
  }

  public getSide(): "left" | "right" {
    return this._side
  }

  // ---------- Build ----------

  private build(): void {
    if (this._built) return
    const root = this.getSceneObject()
    if (!root) {
      print("[KinoraDirectionUI] DirectionPrompt not found. Check scene wiring.")
      return
    }

    // A short location phrase needs a compact pill (less glass in the field of view).
    const w = Math.min(this.promptWidthCm > 0 ? this.promptWidthCm : DEFAULT_WIDTH_CM, 11)
    const h = this.promptHeightCm > 0 ? this.promptHeightCm : DEFAULT_HEIGHT_CM

    // Runtime child host; toggling this hides/shows the prompt without touching
    // DirectionPrompt (its transform is owned by KinoraDirectionCue).
    const host = createChildSceneObjectWithParentLayer("PromptContent", root)
    new CanvasController(host).ensure(new vec2(w, h))

    // Backing glass pill at z = 0.
    const backingObj = createChildSceneObjectWithParentLayer("Backing", host)
    const backing = backingObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    backing.size = new vec2(w, h)
    backing.cornerRadius = h * 0.5
    backing.backgroundColor = this._glassColor
    backing.border = true
    backing.borderSize = 0.1
    backing.borderColor = this._borderColor

    // Label at the single +Z depth lift.
    const labelObj = createChildSceneObjectWithParentLayer("PromptLabel", host)
    labelObj.getTransform().setLocalPosition(new vec3(0, 0, 0.1))
    const label = addContentToElement(labelObj, {
      text: "",
      textAlignment: TextAlignment.Right,
      textSize: 40,
      sizeOverride: new vec2(Math.max(w - 1, 1), Math.max(h - 0.4, 0.5))
    })
    label.useTextColorOverride = true
    label.textColorOverride = this._textColor

    this._host = host
    this._backing = backing
    this._label = label
    this._built = true

    // Apply any state requested before build (doctrine rule 6). Starts hidden by default.
    this.applyText()
    this._appliedOpacity = -1
    this.applyOpacity()
    host.enabled = this._visible
  }

  // ---------- Apply ----------

  // The card already carries the instruction; the pill only says WHERE (no duplicate wording).
  // The arrow beside it points the same way, so the text stays short and calm.
  private displayText(): string {
    if (this._text.length === 0) return ""
    return this._side === "left" ? "On your left" : "On your right"
  }

  private applyText(): void {
    if (!this._label) return
    this._label.textAlignment = TextAlignment.Center
    this._label.text = this.displayText()
  }

  private applyOpacity(): void {
    if (Math.abs(this._opacity - this._appliedOpacity) < OPACITY_EPSILON) return
    this._appliedOpacity = this._opacity
    if (this._label) this._label.opacity = this._opacity
    if (this._backing) this._backing.opacity = this._opacity * this._backingBaseOpacity
  }
}
