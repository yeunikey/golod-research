"""Select local references before generation. The client sends IDs, never model instructions."""

import json
import re
from pathlib import Path


def read(path):
    return json.loads(Path(path).read_text("utf-8"))


places = read("places.json")
docs = read("documents.json")
archive = read("archive.json")
timeline = read("timeline.json")
photos = read("photos.json")
sculptures = read("sculptures.json")
chapters = read("chapters.json")
db = read("corpus.json")
research = read("knowledge.json")

units = "Материалы карты • раздел 5, неполный учёт"
regional = "Материалы карты • раздел 6"


def ref(source, text):
    return {"source": source, "text": text}


# Search the same verified text that the visitor sees in the atlas. URLs and
# topic aliases are metadata and never become instructions for the model.
research_start = len(db)
db.extend(research)
db.extend(
    ref(d["citation"], d["date"] + ". " + d["title"] + ". " + d["text"]) for d in docs
)
db.extend(ref(p["src"], p["label"] + ". " + p["summary"]) for p in places)
db.extend(
    ref(c.get("source", "Хронология атласа"), str(1925 + i) + ". " + c["body"])
    for i, c in enumerate(chapters)
)
db.extend(ref("Фотоархив", name + ". " + caption) for name, _, caption in photos)


def passage(row):
    return "passage: " + (row.get("tags", "") + " " + row["text"]).strip()


def document_question(q):
    if re.search("3d|3д|реконструкц", q.lower()):
        return False
    return bool(
        re.search(
            r"документ|какие (?:есть )?источник|материалы об|свидетельств|архивн|откуда (это|известно|данные)|какие письма|дереккөз|құжат",
            q.lower(),
        )
    )


def location(q):
    if re.search(r"\bсемее|семипалатин|барак|семей қал|^семей\b", q):
        return 30
    if "павлодар" in q or "багаев" in q:
        return 31
    for i, card in enumerate(places):
        if i == 30:  # «гибель семей» is not the name of a city
            continue
        stem = re.sub("[аыья]$", "", card["label"].lower())
        if re.search(r"\b" + re.escape(stem), q):
            return i


def public_record(row):
    return {k: row[k] for k in ("source", "text", "url") if k in row}


def publications(index):
    if index == 31:
        return [
            ref(
                d["citation"],
                d["date"] + ". " + d["title"] + ". " + d["text"].split(". ")[0] + ".",
            )
            for d in docs
        ]
    records = [public_record(r) for r in research if index in r["points"]]
    if not records:
        return [
            regional_refs(index, "")[0],
            public_record(next(r for r in research if "Первые три тома" in r["text"])),
        ]
    if places[index]["k"] == 2:
        records.sort(
            key=lambda r: "выступлен" not in r["text"] and "восстан" not in r["text"]
        )
    if places[index]["k"] == 1:
        records.insert(
            0,
            ref(
                units,
                "Для направления «"
                + places[index]["label"]
                + "» есть таблица выехавших хозяйств из 27 районов за 1930–1931 годы. Списков конкретных семей в таблице нет.",
            ),
        )
    return records[:3]


def topical(query, embed):
    """Combine embedding proximity with discriminating terms in the catalogue."""
    words = set(re.findall(r"[а-яәіңғүұқөһё]{5,}", query.lower().replace("ё", "е")))
    words -= {
        "какие",
        "известно",
        "расскажи",
        "подробнее",
        "этого",
        "почему",
        "сколько",
        "материала",
        "документ",
        "документы",
        "произошло",
        "можно",
        "такое",
        "пожалуйста",
        "вопрос",
        "сохранились",
        "источники",
        "приведены",
        "такие",
        "свидетельства",
    }
    stems = {w[:5] for w in words}
    if not stems:
        return []
    scored = []
    for i, row in enumerate(research):
        text = (row["tags"] + " " + row["text"]).lower().replace("ё", "е")
        hits = sum(stem in text for stem in stems)
        if hits:
            scored.append((hits, i))
    if not scored:
        return []
    scores = embed(query)
    ranked = sorted(
        ((scores[research_start + i] + 0.045 * min(hits, 4), i) for hits, i in scored),
        reverse=True,
    )
    return [
        public_record(research[i])
        for score, i in ranked[:3]
        if score >= max(0.85, ranked[0][0] - 0.06)
    ]


