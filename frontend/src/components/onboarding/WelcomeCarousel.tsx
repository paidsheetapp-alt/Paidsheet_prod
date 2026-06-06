import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/Brand";
import { ArrowRight, BadgeCheck, GraduationCap, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

const slides = [
  {
    icon: GraduationCap,
    title: "Built for DTU",
    body: "An exclusive marketplace just for Delhi Technological University students. No outsiders, no noise.",
  },
  {
    icon: Wallet,
    title: "Earn by helping",
    body: "Got skills in DSA, design, or assignments? Help juniors & classmates and get paid — on your terms.",
  },
  {
    icon: BadgeCheck,
    title: "Get help, instantly",
    body: "Stuck on a viva, lab record, or errand? Post a task and a verified DTU peer picks it up in minutes.",
  },
];

export const WelcomeCarousel = ({ onContinue }: { onContinue: () => void }) => {
  const [i, setI] = useState(0);
  const isLast = i === slides.length - 1;
  const Slide = slides[i];
  const Icon = Slide.icon;

  return (
    <div className="flex min-h-dvh flex-col px-6 py-8 animate-fade-in">
      <header className="flex items-center justify-between">
        <Wordmark className="text-2xl" />
        {!isLast && (
          <button
            onClick={onContinue}
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Skip
          </button>
        )}
      </header>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div key={i} className="animate-scale-in flex flex-col items-center gap-8 max-w-sm">
          <div className="relative">
            <div className="absolute inset-0 rounded-full bg-gradient-gold opacity-20 blur-3xl" />
            <div className="relative flex h-32 w-32 items-center justify-center rounded-full bg-gradient-gold-soft border border-primary/20">
              <Icon className="h-14 w-14 text-primary" strokeWidth={1.5} />
            </div>
          </div>
          <div className="space-y-3">
            <h2 className="font-display text-4xl font-bold tracking-tight">{Slide.title}</h2>
            <p className="text-base leading-relaxed text-muted-foreground">{Slide.body}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-center gap-2">
          {slides.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setI(idx)}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300",
                idx === i ? "w-8 bg-gradient-gold" : "w-1.5 bg-muted",
              )}
              aria-label={`Go to slide ${idx + 1}`}
            />
          ))}
        </div>

        <Button
          size="lg"
          onClick={() => (isLast ? onContinue() : setI(i + 1))}
          className="h-14 w-full rounded-2xl bg-gradient-gold text-base font-semibold text-primary-foreground shadow-gold hover:opacity-95"
        >
          {isLast ? "Get started" : "Next"}
          <ArrowRight className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
};
