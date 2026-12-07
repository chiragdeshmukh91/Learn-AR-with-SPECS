// KinoraStationUI — passive view for the medication status pill and the checkmark info card.
// Renders what is pushed; reports close intent via onCloseInfoCard. Holds no domain state.
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContent"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexDirection, FlexJustify, FlexAlign} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CanvasController} from "SpectaclesUIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer} from "SpectaclesUIKit.lspkg/Scripts/Utility/SceneUtilities"
import {KinoraTheme as T, withAlpha} from "./KinoraTheme"
import {buildLineIcon} from "./KinoraLineIcon"

type MedicationStatus = "none" | "pending" | "confirmed"

const STATUS_HOST_NAME = "StatusLabel_Medication"
const CARD_HOST_NAME = "CheckmarkInfoCard"
const CLOSE_BUTTON_NAME = "Btn_CloseInfo"

const STATUS_W = 10
const STATUS_H = 3
const CONTENT_Z = 0.1

const DEFAULT_CARD_W = 14
const DEFAULT_CARD_H = 8
const DEFAULT_AUTO_HIDE = 5
const CLOSE_SIZE = 5
const CARD_PAD = 1
const CARD_GAP = 1

// Premium Calm palette (KinoraTheme): deep forest glass, ivory text, mint / soft amber accents.
const DEFAULT_CONFIRM = T.mint
const DEFAULT_PENDING = T.amber
const CARD_TINT = T.panel
const BORDER_SOFT = T.panelBorder
const TEXT_MAIN = T.ivory
const TEXT_SECONDARY = T.sage

@component
export class KinoraStationUI extends BaseScriptComponent {
  @input
  @allowUndefined
  @hint("Scene-authored host for the medication status pill (fallback: name search 'StatusLabel_Medication').")
  statusLabelRoot: SceneObject

  @input
  @allowUndefined
  @hint("Scene-authored host for the checkmark info card (fallback: name search 'CheckmarkInfoCard').")
  infoCardRoot: SceneObject

  @input
  @hint("Info card width in cm (<= 0 uses 14).")
  infoCardWidthCm: number = DEFAULT_CARD_W

  @input
  @hint("Info card height in cm (<= 0 uses 8).")
  infoCardHeightCm: number = DEFAULT_CARD_H

  @input
  @widget(new ColorWidget())
  confirmColor: vec4 = DEFAULT_CONFIRM

  @input
  @widget(new ColorWidget())
  pendingColor: vec4 = DEFAULT_PENDING

  @input
  @hint("Seconds before the info card hides itself. 0 disables auto-hide; negative uses 5.")
  autoHideSec: number = DEFAULT_AUTO_HIDE

  private _onCloseInfoCard = new Event<void>()
  public readonly onCloseInfoCard: PublicApi<void> = this._onCloseInfoCard.publicApi()

  // ---- logical view state (valid before build) ----
  private _status: MedicationStatus = "none"
  private _statusText: string = ""
  private _cardVisible: boolean = false
  private _cardTask: string = ""
  private _cardTime: string = ""
  private _cardMethod: string = ""
  private _cardAnchor: SceneObject | null = null

  // ---- built view ----
  private _built: boolean = false
  private _statusHost: SceneObject | null = null
  private _statusBacking: RoundedRectangle | null = null
  private _statusLabel: ElementContent | null = null
  private _cardHost: SceneObject | null = null
  private _taskLabel: ElementContent | null = null
  private _timeLabel: ElementContent | null = null
  private _methodLabel: ElementContent | null = null
  private _closeButton: Button | null = null
  private _autoHideEvent: DelayedCallbackEvent | null = null

  onAwake(): void {
    this._autoHideEvent = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent
    this._autoHideEvent.bind(() => {
      if (this._cardVisible) this.applyCardHidden()
    })
    this._autoHideEvent.enabled = false
    this.build()
  }

  // =================== public API ===================

