import React, { useState, useRef } from "react";
import { Copy, Check, Upload, Image as ImageIcon, X, ShieldCheck, Loader2 } from "lucide-react";
import { compressImageFile } from "../utils/imageCompressor";

interface EasypaisaPaymentBoxProps {
  receiptUrl: string;
  onReceiptChange: (url: string) => void;
  amount: number;
  accountTitle: string;
  accountNumber: string;
}

const EasypaisaPaymentBox: React.FC<EasypaisaPaymentBoxProps> = ({
  receiptUrl,
  onReceiptChange,
  amount,
  accountTitle,
  accountNumber,
}) => {
  const [copied, setCopied] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(accountNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please upload a valid receipt screenshot image.");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, 720, 960, 0.72);
      onReceiptChange(compressed);
    } catch {
      setError("Failed to read receipt image. Please try again.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-xs shadow-sm">
            EP
          </div>
          <div>
            <p className="text-xs font-black text-emerald-900 dark:text-emerald-200 uppercase tracking-wide">
              Easypaisa Payment
            </p>
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Send Rs. {Math.round(amount).toLocaleString()} &amp; upload screenshot
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 dark:text-emerald-300 bg-white dark:bg-[#14141A] border border-emerald-200 dark:border-emerald-800/60 px-2 py-1 rounded-lg">
          <ShieldCheck className="w-3.5 h-3.5" />
          Verified
        </span>
      </div>

      <div className="bg-white dark:bg-[#14141A] rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 p-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#5E554A] dark:text-[#A1A1B2]">
            Account Title: {accountTitle}
          </p>
          <p className="text-base font-black text-[#1F1B16] dark:text-[#F5F5F8] tracking-wide font-mono tabular-nums">
            {accountNumber}
          </p>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition-all active:scale-95 ${
            copied
              ? "bg-emerald-600 text-white"
              : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-200 dark:hover:bg-emerald-900/70"
          }`}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {receiptUrl ? (
        <div className="relative rounded-xl overflow-hidden border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-[#14141A] p-2">
          <div className="flex items-center gap-3">
            <img
              src={receiptUrl}
              alt="Payment receipt"
              className="w-16 h-16 rounded-lg object-cover border border-[#E8E2D6] dark:border-[#272733] shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Receipt Attached
              </p>
              <p className="text-[11px] text-[#5E554A] dark:text-[#A1A1B2] font-medium">
                Admin will confirm your screenshot quickly.
              </p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="mt-1 text-[11px] font-bold text-[#D70F64] dark:text-[#FF4D94] hover:underline"
              >
                Change Screenshot
              </button>
            </div>
            <button
              type="button"
              onClick={() => onReceiptChange("")}
              aria-label="Remove receipt"
              className="w-8 h-8 rounded-lg bg-[#EFE9DF] dark:bg-[#1D1D26] hover:bg-red-50 dark:hover:bg-red-950/40 text-[#5E554A] dark:text-[#A1A1B2] hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="w-full py-3.5 px-4 rounded-xl border-2 border-dashed border-emerald-300 dark:border-emerald-700/70 bg-white dark:bg-[#14141A] hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition-colors flex flex-col items-center justify-center gap-1.5 text-center disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 animate-spin" />
          ) : (
            <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Upload className="w-4 h-4" />
            </div>
          )}
          <span className="text-xs font-black text-emerald-900 dark:text-emerald-200">
            {uploading ? "Uploading Screenshot..." : "Upload Easypaisa Receipt Screenshot"}
          </span>
          <span className="text-[11px] text-[#5E554A] dark:text-[#A1A1B2] font-medium flex items-center gap-1">
            <ImageIcon className="w-3 h-3" /> JPG, PNG screenshot from Easypaisa app
          </span>
        </button>
      )}

      {error && (
        <p className="text-xs font-bold text-red-600 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
};

export default EasypaisaPaymentBox;
