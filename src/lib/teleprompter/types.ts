export type Script = {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
  favorite: boolean;
};

export type Settings = {
  wpm: number;
  fontSize: number;
  lineHeight: number;
  columnCh: number;
  anchor: number;
  mirrorX: boolean;
  mirrorY: boolean;
  shortcuts: Shortcuts;
};

export type ShortcutAction =
  | "toggle"
  | "faster"
  | "slower"
  | "forward"
  | "back"
  | "restart"
  | "fontUp"
  | "fontDown"
  | "mirrorX"
  | "mirrorY"
  | "fullscreen"
  | "close";

export type Shortcuts = Record<ShortcutAction, string>;

export type Store = {
  scripts: Script[];
  activeId: string;
  settings: Settings;
};

export const defaultSettings: Settings = {
  wpm: 130,
  fontSize: 56,
  lineHeight: 1.45,
  columnCh: 24,
  anchor: 32,
  mirrorX: false,
  mirrorY: false,
  shortcuts: {
    toggle: "Space",
    faster: "ArrowUp",
    slower: "ArrowDown",
    back: "ArrowLeft",
    forward: "ArrowRight",
    restart: "KeyR",
    fontUp: "Equal",
    fontDown: "Minus",
    mirrorX: "KeyM",
    mirrorY: "KeyV",
    fullscreen: "KeyF",
    close: "Escape",
  },
};
