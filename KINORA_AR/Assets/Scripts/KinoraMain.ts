/**
 * KinoraMain.ts — entry orchestrator for KINORA AR (on the KINORA root).
 * Owns: the KinoraState instance, State -> view rendering (main card, station
 * status, cues, checkmarks, direction cue), button routing, the checkmark info
 * card toggle + auto-hide, and the public LEAF test API.
 * Expects (@input, wired by bootstrap): mainCard, stationUI, directionUI,
 * markers, directionCue, cardFollower, audio.
 * Must not: create UI text/UIKit components, confirm medication anywhere but
 * Yes, advance state on a timer, or let the info card touch state.
 */
import { KinoraMainCardUI } from "./KinoraMainCardUI";
import { KinoraStationUI } from "./KinoraStationUI";
import { KinoraDirectionUI } from "./KinoraDirectionUI";
import { KinoraStationMarkers } from "./KinoraStationMarkers";
import { KinoraDirectionCue } from "./KinoraDirectionCue";
import { KinoraCardFollower } from "./KinoraCardFollower";
import { KinoraAudio } from "./KinoraAudio";
import { KinoraState, CompletionRecord } from "./KinoraState";
import {
    StepId,
    TaskStepId,
    TASK_STEPS,
    STEP_ORDER,
    STEP_INSTRUCTIONS,
    STEP_ICONS,
    TASK_NAMES,
    TEXT,
    isTaskStep,
    findForbiddenWording,
} from "./KinoraSceneContracts";

type ButtonAction = "start" | "done" | "repeat" | "help" | "wait" | "resume" | "yes" | "notYet" | "back";

@component
export class KinoraMain extends BaseScriptComponent {
    @input
    @hint("Wireframe every collider (takes effect on preview restart)")
    debugColliders: boolean = false;

    @input
    @hint("KinoraMainCardUI on MainCardAnchor")
    mainCard: KinoraMainCardUI;

    @input
    @hint("KinoraStationUI (status label + info card)")
    stationUI: KinoraStationUI;

    @input
    @hint("KinoraDirectionUI on DirectionPrompt")
    directionUI: KinoraDirectionUI;

    @input
    @hint("KinoraStationMarkers on StationAnchors")
    markers: KinoraStationMarkers;

    @input
    @hint("KinoraDirectionCue on DirectionCue")
    directionCue: KinoraDirectionCue;

    @input
    @hint("KinoraCardFollower on MainCardAnchor")
    cardFollower: KinoraCardFollower;

    @input
    @hint("KinoraAudio on KINORA")
    audio: KinoraAudio;

    private state: KinoraState = new KinoraState();
    private started = false;
    private refsOk = false;
    private lastActionTime = -1000;
    private static readonly DOUBLE_TAP_GUARD_SEC = 0.3;
    private infoStep: TaskStepId | null = null;

    onAwake(): void {
        const missing: string[] = [];
        if (!this.mainCard) missing.push("mainCard");
        if (!this.stationUI) missing.push("stationUI");
        if (!this.directionUI) missing.push("directionUI");
        if (!this.markers) missing.push("markers");
        if (!this.directionCue) missing.push("directionCue");
        if (!this.cardFollower) missing.push("cardFollower");
        if (!this.audio) missing.push("audio");
        if (missing.length > 0) {
            print("KinoraMain: required @input not wired: " + missing.join(", ") + ". Check bootstrap Phase B.");
        }
        this.refsOk = missing.length === 0;
        const bad = findForbiddenWording();
        if (bad.length > 0) print("KinoraMain: forbidden wording in contracts: " + bad.join(" | "));

        this.createEvent("OnStartEvent").bind(() => this.onStart());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
        if (this.debugColliders) this.setColliderDebugAll(this.getSceneObject(), true);
    }

    // ---------------------------------------------------------------- lifecycle
    private onStart(): void {
        if (!this.refsOk) return;
        const c = this.mainCard;
        c.onStart.add(() => this.act("start"));
        c.onDone.add(() => this.act("done"));
        c.onRepeat.add(() => this.act("repeat"));
        c.onHelp.add(() => this.act("help"));
        c.onWait.add(() => this.act("wait"));
        c.onResume.add(() => this.act("resume"));
        c.onYes.add(() => this.act("yes"));
        c.onNotYet.add(() => this.act("notYet"));
        c.onBackFromHelp.add(() => this.act("back"));
        this.stationUI.onCloseInfoCard.add(() => this.closeInfoCard());
        this.markers.addTapListener((step) => this.onCheckmarkTapped(step));
        this.state.addListener(() => this.render());
        this.started = true;
        this.render();
    }

    private onUpdate(): void {
        // KinoraStationUI owns the auto-hide timer (autoHideSec) and does not fire
        // onCloseInfoCard when it auto-hides; only track that here so the next tap
        // re-opens instead of toggling a card that is already gone.
        if (!this.started || this.infoStep === null) return;
        if (!this.stationUI.isInfoCardVisible()) this.infoStep = null;
    }

