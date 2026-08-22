import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";

const faqs = [
  {
    q: "Who can use PaidSheet?",
    a: "PaidSheet is currently built for DTU students. Everyone on the platform is a student on campus — no outsiders, no random numbers.",
  },
  {
    q: "What is a Bachelor and a Hustler?",
    a: "A Bachelor is a student who posts a task. A Hustler is a student who completes it. You can switch between both roles anytime from your profile.",
  },
  {
    q: "How is the price decided?",
    a: "The Bachelor sets a budget when posting. Hustlers place their own bids, and the Bachelor picks the bid that works best for them.",
  },
  {
    q: "What kind of tasks work best?",
    a: "Small campus tasks: PPT design, Excel data entry, handwritten notes, document collection, printing and delivery, and similar quick jobs.",
  },
  {
    q: "How do I know who I'm working with?",
    a: "Every task leaves a trail — profiles, ratings, reviews, task history and in-app conversations stay attached to each user.",
  },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="divide-y divide-hairline border-y border-hairline">
      {faqs.map((f, i) => (
        <div key={f.q}>
          <button
            onClick={() => setOpen(open === i ? null : i)}
            className="flex w-full items-center justify-between gap-6 py-6 text-left"
          >
            <span className="text-lg font-medium tracking-tight text-foreground sm:text-xl">
              {f.q}
            </span>
            <span
              className={`shrink-0 text-xl text-muted-foreground transition-transform duration-300 ${
                open === i ? "rotate-45" : ""
              }`}
            >
              +
            </span>
          </button>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden"
              >
                <p className="max-w-2xl pb-6 text-base leading-relaxed text-muted-foreground">
                  {f.a}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}
