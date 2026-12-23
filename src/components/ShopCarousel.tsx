import { useEffect, useRef, type ReactNode } from "react";

export function ShopCarousel({ children, label }: { children: ReactNode; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const drag = useRef({ id: -1, start: 0, last: 0, time: 0, speed: 0, moved: false });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return <div
    ref={track}
    aria-label={label}
    role="region"
    tabIndex={0}
    className="mt-3 flex gap-3 overflow-x-auto overscroll-x-contain px-1 py-3 select-none"
    onPointerDown={e => {
      cancelAnimationFrame(frame.current);
      drag.current.moved = false;
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      drag.current = { id: e.pointerId, start: e.clientX, last: e.clientX, time: e.timeStamp, speed: 0, moved: false };
    }}
    onPointerMove={e => {
      const d = drag.current;
      if (d.id !== e.pointerId || !(e.buttons & 1)) return;
      if (!d.moved && Math.abs(e.clientX - d.start) < 5) return;
      if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
      d.moved = true;
      const delta = d.last - e.clientX;
      d.speed = Math.max(-3, Math.min(3, delta / Math.max(8, e.timeStamp - d.time)));
      e.currentTarget.scrollLeft += delta;
      d.last = e.clientX;
      d.time = e.timeStamp;
    }}
    onPointerUp={e => {
      const d = drag.current;
      if (d.id !== e.pointerId) return;
      d.id = -1;
      if (!d.moved || e.timeStamp - d.time > 90 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      let speed = d.speed;
      let last = performance.now();
      const list = e.currentTarget;
      const glide = (now: number) => {
        const dt = Math.min(now - last, 40);
        last = now;
        const old = list.scrollLeft;
        list.scrollLeft += speed * dt;
        speed *= Math.exp(-dt / 180);
        if (Math.abs(speed) > 0.04 && old !== list.scrollLeft) frame.current = requestAnimationFrame(glide);
      };
      frame.current = requestAnimationFrame(glide);
    }}
    onPointerCancel={() => { drag.current.id = -1; }}
    onClickCapture={e => {
      if (e.detail && drag.current.moved) { e.preventDefault(); e.stopPropagation(); }
      drag.current.moved = false;
    }}
  >{children}</div>;
}
