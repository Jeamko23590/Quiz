import { useEffect, useRef, useState } from "react";

// Browser deterrents only: OS screenshots and external cameras cannot be blocked.
export function useQuizProtection(active: boolean, onScreenshotShortcut: () => void) {
  const [notice, setNotice] = useState("");
  const onScreenshotShortcutRef = useRef(onScreenshotShortcut);
  const leaveHandled = useRef(false);
  onScreenshotShortcutRef.current = onScreenshotShortcut;

  useEffect(() => {
    if (!active) {
      setNotice("");
      return;
    }
    const block = (event: Event) => {
      event.preventDefault();
      setNotice(
        "Please answer independently. Copying, pasting, and exporting quiz questions are disabled.",
      );
    };
    const keydown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (
        key === "printscreen" ||
        (event.metaKey && event.shiftKey && key === "s")
      ) {
        event.preventDefault();
        onScreenshotShortcutRef.current();
        return;
      }
      if (
        ((event.ctrlKey || event.metaKey) &&
          ["a", "c", "x", "v", "p", "s"].includes(key)) ||
        (event.shiftKey && ["insert", "delete"].includes(key)) ||
        (event.ctrlKey && key === "insert")
      )
        block(event);
    };
    const advanceOnLeave = () => {
      if (
        !leaveHandled.current &&
        (document.visibilityState === "hidden" || !document.hasFocus())
      ) {
        leaveHandled.current = true;
        onScreenshotShortcutRef.current();
      }
    };
    const resetLeave = () => {
      if (document.visibilityState === "visible" && document.hasFocus())
        leaveHandled.current = false;
    };
    const events = [
      "copy",
      "cut",
      "paste",
      "contextmenu",
      "dragstart",
      "selectstart",
    ];
    events.forEach((type) => document.addEventListener(type, block, true));
    document.addEventListener("keydown", keydown, true);
    document.addEventListener("visibilitychange", advanceOnLeave);
    window.addEventListener("blur", advanceOnLeave);
    window.addEventListener("focus", resetLeave);
    window.getSelection()?.removeAllRanges();
    return () => {
      events.forEach((type) => document.removeEventListener(type, block, true));
      document.removeEventListener("keydown", keydown, true);
      document.removeEventListener("visibilitychange", advanceOnLeave);
      window.removeEventListener("blur", advanceOnLeave);
      window.removeEventListener("focus", resetLeave);
    };
  }, [active]);

  return notice;
}
