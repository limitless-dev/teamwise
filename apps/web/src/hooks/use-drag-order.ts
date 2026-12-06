import { useState, type DragEvent, type KeyboardEvent } from "react";

const handleId = (id: string) => `order-handle-${id}`;

/**
 * Lets a list be put in order by dragging a row by its handle, or, with the
 * handle in focus, by the up and down arrow keys. The list itself stays the
 * caller's: `onOrder` is told the new order of IDs and what it does with it
 * (save it, show it at once) decides what is drawn next.
 *
 * A row can be dragged only while its handle is held, so that text inside a
 * row can still be selected and its buttons pressed.
 */
export function useDragOrder(
  ids: Array<string>,
  onOrder: (ids: Array<string>) => void
) {
  const [armed, setArmed] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const move = (id: string, to: number) => {
    const from = ids.indexOf(id);
    if (from === -1 || to < 0 || to >= ids.length || to === from) return false;
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    onOrder(next);
    return true;
  };
  const stop = () => {
    setArmed(null);
    setDragging(null);
    setOver(null);
  };

  return {
    /** Whether there is anything to put in order. */
    enabled: ids.length > 1,
    /** Props for the row being ordered. */
    row: (id: string) => ({
      draggable: armed === id,
      "data-dragging": dragging === id ? "" : undefined,
      "data-drop-target": over === id && dragging !== id ? "" : undefined,
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", id);
        setDragging(id);
      },
      onDragOver: (event: DragEvent) => {
        if (!dragging || dragging === id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (over !== id) setOver(id);
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        if (dragging) move(dragging, ids.indexOf(id));
        stop();
      },
      onDragEnd: stop,
    }),
    /** Props for the button a row is dragged by. `name` says what it moves. */
    handle: (id: string, name: string) => ({
      id: handleId(id),
      type: "button" as const,
      "aria-label": `Move ${name}. Drag it, or press the up or down arrow key.`,
      onPointerDown: () => {
        setArmed(id);
      },
      onPointerUp: () => {
        setArmed(null);
      },
      onKeyDown: (event: KeyboardEvent) => {
        const step =
          event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        if (step === 0) return;
        event.preventDefault();
        if (move(id, ids.indexOf(id) + step)) {
          // The row is drawn in its new place; the handle keeps the focus,
          // so the next press moves the same row again.
          requestAnimationFrame(() => {
            document.getElementById(handleId(id))?.focus();
          });
        }
      },
    }),
  };
}

export type DragOrder = ReturnType<typeof useDragOrder>;
