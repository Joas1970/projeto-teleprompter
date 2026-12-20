import { createFileRoute } from "@tanstack/react-router";
import { DisplayWindow } from "@/components/teleprompter/display-window";

export const Route = createFileRoute("/display")({
  component: DisplayWindow,
});
