/**
 * KinoraMainCardUI.ts — passive view for the main routine card (UIKit 4.0.x, System3).
 * Owns: six scene-authored pane hosts under MainCardAnchor (GreetingCard, TaskCard,
 * MedicationCard, WaitCard, HelpCard, FinishCard). Builds per pane, once: Canvas,
 * shadow plate + Backing (deep forest glass, z 0), Content (FlexLayout column, z +0.1),
 * eyebrow + three-step progress, line-icon badge, labels and UIKit Buttons.
 * Exactly one pane enabled at a time; panes ease in; Finish plays one success animation.
 * Expects: pane hosts authored as children of this SceneObject (optional @inputs win).
 * Must not: hold domain state, decide flow, or create pane hosts (fail closed per pane).
 * Public names/labels (Btn_*, pane names, button labels) are a LEAF contract: keep them.
 */
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {ElementContent, TextAlignment} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContent"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {RoundedRectangleVisual} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleVisual"
import {GradientParameters} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleTypes"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexDirection, FlexJustify, FlexAlign} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CanvasController} from "SpectaclesUIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer} from "SpectaclesUIKit.lspkg/Scripts/Utility/SceneUtilities"
import {KinoraTheme as T, withAlpha, easeOut} from "./KinoraTheme"
import {buildLineIcon, resolveIcon, KinoraIconName} from "./KinoraLineIcon"

type PaneName = "GreetingCard" | "TaskCard" | "MedicationCard" | "WaitCard" | "HelpCard" | "FinishCard"
const PANE_NAMES: PaneName[] = ["GreetingCard", "TaskCard", "MedicationCard", "WaitCard", "HelpCard", "FinishCard"]

const DEFAULT_GREETING = "Good morning. It's time for your morning routine."
const DEFAULT_MED_INSTRUCTION = "Time for your morning medication"
const DEFAULT_MED_QUESTION = "Have you taken your morning medication?"
const DEFAULT_MED_PENDING = "That's okay. I'm here when you're ready."
const WAIT_TITLE = "Take your time"
const WAIT_BODY = "Your progress is kept."
const HELP_TITLE = "It's okay. Help is on the way."
const HELP_BODY = "Let someone nearby know you'd like help."
const FINISH_TITLE = "You're ready."
const FINISH_BODY = "Take your day one moment at a time."

const STAGE_LABELS = ["Medication", "Personal care", "Clothing"]
const STAGE_ICONS: KinoraIconName[] = ["capsule", "comb", "hanger"]
const TASK_ICONS: KinoraIconName[] = ["comb", "glasses", "hanger"]

export type ProgressState = "done" | "current" | "pending" | "upcoming"

const PAD = 0.75
const ROW_GAP = 0.35
const COL_GAP = 0.55
const CONTENT_Z = 0.1
const EYEBROW_H = 0.8
const NEXT_H = 0.9
const PILL_W = 1.5
const PILL_H = 0.4
const PILL_GAP = 0.3
const PULSE_DURATION = 0.6
const PULSE_AMPLITUDE = 0.05
const PANE_IN_FROM = 0.965

type ButtonStyle = "Primary" | "Secondary" | "Ghost"
type ButtonFill = "Confirm" | "Pending" | "Calm" | "Help" | "Quiet" | "Outline"

// Luminous fills read on the additive Specs display; "Quiet" is the translucent secondary.
const FILLS: {[k in ButtonFill]: {base: vec4; text: vec4; border: vec4}} = {
  Confirm: {base: T.mint, text: T.onFill, border: withAlpha(T.ivory, 0.55)},
  Pending: {base: T.amber, text: T.onFill, border: withAlpha(T.ivory, 0.5)},
  Calm: {base: T.sageFill, text: T.onFill, border: withAlpha(T.ivory, 0.55)},
  Help: {base: T.helpTint, text: T.onFill, border: withAlpha(T.ivory, 0.5)},
  Quiet: {base: withAlpha(T.panelInner, 0.75), text: T.ghostText, border: withAlpha(T.sage, 0.55)},
  // Secondary-only (Wait): glass with a sage hairline, so it never competes with the main row.
  Outline: {base: withAlpha(T.panelInner, 0.55), text: T.ivorySoft, border: withAlpha(T.sage, 0.7)},
}

interface ButtonDef {
  label: string
  objectName: string
  style: ButtonStyle
  fill: ButtonFill
  fire: () => void
}

interface PaneView {
  name: PaneName
  host: SceneObject | null
  content: FlexLayout | null
  pulseTarget: SceneObject | null
  buttons: {[label: string]: SceneObject}
  eyebrow: ElementContent | null
  pills: RoundedRectangle[]
}

@component
export class KinoraMainCardUI extends BaseScriptComponent {
  @input @allowUndefined @hint("Optional; falls back to a recursive name search for GreetingCard.")
  greetingCard: SceneObject

  @input @allowUndefined @hint("Optional; falls back to a recursive name search for TaskCard.")
  taskCard: SceneObject

  @input @allowUndefined @hint("Optional; falls back to a recursive name search for MedicationCard.")
  medicationCard: SceneObject

  @input @allowUndefined @hint("Optional; falls back to a recursive name search for WaitCard.")
  waitCard: SceneObject

  @input @allowUndefined @hint("Optional; falls back to a recursive name search for HelpCard.")
  helpCard: SceneObject

  @input @allowUndefined @hint("Optional; falls back to a recursive name search for FinishCard.")
  finishCard: SceneObject

  @input @hint("Card width in cm (<= 0 uses 20).")
  cardWidthCm: number = 20

