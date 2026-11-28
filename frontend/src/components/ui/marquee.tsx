"use client";

import { motion, useReducedMotion } from "motion/react";

interface MarqueeProps {
  items: string[];
  /** Segundos que tarda en recorrer una vuelta completa. */
  duration?: number;
}

/**
 * Cinta animada que se desplaza sin fin, al estilo de la página de Ship It.
 *
 * Truco: se pinta la lista DOS veces seguidas y se mueve el bloque de 0 a
 * -50 %. Al llegar a la mitad, la segunda copia queda justo donde empezó la
 * primera, así que el salto de vuelta al inicio no se nota.
 */
export function Marquee({ items, duration = 24 }: MarqueeProps) {
  // Respeta a quien pidió "reducir movimiento" en su sistema operativo.
  const reduceMotion = useReducedMotion();
  const row = [...items, ...items];

  return (
    <div className="marquee" aria-label={items.join(", ")}>
      <motion.div
        className="marquee-track"
        aria-hidden="true"
        animate={reduceMotion ? undefined : { x: ["0%", "-50%"] }}
        transition={{ duration, ease: "linear", repeat: Infinity }}
      >
        {row.map((item, i) => (
          <span className="marquee-item" key={i}>
            {item}
            <span className="marquee-star">★</span>
          </span>
        ))}
      </motion.div>
    </div>
  );
}
