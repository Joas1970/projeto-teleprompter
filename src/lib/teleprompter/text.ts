const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

export function countWords(text: string): number {
  const found = text.match(WORD);
  return found ? found.length : 0;
}

export function durationSeconds(words: number, wpm: number): number {
  if (words <= 0 || wpm <= 0) return 0;
  return Math.round((words / wpm) * 60);
}

export function formatDuration(seconds: number): string {
  const sec = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(sec / 60);
  const rest = sec % 60;
  if (minutes <= 0) return `${rest} s`;
  return `${minutes} min ${rest.toString().padStart(2, "0")} s`;
}

export function formatClock(seconds: number): string {
  const sec = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(sec / 60);
  const rest = sec % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export function fileSlug(title: string): string {
  const clean = title
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return clean || "roteiro";
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
