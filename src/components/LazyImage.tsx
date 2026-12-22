import React, { useState, useEffect } from "react";

export interface LazyImageProps {
  src?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>["referrerPolicy"];
  loading?: "lazy" | "eager";
  fallbackSrc?: string;
  /** Band restaurant jaisi haalat: load ke baad bhi halki grey/dhundli. */
  dimmed?: boolean;
}

// Local fallback: external Unsplash slow net par khud late aata tha, is liye
// pic gayab lagti thi. Apni site ki pic foran cache se aati hai.
const DEFAULT_FALLBACK = "/images/dishes/biryani.jpg";

/**
 * Blur-up tasveer: load hone tak chamakta skeleton (shimmer), phir tasveer
 * dhundli se saaf (350ms, sirf opacity + halka blur — index.css
 * .lazy-blur-img). Khali safed jagah kabhi nahi dikhti.
 */
export const LazyImage: React.FC<LazyImageProps> = ({
  src,
  alt,
  className = "",
  imgClassName = "",
  referrerPolicy = "no-referrer",
  loading = "lazy",
  fallbackSrc = DEFAULT_FALLBACK,
  dimmed = false,
}) => {
  const [imgSrc, setImgSrc] = useState<string>(src || fallbackSrc);
  const [loaded, setLoaded] = useState<boolean>(false);
  const [errored, setErrored] = useState<boolean>(false);

  useEffect(() => {
    setImgSrc(src || fallbackSrc);
    setErrored(false);
    setLoaded(false);
  }, [src, fallbackSrc]);

  const handleError = () => {
    if (!errored && fallbackSrc && imgSrc !== fallbackSrc) {
      setErrored(true);
      setImgSrc(fallbackSrc);
    } else {
      setLoaded(true);
    }
  };

  return (
    <div className={`relative overflow-hidden bg-[#EBEBF2] dark:bg-[#1D1D26] ${className}`}>
      {!loaded && (
        <div aria-hidden="true" className="absolute inset-0 skeleton-box" />
      )}
      <img
        ref={(el) => {
          // Cache se aayi pic ka onLoad kabhi kabhi miss ho jata hai aur pic
          // opacity-0 par atki rehti hai (gayab lagti hai) — complete check
          // se foran show kar do.
          if (el && el.complete && el.naturalWidth > 0 && !loaded) {
            setLoaded(true);
          }
        }}
        src={imgSrc}
        alt={alt}
        loading={loading}
        decoding="async"
        referrerPolicy={referrerPolicy}
        onLoad={() => setLoaded(true)}
        onError={handleError}
        data-loaded={loaded ? "true" : "false"}
        data-dim={dimmed ? "true" : undefined}
        className={`lazy-blur-img w-full h-full object-cover ${imgClassName}`}
      />
    </div>
  );
};

export default LazyImage;