  @input @hint("Card height in cm (<= 0 uses 14).")
  cardHeightCm: number = 14

  @input @hint("Button height in cm (never below 5).")
  buttonHeightCm: number = 5

  // ─── Events (intent only) ──────────────────────────────────────────
  private _onStart = new Event<void>()
  public readonly onStart: PublicApi<void> = this._onStart.publicApi()
  private _onDone = new Event<void>()
  public readonly onDone: PublicApi<void> = this._onDone.publicApi()
  private _onRepeat = new Event<void>()
  public readonly onRepeat: PublicApi<void> = this._onRepeat.publicApi()
  private _onHelp = new Event<void>()
  public readonly onHelp: PublicApi<void> = this._onHelp.publicApi()
  private _onWait = new Event<void>()
  public readonly onWait: PublicApi<void> = this._onWait.publicApi()
  private _onResume = new Event<void>()
  public readonly onResume: PublicApi<void> = this._onResume.publicApi()
  private _onYes = new Event<void>()
  public readonly onYes: PublicApi<void> = this._onYes.publicApi()
  private _onNotYet = new Event<void>()
  public readonly onNotYet: PublicApi<void> = this._onNotYet.publicApi()
  private _onBackFromHelp = new Event<void>()
  public readonly onBackFromHelp: PublicApi<void> = this._onBackFromHelp.publicApi()

  // ─── Pushed view state (stored so calls before build apply after build) ──
  private _built = false
  private _activePane: PaneName | "" = ""
  private _greetingMessage = DEFAULT_GREETING
  private _taskInstruction = ""
  private _taskIconName = ""
  private _medInstruction = DEFAULT_MED_INSTRUCTION
  private _medQuestion = DEFAULT_MED_QUESTION
  private _medPending = false
  private _medPendingMessage = DEFAULT_MED_PENDING
  private _pulseRequested = false
  private _progress: ProgressState[] = ["upcoming", "upcoming", "upcoming"]
  private _stage = -1
  private _nextHint = ""

  // ─── Built views ───────────────────────────────────────────────────
  private _panes: {[name: string]: PaneView} = {}
  private _greetingLabel: ElementContent | null = null
  private _taskLabel: ElementContent | null = null
  private _taskIcons: {[k: string]: SceneObject} = {}
  private _nextLabel: ElementContent | null = null
  private _medTitleLabel: ElementContent | null = null
  private _medQuestionLabel: ElementContent | null = null
  private _medPendingLabel: ElementContent | null = null
  private _medPendingObject: SceneObject | null = null
  private _finishIcon: SceneObject | null = null
  private _finishRing: RoundedRectangle | null = null

  // Animation state (one UpdateEvent, self-disabling)
  private _anim: UpdateEvent | null = null
  private _pulseObject: SceneObject | null = null
  private _pulseElapsed = -1
  private _paneInObject: SceneObject | null = null
  private _paneInElapsed = -1
  private _successElapsed = -1

  // Static button definitions per pane (labels verbatim, object names exact).
  private readonly _mainDefs: {[name: string]: ButtonDef[]} = {
    GreetingCard: [{label: "Start", objectName: "Btn_Start", style: "Primary", fill: "Calm", fire: () => this._onStart.invoke()}],
    TaskCard: [
      {label: "Done", objectName: "Btn_Done", style: "Primary", fill: "Confirm", fire: () => this._onDone.invoke()},
      {label: "Repeat", objectName: "Btn_Repeat", style: "Primary", fill: "Quiet", fire: () => this._onRepeat.invoke()},
      {label: "Help", objectName: "Btn_Help_Task", style: "Primary", fill: "Help", fire: () => this._onHelp.invoke()},
    ],
    MedicationCard: [
      {label: "Yes", objectName: "Btn_Yes", style: "Primary", fill: "Confirm", fire: () => this._onYes.invoke()},
      {label: "Not yet", objectName: "Btn_NotYet", style: "Primary", fill: "Pending", fire: () => this._onNotYet.invoke()},
      {label: "Help", objectName: "Btn_Help_Medication", style: "Primary", fill: "Help", fire: () => this._onHelp.invoke()},
    ],
    WaitCard: [{label: "Resume", objectName: "Btn_Resume", style: "Primary", fill: "Calm", fire: () => this._onResume.invoke()}],
    HelpCard: [
      {label: "Back to my step", objectName: "Btn_BackToStep", style: "Primary", fill: "Calm", fire: () => this._onBackFromHelp.invoke()},
    ],
    FinishCard: [],
  }

  private readonly _secondaryDefs: {[name: string]: ButtonDef[]} = {
    TaskCard: [{label: "Wait", objectName: "Btn_Wait", style: "Primary", fill: "Outline", fire: () => this._onWait.invoke()}],
  }

  onAwake(): void {
    this.build()
  }

  // ─── Public API ────────────────────────────────────────────────────

  public showGreeting(message: string): void {
    this._greetingMessage = message && message.length > 0 ? message : DEFAULT_GREETING
    if (this._built && this._greetingLabel) this._greetingLabel.text = this._greetingMessage
    this.setActivePane("GreetingCard")
  }

  public showTask(model: {stepId: string; instruction: string; iconName: string}): void {
    this._taskInstruction = model && model.instruction ? model.instruction : ""
    this._taskIconName = model && model.iconName ? model.iconName : ""
    if (this._built) this.applyTaskView()
    this.setActivePane("TaskCard")
  }