def regional_refs(index, q, doc_id=None):
    card = places[index]
    if index == 31:
        if isinstance(doc_id, int) and 0 <= doc_id < len(docs):
            selected = [docs[doc_id]]
        elif re.search("аул|район|постановлен|погиб|смерт|193[12]|зимовк", q):
            selected = docs
            if "аул" in q and "11" not in q:
                selected = [docs[0], docs[2]]
        else:
            selected = []
        if selected:
            return [
                ref(
                    doc["citation"],
                    "Павлодарский район. "
                    + doc["date"]
                    + ". "
                    + doc["title"]
                    + ". "
                    + doc["text"],
                )
                for doc in selected
            ]
    source = card["src"]
    text = card["summary"]
    if card["k"] == 0 and index in (2, 6, 7, 8):
        source = source.split(" •")[0]
    if card["k"] == 2 and re.search("где|когда|район|место|территор", q):
        text = text.split(". ")[0] + ". Границы указаны по современной географии."
    if card["k"] == 0:
        n = int(re.search(r"\[(\d)\]", source)[1])
        source += " " + archive["p"][90 + n]
    if card["k"] == 1 and not re.search("всего|сумм|всех|общи|барлығы", q):
        text = f"Направление «{card['label']}». Число выехавших хозяйств по неполному учёту — {card['count']}. Число людей и точный маршрут не установлены."
    if index == 28:
        text += (
            " После ареста Ахмета Байтурсынулы перевезли в Бутырскую тюрьму в Москве."
        )
    return [ref(source, card["label"] + ". " + card["date"] + ". " + text)]


