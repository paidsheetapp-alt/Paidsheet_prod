// Demo backend: sessionStorage-backed marketplace simulation.
// Provides tasks, bids, conversations, messages + fake users + auto-replies.

export const DEMO_USER_ID = "demo-user";

type Profile = {
  id: string;
  full_name: string;
  branch: string;
  year: string;
  bio?: string | null;
  role?: string;
};

export type DemoTask = {
  id: string;
  asker_id: string;
  title: string;
  description: string | null;
  base_amount: number;
  status: "open" | "assigned" | "completed" | "cancelled";
  accepted_bid_id: string | null;
  created_at: string;
};

export type DemoBid = {
  id: string;
  task_id: string;
  doer_id: string;
  amount: number;
  message: string | null;
  status: "pending" | "accepted" | "rejected";
  created_at: string;
};

export type DemoConversation = {
  id: string;
  task_id: string;
  bid_id: string;
  asker_id: string;
  doer_id: string;
  created_at: string;
};

export type DemoMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
};

type DB = {
  profiles: Record<string, Profile>;
  tasks: DemoTask[];
  bids: DemoBid[];
  conversations: DemoConversation[];
  messages: DemoMessage[];
};

const KEY = "demo_db_v1";

const FAKE_USERS: Profile[] = [
  { id: "fake-aarav", full_name: "Aarav Sharma", branch: "Computer Science (COE)", year: "3rd Year", role: "both", bio: "DSA nerd, can help with C++/Python assignments." },
  { id: "fake-priya", full_name: "Priya Verma", branch: "Information Technology (IT)", year: "2nd Year", role: "both", bio: "Web dev, React + Node." },
  { id: "fake-rohan", full_name: "Rohan Mehta", branch: "Electronics & Communication (ECE)", year: "4th Year", role: "both", bio: "Circuits, MATLAB, signals." },
  { id: "fake-isha", full_name: "Isha Kapoor", branch: "Mechanical Engineering (ME)", year: "3rd Year", role: "both", bio: "CAD/SolidWorks, thermo." },
  { id: "fake-kabir", full_name: "Kabir Singh", branch: "Mathematics & Computing (MCE)", year: "2nd Year", role: "both", bio: "Math + ML, can tutor." },
];

const seedTasks = (): DemoTask[] => {
  const now = Date.now();
  return [
    { id: "seed-1", asker_id: "fake-aarav", title: "Need help with DSA assignment (linked lists)", description: "5 problems on linked lists, due tomorrow. Need clean C++ code + comments.", base_amount: 150, status: "open", accepted_bid_id: null, created_at: new Date(now - 1000 * 60 * 30).toISOString() },
    { id: "seed-2", asker_id: "fake-priya", title: "Build a small landing page in React", description: "One page, hero + 3 sections. Tailwind ok. Design provided.", base_amount: 400, status: "open", accepted_bid_id: null, created_at: new Date(now - 1000 * 60 * 60 * 2).toISOString() },
    { id: "seed-3", asker_id: "fake-isha", title: "SolidWorks part — pulley assembly", description: "3 parts + 1 assembly. .sldprt + .sldasm needed.", base_amount: 300, status: "open", accepted_bid_id: null, created_at: new Date(now - 1000 * 60 * 60 * 5).toISOString() },
    { id: "seed-4", asker_id: "fake-kabir", title: "Tutor me for 1 hr on probability (Bayes)", description: "Mid-sem prep. Voice call ok.", base_amount: 200, status: "open", accepted_bid_id: null, created_at: new Date(now - 1000 * 60 * 60 * 8).toISOString() },
    { id: "seed-5", asker_id: "fake-rohan", title: "MATLAB script for FFT plot", description: "Input csv → FFT → labelled plot. Should take 30 min for someone who knows.", base_amount: 250, status: "open", accepted_bid_id: null, created_at: new Date(now - 1000 * 60 * 60 * 12).toISOString() },
  ];
};

const load = (): DB => {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const profiles: Record<string, Profile> = {};
  FAKE_USERS.forEach((u) => (profiles[u.id] = u));
  const db: DB = { profiles, tasks: seedTasks(), bids: [], conversations: [], messages: [] };
  save(db);
  return db;
};

const save = (db: DB) => {
  try { sessionStorage.setItem(KEY, JSON.stringify(db)); } catch {}
};

// pub/sub
type Listener = () => void;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export const subscribe = (l: Listener) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const ensureMe = (db: DB) => {
  try {
    const raw = sessionStorage.getItem("demo_profile");
    const email = sessionStorage.getItem("demo_email") ?? "";
    if (raw) {
      const p = JSON.parse(raw);
      db.profiles[DEMO_USER_ID] = {
        id: DEMO_USER_ID,
        full_name: p.full_name,
        branch: p.branch,
        year: p.year,
        bio: p.bio,
        role: p.role,
      };
      (db.profiles[DEMO_USER_ID] as any)._email = email;
    }
  } catch {}
};

