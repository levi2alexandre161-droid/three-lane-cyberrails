import { useRef, type PointerEvent } from "react";
import type { Action } from "./sim/sim";

export function useSwipeActions(
  phase: { current: string },
  actions: { current: Action[] },
  onTouch?: () => void,
  threshold = 26,
  blocked = false,
) {
  const gesture = useRef<{ x: number; y: number; id: number; last?: Action } | null>(null);

  if (blocked) gesture.current = null;

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const swipe = gesture.current;
    if (blocked || !swipe || swipe.id !== event.pointerId || phase.current !== "running") return;
    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    const action: Action = horizontal ? (dx < 0 ? "left" : "right") : dy < 0 ? "jump" : "slide";
    if (swipe.last === action && horizontal) {
      // Follow the farthest point so a reversal never pays for the rest of the previous swipe.
      swipe.x = event.clientX;
      swipe.y = event.clientY;
      return;
    }
    const distance = horizontal ? Math.abs(dx) : Math.abs(dy);
    const minimum = horizontal && swipe.last ? Math.max(8, threshold * 0.5) : threshold;
    if (distance < minimum) return;
    swipe.x = event.clientX;
    swipe.y = event.clientY;
    if (swipe.last === action) return;
    swipe.last = action;
    actions.current.push(action);
  }

  function clear(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id === event.pointerId) gesture.current = null;
  }

  return {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (blocked || phase.current !== "running" || gesture.current || event.button !== 0) return;
      if (
        event.target instanceof Element &&
        event.target.closest("button, a, input, select, textarea, [data-hud-control]")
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