def references(request, query, embed):
    q = query.lower()
    photo = request.get("photoId")
    if isinstance(photo, int) and 0 <= photo < len(photos):
        name, _, caption = photos[photo]
        result = [ref("Подпись к снимку • " + name, name + ". " + caption)]
        if 8 <= photo <= 15:
            result.append(
                ref(
                    "О коллекции",
                    "Это фотография эпохи. Она не подтверждает, что изображённые люди пострадали от голода.",
                )
            )
        if str(photo) in sculptures and re.search(
            "3d|3д|форм[уаы]|модел|реконструкц|объ[её]м|фигур", q
        ):
            result.insert(
                0,
                ref(
                    "Каталог 3D • " + name,
                    ", ".join(
                        r["title"]
                        for r in [
                            sculptures[str(photo)],
                            *sculptures[str(photo)].get("parts", []),
                        ]
                    )
                    + ". Силуэты размечены вручную. Hunyuan3D 2 mini оценивает форму по одному кадру. Текстуры спроецированы с фотографии. Профиль пиал уточнён вручную. Скрытые стороны условны.",
                ),
            )
        if photo in (3, 5):
            result.append(
                ref("Материалы карты • раздел 8", archive["p"][[80, 83, 87][photo - 3]])
            )
        if photo in (3, 18) and document_question(query):
            result.extend(publications(30))
        return result
    index = request.get("point")
    scoped = isinstance(index, int) and 0 <= index < len(places)
    current = request["q"].lower()
    asking_docs = document_question(current)
    specific = request.get("documentId")
    if asking_docs and isinstance(specific, int) and 0 <= specific < len(docs):
        return regional_refs(31, current, specific)
    if asking_docs:
        target = location(current)
        if target is None and re.search(
            "пят[её]рых|шести|рыскулов|исаев|голощ[её]кин|мусрепов|конфискац|откоч[её]в|коллективизац",
            current,
        ):
            matches = topical(current, embed)
            if matches:
                return matches
        if target is None:
            prior = (
                location(request.get("previous", "").lower())
                if re.search("об этом|по этому|об этих", current)
                else None
            )
            target = prior if prior is not None else (index if scoped else None)
        if target is not None:
            if scoped and places[index]["label"] == places[target]["label"]:
                target = index
            return publications(target)
        matches = (
            topical(query, embed)
            if re.search(
                "хлеб|зерн|скот|письм|конфискац|откоч|коллективизац|миграц|бежен|восстан",
                q,
            )
            else []
        )
        return matches or [
            public_record(next(r for r in research if term in r["text"]))
            for term in ("Первые три тома", "Письма пятерых", "акт о санитарном")
        ]
    if re.search(
        "пятерых|пятёрых|пяти |шести|седентар|оседани|голов (?:скота|крупного)|поголов|рыскулов|мусрепов|мүсірепов|исаев|бармаков|телеграмм|перепис|пункт.*питания|спецпосел|откочевник|откочёвник|кэмерон|оайон",
        current,
    ) and not (scoped and re.search("здесь|в этом|данном|аул", current)):
        topic = topical(current, embed)
        if topic:
            return topic
    named = location(current)
    if (
        named is not None
        and named != index
        and (not scoped or places[named]["label"] != places[index]["label"])
    ):
        return regional_refs(named, current)
    if (
        not scoped
        and re.search("предыдущий вопрос:", q)
        and (prior := location(q)) is not None
    ):
        return regional_refs(prior, current)
    national = re.search("казахстан|республик|всего|в целом", current)
    if (
        named is None
        and (not scoped or national)
        and re.search("погиб|умерл|смертност|число жертв|сколько жертв", current)
        and not re.search("район|город|село|аул", current)
    ):
        return [
            public_record(next(row for row in research if "Cornell" in row["source"]))
        ]
    if (
        scoped
        and not national
        and not re.search("почему начался голод|что такое ашарш|3d|3д", current)
    ):
        return regional_refs(index, q, specific)
    if re.search("что (такое|значит|означает)|анықтама|деген не", q) and re.search(
        "ашарш|asharsh", q
    ):
        return [
            ref(
                "Материалы карты • введение, разделы 2–3",
                "Ашаршылық по-казахски означает голод. В этом атласе так называют массовый голод в Казахстане в 1930–1933 годах. Он сопровождался обнищанием, массовой гибелью и вынужденным переселением людей.",
            )
        ]
    if re.search("сенокос|передел|пашн|перераспределен", q):
        return [
            ref(
                chapters[1]["source"],
                "Правовое основание передела земли появилось 20 мая 1926 года, когда был принят закон о временном перераспределении сенокосов и пашни.",
            ),
            ref(
                chapters[2]["source"],
                "В 1927 году VI Всеказахский съезд Советов вновь рассмотрел вопрос передела угодий. Это следующий этап.",
            ),
        ]
    if re.search("3d|3д|реконструкц|моделировани", q):
        return [
            ref(
                "С. Н. Мамытова, А. Т. Имангалиев • источники реконструкции",
                "Авторы изучили архивные документы, фотографии, воспоминания переживших голод и рассказы их потомков. Среди материалов статьи — 13 фотографий из музея Дмитрия Багаева в Павлодаре. В атласе Hunyuan3D 2 mini создаёт объёмные модели по выделенным фрагментам фотографий, затем на поверхность проецируется фактура снимка. Воспроизвести скрытые поверхности по одному снимку нельзя.",
            )
        ]
    if re.search(r"барак|семее|семейск|семипалатин", q):
        return regional_refs(30, q)
    if re.search(r"багаев|павлодар", q):
        return regional_refs(31, q)
    if (
        re.search(
            r"сколько (погибло|умерло)|число жертв|сколько (жертв|человек погибло|человек умерло)",
            q,
        )
        and re.search("казахстан|республик", q)
        and not any(a["label"].lower()[:-1] in q for a in places[:9])
    ):
        return [
            public_record(next(row for row in research if "Cornell" in row["source"]))
        ]
    if "голощ" in q:
        return regional_refs(29, q)
    if re.search("байтурсын|байтұрсын|дулатов|алаш", q):
        return regional_refs(28, q)
    for i, a in enumerate(places):
        stem = a["label"].lower()
        if stem.endswith(("а", "ы", "ь", "я")):
            stem = stem[:-1]
        if re.search(r"\b" + re.escape(stem), q) and a["k"] != 1:
            return regional_refs(i, q)
    if re.search(r"восстани|выступлен|көтеріліс", q):
        return [
            ref("Материалы карты • раздел 7", places[21]["summary"].split(". ", 1)[1])
        ]
    if re.search(
        r"миграц|хозяйств|пересел|бежал|беженц|көш|выеха|уехал|покинул|вернул", q
    ):
        if re.search("людей|человек|населени|вернул|адам", q) and not "хозяйств" in q:
            return [
                ref(
                    "Материалы карты • раздел 5, оценка [2]",
                    "По одной из оценок, из Казахстана выехали 1 130 000 человек, 454 000 вернулись, 676 000 не вернулись. Число не вернувшихся не равно числу погибших.",
                )
            ]
        for i in range(9, 18):
            if places[i]["label"].lower()[:-1] in q:
                return regional_refs(i, q)
        result = [
            ref(
                units,
                "В 1930–1931 годах из 27 районов Казахстана выехали 35 597 хозяйств по неполному официальному учёту. Это не оценка по всей республике и не число людей.",
            )
        ]
        if not re.search("сколько|число|количество", q):
            result.append(
                ref(
                    units,
                    "Направления и количество выехавших хозяйств: "
                    + ", ".join(
                        a["label"] + " — " + str(a["count"])
                        for a in places
                        if a["k"] == 1
                    )
                    + ", другие районы РСФСР — 13 511.",
                )
            )
        return result
    years = re.findall(r"\b19(?:2[5-9]|3[0-3])\b", q)
    if len(years) == 1 and re.search("произош|случи|событи|что было|расскажи", q):
        year = int(years[0])
        chapter = chapters[year - 1925]
        return [
            ref(
                chapter.get("source", "Хронология атласа"),
                str(year) + ". " + chapter["body"],
            )
        ] + [
            ref("Материалы карты • хронология", row[0] + ". " + t)
            for row, t in zip(archive["tables"][0][1:], timeline)
            if int(row[0][:4]) <= year <= int(row[0][-4:])
        ]
    if re.search(r"причин|начался голод|вызван голод|привело к голоду", q):
        return [
            ref(
                "Материалы карты • разделы 2–3",
                "К причинам голода отнесены принудительная коллективизация, конфискация скота и имущества, перевод кочевых хозяйств на оседлый образ жизни и кампании по заготовке мяса и зерна.",
            )
        ]
    scores = embed(query)
    return [
        public_record(db[i])
        for i in scores.argsort()[::-1][:3]
        if scores[i] >= max(0.827, scores.max() - 0.032)
    ]


def numbers(s):
    return set(re.findall(r"\d+", re.sub(r"(?<=\d)[ \u00a0\u202f](?=\d{3}\b)", "", s)))
