import { motion, useScroll, useSpring, useTransform } from "motion/react";
import type { RefObject } from "react";
import { FAST_TRANSITION } from "./transitions";

export interface ReadingProgressBarProps {
  scrollContainerRef?: RefObject<HTMLElement | null>;
  className?: string;
}

export function ReadingProgressBar({ scrollContainerRef, className }: ReadingProgressBarProps) {
  const { scrollYProgress } = useScroll(
    scrollContainerRef ? { container: scrollContainerRef } : undefined,
  );
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className={[
        "pointer-events-none fixed top-0 right-0 left-0 z-[60] h-0.5 origin-left bg-gold-500",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    />
  );
}

export interface StickyLessonHeaderProps {
  title: string;
  eyebrow?: string;
  scrollContainerRef?: RefObject<HTMLElement | null>;
  className?: string;
}

export function StickyLessonHeader({
  title,
  eyebrow,
  scrollContainerRef,
  className,
}: StickyLessonHeaderProps) {
  const { scrollY } = useScroll(scrollContainerRef ? { container: scrollContainerRef } : undefined);
  const opacity = useTransform(scrollY, [64, 120], [0, 1]);
  const y = useTransform(scrollY, [64, 120], [-6, 0]);

  return (
    <div
      className={[
        "sticky top-0 z-20 border-b border-navy-200 bg-white/95 px-5 py-2.5 backdrop-blur-sm sm:px-6",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        {eyebrow ? (
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-500">
            {eyebrow}
          </span>
        ) : null}
        <motion.p
          style={{ opacity, y }}
          transition={FAST_TRANSITION}
          className="truncate text-sm font-semibold text-navy-900"
        >
          {title}
        </motion.p>
      </div>
    </div>
  );
}
