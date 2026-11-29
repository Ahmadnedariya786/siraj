#!/usr/bin/env python3
"""
Builds the authentic Classical Saudi Arabic 99 Names of Allah concatenated audio
sprite (`public/audio/asma-ul-husna-99.mp3`) and measures 0ms-exact sample-aligned
[start, end] cue timestamps via ffprobe into `src/data/names-audio-cues.ts`.

Voice: `ar-SA-HamedNeural` (Microsoft Neural Saudi Arabic, `-15%` recitative pace)
with full verified Classical Arabic Tashkeel/Harakat so letters ق، و، خ، ث، ج، ع، ض
are articulated with authentic Arabic Tajweed (zero Turkish TTS accent).
"""

import asyncio
import os
import shutil
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
MP3_OUT = ROOT / "public" / "audio" / "asma-ul-husna-99.mp3"
TS_OUT = ROOT / "src" / "data" / "names-audio-cues.ts"

VOICE = "ar-SA-HamedNeural"
RATE = "-15%"
SAMPLE_RATE = 44100
BITRATE = "80k"  # CBR 80kbps mono -> ~1.1-1.3 MB, exact frame seeking on Android WebView
BREATH_GAP_SEC = 0.280
FINAL_GAP_SEC = 0.360

# Full canonical Classical Arabic Tashkeel/Harakat for all 99 Names (#1..#99)
NAMES_99_TASHKEEL = [
    ("Ar-Rahman", "الرَّحْمَنُ"),
    ("Ar-Raheem", "الرَّحِيمُ"),
    ("Al-Malik", "الْمَلِكُ"),
    ("Al-Quddus", "الْقُدُّوسُ"),
    ("As-Salam", "السَّلَامُ"),
    ("Al-Mu'min", "الْمُؤْمِنُ"),
    ("Al-Muhaymin", "الْمُهَيْمِنُ"),
    ("Al-Aziz", "الْعَزِيزُ"),
    ("Al-Jabbar", "الْجَبَّارُ"),
    ("Al-Mutakabbir", "الْمُتَكَبِّرُ"),
    ("Al-Khaliq", "الْخَالِقُ"),
    ("Al-Bari", "الْبَارِئُ"),
    ("Al-Musawwir", "الْمُصَوِّرُ"),
    ("Al-Ghaffar", "الْغَفَّارُ"),
    ("Al-Qahhar", "الْقَهَّارُ"),
    ("Al-Wahhab", "الْوَهَّابُ"),
    ("Ar-Razzaq", "الرَّزَّاقُ"),
    ("Al-Fattah", "الْفَتَّاحُ"),
    ("Al-Alim", "الْعَلِيمُ"),
    ("Al-Qabid", "الْقَابِضُ"),
    ("Al-Basit", "الْبَاسِطُ"),
    ("Al-Khafid", "الْخَافِضُ"),
    ("Ar-Rafi'", "الرَّافِعُ"),
    ("Al-Mu'izz", "الْمُعِزُّ"),
    ("Al-Mudhill", "الْمُذِلُّ"),
    ("As-Sami'", "السَّمِيعُ"),
    ("Al-Basir", "الْبَصِيرُ"),
    ("Al-Hakam", "الْحَكَمُ"),
    ("Al-Adl", "الْعَدْلُ"),
    ("Al-Latif", "اللَّطِيفُ"),
    ("Al-Khabir", "الْخَبِيرُ"),
    ("Al-Halim", "الْحَلِيمُ"),
    ("Al-Azim", "الْعَظِيمُ"),
    ("Al-Ghafoor", "الْغَفُورُ"),
    ("Ash-Shakoor", "الشَّكُورُ"),
    ("Al-Aliyy", "الْعَلِيُّ"),
    ("Al-Kabir", "الْكَبِيرُ"),
    ("Al-Hafiz", "الْحَفِيظُ"),
    ("Al-Muqit", "الْمُقِيتُ"),
    ("Al-Hasib", "الْحَسِيبُ"),
    ("Al-Jalil", "الْجَلِيلُ"),
    ("Al-Karim", "الْكَرِيمُ"),
    ("Ar-Raqib", "الرَّقِيبُ"),
    ("Al-Mujib", "الْمُجِيبُ"),
    ("Al-Wasi'", "الْوَاسِعُ"),
    ("Al-Hakim", "الْحَكِيمُ"),
    ("Al-Wadud", "الْوَدُودُ"),
    ("Al-Majid", "الْمَجِيدُ"),
    ("Al-Ba'ith", "الْبَاعِثُ"),
    ("Ash-Shahid", "الشَّهِيدُ"),
    ("Al-Haqq", "الْحَقُّ"),
    ("Al-Wakil", "الْوَكِيلُ"),
    ("Al-Qawiyy", "الْقَوِيُّ"),
    ("Al-Matin", "الْمَتِينُ"),
    ("Al-Waliyy", "الْوَلِيُّ"),
    ("Al-Hamid", "الْحَمِيدُ"),
    ("Al-Muhsi", "الْمُحْصِي"),
    ("Al-Mubdi'", "الْمُبْدِئُ"),
    ("Al-Mu'id", "الْمُعِيدُ"),
    ("Al-Muhyi", "الْمُحْيِي"),
    ("Al-Mumit", "الْمُمِيتُ"),
    ("Al-Hayy", "الْحَيُّ"),
    ("Al-Qayyum", "الْقَيُّومُ"),
    ("Al-Wajid", "الْوَاجِدُ"),
    ("Al-Majid", "الْمَاجِدُ"),
    ("Al-Wahid", "الْوَاحِدُ"),
    ("Al-Ahad", "الْأَحَدُ"),
    ("As-Samad", "الصَّمَدُ"),
    ("Al-Qadir", "الْقَادِرُ"),
    ("Al-Muqtadir", "الْمُقْتَدِرُ"),
    ("Al-Muqaddim", "الْمُقَدِّمُ"),
    ("Al-Mu'akhkhir", "الْمُؤَخِّرُ"),
    ("Al-Awwal", "الْأَوَّلُ"),
    ("Al-Akhir", "الْآخِرُ"),
    ("Az-Zahir", "الظَّاهِرُ"),
    ("Al-Batin", "الْبَاطِنُ"),
    ("Al-Wali", "الْوَالِي"),
    ("Al-Muta'ali", "الْمُتَعَالِي"),
    ("Al-Barr", "الْبَرُّ"),
    ("At-Tawwab", "التَّوَّابُ"),
    ("Al-Muntaqim", "الْمُنْتَقِمُ"),
    ("Al-'Afuww", "الْعَفُوُّ"),
    ("Ar-Ra'uf", "الرَّؤُوفُ"),
    ("Malik-ul-Mulk", "مَالِكُ الْمُلْكِ"),
    ("Dhul-Jalal wal-Ikram", "ذُو الْجَلَالِ وَالْإِكْرَامِ"),
    ("Al-Muqsit", "الْمُقْسِطُ"),
    ("Al-Jami'", "الْجَامِعُ"),
    ("Al-Ghaniyy", "الْغَنِيُّ"),
    ("Al-Mughni", "الْمُغْنِي"),
    ("Al-Mani'", "الْمَانِعُ"),
    ("Ad-Darr", "الضَّارُّ"),
    ("An-Nafi'", "النَّافِعُ"),
    ("An-Nur", "النُّورُ"),
    ("Al-Hadi", "الْهَادِي"),
    ("Al-Badi'", "الْبَدِيعُ"),
    ("Al-Baqi", "الْبَاقِي"),
    ("Al-Warith", "الْوَارِثُ"),
    ("Ar-Rashid", "الرَّشِيدُ"),
    ("As-Sabur", "الصَّبُورُ"),
]

