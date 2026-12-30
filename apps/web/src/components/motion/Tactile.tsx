import { AnimatePresence, type HTMLMotionProps, motion } from "motion/react";
import type { ReactNode } from "react";
import { FAST_TRANSITION, TACTILE_TAP } from "./transitions";

export type TactileButtonProps = HTMLMotionProps<"button">;

export function TactileButton(props: TactileButtonProps) {
  return <motion.button whileTap={TACTILE_TAP} transition={FAST_TRANSITION} {...props} />;
}

export type OptionCardProps = Omit<HTMLMotionProps<"label">, "children"> & {
  htmlFor: string;
  selected?: boolean;
  children: ReactNode;
};

export function MotionOptionCard({
  htmlFor,
  selected = false,
  className,
  children,
  ...props
}: OptionCardProps) {
  return (
    <motion.label
      htmlFor={htmlFor}
      whileTap={TACTILE_TAP}
      transition={FAST_TRANSITION}
      className={[
        "flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 py-2 text-sm transition-colors duration-150",
        selected
          ? "border-navy-900 bg-navy-50 text-navy-950"
          : "border-navy-200 bg-white text-navy-800 hover:border-navy-400",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </motion.label>
  );
}

export interface CollapsibleProps {
  open: boolean;
  children: ReactNode;
  className?: string;
}

export function Collapsible({ open, children, className }: CollapsibleProps) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={FAST_TRANSITION}
          className={["overflow-hidden", className].filter(Boolean).join(" ")}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
