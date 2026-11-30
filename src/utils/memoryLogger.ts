import { useEffect } from "react";

export function logMemoryUsage(_label?: string): void {
  // Lightweight no-op in production to keep UI clean and overhead zero
}

export function useMemoryMonitor(_label?: string): void {
  useEffect(() => {
    // Passive hook preserved for compatibility
  }, []);
}
