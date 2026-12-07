/**
 * KinoraSceneContracts.ts — shared constants for KINORA AR.
 * Owns: step ids, step order, instructions, task names, icon hints, stable
 * SceneObject names, button labels, user-facing copy.
 * Expects: nothing (pure module, no @component).
 * Must not: touch the scene, import UI modules, or contain any wording that
 * claims a dose was checked by a system (findForbiddenWording guards this).
 */

export type StepId = "Greeting" | "Medication" | "CombHair" | "Glasses" | "GetDressed" | "Finish";
export type TaskStepId = "Medication" | "CombHair" | "Glasses" | "GetDressed";
export type OverlayId = "Help" | "Wait";
export type KinoraStateName = StepId | OverlayId;
export type StationId = "Medication" | "PersonalCare" | "Clothing";
export type MedicationStatus = "none" | "pending" | "confirmed";

export const STEP_ORDER: StepId[] = ["Greeting", "Medication", "CombHair", "Glasses", "GetDressed", "Finish"];
export const TASK_STEPS: TaskStepId[] = ["Medication", "CombHair", "Glasses", "GetDressed"];
/** Steps that use the ordinary Done / Repeat / Help (+ Wait) card. */
export const DONE_STEPS: TaskStepId[] = ["CombHair", "Glasses", "GetDressed"];

export function isTaskStep(s: string): s is TaskStepId {
    return (TASK_STEPS as string[]).indexOf(s) >= 0;
}
export function isDoneStep(s: string): boolean {
    return (DONE_STEPS as string[]).indexOf(s) >= 0;
}

export const STEP_INSTRUCTIONS: { [k in StepId]: string } = {
    Greeting: "Good morning. It's time for your morning routine.",
    Medication: "Time for your morning medication",
    CombHair: "Let's comb your hair",
    Glasses: "Let's get your glasses",
    GetDressed: "Let's get dressed",
    Finish: "You're ready. Take your day one moment at a time.",
};

export const TASK_NAMES: { [k in TaskStepId]: string } = {
    Medication: "Morning medication",
    CombHair: "Comb hair",
    Glasses: "Glasses",
    GetDressed: "Get dressed",
};

/** Material icon name hints (no icon PNGs imported; UI may ignore). */
export const STEP_ICONS: { [k in StepId]: string } = {
    Greeting: "wb_sunny",
    Medication: "medication",
    CombHair: "face",
    Glasses: "eyeglasses",
    GetDressed: "checkroom",
    Finish: "favorite",
};

export const STEP_STATION: { [k in TaskStepId]: StationId } = {
    Medication: "Medication",
    CombHair: "PersonalCare",
    Glasses: "PersonalCare",
    GetDressed: "Clothing",
};

export const TEXT = {
    greeting: STEP_INSTRUCTIONS.Greeting,
    medicationQuestion: "Have you taken your morning medication?",
    pendingMessage: "That's okay. I'm here when you're ready.",
    pendingStatus: "Pending",
    confirmMethod: "You confirmed",
    helpReassure: "It's okay. Help is on the way.",
    caregiverNotice: "Let someone nearby know you'd like help.",
    waitMessage: "Take your time",
    finish: STEP_INSTRUCTIONS.Finish,
};

export const LABELS = {
    start: "Start",
    done: "Done",
    repeat: "Repeat",
    help: "Help",
    wait: "Wait",
    resume: "Resume",
    yes: "Yes",
    notYet: "Not yet",
    back: "Back to step",
    close: "Close",
};

/** Stable SceneObject names (bootstrap creates these; LEAF finds them by name). */
export const NAMES = {
    cue: { Medication: "Cue_Medication", CombHair: "Cue_CombHair", Glasses: "Cue_Glasses", GetDressed: "Cue_GetDressed" } as { [k in TaskStepId]: string },
    checkmark: { Medication: "Checkmark_Medication", CombHair: "Checkmark_CombHair", Glasses: "Checkmark_Glasses", GetDressed: "Checkmark_GetDressed" } as { [k in TaskStepId]: string },
    infoAnchor: { Medication: "InfoAnchor_Medication", CombHair: "InfoAnchor_CombHair", Glasses: "InfoAnchor_Glasses", GetDressed: "InfoAnchor_GetDressed" } as { [k in TaskStepId]: string },
    statusLabel: "StatusLabel_Medication",
    infoCard: "CheckmarkInfoCard",
    directionArrow: "DirectionArrow",
    directionPrompt: "DirectionPrompt",
    mainCardAnchor: "MainCardAnchor",
};

/** Format a Date as H:MM (e.g. 8:12). */
export function formatClock(d: Date): string {
    const h = d.getHours();
    const m = d.getMinutes();
    return h + ":" + (m < 10 ? "0" + m : "" + m);
}

/** Returns every copy string that contains the forbidden "verif" stem (must be empty). */
export function findForbiddenWording(): string[] {
    const all: string[] = [];
    const collect = (o: { [k: string]: string }) => {
        for (const k in o) all.push(o[k]);
    };
    collect(STEP_INSTRUCTIONS as any);
    collect(TASK_NAMES as any);
    collect(TEXT as any);
    collect(LABELS as any);
    return all.filter((s) => /verif/i.test(s));
}