  public showMedication(model: {instruction: string; question: string; pending: boolean; pendingMessage: string}): void {
    this._medInstruction = model && model.instruction ? model.instruction : DEFAULT_MED_INSTRUCTION
    this._medQuestion = model && model.question ? model.question : DEFAULT_MED_QUESTION
    this._medPending = !!(model && model.pending)
    this._medPendingMessage = model && model.pendingMessage ? model.pendingMessage : DEFAULT_MED_PENDING
    if (this._built) this.applyMedicationView()
    this.setActivePane("MedicationCard")
  }

  public showWait(): void {
    this.setActivePane("WaitCard")
  }

  public showHelp(): void {
    this.setActivePane("HelpCard")
  }

  public showFinish(): void {
    this.setActivePane("FinishCard")
  }

  /**
   * Three-step routine progress (Medication, Personal care, Clothing).
   * `states` has 3 entries; `stage` is the current stage index (-1 = none).
   */
  public setProgress(states: string[], stage: number): void {
    const next: ProgressState[] = []
    for (let i = 0; i < 3; i++) {
      const s = states && states[i] ? states[i] : "upcoming"
      next.push(s === "done" || s === "current" || s === "pending" ? (s as ProgressState) : "upcoming")
    }
    this._progress = next
    this._stage = stage
    if (this._built) this.applyProgress()
  }

  /** Quiet "what comes next" line on the task card ("" hides it). Pushed by the controller. */
  public setNextHint(text: string): void {
    this._nextHint = text ? text : ""
    if (this._built) this.applyNextHint()
  }

  public pulseInstruction(): void {
    if (!this._built) {
      this._pulseRequested = true
      return
    }
    const pane = this._activePane !== "" ? this._panes[this._activePane] : null
    if (!pane || !pane.host || !pane.pulseTarget) return
    this.resetPulse()
    this._pulseObject = pane.pulseTarget
    this._pulseElapsed = 0
    this.wakeAnim()
  }

  public getActivePaneName(): string {
    return this._activePane
  }

  public getMainButtonLabels(): string[] {
    if (!this.isActivePaneUsable()) return []
    return (this._mainDefs[this._activePane] || []).map((d) => d.label)
  }

  public getSecondaryButtonLabels(): string[] {
    if (!this.isActivePaneUsable()) return []
    return (this._secondaryDefs[this._activePane] || []).map((d) => d.label)
  }

  public getVisibleTexts(): string[] {
    if (!this.isActivePaneUsable()) return []
    let labels: string[] = []
    switch (this._activePane) {
      case "GreetingCard":
        labels = [this._greetingMessage]
        break
      case "TaskCard":
        labels = [this._taskInstruction, this._nextHint]
        break
      case "MedicationCard":
        labels = [this._medInstruction, this._medQuestion]
        if (this._medPending) labels.push(this._medPendingMessage)
        break
      case "WaitCard":
        labels = [WAIT_TITLE]
        break
      case "HelpCard":
        labels = [HELP_TITLE, HELP_BODY]
        break
      case "FinishCard":
        labels = [FINISH_TITLE, FINISH_BODY].concat(STAGE_LABELS)
        break
    }
    const all = labels.concat(this.getMainButtonLabels(), this.getSecondaryButtonLabels())
    return all.filter((t) => typeof t === "string" && t.length > 0)
  }

  /** Invokes the same intent event the button fires, for `label` on the ACTIVE pane. False if absent. */
  public triggerButton(label: string): boolean {
    const def = this.findActiveDef(label)
    if (!def) return false
    def.fire()
    return true
  }

  /** The SceneObject carrying the Button for `label` on the active pane, or null. */
  public getButtonObject(label: string): SceneObject | null {
    if (!this._built || !this.findActiveDef(label)) return null
    const pane = this._panes[this._activePane]
    if (!pane) return null
    const obj = pane.buttons[label]
    return obj ? obj : null
  }

  // ─── Build ─────────────────────────────────────────────────────────

  private build(): void {
    if (this._built) return
    const w = this.cardWidthCm > 0 ? this.cardWidthCm : 20
    const h = this.cardHeightCm > 0 ? this.cardHeightCm : 14
    const btnH = Math.max(5, this.buttonHeightCm > 0 ? this.buttonHeightCm : 5)

    this._anim = this.createEvent("UpdateEvent")
    this._anim.enabled = false
    this._anim.bind(() => this.tickAnim())

    const inputs: {[name: string]: SceneObject} = {
      GreetingCard: this.greetingCard,
      TaskCard: this.taskCard,
      MedicationCard: this.medicationCard,
      WaitCard: this.waitCard,
      HelpCard: this.helpCard,
      FinishCard: this.finishCard,
    }

    for (const name of PANE_NAMES) {
      const view: PaneView = {name, host: null, content: null, pulseTarget: null, buttons: {}, eyebrow: null, pills: []}
      this._panes[name] = view
      const host = inputs[name] ? inputs[name] : this.findByName(this.getSceneObject(), name)
      if (!host) {
        print("[KinoraMainCardUI] " + name + " not found. Check scene wiring.")
        continue
      }
      host.enabled = true
      try {
        view.host = host
        this.buildPane(view, w, h, btnH)
      } catch (e) {
        print("[KinoraMainCardUI] " + name + " build failed: " + e)
      }
    }

    this._built = true
    this.applyTaskView()
    this.applyNextHint()
    this.applyMedicationView()
    this.applyProgress()
    if (this._activePane === "") this._activePane = "GreetingCard"
    this.applyActivePane(false)
    if (this._pulseRequested) {
      this._pulseRequested = false
      this.pulseInstruction()
    }
  }

