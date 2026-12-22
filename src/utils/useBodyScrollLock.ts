import { useEffect } from "react";

/**
 * Sheet/modal khula ho to peeche wali page scroll na ho.
 * Band honay par purani value wapas lag jati hai, is liye
 * ek ke upar dusri sheet khulne par bhi lock nahi tootta.
 */
export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);
}
