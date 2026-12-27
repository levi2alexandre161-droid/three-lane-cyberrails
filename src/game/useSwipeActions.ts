import { useRef, type PointerEvent } from "react";
import type { Action } from "./sim/sim";

export function useSwipeActions(
  phase: { current: string },
  actions: { current: Action[] },
  onTouch?: () => void,
  threshold = 26,
) {
  const gesture = useRef<{ x: number; y: number; id: number; last?: Action } | null>(null);

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const swipe = gesture.current;
    if (!swipe || swipe.id !== event.pointerId || phase.current !== "running") return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    const action: Action =
      Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "jump" : "slide";
    swipe.x = event.clientX;
    swipe.y = event.clientY;
    // A straight swipe is one command. Turning or lifting the finger starts another.
    if (swipe.last === action) return;
    swipe.last = action;
    actions.current.push(action);
  }

  function clear(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id === event.pointerId) gesture.current = null;
  }

  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (phase.current !== "running" || gesture.current || event.button !== 0) return;
      if (
        event.target instanceof Element &&
        event.target.closest("button, a, input, select, textarea")
      )
        return;
      gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
      if (event.pointerType !== "mouse") {
        onTouch?.();
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }
    },
    onPointerMove,
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      onPointerMove(event);
      clear(event);
    },
    onPointerCancel: clear,
    onLostPointerCapture: clear,
  };
}
