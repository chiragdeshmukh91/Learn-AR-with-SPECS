/**
 * ZZ_KinoraSelfTest.ts — TEMPORARY interim in-lens self-check (NOT LEAF).
 * Drives KinoraMain's public test API (real UIKit button trigger path +
 * checkmark tap handler) and prints KSELF PASS/FAIL lines per done criterion.
 * Remove after LEAF is installed and the real scenarios run.
 */
import { KinoraMain } from "./KinoraMain";

@component
export class ZZ_KinoraSelfTest extends BaseScriptComponent {
    private main: KinoraMain;
    private rig: SceneObject;
    private results: { [c: string]: string[] } = { C1: [], C2: [], C3: [], C4: [], C5: [] };
    private maxMain = 0;
    private maxCues = 0;

    onAwake(): void {
        this.createEvent("OnStartEvent").bind(() => {
            this.wait(2.5).then(() => this.run()).catch((e) => print("KSELF ERROR " + e + " " + (e && e.stack)));
        });
    }

    private find(name: string): SceneObject | null {
        const walk = (o: SceneObject): SceneObject | null => {
            if (o.name === name) return o;
            for (let i = 0; i < o.getChildrenCount(); i++) {
                const r = walk(o.getChild(i));
                if (r) return r;
            }
            return null;
        };
        for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
            const r = walk(global.scene.getRootObject(i));
            if (r) return r;
        }
        return null;
    }

    private wait(sec: number): Promise<void> {
        return new Promise((res) => {
            const ev = this.createEvent("DelayedCallbackEvent");
            ev.bind(() => res());
            ev.reset(sec);
        });
    }

    private check(c: string, name: string, ok: boolean, detail: string = ""): void {
        const line = (ok ? "PASS " : "FAIL ") + name + (detail ? " :: " + detail : "");
        this.results[c].push(line);
        print("KSELF " + c + " " + line);
    }

    private sample(): void {
        this.maxMain = Math.max(this.maxMain, this.main.getVisibleButtonLabels().length);
        this.maxCues = Math.max(this.maxCues, this.main.getVisibleCueSteps().length);
    }

    private noBadWords(): boolean {
        return this.main.getAllVisibleTexts().every((t) => !/verif|wrong|fail|missed|score|countdown/i.test(t));
    }

    private async press(label: string): Promise<boolean> {
        const ok = this.main.pressButton(label);
        await this.wait(0.6);
        this.sample();
        return ok;
    }

    private async run(): Promise<void> {
        const k = this.find("KINORA");
        this.rig = this.find("KINORA_SeatRig");
        this.main = k ? (k.getComponent(KinoraMain.getTypeName()) as KinoraMain) : null;
        if (!this.main || !this.rig) { print("KSELF ERROR KinoraMain or rig not found"); return; }
        const m = this.main;
        const J = (a: any) => JSON.stringify(a);
        this.sample();

        // ---- Greeting / C5 card placement
        const cardPos = m.getCardWorldPosition();
        this.check("C5", "greeting step at start", m.getStepName() === "Greeting", m.getStepName());
        this.check("C5", "card lower-center at start (below eye 120, ahead, centered)",
            cardPos.y < 120 && cardPos.y > 90 && Math.abs(cardPos.x) < 10 && cardPos.z < -30,
            J({ x: cardPos.x, y: cardPos.y, z: cardPos.z }));
        this.check("C5", "greeting shows exactly [Start]", J(m.getVisibleButtonLabels()) === J(["Start"]), J(m.getVisibleButtonLabels()));
        await this.press("Start");

        // ---- C2 Medication safety
        this.check("C1", "Start -> Medication", m.getStepName() === "Medication", m.getStepName());
        const medLabels = m.getVisibleButtonLabels();
        this.check("C2", "medication card labels == [Yes, Not yet, Help]", J(medLabels) === J(["Yes", "Not yet", "Help"]), J(medLabels) + " sec=" + J(m.getSecondaryButtonLabels()));
        this.check("C2", "medication card never shows Done", medLabels.concat(m.getSecondaryButtonLabels()).indexOf("Done") < 0);
        this.check("C2", "pressButton(Done) rejected on medication", (await this.press("Done")) === false && m.getStepName() === "Medication");
        this.check("C1", "medication cue only", J(m.getVisibleCueSteps()) === J(["Medication"]), J(m.getVisibleCueSteps()));
        await this.press("Not yet");
        this.check("C2", "Not yet -> pending, still on Medication, not confirmed",
            m.isMedicationPending() && !m.isMedicationConfirmed() && m.getStepName() === "Medication",
            "status=" + m.getMedicationStatusText());
        this.check("C2", "Not yet -> no checkmark", !m.isCheckmarkVisible("Medication"));
        this.check("C2", "Not yet -> calm message, no failure wording",
            m.getAllVisibleTexts().some((t) => t.indexOf("I'm here when you're ready") >= 0) && this.noBadWords(), J(m.getAllVisibleTexts()));
        await this.wait(3.0);
        this.check("C2", "time passing (3 s) does not confirm or advance",
            m.isMedicationPending() && !m.isMedicationConfirmed() && m.getStepName() === "Medication");
        this.check("C2", "Wait not available on medication (cannot skip)", (await this.press("Wait")) === false && m.getStepName() === "Medication");
        await this.press("Help");
        this.check("C4", "Help on medication shows reassurance + ask-someone-nearby prompt",
            m.getAllVisibleTexts().some((t) => t.indexOf("Help is on the way") >= 0) &&
            m.getAllVisibleTexts().some((t) => t.indexOf("know you'd like help") >= 0), J(m.getAllVisibleTexts()));
        await this.press("Back");
        this.check("C2", "Help -> back keeps medication pending (not confirmed)",
            m.getStepName() === "Medication" && m.isMedicationPending() && !m.isMedicationConfirmed());
        m.setClockOverride("8:12");
        await this.press("Yes");
        const rec = m.getCompletionRecord("Medication");
        this.check("C2", "Yes -> confirmed + checkmark at medication station", m.isMedicationConfirmed() && m.isCheckmarkVisible("Medication"));
        this.check("C2", "Yes -> record 'You confirmed' with time 8:12", !!rec && rec.method === "You confirmed" && rec.time === "8:12", J(rec));
        this.check("C2", "status label reads You confirmed + time", m.getMedicationStatusText().indexOf("You confirmed") >= 0, m.getMedicationStatusText());
        this.check("C1", "Yes -> CombHair", m.getStepName() === "CombHair", m.getStepName());

        // ---- C1 cue + arrow, C4 repeat/wait/help on an ordinary task
        this.check("C1", "one instruction: Let's comb your hair", m.getCurrentInstruction() === "Let's comb your hair", m.getCurrentInstruction());
        this.check("C1", "CombHair cue only", J(m.getVisibleCueSteps()) === J(["CombHair"]), J(m.getVisibleCueSteps()));
        this.check("C5", "task card main buttons [Done, Repeat, Help] + Wait secondary",
            J(m.getVisibleButtonLabels()) === J(["Done", "Repeat", "Help"]) && m.getSecondaryButtonLabels().indexOf("Wait") >= 0,
            J(m.getVisibleButtonLabels()) + " sec=" + J(m.getSecondaryButtonLabels()));
        this.check("C1", "facing forward: arrow visible pointing left to CombHair", m.isDirectionArrowVisible() && m.getDirectionSide() === "left", m.getDirectionSide());
        // turn the seated view toward the comb cue (rotate the seat rig; no walking)
        const rigT = this.rig.getTransform();
        const savedRot = rigT.getWorldRotation();
        const eye = rigT.getWorldPosition();
        const cue = this.find("Cue_CombHair").getTransform().getWorldPosition();
        rigT.setWorldRotation(quat.lookAt(eye.sub(cue).normalize(), vec3.up()));
        await this.wait(1.0);
        this.check("C1", "turned toward CombHair station: arrow hides", !m.isDirectionArrowVisible(), "side=" + m.getDirectionSide());
        rigT.setWorldRotation(savedRot);
        await this.wait(1.0);

        const rc = m.getRepeatCount();
        await this.press("Repeat");
        this.check("C4", "Repeat keeps step + counts repeat", m.getStepName() === "CombHair" && m.getRepeatCount() === rc + 1 && m.isCheckmarkVisible("Medication"));
        await this.press("Wait");
        this.check("C4", "Wait shows Take your time + Resume",
            m.getAllVisibleTexts().some((t) => t.indexOf("Take your time") >= 0) && J(m.getVisibleButtonLabels()).indexOf("Resume") >= 0,
            J(m.getVisibleButtonLabels()));
        this.check("C5", "only one card active during Wait", m.getActiveCardName() === "WaitCard", m.getActiveCardName());
        await this.press("Resume");
        this.check("C4", "Resume returns to CombHair, checkmarks kept", m.getStepName() === "CombHair" && m.isCheckmarkVisible("Medication") && m.isMedicationConfirmed());
        await this.press("Help");
        this.check("C4", "Help on task shows reassurance + ask-someone-nearby prompt",
            m.getAllVisibleTexts().some((t) => t.indexOf("Help is on the way") >= 0) &&
            m.getAllVisibleTexts().some((t) => t.indexOf("know you'd like help") >= 0));
        await this.press("Back");
        this.check("C4", "Help -> back returns to CombHair, progress kept", m.getStepName() === "CombHair" && J(m.getCompletedSteps()) === J(["Medication"]), J(m.getCompletedSteps()));

        await this.press("Done");
        this.check("C1", "Done -> Glasses (Let's get your glasses)", m.getStepName() === "Glasses" && m.getCurrentInstruction() === "Let's get your glasses");
        this.check("C1", "Glasses cue only", J(m.getVisibleCueSteps()) === J(["Glasses"]), J(m.getVisibleCueSteps()));
        await this.press("Done");
        this.check("C1", "Done -> GetDressed", m.getStepName() === "GetDressed" && m.getCurrentInstruction() === "Let's get dressed");
        this.check("C1", "GetDressed cue only", J(m.getVisibleCueSteps()) === J(["GetDressed"]), J(m.getVisibleCueSteps()));
        await this.press("Done");
        this.check("C1", "Done -> Finish 'You're ready…'", m.getStepName() === "Finish" &&
            m.getAllVisibleTexts().some((t) => t.indexOf("You're ready") >= 0), J(m.getAllVisibleTexts()));
        this.check("C1", "no cue at finish", m.getVisibleCueSteps().length === 0);

        // ---- C3 spatial memory
        const all4 = ["Medication", "CombHair", "Glasses", "GetDressed"];
        this.check("C3", "all 4 checkmarks stay visible at their stations", all4.every((s) => m.isCheckmarkVisible(s)));
        const before = J(m.getCompletedSteps()) + m.getStepName() + m.isMedicationConfirmed();
        m.tapCheckmark("Medication");
        await this.wait(0.6);
        const info = m.getInfoCardTexts();
        this.check("C3", "tap medication checkmark opens info card", m.isInfoCardOpen());
        this.check("C3", "info card: Morning medication / 8:12 / You confirmed",
            info.some((t) => t.indexOf("Morning medication") >= 0) && info.some((t) => t.indexOf("8:12") >= 0) &&
            info.some((t) => t.indexOf("You confirmed") >= 0), J(info));
        this.check("C3", "opening info card changes no status", J(m.getCompletedSteps()) + m.getStepName() + m.isMedicationConfirmed() === before);
        m.tapCheckmark("Medication");
        await this.wait(0.6);
        this.check("C3", "second tap closes info card", !m.isInfoCardOpen());
        m.tapCheckmark("CombHair");
        await this.wait(0.6);
        this.check("C3", "comb checkmark info shows Comb hair + You confirmed",
            m.getInfoCardTexts().some((t) => t.indexOf("Comb hair") >= 0) && m.getInfoCardTexts().some((t) => t.indexOf("You confirmed") >= 0), J(m.getInfoCardTexts()));
        await this.wait(5.6);
        this.check("C3", "info card fades after a few seconds", !m.isInfoCardOpen());

        // ---- C5 aggregates
        this.check("C5", "max main buttons on any card <= 3", this.maxMain <= 3, "max=" + this.maxMain);
        this.check("C5", "max visible cues at once <= 1", this.maxCues <= 1, "max=" + this.maxCues);
        this.check("C5", "routine completed using only card buttons", m.getStepName() === "Finish");
        this.check("C2", "no visible text ever says verified (final)", this.noBadWords());

        const summary: string[] = [];
        for (const c of ["C1", "C2", "C3", "C4", "C5"]) {
            const r = this.results[c];
            const fails = r.filter((l) => l.indexOf("FAIL") === 0).length;
            summary.push(c + "=" + (fails === 0 ? "PASS" : "FAIL") + "(" + (r.length - fails) + "/" + r.length + ")");
        }
        print("KSELF_SUMMARY " + summary.join(" "));
    }
}
