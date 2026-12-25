import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { springSmooth, springSnappy, usePrefersReducedMotion } from "../utils/motion";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { useBackStackLayer } from "../hooks/useBackStack";
import {
  X,
  User,
  MapPin,
  CreditCard,
  Bell,
  Globe,
  Plus,
  Trash2,
  Check,
  Save,
  ShieldCheck,
} from "lucide-react";
import { doc, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { UserProfile } from "../types";
import {
  getSavedAddresses,
  saveRecentAddress,
  removeSavedAddress,
  SavedAddressEntry,
} from "../utils/savedAddresses";

interface CustomerSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onUserUpdated: (updated: UserProfile) => void;
  language: "en" | "ur";
  onLanguageChange: (lang: "en" | "ur") => void;
}

type SettingsTab = "profile" | "addresses" | "payments" | "notifications" | "language";

const PAYMENT_OPTIONS = [
  {
    id: "COD",
    label: "Cash on Delivery (COD)",
    desc: "Pay cash at your doorstep when your order arrives.",
  },
  {
    id: "COD",
    label: "COD (Ghulam Murtaza · 03277004471)",
    desc: "Transfer via COD and upload your receipt at checkout.",
  },
];

export const CustomerSettingsModal: React.FC<CustomerSettingsModalProps> = ({
  isOpen,
  onClose,
  user,
  onUserUpdated,
  language,
  onLanguageChange,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  useBackStackLayer(activeTab !== "profile", "settings-tab", () => setActiveTab("profile"));
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Addresses state
  const storageUid = user?.uid || "guest_local";
  const [addresses, setAddresses] = useState<SavedAddressEntry[]>([]);
  const [newLabel, setNewLabel] = useState<SavedAddressEntry["label"]>("Ghar");
  const [newAddress, setNewAddress] = useState("");
  const [newLandmark, setNewLandmark] = useState("");

  // Payment methods state (Cash on Delivery)
  const [preferredPayment, setPreferredPayment] = useState<string>(() => {
    const saved =
      localStorage.getItem("dadu_preferred_payment") ||
      user?.preferredPayment ||
      "COD";
    return saved === "Easypaisa" ? "Easypaisa" : "COD";
  });
  const [walletAccount, setWalletAccount] = useState<string>(
    () => localStorage.getItem("dadu_wallet_number") || user?.phone || ""
  );

  // Notification preferences state
  const [notifPrefs, setNotifPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem("dadu_notif_prefs");
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return (
      user?.notificationPrefs || {
        orderChimes: true,
        smsUpdates: true,
        promoAlerts: true,
      }
    );
  });

  useEffect(() => {
    if (isOpen) {
      setName(user?.name || "");
      setEmail(user?.email || "");
      setAddresses(getSavedAddresses(storageUid));
      setToast(null);
    }
  }, [isOpen, user, storageUid]);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = usePrefersReducedMotion();
  useFocusTrap(dialogRef, isOpen, onClose);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const persistUserPatch = async (
    patch: Partial<UserProfile>,
    successMsg: string
  ) => {
    setSaving(true);
    try {
      if (user?.uid) {
        await setDoc(doc(db, "users", user.uid), patch, { merge: true });
        onUserUpdated({ ...user, ...patch });
      }
      showToast(successMsg);
    } catch {
      showToast("Saved locally. Sign in to sync across devices.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    localStorage.setItem("dadu_user_name", name.trim());
    await persistUserPatch(
      { name: name.trim(), email: email.trim() },
      "Profile updated successfully!"
    );
  };

  const handleAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddress.trim()) return;
    const fullAddr = newLandmark.trim()
      ? `${newAddress.trim()} (Near ${newLandmark.trim()})`
      : newAddress.trim();
    const updated = saveRecentAddress(storageUid, fullAddr, newLabel);
    setAddresses(updated);
    if (user?.uid) {
      setDoc(doc(db, "users", user.uid), { address: fullAddr }, { merge: true }).catch(
        () => {}
      );
    }
    setNewAddress("");
    setNewLandmark("");
    showToast("Address saved!");
  };

  const handleDeleteAddress = (addrText: string) => {
    const updated = removeSavedAddress(storageUid, addrText);
    setAddresses(updated);
    showToast("Address removed.");
  };

  const handleSavePayment = async () => {
    localStorage.setItem("dadu_preferred_payment", preferredPayment);
    localStorage.setItem("dadu_wallet_number", walletAccount.trim());
    await persistUserPatch(
      { preferredPayment },
      `Default payment set to ${preferredPayment}`
    );
  };

  const handleToggleNotif = async (
    key: "orderChimes" | "smsUpdates" | "promoAlerts"
  ) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    localStorage.setItem("dadu_notif_prefs", JSON.stringify(next));
    await persistUserPatch(
      { notificationPrefs: next },
      "Notification preferences updated."
    );
  };

  const handleSelectLanguage = async (lang: "en" | "ur") => {
    onLanguageChange(lang);
    localStorage.setItem("dadu_language", lang);
    await persistUserPatch(
      { language: lang },
      lang === "ur"
        ? "Zaban Urdu muntakhib ho gayi."
        : "Language switched to English."
    );
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: "profile", label: "Profile", icon: <User className="w-4 h-4" /> },
    { id: "addresses", label: "Addresses", icon: <MapPin className="w-4 h-4" /> },
    { id: "payments", label: "Payments", icon: <CreditCard className="w-4 h-4" /> },
    { id: "notifications", label: "Alerts", icon: <Bell className="w-4 h-4" /> },
    { id: "language", label: "Language", icon: <Globe className="w-4 h-4" /> },
  ];

  const inputClass =
    "w-full px-4 py-2.5 rounded-xl border border-[#E8E2D6] dark:border-[#272733] bg-[#FDFBF7] dark:bg-[#1D1D26] text-[#1F1B16] dark:text-[#F5F5F8] text-sm placeholder:text-[#5E554A]/60 dark:placeholder:text-[#A1A1B2]/60 focus:outline-none focus:border-[#D70F64] focus:ring-2 focus:ring-[#D70F64]/15 transition";

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dialogRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-settings-heading"
            tabIndex={-1}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 18 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 14 }}
            transition={springSmooth}
            className="w-full max-w-2xl bg-[#FDFBF7] dark:bg-[#14141A] border border-[#E8E2D6] dark:border-[#272733] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E8E2D6] dark:border-[#272733]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#D70F64] to-[#B80C54] text-white font-black text-base flex items-center justify-center shrink-0 shadow-sm">
                  {(user?.name || "G").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h2
                    id="customer-settings-heading"
                    className="text-base sm:text-lg font-black text-[#1F1B16] dark:text-[#F5F5F8] tracking-tight"
                  >
                    Account &amp; Settings
                  </h2>
                  <p className="text-xs text-[#5E554A] dark:text-[#A1A1B2] truncate">
                    {user
                      ? `${user.name || "Member"} · ${user.phone}`
                      : "Manage your local preferences"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#F7F4EE] hover:bg-[#EFE9DF] dark:bg-[#1D1D26] dark:hover:bg-[#272733] text-[#5E554A] dark:text-[#A1A1B2] transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Gliding Tab Strip */}
            <div className="px-4 sm:px-5 py-2.5 border-b border-[#E8E2D6] dark:border-[#272733] bg-[#F7F4EE] dark:bg-[#0B0B0F]">
              <div className="flex overflow-x-auto gap-1 scrollbar-none">
                {tabs.map((t) => {
                  const isActive = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        isActive
                          ? "text-white"
                          : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="customer-settings-tab-pill"
                          transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                          className="absolute inset-0 rounded-xl bg-[#E21B70] shadow-sm"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5">
                        {t.icon}
                        {t.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Confirmation Toast */}
            <AnimatePresence>
              {toast && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="mx-5 mt-3.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  {toast}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Animated Tab Body */}
            <div className="p-5 overflow-y-auto flex-1">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-5"
                >
                  {activeTab === "profile" && (
                    <form onSubmit={handleSaveProfile} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-300 mb-1.5">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Enter your full name"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-300 mb-1.5">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com (for receipts)"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1.5 text-xs font-bold text-zinc-600 dark:text-zinc-300 mb-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                          Verified Mobile Number
                        </label>
                        <input
                          type="text"
                          disabled
                          value={user?.phone || "Not signed in"}
                          className="w-full px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900/50 text-zinc-500 dark:text-zinc-400 text-sm font-mono tabular-nums"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#E21B70] hover:bg-[#C2145E] text-white font-extrabold text-sm cursor-pointer disabled:opacity-60 transition active:scale-[0.98]"
                      >
                        <Save className="w-4 h-4" />
                        {saving ? "Saving..." : "Save Profile"}
                      </button>
                    </form>
                  )}

                  {activeTab === "addresses" && (
                    <div className="space-y-4">
                      <div className="space-y-2.5">
                        {addresses.length === 0 ? (
                          <div className="text-sm text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/70 dark:border-zinc-800 p-4 rounded-2xl">
                            No saved Dadu addresses yet. Add your Home or Work address below for 1-tap checkout.
                          </div>
                        ) : (
                          addresses.map((addr, idx) => (
                            <div
                              key={`${addr.address}-${idx}`}
                              className="flex items-start justify-between gap-3 p-3.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60"
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="w-8 h-8 rounded-xl bg-[#E21B70]/10 text-[#E21B70] flex items-center justify-center shrink-0 mt-0.5">
                                  <MapPin className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#E21B70] block">
                                    {addr.label}
                                  </span>
                                  <p className="text-sm font-semibold text-zinc-900 dark:text-white leading-snug mt-0.5">
                                    {addr.address}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleDeleteAddress(addr.address)}
                                aria-label="Delete address"
                                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>

                      <form
                        onSubmit={handleAddAddress}
                        className="space-y-3 pt-4 border-t border-zinc-100 dark:border-zinc-800"
                      >
                        <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">
                          Add New Dadu Address
                        </h3>
                        <div className="flex flex-wrap gap-1.5">
                          {(["Ghar", "Dukan / Office", "Hostel", "Other"] as const).map(
                            (lbl) => (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => setNewLabel(lbl)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                                  newLabel === lbl
                                    ? "bg-[#E21B70] text-white"
                                    : "bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
                                }`}
                              >
                                {lbl}
                              </button>
                            )
                          )}
                        </div>
                        <input
                          type="text"
                          required
                          value={newAddress}
                          onChange={(e) => setNewAddress(e.target.value)}
                          placeholder="House / Street / Mohalla (e.g., House 14, Station Road, Dadu)"
                          className={inputClass}
                        />
                        <input
                          type="text"
                          value={newLandmark}
                          onChange={(e) => setNewLandmark(e.target.value)}
                          placeholder="Nearby Landmark (optional, e.g., Near Civil Hospital)"
                          className={inputClass}
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#E21B70] hover:bg-[#C2145E] text-white font-extrabold text-sm cursor-pointer transition active:scale-[0.98]"
                        >
                          <Plus className="w-4 h-4" /> Save Address
                        </button>
                      </form>
                    </div>
                  )}

                  {activeTab === "payments" && (
                    <div className="space-y-4">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Choose your default payment method for faster checkout on Dadu Food.
                      </p>
                      <div className="space-y-2.5">
                        {PAYMENT_OPTIONS.map((opt) => {
                          const selected = preferredPayment === opt.id;
                          return (
                            <label
                              key={opt.id}
                              className={`flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition ${
                                selected
                                  ? "border-[#E21B70] bg-[#E21B70]/[0.05] dark:bg-[#E21B70]/10"
                                  : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-300 dark:hover:border-zinc-700"
                              }`}
                            >
                              <input
                                type="radio"
                                name="preferredPayment"
                                checked={selected}
                                onChange={() => setPreferredPayment(opt.id)}
                                className="mt-1 accent-[#E21B70]"
                              />
                              <div>
                                <p className="text-sm font-extrabold text-zinc-900 dark:text-white">
                                  {opt.label}
                                </p>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                  {opt.desc}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                      {preferredPayment === "COD" && (
                        <div className="space-y-2.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 p-4">
                          <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                            COD Account: Ghulam Murtaza ·{" "}
                            <span className="font-mono">03277004471</span>
                          </p>
                          <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                            Your COD Sender Number (Optional)
                          </label>
                          <input
                            type="tel"
                            value={walletAccount}
                            onChange={(e) => setWalletAccount(e.target.value)}
                            placeholder="03XXXXXXXXX"
                            className={inputClass}
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleSavePayment}
                        disabled={saving}
                        className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#E21B70] hover:bg-[#C2145E] text-white font-extrabold text-sm cursor-pointer transition active:scale-[0.98]"
                      >
                        <Save className="w-4 h-4" /> Save Payment Preference
                      </button>
                    </div>
                  )}

                  {activeTab === "notifications" && (
                    <div className="space-y-2.5">
                      {[
                        {
                          key: "orderChimes" as const,
                          title: "Live Order Status Chimes",
                          desc: "Play a subtle sound alert when your order is accepted, cooking, or on the way.",
                        },
                        {
                          key: "smsUpdates" as const,
                          title: "Order & Rider Updates",
                          desc: "Receive status alerts when your Dadu Food rider arrives near your location.",
                        },
                        {
                          key: "promoAlerts" as const,
                          title: "Dadu Deals & Vouchers",
                          desc: "Get notified about weekend discounts, new shops and offers.",
                        },
                      ].map((item) => {
                        const checked = Boolean(notifPrefs[item.key]);
                        return (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60"
                          >
                            <div>
                              <p className="text-sm font-extrabold text-zinc-900 dark:text-white">
                                {item.title}
                              </p>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {item.desc}
                              </p>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={checked}
                              onClick={() => handleToggleNotif(item.key)}
                              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 cursor-pointer flex items-center ${
                                checked
                                  ? "bg-[#E21B70] justify-end"
                                  : "bg-zinc-300 dark:bg-zinc-700 justify-start"
                              }`}
                            >
                              <motion.span
                                layout
                                transition={prefersReduced ? { duration: 0.1 } : springSnappy}
                                className="block w-5 h-5 rounded-full bg-white shadow-sm"
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {activeTab === "language" && (
                    <div className="space-y-3">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Choose your preferred display language for key menus, checkout hints, and FAQs.
                      </p>
                      <div className="grid sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => handleSelectLanguage("en")}
                          className={`p-4 rounded-2xl border text-left cursor-pointer transition ${
                            language === "en"
                              ? "border-[#E21B70] bg-[#E21B70]/[0.06] dark:bg-[#E21B70]/12 text-zinc-900 dark:text-white"
                              : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <p className="font-black text-base">English</p>
                            {language === "en" && (
                              <span className="w-5 h-5 rounded-full bg-[#E21B70] text-white flex items-center justify-center">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                            Default English interface
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelectLanguage("ur")}
                          className={`p-4 rounded-2xl border text-left cursor-pointer transition ${
                            language === "ur"
                              ? "border-[#E21B70] bg-[#E21B70]/[0.06] dark:bg-[#E21B70]/12 text-zinc-900 dark:text-white"
                              : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <p className="font-black text-base">اردو / Roman Urdu</p>
                            {language === "ur" && (
                              <span className="w-5 h-5 rounded-full bg-[#E21B70] text-white flex items-center justify-center">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                            Dadu customers ke liye aasan Urdu labels
                          </p>
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
