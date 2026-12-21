import React, { useState, useEffect } from "react";

export interface LazyImageProps {
  src?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>["referrerPolicy"];
  loading?: "lazy" | "eager";
  fallbackSrc?: string;
}

// Local fallback: external Unsplash slow net par khud late aata tha, is liye
// pic gayab lagti thi. Apni site ki pic foran cache se aati hai.
const DEFAULT_FALLBACK = "/images/dishes/biryani.jpg";

export const LazyImage: React.FC<LazyImageProps> = ({
  src,
  alt,
  className = "",
  imgClassName = "",
  referrerPolicy = "no-referrer",
  loading = "lazy",
  fallbackSrc = DEFAULT_FALLBACK,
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
    <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-100 via-slate-200/70 to-slate-100 animate-pulse"
        />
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
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          loaded ? "opacity-100" : "opacity-0"
        } ${imgClassName}`}
      />
    </div>
  );
};

export default LazyImage;
