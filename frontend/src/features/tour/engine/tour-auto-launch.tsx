"use client";

import { useEffect, useRef } from "react";

import type { TourId } from "../types/tour.types";
import { resolveTourIdForContext } from "./tour-resolve";

const AUTO_START_DELAY_MS = 600;
const AUTO_START_RETRY_MS = 300;
const AUTO_START_MAX_ATTEMPTS = 30;

type TourAutoLaunchProps = {
  pathname: string;
  modalTourId: TourId | null;
  isOpen: boolean;
  startTour: (tourId: TourId) => void;
  /** Bump to re-run auto-launch (e.g. tab change within the same route). */
  relaunchKey?: string | number;
};

export function TourAutoLaunch({
  pathname,
  modalTourId,
  isOpen,
  startTour,
  relaunchKey = 0,
}: TourAutoLaunchProps) {
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const startTourRef = useRef(startTour);
  startTourRef.current = startTour;

  const lastAutoLaunchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    lastAutoLaunchKeyRef.current = null;
  }, [pathname]);

  useEffect(() => {
    if (isOpen) return;

    let cancelled = false;
    let attempts = 0;
    let retryTimer: number | undefined;

    const attempt = () => {
      if (cancelled || isOpenRef.current) return;

      const tourId = resolveTourIdForContext(pathname, modalTourId);
      if (!tourId) {
        attempts += 1;
        if (attempts < AUTO_START_MAX_ATTEMPTS) {
          retryTimer = window.setTimeout(attempt, AUTO_START_RETRY_MS);
        }
        return;
      }

      const launchKey = `${pathname}|${modalTourId ?? ""}|${tourId}|${relaunchKey}`;
      if (lastAutoLaunchKeyRef.current === launchKey) return;
      lastAutoLaunchKeyRef.current = launchKey;

      startTourRef.current(tourId);
    };

    const startTimer = window.setTimeout(attempt, AUTO_START_DELAY_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [isOpen, modalTourId, pathname, relaunchKey]);

  return null;
}
