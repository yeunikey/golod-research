import { useState, useEffect, useRef } from "react";
import places from "../places.json";

const roles = ["Историк", "Архивист", "Демограф"];
const suggestions = [
  ["Почему начался голод?", "Куда бежали люди?", "Что произошло в Семее?"],
  [
    "Где хранится снимок барака № 6?",
    "Какие источники использовали для 3D-реконструкции?",
  ],
  [
    "Сколько людей покинуло Казахстан?",
    "Сколько хозяйств выехало в 1930–1931 годах?",
  ],
];
export function Assistant({
  point = -1,
  photoId,
  documentId,
  onBusy = () => {},
}) {
  const item = places[point];
  const [role, setRole] = useState(0),
    [busy, setBusy] = useState(false),
    [log, setLog] = useState([]);
  const box = useRef(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [log, busy]);
  const questions =
    photoId != null
      ? ["Что известно об этом снимке?", "Указаны ли место и дата съёмки?"]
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
              "На какой источник опирается карточка?",
              point >= 30
                ? "Что известно о фотографии?"
                : "Чего нельзя установить по этому документу?",
            ],
            [
              "Какие числа есть в источнике?",
              item.k === 1
                ? "Известно ли число людей?"
                : "Можно ли установить число погибших?",
            ],
          ][role]
        : suggestions[role];
  async function ask(q) {
    q = q.trim();
    if (!q || busy) return;
    setBusy(true);
    onBusy(true);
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
      setLog((l) => [...l, { ...reply, q, role }]);
    } catch {
      setLog((l) => [
        ...l,
        { q, role, error: "Локальный сервер недоступен. Повторите вопрос." },
      ]);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  }
  return (
    <div className="assistant">
      <div className="roles">
        {roles.map((n, i) => (
          <button key={n} aria-pressed={i === role} onClick={() => setRole(i)}>
            {n}
          </button>
        ))}
      </div>
      <div
        ref={box}
        id={item || photoId != null ? "localAnswers" : "answers"}
        className="answers"
        aria-live="polite"
      >
        {log.map((a, i) => (
          <div className="message" key={i}>
            <b>{a.q}</b>
            <small>
              {roles[a.role]} {a.model ? " · " + a.model : ""}
            </small>
            <p>{a.answer || a.error}</p>
            {a.sources?.length > 0 && (
              <details>
                <summary>Основание ответа</summary>
                {a.sources.map((s, j) => (
                  <blockquote key={j}>
                    {s.text}
                    <cite>{s.source}</cite>
                  </blockquote>
                ))}
              </details>
            )}
          </div>
        ))}
        {busy && <p className="thinking">Qwen читает материалы…</p>}
      </div>
      {!busy && (
        <div className="prompts">
          {questions
            .filter((q) => !log.some((m) => m.q === q))
            .map((q) => (
              <button key={q} onClick={() => ask(q)}>
                {q}
              </button>
            ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(e.target.q.value);
          e.target.reset();
        }}
      >
        <input
          name="q"
          aria-label="Вопрос гиду"
          placeholder={
            item ? "Спросить об этом месте…" : "Задать вопрос об истории…"
          }
          required
          maxLength={300}
        />
        <button aria-label="Спросить" disabled={busy}>
          ↑
        </button>
      </form>
      <div className="caution">
        Локальный Qwen3 · Сверяйте ответ с источником.
      </div>
    </div>
  );
}
export function Guide() {
  const [open, setOpen] = useState(false),
    [talk, setTalk] = useState(false);
  const canvas = useRef(null);
  useEffect(() => {
    let active = true,
      dispose;
    import("../scene.mjs")
      .then((m) => {
        if (active) dispose = m.guide(canvas.current);
      })
      .catch(() => {
        if (active) canvas.current.hidden = true;
      });
    return () => {
      active = false;
      dispose?.();
    };
  }, []);
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  return (
    <>
      <button
        id="guide"
        aria-expanded={open}
        className={talk ? "talk" : ""}
        onClick={() => setOpen(!open)}
      >
        <canvas ref={canvas} />
        <span>Спросить гида</span>
      </button>
      <section id="chat" hidden={!open}>
        <button
          className="close"
          aria-label="Закрыть"
          onClick={() => setOpen(false)}
        >
          ×
        </button>
        <small>Ответы по материалам проекта</small>
        <h2>Архивный гид</h2>
        <Assistant onBusy={setTalk} />
      </section>
    </>
  );
}
