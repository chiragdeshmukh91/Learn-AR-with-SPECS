---
status: approved
---

# Design brief: KINORA AR

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
A person living with Parkinson's disease dementia sits in their wheelchair in their familiar bedroom on a quiet morning. KINORA, a calm spatial companion, guides them one step at a time through their morning medication and self-care routine: medication, then personal care, then clothing. It leaves a green checkmark at each station they finish, so KINORA "remembers the journey through the morning, even when the person cannot remember every step themselves." It ends with: "You're ready. Take your day one moment at a time."

Guiding idea: *Technology should not remind people of what they have lost. It should help them hold on to what they can still do.*

## Why it belongs on glasses
- Uses: **draws in the world** (cues and completion markers sit on the real stations: bedside table, dressing table, wardrobe) and **leaves your body free** (eyes up, hands free for pills, comb and clothes, no phone to hold from a wheelchair).
- Why it's better than the phone or laptop version: a phone checklist is one more object to find, hold and read, and it can't show *where* a task happened. Here, the answer to "Did I already do this?" is waiting at the station itself, so the person doesn't have to remember it or look it up.

## Product or overlay
- Type: **overlay**. It responds to the person's real bedroom stations and real routine.
- What the real version would sense: the bedside medication station, dressing table and wardrobe in the person's own room, and voice commands. Ideally also a caregiver system that could verify medication.
- Stand-in for the preview:
  - A simple virtual bedroom at real size, built from light-colored primitives or generated models: a **bedside table** with a medication organizer, water glass and checklist card; a **dressing table** with a mirror, comb, hairbrush and spectacles; an **accessible wardrobe**. KINORA's cues attach to these. Keep them obviously "stand-in furniture" in the scene hierarchy (e.g. a `StandIn_Room` parent).
  - **Caregiver contact is simulated.** Help shows "Your caregiver has been notified." Nothing is actually sent.
  - **Medication status is self-reported only.** The preview has no verification system. A green medication marker **always** carries the label **"You confirmed"** and the time. Wording, icon and label must never suggest that KINORA, a sensor or a caregiver verified the dose, so no "Verified", "Taken ✓ (confirmed by system)" or similar. Verified administration is a future, hardware/system-dependent idea and is not represented in this build's UI.
  - All voice commands are replaced by buttons (see Hands and input).

## Where things live
**All measurements below are provisional simulation values, to be tested in the preview and adjusted.** Expose them as tunable inputs (eye height, station distances and angles, card size and distance), not hard-coded constants.

- **Seated, stationary user.** The user sits in a wheelchair that never moves during the routine. The person only turns their head: ahead-right to medication, ahead-left to the wardrobe, left to the dressing table.
- **Wheelchair reach.** Every station's surface and objects are within comfortable seated reach. The person should not need to stretch, lean forward or reposition the wheelchair. Each station's nearest edge is **46 to 58 cm** from the seated origin, leaving clearance around a wheelchair about 65 cm wide with footrests to about 50 cm forward `(default)`.

### Spatial layout (single source of truth)
**Origin = the seated camera position**, at x = 0, z = 0, with eye height **y = 120 cm** above the floor (adjustable simulation default). Lens Studio axes: +x is right, +y is up (measured from the floor, y = 0), and −z is forward (the camera faces −z at start). Changing eye height moves only the camera. The room stays on the floor. All values are `(default)` and provisional.

| Element | Footprint / size (cm) | Position | Bearing from origin | Nearest edge from origin |
|---|---|---|---|---|
| Medication station (accessible bedside table) | 50 wide (x) × 40 deep (z), top at y = 70 | spans x 30 to 80, z −35 to −75; center (55, 70, −55) | 45° right | 46 cm |
| Clothing station (accessible wardrobe) | 80 wide (x) × 45 deep (z) × 160 tall; low clothes rail at y 80 to 110 | spans x −75 to 5, z −57.5 to −102.5; front face at z = −57.5 | 24° left | 58 cm |
| Personal care station (accessible dressing table + mirror) | 45 deep (x) × 80 wide (z), top at y = 72, knee clearance below, mirror 60 × 50 above | spans x −47.5 to −92.5, z −40 to 40; faces +x toward the user; center (−70, 72, 0) | 90° left | 47.5 cm |
| Main guidance card | about 20 × 14 | about 60 cm in front of the current view direction, about 18 cm below eye height (start: (0, 102, −60)) | lower-center of view | n/a |
| Station cue (glow ring) | about 12 diameter | on each station's top surface, beside its key object, on the side nearest the user | at its station | n/a |
| Completion checkmark | about 8 tall, clickable area about 12 × 12 | about 15 cm above each station's top surface, near its front edge | at its station | n/a |

Stations don't overlap each other or the wheelchair zone. The wardrobe's right side (x = 5) leaves about 25 cm before the medication table (x = 30).