    // ---------------------------------------------------------------- actions
    private act(action: ButtonAction): boolean {
        // Tremor guard: a shaky double pinch lands on the NEXT card's button in the same
        // spot (Done -> Done, Yes -> Done, Help -> Back) and would skip a step or record a
        // confirmation the person never gave. Ignore a second action within this window.
        const now = getTime();
        if (now - this.lastActionTime < KinoraMain.DOUBLE_TAP_GUARD_SEC) return false;
        let ok = false;
        switch (action) {
            case "start": ok = this.state.start(); break;
            case "done": ok = this.state.done(); break;
            case "repeat": ok = this.state.repeat(); break;
            case "help": ok = this.state.help(); break;
            case "wait": ok = this.state.wait(); break;
            case "resume": ok = this.state.resume(); break;
            case "yes": ok = this.state.yes(); break;
            case "notYet": ok = this.state.notYet(); break;
            case "back": ok = this.state.backFromHelp(); break;
        }
        if (ok) this.lastActionTime = now;
        if (!ok || !this.refsOk) return ok;
        if (action === "yes" || action === "done") this.audio.playConfirm();
        else if (action === "help") this.audio.playHelp();
        else this.audio.playTap();
        if (action === "repeat") {
            this.mainCard.pulseInstruction();
            this.audio.playInstruction(this.state.getStep());
        }
        return ok;
    }

    private render(): void {
        if (!this.started) return;
        const st = this.state;
        const overlay = st.getOverlay();
        const step = st.getStep();

        if (overlay === "Help") this.mainCard.showHelp();
        else if (overlay === "Wait") this.mainCard.showWait();
        else if (step === "Greeting") this.mainCard.showGreeting(TEXT.greeting);
        else if (step === "Medication")
            this.mainCard.showMedication({
                instruction: STEP_INSTRUCTIONS.Medication,
                question: TEXT.medicationQuestion,
                pending: st.isMedicationPending(),
                pendingMessage: TEXT.pendingMessage,
            });
        else if (step === "Finish") this.mainCard.showFinish();
        else {
            this.mainCard.setNextHint(this.nextHintFor(step));
            this.mainCard.showTask({ stepId: step, instruction: STEP_INSTRUCTIONS[step], iconName: STEP_ICONS[step] });
        }

        const taskStep: TaskStepId | null = isTaskStep(step) ? step : null;
        this.markers.setCurrentStep(taskStep);
        const done = st.getCompletedSteps();
        for (const s of TASK_STEPS) {
            const shouldShow = done.indexOf(s) >= 0;
            if (shouldShow !== this.markers.isCheckmarkVisible(s)) this.markers.setCheckmarkVisible(s, shouldShow);
        }
        this.stationUI.setMedicationStatus(st.getMedicationStatus(), st.getMedicationTime());

        this.mainCard.setProgress(this.progressStates(step, done), this.stageOf(step));

        // Direction guidance only while the user is actively on a task step:
        // never during Help / Wait overlays, Greeting or Finish (cleared instantly).
        if (taskStep !== null && overlay === null) {
            this.directionCue.setTarget(this.markers.getCuePoint(taskStep), STEP_INSTRUCTIONS[taskStep]);
        } else {
            this.directionCue.clearNow();
        }
    }

    /** Quiet orientation line for the task card: what follows this step (never a countdown). */
    private nextHintFor(step: string): string {
        const i = STEP_ORDER.indexOf(step as StepId);
        const next = i >= 0 && i + 1 < STEP_ORDER.length ? STEP_ORDER[i + 1] : null;
        if (next === null || next === "Finish") return "This is the last step";
        return isTaskStep(next) ? "Next: " + TASK_NAMES[next] : "";
    }

    /** Routine stage for the three-step progress row: Medication, Personal care, Clothing. */
    private stageOf(step: string): number {
        if (step === "Medication") return 0;
        if (step === "CombHair" || step === "Glasses") return 1;
        if (step === "GetDressed") return 2;
        return -1;
    }

    private progressStates(step: string, done: string[]): string[] {
        if (step === "Finish") return ["done", "done", "done"];
        const stage = this.stageOf(step);
        const med = this.state.isMedicationConfirmed() ? "done" : stage === 0 ? "current" : this.state.isMedicationPending() ? "pending" : "upcoming";
        const care = done.indexOf("CombHair") >= 0 && done.indexOf("Glasses") >= 0 ? "done" : stage === 1 ? "current" : "upcoming";
        const cloth = done.indexOf("GetDressed") >= 0 ? "done" : stage === 2 ? "current" : "upcoming";
        return [med, care, cloth];
    }

