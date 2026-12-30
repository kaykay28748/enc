import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode, RefObject } from "react";
import { useEffect, useRef } from "react";
import { clampProgress, FAST_TRANSITION } from "./transitions";

export interface SharedElementDrawerProps {
  id: string;
  open: boolean;
  title: string;
  eyebrow?: string;
  meta?: string;
  progress?: number;
  onClose: () => void;
  scrollRef?: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
  footer?: ReactNode;
}

export function SharedElementDrawer({
  id,
  open,
  title,
  eyebrow,
  meta,
  progress,
  onClose,
  scrollRef,
  children,
  footer,
}: SharedElementDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={FAST_TRANSITION}
            onClick={onClose}
            className="absolute inset-0 bg-navy-950/55"
          />
          <motion.div
            ref={scrollRef}
            layoutId={`shared-card-${id}`}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            transition={FAST_TRANSITION}
            className="relative flex h-dvh w-full max-w-lg flex-col overflow-y-auto overscroll-contain border-l border-navy-200 bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {eyebrow ? (
                  <p className="font-mono text-xs font-medium text-navy-500 tabular-nums">
                    {eyebrow}
                  </p>
                ) : null}
                <motion.h3
                  layoutId={`shared-title-${id}`}
                  className="mt-1 text-lg font-semibold text-navy-950"
                >
                  {title}
                </motion.h3>
                {meta ? <p className="mt-1 text-sm text-navy-600">{meta}</p> : null}
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close details"
                className="pressable grid size-11 shrink-0 place-items-center rounded-sm border border-navy-200 text-navy-700 hover:bg-navy-50"
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            {progress === undefined ? null : (
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-navy-100">
                <motion.div
                  layoutId={`shared-progress-${id}`}
                  className="h-full rounded-full bg-gold-500"
                  style={{ width: `${clampProgress(progress)}%` }}
                />
              </div>
            )}
            {children ? <div className="mt-5 space-y-4">{children}</div> : null}
            {footer ? <div className="mt-auto pt-6">{footer}</div> : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
