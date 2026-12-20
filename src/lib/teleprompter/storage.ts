import { clamp } from "@/lib/teleprompter/text";
import { defaultSettings, type Script, type Settings, type ShortcutAction, type Shortcuts, type Store } from "@/lib/teleprompter/types";

const KEY = "teleprompter.v1";
const MAX_BODY = 200_000;
const MAX_TITLE = 180;
const LIBRARY_FORMAT = "teleprompter-library";
const LIBRARY_VERSION = 1;

const COMO_USAR = `[PREPARO]
Sente-se como vai gravar.
A marca à esquerda indica a linha de leitura.
O texto sobe até ela. O seu olhar fica parado.

[RITMO]
A barra de espaço pausa e continua.
A seta para cima acelera. A seta para baixo desacelera.
Se a frase apertar, pause, respire e retome no mesmo ponto.

[ESPELHO]
A tecla M inverte o texto na horizontal.
Use isso só quando houver um vidro entre você e a câmera.
Na tela do notebook, deixe o espelho desligado.

[GRAVAÇÃO]
Fale para uma pessoa, não para o texto.
Quando o roteiro terminar, o texto para.
Esc volta para a edição.

Troque estas linhas pela sua aula.
O texto fica salvo neste computador, mesmo se a página for fechada.`;

const ABERTURA = `[ABERTURA]
Hoje a gente não vai decorar uma data.
A gente vai olhar para uma ideia e perguntar por que ela parecia evidente na época.

[DESENVOLVIMENTO]
Quando um modelo explica o que as pessoas já veem, ele não precisa ser verdadeiro para parecer sólido.
Ele precisa organizar a observação.
Trocar esse modelo dá trabalho, porque não se troca só um desenho.
Troca-se o lugar de quem observa.

[FECHO]
Antes de chamar uma ideia de antiga ou de nova, vale perguntar o que ela conseguia explicar.
E o que ela obrigava a ignorar.

Pare aqui. Deixe a pergunta no ar.`;

export function createDefaultStore(): Store {
  const now = Date.now();
  return {
    activeId: "uso",
    settings: defaultSettings,
    scripts: [
      { id: "uso", title: "Como usar", body: COMO_USAR, updatedAt: now, favorite: false },
      { id: "abertura", title: "Abertura de aula", body: ABERTURA, updatedAt: now, favorite: false },
    ],
  };
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function sanitizeSettings(input: Partial<Settings> | undefined): Settings {
  const source = input ?? {};
  const incomingShortcuts =
    source.shortcuts && typeof source.shortcuts === "object" ? (source.shortcuts as Partial<Shortcuts>) : {};
  const shortcuts = Object.fromEntries(
    (Object.keys(defaultSettings.shortcuts) as ShortcutAction[]).map((action) => {
      const value = incomingShortcuts[action];
      return [
        action,
        typeof value === "string" && value.length > 0 && value.length <= 24
          ? value
          : defaultSettings.shortcuts[action],
      ];
    }),
  ) as Shortcuts;
  return {
    wpm: clamp(num(source.wpm, defaultSettings.wpm), 80, 220),
    fontSize: clamp(num(source.fontSize, defaultSettings.fontSize), 32, 120),
    lineHeight: clamp(num(source.lineHeight, defaultSettings.lineHeight), 1.2, 1.8),
    columnCh: clamp(Math.round(num(source.columnCh, defaultSettings.columnCh)), 12, 42),
    anchor: clamp(Math.round(num(source.anchor, defaultSettings.anchor)), 22, 46),
    mirrorX: Boolean(source.mirrorX),
    mirrorY: Boolean(source.mirrorY),
    shortcuts,
  };
}

function sanitizeScript(value: unknown): Script | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<Script>;
  if (typeof record.id !== "string" || record.id.length === 0) return null;
  return {
    id: record.id,
    title: typeof record.title === "string" ? record.title.slice(0, MAX_TITLE) : "",
    body: typeof record.body === "string" ? record.body.slice(0, MAX_BODY) : "",
    updatedAt: typeof record.updatedAt === "number" ? record.updatedAt : Date.now(),
    favorite: Boolean(record.favorite),
  };
}

export function loadStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return createDefaultStore();
    const parsed = JSON.parse(raw) as Partial<Store>;
    const scripts = Array.isArray(parsed.scripts)
      ? parsed.scripts.map(sanitizeScript).filter((script): script is Script => script !== null)
      : [];
    if (scripts.length === 0) return createDefaultStore();
    const activeId = scripts.some((script) => script.id === parsed.activeId)
      ? (parsed.activeId as string)
      : scripts[0].id;
    return {
      scripts,
      activeId,
      settings: sanitizeSettings(parsed.settings),
    };
  } catch {
    return createDefaultStore();
  }
}