  public setMedicationStatus(status: "none" | "pending" | "confirmed", timeText: string): void {
    const s: MedicationStatus = status === "pending" || status === "confirmed" ? status : "none"
    this._status = s
    if (s === "pending") {
      this._statusText = "Pending"
    } else if (s === "confirmed") {
      const t = (timeText || "").trim()
      this._statusText = t.length > 0 ? "You confirmed " + t : "You confirmed"
    } else {
      this._statusText = ""
    }
    if (this._built) this.applyStatus()
  }

  public showInfoCard(model: {taskName: string; timeText: string; method: string}, anchor: SceneObject): void {
    const m = model || ({} as {taskName: string; timeText: string; method: string})
    this._cardTask = m.taskName || ""
    const t = (m.timeText || "").trim()
    this._cardTime = t.length > 0 ? "Completed " + t : "Completed"
    this._cardMethod = m.method || ""
    this._cardAnchor = anchor || null
    this._cardVisible = true
    if (this._built) this.applyCardShown()
  }

  public hideInfoCard(): void {
    this.applyCardHidden()
  }

  public isInfoCardVisible(): boolean {
    if (!this._cardVisible) return false
    if (!this._built) return true
    return this._cardHost !== null && this._cardHost.enabled
  }

  public getVisibleTexts(): string[] {
    const out: string[] = []
    const statusOn = this._status !== "none" && (!this._built || (this._statusHost !== null && this._statusHost.enabled))
    if (statusOn && this._statusText.length > 0) out.push(this._statusText)
    if (this.isInfoCardVisible()) {
      if (this._cardTask.length > 0) out.push(this._cardTask)
      if (this._cardTime.length > 0) out.push(this._cardTime)
      if (this._cardMethod.length > 0) out.push(this._cardMethod)
    }
    return out
  }

  public getMedicationStatusText(): string {
    return this._status === "none" ? "" : this._statusText
  }

  // =================== build ===================

  private build(): void {
    if (this._built) return
    this._statusHost = this.resolveHost(this.statusLabelRoot, STATUS_HOST_NAME)
    this._cardHost = this.resolveHost(this.infoCardRoot, CARD_HOST_NAME)

    if (this._statusHost) {
      try {
        this.buildStatus(this._statusHost)
      } catch (e) {
        print("[KinoraStationUI] Status label build failed: " + e)
        this._statusHost = null
      }
    }
    if (this._cardHost) {
      try {
        this.buildCard(this._cardHost)
      } catch (e) {
        print("[KinoraStationUI] Info card build failed: " + e)
        this._cardHost = null
      }
    }

    this._built = true
    // Apply stored (pre-build) state; hosts start disabled unless state says otherwise.
    this.applyStatus()
    if (this._cardVisible) this.applyCardShown()
    else if (this._cardHost) this._cardHost.enabled = false
  }

  private buildStatus(host: SceneObject): void {
    host.enabled = true
    new CanvasController(host).ensure(new vec2(STATUS_W, STATUS_H))

    const backingObj = createChildSceneObjectWithParentLayer("Backing", host)
    const backing = backingObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    backing.size = new vec2(STATUS_W, STATUS_H)
    backing.cornerRadius = STATUS_H * 0.5
    backing.backgroundColor = CARD_TINT
    backing.border = true
    backing.borderSize = 0.08
    backing.borderColor = BORDER_SOFT
    this._statusBacking = backing

    const content = createChildSceneObjectWithParentLayer("Content", host)
    content.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const col = content.createComponent(FlexLayout.getTypeName()) as FlexLayout
    col.direction = FlexDirection.Column
    col.width = STATUS_W
    col.height = STATUS_H
    col.justifyContent = FlexJustify.Center
    col.alignItems = FlexAlign.Center
    col.paddingLeft = 0.5
    col.paddingRight = 0.5

    const labelW = STATUS_W - 1
    const labelH = STATUS_H - 0.6
    const labelObj = createChildSceneObjectWithParentLayer("Label", content)
    const item = labelObj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = labelW
    item.overrideHeight = labelH
    item.flexShrink = 0
    this._statusLabel = this.makeLabel(labelObj, "", 30, labelW, labelH, TextAlignment.Center, TEXT_MAIN)

    col.refreshChildren()
  }