- **Main guidance card:** compact and in a consistent lower-central position, slightly below eye level (see the table). About **20 × 14 cm** `(default)`, sized to sit well inside the narrow SPECS view instead of filling it. Rounded, translucent, light-tinted glass. One large icon (about 5 cm) `(default)`, one short instruction of 2 to 6 words in large text (cap height about 1.5 cm or more) `(default)`, and a context-sensitive row of large buttons underneath. It must not cover the hands, the wheelchair controls or the station objects.
- **Card movement:** the card stays still while the head moves a little. It re-centers only when the person has clearly turned away, past about 25° from the card `(default)`, and then glides slowly back to the lower-center (about 0.5 s ease, no bounce) `(default)`. It never jitters or follows every small head movement.
- **Medication station:** holds the medication organizer, water glass and checklist card, within reach on the near half of the table.
- **Personal care station:** comb, hairbrush and spectacles on the near half of the table, within reach. Mirror above.
- **Clothing station:** frequently used clothes on the low rail at the front of the wardrobe, within seated reach.
- **Station cue:** a soft glowing ring or halo, **anchored to the station**, beside the active station's object (beside, not over it). Neutral or amber tint.
- **Completion markers:** a green checkmark, **anchored to its station** and **clickable** (see Hands and input). It appears once the task is confirmed, stays visible for the rest of the routine, and never follows the head.
- **Directional arrow:** a small, soft arrow at the edge of the visible area, pointing toward the next station when it is out of view.

## Hands and input
In the preview every action is a large clickable (pinch) button on the main card, built with UI Kit / SIK. Buttons are big and few, at least **5 cm** tall with generous spacing `(default)`, filling most of the compact card's width, because tremor and stiffness make small targets hard. They highlight when aimed at. No reaching to floating objects is ever required, no complicated gestures, no timers.

Context-sensitive buttons (never all five at once):
- **Ordinary task card:** **Done** (prominent green, checkmark: confirms the current non-medication task and moves to the next step), **Repeat** (small secondary: shows the current instruction again, with a gentle pulse), **Help**.
- **Medication card:** "Have you taken your morning medication?" It shows exactly three buttons, and **never** shows Done:
  - **Yes** (green): the only action that creates the medication confirmation. It records a self-reported "You confirmed" status with the current time, places the green checkmark at the medication station, and moves to the next step.
  - **Not yet** (soft amber): leaves medication **pending** (amber indicator at the station, no checkmark) with a calm message such as "That's okay. I'm here when you're ready." No failure message. The card stays on the medication step and keeps offering Yes / Not yet / Help `(default)`.
  - **Help**: shows reassurance and the simulated caregiver notification, then returns to the medication card with its status unchanged.
  - **Rule:** the medication step can only become confirmed through Yes. The ordinary Done button, Repeat, Wait/Resume, Help, time passing or any other progression must never confirm or skip medication.
- **During an active task:** **Wait** as a secondary action. It pauses guidance and shows a calm "Take your time" state with a Resume button. Progress is kept.
- **Help** is always available. It shows a reassuring message ("It's okay. Help is on the way.") and a simulated caregiver notification, then lets them return to the step they were on, with progress kept.
- **"Did I already do this?": clickable checkmark.** Each completion checkmark is visually anchored to its station and is also an SIK/UI Kit interactable (with a collider about 12 × 12 cm, larger than the visible mark for forgiving targeting) `(default)`. Clicking (pinching) it opens a small information card beside the checkmark, anchored to the station, about 14 × 8 cm `(default)`, showing:
  - **Task name** (e.g. "Morning medication", "Comb hair", "Glasses", "Get dressed")
  - **Completion time** (e.g. "8:12")
  - **Confirmation method: You confirmed**

  The info card closes on a second click or fades after a few seconds `(default)`. Opening it never changes any status.
- **Voice on real glasses (not in this build):** "Done"/"Next" maps to Done, "Yes"/"Not yet" to the medication buttons, "Help me" to Help, "Repeat" to Repeat, "Wait" to Wait. An optional thumbs-up maps to Done. On real glasses, voice would be the primary input. In this preview build, buttons carry every action.

## When things show
- **Greeting:** shows at start, warm and brief ("Good morning. It's time for your morning routine."), with one **Start** button `(default)`. Hides when started.
- **Main card:** always present in the same spot, but it shows **one instruction at a time**. Routine order:
  1. Medication: "Time for your morning medication". The card asks for explicit confirmation (Yes / Not yet / Help).
  2. Personal care: "Let's comb your hair", then "Let's get your glasses" `(default split)`.
  3. Clothing: "Let's get dressed".
  4. Finish: "You're ready. Take your day one moment at a time."
- **Station cue:** shows only on the station for the current step. It fades out when that step is done.
- **Directional arrow:** shows only when the next station is outside the current view, as a soft, slowly breathing arrow with a short prompt (e.g. ← "Let's get your glasses"). It fades out once the station comes into view. No flashing, no fast motion, no moving target to chase.
- **Completion markers:** appear when a step is confirmed and stay for the whole routine.
- **Checkmark info card:** shows when a checkmark is clicked. It closes on a second click or fades after a few seconds `(default)`.
- **Never shown:** countdowns, time pressure, scores, "wrong" or failure messages.
- Only the current instruction plus at most one directional or station cue compete for attention at any time.
- **Visual language:** soft light-tinted glass, warm neutral for general guidance, green for confirmed, amber for pending, a clear calm help symbol. Clean, legible sans-serif type. Subtle easing animations. It should feel like a familiar bedroom quietly becoming more supportive, not a hospital or a dashboard.

