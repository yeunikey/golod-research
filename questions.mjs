import places from "./places.json" with { type: "json" };
import fs from "node:fs";
fs.mkdirSync("qa", { recursive: true });
const records = [];
const checks = [
  ...places.map(({ question }, point) => ({ point, q: question })),
  ...[
    "Что произошло в 1926 году?",
    "Когда начался передел земли?",
    "Где хранится снимок барака № 6?",
    "Сколько людей уехало из Казахстана?",
    "Почему начался голод?",
    "Сколько хозяйств выехало из Казахстана в 1930–1931 годах?",
    "Какие источники использовали для 3D-реконструкции?",
    "Сколько было восстаний в 1930 году?",
    "Сколько погибло людей в Каркаралы?",
    "Что такое Ашаршылық?",
  ].map((q) => ({ q })),
];
for (const question of checks) {
  const r = await fetch("http://127.0.0.1:4173/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(question),
  });
  const { answer, sources, model } = await r.json();
  records.push({ ...question, answer, model, count: sources?.length });
  fs.writeFileSync("qa/answers.json", JSON.stringify(records, null, 2));
}
console.log(records.length);