  private buildCard(host: SceneObject): void {
    host.enabled = true
    const w = this.infoCardWidthCm > 0 ? this.infoCardWidthCm : DEFAULT_CARD_W
    const h = this.infoCardHeightCm > 0 ? this.infoCardHeightCm : DEFAULT_CARD_H
    new CanvasController(host).ensure(new vec2(w, h))

    const backingObj = createChildSceneObjectWithParentLayer("Backing", host)
    const backing = backingObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    backing.size = new vec2(w, h)
    backing.cornerRadius = 1.2
    backing.backgroundColor = CARD_TINT
    backing.border = true
    backing.borderSize = 0.1
    backing.borderColor = withAlpha(T.mint, 0.55) // completed-task record: a calm mint edge

    const content = createChildSceneObjectWithParentLayer("Content", host)
    content.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const row = content.createComponent(FlexLayout.getTypeName()) as FlexLayout
    row.direction = FlexDirection.Row
    row.width = w
    row.height = h
    row.justifyContent = FlexJustify.Start
    row.alignItems = FlexAlign.Center
    row.columnGap = CARD_GAP
    row.paddingTop = CARD_PAD
    row.paddingBottom = CARD_PAD
    row.paddingLeft = CARD_PAD
    row.paddingRight = CARD_PAD

    const innerH = Math.max(1, h - 2 * CARD_PAD)
    const colW = Math.max(2, w - 2 * CARD_PAD - CLOSE_SIZE - CARD_GAP)

    // Text column (flex-grow)
    const textCol = createChildSceneObjectWithParentLayer("TextColumn", content)
    const colItem = textCol.createComponent(FlexItem.getTypeName()) as FlexItem
    colItem.flexGrow = 1
    colItem.flexShrink = 1
    colItem.overrideWidth = colW
    colItem.overrideHeight = innerH
    const col = textCol.createComponent(FlexLayout.getTypeName()) as FlexLayout
    col.direction = FlexDirection.Column
    col.width = colW
    col.height = innerH
    col.justifyContent = FlexJustify.Center
    col.alignItems = FlexAlign.Stretch
    col.rowGap = 0.3

    const titleH = Math.min(2.4, innerH * 0.4)
    const bodyH = Math.min(1.8, innerH * 0.28)
    this._taskLabel = this.makeColumnLabel(textCol, "TaskName", 40, colW, titleH, TEXT_MAIN)
    this._timeLabel = this.makeColumnLabel(textCol, "TimeText", 32, colW, bodyH, TEXT_SECONDARY)
    this._methodLabel = this.makeColumnLabel(textCol, "Method", 32, colW, bodyH, this.colorOr(this.confirmColor, DEFAULT_CONFIRM))
    col.refreshChildren()

    // Close button (UIKit generated control)
    const btnObj = createChildSceneObjectWithParentLayer(CLOSE_BUTTON_NAME, content)
    const btnItem = btnObj.createComponent(FlexItem.getTypeName()) as FlexItem
    btnItem.overrideWidth = CLOSE_SIZE
    btnItem.overrideHeight = CLOSE_SIZE
    btnItem.flexGrow = 0
    btnItem.flexShrink = 0
    const button = btnObj.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Rectangle", style: "Secondary"})
    button.size = new vec3(CLOSE_SIZE, CLOSE_SIZE, 1)
    button.initialize()
    buildLineIcon(btnObj, "close", CLOSE_SIZE * 0.42, T.ivory, T.iconStrokeCm, 0.6)
    button.onTriggerUp.add(() => {
      this.applyCardHidden()
      this._onCloseInfoCard.invoke()
    })
    this._closeButton = button

    row.refreshChildren()
  }

  private makeColumnLabel(
    parent: SceneObject,
    name: string,
    fontSize: number,
    w: number,
    h: number,
    color: vec4
  ): ElementContent {
    const obj = createChildSceneObjectWithParentLayer(name, parent)
    const item = obj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideHeight = h
    item.flexShrink = 0
    return this.makeLabel(obj, "", fontSize, w, h, TextAlignment.Left, color)
  }

