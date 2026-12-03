import { useContext } from "react";

import {
  ThemeProviderContext,
  type ThemeProviderState,
} from "@teamwise/ui/contexts/theme-context";

export const useTheme = (): ThemeProviderState => {
  const context = useContext(ThemeProviderContext);

  if (context === undefined)
    throw new Error("useTheme must be used within a ThemeProvider");

  return context;
};
