import { useEffect, useMemo, useRef, useState } from "react";
import { CloudDownload, Copy, Download, FileJson, MonitorUp, Play, Plus, SkipBack, SkipForward, Star, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RangeField } from "@/components/teleprompter/range-field";
import { cn } from "@/lib/cn";
import {
  activeScript,
  addScript,
  duplicateActive,
  removeActive,
  selectScript,
  parseLibrary,
  serializeLibrary,
  toggleFavorite,
  withActive,
  withSettings,
} from "@/lib/teleprompter/storage";
import { countWords, durationSeconds, fileSlug, formatDuration } from "@/lib/teleprompter/text";
import { readScriptFile } from "@/lib/teleprompter/import";
import {
  importFromGoogleDrive,
  isGoogleDriveConfigured,
  prepareGoogleDrivePicker,
  withDriveLoading,
} from "@/lib/teleprompter/google-drive";
import { defaultSettings, type Settings, type ShortcutAction, type Store } from "@/lib/teleprompter/types";

type DeskProps = {
  store: Store;
  onChange: (store: Store) => void;
  onPresent: () => void;
  onOpenSecondScreen: () => void;
  secondScreenOpen: boolean;
  secondScreenReady: boolean;
  secondScreenError: boolean;
  onSecondScreenAction: (action: "primary" | "restart" | "back" | "forward" | "slower" | "faster") => void;
  onCloseSecondScreen: () => void;
  saveError: boolean;
};

const shortcutItems: { action: ShortcutAction; label: string }[] = [
  { action: "toggle", label: "Iniciar / pausar" },
  { action: "faster", label: "Acelerar" },
  { action: "slower", label: "Desacelerar" },
  { action: "back", label: "Voltar 4 segundos" },
  { action: "forward", label: "Avançar 4 segundos" },
  { action: "restart", label: "Reiniciar" },
  { action: "fontUp", label: "Aumentar fonte" },
  { action: "fontDown", label: "Diminuir fonte" },
  { action: "mirrorX", label: "Espelhar horizontalmente" },
  { action: "mirrorY", label: "Espelhar verticalmente" },
  { action: "fullscreen", label: "Tela cheia" },
  { action: "close", label: "Fechar apresentação" },
];

function shortcutLabel(code: string): string {
  const known: Record<string, string> = {
    Space: "Espaço",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    Escape: "Esc",
    Equal: "+",
    Minus: "−",
  };
  return known[code] ?? code.replace(/^Key/, "");
}

