import { useEffect, useRef, useState } from "react";
import { Desk } from "@/components/teleprompter/desk";
import { Stage } from "@/components/teleprompter/stage";
import {
  DISPLAY_CHANNEL,
  type DisplayMessage,
  type RemoteAction,
} from "@/lib/teleprompter/display-channel";
import { activeScript, createDefaultStore, loadStore, saveStore, withSettings } from "@/lib/teleprompter/storage";
import type { Settings, Store } from "@/lib/teleprompter/types";

export function TeleprompterApp() {
  const [store, setStore] = useState<Store>(createDefaultStore);
  const [presenting, setPresenting] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [ready, setReady] = useState(false);
  const [displayId, setDisplayId] = useState<string | null>(null);
  const [displayReady, setDisplayReady] = useState(false);
  const [displayError, setDisplayError] = useState(false);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const storeRef = useRef(store);
  storeRef.current = store;
  const lastDisplayStoreRef = useRef<Store | null>(null);
  const skipCaptureRef = useRef(false);
  const displayIdRef = useRef<string | null>(null);
  const displayWindowRef = useRef<Window | null>(null);
  const actionIdRef = useRef(0);

  useEffect(() => {
    setStore(loadStore());
    setReady(true);
  }, []);

  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(DISPLAY_CHANNEL);
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent<DisplayMessage>) => {
      const message = event.data;
      if (!message || message.target !== displayIdRef.current) return;
      if (message.type === "ready") {
        setDisplayReady(true);
        lastDisplayStoreRef.current = storeRef.current;
        channel.postMessage({ type: "state", target: message.target, store: storeRef.current } satisfies DisplayMessage);
      } else if (message.type === "settings") {
        skipCaptureRef.current = true;
        setStore((current) => withSettings(current, message.partial));
      } else if (message.type === "closed") {
        displayIdRef.current = null;
        setDisplayId(null);
        setDisplayReady(false);
        displayWindowRef.current = null;
      }
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      saveStore(store);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [store, ready]);

  useEffect(() => {
    if (!displayReady || !displayId || !channelRef.current) return;
    const previous = lastDisplayStoreRef.current;
    let captureAnchor = false;
    if (previous) {
      if (previous.activeId !== store.activeId) {
        channelRef.current.postMessage({
          type: "action",
          target: displayId,
          action: { id: String(++actionIdRef.current), action: "restart" },
        } satisfies DisplayMessage);
      } else if (!skipCaptureRef.current) {
        const before = previous.scripts.find((script) => script.id === previous.activeId);
        const after = store.scripts.find((script) => script.id === store.activeId);
        const geometryChanged =
          previous.settings.fontSize !== store.settings.fontSize ||
          previous.settings.lineHeight !== store.settings.lineHeight ||
          previous.settings.columnCh !== store.settings.columnCh ||
          previous.settings.anchor !== store.settings.anchor;
        captureAnchor = geometryChanged || before?.body !== after?.body;
      }
    }
    skipCaptureRef.current = false;
    lastDisplayStoreRef.current = store;
    channelRef.current.postMessage({ type: "state", target: displayId, store, captureAnchor } satisfies DisplayMessage);
  }, [store, displayId, displayReady]);

  useEffect(() => {
    if (!displayId) return;
    const timer = window.setInterval(() => {
      if (displayWindowRef.current?.closed) {
        displayWindowRef.current = null;
        displayIdRef.current = null;
        setDisplayId(null);
        setDisplayReady(false);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [displayId]);

  const active = activeScript(store);

  function patchSettings(partial: Partial<Settings>) {
    setStore((current) => withSettings(current, partial));
  }

  function openSecondScreen() {
    setDisplayError(false);
    if (displayWindowRef.current && !displayWindowRef.current.closed) {
      displayWindowRef.current.focus();
      return;
    }
    if (!channelRef.current) return;
    const id = crypto.randomUUID();
    displayIdRef.current = id;
    setDisplayId(id);
    setDisplayReady(false);
    const url = new URL("/display", window.location.href);
    url.searchParams.set("displayId", id);
    const displayWindow = window.open(url.toString(), "teleprompter-display");
    if (!displayWindow) {
      displayIdRef.current = null;
      setDisplayId(null);
      setDisplayError(true);
      return;
    }
    displayWindowRef.current = displayWindow;
  }

  function sendRemoteAction(action: RemoteAction["action"]) {
    if (!displayId || !displayReady) return;
    channelRef.current?.postMessage({
      type: "action",
      target: displayId,
      action: { id: String(++actionIdRef.current), action },
    } satisfies DisplayMessage);
  }

  function closeSecondScreen() {
    if (displayId) {
      channelRef.current?.postMessage({ type: "closed", target: displayId } satisfies DisplayMessage);
    }
    displayWindowRef.current?.close();
    displayWindowRef.current = null;
    displayIdRef.current = null;
    setDisplayId(null);
    setDisplayReady(false);
  }

  return (
    <>
      <div inert={presenting ? true : undefined}>
        <Desk
          store={store}
          onChange={setStore}
          onPresent={() => setPresenting(true)}
          onOpenSecondScreen={openSecondScreen}
          secondScreenOpen={displayId !== null}
          secondScreenReady={displayReady}
          secondScreenError={displayError}
          onSecondScreenAction={sendRemoteAction}
          onCloseSecondScreen={closeSecondScreen}
          saveError={saveError}
        />
      </div>
      {presenting ? (
        <Stage
          title={active.title}
          body={active.body}
          settings={store.settings}
          onSettings={patchSettings}
          onClose={() => setPresenting(false)}
        />
      ) : null}
    </>
  );
}
