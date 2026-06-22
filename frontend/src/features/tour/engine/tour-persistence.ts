import type { TourId } from "../types/tour.types";

const STORAGE_KEY = "aia-tour-seen";

type SeenTours = Partial<Record<TourId, boolean>>;

function readSeenTours(): SeenTours {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SeenTours;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSeenTours(seen: SeenTours) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seen));
  } catch {
    // Ignore quota / privacy mode errors.
  }
}

export function hasSeenTour(tourId: TourId): boolean {
  return Boolean(readSeenTours()[tourId]);
}

export function markTourSeen(tourId: TourId) {
  const seen = readSeenTours();
  if (seen[tourId]) return;
  writeSeenTours({ ...seen, [tourId]: true });
}