  private paneAccent(name: PaneName): vec4 {
    switch (name) {
      case "HelpCard":
        return withAlpha(T.helpTint, 0.55)
      case "WaitCard":
        return withAlpha(T.sage, 0.45)
      case "FinishCard":
        return withAlpha(T.mint, 0.6)
      default:
        return T.panelBorder
    }
  }

  private buildPane(view: PaneView, w: number, h: number, btnH: number): void {
    const host = view.host as SceneObject
    new CanvasController(host).ensure(new vec2(w, h))

    // Soft depth plate, then the deep-forest glass (dense enough that bright
    // furniture behind the card does not read through it).
    const shadowObj = createChildSceneObjectWithParentLayer("Shadow", host)
    shadowObj.getTransform().setLocalPosition(new vec3(0, -0.22, -0.06))
    const shadow = shadowObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    shadow.size = new vec2(w + 0.5, h + 0.5)
    shadow.cornerRadius = T.radiusCard + 0.25
    shadow.backgroundColor = T.panelShadow

    const backingObj = createChildSceneObjectWithParentLayer("Backing", host)
    const backing = backingObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    backing.size = new vec2(w, h)
    backing.cornerRadius = T.radiusCard
    backing.backgroundColor = T.panel
    backing.border = true
    backing.borderSize = 0.07
    backing.borderColor = this.paneAccent(view.name)
    // Premium glass: a slightly lifted top fading into deep forest, and a rim light
    // that is brightest along the top edge (reads as a calm, lit surface on Specs).
    backing.gradient = true
    backing.setBackgroundGradient(this.fillGradient(T.panelTop, T.panel))
    const accent = this.paneAccent(view.name)
    backing.borderType = "Gradient"
    backing.setBorderGradient(this.fillGradient(withAlpha(accent, Math.min(1, accent.w * 2.4)), withAlpha(accent, accent.w * 0.5)))

    const contentObj = createChildSceneObjectWithParentLayer("Content", host)
    contentObj.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    const col = contentObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
    col.direction = FlexDirection.Column
    col.width = w
    col.height = h
    col.justifyContent = FlexJustify.SpaceBetween
    col.alignItems = FlexAlign.Stretch
    col.rowGap = ROW_GAP
    col.paddingTop = PAD
    col.paddingBottom = PAD
    col.paddingLeft = PAD
    col.paddingRight = PAD
    view.content = col

    const innerW = Math.max(w - 2 * PAD, 4)
    const innerH = Math.max(h - 2 * PAD, 4)
    const mains = this._mainDefs[view.name] || []
    const hasButtons = mains.length > 0

    const fit = (fixed: number, weights: number[]): number[] => {
      const rows = weights.length + (hasButtons ? 1 : 0) + (fixed > 0 ? 1 : 0)
      const avail = Math.max(innerH - ROW_GAP * (rows - 1) - (hasButtons ? btnH : 0) - fixed, 2)
      const sum = weights.reduce((a, b) => a + b, 0)
      return weights.map((wt) => (avail * wt) / sum)
    }

    switch (view.name) {
      case "GreetingCard": {
        this.addEyebrowRow(view, contentObj, innerW, "KINORA  ·  YOUR MORNING ROUTINE", false)
        const ch = 1.9
        const [hh] = fit(EYEBROW_H + ch + ROW_GAP, [1])
        const r = this.addHeaderRow(contentObj, innerW, hh, ["sun"], T.amberSoft, this._greetingMessage, T.fontTitle - 4, T.ivory, 0)
        this._greetingLabel = r.label
        view.pulseTarget = r.labelObject
        this.addRoutineChips(contentObj, innerW, ch)
        break
      }
      case "TaskCard": {
        this.addEyebrowRow(view, contentObj, innerW, "")
        const secondary = this._secondaryDefs.TaskCard || []
        const waitW = Math.min(5.2, innerW * 0.28)
        const [hh] = fit(EYEBROW_H + NEXT_H + ROW_GAP, [1])
        const r = this.addHeaderRow(contentObj, innerW, hh, TASK_ICONS, withAlpha(T.sage, 0.28), this._taskInstruction, T.fontTitle, T.ivory, waitW)
        this._taskLabel = r.label
        this._taskIcons = r.icons
        view.pulseTarget = r.labelObject
        for (const def of secondary) {
          // Secondary Wait: outlined, smaller label, still a full 5 cm target.
          const waitH = Math.min(btnH, 3.2)
          const wb = this.addButton(r.row, def, waitW, waitH, T.fontButtonSmall)
          const wbtn = wb.getComponent(Button.getTypeName()) as Button
          if (wbtn) wbtn.cornerRadius = waitH / 2
          view.buttons[def.label] = wb
        }
        r.rowLayout.refreshChildren()
        const next = this.addLabelRow(contentObj, "NextHint", innerW, NEXT_H, this._nextHint, T.fontCaption, T.sage)
        next.label.textAlignment = TextAlignment.Left
        next.label.wrapText = false
        const ni = next.object.getComponent(FlexItem.getTypeName()) as FlexItem
        if (ni) ni.flexShrink = 0
        this._nextLabel = next.label
        break
      }
      case "MedicationCard": {
        this.addEyebrowRow(view, contentObj, innerW, "")
        const [hh, qh, ph] = fit(EYEBROW_H, [0.45, 0.3, 0.25])
        const r = this.addHeaderRow(contentObj, innerW, hh, ["capsule"], T.amberSoft, this._medInstruction, T.fontTitle, T.ivory, 0)
        this._medTitleLabel = r.label
        view.pulseTarget = r.labelObject
        const q = this.addLabelRow(contentObj, "Question", innerW, qh, this._medQuestion, T.fontBody, T.ivorySoft)
        this._medQuestionLabel = q.label
        const p = this.addLabelRow(contentObj, "PendingMessage", innerW, ph, this._medPendingMessage, T.fontCaption, T.amber)
        this._medPendingLabel = p.label
        this._medPendingObject = p.object
        break
      }
      case "WaitCard": {
        this.addEyebrowRow(view, contentObj, innerW, "PAUSED")
        const [hh, bh] = fit(EYEBROW_H, [0.62, 0.38])
        const r = this.addHeaderRow(contentObj, innerW, hh, ["pause"], withAlpha(T.sage, 0.3), WAIT_TITLE, T.fontTitle, T.ivory, 0)
        view.pulseTarget = r.labelObject
        this.addLabelRow(contentObj, "Body", innerW, bh, WAIT_BODY, T.fontBody, T.sage)
        break
      }
      case "HelpCard": {
        this.addEyebrowRow(view, contentObj, innerW, "HELP")
        const [hh, bh] = fit(EYEBROW_H, [0.58, 0.42])
        const r = this.addHeaderRow(contentObj, innerW, hh, ["heart"], withAlpha(T.helpTint, 0.32), HELP_TITLE, T.fontTitle, T.ivory, 0)
        view.pulseTarget = r.labelObject
        this.addLabelRow(contentObj, "Body", innerW, bh, HELP_BODY, T.fontBody, T.helpTint)
        break
      }
      case "FinishCard": {
        this.addEyebrowRow(view, contentObj, innerW, "MORNING ROUTINE COMPLETE")
        const [ih, th, bh, ch] = fit(EYEBROW_H, [0.34, 0.2, 0.18, 0.28])
        this.addFinishIcon(contentObj, innerW, ih)
        const t = this.addLabelRow(contentObj, "Title", innerW, th, FINISH_TITLE, T.fontTitle + 6, T.mint)
        view.pulseTarget = t.object
        this.addLabelRow(contentObj, "Body", innerW, bh, FINISH_BODY, T.fontBody, T.ivorySoft)
        // Calm summary: the three routine stages, each marked complete.
        this.addRoutineChips(contentObj, innerW, ch, true)
        break
      }
    }

    if (hasButtons) {
      const rowObj = createChildSceneObjectWithParentLayer("MainButtonRow", contentObj)
      const item = rowObj.createComponent(FlexItem.getTypeName()) as FlexItem
      item.overrideHeight = btnH
      item.flexShrink = 0
      const row = rowObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
      row.direction = FlexDirection.Row
      row.width = innerW
      row.height = btnH
      row.justifyContent = FlexJustify.Center
      row.alignItems = FlexAlign.Center
      row.columnGap = COL_GAP
      const n = mains.length
      const bw = n === 1 ? Math.min(innerW, Math.max(innerW * 0.72, 8)) : (innerW - COL_GAP * (n - 1)) / n
      for (const def of mains) {
        view.buttons[def.label] = this.addButton(rowObj, def, bw, btnH, T.fontButton)
      }
      row.refreshChildren()
    }

    col.refreshChildren()
  }

