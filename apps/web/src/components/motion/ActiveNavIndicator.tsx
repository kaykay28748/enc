import { motion } from "motion/react";
import { FAST_TRANSITION } from "./transitions";

export interface ActiveNavIndicatorProps {
  className: string;
  layoutId?: string;
}

export function ActiveNavIndicator({
  className,
  layoutId = "activeNavIndicator",
}: ActiveNavIndicatorProps) {
  return (
    <motion.span
      layoutId={layoutId}
      transition={FAST_TRANSITION}
      className={className}
      aria-hidden="true"
    />
  );
}
