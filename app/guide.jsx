import { useState, useEffect, useRef, useSyncExternalStore } from "react";
import photos from "../photos.json";
import sculptures from "../sculptures.json";
import places from "../places.json";
import { Icon } from "./icons";

const roles = ["Историк", "Архивист", "Демограф"];
const specialties = [
  ["history", "События и причины"],
  ["archive", "Документы и фотографии"],
  ["people", "Население и миграция"],
];
const suggestions = [
  ["Почему начался голод?", "Куда бежали люди?", "Что произошло в Семее?"],
  ["Где хранится снимок барака № 6?", "Как создавали 3D-модели?"],
  [
    "Сколько людей покинуло Казахстан?",
    "Сколько хозяйств выехало в 1930–1931 годах?",
  ],
];
// Keep independent conversations in the current tab. Never feed a city’s
// previous question into another city's retrieval.
let history = new Map();
const listeners = new Set();
function watch(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function update(key, value) {
  history = new Map(history);
  if (value) history.set(key, value);
  else history.delete(key);
  listeners.forEach((fn) => fn());
}
function snapshot() {
  return history;
}
function Reveal({ text }) {
  return text.split(/(\s+)/).map((word, i) =>
    i % 2 ? (
      word
    ) : (
      <span key={i} style={{ animationDelay: Math.min(1400, i * 14) + "ms" }}>
        {word}
      </span>
    ),
  );
}
export function Assistant({
  point = -1,
  photoId,
  documentId,
  onBusy = () => {},
}) {
  const item = places[point];
  const [role, setRole] = useState(0),
    [menu, toggle] = useState(false),
    [prompts, setPrompts] = useState(false);
  const key =
    documentId != null
      ? "doc" + documentId
      : photoId != null
        ? "photo" + photoId
        : item
          ? "point" + point
          : "atlas";
  const title =
    documentId != null
      ? "Документ " + (documentId + 1)
      : photoId != null
        ? photos[photoId][0]
        : item?.label || "Весь атлас";
  const threads = useSyncExternalStore(watch, snapshot, snapshot);
  const { log = [], pending } = threads.get(key) || {};
  const busy = !!pending;
  const box = useRef(null),
    input = useRef(null);
  const [speaking, say] = useState(-1);
  const speech = useRef(null);
  function stop() {
    if (speech.current) {
      speech.current = null;
      window.speechSynthesis?.cancel();
    }
    say(-1);
  }
  function listen(a, i) {
    stop();
    if (speaking === i) return;
    const line = new SpeechSynthesisUtterance(a.answer);
    line.lang = "ru-RU";
    line.onend = line.onerror = () => {
      if (speech.current === line) stop();
    };
    speech.current = line;
    say(i);
    window.speechSynthesis.speak(line);
  }
  useEffect(
    () => () => {
      if (speech.current) window.speechSynthesis?.cancel();
    },
    [],
  );
  useEffect(() => {
    onBusy(busy || speaking >= 0);
  }, [busy, speaking, onBusy]);
  useEffect(() => {
    const panel = box.current;
    if (!panel) return;
    const last = panel.lastElementChild;
    panel.scrollTop = last
      ? panel.scrollTop +
        last.getBoundingClientRect().top -
        panel.getBoundingClientRect().top -
        4
      : 0;
  }, [log.length, busy]);
  const questions =
    photoId != null
      ? [
          [
            "Что известно об этом снимке?",
            sculptures[photoId]
              ? "Как получена 3D-модель?"
              : "Указаны ли место и дата съёмки?",
          ],
          [
            "Что известно о происхождении снимка?",
            "Где и когда сделана фотография?",
          ],
          [
            "Что можно узнать о людях на этом снимке?",
            "Можно ли по снимку оценить численность населения?",
          ],
        ][role]
      : item
        ? [
            [
              documentId != null
                ? "О чём сообщается в этом документе?"
                : item.question,
              point === 31
                ? "Что известно об ауле № 1?"
                : "Объясни событие простыми словами.",
            ],
            [
              "Какие документы об этом сохранились?",
              point >= 30
                ? "Что известно о фотографии?"
                : "Чего нельзя установить по этому документу?",
            ],
            [
              "Какие данные есть по этому месту?",
              item.k === 1
                ? "Известно ли число людей?"
                : "Можно ли установить число погибших?",
            ],
          ][role]
        : suggestions[role];
  async function ask(q) {
    q = q.trim();
    if (!q || busy) return;
    stop();
    setPrompts(false);
    const finish = (reply) =>
      update(key, { title, log: [...log, { ...reply, q, role }].slice(-30) });
    update(key, { title, log, pending: q });
    try {
      const response = await fetch("/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          q,
          point,
          role,
          documentId,
          photoId,
          previous: log.at(-1)?.q,
        }),
      });
      if (!response.ok) throw Error();
      const reply = await response.json();
      // Static exports can update before the local search index restarts.
      if (
        photoId != null &&
        !reply.sources?.some((s) => s.text.includes(photos[photoId][2]))
      ) {
        const [name, , caption] = photos[photoId];
        const model = sculptures[photoId];
        const description =
          model && /3d|3д|модел/i.test(q)
            ? model.title +
              ". Силуэт выделен вручную. Hunyuan3D оценивает форму по одному снимку. Скрытые стороны условны."
            : caption;
        return finish({
          answer: description,
          model: "Подпись из каталога",
          sources: [{ source: name, text: caption }],
        });
      }
      finish(reply);
    } catch {
      finish({ error: "Гид недоступен. Повторите вопрос." });
    }
  }
  return (
    <div className="assistant">
      <div
        className="roles"
        style={{ "--pick": role }}
        role="group"
        aria-label="Выбор гида"
      >
        {roles.map((n, i) => (
          <button
            key={n}
            title={specialties[i][1]}
            aria-pressed={i === role}
            onClick={() => {
              toggle(false);
              setRole(i);
              setPrompts(true);
            }}
          >
            <Icon name={specialties[i][0]} size={22} />
            {n}
          </button>
        ))}
      </div>
      {!!threads.size && (
        <div className="thread-tools">
          <button onClick={() => toggle(!menu)} aria-expanded={menu}>
            Диалоги · {threads.size} <Icon name="down" size={14} />
          </button>
          {!!log.length && (
            <button
              disabled={busy}
              onClick={() => {
                stop();
                update(key, null);
              }}
            >
              Очистить
            </button>
          )}
        </div>
      )}
      {!!threads.size && menu && (
        <div className="thread-list">
          {Array.from(threads)
            .reverse()
            .map(([id, t]) => (
              <a
                key={id}
                href={id === "atlas" ? "#" : "#" + id}
                onClick={(e) => {
                  toggle(false);
                  if (id === key) e.preventDefault();
                  if (id === "atlas")
                    setTimeout(() => {
                      if (document.querySelector("#guide[aria-expanded=false]"))
                        document.querySelector("#guide").click();
                    }, 200);
                }}
              >
                {t.title}
                <small>{t.pending || t.log.at(-1)?.q}</small>
              </a>
            ))}
        </div>
      )}
      <div
        className="answers"
        ref={box}
        id={item || photoId != null ? "localAnswers" : "answers"}
        aria-live="polite"
      >
        {log.map((a, i) => (
          <div className="message" key={a.q + i}>
            <b>{a.q}</b>
            <div className="reply-header">
              <small>
                {roles[a.role]} · {a.model?.split(" · ")[0] || "Гид"}
              </small>
              {a.answer &&
                typeof window !== "undefined" &&
                window.speechSynthesis && (
                  <button
                    aria-pressed={speaking === i}
                    onClick={() => listen(a, i)}
                  >
                    <Icon name={speaking === i ? "stop" : "listen"} size={15} />
                    {speaking === i ? "Остановить" : "Прослушать"}
                  </button>
                )}
            </div>
            <p>
              <Reveal text={a.answer || a.error || "Нет ответа"} />
            </p>
            {a.answer && /миграц|уехал|бежали|пересел/i.test(a.q) && (
              <a href="#migration">Направления переселения ↗</a>
            )}
            {a.answer && /3d|3д|модел/i.test(a.q) && (
              <a href={"#model" + (sculptures[photoId] ? photoId : 4)}>
                Открыть модель ↗
              </a>
            )}
          </div>
        ))}
        {busy && (
          <div className="message">
            <b>{pending}</b>
            <p className="thinking">Гид изучает материалы…</p>
          </div>
        )}
      </div>
      {!busy && !!log.length && (
        <button className="ideas" onClick={() => setPrompts(!prompts)}>
          {prompts ? "Свернуть подсказки" : "Ещё вопросы"}
        </button>
      )}
      {!busy && (!log.length || prompts) && (
        <div className="prompts">
          {questions.map((q) => (
            <button key={role + q} onClick={() => ask(q)}>
              {q}
              <Icon name="link" size={15} />
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) {
            ask(e.target.q.value);
            e.target.reset();
          }
        }}
      >
        <input
          ref={input}
          name="q"
          aria-label="Вопрос гиду"
          placeholder={
            photoId != null
              ? "О фотографии…"
              : item
                ? "Об этом месте…"
                : "Задайте вопрос…"
          }
          required
          maxLength={300}
        />
        <button aria-label="Спросить" disabled={busy}>
          ↑
        </button>
      </form>
      <div className="caution">Qwen3 · Гид может ошибаться</div>
    </div>
  );
}
// Move the live portrait between the map and the record. Reusing one scene
// avoids opening another GPU context every time someone changes places.
let portrait, release, idle;
export function Portrait({ talk = false }) {
  const mount = useRef(null);
  useEffect(() => {
    const el = mount.current;
    clearTimeout(idle);
    portrait ??= document.createElement("canvas");
    el.append(portrait);
    import("../scene.mjs")
      .then((m) => {
        if (portrait?.parentElement === el && !release)
          release = m.guide(portrait);
      })
      .catch(() => {
        if (portrait?.parentElement === el) el.classList.add("still");
      });
    return () => {
      if (portrait?.parentElement === el) portrait.remove();
      idle = setTimeout(() => {
        if (portrait?.isConnected) return;
        release?.();
        release = portrait = undefined;
      }, 1200);
    };
  }, []);
  return (
    <div
      ref={mount}
      className={"portrait" + (talk ? " talk" : "")}
      aria-hidden="true"
    />
  );
}
export function Guide({ playing, year, captions, onPause, embedded }) {
  const [open, setOpen] = useState(false),
    [talk, setTalk] = useState(false);
  useEffect(() => {
    if (embedded || playing) setOpen(false);
  }, [embedded, playing, year]);
  useEffect(() => {
    if (!open) setTalk(false);
  }, [open]);
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  return (
    <>
      {!embedded && (
        <button
          id="guide"
          aria-label="Спросить гида"
          title={playing ? "Приостановить показ и спросить гида" : undefined}
          aria-expanded={open}
          onClick={() => {
            if (playing) onPause();
            setOpen(!open);
          }}
        >
          <Portrait talk={talk} />
          {playing ? (
            <div className="speech">
              <div className="waveform" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
              <div key={year} className="captions" ref={captions} />
            </div>
          ) : (
            <span className="guide-cta">
              <Icon name="chat" size={19} />
              Спросить гида
            </span>
          )}
        </button>
      )}
      <section id="chat" hidden={!open}>
        <button
          className="close"
          aria-label="Закрыть"
          onClick={() => setOpen(false)}
        >
          ×
        </button>
        <h2>Архивный гид</h2>
        <small>Выберите, кому задать вопрос</small>
        {open && <Assistant onBusy={setTalk} />}
      </section>
    </>
  );
}
