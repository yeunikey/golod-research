import sculptures from "../sculptures.json";
import photos from "../photos.json";
import places from "../places.json";
import { Icon } from "./icons";

// Numbers refer to the original catalogue. A thematic pairing is not a
// geolocation: the captions below distinguish context from dated evidence.
const byYear = [[0], [0], [9, 8], [7], [0, 7], [11, 1], [1, 2], [4, 2], [3, 2]];
const byPlace = {
  0: [1, 4],
  1: [2, 4],
  2: [2, 1],
  3: [2, 0],
  4: [1, 2],
  5: [2, 1],
  6: [1, 2],
  7: [4, 1],
  8: [0, 2],
  28: [7, 0],
  29: [8, 7],
  30: [3, 2],
  31: [4, 2],
};
const captions = {
  8: ["Кумыс для гостей", "Архив РАН · 1927"],
  11: ["Турксиб", "Снимок эпохи · 1930"],
  9: ["Тазы", "Архив РАН · 1927"],
  0: ["Перепись скота", "Казахстан · 1920–1930"],
  1: ["В поисках еды", "Снимок эпохи · с. 60"],
  2: ["Голод в степи", "Снимок эпохи · с. 60"],
  3: ["Барак № 6", "Семей · 8 марта 1933"],
  4: ["Возвращение", "Д. Багаев · 1932"],
  7: ["Портреты", "Интеллигенция · с. 65"],
};

export function ArchivePrints({ year, point, remember }) {
  const ids =
    point >= 0
      ? (byPlace[point] ?? (places[point].k === 1 ? [4, 1] : [0, 7]))
      : byYear[year - 1925];
  return (
    <div
      className="prints"
      role="group"
      aria-label="Архивные материалы к сюжету"
    >
      {ids.map((id, i) => {
        const [name, src, description] = photos[id];
        const [title, subtitle] = captions[id];
        const guarded = id === 3;
        const open = guarded
          ? "Открыть фото с тяжёлой сценой"
          : "Открыть фотографию";
        return (
          <div
            className="print"
            data-photo={id}
            key={id}
            style={{ "--order": i }}
          >
            <a
              className="paper"
              href={"#photo" + id}
              onClick={remember}
              title={description}
              aria-label={open + " · " + name + ". " + description}
            >
              {guarded ? (
                <span className="negative">
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <path d="M3 3l18 18M9 5.5Q10 5 12 5q6 0 10 7-1 2-3 4M6 7q-2 1-4 5 4 7 10 7 3 0 5-2M9.8 9.8a3 3 0 0 0 4.4 4.4" />
                  </svg>
                  Тяжёлая сцена
                </span>
              ) : (
                <img src={src} alt="" draggable="false" />
              )}
              <span className="print-title">{title}</span>
              <small>{subtitle}</small>
            </a>
            {!guarded && (sculptures[id] || id < 5) && (
              <a
                className="print-model"
                href={(sculptures[id] ? "#model" : "#scene") + id}
                onClick={remember}
                aria-label={"Открыть в 3D · " + name}
              >
                <Icon name="cube" size={13} />
                {sculptures[id] ? "3D" : "Рельеф"}
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}
