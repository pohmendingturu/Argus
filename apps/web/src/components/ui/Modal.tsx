import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  step?: { current: number; total: number };
  footer?: ReactNode;
  children: ReactNode;
  maxWidthClass?: string;
}

export default function Modal({
  open,
  onClose,
  title,
  description,
  step,
  footer,
  children,
  maxWidthClass = "max-w-lg",
}: ModalProps) {
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="argus-modal-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        className={`relative z-10 w-full ${maxWidthClass} rounded-2xl border border-zinc-800 bg-[#0c0c0d] shadow-2xl text-zinc-100 overflow-hidden flex flex-col max-h-[90vh]`}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              {step && (
                <p className="text-[11px] font-medium text-zinc-500 mb-1">
                  Step {step.current} of {step.total}
                </p>
              )}
              <h2
                id="argus-modal-title"
                className="text-base font-semibold text-white tracking-tight"
              >
                {title}
              </h2>
              {description && (
                <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup popup"
              className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-900 hover:text-white transition shrink-0"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          {step && (
            <div className="mt-4 flex gap-1.5" aria-hidden="true">
              {Array.from({ length: step.total }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-0.5 flex-1 rounded-full transition-colors ${
                    idx < step.current ? "bg-white" : "bg-zinc-800"
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="px-6 pb-5 overflow-y-auto flex-1">{children}</div>

        {/* Footer Bar Terpisah */}
        {footer && (
          <div className="px-6 py-3.5 border-t border-zinc-800/90 bg-zinc-950/70 flex items-center justify-end gap-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}