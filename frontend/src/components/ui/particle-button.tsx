import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { cn } from "@/lib/utils";

interface Particle {
  id: number;
  angle: number;
  distance: number;
  size: number;
  color: string;
}

const PARTICLE_COLORS = ["#ff3333", "#ffea00", "#0066ff", "#000000"];

interface ParticleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  triggerBurstKey?: number;
  children: React.ReactNode;
}

/**
 * Kokonut-inspired ParticleButton adapted for Neo-Brutalist square pixel bursts.
 */
export function ParticleButton({
  triggerBurstKey = 0,
  className,
  children,
  onClick,
  ...props
}: ParticleButtonProps) {
  const [particles, setParticles] = React.useState<Particle[]>([]);

  const spawnParticles = React.useCallback(() => {
    const batch: Particle[] = Array.from({ length: 14 }, (_, idx) => ({
      id: Date.now() + idx,
      angle: (idx / 14) * Math.PI * 2 + (Math.random() * 0.35 - 0.175),
      distance: 42 + Math.random() * 44,
      size: 6 + Math.floor(Math.random() * 5),
      color: PARTICLE_COLORS[idx % PARTICLE_COLORS.length],
    }));
    setParticles(batch);
    window.setTimeout(() => setParticles([]), 650);
  }, []);

  React.useEffect(() => {
    if (triggerBurstKey > 0) {
      spawnParticles();
    }
  }, [triggerBurstKey, spawnParticles]);

  return (
    <div className="relative inline-flex w-full items-center justify-center overflow-visible">
      <AnimatePresence>
        {particles.map((particle) => {
          const targetX = Math.cos(particle.angle) * particle.distance;
          const targetY = Math.sin(particle.angle) * particle.distance;
          return (
            <motion.span
              key={particle.id}
              initial={{ x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 }}
              animate={{
                x: targetX,
                y: targetY,
                scale: 0.4,
                opacity: 0,
                rotate: 90,
              }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              style={{
                width: particle.size,
                height: particle.size,
                backgroundColor: particle.color,
              }}
              className="pointer-events-none absolute z-30 border border-border"
            />
          );
        })}
      </AnimatePresence>

      <button
        type="button"
        onClick={(e) => {
          onClick?.(e);
        }}
        className={cn("relative z-10 w-full", className)}
        {...props}
      >
        {children}
      </button>
    </div>
  );
}
