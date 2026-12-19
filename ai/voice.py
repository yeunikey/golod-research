"""Russian narration synthesis and the offline soundtrack for the exported atlas."""

import json
import subprocess
import wave
from functools import lru_cache
from pathlib import Path

import imageio_ffmpeg
import numpy as np

RATE = 24000
FOLDER = Path("public/narration")
SCORE = Path("narration.json")


class TimedVoice:
    """Retain the frame counts Silero v5.6 returns alongside the waveform.

    The high-level Russian apply_tts wrapper discards this second tensor.
    Tap the model call once so the timestamps describe the exact take.
    """

    def __init__(self, net, symbols):
        self.net = net
        self.symbols = symbols

    def __getattr__(self, name):
        return getattr(self.net, name)

    def __call__(self, **kwargs):
        wave, frames = self.net(**kwargs)
        samples = wave.numel() / frames.sum().item()
        at = 0
        space = True
        self.starts = []
        for token, size in zip(
            kwargs["sequence"].flatten().tolist(),
            frames.flatten().tolist(),
            strict=True,
        ):
            char = self.symbols[token]
            if char.isalpha():
                if space:
                    self.starts.append(at)
                space = False
            elif char.isspace():
                space = True
            at += size * samples
        return wave, frames


@lru_cache(maxsize=1)
def voice():
    import torch

    torch.set_num_threads(3)
    package = torch.package.PackageImporter("models/v5_6_ru.pt")
    speaker = package.load_pickle("tts_models", "model")
    speaker.to(torch.device("cpu"))
    russian = speaker.packages[speaker.speaker_to_package["aidar"]]
    index = russian.speaker_to_model["aidar"]
    track = TimedVoice(russian.models[index], russian.id_to_symbol)
    russian.models[index] = track
    return speaker, track


def ffmpeg(data, *args):
    return subprocess.run(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", *args],
        input=data,
        stdout=subprocess.PIPE,
        check=True,
        timeout=15,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    ).stdout


def decode(data):
    raw = ffmpeg(
        data, "-i", "pipe:0", "-ar", str(RATE), "-ac", "1", "-f", "s16le", "pipe:1"
    )
    return np.frombuffer(raw, "<i2")


def synthesize(text, window):
    import torch

    spoken = text
    for word, pronunciation in {
        "Кызылорда": "Кызылорд+а",
        "Кызылорды": "Кызылорд+ы",
        "Семей": "Сем+ей",
        "Миржакып": "Миржак+ып",
        "Дулатов": "Дул+атов",
        "Кызылорде": "Кызылорд+е",
        "Батпаккара": "Батпаккар+а",
        "Батпаккаре": "Батпаккар+е",
        "Семее": "Сем+ее",
        "Караганде": "Караганд+е",
        "Павлодарского": "Павлод+арского",
        "Голощёкин": "Голощ+ёкин",
        "баёв": "ба+ев",
        "баев": "ба+ев",
        "Алаш": "Ал+аш",
        "АССР": "а эс эс эр",
        "СССР": "эс эс эс эр",
    }.items():
        spoken = spoken.replace(word, pronunciation)
    with torch.inference_mode():
        model, track = voice()
        audio = model.apply_tts(text=spoken, speaker="aidar", sample_rate=RATE).numpy()
    audible = np.flatnonzero(np.abs(audio) > 0.005)
    trim = max(0, audible[0] - 960)
    audio = audio[trim : audible[-1] + 2400].copy()
    # A restrained, even reading with a short silence at each camera cut.
    tempo = max(0.94, len(audio) / RATE / (window - 0.15))
    if tempo > 1.24:
        raise ValueError("Reading too long for this chapter")
    audio *= min(0.90 / np.max(np.abs(audio)), 0.12 / np.sqrt(np.mean(audio**2)))
    audio[:240] *= np.linspace(0, 1, 240)
    audio[-480:] *= np.linspace(1, 0, 480)
    encoded = ffmpeg(
        audio.astype("<f4").tobytes(),
        "-f",
        "f32le",
        "-ar",
        str(RATE),
        "-ac",
        "1",
        "-i",
        "pipe:0",
        "-af",
        f"atempo={tempo:.5f}",
        "-b:a",
        "112k",
        "-f",
        "mp3",
        "pipe:1",
    )
    pcm = decode(encoded)
    if len(pcm) > window * RATE:
        raise ValueError("Audio would overlap the next chapter")
    # Match onsets after tempo adjustment, including the encoder's initial
    # silence. Punctuation belongs to the preceding displayed word.
    words = text.replace(" —", "\u00a0—").split(" ")
    if len(words) != len(track.starts):
        raise ValueError(f"Word timing mismatch for {text!r}")
    silence = np.flatnonzero(np.abs(pcm) > 140)[0]
    delay = silence - (audible[0] - trim) / tempo
    starts = [
        max(0, round(((sample - trim) / tempo + delay) * 1000 / RATE))
        for sample in track.starts
    ]
    # Sample the actual encoded take at 25 Hz, including MP3 encoder delay.
    step = RATE // 25
    blocks = np.pad(pcm.astype(float), (0, -len(pcm) % step)).reshape(-1, step)
    rms = np.sqrt(np.mean(blocks**2, axis=1))
    levels = np.clip(np.rint(np.sqrt(rms / np.percentile(rms, 95)) * 9 - 0.5), 0, 9)
    return encoded, {
        "text": text,
        "starts": starts,
        "seconds": round(len(pcm) / RATE, 3),
        "levels": "".join(map(str, levels.astype(int))),
    }


def soundtrack():
    score = json.loads(SCORE.read_text("utf8"))
    parts = []
    for year in range(1925, 1934):
        take = score[str(year)]
        samples = decode((FOLDER / f"{year}.mp3").read_bytes())
        assert abs(len(samples) / RATE - take["seconds"]) < 0.002
        start = round(score["lead"] * RATE)
        part = np.zeros(score["duration"][str(year)] * RATE, dtype="<i2")
        part[start : start + len(samples)] = samples
        parts.append(part)
    Path("qa").mkdir(exist_ok=True)
    with wave.open("qa/narration.wav", "wb") as wav:
        wav.setparams((1, 2, RATE, 0, "NONE", "NONE"))
        wav.writeframes(np.concatenate(parts).tobytes())


if __name__ == "__main__":
    soundtrack()
