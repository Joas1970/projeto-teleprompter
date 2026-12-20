import { createFileRoute } from "@tanstack/react-router";
import { TeleprompterApp } from "@/components/teleprompter/teleprompter-app";

export const Route = createFileRoute("/")({
  component: TeleprompterApp,
});