  /** Eyebrow label (left) + three-step progress pills (right). */
  private addEyebrowRow(view: PaneView, parent: SceneObject, innerW: number, text: string, showProgress: boolean = true): void {
    const rowObj = createChildSceneObjectWithParentLayer("EyebrowRow", parent)
    const item = rowObj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideHeight = EYEBROW_H
    item.flexShrink = 0
    const row = rowObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
    row.direction = FlexDirection.Row
    row.width = innerW
    row.height = EYEBROW_H
    row.justifyContent = FlexJustify.SpaceBetween
    row.alignItems = FlexAlign.Center

    const progW = showProgress ? 3 * PILL_W + 2 * PILL_GAP : 0
    const labelW = showProgress ? Math.max(innerW - progW - COL_GAP, 2) : innerW
    const labelObj = createChildSceneObjectWithParentLayer("Eyebrow", rowObj)
    const li = labelObj.createComponent(FlexItem.getTypeName()) as FlexItem
    li.overrideWidth = labelW
    li.overrideHeight = EYEBROW_H
    const label = addContentToElement(labelObj, {
      text: text,
      textSize: T.fontEyebrow,
      textAlignment: TextAlignment.Left,
      sizeOverride: new vec2(labelW, EYEBROW_H),
    })
    label.wrapText = false
    this.tintText(label, T.sage)
    view.eyebrow = text.length > 0 ? null : label // dynamic eyebrow only when not fixed

    if (!showProgress) {
      row.refreshChildren()
      return
    }
    const progObj = createChildSceneObjectWithParentLayer("Progress", rowObj)
    const pi = progObj.createComponent(FlexItem.getTypeName()) as FlexItem
    pi.overrideWidth = progW
    pi.overrideHeight = EYEBROW_H
    pi.flexShrink = 0
    for (let i = 0; i < 3; i++) {
      const pill = createChildSceneObjectWithParentLayer("Pill_" + i, progObj)
      pill.getTransform().setLocalPosition(new vec3(-progW / 2 + PILL_W / 2 + i * (PILL_W + PILL_GAP), 0, 0.01))
      const rr = pill.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      rr.size = new vec2(PILL_W, PILL_H)
      rr.cornerRadius = PILL_H / 2
      rr.border = true
      rr.borderSize = 0.04
      view.pills.push(rr)
    }
    row.refreshChildren()
  }

