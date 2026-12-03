import { cn } from "@/lib/cn";

interface ProgressBarProps {
  value: number;
  className?: string;
  colorClass?: string;
}

export function ProgressBar({ value, className, colorClass }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  const autoColor =
    colorClass ??
    (value >= 100
      ? "bg-rose-500"
      : value >= 90
      ? "bg-amber-500"
      : value >= 70
      ? "bg-amber-400"
      : "bg-emerald-500");

  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-slate-800/80 light:bg-slate-200", className)}>
      <div
        className={cn("h-full rounded-full transition-all duration-300", autoColor)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
