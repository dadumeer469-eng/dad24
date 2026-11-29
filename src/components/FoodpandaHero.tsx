import React from "react";
import { Clock } from "lucide-react";
import { FoodCategory } from "../types";



interface FoodpandaHeroProps {
  activeCategory: string;
  setActiveCategory: (cat: string) => void;
  dealConfig: {
    isActive: boolean;
    timerMinutes: number;
    discountPercentage: number;
    selectedItemIds: string[];
    dealText?: string;
  };
  dealTimeLeft: { minutes: number; seconds: number };
  foodCategories?: FoodCategory[];
  heroBgUrl?: string;
  children?: React.ReactNode;
}

export default function FoodpandaHero({
  activeCategory,
  setActiveCategory,
  dealConfig,
  dealTimeLeft,
  foodCategories = [],
  children,
}: FoodpandaHeroProps) {


  return (
    <div className="bg-transparent relative">
      {/* Flash Deal Bar (Only when active in admin settings) */}
      {dealConfig.isActive &&
        (dealTimeLeft.minutes > 0 || dealTimeLeft.seconds > 0) && (
          <div className="max-w-7xl mx-auto px-3.5 sm:px-4 py-2">
            <div className="bg-white dark:bg-[#14141A] border border-[#E6E6EE] dark:border-[#272733] py-3 px-4 sm:px-5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left shadow-xs">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-[#14141A] dark:text-[#F5F5F8] font-medium">
                <Clock className="w-4 h-4 text-[#D70F64] shrink-0" />
                <span className="font-semibold text-[#D70F64] dark:text-[#FF5C9E]">
                  Deal of the hour:
                </span>
                <span>
                  {dealConfig.dealText ||
                    `Save ${dealConfig.discountPercentage}% on selected hot items`}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[10px] tracking-wider font-semibold text-[#5A5A6B] dark:text-[#A1A1B2]">
                  Ends in
                </span>
                <div className="bg-[#D70F64] text-white font-mono font-semibold text-xs px-3 py-1.5 rounded-lg tabular-nums">
                  {String(dealTimeLeft.minutes).padStart(2, "0")}:
                  {String(dealTimeLeft.seconds).padStart(2, "0")}
                </div>
              </div>
            </div>
          </div>
        )}

      {children}
    </div>
  );
}
