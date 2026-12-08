import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ConfirmContext, type ConfirmFn, type ConfirmOptions } from "../lib/confirm";

export default function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((value: boolean) => void) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const confirm = useCallback<ConfirmFn>((opts) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current?.(false); // a previous dialog counts as cancelled
      resolverRef.current = resolve;
      setOptions(opts);
    });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (options && !dialog.open) dialog.showModal();
    if (!options && dialog.open) dialog.close();
  }, [options]);

  function settle(result: boolean) {
    resolverRef.current?.(result);
    resolverRef.current = null;
    setOptions(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}

      <dialog
        ref={dialogRef}
        className="modal"
        aria-labelledby="confirm-title"
        onCancel={(e) => {
          e.preventDefault(); // Esc key
          settle(false);
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) settle(false); //click on the backdrop
        }}
      >
        {options && (
          <div className="modal-body">
            <h2 id="confirm-title">{options.title}</h2>
            {options.message && (
              <p style={{ whiteSpace: "pre-line" }} >{options.message}</p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => settle(false)}
              >
                {options.cancelText ?? "Cancel"}
              </button>
              <button
                type="button"
                className={`btn ${options.danger ? "btn-danger-solid" : ""}`}
                onClick={() => settle(true)}
              >
                {options.confirmText ?? "Confirm"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}