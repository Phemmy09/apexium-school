import math
import wave
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parent / "master_audio.wav"
SR = 44100
DUR = 90.0
N = int(SR * DUR)

t = np.arange(N, dtype=np.float32) / SR
left = np.zeros(N, dtype=np.float32)
right = np.zeros(N, dtype=np.float32)

# Bright uplifting Apple-launch style progression at 112 BPM (Cmaj9 -> G6 -> Am9 -> Fmaj9)
chords = [
    [261.63, 329.63, 392.00, 493.88, 587.33],
    [196.00, 246.94, 293.66, 329.63, 392.00],
    [220.00, 261.63, 329.63, 392.00, 493.88],
    [174.61, 220.00, 261.63, 329.63, 392.00],
]
beat = 60.0 / 112.0
bar = beat * 4.0

# Warm lush synth pad bed
for bar_idx in range(int(math.ceil(DUR / bar))):
    t0 = bar_idx * bar
    i0 = int(t0 * SR)
    i1 = min(N, int((t0 + bar + 0.35) * SR))
    if i0 >= N:
        break
    seg_t = np.arange(i1 - i0, dtype=np.float32) / SR
    env = np.clip(seg_t / 0.25, 0, 1) * np.exp(-seg_t * 0.42)
    chord = chords[bar_idx % 4]
    sig_l = np.zeros_like(seg_t)
    sig_r = np.zeros_like(seg_t)
    for k, freq in enumerate(chord):
        pan = 0.35 + 0.3 * (k / max(1, len(chord) - 1))
        tone = 0.14 * np.sin(2 * np.pi * freq * seg_t) + 0.03 * np.sin(2 * np.pi * freq * 2 * seg_t)
        sig_l += tone * (1.0 - pan * 0.5)
        sig_r += tone * (0.5 + pan * 0.5)
    # Soft kick on beats 1 and 3
    for bk in (0, 2):
        bi0 = i0 + int(bk * beat * SR)
        bi1 = min(N, bi0 + int(0.18 * SR))
        if bi0 < N:
            kt = np.arange(bi1 - bi0, dtype=np.float32) / SR
            kf = 115 * np.exp(-kt * 24) + 46
            kick = np.sin(2 * np.pi * np.cumsum(kf) / SR) * np.exp(-kt * 16) * 0.14
            left[bi0:bi1] += kick
            right[bi0:bi1] += kick
    left[i0:i1] += sig_l * env * 0.42
    right[i0:i1] += sig_r * env * 0.42

# Bright eighth-note melodic pulse (subtle modern shimmer)
step = beat / 2.0
for s_idx in range(int(DUR / step)):
    t0 = s_idx * step
    i0 = int(t0 * SR)
    i1 = min(N, i0 + int(0.28 * SR))
    if i0 >= N:
        break
    chord = chords[int(t0 / bar) % 4]
    freq = chord[(s_idx * 2 + (s_idx // 4)) % len(chord)] * 2.0
    st = np.arange(i1 - i0, dtype=np.float32) / SR
    pluck = (np.sin(2 * np.pi * freq * st) * 0.045 + np.sin(2 * np.pi * freq * 2 * st) * 0.01) * np.exp(-st * 12)
    if s_idx % 2 == 0:
        left[i0:i1] += pluck * 0.9
        right[i0:i1] += pluck * 0.55
    else:
        left[i0:i1] += pluck * 0.55
        right[i0:i1] += pluck * 0.9


def add_whoosh(time_s: float) -> None:
    i0 = max(0, int((time_s - 0.28) * SR))
    i1 = min(N, int((time_s + 0.36) * SR))
    if i1 <= i0:
        return
    wt = np.arange(i1 - i0, dtype=np.float32) / SR
    rng = np.random.default_rng(int(time_s * 100))
    noise = rng.standard_normal(i1 - i0).astype(np.float32)
    # Soft bandpass sweep via simple moving smooth + env
    env = np.sin(np.pi * wt / (wt[-1] + 1e-6)) ** 1.6 * 0.14
    sub = np.sin(2 * np.pi * (80 + 180 * (wt / (wt[-1] + 1e-6))) * wt) * env * 0.7
    left[i0:i1] += (noise * 0.12 + sub) * env
    right[i0:i1] += (noise * 0.12 + sub) * env


def add_click(time_s: float) -> None:
    i0 = int(time_s * SR)
    i1 = min(N, i0 + int(0.05 * SR))
    if i1 <= i0:
        return
    ct = np.arange(i1 - i0, dtype=np.float32) / SR
    pop = np.sin(2 * np.pi * (920 - 520 * (ct / 0.05)) * ct) * np.exp(-ct * 85) * 0.28
    left[i0:i1] += pop
    right[i0:i1] += pop


def add_key(time_s: float) -> None:
    i0 = int(time_s * SR)
    i1 = min(N, i0 + int(0.022 * SR))
    if i1 <= i0:
        return
    kt = np.arange(i1 - i0, dtype=np.float32) / SR
    tick = np.sin(2 * np.pi * 1950 * kt) * np.exp(-kt * 190) * 0.065
    left[i0:i1] += tick
    right[i0:i1] += tick


def add_chime(time_s: float) -> None:
    notes = [523.25, 659.25, 783.99, 1046.50]
    for k, freq in enumerate(notes):
        i0 = int((time_s + k * 0.065) * SR)
        i1 = min(N, i0 + int(0.95 * SR))
        if i1 <= i0:
            continue
        ct = np.arange(i1 - i0, dtype=np.float32) / SR
        ch = (np.sin(2 * np.pi * freq * ct) + 0.22 * np.sin(2 * np.pi * freq * 2 * ct)) * np.exp(-ct * 4.5) * 0.14
        left[i0:i1] += ch
        right[i0:i1] += ch


# Synced Chapter Whooshes
for w in [5.85, 19.85, 31.35, 42.85, 57.85, 70.85, 81.35]:
    add_whoosh(w)

# Synced Cursor Clicks
for c in [9.2, 14.3, 15.8, 30.2, 35.8, 49.5, 50.8, 54.6, 60.0, 86.2]:
    add_click(c)

# Synced Keystrokes (school name + applicant name)
for k in np.linspace(10.2, 12.5, 22):
    add_key(float(k))
for k in np.linspace(32.3, 34.0, 14):
    add_key(float(k))

# Synced Success Chimes
for ch in [16.0, 36.1, 38.7, 51.0, 54.9, 63.1, 86.3]:
    add_chime(ch)

# Master fade in/out & soft limiter
fade = np.clip(t / 0.8, 0, 1) * np.clip((DUR - t) / 1.8, 0, 1)
left = np.tanh(left * fade * 1.15)
right = np.tanh(right * fade * 1.15)

stereo = np.empty((N * 2,), dtype=np.int16)
stereo[0::2] = (np.clip(left, -1, 1) * 32000).astype(np.int16)
stereo[1::2] = (np.clip(right, -1, 1) * 32000).astype(np.int16)

with wave.open(str(OUT), "w") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SR)
    wf.writeframes(stereo.tobytes())

print(f"Synthesized {OUT.name} ({OUT.stat().st_size / (1024*1024):.2f} MB)")
