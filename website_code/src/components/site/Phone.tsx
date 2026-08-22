import { motion } from "motion/react";
import type { ReactNode } from "react";

type PhoneProps = {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  children?: ReactNode;
};

/**
 * Realistic phone mockup. The screenshot keeps its native aspect ratio
 * (object-contain) and is never cropped or stretched.
 */
export function Phone({ src, alt, className = "", priority, children }: PhoneProps) {
  return (
    <div className={`relative ${className}`}>
      <div className="relative rounded-[2.6rem] border border-hairline bg-ink p-[0.55rem] shadow-phone">
        <div className="relative overflow-hidden rounded-[2.1rem] bg-ink">
          <div className="absolute left-1/2 top-2 z-10 h-[1.35rem] w-[35%] -translate-x-1/2 rounded-full bg-ink" />
          <img
            src={src}
            alt={alt}
            width={608}
            height={1312}
            loading={priority ? "eager" : "lazy"}
            className="block h-auto w-full object-contain"
          />
        </div>
      </div>
      <div className="pointer-events-none absolute -right-[1px] top-[22%] h-16 w-[2px] rounded-full bg-hairline" />
      {children}
    </div>
  );
}

export function FloatingCard({
  title,
  meta,
  className = "",
  delay = 0,
}: {
  title: string;
  meta: string;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.8, delay, ease: [0.22, 1, 0.36, 1] }}
      className={`absolute hidden rounded-xl border border-hairline bg-white/90 px-4 py-3 backdrop-blur-md md:block ${className}`}
    >
      <motion.div
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay }}
      >
        <p className="text-[0.8rem] font-medium tracking-tight text-foreground">{title}</p>
        <p className="mt-0.5 text-[0.75rem] text-muted-foreground">{meta}</p>
      </motion.div>
    </motion.div>
  );
}
