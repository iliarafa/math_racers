import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * F1 Broadcast LED Starting Gantry. `lit` (0–5) controls how many light pods glow red.
 */
export function StartLights({ lit }: { lit: number }) {
  return (
    <div className="flex flex-col items-center select-none" data-testid="start-lights-gantry">
      {/* Overhead gantry support beam */}
      <div className="flex items-end justify-between w-48 md:w-72 px-6">
        <div className="w-2.5 h-5 bg-gradient-to-b from-zinc-700 to-zinc-900 rounded-t-sm border-x border-zinc-700/60" />
        <div className="w-2.5 h-5 bg-gradient-to-b from-zinc-700 to-zinc-900 rounded-t-sm border-x border-zinc-700/60" />
      </div>

      {/* Main carbon-dark light bar housing */}
      <div
        className="relative rounded-2xl px-4 py-4 md:px-7 md:py-6 border border-zinc-700/80 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
        style={{
          background: 'linear-gradient(180deg, #1a1a1f 0%, #09090b 65%, #121216 100%)',
        }}
      >
        {/* Subtle top specular strip */}
        <div className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />

        <div className="flex gap-2.5 md:gap-4 justify-center">
          {[1, 2, 3, 4, 5].map((light) => {
            const isOn = lit >= light;
            return (
              <div
                key={light}
                className="flex flex-col items-center gap-2 rounded-xl px-1.5 py-2 md:px-2.5 md:py-3 bg-black/75 border border-zinc-800/90 shadow-inner"
              >
                {/* Upper auxiliary lens (standard F1 dual-pod silhouette) */}
                <div
                  className={cn(
                    "w-3 h-3 md:w-4 md:h-4 rounded-full border transition-all duration-100",
                    isOn
                      ? "bg-red-500/85 border-red-400/80 shadow-[0_0_10px_rgba(239,68,68,0.75)]"
                      : "bg-zinc-900 border-zinc-800"
                  )}
                />
                {/* Primary main LED lamp */}
                <motion.div
                  initial={false}
                  animate={{
                    opacity: isOn ? 1 : 0.35,
                    scale: isOn ? 1.03 : 0.96,
                  }}
                  transition={{ duration: 0.08 }}
                  className={cn(
                    "relative w-10 h-10 md:w-16 md:h-16 rounded-full border-2 md:border-[3px] transition-all duration-100",
                    isOn
                      ? "border-red-400"
                      : "bg-zinc-900 border-zinc-800"
                  )}
                  style={
                    isOn
                      ? {
                          background: 'radial-gradient(circle at 38% 35%, #ff8a80 0%, #e10600 45%, #8b0000 100%)',
                          boxShadow:
                            '0 0 22px rgba(225, 6, 0, 0.9), 0 0 48px rgba(225, 6, 0, 0.45), inset 0 1px 6px rgba(255,255,255,0.45)',
                        }
                      : {
                          background: 'radial-gradient(circle at 38% 35%, #27272a 0%, #111114 75%)',
                        }
                  }
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Telemetry readout strip under the gantry */}
      <div
        className="mt-4 text-[10px] uppercase tracking-[0.3em] text-zinc-400 font-bold"
        style={{ fontFamily: 'Oxanium, sans-serif' }}
      >
        {lit === 0 ? 'Hold on the grid' : lit < 5 ? `Lights ${lit} / 5` : 'Stand by for lights out'}
      </div>
    </div>
  );
}
