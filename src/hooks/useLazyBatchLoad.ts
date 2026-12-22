import { useState, useEffect, useRef, useCallback } from "react";

/**
 * Custom hook to implement lazy loading / infinite scrolling for lists.
 * Renders data in small batches (e.g. 12-15 items at a time) as the user scrolls down,
 * optimizing performance, reducing memory overhead, and saving Firebase Firestore reads.
 *
 * Glitch fix: pehle reset/observer sirf items.length par chalte thay.
 * Category/search badalne par tadaad wahi reh jaye to observer purane
 * hat chuke element par laga rehta tha aur aage ke items kabhi nahi
 * aate thay. Ab pehchan pehle/aakhri item se banti hai aur observer
 * callback-ref se asal sentinel se bandha hai.
 */
export function useLazyBatchLoad<T>(items: T[], batchSize: number = 12) {
  const [visibleCount, setVisibleCount] = useState<number>(batchSize);
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  const itemsLengthRef = useRef(items.length);
  itemsLengthRef.current = items.length;

  const idOf = (item: unknown): string => {
    const rec = item as { id?: unknown; name?: unknown } | null;
    return String(rec?.id ?? rec?.name ?? "");
  };
  const listKey = `${items.length}|${idOf(items[0])}|${idOf(items[items.length - 1])}`;

  const prevListKeyRef = useRef(listKey);
  useEffect(() => {
    if (prevListKeyRef.current !== listKey) {
      prevListKeyRef.current = listKey;
      setVisibleCount(batchSize);
    }
  }, [listKey, batchSize]);

  const hasMore = visibleCount < items.length;

  useEffect(() => {
    if (!hasMore || !sentinel) return;
    // Smooth fix: pehle har batch se pehle 100ms ki nakli deri + do extra
    // state changes (isLoadingMore on/off) hote thay — har batch par poori
    // App teen dafa re-render hoti thi aur items "aa rahe hain" par rukte
    // thay. Ab batch foran aata hai, aur sentinel 600px pehle hi trigger
    // ho jata hai taake cards screen par aane se pehle tayyar hon.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(prev + batchSize, itemsLengthRef.current),
          );
        }
      },
      { root: null, rootMargin: "600px", threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, sentinel, batchSize, visibleCount]);

  const observerTargetRef = useCallback((node: HTMLDivElement | null) => {
    setSentinel(node);
  }, []);

  return {
    visibleItems: items.slice(0, visibleCount),
    hasMore,
    visibleCount,
    totalCount: items.length,
    isLoadingMore: false,
    observerTargetRef,
    loadMore: () =>
      setVisibleCount((prev) => Math.min(prev + batchSize, items.length)),
  };
}

export default useLazyBatchLoad;
