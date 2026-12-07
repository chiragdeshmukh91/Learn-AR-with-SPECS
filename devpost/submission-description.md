# KINORA AR: Devpost submission description

## Inspiration

*Technology should not remind people of what they have lost. It should help them hold on to what they can still do.*

For someone living with Parkinson's disease dementia, an ordinary morning can be full of uncertainty: "What's next?", "Did I already take my pills?" A phone checklist adds one more object to find, hold and read, often with tremor and from a wheelchair. We wanted guidance that lives in the room itself.

## What it does

KINORA is a calm spatial companion for Snap SPECS. It guides a seated person through their morning routine (**medication → personal care → clothing → "You're ready"**) one instruction at a time:

- A compact, translucent **guidance card** sits low in the view and shows a single step.
- A soft **cue ring** marks the station for the current task: bedside table, dressing table or wardrobe.
- When that station is outside the forward field of view, a gently breathing **directional arrow** points left or right. It fades out as soon as the person turns toward the station, without needing to look down.
- **Medication is self-reported only.** Only "Yes" confirms it, the marker always reads "You confirmed" with the time, and "Not yet" stays pending without any failure message.
- **Green checkmarks stay anchored** at finished stations. Pinching one answers "Did I already do this?" with the task, the time and "You confirmed".
- **Help** offers reassurance and suggests letting someone nearby know. **Repeat** speaks the current instruction again. **Wait** pauses with "Take your time". None of these lose progress.

## Who it is for

People living with Parkinson's disease dementia who follow a daily routine at home, usually seated, often with tremor and with a caregiver or family member nearby.

## Why spatial AR

- **Guidance where the task happens:** the cue and the checkmark sit on the real station, so the answer to "Did I already do this?" waits at the bedside table instead of in a phone.
- **Eyes up, hands free:** hands stay free for pills, a comb and clothes, and there's no device to hold from a wheelchair.
- **Gentle orientation:** the arrow helps with turning toward the next station without a map or list.

## How we built it

- **Lens Studio 5.25 + TypeScript** for SPECS, with **InteractionKit** and **Spectacles UI Kit** for large, tremor-friendly pinch buttons.
- **CLAD + Lens Studio MCP:** we started from a written, approved design brief. An agent then planned the experience, generated the 3D stand-in bedroom (17 models) and sound effects, wrote modular scripts (state machine, card UI, direction cue, station markers) and wired up the scene through the MCP.
- **LEAF testing:** five scenarios, one for each done criterion, drive real pinches on UI buttons in the Preview and check the routine order, medication safety, anchored checkmarks, Help/Repeat/Wait and visual calm. All five pass in the Lens Studio Preview.
- Spoken instructions for Repeat were pre-rendered offline, so no runtime speech service is needed.

## What we learned

- **Write the design down first.** A precise brief with seated reach, bearings, card size and forbidden wording gave the agent something it could build and test against.
- **Tests catch what demos miss.** LEAF showed that an arrow fix that "looked right" between steps still needed proper checks of gaze direction. We now test that it hides on a head-level turn, fades out, reappears on the correct side and doesn't flicker at the edge of the view.
- **Wording is a safety feature.** We automatically guard against any copy that implies a dose was verified, and we replaced a simulated "caregiver notified" message so we never claim a notification that isn't sent.
- **Calm is a design constraint.** One instruction, at most one cue, slow fades and no timers or failure messages.

## Challenges

- Making the field-of-view arrow reliable for a seated user: yaw-only checks, hysteresis, and resetting cleanly between steps.
- Keeping the card readable without it feeling like a floating screen in a narrow field of view.

## What's next

- Testing on real SPECS hardware with real users and caregivers (all testing so far is in Lens Studio Preview).
- Voice commands ("Done", "Help me", "Repeat") as the main input.
- Recognising the person's real furniture instead of a stand-in room.
- Caregiver involvement, designed with clinical input, before any real notification or verification features.

## Honest limitations

Runs in the Lens Studio Preview with a virtual stand-in bedroom. It hasn't been validated on SPECS hardware. It has no voice input, no real caregiver messaging, no medication verification and no persistence between sessions.