  /** Header row: line-icon badge + flex-grow label (+ reserved trailing width for a secondary button). */
  private addHeaderRow(
    parent: SceneObject,
    innerW: number,
    rowH: number,
    icons: KinoraIconName[],
    accent: vec4,
    text: string,
    font: number,
    color: vec4,
    trailingW: number
  ): {row: SceneObject; rowLayout: FlexLayout; label: ElementContent; labelObject: SceneObject; icons: {[k: string]: SceneObject}} {
    const rowObj = createChildSceneObjectWithParentLayer("HeaderRow", parent)
    const item = rowObj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideHeight = rowH
    item.flexShrink = 1
    const row = rowObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
    row.direction = FlexDirection.Row
    row.width = innerW
    row.height = rowH
    row.justifyContent = FlexJustify.Start
    row.alignItems = FlexAlign.Center
    row.columnGap = COL_GAP

    const badgeSize = Math.max(Math.min(rowH, 3.2), 1.6)
    const badgeObj = createChildSceneObjectWithParentLayer("IconBadge", rowObj)
    const badgeItem = badgeObj.createComponent(FlexItem.getTypeName()) as FlexItem
    badgeItem.overrideWidth = badgeSize
    badgeItem.overrideHeight = badgeSize
    badgeItem.flexShrink = 0
    const badge = badgeObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    badge.size = new vec2(badgeSize, badgeSize)
    badge.cornerRadius = badgeSize / 2
    badge.backgroundColor = accent
    badge.border = true
    badge.borderSize = 0.05
    badge.borderColor = withAlpha(T.ivory, 0.3)
    const iconMap: {[k: string]: SceneObject} = {}
    for (let i = 0; i < icons.length; i++) {
      const ic = buildLineIcon(badgeObj, icons[i], badgeSize * 0.6, T.iconStroke, T.iconStrokeCm, 0.03)
      ic.enabled = i === 0
      iconMap[icons[i]] = ic
    }

    const labelW = Math.max(innerW - badgeSize - COL_GAP - (trailingW > 0 ? trailingW + COL_GAP : 0), 2)
    const labelObj = createChildSceneObjectWithParentLayer("Title", rowObj)
    const labelItem = labelObj.createComponent(FlexItem.getTypeName()) as FlexItem
    labelItem.overrideWidth = labelW
    labelItem.overrideHeight = rowH
    labelItem.flexGrow = 1
    labelItem.flexShrink = 1
    const label = addContentToElement(labelObj, {
      text: text,
      textSize: font,
      textAlignment: TextAlignment.Left,
      sizeOverride: new vec2(labelW, rowH),
    })
    label.wrapText = true
    this.tintText(label, color)

    row.refreshChildren()
    return {row: rowObj, rowLayout: row, label, labelObject: labelObj, icons: iconMap}
  }

  /** Greeting: the three routine stages as calm chips (icon + name). */
  private addRoutineChips(parent: SceneObject, innerW: number, rowH: number, completed: boolean = false): void {
    const rowObj = createChildSceneObjectWithParentLayer("RoutineRow", parent)
    const item = rowObj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideHeight = rowH
    item.flexShrink = 1
    const row = rowObj.createComponent(FlexLayout.getTypeName()) as FlexLayout
    row.direction = FlexDirection.Row
    row.width = innerW
    row.height = rowH
    row.justifyContent = FlexJustify.SpaceBetween
    row.alignItems = FlexAlign.Center
    const chipW = (innerW - 2 * COL_GAP) / 3
    const chipH = Math.min(rowH, 2.1)
    const accent = completed ? T.mint : T.sage
    for (let i = 0; i < 3; i++) {
      const chip = createChildSceneObjectWithParentLayer("Chip_" + i, rowObj)
      const ci = chip.createComponent(FlexItem.getTypeName()) as FlexItem
      ci.overrideWidth = chipW
      ci.overrideHeight = chipH
      ci.flexShrink = 0
      const bg = chip.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      bg.size = new vec2(chipW, chipH)
      bg.cornerRadius = chipH / 2
      bg.backgroundColor = withAlpha(T.panelInner, 0.7)
      bg.border = true
      bg.borderSize = completed ? 0.06 : 0.04
      bg.borderColor = withAlpha(accent, completed ? 0.75 : 0.4)
      const iconHolder = createChildSceneObjectWithParentLayer("ChipIcon", chip)
      const iconSize = chipH * 0.5
      iconHolder.getTransform().setLocalPosition(new vec3(-chipW / 2 + chipH * 0.5, 0, 0.02))
      buildLineIcon(iconHolder, completed ? "check" : STAGE_ICONS[i], iconSize, accent, T.iconStrokeCm * 0.75, 0.01)
      const textObj = createChildSceneObjectWithParentLayer("ChipText", chip)
      const textL = chipH * 0.95
      const textW = chipW - textL - chipH * 0.3
      textObj.getTransform().setLocalPosition(new vec3(-chipW / 2 + textL + textW / 2, 0, 0.02))
      const t = addContentToElement(textObj, {
        text: STAGE_LABELS[i],
        textSize: T.fontCaption,
        textAlignment: TextAlignment.Center,
        sizeOverride: new vec2(textW, chipH),
      })
      t.wrapText = false
      this.tintText(t, completed ? T.ivory : T.ivorySoft)
    }
    row.refreshChildren()
  }