    private onCheckmarkTapped(step: TaskStepId): void {
        if (!this.started) return;
        // Opening / closing the info card never touches the state machine.
        if (this.infoStep === step && this.stationUI.isInfoCardVisible()) {
            this.closeInfoCard();
            this.audio.playTap();
            return;
        }
        const rec = this.state.getCompletionRecord(step);
        const anchor = this.markers.getInfoAnchor(step);
        if (!rec || !anchor) return;
        this.stationUI.showInfoCard({ taskName: rec.taskName, timeText: rec.time, method: rec.method }, anchor);
        this.infoStep = step;
        this.audio.playTap();
    }

    private closeInfoCard(): void {
        if (this.refsOk && this.stationUI.isInfoCardVisible()) this.stationUI.hideInfoCard();
        this.infoStep = null;
    }

    // ---------------------------------------------------------------- LEAF test API
    getState(): string { return this.state.getState(); }
    getStepName(): string { return this.state.getStep(); }
    isMedicationConfirmed(): boolean { return this.state.isMedicationConfirmed(); }
    isMedicationPending(): boolean { return this.state.isMedicationPending(); }
    getMedicationStatusText(): string { return this.state.getMedicationStatusText(); }
    getCompletedSteps(): string[] { return this.state.getCompletedSteps().slice(); }
    getCompletionRecord(step: string): { taskName: string; time: string; method: string } | null {
        const r: CompletionRecord | null = this.state.getCompletionRecord(step);
        return r ? { taskName: r.taskName, time: r.time, method: r.method } : null;
    }
    getVisibleButtonLabels(): string[] { return this.refsOk ? this.mainCard.getMainButtonLabels() : []; }
    getSecondaryButtonLabels(): string[] { return this.refsOk ? this.mainCard.getSecondaryButtonLabels() : []; }
    getActiveCardName(): string { return this.refsOk ? this.mainCard.getActivePaneName() : ""; }
    getCurrentInstruction(): string {
        const o = this.state.getOverlay();
        if (o === "Help") return TEXT.helpReassure;
        if (o === "Wait") return TEXT.waitMessage;
        return STEP_INSTRUCTIONS[this.state.getStep() as StepId];
    }
    getRepeatCount(): number { return this.state.getRepeatCount(); }
    /** Step whose spoken instruction Repeat last played (null if none / voice unavailable). */
    getLastSpokenStep(): string | null { return this.refsOk ? this.audio.getLastVoiceStep() : null; }
    getVisibleCueSteps(): string[] { return this.refsOk ? this.markers.getVisibleCueSteps().slice() : []; }
    isCheckmarkVisible(step: string): boolean { return this.refsOk && this.markers.isCheckmarkVisible(step); }
    isInfoCardOpen(): boolean { return this.refsOk && this.stationUI.isInfoCardVisible(); }
    getInfoCardTexts(): string[] { return this.isInfoCardOpen() ? this.stationUI.getVisibleTexts() : []; }
    isDirectionArrowVisible(): boolean { return this.refsOk && this.directionCue.isArrowVisible(); }
    /** Rendered arrow fade 0..1 (0 = fully faded out). */
    getDirectionArrowFade(): number { return this.refsOk ? this.directionCue.getFade() : 0; }
    getDirectionSide(): "left" | "right" | "none" { return this.refsOk ? this.directionCue.getSide() : "none"; }
    getAllVisibleTexts(): string[] {
        if (!this.refsOk) return [];
        return this.mainCard.getVisibleTexts()
            .concat(this.stationUI.getVisibleTexts())
            .concat(this.directionUI.getVisibleTexts());
    }
    getCardWorldPosition(): vec3 { return this.refsOk ? this.cardFollower.getCardWorldPosition() : vec3.zero(); }
    /** Presses a button by its visible label. Hidden labels (e.g. Done on Medication) do nothing. */
    pressButton(label: string): boolean {
        if (!this.started) return false;
        const want = label.trim().toLowerCase();
        const visible = this.getVisibleButtonLabels().concat(this.getSecondaryButtonLabels());
        let match: string | null = null;
        for (const v of visible) if (v.trim().toLowerCase() === want) match = v;
        if (match === null) for (const v of visible) if (v.trim().toLowerCase().indexOf(want) === 0) match = v;
        if (match === null) return false;
        // Go through the real UIKit button path (fires the same event a pinch does).
        return this.mainCard.triggerButton(match);
    }
    tapCheckmark(step: string): boolean { return this.refsOk && this.markers.simulateTap(step); }
    setClockOverride(hhmm: string | null): void { this.state.setClockOverride(hhmm); }
    getTaskName(step: string): string { return isTaskStep(step) ? TASK_NAMES[step] : ""; }

    // ---------------------------------------------------------------- debug
    private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
        const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
        if (c) c.debugDrawEnabled = enable;
        const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent | null;
        if (b) b.debugDrawEnabled = enable;
        for (let i = 0; i < obj.getChildrenCount(); i++) this.setColliderDebugAll(obj.getChild(i), enable);
    }
}
