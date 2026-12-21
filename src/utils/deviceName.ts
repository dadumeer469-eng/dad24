// Login device naam (owner instruction 21 Dec 2026): admin panel me pata
// chale user kis device se login hua tha. navigator.userAgent se chhota sa
// naam banta hai — koi library nahi. Misal: "SM-A145F (Chrome)",
// "Redmi Note 11 (Chrome)", "iPhone (Safari)", "Windows PC (Edge)".
export function getLoginDeviceName(): string {
  try {
    const ua = navigator.userAgent || "";

    let browser = "";
    if (/Edg\//.test(ua)) browser = "Edge";
    else if (/OPR\/|Opera/.test(ua)) browser = "Opera";
    else if (/SamsungBrowser/.test(ua)) browser = "Samsung Browser";
    else if (/Firefox\//.test(ua)) browser = "Firefox";
    else if (/Chrome\//.test(ua)) browser = "Chrome";
    else if (/Safari\//.test(ua)) browser = "Safari";

    let device = "";
    if (/Android/i.test(ua)) {
      // "(Linux; Android 13; SM-A145F)" ya "(Linux; Android 12; Redmi Note 11 Build/...)"
      const m = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^;)]*)?[;)]/i);
      const model = (m?.[1] || "").trim();
      // Chrome ke naye reduced UA me model ki jagah sirf "K" aata hai.
      device =
        model && model.length > 1 && !/^wv$/i.test(model)
          ? model
          : "Android Phone";
    } else if (/iPhone/i.test(ua)) {
      device = "iPhone";
    } else if (/iPad/i.test(ua)) {
      device = "iPad";
    } else if (/Windows/i.test(ua)) {
      device = "Windows PC";
    } else if (/Macintosh|Mac OS/i.test(ua)) {
      device = "Mac";
    } else if (/Linux/i.test(ua)) {
      device = "Linux PC";
    } else {
      device = "Unknown Device";
    }

    const label = browser ? `${device} (${browser})` : device;
    return label.slice(0, 60);
  } catch {
    return "Unknown Device";
  }
}
