"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

interface MarqueeProps {
  items: string[];
  /** Segundos que tarda en recorrer su propio ancho (velocidad de la cinta). */
  duration?: number;
  /**
   * Cuántos mensajes deben salir por la izquierda antes de que el siguiente
   * bloque empiece a entrar por la derecha. Entre bloques queda un espacio,
   * pero la barra nunca se vacía. Sin este valor los bloques van pegados.
   */
  entradaTras?: number;
}

/** Cinta animada al estilo de la página de Ship It. */
export function Marquee({ items, duration = 24, entradaTras }: MarqueeProps) {
  // Respeta a quien pidió "reducir movimiento" en su sistema operativo.
  const reduceMotion = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const block = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ block: number; gap: number } | null>(null);

  // Mide el bloque y calcula el espacio entre bloques: el siguiente aparece
  // en el borde derecho justo cuando solo quedan a la vista los mensajes que
  // siguen después de los primeros `entradaTras`.
  useLayoutEffect(() => {
    if (!box.current || !block.current) return;
    const measure = () => {
      const blockEl = block.current!;
      const children = Array.from(blockEl.children) as HTMLElement[];
      // children[0] es la estrella inicial; después vienen los mensajes.
      const messages = children.slice(1);
      const tail =
        entradaTras === undefined
          ? 0
          : messages.slice(entradaTras).reduce((sum, el) => sum + el.offsetWidth, 0);
      const gap =
        entradaTras === undefined ? 0 : Math.max(box.current!.offsetWidth - tail, 24);
      setSize({ block: blockEl.offsetWidth, gap });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [items, entradaTras]);

  const renderBlock = (copy: number) => (
    <div className="marquee-block" ref={copy === 0 ? block : undefined} key={copy}>
      {/* Cada bloque abre con una estrella, igual a las que separan los mensajes. */}
      <span className="marquee-item marquee-lead">
        <span className="marquee-star">★</span>
      </span>
      {items.map((item, i) => (
        <span className="marquee-item" key={i}>
          {item}
          <span className="marquee-star">★</span>
        </span>
      ))}
    </div>
  );

  // Un ciclo = un bloque + su espacio. Se mueve exactamente un ciclo: al
  // terminar, el bloque siguiente queda donde empezó el primero y el salto
  // no se nota.
  const cycle = size ? size.block + size.gap : 0;
  const seconds = size ? (duration * cycle) / size.block : duration;

  return (
    <div className="marquee" aria-label={items.join(", ")} ref={box}>
      <motion.div
        key={cycle}
        className="marquee-track"
        aria-hidden="true"
        style={{ gap: size?.gap ?? 0, visibility: size ? "visible" : "hidden" }}
        animate={size && !reduceMotion ? { x: [0, -cycle] } : undefined}
        transition={{ duration: seconds, ease: "linear", repeat: Infinity }}
      >
        {renderBlock(0)}
        {renderBlock(1)}
        {renderBlock(2)}
      </motion.div>
    </div>
  );
}
