"use client";

import { useCallback, useState } from "react";

const DEFAULT_WIDTH = 1000;
const MIN_HEIGHT = 170;

export function useChartSize(maxHeight: number) {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const ref = useCallback((container: HTMLDivElement | null) => {
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      const nextWidth = Math.floor(entry.contentRect.width);
      if (nextWidth > 0) setWidth(nextWidth);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const height = Math.min(maxHeight, Math.max(MIN_HEIGHT, Math.round(width * maxHeight / DEFAULT_WIDTH)));
  return { ref, width, height };
}