export function saveStore(store: Store): void {
  const payload: Store = {
    ...store,
    settings: sanitizeSettings(store.settings),
    scripts: store.scripts.map((script) => ({
      ...script,
      title: script.title.slice(0, MAX_TITLE),
      body: script.body.slice(0, MAX_BODY),
    })),
  };
  localStorage.setItem(KEY, JSON.stringify(payload));
}

export function serializeLibrary(store: Store): string {
  return JSON.stringify(
    {
      format: LIBRARY_FORMAT,
      version: LIBRARY_VERSION,
      exportedAt: new Date().toISOString(),
      store,
    },
    null,
    2,
  );
}

export function parseLibrary(text: string): Store {
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== "object") throw new Error("Arquivo de backup inválido.");
  const record = parsed as { format?: unknown; version?: unknown; store?: unknown };
  if (record.format !== LIBRARY_FORMAT || record.version !== LIBRARY_VERSION) {
    throw new Error("Este arquivo não é um backup compatível do Teleprompter.");
  }
  if (!record.store || typeof record.store !== "object") throw new Error("O backup não contém uma biblioteca.");
  const incoming = record.store as Partial<Store>;
  const scripts = Array.isArray(incoming.scripts)
    ? incoming.scripts.map(sanitizeScript).filter((script): script is Script => script !== null)
    : [];
  if (scripts.length === 0) throw new Error("O backup não contém roteiros válidos.");
  const activeId = scripts.some((script) => script.id === incoming.activeId)
    ? (incoming.activeId as string)
    : scripts[0].id;
  return { scripts, activeId, settings: sanitizeSettings(incoming.settings) };
}

export function newId(): string {
  return crypto.randomUUID();
}

export function blankScript(): Script {
  return { id: newId(), title: "Novo roteiro", body: "", updatedAt: Date.now(), favorite: false };
}

export function activeScript(store: Store): Script {
  return store.scripts.find((script) => script.id === store.activeId) ?? store.scripts[0];
}

export function withActive(store: Store, partial: Partial<Pick<Script, "title" | "body">>): Store {
  return {
    ...store,
    scripts: store.scripts.map((script) =>
      script.id === store.activeId ? { ...script, ...partial, updatedAt: Date.now() } : script,
    ),
  };
}

export function withSettings(store: Store, partial: Partial<Settings>): Store {
  return { ...store, settings: sanitizeSettings({ ...store.settings, ...partial }) };
}

export function toggleFavorite(store: Store, id: string): Store {
  return {
    ...store,
    scripts: store.scripts.map((script) =>
      script.id === id ? { ...script, favorite: !script.favorite } : script,
    ),
  };
}

export function selectScript(store: Store, id: string): Store {
  if (!store.scripts.some((script) => script.id === id)) return store;
  return { ...store, activeId: id };
}

export function addScript(store: Store, title: string, body: string): Store {
  const script: Script = {
    id: newId(),
    title: title.slice(0, MAX_TITLE) || "Novo roteiro",
    body: body.slice(0, MAX_BODY),
    updatedAt: Date.now(),
    favorite: false,
  };
  return { ...store, scripts: [script, ...store.scripts], activeId: script.id };
}

export function duplicateActive(store: Store): Store {
  const current = activeScript(store);
  const copy: Script = {
    id: newId(),
    title: current.title ? `${current.title} cópia`.slice(0, MAX_TITLE) : "Cópia",
    body: current.body,
    updatedAt: Date.now(),
    favorite: false,
  };
  const index = store.scripts.findIndex((script) => script.id === store.activeId);
  const scripts = [...store.scripts];
  scripts.splice(index + 1, 0, copy);
  return { ...store, scripts, activeId: copy.id };
}

export function removeActive(store: Store): Store {
  if (store.scripts.length <= 1) {
    const blank = blankScript();
    return { ...store, scripts: [blank], activeId: blank.id };
  }
  const index = store.scripts.findIndex((script) => script.id === store.activeId);
  const scripts = store.scripts.filter((script) => script.id !== store.activeId);
  const next = scripts[Math.max(0, index - 1)] ?? scripts[0];
  return { ...store, scripts, activeId: next.id };
}