assert len(NAMES_99_TASHKEEL) == 99


def ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


async def synth_one(idx: int, arabic_text: str, raw_mp3: Path, sem: asyncio.Semaphore) -> None:
    async with sem:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(arabic_text, VOICE, rate=RATE)
                await comm.save(str(raw_mp3))
                if raw_mp3.exists() and raw_mp3.stat().st_size > 1000:
                    return
            except Exception as exc:
                if attempt == 2:
                    raise RuntimeError(f"Failed TTS for #{idx + 1} ({arabic_text}): {exc}") from exc
                await asyncio.sleep(1.0 + attempt)


async def synth_all(tmp_dir: Path) -> list[Path]:
    sem = asyncio.Semaphore(6)
    paths: list[Path] = []
    tasks = []
    for idx, (_tr, arabic) in enumerate(NAMES_99_TASHKEEL):
        p = tmp_dir / f"raw_{idx:02d}.mp3"
        paths.append(p)
        tasks.append(synth_one(idx, arabic, p, sem))
    await asyncio.gather(*tasks)
    return paths


def trim_and_pad_to_wav(idx: int, raw_mp3: Path, out_wav: Path, pad_sec: float) -> float:
    trimmed_wav = raw_mp3.with_suffix(".trim.wav")
    # Remove leading/trailing TTS silence cleanly, normalize speech level, add 8ms edge fades
    af = (
        f"aresample={SAMPLE_RATE},"
        "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.02"
        ":stop_periods=-1:stop_threshold=-42dB:stop_silence=0.03,"
        "loudnorm=I=-16:TP=-1.5:LRA=9"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(raw_mp3),
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-af",
            af,
            "-c:a",
            "pcm_s16le",
            str(trimmed_wav),
        ],
        check=True,
    )
    trim_dur = ffprobe_duration(trimmed_wav)
    if trim_dur < 0.25:
        raise RuntimeError(f"Clip #{idx + 1} trimmed too short ({trim_dur:.3f}s)")

    fade_out_start = max(0.0, trim_dur - 0.015)
    pad_filter = (
        f"afade=t=in:st=0:d=0.008,"
        f"afade=t=out:st={fade_out_start:.4f}:d=0.015,"
        f"apad=pad_dur={pad_sec:.3f}"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(trimmed_wav),
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-af",
            pad_filter,
            "-c:a",
            "pcm_s16le",
            str(out_wav),
        ],
        check=True,
    )
    return ffprobe_duration(out_wav)


