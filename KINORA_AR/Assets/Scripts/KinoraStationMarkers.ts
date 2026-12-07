/**
 * KinoraStationMarkers.ts — station cues, completion checkmarks, info anchors.
 * Lives on: StationAnchors SceneObject.
 * Owns: station cue visibility (current task step only, with a scale fade and
 *   a slow breathing pulse), checkmark visibility + pop-in, checkmark click
 *   hit targets (ColliderComponent + Interactable) -> tap listeners, yaw-facing
 *   checkmarks toward the camera, InfoAnchor lookup.
 * Expects: wrappers Cue_<Step> / Checkmark_<Step> and InfoAnchor_<Step> wired
 *   via @input; cameraObject optional (falls back to world origin + 120 cm up).
 *   InteractionKit installed. Bootstrap may pre-place visuals under wrappers.
 * Must not: mutate any task/medication status (it only reports taps), touch the
 *   instantiated prefab's own transform (prefab root carries a 100x scale), or
 *   change cue wrapper rotations (Cue_GetDressed is pitched 90 by bootstrap).
 */

import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { StepId, TaskStepId, TASK_STEPS, isTaskStep } from "./KinoraSceneContracts";

const CUE_RING = requireAsset("../GeneratedMeshes/StationCueRing.glb") as ObjectPrefab; // 12 x 0.5 x 12, grounded
const CHECKMARK = requireAsset("../GeneratedMeshes/CompletionCheckmark.glb") as ObjectPrefab; // 8 x 8 x 1.5, centered, reads from -Z

const CHECK_HALF_HEIGHT_CM = 4;
const CHECK_POP_SEC = 0.4;
const PULSE_PERIOD_SEC = 3.0;
const PULSE_AMPLITUDE = 0.08;
const MIN_SCALE = 0.001;

type CueState = {
    wrapper: SceneObject;
    baseScale: vec3;
    progress: number; // 0 hidden .. 1 fully shown (linear time fraction)
    target: boolean;
    pulseTime: number;
};

type CheckState = {
    wrapper: SceneObject;
    visual: SceneObject | null;
    hit: SceneObject | null;
    interactable: Interactable | null;
    popT: number; // seconds since pop-in started, >= CHECK_POP_SEC when done
};

function easeOut(t: number): number {
    const c = Math.min(1, Math.max(0, t));
    return 1 - (1 - c) * (1 - c) * (1 - c);
}

@component
export class KinoraStationMarkers extends BaseScriptComponent {
    @input @hint("Camera Object") @allowUndefined cameraObject: SceneObject;

    @input cueMedication: SceneObject;
    @input cueCombHair: SceneObject;
    @input cueGlasses: SceneObject;
    @input cueGetDressed: SceneObject;

    @input checkmarkMedication: SceneObject;
    @input checkmarkCombHair: SceneObject;
    @input checkmarkGlasses: SceneObject;
    @input checkmarkGetDressed: SceneObject;

    @input infoAnchorMedication: SceneObject;
    @input infoAnchorCombHair: SceneObject;
    @input infoAnchorGlasses: SceneObject;
    @input infoAnchorGetDressed: SceneObject;

    @input @hint("Checkmark click box (cm)") checkmarkColliderCm: number = 12;
    @input @hint("Seconds before an open info card auto-hides") infoCardAutoHideSec: number = 5;
    @input @hint("Cue fade duration (s)") cueFadeSec: number = 0.6;

    private cues: { [k: string]: CueState } = {};
    private checks: { [k: string]: CheckState } = {};
    private infoAnchors: { [k: string]: SceneObject } = {};
    private tapListeners: ((step: TaskStepId) => void)[] = [];

