import { createFileRoute } from "@tanstack/react-router";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";

import { Nav } from "@/components/site/Nav";
import { Reveal } from "@/components/site/Reveal";
import { Phone, FloatingCard } from "@/components/site/Phone";
import { RoleSwitch } from "@/components/site/RoleSwitch";
import { Faq } from "@/components/site/Faq";

import logoMark from "@/assets/logo-mark.png";
import screenBrowse from "@/assets/screen-browse.png";
import screenTasks from "@/assets/screen-tasks.png";
import screenChat from "@/assets/screen-chat.png";
import screenProfile from "@/assets/screen-profile.png";
import screenNotifications from "@/assets/screen-notifications.png";
import campus from "@/assets/campus.jpg";
import students from "@/assets/students.jpg";
import messageChaos from "@/assets/message-chaos.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "PaidSheet — Campus tasks. Simplified." },
      {
        name: "description",
        content:
          "PaidSheet is a campus task marketplace for DTU students. Post a task, get bids, choose a Hustler and get it done — without the WhatsApp chaos.",
      },
      { property: "og:title", content: "PaidSheet — Campus tasks. Simplified." },
      {
        property: "og:description",
        content:
          "Post a task. Find someone to do it. Get it done. A dedicated marketplace for students to post, discover and complete campus tasks.",
      },
    ],
  }),
  component: Landing,
});

const gallery = [
  { label: "Browse", src: screenBrowse },
  { label: "Tasks", src: screenTasks },
  { label: "Chats", src: screenChat },
  { label: "Profile", src: screenProfile },
  { label: "Notifications", src: screenNotifications },
];

const steps = [
  { n: "01", t: "Post", d: "Bachelor creates a task, adds details and sets a budget." },
  { n: "02", t: "Bid", d: "Hustlers browse tasks and place their bids." },
  { n: "03", t: "Choose", d: "Bachelor compares bids and selects the right Hustler." },
  { n: "04", t: "Coordinate", d: "Both users chat, complete the task and close the loop." },
];

