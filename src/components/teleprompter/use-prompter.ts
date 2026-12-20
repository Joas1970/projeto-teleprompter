import { useEffect, useLayoutEffect, useRef, useState } from "react";

type EngineArgs = {
  distance: number;
  linePx: number;
  anchor: number;
  words: number;
  wpm: number;
  playing: boolean;
  onEnded: () => void;
};

export function usePrompterEngine({ distance, linePx, anchor, words, wpm, playing, onEnded }: EngineArgs) {
  const trackRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const playingRef = useRef(false);
  const distanceRef = useRef(distance);
  const lineRef = useRef(linePx);
  const anchorRef = useRef(anchor);
  const wordsRef = useRef(words);
  const wpmRef = useRef(wpm);
  const onEndedRef = useRef(onEnded);
  const previousTravelRef = useRef(Math.max(1, distance - linePx));
  const pendingAnchorRef = useRef<{ index: number; ratio: number; at: number } | null>(null);
  const lastPublish = useRef("");
  const [elapsed, setElapsed] = useState(0);
  const [atEnd, setAtEnd] = useState(false);

  distanceRef.current = distance;
  lineRef.current = linePx;
  anchorRef.current = anchor;
  wordsRef.current = words;
  wpmRef.current = wpm;
  onEndedRef.current = onEnded;

  const travel = () => Math.max(1, distanceRef.current - lineRef.current);

  const captureAnchor = () => {
    const article = trackRef.current?.querySelector<HTMLElement>(".prompter-script");
    if (!article) return;
    const blocks = Array.from(article.children) as HTMLElement[];
    if (blocks.length === 0) return;
    const guideY = window.innerHeight * (anchorRef.current / 100);
    let nearest = { index: 0, ratio: 0, distance: Number.POSITIVE_INFINITY };
    blocks.forEach((block, index) => {
      const rect = block.getBoundingClientRect();
      const distance = Math.abs(guideY - (rect.top + rect.height / 2));
      if (distance < nearest.distance || (distance === nearest.distance && index > nearest.index)) {
        const ratio = rect.height > 0 ? Math.max(0, Math.min(1, (guideY - rect.top) / rect.height)) : 0;
        nearest = { index, ratio, distance };
      }
    });
    pendingAnchorRef.current = { index: nearest.index, ratio: nearest.ratio, at: performance.now() };
  };

  const paint = () => {
    const max = travel();
    const offset = Math.max(0, Math.min(max, offsetRef.current));
    offsetRef.current = offset;
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(0, ${-offset}px, 0)`;
    }
    if (progressRef.current) {
      progressRef.current.style.transform = `scaleX(${max ? offset / max : 0})`;
    }
  };

  const publish = () => {
    const max = travel();
    const wordsNow = Math.max(wordsRef.current, 1);
    const total = (wordsNow / Math.max(wpmRef.current, 1)) * 60;
    const ratio = offsetRef.current / max;
    const nextElapsed = Math.round(ratio * total);
    const nextEnd = offsetRef.current >= max - 0.5;
    const signature = `${nextElapsed}|${nextEnd}`;
    if (signature === lastPublish.current) return;
    lastPublish.current = signature;
    setElapsed(nextElapsed);
    setAtEnd(nextEnd);
  };

  useLayoutEffect(() => {
    const nextTravel = Math.max(1, distance - linePx);
    const previousTravel = previousTravelRef.current;
    const travelChanged = Math.abs(nextTravel - previousTravel) >= 0.01;
    const savedAnchor = pendingAnchorRef.current;
    const pendingAnchor = savedAnchor && performance.now() - savedAnchor.at < 2_000 ? savedAnchor : null;
    previousTravelRef.current = nextTravel;

    if (pendingAnchor) {
      const article = trackRef.current?.querySelector<HTMLElement>(".prompter-script");
      const blocks = article ? (Array.from(article.children) as HTMLElement[]) : [];
      const block = blocks[Math.min(pendingAnchor.index, Math.max(0, blocks.length - 1))];
      if (block) {
        const rect = block.getBoundingClientRect();
        const pointY = rect.top + rect.height * pendingAnchor.ratio;
        const guideY = window.innerHeight * (anchor / 100);
        offsetRef.current = Math.max(0, Math.min(nextTravel, offsetRef.current + pointY - guideY));
      } else if (travelChanged) {
        const progress = Math.max(0, Math.min(1, offsetRef.current / previousTravel));
        offsetRef.current = progress * nextTravel;
      }
    } else if (travelChanged) {
      // A viewport reflow has no pre-change event. Keep its fractional progress.
      const progress = Math.max(0, Math.min(1, offsetRef.current / previousTravel));
      offsetRef.current = progress * nextTravel;
    }
    if (!pendingAnchor) pendingAnchorRef.current = null;
    offsetRef.current = Math.max(0, Math.min(nextTravel, offsetRef.current));
    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(0, ${-offsetRef.current}px, 0)`;
    }
    if (progressRef.current) {
      progressRef.current.style.transform = `scaleX(${offsetRef.current / nextTravel})`;
    }
  }, [distance, linePx, anchor]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const frame = (now: number) => {
      if (!alive) return;
      const dt = Math.min(50, now - last);
      last = now;
      const max = travel();
      const wordsNow = Math.max(wordsRef.current, 1);
      const wpmNow = Math.max(wpmRef.current, 1);
      const pxPerMs = max / ((wordsNow / wpmNow) * 60000);
      if (playingRef.current) {
        offsetRef.current += pxPerMs * dt;
        if (offsetRef.current >= max) {
          offsetRef.current = max;
          playingRef.current = false;
          onEndedRef.current();
          publish();
        }
      }
      paint();
      acc += dt;
      if (acc >= 250) {
        acc = 0;
        publish();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
    // The frame reads current values from refs; these callbacks stay stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const nudge = (seconds: number) => {
    const max = travel();
    const wordsNow = Math.max(wordsRef.current, 1);
    const wpmNow = Math.max(wpmRef.current, 1);
    const pxPerMs = max / ((wordsNow / wpmNow) * 60000);
    offsetRef.current = Math.max(0, Math.min(max, offsetRef.current + pxPerMs * seconds * 1000));
    paint();
    publish();
  };

  const restart = () => {
    offsetRef.current = 0;
    paint();
    publish();
  };

  const atStart = () => offsetRef.current <= 0.5;
  const ended = () => offsetRef.current >= travel() - 0.5;

  return { trackRef, progressRef, elapsed, atEnd, nudge, restart, atStart, ended, captureAnchor };
}