    onAwake(): void {
        const cueIn: { [k in TaskStepId]: SceneObject } = {
            Medication: this.cueMedication,
            CombHair: this.cueCombHair,
            Glasses: this.cueGlasses,
            GetDressed: this.cueGetDressed,
        };
        const checkIn: { [k in TaskStepId]: SceneObject } = {
            Medication: this.checkmarkMedication,
            CombHair: this.checkmarkCombHair,
            Glasses: this.checkmarkGlasses,
            GetDressed: this.checkmarkGetDressed,
        };
        const infoIn: { [k in TaskStepId]: SceneObject } = {
            Medication: this.infoAnchorMedication,
            CombHair: this.infoAnchorCombHair,
            Glasses: this.infoAnchorGlasses,
            GetDressed: this.infoAnchorGetDressed,
        };

        const missing: string[] = [];
        for (const step of TASK_STEPS) {
            if (!cueIn[step]) missing.push("cue" + step);
            if (!checkIn[step]) missing.push("checkmark" + step);
            if (!infoIn[step]) missing.push("infoAnchor" + step);
        }
        if (missing.length > 0) {
            print("[KinoraStationMarkers] WARNING: unwired inputs (skipped): " + missing.join(", "));
        }

        for (const step of TASK_STEPS) {
            const cue = cueIn[step];
            if (cue) this.setupCue(step, cue);
            const check = checkIn[step];
            if (check) this.setupCheckmark(step, check);
            const info = infoIn[step];
            if (info) this.infoAnchors[step] = info;
        }

        this.createEvent("OnStartEvent").bind(() => this.onStart());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    private setupCue(step: TaskStepId, wrapper: SceneObject): void {
        if (wrapper.getChildrenCount() === 0) {
            if (CUE_RING) {
                CUE_RING.instantiate(wrapper);
            } else {
                print("[KinoraStationMarkers] WARNING: StationCueRing.glb missing; cue " + step + " has no visual");
            }
        }
        const baseScale = wrapper.getTransform().getLocalScale();
        wrapper.enabled = false;
        this.cues[step] = { wrapper, baseScale, progress: 0, target: false, pulseTime: 0 };
    }

    private setupCheckmark(step: TaskStepId, wrapper: SceneObject): void {
        let visual: SceneObject | null = null;
        if (wrapper.getChildrenCount() === 0) {
            visual = global.scene.createSceneObject("Checkmark_" + step + "_Visual");
            visual.setParent(wrapper);
            visual.getTransform().setLocalPosition(new vec3(0, CHECK_HALF_HEIGHT_CM, 0));
            if (CHECKMARK) {
                CHECKMARK.instantiate(visual);
            } else {
                print("[KinoraStationMarkers] WARNING: CompletionCheckmark.glb missing; checkmark " + step + " has no visual");
            }
        } else {
            const wantName = "Checkmark_" + step + "_Visual";
            const n = wrapper.getChildrenCount();
            for (let i = 0; i < n; i++) {
                const c = wrapper.getChild(i);
                if (c.name === wantName) {
                    visual = c;
                    break;
                }
            }
            if (!visual) visual = wrapper.getChild(0);
        }

        // Hit target.
        let hit: SceneObject | null = null;
        let interactable: Interactable | null = null;
        try {
            hit = global.scene.createSceneObject("Checkmark_" + step + "_Hit");
            hit.setParent(wrapper);
            hit.getTransform().setLocalPosition(new vec3(0, CHECK_HALF_HEIGHT_CM, 0));
            const ws = wrapper.getTransform().getWorldScale();
            const sx = Math.abs(ws.x) > 1e-6 ? Math.abs(ws.x) : 1;
            const sy = Math.abs(ws.y) > 1e-6 ? Math.abs(ws.y) : 1;
            const sz = Math.abs(ws.z) > 1e-6 ? Math.abs(ws.z) : 1;
            const collider = hit.createComponent("Physics.ColliderComponent") as ColliderComponent;
            const shape = Shape.createBoxShape();
            shape.size = new vec3(this.checkmarkColliderCm / sx, this.checkmarkColliderCm / sy, 4 / sz);
            collider.shape = shape;
            collider.fitVisual = false;
            interactable = hit.createComponent(Interactable.getTypeName()) as Interactable;
        } catch (e) {
            print("[KinoraStationMarkers] WARNING: failed to build hit target for " + step + ": " + e);
        }

        wrapper.enabled = false;
        this.checks[step] = { wrapper, visual, hit, interactable, popT: CHECK_POP_SEC };
    }

    private onStart(): void {
        for (const step of TASK_STEPS) {
            const st = this.checks[step];
            if (!st || !st.interactable) continue;
            const s: TaskStepId = step;
            st.interactable.onTriggerEnd.add(() => {
                this.handleTap(s);
            });
        }
        this.faceAllCheckmarks();
    }

    private onUpdate(): void {
        const dt = getDeltaTime();
        const fade = Math.max(0.01, this.cueFadeSec);

        for (const step of TASK_STEPS) {
            const c = this.cues[step];
            if (!c) continue;
            if (c.target) {
                if (!c.wrapper.enabled) c.wrapper.enabled = true;
                if (c.progress < 1) {
                    c.progress = Math.min(1, c.progress + dt / fade);
                    c.pulseTime = 0;
                    this.applyCueScale(c, MIN_SCALE + (1 - MIN_SCALE) * easeOut(c.progress));
                } else {
                    c.pulseTime += dt;
                    const pulse = 1 + (PULSE_AMPLITUDE / 2) * (1 - Math.cos((2 * Math.PI * c.pulseTime) / PULSE_PERIOD_SEC));
                    this.applyCueScale(c, pulse);
                }
            } else if (c.wrapper.enabled) {
                c.progress = Math.max(0, c.progress - dt / fade);
                // ease-out on the way down: fast start, gentle finish
                const k = 1 - easeOut(1 - c.progress);
                this.applyCueScale(c, MIN_SCALE + (1 - MIN_SCALE) * k);
                if (c.progress <= 0) {
                    c.wrapper.enabled = false;
                    c.pulseTime = 0;
                }
            }
        }

        for (const step of TASK_STEPS) {
            const st = this.checks[step];
            if (!st || !st.visual || !st.wrapper.enabled) continue;
            if (st.popT < CHECK_POP_SEC) {
                st.popT = Math.min(CHECK_POP_SEC, st.popT + dt);
                const s = MIN_SCALE + (1 - MIN_SCALE) * easeOut(st.popT / CHECK_POP_SEC);
                st.visual.getTransform().setLocalScale(new vec3(s, s, s));
            }
        }
    }

    private applyCueScale(c: CueState, k: number): void {
        c.wrapper.getTransform().setLocalScale(c.baseScale.uniformScale(k));
    }

    private cameraPosition(): vec3 {
        if (this.cameraObject) return this.cameraObject.getTransform().getWorldPosition();
        return new vec3(0, 120, 0);
    }

    private faceCheckmark(st: CheckState): void {
        const t = st.wrapper.getTransform();
        const cam = this.cameraPosition();
        const p = t.getWorldPosition();
        const d = new vec3(p.x - cam.x, 0, p.z - cam.z);
        if (d.length < 1e-4) return;
        t.setWorldRotation(quat.lookAt(d.normalize(), vec3.up()));
    }

    private faceAllCheckmarks(): void {
        for (const step of TASK_STEPS) {
            const st = this.checks[step];
            if (st) this.faceCheckmark(st);
        }
    }

    private handleTap(step: TaskStepId): boolean {
        const st = this.checks[step];
        if (!st || !st.wrapper.enabled) return false;
        for (const cb of this.tapListeners.slice()) {
            try {
                cb(step);
            } catch (e) {
                print("[KinoraStationMarkers] tap listener error: " + e);
            }
        }
        return true;
    }

    // ---------------- public API ----------------

    addTapListener(cb: (step: TaskStepId) => void): void {
        if (cb) this.tapListeners.push(cb);
    }

    setCurrentStep(step: StepId | null): void {
        const active = step !== null && step !== undefined && isTaskStep(step) ? step : null;
        for (const s of TASK_STEPS) {
            const c = this.cues[s];
            if (c) c.target = s === active;
        }
    }

    setCheckmarkVisible(step: TaskStepId, visible: boolean): void {
        const st = this.checks[step];
        if (!st) return;
        if (visible) {
            if (st.wrapper.enabled) {
                this.faceCheckmark(st);
                return;
            }
            st.wrapper.enabled = true;
            this.faceCheckmark(st);
            st.popT = 0;
            if (st.visual) st.visual.getTransform().setLocalScale(new vec3(MIN_SCALE, MIN_SCALE, MIN_SCALE));
        } else {
            st.wrapper.enabled = false;
            st.popT = CHECK_POP_SEC;
            if (st.visual) st.visual.getTransform().setLocalScale(vec3.one());
        }
    }

    isCheckmarkVisible(step: string): boolean {
        const st = this.checks[step];
        return !!st && st.wrapper.enabled;
    }

    getVisibleCueSteps(): TaskStepId[] {
        const out: TaskStepId[] = [];
        for (const s of TASK_STEPS) {
            const c = this.cues[s];
            if (c && c.target) out.push(s);
        }
        return out;
    }

    getCuePoint(step: TaskStepId): vec3 | null {
        const c = this.cues[step];
        return c ? c.wrapper.getTransform().getWorldPosition() : null;
    }

    getInfoAnchor(step: TaskStepId): SceneObject | null {
        return this.infoAnchors[step] || null;
    }

    simulateTap(step: string): boolean {
        if (!isTaskStep(step)) return false;
        return this.handleTap(step);
    }
}