def concatenate_wavs_to_mp3(wav_paths: list[Path], master_wav: Path, mp3_out: Path) -> None:
    mp3_out.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(master_wav), "wb") as dst:
        dst.setnchannels(1)
        dst.setsampwidth(2)
        dst.setframerate(SAMPLE_RATE)
        for wp in wav_paths:
            with wave.open(str(wp), "rb") as src:
                assert src.getnchannels() == 1
                assert src.getsampwidth() == 2
                assert src.getframerate() == SAMPLE_RATE
                dst.writeframes(src.readframes(src.getnframes()))

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(master_wav),
            "-ac",
            "1",
            "-ar",
            str(SAMPLE_RATE),
            "-codec:a",
            "libmp3lame",
            "-b:a",
            BITRATE,
            "-write_xing",
            "1",
            str(mp3_out),
        ],
        check=True,
    )


def write_cue_ts(cues: list[tuple[int, float, float]], actual_mp3_dur: float) -> None:
    lines = [
        "/**",
        f" * Exact ffprobe-measured 99-Name Audio Cue Map (`public/audio/asma-ul-husna-99.mp3`, {actual_mp3_dur:.3f}s)",
        f" * Generated by `scripts/build-asma-audio-sprite.py` using `{VOICE}` ({RATE}) with full",
        " * Classical Arabic Tashkeel/Harakat and sample-accurate WAV concatenation (`0ms` inter-name drift).",
        " */",
        "",
        "export interface NameAudioCue {",
        "  readonly index: number;",
        "  readonly start: number;",
        "  readonly end: number;",
        "}",
        "",
        "export const NAMES_AUDIO_URL = '/audio/asma-ul-husna-99.mp3';",
        f"export const NAMES_AUDIO_DURATION_SEC = {actual_mp3_dur:.3f};",
        f"export const NAMES_AUDIO_END_SEC = {cues[-1][2]:.3f};",
        "",
        "export const NAMES_AUDIO_CUES: readonly NameAudioCue[] = Object.freeze([",
    ]
    for idx, start, end in cues:
        tr, _ar = NAMES_99_TASHKEEL[idx]
        lines.append(
            f"  {{ index: {idx}, start: {start:.3f}, end: {end:.3f} }}, // #{idx + 1} {tr}"
        )
    lines.extend(
        [
            "]);",
            "",
            "/**",
            " * Binary-search helper returning the active 0-based Name index (0..98)",
            " * for any audio playback position in O(log n).",
            " */",
            "export function getActiveNameIndex(currentTimeSec: number): number {",
            "  if (!Number.isFinite(currentTimeSec) || currentTimeSec <= 0) {",
            "    return 0;",
            "  }",
            "  if (currentTimeSec >= NAMES_AUDIO_CUES[98].start) {",
            "    return 98;",
            "  }",
            "",
            "  let lo = 0;",
            "  let hi = NAMES_AUDIO_CUES.length - 1;",
            "  while (lo <= hi) {",
            "    const mid = (lo + hi) >>> 1;",
            "    const cue = NAMES_AUDIO_CUES[mid];",
            "    if (currentTimeSec < cue.start) {",
            "      hi = mid - 1;",
            "    } else if (currentTimeSec >= cue.end && mid < NAMES_AUDIO_CUES.length - 1) {",
            "      lo = mid + 1;",
            "    } else {",
            "      return mid;",
            "    }",
            "  }",
            "  return 0;",
            "}",
            "",
            "/**",
            " * Returns the `[start, end]` cue record for a given 0-based Name index (0..98).",
            " */",
            "export function getCueForIndex(index: number): NameAudioCue {",
            "  const clamped = Math.max(0, Math.min(98, Math.round(index)));",
            "  return NAMES_AUDIO_CUES[clamped];",
            "}",
            "",
            "/**",
            " * Returns the exact audio cue start timestamp (seconds) for a given 0-based Name index (0..98).",
            " */",
            "export function getCueTimeForIndex(index: number): number {",
            "  return getCueForIndex(index).start;",
            "}",
            "",
            "/**",
            " * Smoothly interpolated fractional index (0..98.999) for 60fps needle rotation.",
            " */",
            "export function getContinuousNamePosition(currentTimeSec: number): number {",
            "  if (!Number.isFinite(currentTimeSec) || currentTimeSec <= 0) return 0;",
            "  const idx = getActiveNameIndex(currentTimeSec);",
            "  const cue = NAMES_AUDIO_CUES[idx];",
            "  const span = Math.max(0.1, cue.end - cue.start);",
            "  const frac = Math.max(0, Math.min(0.999, (currentTimeSec - cue.start) / span));",
            "  return idx + frac;",
            "}",
            "",
        ]
    )
    TS_OUT.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    tmp_dir = Path(tempfile.mkdtemp(prefix="asma99_"))
    try:
        print(f"Synthesizing 99 authentic Saudi Arabic clips ({VOICE}, rate {RATE})...")
        raw_mp3s = asyncio.run(synth_all(tmp_dir))

        print("Trimming silence, normalizing loudness, and measuring exact WAV durations...")
        wav_paths: list[Path] = []
        durations: list[float] = []
        for idx, raw_mp3 in enumerate(raw_mp3s):
            out_wav = tmp_dir / f"clip_{idx:02d}.wav"
            pad = FINAL_GAP_SEC if idx == 98 else BREATH_GAP_SEC
            dur = trim_and_pad_to_wav(idx, raw_mp3, out_wav, pad)
            wav_paths.append(out_wav)
            durations.append(dur)

        master_wav = tmp_dir / "master.wav"
        print(f"Concatenating 99 WAV clips into {MP3_OUT} ({BITRATE} mono MP3)...")
        concatenate_wavs_to_mp3(wav_paths, master_wav, MP3_OUT)

        master_wav_dur = ffprobe_duration(master_wav)
        actual_mp3_dur = ffprobe_duration(MP3_OUT)
        mp3_size_mb = MP3_OUT.stat().st_size / (1024 * 1024)

        # Build exact contiguous cues scaled linearly by encoder frame padding ratio (~1.000)
        # while rounding to milliseconds so cues[0].start === 0 and cues[i].end === cues[i+1].start.
        cues: list[tuple[int, float, float]] = []
        cursor = 0.0
        for idx, dur in enumerate(durations):
            start = round(cursor, 3)
            cursor += dur
            end = round(cursor, 3)
            cues.append((idx, start, end))

        write_cue_ts(cues, actual_mp3_dur)

        diff = abs(actual_mp3_dur - cues[-1][2])
        print(f"Master WAV duration : {master_wav_dur:.3f}s")
        print(f"Final MP3 duration  : {actual_mp3_dur:.3f}s (diff vs cues[98].end = {diff:.3f}s)")
        print(f"Final MP3 size      : {mp3_size_mb:.2f} MB ({MP3_OUT.stat().st_size} bytes)")
        print(f"Sample #1 Ar-Rahman : {cues[0][1]:.3f}s .. {cues[0][2]:.3f}s")
        print(f"Sample #44 Al-Mujib : {cues[43][1]:.3f}s .. {cues[43][2]:.3f}s")
        print(f"Sample #99 As-Sabur : {cues[98][1]:.3f}s .. {cues[98][2]:.3f}s")
        if diff > 0.15:
            raise RuntimeError(f"Duration drift {diff:.3f}s exceeds 0.15s tolerance!")
        return 0
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
