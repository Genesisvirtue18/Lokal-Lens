"use client";

import { createContext, useContext } from "react";

// The footer's popular links are gathered once on the server (root layout) and handed down, so they are part of the page's
// HTML on every page, including pages that run in the browser.
const FooterDataContext = createContext({ searches: [], categories: [], cities: [] });

export function FooterDataProvider({ value, children }) {
  return <FooterDataContext.Provider value={value}>{children}</FooterDataContext.Provider>;
}

export const useFooterData = () => useContext(FooterDataContext);
