export type CategoryId =
  | "academics"
  | "food"
  | "errands"
  | "tech"
  | "design"
  | "notes"
  | "events"
  | "other";

export const CATEGORIES: { id: CategoryId; label: string; emoji: string }[] = [
  { id: "academics", label: "Academics", emoji: "📚" },
  { id: "food", label: "Food run", emoji: "🍔" },
  { id: "errands", label: "Errands", emoji: "🏃" },
  { id: "tech", label: "Tech help", emoji: "💻" },
  { id: "design", label: "Design", emoji: "🎨" },
  { id: "notes", label: "Notes/Books", emoji: "📖" },
  { id: "events", label: "Events", emoji: "🎉" },
  { id: "other", label: "Other", emoji: "✨" },
];

export const CATEGORY_MAP: Record<string, { label: string; emoji: string }> =
  Object.fromEntries(CATEGORIES.map((c) => [c.id, { label: c.label, emoji: c.emoji }]));

export const getCategory = (id?: string | null) =>
  (id && CATEGORY_MAP[id]) || CATEGORY_MAP.other;
