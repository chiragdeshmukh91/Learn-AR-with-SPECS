const fs = require('fs'); const path = require('path');
const audio = require('C:/Users/11991/.claude/plugins/cache/ls-extensions/ls-clad/1.1.0/skills/build-sfx/tools');
const PROJECT_ASSETS_SFX = 'C:/Learn-AR-with-SPECS/KINORA_AR/Assets/GeneratedSFX';
fs.mkdirSync(PROJECT_ASSETS_SFX, { recursive: true });
const SR = audio.SAMPLE_RATE;
function trim(buf, sec) {
  if (buf.left) return { left: buf.left.slice(0, Math.floor(sec*SR)), right: buf.right.slice(0, Math.floor(sec*SR)) };
  return buf.slice(0, Math.floor(sec*SR));
}
function fo(buf, s) { if (buf.left) { audio.fadeOut(buf.left, s); audio.fadeOut(buf.right, s); } else audio.fadeOut(buf, s); }
function peakDb(buf) { let p = 0; const chs = buf.left ? [buf.left, buf.right] : [buf];
  for (const c of chs) for (let i = 0; i < c.length; i++) p = Math.max(p, Math.abs(c[i])); return 20*Math.log10(p); }
const out = {};

// ConfirmChime: soft rising fourth G4 -> C5, low velocity bells, darkened
{
  const a = audio.synth_voices.bell(67, 0.4, 60, 240);
  const b = audio.synth_voices.bell(72, 0.6, 55, 240);
  const buf = new Float32Array(Math.floor(1.2*SR));
  audio.addInto(buf, a, 0, 0.6);
  audio.addInto(buf, b, Math.floor(0.14*SR), 0.55);
  audio.fadeIn(buf, 0.006);
  let r = audio.mix_bus.applyFx(buf, { hpf: 120, lpf: 3200, reverb: 'smallRoom', gain: 0.8 });
  r = trim(r, 0.9); fo(r, 0.3);
  audio.mix_bus.masterChain(r, { normalize: 'peak', peakCeiling: 0.5 });
  out.ConfirmChime = r;
}
// HelpTone: warm single tone (E4) slow attack, warm decay
{
  const d = 1.1, f = 329.63;
  const a = audio.sine(f, d, 0.5), b = audio.sine(f*1.003, d, 0.4), c = audio.sine(f*2, d, 0.15);
  const m = audio.mix([a, b, c], [0.5, 0.4, 0.15]);
  for (let i = 0; i < m.length; i++) { const t = i/SR; const att = Math.min(1, t/0.25); m[i] *= att*att*(3-2*att) * (t < 0.25 ? 1 : Math.exp(-2.6*(t-0.25))); }
  audio.humanize.ampWobble(m, 0.4, 0.08);
  let r = audio.mix_bus.applyFx(m, { hpf: 90, lpf: 2200, reverb: 'mediumRoom', gain: 0.8 });
  r = trim(r, 1.15); fo(r, 0.15);
  audio.mix_bus.masterChain(r, { normalize: 'peak', peakCeiling: 0.45 });
  out.HelpTone = r;
}
// SoftTap: soft click pitched down, muted
{
  let r = audio.sfx_presets.uiClick({ character: 'soft', pitch: -7 });
  r = audio.mix_bus.applyFx(r, { hpf: 150, lpf: 2200, gain: 0.7 });
  fo(r, 0.005);
  audio.mix_bus.masterChain(r, { normalize: 'peak', peakCeiling: 0.3 });
  out.SoftTap = r;
}
const res = [];
for (const [n, buf] of Object.entries(out)) {
  const p = path.join(PROJECT_ASSETS_SFX, n + '.wav');
  audio.WavBuilder.write(buf, p);
  const len = buf.left ? buf.left.length : buf.length;
  res.push({ name: n, path: p, duration_s: +(len/SR).toFixed(3), peak_db: +peakDb(buf).toFixed(1) });
}
console.log(JSON.stringify(res));