  /** Finish: completion check icon + a single expanding glow ring. */
  private addFinishIcon(parent: SceneObject, innerW: number, rowH: number): void {
    const obj = createChildSceneObjectWithParentLayer("FinishIconRow", parent)
    const item = obj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = innerW
    item.overrideHeight = rowH
    item.flexShrink = 1
    const size = Math.max(Math.min(rowH, 3.4), 1.6)
    const ringObj = createChildSceneObjectWithParentLayer("SuccessRing", obj)
    ringObj.getTransform().setLocalPosition(new vec3(0, 0, 0.01))
    const ring = ringObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    ring.cullWhenTransparent = false
    ring.size = new vec2(size, size)
    ring.cornerRadius = size / 2
    ring.backgroundColor = new vec4(0, 0, 0, 0)
    ring.border = true
    ring.borderSize = 0.08
    ring.borderColor = withAlpha(T.mintGlow, 0)
    ringObj.enabled = false
    this._finishRing = ring
    // No filled disc under the check: on the additive display it adds nothing,
    // and overlapping fills depth-fight with the thin strokes.
    this._finishIcon = buildLineIcon(obj, "check", size * 0.92, T.mint, T.iconStrokeCm * 1.1, 0.06)
  }

  private addLabelRow(
    parent: SceneObject,
    name: string,
    innerW: number,
    rowH: number,
    text: string,
    font: number,
    color: vec4
  ): {object: SceneObject; label: ElementContent} {
    const obj = createChildSceneObjectWithParentLayer(name, parent)
    const item = obj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = innerW
    item.overrideHeight = rowH
    item.flexShrink = 1
    const label = addContentToElement(obj, {
      text: text,
      textSize: font,
      textAlignment: TextAlignment.Center,
      sizeOverride: new vec2(innerW, rowH),
    })
    label.wrapText = true
    this.tintText(label, color)
    return {object: obj, label}
  }

  private addButton(parent: SceneObject, def: ButtonDef, width: number, height: number, font: number): SceneObject {
    const obj = createChildSceneObjectWithParentLayer(def.objectName, parent)
    const item = obj.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = width
    item.overrideHeight = height
    item.flexShrink = 0
    const button = obj.createComponent(Button.getTypeName()) as Button
    button.setVariant({theme: "System3", shape: "Rectangle", style: def.style})
    button.size = new vec3(width, height, 1)
    button.initialize()
    button.onTriggerUp.add(() => def.fire())
    const label = addContentToElement(obj, {text: def.label, textSize: font})
    this.applyButtonFill(button, def.fill)
    this.tintText(label, FILLS[def.fill].text)
    return obj
  }

  // Recolors a Primary (gradient-based) button through the public per-state
  // gradient setters on RoundedRectangleVisual. No theme-private writes.
  private applyButtonFill(button: Button, fill: ButtonFill): void {
    const visual = button.visual
    if (!(visual instanceof RoundedRectangleVisual)) return
    const f = FILLS[fill]
    const base = f.base
    const idle = this.fillGradient(this.shade(base, 1.06), base)
    const hover = this.fillGradient(this.shade(base, 1.16), this.shade(base, 1.06))
    const pressed = this.fillGradient(this.shade(base, 0.9), this.shade(base, 0.82))
    const inactive = this.fillGradient(withAlpha(base, 0.3), withAlpha(base, 0.25))
    const border = this.fillGradient(f.border, withAlpha(f.border, f.border.w * 0.6))
    const borderHover = this.fillGradient(withAlpha(T.ivory, 0.9), withAlpha(T.ivory, 0.7))
    visual.baseType = "Gradient"
    visual.defaultGradient = idle
    visual.hoveredGradient = hover
    visual.triggeredGradient = pressed
    visual.toggledDefaultGradient = idle
    visual.toggledHoveredGradient = hover
    visual.toggledTriggeredGradient = pressed
    visual.inactiveGradient = inactive
    visual.borderDefaultGradient = border
    visual.borderHoveredGradient = borderHover
    visual.borderTriggeredGradient = borderHover
    visual.borderToggledDefaultGradient = border
    visual.borderToggledHoveredGradient = borderHover
    visual.borderToggledTriggeredGradient = borderHover
    visual.borderInactiveGradient = inactive
  }

  private fillGradient(top: vec4, bottom: vec4): GradientParameters {
    return {
      enabled: true,
      type: "Linear",
      start: new vec2(0, 1),
      end: new vec2(0, -1),
      stop0: {enabled: true, percent: 0, color: top},
      stop1: {enabled: true, percent: 1, color: bottom},
    }
  }

  private shade(c: vec4, k: number): vec4 {
    return new vec4(Math.min(1, c.x * k), Math.min(1, c.y * k), Math.min(1, c.z * k), c.w)
  }

  // ─── State application ─────────────────────────────────────────────

  private setActivePane(name: PaneName): void {
    const changed = this._activePane !== name
    this._activePane = name
    if (this._built) this.applyActivePane(changed)
  }

  private applyActivePane(animate: boolean): void {
    this.resetPulse()
    for (const name of PANE_NAMES) {
      const view = this._panes[name]
      if (view && view.host) view.host.enabled = name === this._activePane
    }
    const view = this._activePane !== "" ? this._panes[this._activePane] : null
    if (animate && view && view.host) {
      this.endPaneIn()
      this._paneInObject = view.host
      this._paneInElapsed = 0
      view.host.getTransform().setLocalScale(new vec3(PANE_IN_FROM, PANE_IN_FROM, 1))
      this.wakeAnim()
    }
    if (this._activePane === "FinishCard") {
      this._successElapsed = 0
      if (this._finishIcon) this._finishIcon.getTransform().setLocalScale(new vec3(0.6, 0.6, 1))
      if (this._finishRing) this._finishRing.getSceneObject().enabled = true
      this.wakeAnim()
    }
  }

