import { useEffect, useRef, useState } from "react";
import score from "../narration.json";

const recorded = (year) => ({
  ...score[year],
  url: "/narration/" + year + ".mp3",
});
const lead = score.lead * 1000;

// Keep every word in its final line from the start, so wrapping a sentence
// never moves the words already being read. Both layouts share the same clock.
function subtitles(take, wide, small) {
  const words = take.text.replaceAll(" —", "\u00a0—").split(" ");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phrases = [];
  const nodes = words.map((text, i) => {
    if (!i || /[.?!]$/.test(words[i - 1])) {
      const line = document.createElement("div");
      phrases.push({ line, start: take.starts[i] });
    }
    const span = document.createElement("span");
    span.textContent = text;
    const copy = span.cloneNode(true);
    const line = phrases.at(-1).line;
    if (line.childNodes.length) line.append(" ");
    line.append(span);
    return { span, copy };
  });
  wide.replaceChildren(...phrases.map((p) => p.line));
  small.replaceChildren(
    ...nodes.flatMap(({ copy }, i) => (i ? [" ", copy] : [copy])),
  );
  const ramp = (delta) =>
    reduced ? Number(delta >= 0) : Math.min(1, Math.max(0, (delta + 90) / 155));
  let previous = -1;
  return (ms) => {
    const current = take.starts.findLastIndex((at) => at <= ms);
    if (current !== previous) {
      for (const i of [previous, current]) {
        if (i < 0) continue;
        const { span, copy } = nodes[i];
        span.className = copy.className = i === current ? "reading" : "";
      }
      previous = current;
    }
    for (const [i, { line, start }] of phrases.entries()) {
      const alpha =
        ramp(ms - start) * (1 - ramp(ms - (phrases[i + 1]?.start ?? Infinity)));
      line.style.opacity = alpha;
    }
    for (let i = 0; i < nodes.length; i++) {
      const t = ramp(ms - take.starts[i]);
      const { span, copy } = nodes[i];
      const opacity = String(1 - (1 - t) ** 2);
      if (span.style.opacity === opacity) continue;
      span.style.opacity = copy.style.opacity = opacity;
      if (!reduced)
        span.style.transform = copy.style.transform =
          t === 1 ? "" : "translateY(" + (1 - t) ** 2 * 5 + "px)";
    }
  };
}

