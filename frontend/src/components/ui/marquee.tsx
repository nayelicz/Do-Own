"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

interface MarqueeProps {
  items: string[];
  /** Segundos que tarda en recorrer una vuelta (velocidad de la cinta). */
  duration?: number;
  /**
   * Segundos de espera entre pasadas. Si se indica, los mensajes entran por
   * la derecha, salen todos por la izquierda, la cinta queda vacía ese tiempo
   * y vuelven a pasar. Sin este valor la cinta corre sin parar.
   */
  pausa?: number;
}

/** Cinta animada al estilo de la página de Ship It. */
export function Marquee({ items, duration = 24, pausa }: MarqueeProps) {
  // Respeta a quien pidió "reducir movimiento" en su sistema operativo.
  const reduceMotion = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ box: number; track: number } | null>(null);

  // Con pausa necesitamos medir: la cinta debe empezar fuera, a la derecha,
  // y terminar fuera, a la izquierda.
  useLayoutEffect(() => {
    if (pausa === undefined || !box.current || !track.current) return;
    const measure = () =>
      setSize({ box: box.current!.offsetWidth, track: track.current!.scrollWidth });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [pausa, items]);

  const label = items.join(", ");
  const content = (list: string[]) =>
    list.map((item, i) => (
      <span className="marquee-item" key={i}>
        {item}
        <span className="marquee-star">★</span>
      </span>
    ));

  // --- Con pausa: una sola pasada completa, espera y repite ---
  if (pausa !== undefined) {
    // Misma velocidad que la versión continua: recorre su propio ancho en
    // `duration` segundos, más lo que mide la caja para entrar desde fuera.
    const seconds = size ? (duration * (size.box + size.track)) / size.track : duration;
    return (
      <div className="marquee" aria-label={label} ref={box}>
        <motion.div
          key={size ? `${size.box}-${size.track}` : "midiendo"}
          ref={track}
          className="marquee-track"
          aria-hidden="true"
          style={{ visibility: size ? "visible" : "hidden" }}
          initial={{ x: size?.box ?? 0 }}
          animate={
            size && !reduceMotion
              ? { x: [size.box, -size.track] }
              : { x: reduceMotion ? 0 : size?.box ?? 0 }
          }
          transition={{
            duration: seconds,
            ease: "linear",
            repeat: Infinity,
            repeatDelay: pausa,
          }}
        >
          {/* La pasada abre con una estrella, igual a las que separan los mensajes. */}
          <span className="marquee-item marquee-lead">
            <span className="marquee-star">★</span>
          </span>
          {content(items)}
        </motion.div>
      </div>
    );
  }

  // --- Sin pausa: la lista se pinta dos veces y se mueve de 0 a -50 % ---
  return (
    <div className="marquee" aria-label={label}>
      <motion.div
        className="marquee-track"
        aria-hidden="true"
        animate={reduceMotion ? undefined : { x: ["0%", "-50%"] }}
        transition={{ duration, ease: "linear", repeat: Infinity }}
      >
        {content([...items, ...items])}
      </motion.div>
    </div>
  );
}
