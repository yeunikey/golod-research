"""Compose a short museum commentary using the atlas's local Qwen instance."""

import base64
import json
import secrets
import time
from itertools import product

from evidence import chapters

# Reviewed clauses from the atlas. Each path through a chapter must preserve
# qualifiers, geographic scope and units, even with a different random seed.
SCRIPT = {
    1925: [
        ["Перед нами Кызылорда.", "Начнём с Кызылорды."],
        ["Город становится столицей республики.", "Здесь теперь столица республики."],
        [
            "Краевой комитет партии возглавляет Филипп Голощёкин.",
            "Во главе краевого комитета партии встаёт Голощёкин.",
        ],
    ],
    1926: [
        [
            "В мае принят закон о переделе сенокосов и пашни.",
            "В мае власти решают перераспределить сенокосы и пашню.",
        ],
        ["От запаса сена зависит зимовка скота.", "Хватит ли скоту сена на зиму?"],
    ],
    1927: [
        [
            "Весной съезд Советов обсуждает передел земли.",
            "Весной на съезде Советов вновь говорят о земле.",
        ],
        [
            "Власти готовятся изъять имущество крупных баев.",
            "Начинается подготовка к конфискации имущества крупных баев.",
        ],
    ],
    1928: [
        [
            "У крупных баев отбирают скот, их семьи выселяют.",
            "У крупных баев изымают скот и имущество.",
        ],
        [
            "В конце года начинаются аресты деятелей Алаш.",
            "К концу года под арестом оказывается и Миржакып Дулатов.",
        ],
    ],
    1929: [
        [
            "Батпаккара становится очагом сопротивления.",
            "Один из очагов сопротивления — Батпаккара.",
        ],
        [
            "За год по всей республике учли пятьдесят четыре выступления.",
            "Всего в республике за год отмечено пятьдесят четыре выступления.",
        ],
    ],
    1930: [
        ["Посмотрите на линии на карте.", "Проследите за стрелками."],
        [
            "Семьи уходили в соседние республики и за границу.",
            "Люди уходили в соседние республики, некоторые покидали страну.",
        ],
        [
            "Мы знаем лишь направления, точные пути неизвестны.",
            "Точные маршруты этих семей нам неизвестны.",
        ],
    ],
    1931: [
        [
            "В аул Павлодарского района прибыли двести человек.",
            "Аул Павлодарского района принял двести человек.",
        ],
        ["Среди них были дети.", "В их числе были и дети."],
        [
            "На каждой зимовке жили по пять семей.",
            "На каждой зимовке разместили по пять семей.",
        ],
    ],
    1932: [
        ["Перенесёмся в Караганду.", "На карте Караганда."],
        [
            "Этой зимой от голода и эпидемий здесь умерло около полутора тысяч казахов.",
            "За зиму здесь от голода и эпидемий погибли около полутора тысяч казахов.",
        ],
    ],
    1933: [
        ["Восьмое марта, Семей.", "Семей, восьмое марта."],
        [
            "На снимке из шестого барака видны обессиленные беженцы.",
            "В шестом бараке фотограф запечатлел ослабевших беженцев.",
        ],
        [
            "В этом году начинается восстановление хозяйств.",
            "Власти принимают меры для возвращения жителей.",
        ],
    ],
}
LEAD = 0.48
DURATIONS = {year: 11 if year == 1930 else 9 for year in SCRIPT}
recent = {}


def narrate(qwen, year, *, seed=None):
    from voice import synthesize

    if type(year) is not int or year not in SCRIPT:
        raise ValueError("Unknown chapter")
    # Python processes jobs sequentially. Coalesce requests from visitors
    # who started the same tour together without tying up the chat queue.
    if seed is None and year in recent:
        at, take = recent[year]
        if time.monotonic() - at < 45:
            return {**take, "cached": True}
    chapter = chapters[year - 1925]
    parts = SCRIPT[year]
    grammar = "root ::= " + ' " " '.join(
        "(" + " | ".join(json.dumps(line, ensure_ascii=False) for line in group) + ")"
        for group in parts
    )
    text = qwen.complete(
        "Ты диктор исторического атласа. Составь короткий связный рассказ для слушателя у карты. "
        "Сохраняй смысл источника. Год уже виден. Без вступлений и разметки. /no_think",
        f"{year}. {chapter['city']}. {chapter['title']}. {chapter['body']}",
        grammar=grammar,
        temperature=0.85,
        seed=secrets.randbits(30) if seed is None else seed,
        max_tokens=110,
    )
    if not any(text == " ".join(path) for path in product(*parts)):
        raise ValueError("Unreviewed narration")
    audio, data = synthesize(text, DURATIONS[year] - LEAD - 0.29)
    result = {
        "year": year,
        "model": "Qwen3-4B",
        "voice": "Silero · Aidar",
        **data,
        "audio": base64.b64encode(audio).decode("ascii"),
    }
    recent[year] = (time.monotonic(), result)
    return result


def record(qwen):
    """Produce identical takes for the static site and downloadable movie."""
    from voice import FOLDER, SCORE

    score = {"lead": LEAD, "duration": DURATIONS}
    FOLDER.mkdir(parents=True, exist_ok=True)
    for year in SCRIPT:
        take = narrate(qwen, year, seed=year)
        (FOLDER / f"{year}.mp3").write_bytes(base64.b64decode(take.pop("audio")))
        score[year] = take
        print(year, take["seconds"], take["text"], flush=True)
    SCORE.write_text(json.dumps(score, ensure_ascii=False, indent=2) + "\n", "utf8")
