import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";

const roles = {
  Bachelor: {
    title: "Post when you need something done.",
    body: "Create a task in seconds, set a budget, review incoming bids and pick the student you trust.",
    points: ["Post a task", "Compare bids", "Choose your Hustler"],
  },
  Hustler: {
    title: "Hustle when you want to earn.",
    body: "Browse tasks that match your skills, place a bid, deliver the work and build your rating.",
    points: ["Browse tasks", "Place a bid", "Get paid, get rated"],
  },
} as const;

type Role = keyof typeof roles;

export function RoleSwitch() {
  const [role, setRole] = useState<Role>("Bachelor");
  const data = roles[role];

  return (
    <div>
      <div className="inline-flex rounded-full border border-hairline bg-white p-1">
        {(Object.keys(roles) as Role[]).map((r) => (
          <button
            key={r}
            onClick={() => setRole(r)}
            className="relative rounded-full px-6 py-2.5 text-sm font-medium transition-colors"
          >
            {role === r && (
              <motion.span
                layoutId="role-pill"
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                className="absolute inset-0 rounded-full bg-gold"
              />
            )}
            <span
              className={`relative z-10 ${role === r ? "text-gold-foreground" : "text-muted-foreground"}`}
            >
              {r}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-8 min-h-[11rem]">
        <AnimatePresence mode="wait">
          <motion.div
            key={role}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <h3 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {data.title}
            </h3>
            <p className="mt-3 max-w-md text-base leading-relaxed text-muted-foreground">
              {data.body}
            </p>
            <ul className="mt-6 space-y-2.5">
              {data.points.map((p) => (
                <li key={p} className="flex items-center gap-3 text-sm text-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                  {p}
                </li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
