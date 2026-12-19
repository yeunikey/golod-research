import { useState, useRef, useEffect } from "react";
import chapters from "../chapters.json";
import documents from "../documents.json";
import places from "../places.json";
import archive from "../archive.json";
import { Assistant, Portrait } from "./guide";
import { Icon } from "./icons";
import { layers, colors, routeOrder } from "../map.mjs";
import photos from "../photos.json";
import { Exhibit, ExhibitLink } from "./exhibit";
import sculptures from "../sculptures.json";
import sources from "../photo-sources.json";
import events from "../timeline.json";
const number = (n) => n.toLocaleString("ru-RU");
const migration = places
  .map((a, id) => ({ ...a, id }))
  .filter((a) => a.k === 1)
  .concat({ id: -1, label: "Другие районы РСФСР", count: 13511 })
  .sort((a, b) => b.count - a.count);
function Comparison({ rows, max }) {
  return (
    <div className="comparison">
      {rows.map(([name, n]) => (
        <div key={name}>
          <span>{name}</span>
          <b>{number(n)}</b>
          <i style={{ width: (100 * n) / max + "%" }} />
        </div>
      ))}
    </div>
  );
}
function Stat({ id, item }) {
  const stats = [
    [
      ["Жители", 60000],
      ["Выехали", 12000],
      ["Умерли", 30000],
    ],
    [
      ["Май 1932", 50400],
      ["Ноябрь 1932", 15900],
    ],
  ];
  if (stats[id]) return <Comparison rows={stats[id]} max={stats[id][0][1]} />;
  if (item.k === 1)
    return (
      <div className="big">
        <b>{number(item.count)}</b> хозяйств <span>из 35 597 учтённых</span>
      </div>
    );
  return null;
}
function PhotoLink({ index, caption, large }) {
  const [name, src] = photos[index];
  return (
    <a className={"mediaLink " + (large ? "wide" : "")} href={"#photo" + index}>
      <img src={src} alt={name} />
      <span>
        {name}
        <small>
          {caption ||
            (sculptures[index] ? "Фото и 3D-модель" : "Открыть фотографию")}
        </small>
      </span>
      <b>↗</b>
    </a>
  );
}
function StatsTable({ id }) {
  return (
    <details className="directions">
      <summary>Все направления переселения</summary>
      {migration.map((r) => (
        <div key={r.id} className={r.id === id ? "selected" : ""}>
          {r.id === -1 ? (
            <span>{r.label}</span>
          ) : (
            <a href={"#point" + r.id}>
              {r.label}
              {r.modernCountry && <small>Сегодня — {r.modernCountry}</small>}
            </a>
          )}
          <b>{number(r.count)}</b>
        </div>
      ))}
      <p>
        В учёте за 1930–1931 годы по 27 районам указаны 35 597 хозяйств. После
        расширения охвата до 51 района в отчётах фигурируют 56 459 хозяйств. Эти
        величины нельзя складывать.
      </p>
      <p>
        Отдельная демографическая оценка относится к людям. Из 1 130 000
        уехавших 454 000 вернулись, 676 000 не вернулись. Последняя цифра не
        показывает число погибших.
      </p>
    </details>
  );
}
function Destinations() {
  const countries = new Map();
  for (const id of routeOrder) {
    const place = places[id];
    const country = place.modernCountry || place.label;
    if (!countries.has(country)) countries.set(country, []);
    countries.get(country).push(id);
  }
  return (
    <div className="destinations">
      <small>Переселение · 1930–1931</small>
      <h2>Куда уезжали семьи</h2>
      <p>
        В 27 районах Казахстана учли выезд 35 597 хозяйств. Ниже направления из
        отчёта сгруппированы по современным странам. Часть семей перемещалась
        внутри СССР.
      </p>
      <div className="route-index">
        {[...countries].map(([country, ids]) => (
          <div key={country}>
            {ids.some((id) => places[id].modernCountry) && (
              <small>{country}</small>
            )}
            {ids.map((id) => (
              <a href={"#point" + id} key={id}>
                <span>{places[id].label}</span>
                <b>{number(places[id].count)}</b>
                <Icon name="arrow" size={16} />
              </a>
            ))}
          </div>
        ))}
      </div>
      <p>
        <b>Другие районы РСФСР · 13 511 хозяйств.</b> В отчёте нет единого
        пункта назначения для этой группы.
      </p>
      <small>
        Учёт неполный. Единица учёта — хозяйство. Линии показывают направления.
        Порядок показа условный.
      </small>
    </div>
  );
}
function Point({ id, share }) {
  const [guide, setGuide] = useState(false);
  const [busy, setBusy] = useState(false);
  const item = places[id],
    { k, label, title, date, summary } = item;
  const related =
    k === 1
      ? [31, 7]
      : k === 2
        ? [29, 28]
        : k === 3
          ? [28, 29, 21].filter((i) => i !== id)
          : [30, 31, 2].filter((i) => i !== id).slice(0, 2);
  return (
    <div
      style={{ "--accent": colors[k] }}
      data-place={id}
      className={"pointData" + (guide ? " guided" : "")}
    >
      <header className="record-heading">
        <div className="category">
          <i />
          {layers[k]}
          <time>
            <Icon name="date" size={14} />
            {date}
          </time>
        </div>
        <h2>{label}</h2>
        {title !== label && (
          <div className="meta" lang="kk">
            {title}
          </div>
        )}
      </header>
      <div className="record-image">
        <Portrait talk={busy} />
      </div>
      <div className="record-tabs">
        <button aria-pressed={!guide} onClick={() => setGuide(false)}>
          О месте
        </button>
        <button aria-pressed={guide} onClick={() => setGuide(true)}>
          Спросить гида
        </button>
      </div>
      <div className="record-body">
        <Stat id={id} item={item} />
        {item.modernCountry && (
          <p>Современная страна — {item.modernCountry}.</p>
        )}
        <p>
          {k === 2
            ? summary.split(" По оценке из материалов проекта")[0]
            : summary}
        </p>
        {id === 31 && (
          <div className="archive-notes">
            <h4>Павлодарский район в документах</h4>
            <p>
              В статье Мамытовой и Имангалиева приведены сведения из
              Государственного архива Павлодарской области. Они относятся к
              разным датам и аулам.
            </p>
            {documents.map((doc, i) => (
              <a href={"#doc" + i} className="note" key={i}>
                <small>{doc.date}</small>
                {doc.title} ↗
              </a>
            ))}
          </div>
        )}
        {id === 28 && (
          <div className="archive-notes">
            <h4>Две волны преследования</h4>
            <article>
              <b>Конец 1928 — 1929</b>
              <p>
                После ареста в Алматы Ахмета Байтурсынулы перевезли в Бутырскую
                тюрьму в Москве.
              </p>
            </article>
            <article>
              <b>Сентябрь — октябрь 1930</b>
              <p>
                Одних арестованных заключили в тюрьму, других выслали за пределы
                Казахстана.
              </p>
            </article>
          </div>
        )}
        {k === 2 && (
          <>
            <h4>По всему Казахстану в 1929–1931 годах</h4>
            <div className="totals">
              <div>
                <b>372</b>выступления
              </div>
              <div>
                <b>около 80 тыс.</b>участников
              </div>
            </div>
            <p className="chart-title">Число выступлений по годам</p>
            <Comparison
              rows={[
                ["1929", 54],
                ["1930", 241],
                ["1931", 77],
              ]}
              max={241}
            />
          </>
        )}
        {k === 1 && <StatsTable id={id} />}
        <h4>Связанные материалы</h4>
        <ExhibitLink id={k === 3 ? (id === 29 ? 8 : 9) : k === 2 ? 11 : 4} />
        <div className="record-links">
          {related.map((i) => (
            <a className="related" key={i} href={"#point" + i}>
              <span>{places[i].date}</span>
              <strong>{places[i].label}</strong>
              <Icon name="arrow" size={17} />
            </a>
          ))}
        </div>
        <button className="action" onClick={share}>
          <Icon name="qr" size={17} />
          QR-код страницы
        </button>
      </div>
      <div className="record-conversation">
        <h3>
          <Icon name="chat" size={21} />
          Спросить гида
        </h3>
        <Assistant point={id} onBusy={setBusy} />
      </div>
    </div>
  );
}
function Gallery({ models }) {
  const [filter, select] = useState(0);
  const groups = [
    "Все",
    "События голода",
    "Быт",
    "Турксиб",
    "Страницы издания",
    "Архив Президента РК",
  ];
  const items = photos
    .map((_, i) => i)
    .filter((i) => ![3, 5].includes(i) && (!models || sculptures[i]));
  const group = (i) =>
    i === 6 || i === 7
      ? 4
      : [0, 8, 9].includes(i)
        ? 2
        : i >= 16
          ? 5
          : i >= 10
            ? 3
            : 1;
  return (
    <>
      <h2>{models ? "3D-сцены" : "Фотоархив"}</h2>
      <p>
        {models
          ? "Сначала вы увидите снимок, затем сможете повернуть объекты и рассмотреть детали. Скрытые стороны реконструированы условно."
          : "Свидетельства голода и фотографии повседневной жизни. Снимки быта и Турксиба показывают контекст эпохи."}
      </p>
      <div className="shelf" role="group" aria-label="Темы">
        {groups.map(
          (name, i) =>
            (!i || items.some((k) => group(k) === i)) && (
              <button
                key={name}
                aria-pressed={filter === i}
                onClick={() => select(i)}
              >
                {name}
              </button>
            ),
        )}
      </div>
      <div className="gallery">
        {items
          .filter((i) => !filter || group(i) === filter)
          .map((i) => (
            <a
              className="plate"
              key={i}
              href={(models ? "#model" : "#photo") + i}
            >
              <div>
                <img
                  className={models ? "scene-preview" : undefined}
                  src={
                    models ? "/exhibits/preview-" + i + ".jpg" : photos[i][1]
                  }
                  alt=""
                />
                {sculptures[i] && (
                  <span>
                    <Icon name="cube" size={14} />
                    3D
                  </span>
                )}
              </div>
              <strong>{models ? sculptures[i].title : photos[i][0]}</strong>
              <small>
                {models
                  ? photos[i][0]
                  : i >= 16
                    ? [
                        "Заготовки · 1931",
                        "Славянка · без даты",
                        "Семей · без даты",
                      ][i - 16]
                    : i >= 10
                      ? "Турксиб · 1930"
                      : i >= 8
                        ? "Архив РАН · 1927"
                        : i === 4
                          ? "Д. Багаев · 1932"
                          : i === 7
                            ? "Страница 65"
                            : "Страница 60"}
              </small>
            </a>
          ))}
      </div>
      {!models && (
        <>
          <details>
            <summary>Фотографии с тяжёлыми сценами</summary>
            <PhotoLink index={3} />
            <PhotoLink index={5} />
          </details>
          <h3>Документы Павлодарского района</h3>
          {documents.map((doc, i) => (
            <a className="note" key={i} href={"#doc" + i}>
              {doc.date} · {doc.title} ↗
            </a>
          ))}
        </>
      )}
    </>
  );
}
function Photograph({ id }) {
  const [title, src, caption] = photos[id];
  return (
    <>
      <a href="#archive">← Фотоархив</a>
      <h2>{title}</h2>
      <img className="original" src={src} alt={title} />
      <p>{caption}</p>

      {id === 6 && [0, 1, 2].map((i) => <PhotoLink key={i} index={i} />)}
      {[3, 4, 7].includes(id) && (
        <a href={"#point" + { 3: 30, 4: 31, 7: 28 }[id]}>
          Открыть карточку места ↗
        </a>
      )}
      <div className="photo-guide">
        <h3>Спросить о фотографии</h3>
        <Assistant photoId={id} />
      </div>
    </>
  );
}
function Scene({ id }) {
  const canvas = useRef(null),
    viewer = useRef(null);
  const [upload, setUpload] = useState(null),
    [error, setError] = useState(""),
    [mode, setMode] = useState("mesh"),
    [status, setStatus] = useState("Строим модель…");
  useEffect(() => {
    let active = true;
    setMode("mesh");
    setStatus("Строим модель…");
    const src = upload ? URL.createObjectURL(upload) : photos[id][1];
    import("../scene.mjs")
      .then(async (m) => {
        if (!active) return;
        const handle = await m.scene(canvas.current, id, src, upload);
        if (!active) return handle.dispose();
        viewer.current = handle;
        setStatus("");
      })
      .catch(() => {
        if (active)
          setStatus("Не удалось загрузить 3D. Откройте оригинал фотографии.");
      });
    return () => {
      active = false;
      viewer.current?.dispose();
      viewer.current = null;
      if (upload) URL.revokeObjectURL(src);
    };
  }, [id, upload]);
  async function convert(file) {
    if (!file) return;
    setError("");
    try {
      if (
        file.size > 16 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type)
      )
        throw Error();
      const image = await createImageBitmap(file);
      const ratio = Math.min(1, 1440 / Math.max(image.width, image.height));
      const buf = document.createElement("canvas");
      buf.width = Math.round(image.width * ratio);
      buf.height = Math.round(image.height * ratio);
      const ctx = buf.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, buf.width, buf.height);
      ctx.drawImage(image, 0, 0, buf.width, buf.height);
      image.close();
      if (
        Math.min(buf.width, buf.height) < 32 ||
        Math.max(buf.width, buf.height) > 5 * Math.min(buf.width, buf.height)
      )
        throw Error();
      const jpg = await new Promise((resolve) =>
        buf.toBlob(resolve, "image/jpeg", 0.9),
      );
      if (!jpg) throw Error();
      setUpload(jpg);
    } catch {
      setError(
        "Выберите JPEG, PNG или WebP до 16 МБ, без экстремальных пропорций.",
      );
    }
  }
  return (
    <>
      <a href={"#model" + (sculptures[id] ? id : 4)}>← Объёмные модели</a>
      <small>Рельеф снимка · ByteDance Depth Anything 3</small>
      <h2>{upload ? "Ваш снимок" : photos[id][0]}</h2>
      <div className="viewer">
        <canvas ref={canvas} aria-label="Объёмная реконструкция" />
        {status && <span>{status}</span>}
      </div>
      <div className="modes">
        {[
          ["mesh", "Поверхность"],
          ["cloud", "Облако точек"],
          ["wire", "Сетка"],
        ].map(([key, title]) => (
          <button
            key={key}
            disabled={!!status}
            aria-pressed={key === mode}
            onClick={() => {
              viewer.current.mode(key);
              setMode(key);
            }}
          >
            {title}
          </button>
        ))}
        <button onClick={() => viewer.current?.reset()}>Сбросить</button>
      </div>
      <p>
        Потяните для поворота. Масштаб меняется колесом мыши или двумя пальцами.
        Модель оценивает глубину видимых поверхностей по одной фотографии.
        Скрытые участки и точные расстояния неизвестны.
      </p>
      <div className="fileTools">
        <button disabled={!!status} onClick={() => viewer.current?.save()}>
          Скачать PLY
        </button>
        <label>
          Загрузить своё фото
          <input
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              convert(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </label>
        {upload ? (
          <button onClick={() => setUpload(null)}>
            Вернуть архивный снимок
          </button>
        ) : (
          <a href={"#photo" + id}>Оригинал ↗</a>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <small>
        Ваш снимок обрабатывается на сервере атласа в локальной сети. Файл не
        сохраняется на сервере. QR-код открывает архивную сцену.
      </small>
      <div className="film">
        {[0, 1, 2, 4, 3].map((i) => (
          <a
            className={i === id && !upload ? "selected" : ""}
            onClick={() => setUpload(null)}
            key={i}
            href={"#scene" + i}
          >
            {i !== 3 ? (
              <img src={photos[i][1]} alt="" />
            ) : (
              <div>Тяжёлый снимок</div>
            )}
            {photos[i][0]}
          </a>
        ))}
      </div>
    </>
  );
}
function DocumentCard({ id }) {
  const d = documents[id];
  return (
    <>
      <small>Павлодарский район · {d.date}</small>
      <h2>{d.title}</h2>
      <p>{d.text}</p>
      {id === 1 && (
        <div style={{ "--accent": "#a63d2d" }}>
          <h4>Число голов скота в ауле № 11</h4>
          <Comparison
            rows={[
              ["Было", 2396],
              ["Осталось", 806],
            ]}
            max={2396}
          />
        </div>
      )}

      <a href="#point31">Павлодар на карте ↗</a>
      <a href="#archive">Все документы и фотографии ↗</a>
      <h3>Задать вопрос о районе</h3>
      <Assistant point={31} documentId={id} />
    </>
  );
}
function History() {
  const [index, pick] = useState(0);
  const chapter = chapters[index];
  const year = 1925 + index;
  return (
    <>
      <h2>Хронология</h2>
      <div className="watchTools">
        <a href="#watch">▶ Смотреть с начала</a>
        <a href="/Asharshylyk.mp4" download>
          Скачать MP4 · 1:23 ↓
        </a>
      </div>
      <div className="chronicle">
        <div className="year-list" role="group" aria-label="Выбор года">
          {chapters.map((c, i) => (
            <button key={i} onClick={() => pick(i)} aria-pressed={index === i}>
              <b>{1925 + i}</b>
              <span>{c.title}</span>
            </button>
          ))}
        </div>
        <div className="year-page" key={year}>
          <div className="year-cover">
            <b>{year}</b>
          </div>
          <small>{chapter.city}</small>
          <h3>{chapter.title}</h3>
          <p>{chapter.body}</p>
          <div className="watchTools">
            <a href={"#watch" + year}>▶ Смотреть с {year} года</a>
            <a href={"#year" + year}>На карте ↗</a>
          </div>
        </div>
      </div>
      <details>
        <summary>Хронология на русском и казахском</summary>
        {archive.tables[0].slice(1).map(([period, kk], i) => (
          <article key={i}>
            <a href={"#year" + period.slice(0, 4)}>{period} ↗</a>
            <p>{events[i]}</p>
            <p lang="kk">{kk}</p>
          </article>
        ))}
      </details>
    </>
  );
}
function About() {
  return (
    <>
      <small>Цифровая история Казахстана</small>
      <h2>Об атласе</h2>
      <figure className="engraving">
        <img src="/steppe.png" alt="Степь" />
        <figcaption>Степь · ИИ-иллюстрация</figcaption>
      </figure>
      <p>
        Основа проекта — статья С. Н. Мамытовой и А. Т. Имангалиева о применении
        ИТ для изучения массового голода в Казахстане и рабочие материалы
        «1930–1933 жылдардағы Қазақстандағы ашаршылық».
      </p>
      <h3>Как читать карту</h3>
      <p>
        Метки показывают примерные места событий. Пунктир показывает современные
        границы стран для ориентира. До 17 декабря 1930 года существовали
        округа. После их упразднения районы подчинялись республиканским властям
        напрямую. В 1932 году было сформировано шесть областей.
      </p>
      <p>
        Линии переселения идут от условного центра. Они не восстанавливают пути
        отдельных семей. Толщина отражает число хозяйств. Пункт «Другие районы
        РСФСР» не имеет единственной точки и показан только в таблице. Сведения
        с неизвестным годом видны в режиме «Все годы».
      </p>
      <StatsTable />
      <h3>Дополнения к хронологии</h3>
      {chapters
        .filter((c) => c.href)
        .map((c) => (
          <a key={c.href} href={c.href} target="_blank" rel="noreferrer">
            {c.source} ↗
          </a>
        ))}
      <h3>Оцифровка и реконструкция</h3>
      <p>
        В статье описаны отбор фотографий, анализ источников и создание
        трёхмерных сцен. Для отдельных фигур и предметов мы вручную выделили
        силуэт и получили объёмную модель с помощью Tencent Hunyuan3D 2 mini.
        Детали за пределами видимой стороны предположительны. Текстуры взяты из
        самих фотографий. Гид использует локальный Qwen3-4B и поиск E5 по
        фрагментам документов. Историк, архивист и демограф — три режима одной
        модели.
      </p>
      <p>
        Во время показа Qwen составляет рассказ из проверенных фраз каждой
        главы. Голос синтезирует локальная модель{" "}
        <a
          href="https://github.com/snakers4/silero-models"
          target="_blank"
          rel="noreferrer"
        >
          Silero TTS
        </a>{" "}
        (Айдар). Если генерация запаздывает, звучит заранее записанная версия.
      </p>
      <p>
        Цифры и ссылки в списке исторических материалов приведены по рабочему
        документу. Пункты 3 и 4 пока не содержат полных библиографических
        данных.
      </p>
      <h3>Источники</h3>
      <details>
        <summary>Фотографии и документы</summary>
        <a
          href="https://e-history.kz/ru/news/show/50001937"
          target="_blank"
          rel="noreferrer"
        >
          «Возвращение» · Д. Багаев, ПКМ 651 ↗
        </a>
        {Object.entries(sources).map(([id, url]) => (
          <p key={id}>
            <a href={url} target="_blank" rel="noreferrer">
              {photos[id][0]} ↗
            </a>{" "}
            {photos[id][2]}
          </p>
        ))}
        {documents.map((doc) => (
          <p key={doc.title}>
            {doc.title} · {doc.citation}
          </p>
        ))}
      </details>
      <details>
        <summary>Материалы по местам</summary>
        {places.map((item, i) => (
          <p key={i}>
            <a href={"#point" + i}>{item.label} ↗</a> {item.src}
          </p>
        ))}
      </details>
      <h4>Картография и ландшафт</h4>
      <p>
        Цвет объединяет близкие события одной темы. Насыщенность не указывает на
        число жертв. На гравюре формы суши и природные зоны служат современными
        ориентирами. На карте сохранён исторический контур Арала конца 1950-х
        годов. Положение отдельных берегов в 1930-е могло отличаться. Озеро
        Зайсан показано по современному контуру вместе с Бухтарминским
        водохранилищем. За пределами региона использована обзорная карта World
        Atlas и Natural Earth. Масштабная линейка рассчитана для широты центра
        экрана.
      </p>
      <p>
        <a
          href="https://www.naturalearthdata.com/downloads/10m-physical-vectors/"
          target="_blank"
          rel="noreferrer"
        >
          Natural Earth · гидрография 1:10 000 000
        </a>
        <a
          href="https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/"
          target="_blank"
          rel="noreferrer"
        >
          Границы стран
        </a>
        <a
          href="https://ecoregions.appspot.com/"
          target="_blank"
          rel="noreferrer"
        >
          RESOLVE · Ecoregions 2017
        </a>
        <a
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>
        Природные зоны обобщены и перекрашены по данным Dinerstein и др., 2017.
      </p>
      <p>
        <a
          href="https://registry.opendata.aws/terrain-tiles/"
          target="_blank"
          rel="noreferrer"
        >
          Mapzen · Terrain Tiles
        </a>
        Высотная модель GMTED2010 и SRTM предоставлена Геологической службой
        США. ETOPO1 — NOAA. Данные Европы включают EU-DEM, Copernicus.
      </p>
      <h4>Исторические материалы</h4>
      {archive.p.slice(91).map((s, i) =>
        i >= 7 ? (
          <a
            key={i}
            href={s.match(/https?:\/\/\S+/)?.[0]}
            target="_blank"
            rel="noreferrer"
          >
            {i === 7 ? "Портал истории Казахстана" : "Архив Президента РК"} ↗
          </a>
        ) : (
          <p key={i}>{s}</p>
        ),
      )}
    </>
  );
}
export function Sheet({ page, point, close, share }) {
  const dialog = useRef(null);
  useEffect(() => {
    const el = dialog.current;
    if (point >= 0) el.show();
    else el.showModal();
    const listener = (e) => {
      if (
        e.key === "Escape" &&
        point >= 0 &&
        !document.querySelector("#code[open]")
      )
        close();
    };
    window.addEventListener("keydown", listener);
    return () => {
      el.close();
      window.removeEventListener("keydown", listener);
    };
  }, []);
  const photo = page === "60" ? 6 : page === "65" ? 7 : Number(page.slice(5));
  const exhibit = /^(model|photo)\d+$/.test(page) && sculptures[photo];
  return (
    <dialog
      id="sheet"
      className={
        point >= 0
          ? "info"
          : exhibit
            ? "showcase"
            : ["time", "models", "archive"].includes(page)
              ? "library"
              : ""
      }
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close();
        }
      }}
    >
      <button className="close" aria-label="Закрыть" onClick={close}>
        ×
      </button>
      {point >= 0 ? (
        <Point id={point} share={share} />
      ) : /^doc[0-2]$/.test(page) ? (
        <DocumentCard id={+page.slice(3)} />
      ) : page === "migration" ? (
        <Destinations />
      ) : page === "archive" || page === "models" ? (
        <Gallery key={page} models={page === "models"} />
      ) : page === "time" ? (
        <History />
      ) : exhibit ? (
        <Exhibit key={page} id={photo} fromModels={page.startsWith("model")} />
      ) : /^scene[0-4]$/.test(page) ? (
        <Scene id={photo} />
      ) : photos[photo] && /^(photo\d+|60|65)$/.test(page) ? (
        <Photograph id={photo} />
      ) : (
        <About />
      )}
      {point < 0 && (
        <button className="action" onClick={share}>
          QR-код страницы
        </button>
      )}
    </dialog>
  );
}
