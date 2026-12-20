"use client";
import { memo, useRef } from "react";
import { useInView } from "motion/react";

// Fixed positions keep the server and client render identical.
const dust = Array.from({ length: 54 }, (_, i) => {
  const size = 1 + ((i * 7) % 13) / 6;
  return (
    <i
      key={i}
      style={{
        left: ((i * 43.7) % 100) + "%",
        top: ((i * i * 1.27 + i * 13) % 100) + "%",
        width: size,
        height: size,
        animationDuration: 6 + (i % 9) + "s",
        animationDelay: -((i * 3.17) % 17) + "s",
      }}
    />
  );
});
export default memo(function Particles() {
  const field = useRef<HTMLDivElement>(null);
  const visible = useInView(field);
  return (
    <div
      className="particles"
      ref={field}
      aria-hidden="true"
      data-active={visible}
    >
      {dust}
    </div>
  );
});