export const demoStore = {
  getMeId: () => DEMO_USER_ID,
  getMeEmail: () => sessionStorage.getItem("demo_email") ?? "",

  getProfile: (id: string): Profile | null => {
    const db = load();
    ensureMe(db);
    return db.profiles[id] ?? null;
  },

  getProfiles: (ids: string[]): Profile[] => {
    const db = load();
    ensureMe(db);
    return ids.map((id) => db.profiles[id]).filter(Boolean);
  },

  updateMyProfile: (patch: Partial<Profile>) => {
    const db = load();
    ensureMe(db);
    db.profiles[DEMO_USER_ID] = { ...db.profiles[DEMO_USER_ID], ...patch };
    const stored = sessionStorage.getItem("demo_profile");
    if (stored) {
      const p = JSON.parse(stored);
      sessionStorage.setItem("demo_profile", JSON.stringify({ ...p, ...patch }));
    }
    save(db);
    emit();
  },

  listOpenTasksForBrowse: (): DemoTask[] => {
    const db = load();
    const myBidTaskIds = new Set(db.bids.filter((b) => b.doer_id === DEMO_USER_ID).map((b) => b.task_id));
    return db.tasks
      .filter((t) => t.status === "open" && t.asker_id !== DEMO_USER_ID && !myBidTaskIds.has(t.id))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  listMyBids: (): (DemoBid & { task: DemoTask | null })[] => {
    const db = load();
    return db.bids
      .filter((b) => b.doer_id === DEMO_USER_ID)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((b) => ({ ...b, task: db.tasks.find((t) => t.id === b.task_id) ?? null }));
  },

  listMyTasks: (): DemoTask[] => {
    const db = load();
    return db.tasks
      .filter((t) => t.asker_id === DEMO_USER_ID)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  getTask: (id: string): DemoTask | null => {
    const db = load();
    return db.tasks.find((t) => t.id === id) ?? null;
  },

  createTask: (input: { title: string; description: string | null; base_amount: number }): DemoTask => {
    const db = load();
    const t: DemoTask = {
      id: `t-${Date.now()}`,
      asker_id: DEMO_USER_ID,
      title: input.title,
      description: input.description,
      base_amount: input.base_amount,
      status: "open",
      accepted_bid_id: null,
      created_at: new Date().toISOString(),
    };
    db.tasks.unshift(t);
    save(db);
    emit();
    // Schedule simulated incoming bids from 2 fake doers.
    simulateBidsOn(t.id);
    return t;
  },

  listBidsForTask: (taskId: string): DemoBid[] => {
    const db = load();
    return db.bids
      .filter((b) => b.task_id === taskId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  bidCountsForTasks: (taskIds: string[]): Record<string, number> => {
    const db = load();
    const counts: Record<string, number> = {};
    db.bids.forEach((b) => {
      if (taskIds.includes(b.task_id)) counts[b.task_id] = (counts[b.task_id] ?? 0) + 1;
    });
    return counts;
  },

  placeBid: (input: { task_id: string; amount: number; message: string | null }): { ok: boolean; error?: string } => {
    const db = load();
    const task = db.tasks.find((t) => t.id === input.task_id);
    if (!task) return { ok: false, error: "Task not found" };
    if (task.status !== "open") return { ok: false, error: "Task is no longer open" };
    if (task.asker_id === DEMO_USER_ID) return { ok: false, error: "Can't bid on your own task" };
    if (input.amount < task.base_amount) return { ok: false, error: `Bid must be ≥ ₹${task.base_amount}` };
    if (db.bids.some((b) => b.task_id === input.task_id && b.doer_id === DEMO_USER_ID)) {
      return { ok: false, error: "You already bid on this task" };
    }
    db.bids.unshift({
      id: `b-${Date.now()}`,
      task_id: input.task_id,
      doer_id: DEMO_USER_ID,
      amount: input.amount,
      message: input.message,
      status: "pending",
      created_at: new Date().toISOString(),
    });
    save(db);
    emit();
    // Simulate asker auto-accepting after a short delay so flow completes.
    setTimeout(() => simulateAcceptMyBid(input.task_id), 3500);
    return { ok: true };
  },

  acceptBid: (bidId: string): { ok: boolean; conversationId?: string; error?: string } => {
    const db = load();
    const bid = db.bids.find((b) => b.id === bidId);
    if (!bid) return { ok: false, error: "Bid not found" };
    const task = db.tasks.find((t) => t.id === bid.task_id);
    if (!task) return { ok: false, error: "Task not found" };
    if (task.asker_id !== DEMO_USER_ID) return { ok: false, error: "Only the asker can accept" };
    if (task.status !== "open") return { ok: false, error: "Task already assigned" };
    bid.status = "accepted";
    task.status = "assigned";
    task.accepted_bid_id = bid.id;
    const conv: DemoConversation = {
      id: `c-${Date.now()}`,
      task_id: task.id,
      bid_id: bid.id,
      asker_id: task.asker_id,
      doer_id: bid.doer_id,
      created_at: new Date().toISOString(),
    };
    db.conversations.unshift(conv);
    // greeting from the other side
    db.messages.push({
      id: `m-${Date.now()}`,
      conversation_id: conv.id,
      sender_id: bid.doer_id,
      content: "Hey! Thanks for accepting 🙌 When do you need it by?",
      image_url: null,
      created_at: new Date().toISOString(),
    });
    save(db);
    emit();
    return { ok: true, conversationId: conv.id };
  },

  listMyConversations: (): DemoConversation[] => {
    const db = load();
    return db.conversations
      .filter((c) => c.asker_id === DEMO_USER_ID || c.doer_id === DEMO_USER_ID)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  getConversation: (id: string): DemoConversation | null => {
    const db = load();
    return db.conversations.find((c) => c.id === id) ?? null;
  },

  listMessages: (conversationId: string): DemoMessage[] => {
    const db = load();
    return db.messages
      .filter((m) => m.conversation_id === conversationId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  },

  lastMessageByConv: (convIds: string[]): Record<string, DemoMessage | undefined> => {
    const db = load();
    const out: Record<string, DemoMessage | undefined> = {};
    convIds.forEach((id) => {
      const list = db.messages.filter((m) => m.conversation_id === id);
      out[id] = list[list.length - 1];
    });
    return out;
  },

  sendMessage: (input: { conversation_id: string; content?: string | null; image_url?: string | null }) => {
    const db = load();
    const conv = db.conversations.find((c) => c.id === input.conversation_id);
    if (!conv) return { ok: false, error: "Conversation not found" };
    const msg: DemoMessage = {
      id: `m-${Date.now()}`,
      conversation_id: input.conversation_id,
      sender_id: DEMO_USER_ID,
      content: input.content ?? null,
      image_url: input.image_url ?? null,
      created_at: new Date().toISOString(),
    };
    db.messages.push(msg);
    save(db);
    emit();
    // Auto-reply from the other party.
    setTimeout(() => simulateReply(input.conversation_id), 1800);
    return { ok: true };
  },
};

// --- simulations ---

const pickFake = (excludeIds: string[] = []): string => {
  const pool = FAKE_USERS.filter((u) => !excludeIds.includes(u.id));
  return pool[Math.floor(Math.random() * pool.length)].id;
};

const simulateBidsOn = (taskId: string) => {
  const delays = [2500, 5500];
  delays.forEach((delay, i) => {
    setTimeout(() => {
      const db = load();
      const task = db.tasks.find((t) => t.id === taskId);
      if (!task || task.status !== "open") return;
      const existingDoers = db.bids.filter((b) => b.task_id === taskId).map((b) => b.doer_id);
      const doerId = pickFake([DEMO_USER_ID, ...existingDoers]);
      if (!doerId) return;
      const bump = i === 0 ? 0 : Math.round(task.base_amount * 0.2);
      db.bids.unshift({
        id: `b-${Date.now()}-${i}`,
        task_id: taskId,
        doer_id: doerId,
        amount: Number(task.base_amount) + bump,
        message: i === 0 ? "I can do this — done similar work before." : "Available now, can deliver fast.",
        status: "pending",
        created_at: new Date().toISOString(),
      });
      save(db);
      emit();
    }, delay);
  });
};

const simulateAcceptMyBid = (taskId: string) => {
  const db = load();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || task.status !== "open") return;
  const myBid = db.bids.find((b) => b.task_id === taskId && b.doer_id === DEMO_USER_ID);
  if (!myBid) return;
  myBid.status = "accepted";
  task.status = "assigned";
  task.accepted_bid_id = myBid.id;
  const conv: DemoConversation = {
    id: `c-${Date.now()}`,
    task_id: task.id,
    bid_id: myBid.id,
    asker_id: task.asker_id,
    doer_id: DEMO_USER_ID,
    created_at: new Date().toISOString(),
  };
  db.conversations.unshift(conv);
  db.messages.push({
    id: `m-${Date.now()}`,
    conversation_id: conv.id,
    sender_id: task.asker_id,
    content: "Hey! Accepted your bid ✅ Let's discuss details here.",
    image_url: null,
    created_at: new Date().toISOString(),
  });
  save(db);
  emit();
};

const REPLIES = [
  "Got it, makes sense 👍",
  "Cool, sending you the file shortly.",
  "Ya that works. When do you need it?",
  "Awesome — let's go with that.",
  "Sounds good. I'll keep you posted.",
];

const simulateReply = (conversationId: string) => {
  const db = load();
  const conv = db.conversations.find((c) => c.id === conversationId);
  if (!conv) return;
  const otherId = conv.asker_id === DEMO_USER_ID ? conv.doer_id : conv.asker_id;
  db.messages.push({
    id: `m-${Date.now()}-r`,
    conversation_id: conversationId,
    sender_id: otherId,
    content: REPLIES[Math.floor(Math.random() * REPLIES.length)],
    image_url: null,
    created_at: new Date().toISOString(),
  });
  save(db);
  emit();
};
