"use client";

import { useState, useSyncExternalStore } from "react";

import { Preloader } from "./Preloader";

const STORAGE_KEY = "has_seen_preloader";

const emptySubscribe = () => () => {};

export const PreloaderWrapper = () => {
  const [dismissed, setDismissed] = useState(false);

  // Server snapshot returns `false` (not seen -> render curtain on SSR).
  // Client snapshot reads `sessionStorage` immediately on hydration without an effect.
  const hasSeen = useSyncExternalStore(
    emptySubscribe,
    () => sessionStorage.getItem(STORAGE_KEY) === "true",
    () => false
  );

  const handleComplete = () => {
    sessionStorage.setItem(STORAGE_KEY, "true");
    setDismissed(true);
  };

  if (hasSeen || dismissed) return null;

  return <Preloader onComplete={handleComplete} />;
};
