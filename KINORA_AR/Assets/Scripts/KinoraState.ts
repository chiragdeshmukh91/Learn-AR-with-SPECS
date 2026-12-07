/**
 * KinoraState.ts — pure state machine for KINORA AR.
 * Owns: current step, overlay (Help / Wait), medication status, completion
 * records, and repeat count.
 * Expects: nothing (pure module, not a @component).
 * Must not: touch the scene or UI, create timers, or access any component.
 */

import {
    StepId,
    TaskStepId,
    OverlayId,
    KinoraStateName,
    STEP_ORDER,
    isTaskStep,
    isDoneStep,
    TASK_NAMES,
    TEXT,
    formatClock,
    MedicationStatus,
} from "./KinoraSceneContracts";

export type CompletionRecord = { step: TaskStepId; taskName: string; time: string; method: string };

export class KinoraState {
    private clock: () => Date;
    private clockOverride: string | null = null;
    private step: StepId = "Greeting";
    private overlay: OverlayId | null = null;
    private medConfirmed = false;
    private medPending = false;
    private medTime = "";
    private completed: TaskStepId[] = [];
    private records: { [k: string]: CompletionRecord } = {};
    private repeatCount = 0;
    private listeners: Array<() => void> = [];

    constructor(clock?: () => Date) {
        this.clock = clock ? clock : () => new Date();
    }

    addListener(cb: () => void): void {
        this.listeners.push(cb);
    }

    setClockOverride(hhmm: string | null): void {
        this.clockOverride = hhmm;
    }

    getState(): KinoraStateName { return this.overlay !== null ? this.overlay : this.step; }
    getStep(): StepId { return this.step; }
    getOverlay(): OverlayId | null { return this.overlay; }
    isMedicationConfirmed(): boolean { return this.medConfirmed; }
    isMedicationPending(): boolean { return this.medPending; }

    getMedicationStatus(): MedicationStatus {
        if (this.medConfirmed) return "confirmed";
        if (this.medPending) return "pending";
        return "none";
    }

    getMedicationTime(): string { return this.medTime; }

    getMedicationStatusText(): string {
        if (this.medConfirmed) return TEXT.confirmMethod + " " + this.medTime;
        if (this.medPending) return TEXT.pendingStatus;
        return "";
    }

    getCompletedSteps(): TaskStepId[] { return this.completed.slice(); }

    getCompletionRecord(step: string): CompletionRecord | null {
        const r = this.records[step];
        return r ? r : null;
    }

    getRepeatCount(): number { return this.repeatCount; }

    start(): boolean {
        if (this.overlay !== null || this.step !== "Greeting") return false;
        this.step = "Medication";
        return this.commit();
    }

    done(): boolean {
        if (this.overlay !== null || !isDoneStep(this.step)) return false;
        this.record(this.step as TaskStepId);
        this.advance();
        return this.commit();
    }

    yes(): boolean {
        if (this.overlay !== null || this.step !== "Medication") return false;
        this.medConfirmed = true;
        this.medPending = false;
        this.medTime = this.record("Medication").time;
        this.advance();
        return this.commit();
    }

    notYet(): boolean {
        if (this.overlay !== null || this.step !== "Medication") return false;
        this.medPending = true;
        return this.commit();
    }

    help(): boolean {
        if (this.overlay !== null || !isTaskStep(this.step)) return false;
        this.overlay = "Help";
        return this.commit();
    }

    backFromHelp(): boolean {
        if (this.overlay !== "Help") return false;
        this.overlay = null;
        return this.commit();
    }

    wait(): boolean {
        if (this.overlay !== null || !isDoneStep(this.step)) return false;
        this.overlay = "Wait";
        return this.commit();
    }

    resume(): boolean {
        if (this.overlay !== "Wait") return false;
        this.overlay = null;
        return this.commit();
    }

    repeat(): boolean {
        if (this.overlay !== null || !isTaskStep(this.step)) return false;
        this.repeatCount++;
        return this.commit();
    }

    private now(): string {
        return this.clockOverride !== null ? this.clockOverride : formatClock(this.clock());
    }

    private record(step: TaskStepId): CompletionRecord {
        const rec: CompletionRecord = { step: step, taskName: TASK_NAMES[step], time: this.now(), method: TEXT.confirmMethod };
        if (this.completed.indexOf(step) < 0) this.completed.push(step);
        this.records[step] = rec;
        return rec;
    }

    private advance(): void {
        const i = STEP_ORDER.indexOf(this.step);
        if (i >= 0 && i < STEP_ORDER.length - 1) this.step = STEP_ORDER[i + 1];
    }

    private commit(): boolean {
        for (let i = 0; i < this.listeners.length; i++) this.listeners[i]();
        return true;
    }
}
