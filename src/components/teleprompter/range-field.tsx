import * as Slider from "@radix-ui/react-slider";

type RangeFieldProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
};

export function RangeField({ label, value, min, max, step, display, onChange }: RangeFieldProps) {
  return (
    <label className="flex w-40 shrink-0 flex-col gap-1 px-2">
      <span className="flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>{label}</span>
        <span className="tabular-nums text-ink">{display}</span>
      </span>
      <Slider.Root
        className="relative flex h-11 w-full touch-none items-center"
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([next]) => {
          if (typeof next === "number") onChange(next);
        }}
      >
        <Slider.Track className="relative h-px w-full grow bg-line">
          <Slider.Range className="absolute h-full bg-ink" />
        </Slider.Track>
        <Slider.Thumb className="range-thumb focus-ring" />
      </Slider.Root>
    </label>
  );
}
