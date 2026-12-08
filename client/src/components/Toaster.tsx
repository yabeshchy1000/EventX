import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { removeToast, type Toast } from "../features/ui/uiSlice";

function ToastItem({ toast }: { toast: Toast }) {
  const dispatch = useAppDispatch();
  const duration = toast.type === "error" ? 6000 : 4000;

  useEffect(() => {
    const timer = setTimeout(() => dispatch(removeToast(toast.id)), duration);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id, duration]);

  return (
    <div
      className={`toast toast-${toast.type}`}
      role={toast.type === "error" ? "alert" : "status"}
    >
      <span>{toast.message}</span>
      <button
        className="toast-close"
        aria-label="Dismiss notification"
        onClick={() => dispatch(removeToast(toast.id))}
      >
        &times;
      </button>
    </div>
  );
}

export default function Toaster() {
  const toasts = useAppSelector((state) => state.ui.toasts);

  return (
    <div className="toaster" aria-live="polite">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}