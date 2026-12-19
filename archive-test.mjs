import assert from "node:assert/strict";
import places from "./places.json" with { type: "json" };
const ask = async (data) => {
  const response = await fetch(
    (process.env.TEST_ORIGIN || "http://127.0.0.1:4173") + "/ask",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: 1, ...data }),
    },
  );
  assert.equal(response.status, 200);
  const { answer, model, sources } = await response.json();
  console.log(data.point ?? data.previous ?? data.q, model, answer);
  assert.ok(sources?.length && answer);
  assert.doesNotMatch(
    answer,
    /документы об этом не указаны|не указаны в предоставленных материалах/i,
  );
  return answer;
};
const q = "Какие документы об этом сохранились?";
const cases = [
  [{ point: 30, q }, /710|барак/i],
  [{ point: 31, q }, /ГАПО|ОГПУ/i],
  [{ point: 29, q }, /фонд|ф\./i],
  [{ q, previous: "Что произошло в Семее?" }, /барак|Семипалатинск/i],
  [{ q, point: 31, documentId: 1 }, /54|77/],
  [{ q: "Кто подписал Письмо пятерых?" }, /Мусрепов/i],
  [{ q: "Сколько человек погибло в Казахстане?", point: 9 }, /1,5|полутора/i],
  [
    { q: "Когда сняли барак снаружи?", photoId: 18 },
    /нет|не (извест|указ|установ|привед)|неизвест|без даты/i,
  ],
  [{ q }, /архив|документальн|письм/i],
];
let failed = 0;
for (const [data, expected] of cases) {
  try {
    assert.match(await ask(data), expected);
  } catch (err) {
    console.error(err.message);
    failed++;
  }
}
if (!process.env.TEST_ORIGIN)
  for (const [point, p] of places.entries()) {
    if (cases.some(([d]) => d.q === q && d.point === point)) continue;
    try {
      await ask({ point, q, previous: p.question });
    } catch (err) {
      console.error(err.message);
      failed++;
    }
  }
assert.equal(failed, 0);
