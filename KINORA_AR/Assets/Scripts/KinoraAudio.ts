/**
 * KinoraAudio
 *
 * Owns:      three SFX players (confirm chime, help tone, soft tap) built as child
 *            SceneObjects (KinoraSfx_Confirm / KinoraSfx_Help / KinoraSfx_Tap) under
 *            the KINORA root, each with its own AudioComponent in LowLatency mode.
 * Expects:   to sit on the KINORA root SceneObject; the three WAVs under
 *            Assets/GeneratedSFX/ (resolved via requireAsset at module load).
 * Must not:  play music, touch any sibling component, or do cross-component work
 *            in onAwake. Callers invoke playConfirm/playHelp/playTap after OnStart.
 */

const CONFIRM = requireAsset("../GeneratedSFX/ConfirmChime.wav") as AudioTrackAsset;
const HELP = requireAsset("../GeneratedSFX/HelpTone.wav") as AudioTrackAsset;
const TAP = requireAsset("../GeneratedSFX/SoftTap.wav") as AudioTrackAsset;

// Spoken instructions (pre-rendered offline, one WAV per step) used by Repeat.
// Resolved lazily and guarded: a missing voice file must never break the SFX above.
// Literal paths so Lens Studio bundles every voice file with the Lens.
function tryAsset(load: () => Asset): AudioTrackAsset | null {
    try {
        return load() as AudioTrackAsset;
    } catch (e) {
        print("[KinoraAudio] voice track unavailable: " + e);
        return null;
    }
}
function loadVoices(): { [step: string]: AudioTrackAsset | null } {
    return {
        Greeting: tryAsset(() => requireAsset("../GeneratedVoice/Voice_Greeting.wav")),
        Medication: tryAsset(() => requireAsset("../GeneratedVoice/Voice_Medication.wav")),
        CombHair: tryAsset(() => requireAsset("../GeneratedVoice/Voice_CombHair.wav")),
        Glasses: tryAsset(() => requireAsset("../GeneratedVoice/Voice_Glasses.wav")),
        GetDressed: tryAsset(() => requireAsset("../GeneratedVoice/Voice_GetDressed.wav")),
        Finish: tryAsset(() => requireAsset("../GeneratedVoice/Voice_Finish.wav")),
    };
}

@component
export class KinoraAudio extends BaseScriptComponent {
    @input
    @hint("SFX volume 0..1")
    sfxVolume: number = 0.5;

    private confirmAudio: AudioComponent | null = null;
    private helpAudio: AudioComponent | null = null;
    private tapAudio: AudioComponent | null = null;
    private voiceAudio: AudioComponent | null = null;
    private voiceTracks: { [step: string]: AudioTrackAsset | null } = {};
    private lastVoiceStep: string | null = null;

    onAwake(): void {
        const vol = Math.max(0, Math.min(1, this.sfxVolume));
        this.confirmAudio = this.buildPlayer("KinoraSfx_Confirm", CONFIRM, vol);
        this.helpAudio = this.buildPlayer("KinoraSfx_Help", HELP, vol);
        this.tapAudio = this.buildPlayer("KinoraSfx_Tap", TAP, vol);
        this.voiceTracks = loadVoices();
        const first = this.voiceTracks["Greeting"];
        if (first) {
            this.voiceAudio = this.buildPlayer("KinoraVoice", first, 1);
            if (this.voiceAudio) this.voiceAudio.playbackMode = Audio.PlaybackMode.LowPower;
        }
    }

    /** Speaks the instruction for a step (Repeat). Returns false if no voice is available. */
    public playInstruction(step: string): boolean {
        const track = this.voiceTracks[step];
        if (!this.voiceAudio || !track) return false;
        try {
            if (this.voiceAudio.isPlaying()) this.voiceAudio.stop(false);
            if (this.lastVoiceStep !== step) {
                this.voiceAudio.audioTrack = track;
                this.lastVoiceStep = step;
            }
            this.voiceAudio.play(1);
            return true;
        } catch (e) {
            print("[KinoraAudio] voice " + step + " failed: " + e);
            return false;
        }
    }

    public getLastVoiceStep(): string | null {
        return this.lastVoiceStep;
    }

    public playConfirm(): void {
        this.playOn(this.confirmAudio, "confirm");
    }

    public playHelp(): void {
        this.playOn(this.helpAudio, "help");
    }

    public playTap(): void {
        this.playOn(this.tapAudio, "tap");
    }

    private buildPlayer(name: string, track: AudioTrackAsset, volume: number): AudioComponent | null {
        try {
            if (!track) {
                print("[KinoraAudio] missing audio track for " + name);
                return null;
            }
            const obj = global.scene.createSceneObject(name);
            obj.setParent(this.getSceneObject());
            const audio = obj.createComponent("Component.AudioComponent") as AudioComponent;
            audio.audioTrack = track;
            audio.volume = volume;
            audio.playbackMode = Audio.PlaybackMode.LowLatency;
            return audio;
        } catch (e) {
            print("[KinoraAudio] failed to build " + name + ": " + e);
            return null;
        }
    }

    private playOn(audio: AudioComponent | null, label: string): void {
        if (!audio) {
            return;
        }
        try {
            if (audio.isPlaying()) {
                audio.stop(false);
            }
            audio.play(1);
        } catch (e) {
            print("[KinoraAudio] play " + label + " failed: " + e);
        }
    }
}
