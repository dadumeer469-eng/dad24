import React, { useCallback, useEffect, useRef, useState } from "react";

/**
 * Dadu-only lock (user, 22 Dec 2026).
 *
 * Dadu Food sirf Dadu city ke liye hai. Site khulte hi GPS se check hota
 * hai ke banda Dadu ke andar hai ya nahi:
 *  - Andar hai  -> site bilkul waisi hi chalti hai (result 6 ghante save,
 *                  dobara dobara location nahi mangi jati).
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
const CACHE_KEY = "dadu_city_gate_v1";
const CACHE_MS = 6 * 60 * 60 * 1000; // 6 ghante

type GateState =
  | "checking"
  | "needTap"
  | "inside"
  | "outside"
  | "denied"
  | "unavailable";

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
    return (
      saved.inside === true &&
      typeof saved.at === "number" &&
      Date.now() - saved.at < CACHE_MS
    );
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
    // storage band ho to har dafa check hoga, site phir bhi chalegi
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
    if (readCacheInside()) return "inside";
    return "checking";
  });
  const startedRef = useRef(false);

  const checkLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("unavailable");
      return;
    }
    setState("checking");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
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
          saveCacheInside();
          setState("inside");
        } else {
          clearCache();
          setState("outside");
        }
      },
      (err) => {
        if (err && err.code === 1) {
          // PERMISSION_DENIED
          setState("denied");
        } else {
          // POSITION_UNAVAILABLE / TIMEOUT — dobara try ka rasta khula hai
          setState("unavailable");
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  useEffect(() => {
    if (state !== "checking" || startedRef.current) return;
    startedRef.current = true;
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
    permissions
      .query({ name: "geolocation" })
      .then((perm: { state?: string }) => {
        if (perm.state === "granted") {
          checkLocation();
        } else if (perm.state === "denied") {
          setState("denied");
        } else {
          setState("needTap");
        }
      })
      .catch(() => setState("needTap"));
  }, [state, checkLocation]);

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

        <p
          style={{
            marginTop: 18,
            fontSize: 12.5,
            lineHeight: 1.55,
            color: "#8a7a82",
          }}
        >
          Aap ki location sirf ye check karne ke liye use hoti hai ke aap Dadu
          city me hain ya nahi. Ye kahin save ya share nahi hoti.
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
