import { useEffect, useRef, useState } from "react";
import photos from "../photos.json";
import sources from "../photo-sources.json";
import sculptures from "../sculptures.json";
import { Icon } from "./icons";
import { Assistant } from "./guide";

export function ExhibitLink({ id }) {
  const [title] = photos[id];
  return (
    <a className="sculpture-link" href={"#model" + id}>
      <span>
        <small>Фото эпохи · Посмотреть в 3D</small>
        {title}
      </span>
      <Icon name="cube" size={22} />
    </a>
  );
}

async function jpeg(file) {
  if (
    !file ||
    file.size > 16 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error();
  const img = await createImageBitmap(file);
  try {
    const k = Math.min(1, 1440 / Math.max(img.width, img.height));
    const el = document.createElement("canvas");
    el.width = Math.round(img.width * k);
    el.height = Math.round(img.height * k);
    if (
      Math.min(el.width, el.height) < 32 ||
      Math.max(el.width, el.height) > 5 * Math.min(el.width, el.height)
    )
      throw Error();
    const ctx = el.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, el.width, el.height);
    ctx.drawImage(img, 0, 0, el.width, el.height);
    const blob = await new Promise((done) =>
      el.toBlob(done, "image/jpeg", 0.91),
    );
    if (!blob || blob.size + 4 > 3145728) throw Error();
    return blob;
  } finally {
    img.close();
  }
}

