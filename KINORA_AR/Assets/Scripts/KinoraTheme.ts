/**
 * KinoraTheme.ts — "Premium Calm" palette + type scale shared by the KINORA UI modules.
 * Owns: colors, font sizes, corner radii, motion timings. Pure constants, no scene access.
 *
 * Additive-display rule (Specs): dark ≈ transparent. So deep forest green is used as
 * translucent panel GLASS (the bedroom stays visible through it), while anything that
 * must be seen — text, icons, primary actions — is luminous (ivory, mint, sage, soft amber).
 */

const rgb = (hex: number, a: number = 1): vec4 =>
  new vec4(((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255, a)

export const KinoraTheme = {
  // Glass
  panel: rgb(0x173b2e, 0.97), // deep forest glass: near-opaque so lens geometry behind a card (e.g. the wardrobe edge) is masked; the real room stays visible on the additive display
  panelTop: rgb(0x22513f, 0.97), // lifted top of the glass gradient
  panelShadow: rgb(0x07140f, 0.35), // soft depth plate behind cards
  panelBorder: rgb(0xcfe8d6, 0.28), // hairline sage edge
  panelInner: rgb(0x24533f, 0.55), // inset chips / progress track
  // Text
  ivory: rgb(0xfaf4e6), // titles, important text
  ivorySoft: rgb(0xe6e4d6), // body
  sage: rgb(0xa9cdb4), // captions, eyebrow labels
  // Accents
  mint: rgb(0x8fdcb2), // confirm / Done / Yes / success
  mintGlow: rgb(0x8fdcb2, 0.45),
  sageFill: rgb(0xc9e3cf), // calm primary (Start / Resume / Back)
  amber: rgb(0xeec07c), // pending / Not yet (brief: amber = pending)
  amberSoft: rgb(0xeec07c, 0.35),
  helpTint: rgb(0xbfe0d8), // calm help (soft sea-glass)
  onFill: rgb(0x123326), // deep green text on luminous fills
  ghostText: rgb(0xd7e9dc),
  iconStroke: rgb(0xfaf4e6),
  // Type scale (UIKit textSize units)
  fontEyebrow: 26,
  fontTitle: 46,
  fontBody: 33,
  fontCaption: 28,
  fontButton: 46,
  fontButtonSmall: 30,
  // Geometry (cm)
  radiusCard: 1.4,
  radiusChip: 0.6,
  iconStrokeCm: 0.22,
  // Motion (s)
  paneInSec: 0.32,
  successSec: 0.9,
}

export function withAlpha(c: vec4, a: number): vec4 {
  return new vec4(c.x, c.y, c.z, a)
}

/** Smooth ease-out (cubic). */
export function easeOut(t: number): number {
  const u = 1 - Math.min(Math.max(t, 0), 1)
  return 1 - u * u * u
}
