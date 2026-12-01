"use client";

import { createContext, useContext } from "react";
import type { Dict } from "./en";
import type { Locale } from "./index";

const DictContext = createContext<{ locale: Locale; dict: Dict }>({
  locale: "en",
  dict: {} as unknown as Dict,
});

export function DictProvider({
  locale,
  dict,
  children,
}: {
  locale: Locale;
  dict: Dict;
  children: React.ReactNode;
}) {
  return (
    <DictContext.Provider value={{ locale, dict }}>
      {children}
    </DictContext.Provider>
  );
}

export function useDict(): { locale: Locale; dict: Dict } {
  return useContext(DictContext);
}