  private applyTaskView(): void {
    if (this._taskLabel) this._taskLabel.text = this._taskInstruction
    const want = resolveIcon(this._taskIconName)
    for (const k in this._taskIcons) this._taskIcons[k].enabled = k === want
  }

  private applyNextHint(): void {
    if (this._nextLabel) this._nextLabel.text = this._nextHint
  }

  private applyMedicationView(): void {
    if (this._medTitleLabel) this._medTitleLabel.text = this._medInstruction
    if (this._medQuestionLabel) this._medQuestionLabel.text = this._medQuestion
    if (this._medPendingLabel) this._medPendingLabel.text = this._medPendingMessage
    if (this._medPendingObject) {
      this._medPendingObject.enabled = this._medPending
      const view = this._panes.MedicationCard
      if (view && view.content) view.content.refreshChildren()
    }
  }

  private applyProgress(): void {
    const eyebrow =
      this._stage >= 0 && this._stage < 3 ? "STEP " + (this._stage + 1) + " OF 3  ·  " + STAGE_LABELS[this._stage].toUpperCase() : ""
    for (const name of PANE_NAMES) {
      const view = this._panes[name]
      if (!view) continue
      if (view.eyebrow) view.eyebrow.text = eyebrow
      for (let i = 0; i < view.pills.length; i++) {
        const s = this._progress[i]
        const p = view.pills[i]
        if (s === "done") {
          p.backgroundColor = T.mint
          p.borderColor = withAlpha(T.mint, 0.9)
        } else if (s === "current") {
          p.backgroundColor = T.ivory
          p.borderColor = withAlpha(T.ivory, 0.9)
        } else if (s === "pending") {
          p.backgroundColor = T.amber
          p.borderColor = withAlpha(T.amber, 0.9)
        } else {
          p.backgroundColor = withAlpha(T.panelInner, 0.6)
          p.borderColor = withAlpha(T.sage, 0.45)
        }
      }
    }
  }

  private isActivePaneUsable(): boolean {
    if (this._activePane === "") return false
    if (!this._built) return true
    const view = this._panes[this._activePane]
    return !!(view && view.host)
  }

  private findActiveDef(label: string): ButtonDef | null {
    if (!this.isActivePaneUsable()) return null
    const defs = (this._mainDefs[this._activePane] || []).concat(this._secondaryDefs[this._activePane] || [])
    for (const d of defs) {
      if (d.label === label) return d
    }
    return null
  }

  // ─── Animation (bounded, self-disabling, no bounce) ────────────────

  private wakeAnim(): void {
    if (this._anim) this._anim.enabled = true
  }

  private tickAnim(): void {
    const dt = getDeltaTime()
    let busy = false

    if (this._paneInElapsed >= 0 && this._paneInObject && !isNull(this._paneInObject)) {
      this._paneInElapsed += dt
      const t = Math.min(this._paneInElapsed / T.paneInSec, 1)
      const s = PANE_IN_FROM + (1 - PANE_IN_FROM) * easeOut(t)
      this._paneInObject.getTransform().setLocalScale(new vec3(s, s, 1))
      if (t >= 1) this.endPaneIn()
      else busy = true
    }

    if (this._pulseElapsed >= 0 && this._pulseObject && !isNull(this._pulseObject)) {
      this._pulseElapsed += dt
      const t = Math.min(this._pulseElapsed / PULSE_DURATION, 1)
      const s = 1 + PULSE_AMPLITUDE * Math.sin(Math.PI * t)
      this._pulseObject.getTransform().setLocalScale(new vec3(s, s, 1))
      if (t >= 1) this.resetPulse()
      else busy = true
    }

    if (this._successElapsed >= 0) {
      this._successElapsed += dt
      const t = Math.min(this._successElapsed / T.successSec, 1)
      if (this._finishIcon && !isNull(this._finishIcon)) {
        const s = 0.6 + 0.4 * easeOut(Math.min(t / 0.6, 1))
        this._finishIcon.getTransform().setLocalScale(new vec3(s, s, 1))
      }
      if (this._finishRing) {
        const ringObj = this._finishRing.getSceneObject()
        const rs = 1 + 0.45 * easeOut(t)
        ringObj.getTransform().setLocalScale(new vec3(rs, rs, 1))
        // Fade via border alpha (the material opacity factor is not honoured here); off when done.
        this._finishRing.borderColor = withAlpha(T.mintGlow, 0.7 * (1 - t))
        ringObj.enabled = t < 1
      }
      if (t >= 1) this._successElapsed = -1
      else busy = true
    }

    if (!busy && this._anim) this._anim.enabled = false
  }

  private endPaneIn(): void {
    if (this._paneInObject && !isNull(this._paneInObject)) this._paneInObject.getTransform().setLocalScale(vec3.one())
    this._paneInObject = null
    this._paneInElapsed = -1
  }

  private resetPulse(): void {
    if (this._pulseObject && !isNull(this._pulseObject)) this._pulseObject.getTransform().setLocalScale(vec3.one())
    this._pulseObject = null
    this._pulseElapsed = -1
  }

  // ─── Helpers ───────────────────────────────────────────────────────

  private tintText(content: ElementContent, color: vec4): void {
    content.useTextColorOverride = true
    content.textColorOverride = color
  }

  private findByName(root: SceneObject, name: string): SceneObject | null {
    const count = root.getChildrenCount()
    for (let i = 0; i < count; i++) {
      const child = root.getChild(i)
      if (child.name === name) return child
    }
    for (let i = 0; i < count; i++) {
      const found = this.findByName(root.getChild(i), name)
      if (found) return found
    }
    return null
  }
}
