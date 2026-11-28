import { useEffect } from "react";
import { useAnalectsStore } from "../store/analectsStore";
import { scrollToGraph, scrollToIndexPanel } from "../lib/scroll";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function useKeyboardElevator(): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      if (event.key === "j") {
        event.preventDefault();
        scrollToIndexPanel();
        return;
      }
      if (event.key === "k") {
        event.preventDefault();
        scrollToGraph();
        return;
      }
      if (event.key === "Escape") {
        useAnalectsStore.getState().clearFocus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}

export function useToastTimer(): void {
  const toast = useAnalectsStore((state) => state.toast);
  const dismissToast = useAnalectsStore((state) => state.dismissToast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => dismissToast(), 3000);
    return () => window.clearTimeout(timer);
  }, [toast, dismissToast]);
}
