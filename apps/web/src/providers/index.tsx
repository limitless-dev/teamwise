import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";

import { ThemeProvider, Toaster, TooltipProvider } from "@teamwise/ui";

import { queryClient } from "@/config/query-client";

export function Providers({ children }: { children: ReactNode }): ReactNode {
  return (
    <ThemeProvider defaultTheme="system" storageKey="teamwise-theme">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-right" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