// Only chapter IDs cross the network. A slow response must never interrupt a
// sentence or start talking over a different chapter.
function prepare(queue, year) {
  if (!score[year] || queue.has(year) || window.__ATLAS_FILM__) return;
  const job = {};
  queue.set(year, job);
  fetch("/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ q: "Рассказ гида", narrate: year }),
    signal: AbortSignal.timeout(12000),
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((take) => {
      if (take?.year !== year || !take.audio || !take.levels || !take.starts)
        return;
      job.take = { ...take, url: "data:audio/mpeg;base64," + take.audio };
    })
    .catch(() => {}); // Static mirrors and offline presentations use the recorded tour.
}

export function useNarration({ year, playing, speed, advance, setPlaying }) {
  const player = useRef(null);
  const queue = useRef(new Map());
  const clock = useRef({ year: 0 });
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [replay, setReplay] = useState(0);
  const [ended, setEnded] = useState(false);
  const progress = useRef(null);
  const captions = useRef(null);
  const inline = useRef(null);

  // Use the same media element for the entire tour. Unlock it during the
  // initiating click on mobile browsers, before the first camera move.
  useEffect(() => {
    const warm = (event) => {
      if (window.__ATLAS_FILM__ || (playing && !blocked)) return;
      const launch = event.target.closest('a[href="#watch"]');
      if (!launch && !event.target.closest(".play, .voice")) return;
      const start = launch || !year || ended ? 1925 : year;
      prepare(queue.current, start);
      if (
        event.type !== "click" ||
        (player.current.dataset.unlocked && !blocked)
      )
        return;
      const audio = player.current;
      // One silent PCM sample. No clip is played twice when a link opens #watch.
      audio.src =
        "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==";
      audio
        .play()
        .then(() => {
          audio.dataset.unlocked = "true";
        })
        .catch(() => {});
    };
    const events = ["pointerover", "focusin", "click"];
    events.forEach((type) => document.addEventListener(type, warm, true));
    return () =>
      events.forEach((type) => document.removeEventListener(type, warm, true));
  }, [playing, year, ended, blocked]);

  useEffect(() => {
    setEnded(false);
    clock.current = { year, elapsed: 0 };
    if (!year) queue.current.clear();
  }, [year, replay]);

  useEffect(() => {
    if (!playing || !year) return;
    const clip = clock.current;
    const audio = player.current;
    const film = !!window.__ATLAS_FILM__;
    const duration = score.duration[year] * 1000;
    const start = performance.now();
    const position = () => clip.elapsed + (performance.now() - start) * speed;
    let stopped = false;
    let frame, canvas, showText;
    const job = queue.current.get(year);
    if (!film) {
      prepare(queue.current, year + 1);
      // Preload the local take while waiting for the live one.
      if (!clip.take) audio.src = job?.take?.url || recorded(year).url;
      audio.playbackRate = speed;
    }
    const speak = () => {
      clip.take ??= job?.take || recorded(year);
      showText = subtitles(clip.take, captions.current, inline.current);
      showText(Math.max(0, position() - lead));
      if (film) return;
      const take = clip.take;
      const at = Math.max(0, (position() - lead) / 1000);
      if (at >= take.seconds) return;
      audio.dataset.year = String(year);
      audio.dataset.source = take.audio ? "qwen" : "recording";
      audio.dataset.text = take.text;
      if (audio.getAttribute("src") !== take.url) audio.src = take.url;
      audio.currentTime = at;
      audio.playbackRate = speed;
      audio
        .play()
        .then(() => {
          if (!stopped) setBlocked(false);
        })
        .catch((error) => {
          if (stopped || error.name === "AbortError") return;
          if (error.name !== "NotAllowedError" && take.audio) {
            clip.take = recorded(year);
            speak();
          } else setBlocked(true);
        });
    };
    const cue = setTimeout(speak, Math.max(0, (lead - clip.elapsed) / speed));
    const tick = () => {
      const now = position();
      if (progress.current)
        progress.current.style.scale = Math.min(1, now / duration) + " 1";
      canvas ??= document.querySelector("#guide canvas");
      showText?.(film || audio.paused ? now - lead : audio.currentTime * 1000);
      const seconds = film
        ? (now - lead) / 1000
        : audio.paused || audio.muted
          ? -1
          : audio.currentTime;
      if (canvas)
        canvas.dataset.mouth =
          clip.take?.levels[Math.floor(seconds * 25)] || "0";
      frame = requestAnimationFrame(tick);
    };
    tick();
    const timer = setTimeout(
      () => {
        if (year === 1933) {
          setEnded(true);
          setPlaying(false);
          queue.current.clear();
        } else advance(year + 1);
      },
      (duration - clip.elapsed) / speed,
    );
    return () => {
      clip.elapsed = Math.min(duration, position());
      stopped = true;
      clearTimeout(timer);
      clearTimeout(cue);
      cancelAnimationFrame(frame);
      audio.pause();
      if (canvas) canvas.dataset.mouth = "0";
    };
  }, [playing, year, speed, replay]);

  function sound() {
    const audio = player.current;
    if (!playing || blocked) {
      setMuted(false);
      audio.muted = false;
      if (blocked) {
        // A direct QR visit can be subject to autoplay restrictions.
        // Replay this chapter in full with the first user gesture.
        setBlocked(false);
      }
      if (blocked || ended) setReplay((i) => i + 1);
      setPlaying(true);
    } else {
      audio.muted = !muted;
      setMuted(!muted);
    }
  }
  return { player, progress, captions, inline, sound, muted, blocked, ended };
}

export function SoundButton({ narrator, playing }) {
  const { muted, blocked, sound } = narrator;
  const off = muted || blocked;
  const label = !playing
    ? "Слушать с этого года"
    : off
      ? "Включить звук"
      : "Выключить звук";
  return (
    <button
      className={"voice" + (blocked ? " blocked" : "")}
      onClick={sound}
      aria-label={label}
      title={label}
    >
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 9H7L12 5V19L7 15H3Z" />
        {off && playing ? (
          <path d="m16 10 5 5m0-5-5 5" />
        ) : (
          <path d="M16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13" />
        )}
      </svg>
      {blocked && "Слушать"}
    </button>
  );
}
