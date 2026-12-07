"use client";

import { useState, useSyncExternalStore } from "react";

import { Preloader } from "./Preloader";

const STORAGE_KEY = "has_seen_preloader";

const emptySubscribe = () => () => {};

export const PreloaderWrapper = () => {
  const [dismissed, setDismissed] = useState(false);

  const hasSeen = useSyncExternalStore(
    emptySubscribe,
    () => sessionStorage.getItem(STORAGE_KEY) === "true",
    () => false
  );

  const handleComplete = () => {
    try {
      sessionStorage.setItem(STORAGE_KEY, "true");
      document.documentElement.dataset.preloaderSeen = "true";
    } catch {}
    setDismissed(true);
  };

  if (hasSeen || dismissed) return null;

  return (
    <div data-preloader>
      <Preloader onComplete={handleComplete} />
    </div>
  );
};
