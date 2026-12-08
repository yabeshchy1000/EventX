import { useMemo } from "react";
import { useAppDispatch } from "../app/hooks";
import { addToast } from "../features/ui/uiSlice";

export function useToast() {
  const dispatch = useAppDispatch();

  return useMemo(
    () => ({
      success: (message: string) => dispatch(addToast({ type: "success", message })),
      error: (message: string) => dispatch(addToast({ type: "error", message })),
      info: (message: string) => dispatch(addToast({ type: "info", message })),
    }),
    [dispatch]
  );
}