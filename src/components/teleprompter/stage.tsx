import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from "react";
import {
  FlipHorizontal2,
  FlipVertical2,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { ScriptText } from "@/components/teleprompter/script-text";
import { usePrompterEngine } from "@/components/teleprompter/use-prompter";
import type { RemoteAction } from "@/lib/teleprompter/display-channel";
import { cn } from "@/lib/cn";
import { clamp, countWords, durationSeconds, formatClock } from "@/lib/teleprompter/text";
import type { Settings, ShortcutAction } from "@/lib/teleprompter/types";

type StageProps = {
  title: string;
  body: string;
  settings: Settings;
  onSettings: (partial: Partial<Settings>) => void;
  remoteAction?: RemoteAction | null;
  captureAnchorRef?: MutableRefObject<(() => void) | null>;
  onClose: () => void;
};

export function Stage({ title, body, settings, onSettings, remoteAction, captureAnchorRef, onClose }: StageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [chrome, setChrome] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const chromeRef = useRef(true);
  const hideTimer = useRef<number | null>(null);
  const countTimer = useRef<number | null>(null);
  const playingState = useRef(false);
  const words = countWords(body);
  const linePx = settings.fontSize * settings.lineHeight;
  const total = durationSeconds(words, settings.wpm);

  playingState.current = playing;

  const engine = usePrompterEngine({
    distance,
    linePx,
    anchor: settings.anchor,
    words,
    wpm: settings.wpm,
    playing,
    onEnded: () => setPlaying(false),
  });
  useLayoutEffect(() => {
    if (!captureAnchorRef) return;
    captureAnchorRef.current = engine.captureAnchor;
  });

  function setStageSettings(partial: Partial<Settings>) {
    if ("fontSize" in partial || "lineHeight" in partial || "columnCh" in partial || "anchor" in partial) {
      engine.captureAnchor();
    }
    onSettings(partial);
  }

  useEffect(() => {
    const element = articleRef.current;
    if (!element) return;
    const measure = () => setDistance(Math.max(1, element.offsetHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [body, settings.fontSize, settings.lineHeight, settings.columnCh]);

  useEffect(() => {
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    rootRef.current?.focus();
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("fullscreenchange", onFullscreen);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  function clearHide() {
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }

  function scheduleHide() {
    clearHide();
    if (!playingState.current) return;
    hideTimer.current = window.setTimeout(() => {
      chromeRef.current = false;
      setChrome(false);
    }, 2600);
  }

  function reveal() {
    if (!chromeRef.current) {
      chromeRef.current = true;
      setChrome(true);
    }
    scheduleHide();
  }

  useEffect(() => {
    if (!playing) {
      chromeRef.current = true;
      setChrome(true);
      clearHide();
      return;
    }
    scheduleHide();
    return clearHide;
    // scheduleHide reads the latest playing flag through a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  function clearCount() {
    if (countTimer.current !== null) {
      window.clearInterval(countTimer.current);
      countTimer.current = null;
    }
  }

  useEffect(() => clearCount, []);

  function beginCountdown() {
    clearCount();
    setCount(3);
    let next = 3;
    countTimer.current = window.setInterval(() => {
      next -= 1;
      if (next <= 0) {
        clearCount();
        setCount(null);
        setPlaying(true);
      } else {
        setCount(next);
      }
    }, 1000);
  }

  function skipCountdown() {
    clearCount();
    setCount(null);
    setPlaying(true);
  }

  function primary() {
    if (count !== null) {
      skipCountdown();
      return;
    }
    if (playing) {
      setPlaying(false);
      return;
    }
    if (engine.ended()) engine.restart();
    if (engine.atStart()) beginCountdown();
    else setPlaying(true);
  }

  async function close() {
    clearCount();
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* The preview frame may refuse fullscreen. */
      }
    }
    onClose();
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen();
    } catch {
      /* Fullscreen is optional. The stage already fills the window. */
    }
  }

  const api = useRef({
    close,
    primary,
    nudge: engine.nudge,
    restart: engine.restart,
    bumpWpm: (delta: number) => setStageSettings({ wpm: clamp(settings.wpm + delta, 80, 220) }),
    bumpFont: (delta: number) => setStageSettings({ fontSize: clamp(settings.fontSize + delta, 32, 120) }),
    mirrorX: () => setStageSettings({ mirrorX: !settings.mirrorX }),
    mirrorY: () => setStageSettings({ mirrorY: !settings.mirrorY }),
    fullscreen: toggleFullscreen,
    shortcut: (action: ShortcutAction) => settings.shortcuts[action],
  });
  api.current = {
    close,
    primary,
    nudge: engine.nudge,
    restart: engine.restart,
    bumpWpm: (delta: number) => setStageSettings({ wpm: clamp(settings.wpm + delta, 80, 220) }),
    bumpFont: (delta: number) => setStageSettings({ fontSize: clamp(settings.fontSize + delta, 32, 120) }),
    mirrorX: () => setStageSettings({ mirrorX: !settings.mirrorX }),
    mirrorY: () => setStageSettings({ mirrorY: !settings.mirrorY }),
    fullscreen: toggleFullscreen,
    shortcut: (action: ShortcutAction) => settings.shortcuts[action],
  };

  const remoteActionId = remoteAction?.id;
  const remoteActionType = remoteAction?.action;
  useEffect(() => {
    if (!remoteActionType) return;
    switch (remoteActionType) {
      case "primary":
        api.current.primary();
        break;
      case "restart":
        api.current.restart();
        break;
      case "back":
        api.current.nudge(-4);
        break;
      case "forward":
        api.current.nudge(4);
        break;
      case "slower":
        api.current.bumpWpm(-5);
        break;
      case "faster":
        api.current.bumpWpm(5);
        break;
    }
  }, [remoteActionId, remoteActionType]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const actions = api.current;
      const matches = (action: ShortcutAction) => event.code === actions.shortcut(action);
      if (matches("close")) {
        event.preventDefault();
        void actions.close();
        return;
      }
      if (matches("toggle")) {
        event.preventDefault();
        if (event.repeat) return;
        actions.primary();
        return;
      }
      if (matches("faster")) {
        event.preventDefault();
        actions.bumpWpm(5);
        return;
      }
      if (matches("slower")) {
        event.preventDefault();
        actions.bumpWpm(-5);
        return;
      }
      if (matches("back")) {
        event.preventDefault();
        actions.nudge(-4);
        return;
      }
      if (matches("forward")) {
        event.preventDefault();
        actions.nudge(4);
        return;
      }
      if (matches("mirrorX") && !event.repeat) {
        event.preventDefault();
        actions.mirrorX();
        return;
      }
      if (matches("mirrorY") && !event.repeat) {
        event.preventDefault();
        actions.mirrorY();
        return;
      }
      if (matches("fullscreen") && !event.repeat) {
        event.preventDefault();
        void actions.fullscreen();
        return;
      }
      if (matches("restart") && !event.repeat) {
        event.preventDefault();
        actions.restart();
        return;
      }
      if (matches("fontUp")) {
        event.preventDefault();
        actions.bumpFont(2);
        return;
      }
      if (matches("fontDown")) {
        event.preventDefault();
        actions.bumpFont(-2);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const quiet = playing && !chrome;
  const stageStyle = {
    "--anchor": String(settings.anchor),
    "--script-size": `${settings.fontSize}px`,
    "--script-leading": String(settings.lineHeight),
    "--cols": String(settings.columnCh),
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={title.trim() ? `Apresentação: ${title}` : "Apresentação"}
      tabIndex={-1}
      className={cn(
        "prompter-stage fixed inset-0 z-50 bg-stage text-ink outline-none",
        quiet && "prompter-quiet",
      )}
      style={stageStyle}
      onPointerMove={reveal}
      onPointerDown={reveal}
    >
      <div
        ref={engine.progressRef}
        className="absolute top-0 right-0 left-0 z-30 h-0.5 origin-left scale-x-0 bg-ink"
      />
      <p className="sr-only" aria-live="polite">
        {count !== null ? `Contagem ${count}` : playing ? "Rolando" : engine.atEnd ? "Fim do roteiro" : "Pausado"}
      </p>

      <div
        className="absolute inset-0"
        style={{
          transform: `scaleX(${settings.mirrorX ? -1 : 1}) scaleY(${settings.mirrorY ? -1 : 1})`,
        }}
      >
        <div className="prompter-mask">
          <div ref={engine.trackRef}>
            <div className="prompter-pad-top" />
            <div
              ref={articleRef}
              className="prompter-script text-ink"
              style={{ fontSize: settings.fontSize, lineHeight: settings.lineHeight }}
            >
              <ScriptText body={body} />
            </div>
          </div>
        </div>
        <div className="prompter-guide" aria-hidden>
          <div className="prompter-column relative mx-auto" style={{ fontSize: settings.fontSize }}>
            <span className="absolute top-1/2 right-full mr-2 h-0.5 w-4 -translate-y-1/2 bg-ink" />
          </div>
        </div>
        {count !== null ? (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
            <span key={count} className="prompter-count">
              {count}
            </span>
          </div>
        ) : null}
      </div>

      <div className="prompter-dock absolute inset-x-0 bottom-0 z-40" data-hidden={chrome ? "false" : "true"}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-elevated p-3">
          <IconButton label="Voltar ao início" onClick={() => engine.restart()}>
            <RotateCcw className="size-4" />
          </IconButton>
          <IconButton label="Voltar 4 segundos" onClick={() => engine.nudge(-4)}>
            <SkipBack className="size-4" />
          </IconButton>
          <button
            type="button"
            onClick={primary}
            className="press focus-ring inline-flex h-11 items-center gap-2 rounded-md bg-ink px-4 text-sm font-medium text-canvas"
          >
            {playing || count !== null ? <Pause className="size-4" /> : <Play className="size-4" />}
            {count !== null ? "Começar" : playing ? "Pausar" : "Iniciar"}
          </button>
          <IconButton label="Avançar 4 segundos" onClick={() => engine.nudge(4)}>
            <SkipForward className="size-4" />
          </IconButton>
          <Stepper
            value={`${settings.wpm}`}
            downLabel="Diminuir velocidade"
            upLabel="Aumentar velocidade"
            onDown={() => setStageSettings({ wpm: clamp(settings.wpm - 5, 80, 220) })}
            onUp={() => setStageSettings({ wpm: clamp(settings.wpm + 5, 80, 220) })}
          />
          <Stepper
            value={`${settings.fontSize}`}
            downLabel="Diminuir a letra"
            upLabel="Aumentar a letra"
            onDown={() => setStageSettings({ fontSize: clamp(settings.fontSize - 2, 32, 120) })}
            onUp={() => setStageSettings({ fontSize: clamp(settings.fontSize + 2, 32, 120) })}
          />
          <IconButton
            label="Espelhar na horizontal"
            pressed={settings.mirrorX}
            onClick={() => setStageSettings({ mirrorX: !settings.mirrorX })}
          >
            <FlipHorizontal2 className="size-4" />
          </IconButton>
          <IconButton
            label="Espelhar na vertical"
            pressed={settings.mirrorY}
            onClick={() => setStageSettings({ mirrorY: !settings.mirrorY })}
          >
            <FlipVertical2 className="size-4" />
          </IconButton>
          <span className="min-w-28 px-2 text-center text-sm text-muted tabular-nums">
            {engine.atEnd && !playing ? "Fim do roteiro" : `${formatClock(engine.elapsed)} / ${formatClock(total)}`}
          </span>
          <IconButton label={fullscreen ? "Sair da tela cheia" : "Tela cheia"} onClick={() => void toggleFullscreen()}>
            {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </IconButton>
          <IconButton label="Fechar" onClick={() => void close()}>
            <X className="size-4" />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

function IconButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "press focus-ring grid size-11 place-items-center rounded-md border border-line",
        pressed ? "bg-ink text-canvas" : "bg-surface text-ink",
      )}
    >
      {children}
    </button>
  );
}

function Stepper({
  value,
  downLabel,
  upLabel,
  onDown,
  onUp,
}: {
  value: string;
  downLabel: string;
  upLabel: string;
  onDown: () => void;
  onUp: () => void;
}) {
  return (
    <div className="flex h-11 items-center overflow-hidden rounded-md border border-line bg-surface">
      <button
        type="button"
        aria-label={downLabel}
        onClick={onDown}
        className="focus-ring press grid size-11 place-items-center text-ink"
      >
        <Minus className="size-4" />
      </button>
      <span className="min-w-10 text-center text-sm tabular-nums">{value}</span>
      <button
        type="button"
        aria-label={upLabel}
        onClick={onUp}
        className="focus-ring press grid size-11 place-items-center text-ink"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}