function Landing() {
  const campusRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: campusRef,
    offset: ["start end", "end start"],
  });
  const campusY = useTransform(scrollYProgress, [0, 1], ["-6%", "6%"]);

  return (
    <div id="top" className="bg-background">
      <Nav />

      <main>
        {/* HERO */}
        <section className="px-6 pb-24 pt-36 sm:pt-44">
          <div className="mx-auto max-w-5xl text-center">
            <Reveal>
              <h1 className="text-[clamp(2.75rem,8vw,6rem)] font-extrabold leading-[0.95] tracking-[-0.04em] text-foreground">
                Campus tasks.
                <br />
                Simplified.
              </h1>
            </Reveal>
            <Reveal delay={0.1}>
              <p className="mx-auto mt-7 max-w-xl text-lg leading-relaxed text-muted-foreground">
                Post a task. Find someone to do it. Get it done — without the WhatsApp chaos.
              </p>
            </Reveal>
            <Reveal delay={0.18}>
              <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="#get-started"
                  className="rounded-full bg-primary px-7 py-3.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-85"
                >
                  Get Started
                </a>
                <a
                  href="#how-it-works"
                  className="rounded-full border border-hairline bg-white px-7 py-3.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  See how it works
                </a>
              </div>
            </Reveal>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 60 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1.2, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative mx-auto mt-20 max-w-3xl"
          >
            <Phone
              src={screenBrowse}
              alt="PaidSheet app browse screen showing campus tasks with bids"
              priority
              className="mx-auto w-[16rem] sm:w-[19rem]"
            >
              <FloatingCard
                title="PPT Design"
                meta="₹300"
                delay={0.5}
                className="-left-40 top-24 lg:-left-56"
              />
              <FloatingCard
                title="Excel Data Entry"
                meta="₹200"
                delay={0.7}
                className="-right-40 top-56 lg:-right-56"
              />
              <FloatingCard
                title="Notes Writing"
                meta="₹250"
                delay={0.9}
                className="-left-32 bottom-24 lg:-left-44"
              />
            </Phone>
          </motion.div>
        </section>

        {/* SECTION 2 — PROBLEM */}
        <section id="why" className="px-6 py-28 sm:py-36">
          <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-2 lg:items-center lg:gap-20">
            <Reveal>
              <div className="overflow-hidden rounded-2xl">
                <img
                  src={students}
                  alt="Two students working together on a laptop on campus steps"
                  width={1280}
                  height={1600}
                  loading="lazy"
                  className="h-full w-full object-cover saturate-[0.85]"
                />
              </div>
            </Reveal>
            <div>
              <Reveal>
                <h2 className="text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.05] tracking-[-0.035em] text-foreground">
                  Your campus runs on messaging.
                  <br />
                  Your tasks shouldn't have to.
                </h2>
              </Reveal>
              <div className="mt-12 space-y-10">
                {[
                  {
                    t: "Too many messages",
                    d: "Important task posts disappear between unrelated conversations.",
                  },
                  {
                    t: "Too many numbers",
                    d: "You end up dealing with people you don't know.",
                  },
                  {
                    t: "Too many missed opportunities",
                    d: "Hustlers can miss good tasks because the message was buried.",
                  },
                ].map((item, i) => (
                  <Reveal key={item.t} delay={i * 0.08}>
                    <div className="border-l border-hairline pl-6">
                      <h3 className="text-lg font-semibold tracking-tight text-foreground">
                        {item.t}
                      </h3>
                      <p className="mt-2 max-w-md leading-relaxed text-muted-foreground">
                        {item.d}
                      </p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3 — MEET PAIDSHEET */}
        <section className="px-6 py-28 sm:py-36">
          <div className="mx-auto max-w-3xl text-center">
            <Reveal>
              <h2 className="text-[clamp(2.5rem,6vw,4.5rem)] font-extrabold tracking-[-0.04em] text-foreground">
                Meet PaidSheet.
              </h2>
            </Reveal>
            <Reveal delay={0.08}>
              <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
                A dedicated marketplace for students to post, discover and complete campus tasks.
              </p>
            </Reveal>
          </div>
          <Reveal delay={0.12} y={48}>
            <div className="relative mx-auto mt-20 max-w-3xl">
              <Phone
                src={screenBrowse}
                alt="PaidSheet browse screen with open campus tasks"
                className="mx-auto w-[16rem] sm:w-[19rem]"
              >
                <FloatingCard
                  title="New bid received"
                  meta="Excel Data Entry · ₹200"
                  delay={0.3}
                  className="-right-44 top-32 lg:-right-60"
                />
                <FloatingCard
                  title="Document Collection"
                  meta="₹150"
                  delay={0.5}
                  className="-left-40 bottom-40 lg:-left-52"
                />
              </Phone>
            </div>
          </Reveal>
        </section>

        {/* SECTION 4 — HOW IT WORKS */}
        <section id="how-it-works" className="px-6 py-28 sm:py-36">
          <div className="mx-auto max-w-6xl">
            <Reveal>
              <h2 className="max-w-2xl text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.05] tracking-[-0.035em] text-foreground">
                From task to done.
                <br />
                In four simple steps.
              </h2>
            </Reveal>

            <div className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-hairline bg-hairline sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <Reveal key={s.n} delay={i * 0.07} className="bg-background">
                  <div className="h-full bg-white p-8">
                    <span className="text-sm font-semibold text-gold">{s.n}</span>
                    <h3 className="mt-6 text-xl font-semibold tracking-tight text-foreground">
                      {s.t}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <div className="mt-16 grid gap-10 sm:grid-cols-3">
              {[
                { src: screenBrowse, alt: "Browsing and bidding on tasks in PaidSheet" },
                { src: screenTasks, alt: "Tracking posted tasks and bids in PaidSheet" },
                { src: screenChat, alt: "Coordinating a task over chat in PaidSheet" },
              ].map((p, i) => (
                <Reveal key={p.alt} delay={i * 0.1}>
                  <Phone src={p.src} alt={p.alt} className="mx-auto w-[13rem]" />
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 5 — BEFORE / AFTER */}
        <section id="features" className="px-6 py-28 sm:py-36">
          <div className="mx-auto max-w-6xl">
            <div className="grid gap-14 lg:grid-cols-2 lg:gap-16">
              <Reveal>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Before PaidSheet
                </p>
                <h3 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  Important tasks get buried.
                </h3>
                <div className="mt-8 overflow-hidden rounded-2xl border border-hairline bg-white">
                  <img
                    src={messageChaos}
                    alt="A crowded group chat where one message is lost among many"
                    width={1200}
                    height={1408}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
              </Reveal>
              <Reveal delay={0.1}>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold">
                  With PaidSheet
                </p>
                <h3 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  Everything stays organized.
                </h3>
                <div className="mt-8 flex justify-center rounded-2xl border border-hairline bg-secondary px-6 py-10">
                  <Phone
                    src={screenBrowse}
                    alt="The organized PaidSheet task feed"
                    className="w-[14rem]"
                  />
                </div>
              </Reveal>
            </div>
            <Reveal delay={0.15}>
              <p className="mt-20 text-center text-[clamp(1.5rem,3.5vw,2.5rem)] font-semibold tracking-[-0.03em] text-foreground">
                Less noise. More opportunities.
              </p>
            </Reveal>
          </div>
        </section>

        {/* SECTION 6 — NEVER MISS A TASK */}
        <section className="bg-ink px-6 py-28 sm:py-36">
          <div className="mx-auto grid max-w-6xl gap-16 lg:grid-cols-2 lg:items-center">
            <div>
              <Reveal>
                <h2 className="text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.05] tracking-[-0.035em] text-ink-foreground">
                  The task you wanted shouldn't disappear.
                </h2>
              </Reveal>
              <Reveal delay={0.08}>
                <p className="mt-6 max-w-md text-lg leading-relaxed text-ink-muted">
                  Get notified when someone bids on your task, when your bid is selected, and when
                  something needs your attention.
                </p>
              </Reveal>
              <div className="mt-10 space-y-3">
                {[
                  { t: "New bid received", m: "Excel Data Entry · ₹200" },
                  { t: "Your bid was accepted", m: "PPT Design · ₹300" },
                ].map((n, i) => (
                  <Reveal key={n.t} delay={0.15 + i * 0.12}>
                    <div className="max-w-sm rounded-xl border border-white/10 bg-white/[0.04] px-5 py-4">
                      <p className="text-sm font-medium text-ink-foreground">{n.t}</p>
                      <p className="mt-1 text-sm text-ink-muted">{n.m}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
            <Reveal delay={0.1} y={48}>
              <Phone
                src={screenNotifications}
                alt="PaidSheet notifications screen showing bid activity"
                className="mx-auto w-[15rem] sm:w-[17rem]"
              />
            </Reveal>
          </div>
        </section>

        {/* SECTION 7 — SWITCH ROLES */}
        <section id="students" className="px-6 py-28 sm:py-36">
          <div className="mx-auto grid max-w-6xl gap-16 lg:grid-cols-2 lg:items-center">
            <div>
              <Reveal>
                <h2 className="text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.05] tracking-[-0.035em] text-foreground">
                  Need help?
                  <br />
                  Or want to earn?
                </h2>
              </Reveal>
              <Reveal delay={0.06}>
                <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground">
                  You're not locked into one side of the marketplace.
                </p>
              </Reveal>
              <Reveal delay={0.12}>
                <div className="mt-10">
                  <RoleSwitch />
                </div>
              </Reveal>
            </div>
            <Reveal delay={0.1} y={48}>
              <Phone
                src={screenProfile}
                alt="PaidSheet profile screen with the Bachelor and Hustler role switch"
                className="mx-auto w-[15rem] sm:w-[17rem]"
              />
            </Reveal>
          </div>
        </section>

        {/* SECTION 8 — TRUST */}
        <section className="bg-ink px-6 py-28 sm:py-36">
          <div className="mx-auto grid max-w-6xl gap-16 lg:grid-cols-2 lg:items-center">
            <Reveal y={48}>
              <Phone
                src={screenProfile}
                alt="PaidSheet profile showing ratings, reviews and task history"
                className="mx-auto w-[15rem] sm:w-[17rem]"
              />
            </Reveal>
            <div>
              <Reveal>
                <h2 className="text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.05] tracking-[-0.035em] text-ink-foreground">
                  Every task leaves a trail.
                </h2>
              </Reveal>
              <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-2">
                {[
                  "Ratings",
                  "Reviews",
                  "Task history",
                  "User profiles",
                  "In-app conversations",
                  "Completed tasks",
                ].map((f, i) => (
                  <Reveal key={f} delay={i * 0.05}>
                    <div className="h-full bg-ink px-5 py-5 text-sm text-ink-foreground">{f}</div>
                  </Reveal>
                ))}
              </div>
              <Reveal delay={0.15}>
                <p className="mt-10 max-w-md text-lg leading-relaxed text-ink-muted">
                  Know who you're working with. Know what was agreed. Build credibility with every
                  task.
                </p>
              </Reveal>
            </div>
          </div>
        </section>

        {/* SECTION 9 — BUILT FOR DTU */}
        <section className="px-6 py-28 sm:py-36">
          <div ref={campusRef} className="mx-auto max-w-6xl">
            <div className="relative overflow-hidden rounded-3xl">
              <motion.img
                style={{ y: campusY }}
                src={campus}
                alt="Students walking through a modern Indian university campus"
                width={1920}
                height={1088}
                loading="lazy"
                className="h-[26rem] w-full scale-110 object-cover saturate-[0.7] sm:h-[34rem]"
              />
              <div className="absolute inset-0 flex items-center p-5 sm:p-12">
                <Reveal>
                  <div className="max-w-lg rounded-2xl bg-white/85 p-8 backdrop-blur-md sm:p-12">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={logoMark}
                        alt="PaidSheet logo"
                        width={24}
                        height={24}
                        loading="lazy"
                        className="h-6 w-6 rounded-md"
                      />
                      <span className="text-sm font-extrabold tracking-tight text-foreground">
                        PaidSheet
                      </span>
                    </div>
                    <h2 className="mt-6 text-[clamp(1.9rem,3.5vw,2.75rem)] font-bold leading-[1.05] tracking-[-0.035em] text-foreground">
                      Built for DTU.
                      <br />
                      Built around students.
                    </h2>
                    <p className="mt-5 leading-relaxed text-muted-foreground">
                      No outsiders. No unnecessary noise. Just students helping students get things
                      done.
                    </p>
                  </div>
                </Reveal>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 10 — PRODUCT SHOWCASE */}
        <section className="py-28 sm:py-36">
          <div className="mx-auto max-w-6xl px-6">
            <Reveal>
              <h2 className="max-w-2xl text-[clamp(2rem,4.5vw,3.25rem)] font-bold leading-[1.05] tracking-[-0.035em] text-foreground">
                Everything you need.
                <br />
                Nothing you don't.
              </h2>
            </Reveal>
          </div>
          <div className="mt-16 overflow-x-auto scroll-smooth pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex w-max gap-8 px-6 lg:px-[max(1.5rem,calc((100vw-72rem)/2))]">
              {gallery.map((g, i) => (
                <Reveal key={g.label} delay={i * 0.06}>
                  <figure className="w-[13rem] shrink-0 sm:w-[15rem]">
                    <Phone src={g.src} alt={`PaidSheet ${g.label} screen`} />
                    <figcaption className="mt-5 text-center text-sm font-medium text-muted-foreground">
                      {g.label}
                    </figcaption>
                  </figure>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="px-6 py-28 sm:py-36">
          <div className="mx-auto max-w-4xl">
            <Reveal>
              <h2 className="text-[clamp(2rem,4.5vw,3.25rem)] font-bold tracking-[-0.035em] text-foreground">
                Questions.
              </h2>
            </Reveal>
            <Reveal delay={0.08}>
              <div className="mt-12">
                <Faq />
              </div>
            </Reveal>
          </div>
        </section>

        {/* SECTION 11 — FINAL CTA */}
        <section id="get-started" className="px-6 py-32 sm:py-44">
          <div className="mx-auto max-w-3xl text-center">
            <Reveal>
              <h2 className="text-[clamp(2.5rem,7vw,5rem)] font-extrabold leading-[0.98] tracking-[-0.04em] text-foreground">
                Your next task
                <br />
                starts here.
              </h2>
            </Reveal>
            <Reveal delay={0.08}>
              <p className="mt-6 text-lg text-muted-foreground">
                Find someone. Get it done. Move on.
              </p>
            </Reveal>
            <Reveal delay={0.14}>
              <div className="mt-10 flex flex-col items-center gap-4">
                <a
                  href="#top"
                  className="rounded-full bg-gold px-8 py-4 text-sm font-semibold text-gold-foreground transition-opacity hover:opacity-90"
                >
                  Get PaidSheet →
                </a>
                <a
                  href="#top"
                  className="text-sm font-medium text-foreground underline-offset-4 hover:underline"
                >
                  Download for Android
                </a>
                <p className="text-sm text-muted-foreground">Coming soon to iOS</p>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline px-6 py-16">
        <div className="mx-auto grid max-w-6xl gap-10 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
          <div>
            <div className="flex items-center gap-2.5">
              <img
                src={logoMark}
                alt="PaidSheet logo"
                width={28}
                height={28}
                loading="lazy"
                className="h-7 w-7 rounded-lg"
              />
              <span className="text-base font-extrabold tracking-tight text-foreground">
                PaidSheet
              </span>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">Campus tasks. Simplified.</p>
          </div>
          <ul className="flex flex-wrap gap-x-8 gap-y-3">
            {["How it works", "Features", "FAQ", "Privacy", "Terms", "Contact"].map((l) => (
              <li key={l}>
                <a
                  href={
                    l === "How it works"
                      ? "#how-it-works"
                      : l === "Features"
                        ? "#features"
                        : l === "FAQ"
                          ? "#faq"
                          : "#top"
                  }
                  className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {l}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <p className="mx-auto mt-12 max-w-6xl text-xs text-muted-foreground">© 2026 PaidSheet</p>
      </footer>
    </div>
  );
}
