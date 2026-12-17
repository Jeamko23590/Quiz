import { useEffect, useState } from "react";

// Browser deterrents only: OS screenshots and external cameras cannot be blocked.
export function useQuizProtection(active: boolean) {
  const [notice, setNotice] = useState("");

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
        ((event.ctrlKey || event.metaKey) &&
          ["a", "c", "x", "v", "p", "s"].includes(key)) ||
        (event.shiftKey && ["insert", "delete"].includes(key)) ||
        (event.ctrlKey && key === "insert")
      )
        block(event);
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
    window.getSelection()?.removeAllRanges();
    return () => {
      events.forEach((type) => document.removeEventListener(type, block, true));
      document.removeEventListener("keydown", keydown, true);
    };
  }, [active]);

  return notice;
}