## Done criteria
Each one can be checked in Lens Studio's preview.
All five are checked **from the stationary seated start position**: only turn the view (mouse look) and click. No walking (no WASD) is needed.

1. **Guided morning routine:** clicking through the routine moves from medication to personal care to clothing to the "You're ready" message, with one instruction on the card at a time. When the next station is out of view, a soft arrow points toward it, and the station's cue appears beside it.
2. **Medication safety:** clicking **Yes** on the medication card places a green checkmark at the medication station with a timestamp and the label "You confirmed". Clicking **Not yet** leaves the status pending (amber) with no checkmark and no failure message. The medication card never shows Done. The medication step is never marked done by time passing or by moving on, and no UI text claims the dose was verified.
3. **Spatial memory:** after a task is completed, its checkmark stays anchored at that station. Turning back to it and clicking it opens a small info card showing the task name, the completion time, and "You confirmed".
4. **Help without frustration:** clicking **Help** shows a reassuring message and a simulated "caregiver notified" notice. Clicking **Repeat** or **Wait**/Resume responds without losing progress: the same step and the existing checkmarks remain.
5. **Calm, accessible, uncluttered:** the whole routine can be completed from the seated start position using only the card's buttons. No card ever shows more than three main buttons (plus Wait as a secondary). At most one card and one cue are visible at once. The compact card sits in the lower-center of the view, and its text is light and readable from the seated eye height.

## What the preview can prove vs. what needs real SPECS

| Feature | In this build (Lens Studio Preview) | Status |
|---|---|---|
| Three-station routine, one instruction at a time | Built and clickable | Implementable + LEAF-testable |
| Context-sensitive buttons (Done, Yes, Not yet, Repeat, Wait, Help) | UI Kit / SIK buttons, mouse click = pinch | Implementable + LEAF-testable |
| "You confirmed" medication marker with timestamp, pending state | Built | Implementable + LEAF-testable |
| Anchored checkmarks and status-on-click ("Did I already do this?") | Built | Implementable + LEAF-testable |
| Simulated caregiver notification | On-screen message only | Implementable (simulated) |
| Station cues and edge arrow when a station is out of view | Built, seen by turning the view | Implementable; visually checked |
| Compact lower-center card with slow re-centering | Built | Implementable; visually checked, feel unproven |
| Stand-in accessible bedroom at seated reach | Virtual furniture | Implementable (stand-in) |
| Recognizing the person's real furniture, pills, clothes | Not built | Needs real SPECS + recognition: conceptual |
| Voice commands ("Done", "Help me", "Repeat", "Wait") | Not built; buttons carry every action | Needs real SPECS: conceptual |
| Thumbs-up confirmation | Not built | Custom gesture, can't be shown in preview: conceptual |
| Real caregiver messaging, verified medication administration | Not built | Needs external systems: conceptual |
| Comfort over a real morning, tremor-friendly pinching, low-vision readability | Not testable | Feel unproven: needs real SPECS and real users |

## Out of scope
- Real recognition of the person's actual furniture, pills or clothes (virtual stand-in room only).
- Real voice commands and thumbs-up gestures (buttons only in this build).
- Real caregiver messaging or verified medication administration (simulated / labeled only).
- Remembering status between sessions or across days.
- Leaving the bedroom: navigation for the walk itself.
- Any dosing advice: KINORA never recommends, schedules or repeats a dose.

## Risks and open questions
- **Voice-first on real glasses:** the learner wants voice to be the primary input. It may not work in the preview, so buttons carry the demo, and voice is unproven.
- **Thumbs-up gesture:** a custom hand pose. It can't be shown in the preview, so it's left out of this build.
- **Main card in view:** a card that stays in view risks feeling like a floating screen. Mitigated by keeping it compact, low and mostly still (re-centers only on a clear head turn), one instruction at a time, with the anchored station cues carrying the spatial meaning. Feel unproven.
- **Narrow field of view:** stations to the left need a head turn. The arrow handles it in the preview; comfort for a seated user with limited mobility is feel unproven.
- **Pending medication blocks the routine:** after Not yet, this build waits on the medication step `(default)`. Whether the person should be able to continue other tasks while medication stays pending is an open design question for real use.
- **Close stations vs. focus distance:** stations within seated reach (about 46 to 58 cm) sit near the near edge of comfortable viewing for the glasses. Station cues and markers may need small size or offset tweaks after testing.
- **Provisional measurements:** eye height, distances and card size are simulation defaults to be tuned in the preview, not validated ergonomics.
- **Medical safety framing:** the medication status is self-reported only. Real deployment would need caregiver and clinical input on wording, verification and escalation.
- Comfort over time, readability for low vision, and tremor-friendly pinching on real hand tracking are feel unproven.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- Seated, stationary user: place the preview camera at the seated start position and make the full routine completable by turning the view and clicking, with no walking.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
