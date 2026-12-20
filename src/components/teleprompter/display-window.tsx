import { useEffect, useRef, useState } from "react";
import { Stage } from "@/components/teleprompter/stage";
import { DISPLAY_CHANNEL, type DisplayMessage, type RemoteAction } from "@/lib/teleprompter/display-channel";
import { activeScript, withSettings } from "@/lib/teleprompter/storage";
import type { Settings, Store } from "@/lib/teleprompter/types";

export function DisplayWindow() {
  const [displayId, setDisplayId] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [remoteAction, setRemoteAction] = useState<RemoteAction | null>(null);
  const [status, setStatus] = useState<"connecting" | "error" | "closed">("connecting");
  const channelRef = useRef<BroadcastChannel | null>(null);
  const captureAnchorRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("displayId");
    if (!id || typeof BroadcastChannel === "undefined") {
      setStatus("error");
      return;
    }
    setDisplayId(id);
    const channel = new BroadcastChannel(DISPLAY_CHANNEL);
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent<DisplayMessage>) => {
      const message = event.data;
      if (!message || message.target !== id) return;
      if (message.type === "state") {
        if (message.captureAnchor) captureAnchorRef.current?.();
        setStore(message.store);
      }
      if (message.type === "action") setRemoteAction(message.action);
      if (message.type === "closed") setStatus("closed");
    };
    channel.postMessage({ type: "ready", target: id } satisfies DisplayMessage);
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  const current = store ? activeScript(store) : null;

  function patchSettings(partial: Partial<Settings>) {
    if (!displayId || !store) return;
    const updated = withSettings(store, partial);
    setStore(updated);
    channelRef.current?.postMessage({ type: "settings", target: displayId, partial } satisfies DisplayMessage);
  }

  function closeDisplay() {
    if (displayId) {
      channelRef.current?.postMessage({ type: "closed", target: displayId } satisfies DisplayMessage);
    }
    setStatus("closed");
    window.close();
  }

  if (status === "error") {
    return <DisplayMessagePanel title="Não foi possível conectar" detail="Abra esta tela pelo botão de segundo monitor no editor." />;
  }
  if (status === "closed") {
    return <DisplayMessagePanel title="Apresentação encerrada" detail="Pode fechar esta janela." />;
  }
  if (!store || !current) {
    return <DisplayMessagePanel title="Conectando ao editor" detail="A apresentação aparecerá aqui em instantes." />;
  }

  return (
    <Stage
      title={current.title}
      body={current.body}
      settings={store.settings}
      onSettings={patchSettings}
      remoteAction={remoteAction}
      captureAnchorRef={captureAnchorRef}
      onClose={closeDisplay}
    />
  );
}

function DisplayMessagePanel({ title, detail }: { title: string; detail: string }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-2 bg-stage px-6 text-center text-ink">
      <h1 className="text-lg font-medium">{title}</h1>
      <p className="text-sm text-muted">{detail}</p>
    </main>
  );
}
