import { motion } from "motion/react";
import { clampProgress, FAST_TRANSITION, TACTILE_TAP } from "./transitions";

export interface SharedElementCardProps {
  id: string;
  title: string;
  eyebrow?: string;
  meta?: string;
  progress?: number;
  active?: boolean;
  onSelect: () => void;
  className?: string;
}

export function SharedElementCard({
  id,
  title,
  eyebrow,
  meta,
  progress,
  active = false,
  onSelect,
  className,
}: SharedElementCardProps) {
  return (
    <motion.button
      type="button"
      layoutId={active ? undefined : `shared-card-${id}`}
      onClick={onSelect}
      whileTap={TACTILE_TAP}
      transition={FAST_TRANSITION}
      className={[
        "block w-full rounded-sm border border-navy-200 bg-white p-4 text-left hover:border-navy-400",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {eyebrow ? (
        <p className="font-mono text-xs font-medium text-navy-500 tabular-nums">{eyebrow}</p>
      ) : null}
      <motion.span
        layoutId={active ? undefined : `shared-title-${id}`}
        className="mt-1 block text-sm font-semibold text-navy-900"
      >
        {title}
      </motion.span>
      {meta ? <p className="mt-1 text-xs text-navy-500">{meta}</p> : null}
      {progress === undefined ? null : (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-navy-100">
          <motion.div
            layoutId={active ? undefined : `shared-progress-${id}`}
            className="h-full rounded-full bg-gold-500"
            style={{ width: `${clampProgress(progress)}%` }}
          />
        </div>
      )}
    </motion.button>
  );
}
