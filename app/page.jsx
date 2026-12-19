"use client";
import { useState, useRef, useEffect } from "react";
import {
  mountMap,
  landscapes,
  layers,
  colors,
  visible,
  routeOrder,
} from "../map.mjs";
import places from "../places.json";
import chapters from "../chapters.json";
import { Sheet } from "./content";
import { Guide } from "./guide";
import { Icon } from "./icons";
import { useNarration, SoundButton } from "./narration";
import { ArchivePrints } from "./prints";
import QR from "qrcode";

const pages = [
  ["", "Карта"],
  ["time", "Хронология"],
  ["archive", "Фотоархив"],
  ["model4", "3D-сцены"],
  ["about", "О проекте"],
];
const years = Array.from({ length: 9 }, (_, i) => 1925 + i);
const yearFromHash = (key) =>
  /^year(192[5-9]|193[0-3])$/.test(key) ? Number(key.slice(4)) : 0;
const clean = (s) =>
  s
    .toLowerCase()
    .replaceAll("қ", "к")
    .replaceAll("ғ", "г")
    .replaceAll("ң", "н")
    .replaceAll("і", "и")
    .replaceAll("ө", "о")
    .replaceAll("ұ", "у");
function Timeline({ year, change, playing, togglePlay, speed, setSpeed }) {
  return (
    <footer>
      <button
        className="play"
        aria-label={playing ? "Пауза" : "Воспроизвести годы"}
        onClick={togglePlay}
      >
        {playing ? (
          <svg width="12" height="14" viewBox="0 0 12 14">
            <path d="M0 0H4V14H0ZM8 0H12V14H8Z" fill="currentColor" />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14">
            <path d="M2 0L14 7 2 14Z" fill="currentColor" />
          </svg>
        )}
      </button>
      <button
        className="every"
        data-y="0"
        aria-pressed={!year}
        onClick={() => change(0)}
      >
        Все годы
      </button>
      <div
        className="rail"
        style={{ "--fill": ((year || 1925) - 1925) * 12.5 + "%" }}
      >
        <i className="year-track" aria-hidden="true">
          <i />
        </i>
        <input
          aria-label="Год"
          type="range"
          min={1925}
          max={1933}
          step={1}
          value={year || 1925}
          onChange={(e) => change(Number(e.target.value))}
          onClick={(e) => {
            if (!year) change(+e.target.value);
          }}
        />
        <div>
          {years.map((y) => (
            <button
              data-y={y}
              className={year === y ? "active" : ""}
              key={y}
              onClick={() => change(y)}
            >
              {y}
            </button>
          ))}
        </div>
      </div>
      <button
        className="speed"
        title="Скорость показа"
        onClick={() => setSpeed(speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1)}
      >
        {speed}×
      </button>
    </footer>
  );
}
const household = new Intl.PluralRules("ru");
function RouteNote({ route, replay, playing }) {
  const item = places[route];
  const noun =
    (item &&
      { one: "хозяйство", few: "хозяйства" }[household.select(item.count)]) ||
    "хозяйств";
  return (
    <div className="route-note">
      <a href="#migration" aria-label="Все направления переселения">
        <span key={route} className="route-title">
          <strong>{item?.label ?? "Куда уезжали семьи"}</strong>
          <small>
            {item
              ? [
                  item.modernCountry && "Сегодня — " + item.modernCountry,
                  item.count.toLocaleString("ru-RU") + " " + noun,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "9 направлений в 7 современных странах"}
          </small>
        </span>
        {item && (
          <b>
            {routeOrder.indexOf(route) + 1} / {routeOrder.length}
          </b>
        )}
      </a>
      {!playing && (
        <button
          className="replay-routes"
          aria-label="Повторить показ направлений"
          title="Повторить показ направлений"
          onClick={replay}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" />
          </svg>
        </button>
      )}
    </div>
  );
}
function Chapter({ year, count, playing, narrator, change, routeNote }) {
  const scene = chapters[year - 1925];
  return (
    <div key={year} className="story" aria-live="polite">
      <div className="chapter">
        <div className="dateline">
          <b aria-label={String(year)}>
            {String(year)
              .split("")
              .map((digit, i) => (
                <i key={i} style={{ "--digit": i }}>
                  {digit}
                </i>
              ))}
          </b>
          <span>
            <Icon name="place" size={15} />
            {scene.city}
          </span>
          <SoundButton narrator={narrator} playing={playing} />
        </div>
        <h3>{scene.title}</h3>
        <p>{scene.body}</p>
        {routeNote}
        {count === 0 && <small>События скрыты фильтром слоёв</small>}
        <div className="chapterTools">
          <a
            href={
              year === 1930
                ? "#migration"
                : "#" + (scene.detail || "point" + scene.id)
            }
          >
            {year === 1930 ? "Данные о миграции" : "Подробнее"}{" "}
            <Icon name="arrow" />
          </a>
          {scene.href && (
            <a href={scene.href} target="_blank" rel="noreferrer">
              Источник <Icon name="link" size={13} />
            </a>
          )}
          <span />
          {year > 1925 && (
            <button
              aria-label="Предыдущий год"
              onClick={() => change(year - 1)}
            >
              <Icon name="previous" />
            </button>
          )}
          {year < 1933 && (
            <button aria-label="Следующий год" onClick={() => change(year + 1)}>
              <Icon name="next" />
            </button>
          )}
        </div>
        {playing && <i className="elapsed" ref={narrator.progress} />}
      </div>
    </div>
  );
}
function LandscapeRail({ land, done }) {
  const rail = useRef(null);
  useEffect(() => {
    rail.current
      .querySelector("[aria-current]")
      .scrollIntoView({ block: "nearest", inline: "center" });
  }, [land]);
  return (
    <footer className="land-rail" aria-label="Природные объекты">
      <div ref={rail}>
        {landscapes.map((item) => (
          <a
            key={item.key}
            href={"#" + item.key}
            aria-current={land === item ? "location" : undefined}
          >
            {item.name}
          </a>
        ))}
      </div>
      <button onClick={done}>
        К событиям <span>×</span>
      </button>
    </footer>
  );
}
function QuickCode({ link, open }) {
  const [qr, setQr] = useState(null);
  useEffect(() => {
    let live = true;
    if (link)
      QR.toDataURL(link, {
        margin: 4,
        scale: 8,
        errorCorrectionLevel: "M",
        color: { dark: "#132c33", light: "#ffffff" },
      }).then((src) => {
        if (live) setQr({ src, link });
      });
    return () => {
      live = false;
    };
  }, [link]);
  return (
    <button
      id="share"
      onClick={open}
      title="Увеличить и скачать QR-код"
      aria-label="Увеличить QR-код страницы"
      disabled={!link}
    >
      {qr?.link === link && link && <img src={qr.src} alt="QR-код страницы" />}
    </button>
  );
}
function Share({ link, close }) {
  const ref = useRef(null),
    [png, setPng] = useState("");
  useEffect(() => {
    const e = ref.current;
    e.showModal();
    QR.toDataURL(link, { width: 600, margin: 4 }).then(setPng);
    return () => e.close();
  }, [link]);
  return (
    <dialog id="code" ref={ref} onCancel={close}>
      <button className="close" aria-label="Закрыть" onClick={close}>
        ×
      </button>
      <h2>QR-код страницы</h2>
      {png && <img alt="QR-код" src={png} />}
      <p>{link}</p>
      {link.startsWith("https://")
        ? "Наведите камеру телефона на код."
        : "Откройте с телефона в той же сети."}
      <br />
      <a download="asharshylyk.png" href={png}>
        Скачать PNG
      </a>
    </dialog>
  );
}
export default function Atlas() {
  const [route, setRoute] = useState(-1);
  const [page, setPage] = useState(""),
    [query, setQuery] = useState(""),
    [active, setActive] = useState([0, 1, 3, 4]),
    [year, setYear] = useState(0),
    [fold, setFold] = useState(false),
    [playing, setPlaying] = useState(false),
    [link, setLink] = useState("");
  const returnTo = useRef(""),
    root = useRef(null),
    camera = useRef(null);
  const [speed, setSpeed] = useState(1),
    [explicit, setExplicit] = useState(false);
  const [art, setArt] = useState(true);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    const here = location.origin + "/";
    if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
      setOrigin(here);
      return;
    }
    fetch("/link")
      .then((res) => (res.ok ? res.text() : here))
      .then((address) => setOrigin(address.trim()))
      .catch(() => setOrigin(here));
  }, []);
  const land = landscapes.find((item) => item.key === page);
  const enabled =
    !explicit && year >= 1929 && year <= 1931 ? [...active, 2] : active;
  const compact = playing || fold;

  const point =
    /^point\d+$/.test(page) && places[+page.slice(5)] ? +page.slice(5) : -1;
  const change = (n, auto = false) => {
    returnTo.current = "";
    if (n === 1930 && !auto && innerWidth > 950) setFold(true);
    if (!auto) setPlaying(false);
    setYear(n);
    setPage("");
    window.history.replaceState(
      null,
      "",
      location.pathname + location.search + (n ? "#year" + n : ""),
    );
  };
  const narrator = useNarration({
    year,
    playing,
    speed,
    setPlaying,
    advance: (next) => change(next, true),
  });
  const togglePlay = () => {
    if (!playing && (!year || narrator.ended)) change(1925, true);
    else if (!playing && page) change(year, true);
    if (playing) setFold(innerWidth > 950);
    setPlaying(!playing);
  };
  const close = () => {
    location.hash = returnTo.current || (year ? "year" + year : "");
    returnTo.current = "";
  };
  useEffect(() => {
    const update = (event = {}) => {
      const key = location.hash.slice(1),
        y = yearFromHash(key);
      if (
        /^(model|photo)\d+$/.test(key) &&
        /^#point\d+$/.test(new URL(event.oldURL || location.href).hash)
      )
        returnTo.current = new URL(event.oldURL).hash.slice(1);
      if (!/^(photo|scene|model)\d+$/.test(key)) returnTo.current = "";
      if (key === "watch") {
        setActive([0, 1, 3, 4]);
        setExplicit(false);
        setFold(false);
        setPlaying(true);
        setQuery("");
        setLink("");
        change(1925, true);
        return;
      }
      setPage(y ? "" : key);
      if (y || !key) setYear(y);
      if (y === 1930 && innerWidth > 950) setFold(true);
      if (innerWidth <= 950) setFold(false);
      setPlaying(false);
      setQuery("");
      setLink("");
    };
    update();
    window.addEventListener("hashchange", update);
    camera.current = mountMap(root.current, setRoute);
    return () => {
      window.removeEventListener("hashchange", update);
      camera.current.destroy();
    };
  }, []);
  useEffect(
    () =>
      camera.current.update({
        active: land ? [] : enabled,
        land,
        art,
        year: land ? 0 : year,
        point,
        fold: compact,
        playing,
        speed,
      }),
    [active, year, point, compact, playing, speed, explicit, page, art],
  );
  useEffect(() => {
    const pause = () => {
      if (playing) {
        setFold(innerWidth > 950);
        setPlaying(false);
      }
    };
    const key = (e) => {
      if (e.target.matches("input,textarea,button,a") || page || link) return;
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight" && year < 1933)
        change(year ? year + 1 : 1925);
      else if (e.key === "ArrowLeft" && year > 1925) change(year - 1);
    };
    const surface = root.current.querySelector(".surface");
    surface.addEventListener("pointerdown", pause);
    surface.addEventListener("wheel", pause, { passive: true });
    window.addEventListener("keydown", key);
    return () => {
      surface.removeEventListener("pointerdown", pause);
      surface.removeEventListener("wheel", pause);
      window.removeEventListener("keydown", key);
    };
  }, [year, playing, page, link, narrator.ended]);
  const slug = playing ? "watch" : page || (year ? "year" + year : "");
  const address = origin && origin + (slug ? "#" + slug : "");
  const pausePlayback = () => {
    if (playing) setFold(innerWidth > 950);
    setPlaying(false);
  };
  const share = () => {
    pausePlayback();
    setLink(address);
  };
  const migration =
    !land && active.includes(1) && (!year || year === 1930 || year === 1931);
  const routeNote = migration && !page && (!year || year === 1930) && (
    <RouteNote
      route={route}
      replay={() => camera.current.replay()}
      playing={playing}
    />
  );
  const count = places.filter((_, i) => visible(i, enabled, year)).length;
  return (
    <main
      ref={root}
      className={
        (compact ? "fold " : "") +
        (playing ? "playing " : "") +
        (point >= 0 ? "place-open " : "") +
        (land ? "land-view" : year ? "dated" : "")
      }
    >
      <audio ref={narrator.player} preload="auto" hidden />
      <div className="surface" aria-label="Карта Казахстана">
        <div className="terrain">
          <div className="base">
            <img src="/atlas.svg" alt="" />
            <img className="relief" src="/relief.webp" alt="" />
            <img className="wash" src="/geo/wash.webp" alt="" />
          </div>
          <canvas className="landscape" aria-hidden="true" />
        </div>
        <div className="pins" />
      </div>
      <div className="map-scale" title="Масштаб в центре карты">
        <span />
      </div>
      <div className="zones" aria-hidden="true" />
      <div className="labels" />
      <svg className="flows" aria-hidden="true" />
      {(point >= 0 ||
        (!page &&
          year > 0 &&
          visible(chapters[year - 1925].id, enabled, year))) && (
        <ArchivePrints
          key={"prints-" + (point >= 0 ? page : year)}
          point={point}
          year={year}
          remember={() => {
            returnTo.current = point >= 0 ? page : "year" + year;
          }}
        />
      )}
      <nav>
        {pages.map(([k, v]) => (
          <a
            className={
              page === k ||
              (!k && (point >= 0 || land)) ||
              (k === "archive" && /^(photo|doc|60|65)/.test(page)) ||
              (k === "model4" && /^(scene|model)/.test(page))
                ? "active"
                : ""
            }
            href={"#" + k}
            key={k}
          >
            {v}
          </a>
        ))}
      </nav>
      <QuickCode link={address} open={share} />
      <aside>
        <div className="search">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск мест и событий"
          />
        </div>
        {query && (
          <div className="results">
            {places.map((a, i) =>
              clean(
                a.title + " " + a.label + " " + layers[a.k] + " " + a.date,
              ).includes(clean(query.trim())) ? (
                <a key={i} href={"#point" + i} onClick={() => setQuery("")}>
                  {a.label}
                  <small>
                    {layers[a.k]} · {a.date}
                  </small>
                </a>
              ) : null,
            )}
            {landscapes
              .filter((item) => clean(item.name).includes(clean(query.trim())))
              .map((item) => (
                <a
                  key={item.key}
                  href={"#" + item.key}
                  onClick={() => setQuery("")}
                >
                  {item.name}
                  <small>Ландшафт</small>
                </a>
              ))}
          </div>
        )}
        <h1>Ашаршылық</h1>
        <div className="subtitle">Голод в Казахстане, 1930–1933</div>
        <a className="watch" href="#watch">
          <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M2 0L14 7 2 14Z" fill="currentColor" />
          </svg>
          Хронология с гидом <span>1:23</span>
        </a>
        {!land && (
          <div id="layers">
            {layers.map((name, i) => (
              <label key={i} style={{ "--order": i }}>
                <i style={{ "--c": colors[i] }} />
                {name}
                <input
                  type="checkbox"
                  checked={enabled.includes(i)}
                  onChange={() => {
                    setPlaying(false);
                    setExplicit(true);
                    setActive(
                      enabled.includes(i)
                        ? enabled.filter((n) => n !== i)
                        : [...enabled, i],
                    );
                    if (point >= 0) close();
                  }}
                />
              </label>
            ))}
          </div>
        )}
        {migration && (
          <div className="legend">
            <a href="#migration">
              <b>Куда уезжали в 1930–1931 годах ↗</b>
            </a>
            <div>
              <i />
              Чем толще линия, тем больше хозяйств.
            </div>
            Направления показаны условно.
          </div>
        )}
        <div className="map-kind" role="group" aria-label="Оформление карты">
          <button aria-pressed={art} onClick={() => setArt(true)}>
            <svg
              viewBox="0 0 24 18"
              width="21"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.55"
              aria-hidden="true"
            >
              <path d="M1 16 10 2l5 8 3-4 5 10ZM6 9l3-1 2 2 2-3M15 10l3 6M2 16h20" />
            </svg>
            Гравюра
          </button>
          <button aria-pressed={!art} onClick={() => setArt(false)}>
            <svg
              viewBox="0 0 24 20"
              width="21"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.55"
              aria-hidden="true"
            >
              <path d="M1 7 12 1l11 6-11 6ZM1 11l11 6 11-6" />
            </svg>
            Рельеф
          </button>
        </div>
        {land ? (
          <>
            <button className="land-link" onClick={() => change(year)}>
              ← Вернуться к событиям
            </button>
            <p>
              Горы отмечены по перепадам высот. Рисунки трав, деревьев и дюн
              обозначают природные зоны. Приближайте карту, чтобы увидеть больше
              деталей.
            </p>
            <p>Берег Арала показан по данным конца 1950-х годов.</p>
          </>
        ) : (
          <>
            <a className="land-link" href="#landscape">
              Только ландшафт <span>→</span>
            </a>
            <p>
              Цвет объединяет близкие события одной темы. Насыщенность не
              указывает на число жертв. Арал показан по контуру конца 1950-х.
            </p>
          </>
        )}
        {!year && point < 0 && !land && (
          <a className="plate" href="#model4">
            <img src="/image2.png" alt="Возвращение" />
            <span>
              Возвращение<small>Снимок Д. Багаева в 3D</small>
            </span>
            ›
          </a>
        )}
      </aside>
      <button
        id="toggle"
        aria-label="Слои карты"
        onClick={() => {
          setPlaying(false);
          setFold(playing ? false : !fold);
        }}
      >
        ‹
      </button>
      <div id="zoom">
        {[1, -1, 0].map((n, i) => (
          <button
            key={n}
            onClick={() => {
              setPlaying(false);
              if (!n && land && land.key !== "landscape")
                location.hash = "landscape";
              else camera.current.zoom(n);
            }}
            title={["Приблизить", "Отдалить", "Вся карта"][i]}
          >
            {["+", "−", "⌖"][i]}
          </button>
        ))}
      </div>
      {year > 0 && !page && (
        <Chapter {...{ year, count, playing, narrator, change, routeNote }} />
      )}
      {!year && routeNote}
      {!land && !year && !count && point < 0 && (
        <div className="yearNote">Выберите слои карты</div>
      )}
      {land ? (
        <LandscapeRail land={land} done={() => change(year)} />
      ) : (
        <Timeline {...{ year, change, playing, speed, setSpeed, togglePlay }} />
      )}
      <Guide
        playing={playing}
        year={year}
        captions={narrator.captions}
        onPause={pausePlayback}
        embedded={point >= 0}
      />
      {page && !land && <Sheet key={page} {...{ page, point, close, share }} />}
      {link && <Share link={link} close={() => setLink("")} />}
    </main>
  );
}
