import type { Settings, Store } from "@/lib/teleprompter/types";

export const DISPLAY_CHANNEL = "teleprompter-display-v1";

export type RemoteAction = {
  id: string;
  action: "primary" | "restart" | "back" | "forward" | "slower" | "faster";
};

export type DisplayMessage =
  | { type: "ready"; target: string }
  | { type: "state"; target: string; store: Store; captureAnchor?: boolean }
  | { type: "settings"; target: string; partial: Partial<Settings> }
  | { type: "action"; target: string; action: RemoteAction }
  | { type: "closed"; target: string };
