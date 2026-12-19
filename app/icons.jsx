const paths = {
  stop: "M6 6h12v12H6z",
  listen: "M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14",
  history: "M2 8 12 3l10 5H2Zm3 3v6m4.7-6v6m4.6-6v6m4.7-6v6M3 20h18",
  people:
    "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM6 20a6 6 0 0 1 12 0M5 6a3 3 0 0 0 0 6m14-6a3 3 0 0 1 0 6M1.5 18a4 4 0 0 1 3-4m18 4a4 4 0 0 0-3-4",
  layers: "m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5",
  down: "m6 9 6 6 6-6",
  place:
    "M20 10c0 5.3-8 12-8 12S4 15.3 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  next: "m9 5 7 7-7 7",
  previous: "m15 5-7 7 7 7",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  link: "M5 19 18 6M7 6h11v11",
  archive: "M3 4h18v5H3zM5 9v11h14V9m-10 4h6",
  chat: "M6 18H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-8l-5 4zM7 9h10M7 13h6",
  date: "M7 3v4m10-4v4M3 10h18M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Z",
  qr: "M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h4m-6 4h2m4 0h.01M21 13h.01",
  cube: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10",
};
export function Icon({ name, size = 16 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