function Studio({ url, src, title, auto, record }) {
  const canvas = useRef(null),
    viewer = useRef(null);
  const [show, display] = useState(false),
    [ready, setReady] = useState(false),
    [error, setError] = useState(false),
    [clay, setClay] = useState(false);
  const [sequence, play] = useState(auto);
  const [size, setSize] = useState(null),
    [locate, mark] = useState(false);
  const viewBox = useRef(null);
  const [width, height] = size || [1, 1];
  useEffect(() => {
    const controller = new AbortController();
    import("../sculpture.mjs")
      .then((m) =>
        m.sculpture(canvas.current, url, controller.signal, record?.view),
      )
      .then((handle) => {
        if (controller.signal.aborted) return handle.dispose();
        viewer.current = handle;
        setReady(true);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => {
      controller.abort();
      viewer.current?.dispose();
    };
  }, [url]);
  useEffect(() => {
    if (!sequence || !ready || !size) return;
    const id = setTimeout(() => {
      display(true);
      play(false);
    }, 1650);
    return () => clearTimeout(id);
  }, [ready, sequence, size]);
  function view(on) {
    display(on);
    mark(false);
    if (on && viewBox.current?.getBoundingClientRect().top < 0)
      viewBox.current.scrollIntoView({ block: "center" });
    play(false);
  }
  return (
    <>
      <div ref={viewBox} className={"lightbox" + (show ? " solid" : "")}>
        <img
          alt={title}
          src={src}
          onLoad={(e) =>
            setSize([e.target.naturalWidth, e.target.naturalHeight])
          }
          onError={() => setSize([1, 1])}
          aria-hidden={show}
        />
        {size && !show && record && (
          <>
            {(locate || sequence) && (
              <svg
                className="subject-location"
                aria-hidden="true"
                viewBox={`0 0 ${width} ${height}`}
              >
                <path
                  d={`M0 0H${width}V${height}H0Z M${record.polygon.join(" ")}Z`}
                  fillRule="evenodd"
                  fill="#211c1290"
                />
                <polygon
                  points={record.polygon.join(" ")}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="1.5"
                  stroke="#ffe1a2"
                  fill="none"
                />
              </svg>
            )}
            <button
              className="reset-view"
              aria-pressed={locate || sequence}
              onClick={() => {
                mark(!locate && !sequence);
                play(false);
              }}
            >
              {locate || sequence ? "Весь снимок" : "Показать фрагмент"}
            </button>
          </>
        )}
        <canvas
          ref={canvas}
          aria-hidden={!show}
          tabIndex={show ? 0 : -1}
          aria-label={"Объёмная модель. Стрелки для поворота. " + title}
          onKeyDown={(e) => {
            if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
              e.preventDefault();
              viewer.current.turn(e.key === "ArrowRight" ? 0.35 : -0.35);
            }
          }}
        />
        {show && (
          <button className="reset-view" onClick={() => viewer.current.reset()}>
            Исходный ракурс
          </button>
        )}
        {sequence && ready && size && <i className="reveal-timer" />}
      </div>
      <div className="show-controls">
        <div className="view-toggle">
          <button aria-pressed={!show} onClick={() => view(false)}>
            Фото
          </button>
          <button
            disabled={!ready}
            aria-pressed={show}
            onClick={() => view(true)}
          >
            <Icon name="cube" size={16} />{" "}
            {ready ? "3D-модель" : error ? "3D недоступно" : "Загрузка…"}
          </button>
        </div>
        {show && (
          <button
            className="finish"
            onClick={() => {
              viewer.current.finish(!clay);
              setClay(!clay);
            }}
          >
            <i style={{ background: clay ? "#aa6a41" : "#dfc7a7" }} />
            {clay ? "Бронза" : "Глина"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert">
          Не удалось открыть 3D. Проверьте поддержку WebGL или скачайте модель.
        </p>
      )}
      <small>
        {show
          ? "Вращайте пальцем или мышью. Для приближения используйте два пальца или колесо."
          : "Можно вернуться к снимку в любой момент."}
      </small>
    </>
  );
}

async function subjectPhoto(file, points) {
  if (!points.length) return file;
  if (points.length < 3) throw Error("Замкните контур хотя бы тремя точками.");
  const image = await createImageBitmap(file);
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  try {
    if (Math.min(w, h) < 16) throw Error("Выделите объект крупнее.");
    const el = document.createElement("canvas");
    el.width = el.height = Math.min(1440, Math.ceil(Math.max(w, h) * 1.12));
    const ctx = el.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, el.width, el.height);
    ctx.translate(el.width / 2, el.height / 2);
    const scale = el.width / (Math.max(w, h) * 1.12);
    ctx.scale(scale, scale);
    ctx.translate(-x - w / 2, -y - h / 2);
    ctx.beginPath();
    points.forEach((p) => ctx.lineTo(...p));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(image, 0, 0);
    const blob = await new Promise((done) =>
      el.toBlob(done, "image/jpeg", 0.94),
    );
    if (!blob || blob.size > 3145728) throw Error("Выберите меньший фрагмент.");
    return blob;
  } finally {
    image.close();
  }
}
function Trace({ preview, points, change, busy }) {
  const [size, resize] = useState([1, 1]);
  const [w, h] = size;
  return (
    <>
      <div className="lightbox trace">
        <img
          src={preview}
          alt="Ваш снимок"
          onLoad={(e) =>
            resize([e.target.naturalWidth, e.target.naturalHeight])
          }
        />
        <svg
          viewBox={`0 0 ${w} ${h}`}
          onClick={(e) => {
            if (busy) return;
            const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              e.currentTarget.getScreenCTM().inverse(),
            );
            if (p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h)
              change([...points, [p.x, p.y]]);
          }}
        >
          <polygon
            points={points.map((p) => p.join(",")).join(" ")}
            stroke="#f9c977"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            fill="#fed46d22"
          />
          {points.map((p, i) => (
            <circle
              key={i}
              cx={p[0]}
              cy={p[1]}
              r={Math.max(w, h) * 0.006}
              fill="#fff"
              stroke="#7b431f"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
      <p>
        Для одного предмета оставьте автоматическое выделение. Если предметов
        несколько, расставьте точки по контуру нужного.
      </p>
      <div className="outline-tools">
        {points.length ? (
          <>
            <button disabled={busy} onClick={() => change(points.slice(0, -1))}>
              Убрать точку
            </button>
            <button disabled={busy} onClick={() => change([])}>
              Сбросить контур
            </button>
          </>
        ) : (
          <small>Автоматическое выделение</small>
        )}
      </div>
    </>
  );
}
export function Exhibit({ id, auto }) {
  const [title, src, caption] = photos[id];
  const record = sculptures[id];
  const [local, setLocal] = useState(false);
  const [file, setFile] = useState(null),
    [preview, setPreview] = useState(""),
    [url, setUrl] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const request = useRef(null);
  const [points, change] = useState([]);
  useEffect(() => {
    setLocal(["localhost", "127.0.0.1", "[::1]"].includes(location.hostname));
    return () => request.current?.abort();
  }, []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function select(f) {
    if (!f) return;
    setError("");
    try {
      const photo = await jpeg(f);
      change([]);
      setPreview(URL.createObjectURL(photo));
      setFile(photo);
      setUrl("");
    } catch {
      setError(
        "Выберите JPEG, PNG или WebP до 16 МБ без экстремальных пропорций.",
      );
    }
  }
  async function convert() {
    const controller = (request.current = new AbortController());
    setError("");
    setBusy(true);
    try {
      const response = await fetch("http://127.0.0.1:4175/sculpt", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: await subjectPhoto(file, points),
        signal: controller.signal,
      });
      if (!response.ok)
        throw Error(
          response.status === 503
            ? "Сервер занят или модель не установлена. Попробуйте позже."
            : "Не удалось выделить объект. Попробуйте другой ракурс на однотонном фоне.",
        );
      const blob = await response.blob();
      if (!controller.signal.aborted) setUrl(URL.createObjectURL(blob));
    } catch (e) {
      if (!controller.signal.aborted)
        setError(
          e instanceof TypeError
            ? "Мастерская недоступна. Запустите npm run workshop на этом компьютере."
            : e.message,
        );
    } finally {
      setBusy(false);
    }
  }
  const mesh = file ? url : "/exhibits/" + id + ".glb";
  return (
    <>
      <a href="#archive">← Фотоархив</a>
      <div className="exhibit">
        <div className="artifact">
          {mesh ? (
            <Studio
              key={mesh}
              record={file ? null : record}
              auto={file ? true : auto}
              url={mesh}
              src={file ? preview : src}
              title={file ? "Ваш снимок" : title}
            />
          ) : (
            <Trace {...{ preview, points, change, busy }} />
          )}
        </div>
        <div className="catalog">
          <small>{file ? "Мастерская" : "Фотография и реконструкция"}</small>
          <h2>{file ? "Ваш снимок" : title}</h2>
          {!file && (
            <>
              <p>{caption}</p>
              {sources[id] && (
                <a href={sources[id]} target="_blank" rel="noreferrer">
                  Описание на Wikimedia Commons ↗
                </a>
              )}
              {sources[id] && (
                <small>Контекст эпохи. Снимок не документирует голод.</small>
              )}
              {id === 4 && (
                <>
                  <a
                    href="https://e-history.kz/ru/news/show/50001937"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Атрибуция снимка ↗
                  </a>
                  <a href="#point31">Павлодар на карте →</a>
                </>
              )}
              <h3>{record.title}</h3>
            </>
          )}
          {(!file || url) && (
            <p>
              По одному снимку ИИ восстановил предполагаемую форму объекта.
              Скрытые стороны и детали условны.{" "}
              {!file && id === 11 && "Край кадра обрезает ноги лошади."}
            </p>
          )}
          {mesh && (
            <a
              className="download"
              download={file ? "model.glb" : "asharshylyk-" + id + ".glb"}
              href={mesh}
            >
              Скачать 3D · GLB ↓
            </a>
          )}
          {!file && id < 5 && <a href={"#scene" + id}>Рельеф всего кадра →</a>}
          <small>
            Атлас «Ашаршылық» · Hunyuan3D 2 mini. Tencent не участвует в проекте
            и не спонсирует его.
          </small>
          {local && (
            <div className="laboratory">
              {!file ? (
                <label>
                  Создать 3D из своего фото
                  <input
                    hidden
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                      select(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              ) : (
                <>
                  {url && (
                    <button onClick={() => setUrl("")}>Уточнить контур</button>
                  )}
                  {!url && (
                    <button disabled={busy} onClick={convert}>
                      {busy ? "Строим модель на GPU…" : "Создать 3D-модель"}
                    </button>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => {
                      setFile(null);
                      setUrl("");
                      setError("");
                      setPreview("");
                    }}
                  >
                    Вернуться в архив
                  </button>
                </>
              )}
              <small>
                Один предмет на простом фоне. Снимок обрабатывается на этом
                компьютере без сохранения. QR ведёт к архивному фото.
              </small>
              {error && <p role="alert">{error}</p>}
            </div>
          )}
        </div>
      </div>
      <h3>Другие модели</h3>
      <div className="exhibit-strip">
        {Object.keys(sculptures)
          .filter((k) => +k !== id)
          .map((k) => (
            <a key={k} href={"#model" + k}>
              <img alt="" src={photos[k][1]} />
              {sculptures[k].title}
            </a>
          ))}
      </div>
      <a href="#scene0">Рельефы пяти фотографий →</a>
      {!file && (
        <>
          <h3>Спросить о фотографии</h3>
          <Assistant photoId={id} />
        </>
      )}
    </>
  );
}