export function Desk({
  store,
  onChange,
  onPresent,
  onOpenSecondScreen,
  secondScreenOpen,
  secondScreenReady,
  secondScreenError,
  onSecondScreenAction,
  onCloseSecondScreen,
  saveError,
}: DeskProps) {
  const active = activeScript(store);
  const settings = store.settings;
  const words = countWords(active.body);
  const seconds = durationSeconds(words, settings.wpm);
  const fileRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const [armedDelete, setArmedDelete] = useState(false);
  const [search, setSearch] = useState("");
  const [importError, setImportError] = useState("");
  const [driveStatus, setDriveStatus] = useState("");
  const [driveLoading, setDriveLoading] = useState(false);
  const [driveReady, setDriveReady] = useState(false);
  const driveConfigured = isGoogleDriveConfigured();
  const [recordingShortcut, setRecordingShortcut] = useState<ShortcutAction | null>(null);
  const [shortcutError, setShortcutError] = useState("");

  const visibleScripts = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return [...store.scripts]
      .filter((script) => !term || `${script.title}\n${script.body}`.toLocaleLowerCase().includes(term))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt);
  }, [store.scripts, search]);

  useEffect(() => {
    setArmedDelete(false);
  }, [active.id]);

  useEffect(() => {
    if (!driveConfigured) return;
    void prepareGoogleDrivePicker()
      .then(() => setDriveReady(true))
      .catch((error: unknown) => {
        setImportError(error instanceof Error ? error.message : "Não foi possível preparar o Google Drive.");
      });
  }, [driveConfigured]);

  useEffect(() => {
    if (!armedDelete) return;
    const timer = window.setTimeout(() => setArmedDelete(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armedDelete]);

  useEffect(() => {
    if (!recordingShortcut) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      if (event.key === "Escape") {
        setRecordingShortcut(null);
        setShortcutError("");
        return;
      }
      if (event.code.startsWith("Shift") || event.code.startsWith("Control") || event.code.startsWith("Alt") || event.code.startsWith("Meta")) return;
      const conflict = (Object.entries(settings.shortcuts) as [ShortcutAction, string][]).find(
        ([action, code]) => action !== recordingShortcut && code === event.code,
      );
      if (conflict) {
        setShortcutError("Essa tecla já está atribuída a outra ação.");
        return;
      }
      onChange(
        withSettings(store, {
          shortcuts: { ...settings.shortcuts, [recordingShortcut]: event.code },
        }),
      );
      setShortcutError("");
      setRecordingShortcut(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recordingShortcut, settings.shortcuts, store, onChange]);

  function patchSettings(partial: Partial<Settings>) {
    onChange(withSettings(store, partial));
  }

  async function onImport(file: File) {
    setImportError("");
    try {
      const text = await readScriptFile(file);
      const title = file.name.replace(/\.[^.]+$/, "") || "Importado";
      onChange(addScript(store, title, text));
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Não foi possível importar o arquivo.");
    }
  }

  async function importFromDrive() {
    setImportError("");
    setDriveStatus("");
    if (!driveConfigured) {
      setImportError(
        "Google Drive não configurado. Defina VITE_GOOGLE_CLIENT_ID, VITE_GOOGLE_API_KEY e VITE_GOOGLE_APP_ID na configuração local do Vite.",
      );
      return;
    }
    if (!driveReady) {
      await withDriveLoading(setDriveLoading, async () => {
        setDriveStatus("Preparando o Google Drive…");
        try {
          await prepareGoogleDrivePicker();
          setDriveReady(true);
          setDriveStatus("Google Drive pronto. Clique em Importar do Google Drive novamente para selecionar um documento.");
        } catch (error) {
          setDriveStatus("");
          setImportError(error instanceof Error ? error.message : "Não foi possível preparar o Google Drive.");
        }
      });
      return;
    }

    let stage = "google-drive";
    await withDriveLoading(setDriveLoading, async () => {
      setDriveStatus("Conectando ao Google Drive…");
      try {
        const file = await importFromGoogleDrive();
        if (!file) {
          setDriveStatus("Importação do Google Drive cancelada.");
          return;
        }
        stage = "mammoth";
        console.info("[Google Drive] Enviando o DOCX ao importador Mammoth.", {
          mimeType: file.type,
          sizeBytes: file.size,
        });
        const body = await readScriptFile(file);
        console.info("[Google Drive] Importador Mammoth concluiu a extração do texto.");
        stage = "save-script";
        const title = file.name.replace(/\.[^.]+$/, "") || "Importado do Google Drive";
        onChange(addScript(store, title, body));
        setDriveStatus(`“${title}” foi importado do Google Drive.`);
      } catch (error) {
        console.error("[Google Drive] Fluxo de importação interrompido.", {
          stage,
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
        setDriveStatus("");
        setImportError(error instanceof Error ? error.message : "Não foi possível importar do Google Drive.");
      }
    });
  }

  function exportActive() {
    const blob = new Blob([active.body], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileSlug(active.title)}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function exportLibrary() {
    const blob = new Blob([serializeLibrary(store)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "teleprompter-backup.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function restoreLibrary(file: File) {
    setImportError("");
    try {
      const imported = parseLibrary(await file.text());
      const confirmed = window.confirm(
        `Restaurar ${imported.scripts.length} roteiros do backup? A biblioteca atual será substituída.`,
      );
      if (confirmed) onChange(imported);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Não foi possível ler o backup.");
    }
  }

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-canvas text-ink">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-md border border-line bg-surface"
          >
            <span className="h-px w-4 bg-ink" />
          </span>
          <h1 className="truncate text-base font-medium tracking-tight">Teleprompter</h1>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="quiet" size="icon" aria-label="Importar roteiro" onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" />
          </Button>
          <Button
            variant="quiet"
            size="icon"
            aria-label="Importar do Google Drive"
            title="Importar do Google Drive"
            aria-busy={driveLoading}
            disabled={driveLoading}
            onClick={() => void importFromDrive()}
          >
            <CloudDownload className={cn("size-4", driveLoading && "animate-pulse")} />
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onImport(file);
              event.target.value = "";
            }}
          />
          <Button variant="quiet" size="icon" aria-label="Exportar roteiro" onClick={exportActive}>
            <Download className="size-4" />
          </Button>
          <Button variant="quiet" size="icon" aria-label="Exportar biblioteca" onClick={exportLibrary}>
            <FileJson className="size-4" />
          </Button>
          <Button variant="quiet" size="icon" aria-label="Restaurar biblioteca" onClick={() => libraryRef.current?.click()}>
            <Upload className="size-4" />
          </Button>
          <input
            ref={libraryRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void restoreLibrary(file);
              event.target.value = "";
            }}
          />
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
        <nav
          aria-label="Roteiros"
          className="flex min-w-0 gap-2 overflow-x-auto overflow-y-hidden border-b border-line p-3 lg:w-72 lg:shrink-0 lg:flex-col lg:self-stretch lg:overflow-x-hidden lg:overflow-y-auto lg:border-b-0 lg:border-r lg:p-4"
        >
          <Button
            variant="quiet"
            className="shrink-0 lg:w-full"
            onClick={() => onChange(addScript(store, "Novo roteiro", ""))}
          >
            <Plus className="size-4" />
            Novo roteiro
          </Button>
          <input
            type="search"
            aria-label="Buscar roteiros"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar roteiros"
            className="focus-ring h-11 min-w-40 rounded-md border border-line bg-surface px-3 text-sm text-ink placeholder:text-faint lg:w-full"
          />
          {importError ? <p role="alert" className="px-2 text-xs text-muted">{importError}</p> : null}
          {driveStatus ? <p role="status" className="px-2 text-xs text-muted">{driveStatus}</p> : null}
          {visibleScripts.map((script) => {
            const selected = script.id === active.id;
            return (
              <div
                key={script.id}
                className={cn(
                  "flex w-52 shrink-0 items-center gap-1 rounded-md border-l-2 pl-2 lg:w-full",
                  selected ? "border-ink bg-elevated" : "border-transparent hover:bg-surface",
                )}
              >
                <button
                  type="button"
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onChange(selectScript(store, script.id))}
                  className="focus-ring min-w-0 flex-1 px-1 py-2.5 text-left"
                >
                  <span className="block truncate text-sm font-medium">{script.title.trim() || "Sem t\u00edtulo"}</span>
                  <span className="mt-0.5 block text-xs text-faint tabular-nums">{countWords(script.body)} palavras</span>
                </button>
                <Button
                  variant="quiet"
                  size="icon"
                  aria-label={script.favorite ? "Remover dos favoritos: " + script.title : "Adicionar aos favoritos: " + script.title}
                  aria-pressed={script.favorite}
                  onClick={() => onChange(toggleFavorite(store, script.id))}
                >
                  <Star className={cn("size-4", script.favorite && "fill-current")} />
                </Button>
              </div>
            );
          })}
          {visibleScripts.length === 0 ? <p className="px-2 py-3 text-sm text-faint">Nenhum roteiro encontrado.</p> : null}
        </nav>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex items-start gap-2 px-4 pt-4">
            <input
              key={`${active.id}-title`}
              aria-label="Título do roteiro"
              value={active.title}
              placeholder="Título da aula"
              onChange={(event) => onChange(withActive(store, { title: event.target.value }))}
              className="focus-ring min-w-0 flex-1 rounded-md bg-transparent px-2 py-1 text-2xl font-medium tracking-tight text-ink placeholder:text-faint"
            />
            <Button variant="ghost" size="icon" aria-label="Duplicar roteiro" onClick={() => onChange(duplicateActive(store))}>
              <Copy className="size-4" />
            </Button>
            {armedDelete ? (
              <Button variant="quiet" onClick={() => onChange(removeActive(store))}>
                Apagar?
              </Button>
            ) : (
              <Button variant="ghost" size="icon" aria-label="Apagar roteiro" onClick={() => setArmedDelete(true)}>
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>

          <div className="mx-4 mt-3 flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-surface p-4">
            <textarea
              key={active.id}
              value={active.body}
              lang="pt-BR"
              spellCheck
              placeholder="Cole o roteiro da aula."
              onChange={(event) => onChange(withActive(store, { body: event.target.value }))}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && words > 0) {
                  event.preventDefault();
                  onPresent();
                }
              }}
              className="min-h-0 w-full flex-1 resize-none bg-transparent text-lg leading-relaxed text-ink placeholder:text-faint focus:outline-none"
            />
            <p className="pt-3 text-xs leading-relaxed text-faint">
              Uma linha só com colchetes, como [PAUSA], vira uma marca pequena na apresentação.
            </p>
          </div>

          <div className="mt-3 border-t border-line px-3 py-3">
            <div className="flex flex-wrap items-end gap-x-3 gap-y-4">
              <RangeField
                label="Velocidade"
                min={80}
                max={220}
                step={5}
                value={settings.wpm}
                display={`${settings.wpm} ppm`}
                onChange={(wpm) => patchSettings({ wpm })}
              />
              <RangeField
                label="Fonte"
                min={32}
                max={120}
                step={2}
                value={settings.fontSize}
                display={String(settings.fontSize)}
                onChange={(fontSize) => patchSettings({ fontSize })}
              />
              <RangeField
                label="Largura"
                min={12}
                max={42}
                step={1}
                value={settings.columnCh}
                display={`${settings.columnCh}`}
                onChange={(columnCh) => patchSettings({ columnCh })}
              />
              <RangeField
                label="Entrelinha"
                min={1.2}
                max={1.8}
                step={0.05}
                value={settings.lineHeight}
                display={settings.lineHeight.toFixed(2).replace(".", ",")}
                onChange={(lineHeight) =>
                  patchSettings({ lineHeight: Math.round(lineHeight * 100) / 100 })
                }
              />
              <RangeField
                label="Altura da linha"
                min={22}
                max={46}
                step={1}
                value={settings.anchor}
                display={`${settings.anchor}%`}
                onChange={(anchor) => patchSettings({ anchor })}
              />
              <div className="flex shrink-0 flex-col gap-1 pr-2">
                <span className="text-xs text-muted">Espelho</span>
                <div className="flex h-11 overflow-hidden rounded-md border border-line">
                  <button
                    type="button"
                    aria-pressed={settings.mirrorX}
                    onClick={() => patchSettings({ mirrorX: !settings.mirrorX })}
                    className={cn(
                      "focus-ring press px-3 text-sm",
                      settings.mirrorX ? "bg-ink text-canvas" : "bg-surface text-ink",
                    )}
                  >
                    Horizontal
                  </button>
                  <button
                    type="button"
                    aria-pressed={settings.mirrorY}
                    onClick={() => patchSettings({ mirrorY: !settings.mirrorY })}
                    className={cn(
                      "focus-ring press border-l border-line px-3 text-sm",
                      settings.mirrorY ? "bg-ink text-canvas" : "bg-surface text-ink",
                    )}
                  >
                    Vertical
                  </button>
                </div>
              </div>
            </div>
          </div>

          {settings.mirrorX ? (
            <p className="px-4 pb-1 text-xs leading-relaxed text-muted">
              Espelho horizontal ligado. Use com um vidro na frente da câmera. Na tela direta, desligue.
            </p>
          ) : null}

          <footer className="flex flex-col gap-3 border-t border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted tabular-nums">
              {words} palavras · {formatDuration(seconds)}
              {saveError ? " · não coube na memória deste navegador" : " · salvo neste computador"}
            </p>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <Button variant="quiet" size="lg" className="flex-1 sm:flex-none" disabled={words === 0} onClick={onOpenSecondScreen}>
                <MonitorUp className="size-4" />
                {secondScreenOpen ? "Focar segundo monitor" : "Abrir segundo monitor"}
              </Button>
              <Button variant="primary" size="lg" className="flex-1 sm:flex-none" disabled={words === 0} onClick={onPresent}>
                <Play className="size-4" />
                Apresentar
              </Button>
            </div>
          </footer>
          {secondScreenOpen ? (
            <div className="border-t border-line px-4 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted" aria-live="polite">
                  {secondScreenReady ? "Segundo monitor conectado" : "Conectando ao segundo monitor…"}
                </p>
                <div className="flex flex-wrap items-center gap-1" aria-label="Controles remotos">
                  <Button variant="quiet" size="icon" aria-label="Voltar 4 segundos no segundo monitor" disabled={!secondScreenReady} onClick={() => onSecondScreenAction("back")}>
                    <SkipBack className="size-4" />
                  </Button>
                  <Button variant="quiet" disabled={!secondScreenReady} onClick={() => onSecondScreenAction("primary")}>
                    <Play className="size-4" />
                    Iniciar / pausar
                  </Button>
                  <Button variant="quiet" size="icon" aria-label="Avançar 4 segundos no segundo monitor" disabled={!secondScreenReady} onClick={() => onSecondScreenAction("forward")}>
                    <SkipForward className="size-4" />
                  </Button>
                  <Button variant="quiet" disabled={!secondScreenReady} onClick={() => onSecondScreenAction("slower")}>
                    −5 ppm
                  </Button>
                  <Button variant="quiet" disabled={!secondScreenReady} onClick={() => onSecondScreenAction("faster")}>
                    +5 ppm
                  </Button>
                  <Button variant="quiet" size="icon" aria-label="Fechar segundo monitor" onClick={onCloseSecondScreen}>
                    <X className="size-4" />
                  </Button>
                </div>
              </div>
              <p className="pt-1 text-xs text-faint">Mova a janela para o monitor desejado. Pressione F nela para tela cheia.</p>
            </div>
          ) : null}
          {secondScreenError ? (
            <p role="alert" className="px-4 pt-2 text-xs text-muted">
              O navegador bloqueou a nova janela. Permita pop-ups para este app e tente novamente.
            </p>
          ) : null}
          <details className="relative px-4 pb-3">
            <summary className="focus-ring w-fit cursor-pointer text-xs text-faint">Atalhos do teclado</summary>
            <div className="absolute bottom-full left-4 right-4 z-20 max-h-72 overflow-y-auto rounded-xl border border-line bg-elevated p-3 shadow-xl sm:right-auto sm:w-80">
              <div className="flex items-center justify-between gap-2 pb-2">
                <h2 className="text-sm font-medium">Atalhos da apresenta??o</h2>
                <Button
                  variant="quiet"
                  onClick={() => {
                    onChange(withSettings(store, { shortcuts: defaultSettings.shortcuts }));
                    setShortcutError("");
                    setRecordingShortcut(null);
                  }}
                >
                  Restaurar padr?o
                </Button>
              </div>
              <div className="grid gap-1">
                {shortcutItems.map(({ action, label }) => (
                  <div key={action} className="flex min-h-10 items-center justify-between gap-3 border-t border-line py-1">
                    <span className="text-xs text-muted">{label}</span>
                    <Button
                      variant={recordingShortcut === action ? "primary" : "quiet"}
                      onClick={() => {
                        setShortcutError("");
                        setRecordingShortcut(action);
                      }}
                    >
                      {recordingShortcut === action ? "Pressione uma tecla" : shortcutLabel(settings.shortcuts[action])}
                    </Button>
                  </div>
                ))}
              </div>
              {shortcutError ? <p role="alert" className="pt-2 text-xs text-muted">{shortcutError}</p> : null}
              <p className="pt-2 text-xs text-faint">Pressione Escape enquanto grava para cancelar.</p>
            </div>
          </details>
        </section>
      </div>
    </div>
  );
}
