import { useEffect, useRef } from 'react';

/**
 * Implements Kestrel Kinetic System Layers 1–3:
 * 1. Smooth continuous linear 1px Cobalt Blue (#2563EB) hairline beams gliding along structural grid lines
 * 2. Pointer-tracking radial spotlight across the workspace canvas
 * 3. Subtle multi-plane parallax depth on scroll (GPU-composited translate3d only)
 */
export function KestrelBackdrop() {
  const spotlightRef = useRef<HTMLDivElement>(null);
  const gridPlaneBackRef = useRef<HTMLDivElement>(null);
  const gridPlaneFrontRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    let rafId = 0;

    const handlePointerMove = (event: PointerEvent) => {
      if (prefersReducedMotion || !spotlightRef.current) return;
      const x = event.clientX;
      const y = event.clientY;
      spotlightRef.current.style.background = `radial-gradient(640px circle at ${x}px ${y}px, var(--kestrel-spotlight), transparent 72%)`;
    };

    const handleScroll = () => {
      if (prefersReducedMotion) return;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const scrollY = window.scrollY;
        if (gridPlaneBackRef.current) {
          gridPlaneBackRef.current.style.transform = `translate3d(0, ${-(scrollY * 0.035)}px, 0)`;
        }
        if (gridPlaneFrontRef.current) {
          gridPlaneFrontRef.current.style.transform = `translate3d(0, ${-(scrollY * 0.07)}px, 0)`;
        }
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', handleScroll);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Layer 3 (Back Plane): Fine 64px architectural grid */}
      <div
        ref={gridPlaneBackRef}
        className="absolute -inset-24 will-change-transform"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--kestrel-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--kestrel-grid) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* Layer 3 (Front Plane): Major 256px structural grid lines */}
      <div
        ref={gridPlaneFrontRef}
        className="absolute -inset-24 opacity-65 will-change-transform"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--kestrel-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--kestrel-grid) 1px, transparent 1px)',
          backgroundSize: '256px 256px',
        }}
      />

      {/* Layer 1: Smooth constant-velocity 1px Cobalt Blue beams aligned to grid coordinates */}
      <div className="absolute inset-x-0 top-[128px] h-px overflow-hidden">
        <div
          className="kestrel-beam-x absolute left-0 top-0 h-px w-[300px] bg-gradient-to-r from-transparent via-[#2563EB]/80 to-transparent"
          style={{ animationDelay: '-2s', animationDuration: '15s' }}
        />
      </div>
      <div className="absolute inset-x-0 top-[384px] h-px overflow-hidden">
        <div
          className="kestrel-beam-x absolute left-0 top-0 h-px w-[340px] bg-gradient-to-r from-transparent via-[#2563EB]/60 to-transparent"
          style={{ animationDelay: '-9s', animationDuration: '19s' }}
        />
      </div>
      <div className="absolute inset-x-0 top-[640px] h-px overflow-hidden">
        <div
          className="kestrel-beam-x absolute left-0 top-0 h-px w-[280px] bg-gradient-to-r from-transparent via-[#2563EB]/55 to-transparent"
          style={{ animationDelay: '-5s', animationDuration: '17s' }}
        />
      </div>

      <div className="absolute inset-y-0 left-[256px] w-px overflow-hidden">
        <div
          className="kestrel-beam-y absolute left-0 top-0 h-[280px] w-px bg-gradient-to-b from-transparent via-[#2563EB]/65 to-transparent"
          style={{ animationDelay: '-4s', animationDuration: '18s' }}
        />
      </div>
      <div className="absolute inset-y-0 right-[256px] w-px overflow-hidden">
        <div
          className="kestrel-beam-y absolute left-0 top-0 h-[300px] w-px bg-gradient-to-b from-transparent via-[#2563EB]/55 to-transparent"
          style={{ animationDelay: '-11s', animationDuration: '21s' }}
        />
      </div>

      {/* Layer 2: Pointer-tracking radial spotlight */}
      <div
        ref={spotlightRef}
        className="absolute inset-0 transition-opacity duration-300"
        style={{
          background:
            'radial-gradient(640px circle at 50% 18%, var(--kestrel-spotlight), transparent 72%)',
        }}
      />
    </div>
  );
}