  private makeLabel(
    obj: SceneObject,
    text: string,
    fontSize: number,
    w: number,
    h: number,
    align: TextAlignment,
    color: vec4
  ): ElementContent {
    const label = addContentToElement(obj, {
      text: text,
      textSize: fontSize,
      textAlignment: align,
      sizeOverride: new vec2(w, h)
    })
    label.useTextColorOverride = true
    label.textColorOverride = color
    return label
  }

  // =================== apply ===================

  private applyStatus(): void {
    const host = this._statusHost
    if (!host) return
    if (this._status === "none") {
      host.enabled = false
      return
    }
    const accent =
      this._status === "pending"
        ? this.colorOr(this.pendingColor, DEFAULT_PENDING)
        : this.colorOr(this.confirmColor, DEFAULT_CONFIRM)
    if (this._statusLabel) {
      this._statusLabel.text = this._statusText
      this._statusLabel.textColorOverride = accent
    }
    if (this._statusBacking) {
      this._statusBacking.borderColor = new vec4(accent.x, accent.y, accent.z, 0.6)
      this._statusBacking.backgroundColor =
        this._status === "pending"
          ? new vec4(
              CARD_TINT.x * 0.7 + accent.x * 0.3,
              CARD_TINT.y * 0.7 + accent.y * 0.3,
              CARD_TINT.z * 0.7 + accent.z * 0.3,
              CARD_TINT.w
            )
          : CARD_TINT
    }
    this.faceSeatedOrigin(host)
    host.enabled = true
  }

  private applyCardShown(): void {
    const host = this._cardHost
    if (!host) return
    if (this._taskLabel) this._taskLabel.text = this._cardTask
    if (this._timeLabel) this._timeLabel.text = this._cardTime
    if (this._methodLabel) {
      this._methodLabel.text = this._cardMethod
      this._methodLabel.textColorOverride = this.colorOr(this.confirmColor, DEFAULT_CONFIRM)
    }
    const anchor = this._cardAnchor
    if (anchor && !isNull(anchor)) {
      host.getTransform().setWorldPosition(anchor.getTransform().getWorldPosition())
    }
    this.faceSeatedOrigin(host)
    host.enabled = true
    this.restartAutoHide()
  }

  private applyCardHidden(): void {
    this._cardVisible = false
    if (this._autoHideEvent) this._autoHideEvent.enabled = false
    if (this._cardHost) this._cardHost.enabled = false
  }

  private restartAutoHide(): void {
    const evt = this._autoHideEvent
    if (!evt) return
    const sec = this.autoHideSec < 0 ? DEFAULT_AUTO_HIDE : this.autoHideSec
    if (sec <= 0) {
      evt.enabled = false
      return
    }
    evt.enabled = true
    evt.reset(sec)
  }

  // =================== helpers ===================

  /** Yaw-face the seated origin: the host's +Z points horizontally toward world (0, y, 0). */
  private faceSeatedOrigin(host: SceneObject): void {
    const t = host.getTransform()
    const p = t.getWorldPosition()
    const dir = new vec3(-p.x, 0, -p.z)
    if (dir.length < 1e-3) return
    t.setWorldRotation(quat.lookAt(dir.normalize(), vec3.up()))
  }

  private colorOr(c: vec4, fallback: vec4): vec4 {
    if (!c) return fallback
    if (c.x === 0 && c.y === 0 && c.z === 0 && c.w === 0) return fallback
    return c
  }

  private resolveHost(input: SceneObject, name: string): SceneObject | null {
    if (input && !isNull(input)) return input
    const count = global.scene.getRootObjectsCount()
    for (let i = 0; i < count; i++) {
      const found = this.findByName(global.scene.getRootObject(i), name)
      if (found) return found
    }
    print("[KinoraStationUI] " + name + " not found. Check scene wiring.")
    return null
  }

  private findByName(obj: SceneObject, name: string): SceneObject | null {
    if (!obj) return null
    if (obj.name === name) return obj
    const n = obj.getChildrenCount()
    for (let i = 0; i < n; i++) {
      const r = this.findByName(obj.getChild(i), name)
      if (r) return r
    }
    return null
  }
}
