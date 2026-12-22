import React, { useCallback, useEffect, useRef, useState } from "react";
import { isInAppBrowser } from "../utils/orderLocation";

export { isMetaInAppBrowser } from "../utils/orderLocation";

/**
 * Dadu-only lock (user, 22 Dec 2026).
 *
 * Dadu Food sirf Dadu city ke liye hai. Site khulte hi GPS se check hota
 * hai ke banda Dadu ke andar hai ya nahi:
 *  - Andar hai  -> site bilkul waisi hi chalti hai. Ek baar Dadu confirm
 *                  ho jaye to result us device par hamesha ke liye save
 *                  ho jata hai (localStorage, koi expiry nahi) aur phir
 *                  kabhi location nahi poochhi jati — sirf pehli baar
 *                  check hota hai, taake baar baar check ka load na pare.
 *  - Bahir hai  -> menu/items/login kuch nahi dikhta, sirf saaf page.
 *                  App render hi nahi hoti, is liye Firebase catalog reads
 *                  bhi nahi hote aur load bachta hai.
 *  - GPS deny / na mile -> koi jhoota bypass button nahi; location on
 *                  karke dobara try ka saaf rasta diya jata hai.
 *
 * /admin is lock se bahir hai taake malik kahin se bhi admin khol sake.
 * /restaurant bhi lock se bahir hai taake restaurant wala kahin se bhi
 * apni ID se login kar sake (panel login ke baghair kuch nahi dikhata).
 * Search/social bots ko bhi page milta hai (SEO ko nahi chhedna) — asal
 * rok insaan ke browser par location se hai.
 *
 * Facebook / Instagram / Messenger ke in-app browser (WebView) me location
 * permission ka prompt aksar aata hi nahi aur na hi callback wapas aata
 * hai, is liye ad se aane wala customer "Location check ho rahi hai"
 * spinner par atak kar wapas chala jata tha (Chrome me sab sahi tha).
 * Is liye sirf in-app browsers me location intezaar ke baghair site seedha
 * khol di jati hai. Chrome / normal browser me Dadu-only lock bilkul
 * waisa hi rehta hai.
 *
 * Normal browser me bhi spinner kabhi hamesha nahi ghoomta: geolocation
 * ka sakht timeout hai aur us ke upar overall watchdog timer hai. Agar
 * permission prompt ya Permissions API latak jaye to screen Roman Urdu
 * rehnumai (location on karo / Chrome me kholo) aur retry button par
 * aage barh jati hai.
 *
 * Location sirf sheher check ke liye use hoti hai; coordinates kahin save
 * ya share nahi hote. Cache me sirf "andar hai + time" rakha jata hai.
 */

// Dadu city center (ad targeting wala pin) aur radius.
// 12 km poora Dadu sheher + aas paas ke mohallay cover karta hai, lekin
// Larkana (~80 km) aur Hyderabad (~200 km) saaf bahir rehte hain.
const DADU_CENTER = { latitude: 26.7305, longitude: 67.7679 };
const DADU_RADIUS_KM = 12;
// Kamzor GPS fix par kinare wale Dadu bande ko rokna nahi: accuracy ka
// faida zyada se zyada 2 km tak diya jata hai.
const MAX_ACCURACY_CREDIT_KM = 2;
// Ek baar Dadu confirm = is device par hamesha ke liye yaad. Koi expiry
// nahi, dobara location check bilkul nahi. Key wahi purani rakhi hai
// taake jin devices par pehle se confirm save hai, un ko ek baar bhi
// dobara check na karna pare.
const CACHE_KEY = "dadu_city_gate_v1";
// Sakht timeout: is se zyada spinner kabhi nahi ghoomta.
const GEO_TIMEOUT_MS = 7000;
// Overall watchdog: permission prompt / Permissions API latak jaye aur
// koi callback hi na aaye to bhi itni der me rehnumai wali screen aa
// jati hai.
const WATCHDOG_MS = 8000;

type GateState =
  | "checking"
  | "needTap"
  | "inside"
  | "outside"
  | "denied"
  | "unavailable"
  | "timeout";

function distanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isAdminRoute(): boolean {
  try {
    const p = window.location.pathname.replace(/^\/+|\/+$/g, "");
    return p === "admin" || p === "restaurant";
  } catch {
    return false;
  }
}

function isSearchBot(): boolean {
  try {
    return /googlebot|bingbot|duckduckbot|baiduspider|yandexbot|applebot|petalbot|facebookexternalhit|twitterbot|linkedinbot|whatsapp|telegrambot|slackbot|discordbot/i.test(
      navigator.userAgent || "",
    );
  } catch {
    return false;
  }
}

function readCacheInside(): boolean {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw) as { inside?: boolean; at?: number };
    // Hamesha ke liye: ek baar confirm, to expiry check bilkul nahi.
    return saved.inside === true;
  } catch {
    return false;
  }
}

function saveCacheInside() {
  try {
    // Sirf "andar hai + time" — coordinates save nahi hote.
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ inside: true, at: Date.now() }),
    );
  } catch {
    // storage band ho to ye device yaad nahi rakh sakega; site phir bhi
    // chalegi, agli dafa sirf ek aur check ho jayega.
  }
}

function clearCache() {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // ignore
  }
}

export default function DaduOnlyGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const [state, setState] = useState<GateState>(() => {
    if (typeof window === "undefined") return "checking";
    if (isAdminRoute() || isSearchBot()) return "inside";
    // Facebook/Instagram/Messenger in-app browser: permission prompt
    // aata hi nahi, is liye intezaar ke baghair seedha site kholo.
    // Ye Dadu confirm nahi hai, is liye permanent cache me save NAHI
    // karte — Chrome me pehli dafa asal check waisa hi hoga.
    if (isInAppBrowser()) return "inside";
    // Ek baar Dadu confirm ho chuka hai to hamesha ke liye khula hai,
    // dobara location check bilkul nahi.
    if (readCacheInside()) return "inside";
    return "checking";
  });
  const startedRef = useRef(false);
  const attemptRef = useRef(0);
  const watchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  // Overall watchdog: jo bhi latke (permission prompt, Permissions API,
  // geolocation callback), itni der me spinner khatam aur rehnumai +
  // retry wali screen aa jati hai. Attempt number purane/late callbacks
  // ko rokta hai taake screen achanak idhar udhar na badle.
  const armWatchdog = useCallback(
    (attempt: number) => {
      clearWatchdog();
      watchdogRef.current = setTimeout(() => {
        watchdogRef.current = null;
        if (attemptRef.current !== attempt) return;
        attemptRef.current += 1; // late callback ab ignore hoga
        setState("timeout");
      }, WATCHDOG_MS);
    },
    [clearWatchdog],
  );

  const checkLocation = useCallback(() => {
    if (isInAppBrowser()) {
      setState("inside");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("unavailable");
      return;
    }
    const attempt = attemptRef.current + 1;
    attemptRef.current = attempt;
    setState("checking");
    armWatchdog(attempt);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (attemptRef.current !== attempt) return;
        clearWatchdog();
        const km = distanceKm(
          pos.coords.latitude,
          pos.coords.longitude,
          DADU_CENTER.latitude,
          DADU_CENTER.longitude,
        );
        const accuracyKm = Math.min(
          (pos.coords.accuracy || 0) / 1000,
          MAX_ACCURACY_CREDIT_KM,
        );
        if (km - accuracyKm <= DADU_RADIUS_KM) {
          // Sirf yehi asal confirmation hamesha ke liye save hoti hai.
          saveCacheInside();
          setState("inside");
        } else {
          clearCache();
          setState("outside");
        }
      },
      (err) => {
        if (attemptRef.current !== attempt) return;
        clearWatchdog();
        if (err && err.code === 1) {
          // PERMISSION_DENIED
          setState("denied");
        } else if (err && err.code === 3) {
          // TIMEOUT — rehnumai + retry, spinner khatam
          setState("timeout");
        } else {
          // POSITION_UNAVAILABLE — dobara try ka rasta khula hai
          setState("unavailable");
        }
      },
      {
        enableHighAccuracy: false,
        timeout: GEO_TIMEOUT_MS,
        maximumAge: 60000,
      },
    );
  }, [armWatchdog, clearWatchdog]);

  useEffect(() => {
    if (state !== "checking" || startedRef.current) return;
    startedRef.current = true;
    if (isInAppBrowser()) {
      setState("inside");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("unavailable");
      return;
    }
    // Permission pehle se mili hui hai to khamoshi se check; abhi mangni
    // hai to pehle samjha kar button diya jata hai taake banda ghalti se
    // "Block" na daba de. Permissions API na ho (kuch iOS) to bhi button.
    const permissions = (navigator as any).permissions;
    if (!permissions?.query) {
      setState("needTap");
      return;
    }
    const attempt = attemptRef.current + 1;
    attemptRef.current = attempt;
    armWatchdog(attempt);
    permissions
      .query({ name: "geolocation" })
      .then((perm: { state?: string }) => {
        if (attemptRef.current !== attempt) return;
        if (perm.state === "granted") {
          // checkLocation apna naya watchdog laga dega.
          checkLocation();
        } else if (perm.state === "denied") {
          clearWatchdog();
          setState("denied");
        } else {
          clearWatchdog();
          setState("needTap");
        }
      })
      .catch(() => {
        if (attemptRef.current !== attempt) return;
        clearWatchdog();
        setState("needTap");
      });
  }, [state, checkLocation, armWatchdog, clearWatchdog]);

  // Component band ho to timer saaf kar do.
  useEffect(() => {
    return () => {
      clearWatchdog();
    };
  }, [clearWatchdog]);

  if (state === "inside") return <>{children}</>;

  const retry = () => {
    clearCache();
    checkLocation();
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        background:
          "linear-gradient(180deg, #E21B70 0%, #E21B70 34%, #fff7fa 34.1%, #fff7fa 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px 16px",
        boxSizing: "border-box",
        fontFamily: "inherit",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          borderRadius: 24,
          boxShadow: "0 18px 45px rgba(160, 10, 80, 0.22)",
          maxWidth: 420,
          width: "100%",
          padding: "30px 24px 24px",
          textAlign: "center",
          boxSizing: "border-box",
        }}
      >
        <img
          src="/logo.png"
          alt="Dadu Food"
          width={84}
          height={84}
          style={{
            width: 84,
            height: 84,
            objectFit: "contain",
            borderRadius: 20,
            margin: "0 auto 14px",
            display: "block",
          }}
        />
        <div
          style={{
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: 1.5,
            color: "#E21B70",
            textTransform: "uppercase",
            marginBottom: 6,
          }}
        >
          Dadu Food
        </div>

        {state === "checking" && (
          <>
            <h1 style={titleStyle}>Location check ho rahi hai…</h1>
            <p style={bodyStyle}>
              Dadu Food sirf Dadu city ke liye hai. Ek lamha ruken, hum confirm
              kar rahe hain ke aap Dadu me hain.
            </p>
            <div
              aria-hidden="true"
              style={{
                width: 38,
                height: 38,
                margin: "18px auto 6px",
                borderRadius: "50%",
                border: "4px solid #ffd3e6",
                borderTopColor: "#E21B70",
                animation: "daduGateSpin 0.8s linear infinite",
              }}
            />
            <style>{"@keyframes daduGateSpin{to{transform:rotate(360deg)}}"}</style>
          </>
        )}

        {state === "needTap" && (
          <>
            <h1 style={titleStyle}>Dadu Food sirf Dadu city ke liye hai</h1>
            <p style={bodyStyle}>
              Menu dekhne aur order karne ke liye location on karein, taake
              confirm ho jaye ke aap Dadu city me hain. Location ke baghair
              site nahi khulegi, kyunki ye service sirf Dadu ke liye hai.
            </p>
            <button type="button" onClick={checkLocation} style={buttonStyle}>
              📍 Location on karein
            </button>
          </>
        )}

        {state === "outside" && (
          <>
            <h1 style={titleStyle}>
              Maaf karein, ye service sirf Dadu city ke liye hai
            </h1>
            <p style={bodyStyle}>
              Aap ki location Dadu city se bahir lag rahi hai, is liye menu
              nahi dikhaya ja sakta. Agar aap Dadu me hi hain to mobile ka GPS
              on karke dobara check karein.
            </p>
            <button type="button" onClick={retry} style={buttonStyle}>
              Dobara location check karein
            </button>
          </>
        )}

        {state === "denied" && (
          <>
            <h1 style={titleStyle}>Location band hai</h1>
            <p style={bodyStyle}>
              Dadu Food sirf Dadu city ke liye hai, is liye location ke baghair
              site nahi khul sakti. Browser ke address bar me lock / settings
              wale nishan par tap karke is site ke liye{" "}
              <strong>Location: Allow</strong> karein, phir neeche wala button
              dabayein.
            </p>
            <button type="button" onClick={retry} style={buttonStyle}>
              Phir se koshish karein
            </button>
          </>
        )}

        {state === "unavailable" && (
          <>
            <h1 style={titleStyle}>Location nahi mil rahi</h1>
            <p style={bodyStyle}>
              Mobile ka GPS on karein aur ho sake to khuli jagah par khare ho
              kar dobara koshish karein. Dadu Food sirf Dadu city ke liye hai,
              is liye location confirm hue baghair menu nahi khulta.
            </p>
            <button type="button" onClick={retry} style={buttonStyle}>
              Dobara koshish karein
            </button>
          </>
        )}

        {state === "timeout" && (
          <>
            <h1 style={titleStyle}>Location check me der ho rahi hai</h1>
            <p style={bodyStyle}>
              Mobile ki <strong>Location / GPS on</strong> karein aur jab
              browser poochhe to <strong>Allow</strong> dabayein, phir neeche
              wala button dabayein. Agar aap Facebook ya Instagram ke andar
              se aaye hain aur phir bhi na khule, to upar wale menu se ye
              link <strong>Chrome browser me khol</strong> kar koshish
              karein — wahan location sahi confirm hoti hai.
            </p>
            <button type="button" onClick={retry} style={buttonStyle}>
              Dobara koshish karein
            </button>
          </>
        )}

        <p
          style={{
            marginTop: 18,
            fontSize: 12.5,
            lineHeight: 1.55,
            color: "#8a7a82",
          }}
        >
          Aap ki location sirf ek baar ye check karne ke liye use hoti hai ke
          aap Dadu city me hain ya nahi. Coordinates kahin save ya share nahi
          hote — sirf ye yaad rehta hai ke Dadu confirm ho chuka hai, taake
          dobara location na poochhi jaye.
        </p>
        <p
          style={{
            marginTop: 8,
            fontSize: 12.5,
            lineHeight: 1.55,
            color: "#8a7a82",
          }}
        >
          Dadu me khana shaam 3:00 baje se milta hai — Puff &amp; Stuff Cafe
          3:00 PM se raat 1:00 baje tak, D Pizza Food 4:00 PM se raat 12:00 baje tak,
          The Zavii&apos;s Cafe shaam 6:00 baje se raat 3:00 baje tak (Pakistan time).
        </p>
      </div>
    </div>
  );
}

const titleStyle: React.CSSProperties = {
  fontSize: 21,
  lineHeight: 1.3,
  fontWeight: 800,
  color: "#2b1220",
  margin: "0 0 10px",
};

const bodyStyle: React.CSSProperties = {
  fontSize: 15,
  lineHeight: 1.65,
  color: "#5c4753",
  margin: 0,
};

const buttonStyle: React.CSSProperties = {
  marginTop: 20,
  width: "100%",
  minHeight: 52,
  border: "none",
  borderRadius: 999,
  background: "#E21B70",
  color: "#ffffff",
  fontSize: 16,
  fontWeight: 800,
  cursor: "pointer",
  padding: "13px 20px",
  boxShadow: "0 10px 24px rgba(226, 27, 112, 0.35)",
};
