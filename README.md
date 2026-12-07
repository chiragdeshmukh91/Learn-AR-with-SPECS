# KINORA AR

**A calm spatial companion for the morning routine, built for Snap SPECS in Lens Studio.**

> *Technology should not remind people of what they have lost. It should help them hold on to what they can still do.*

Submission for the **Learn AR with SPECS** hackathon.

## The problem

People living with Parkinson's disease dementia often find a familiar morning routine hard to follow. They lose track of which step comes next, they can't remember whether they already took their medication, and holding or reading a phone checklist is difficult with tremor or from a wheelchair.

**Intended users:** a seated (wheelchair) person living with Parkinson's disease dementia, in their own bedroom, with a caregiver or family member nearby.

## What KINORA does

KINORA guides the person through the routine one calm step at a time, with guidance placed on the real stations of the room:

1. **Medication** at the bedside table
2. **Personal care** at the dressing table (comb hair, then glasses)
3. **Clothing** at the wardrobe
4. **Finish:** "You're ready. Take your day one moment at a time."

### Main functionality (all working in Lens Studio Preview)

- **One instruction at a time** on a compact, translucent card in the lower centre of the view. The card stays still for small head movements and glides back only after a clear head turn.
- **Station cues:** a soft ring marks the station for the current step.
- **Directional arrow:** when the current station is outside the forward field of view, a softly breathing arrow and a short prompt appear at the edge of the view, pointing left or right. The arrow fades out once the station is in view. The check uses head direction only (yaw), so a seated person never has to look down at the table to clear it. Hysteresis prevents flicker at the edge of the view.
- **Medication safety:** only **Yes** confirms medication. A confirmed dose is always labelled "You confirmed" with the time, and nothing claims it was verified. **Not yet** leaves the step pending (amber) with no failure message.
- **"Did I already do this?":** green checkmarks stay anchored at each completed station. Pinching one opens a small card with the task name, completion time and "You confirmed".
- **Help:** a reassuring card ("Let someone nearby know you'd like help.") with a return to the same step and progress kept. **No notification is sent.**
- **Repeat:** speaks the current instruction aloud (pre-recorded voice clips) and gently pulses it on the card. It does not change progress.
- **Wait / Resume:** pauses with "Take your time" and keeps all progress.
- **Tremor-friendly input:** few, large buttons, and a guard that ignores accidental double pinches.
- **Premium Calm visual style:** deep forest green, sage and mint accents, warm ivory type, translucent panels, custom line icons, restrained motion and soft audio cues.

### What it does *not* do (honest scope)

- It doesn't recognise real furniture, pills or clothes. The preview uses a stand-in virtual bedroom (`StandIn_Room`).
- No voice commands. Buttons (pinch) carry every action.
- No caregiver messaging and no verified medication. Status is self-reported only.
- Nothing is saved between sessions.
- **Not yet validated on SPECS hardware.** All testing so far was in the Lens Studio Preview.

## Technology and development workflow

- **Lens Studio 5.25** (TypeScript), targeting **Snap SPECS**
- **InteractionKit** and **Spectacles UI Kit** for pinch-able buttons and interactables
- **CLAD** (Lens Studio's Claude agent toolkit) together with the **Lens Studio MCP** server, used to plan, generate assets, write scripts and wire up the scene from an approved design brief (`devpost/design-brief.md`)
- **AI-generated 3D assets** (17 GLB furniture and prop models) and **procedurally synthesised SFX** (3 WAVs)
- **Offline text-to-speech** (Windows speech synthesis) used once at build time to pre-render the six spoken instructions (`Assets/GeneratedVoice/`). No runtime speech service is needed.
- **LEAF** (Lens Studio's integration-test framework): five scenarios (C1–C5), one for each done criterion in the design brief. They drive real pinches on UI Kit buttons and read state back from the running Lens.

## Open the project

1. Install **Lens Studio 5.25** or later, and **Git LFS** (`git lfs install`). Assets and packages are stored with LFS.
2. Clone this repository and open `KINORA_AR/KINORA_AR.esproj` in Lens Studio.
3. In the Preview panel, choose the SPECS device with **Interactive Preview**. Right-drag to look around, and click to pinch.
4. Press **Start** and follow the routine. Turn your view left and right to see the directional arrow appear and fade.
5. Optional: open the **LEAF** panel and run `kinora_c1_guided_routine` … `kinora_c5_calm_uncluttered`.

## Project structure

```text
Learn-AR-with-SPECS/
├── README.md                     This file
├── devpost/
│   ├── design-brief.md           Original approved design brief
│   ├── submission-description.md Devpost project description
│   └── demo-video-plan.md        Recording checklist for the < 3 min video
└── KINORA_AR/                    Lens Studio project
    ├── KINORA_AR.esproj          Project manifest
    ├── devpost/design-brief.md   Original brief (kept in place)
    ├── Assets/
    │   ├── Scene.scene           KINORA scene
    │   ├── Scripts/              KinoraMain (orchestrator), KinoraState (routine state machine),
    │   │                         KinoraMainCardUI, KinoraDirectionCue/UI, KinoraStationMarkers,
    │   │                         KinoraStationUI, KinoraCardFollower, KinoraAudio, KinoraTheme, …
    │   ├── Tests/                LEAF scenarios C1–C5 + shared kit and runner
    │   ├── GeneratedMeshes/      17 GLB models (furniture, props, arrow, cue ring, checkmark)
    │   ├── GeneratedSFX/         ConfirmChime, HelpTone, SoftTap
    │   └── GeneratedVoice/       Spoken instructions used by Repeat
    ├── Packages/                 InteractionKit, UI Kit, LEAF, Motion, Icons
    └── Plugins/                  LEAF plugin
```

## Test status (Lens Studio Preview)

| Scenario | Done criterion | Result |
|---|---|---|
| C1 | Guided routine and directional arrow field-of-view behaviour | Pass |
| C2 | Medication safety (Yes / Not yet, no verification wording) | Pass |
| C3 | Spatial memory (anchored checkmarks and info card) | Pass |
| C4 | Help, spoken Repeat, Wait/Resume with progress kept | Pass |
| C5 | Calm and uncluttered (button counts, one card, one cue) | Pass |

These results come from the Lens Studio Preview only. Comfort, readability and hand tracking on real SPECS remain unproven.
