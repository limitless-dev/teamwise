import type { ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";

import { ThemeProvider, Toaster, TooltipProvider } from "@teamwise/ui";

import { queryClient } from "@/config/query-client";
import { ShownReferences } from "@/components/repositories/shown-references";

export function Providers({ children }: { children: ReactNode }): ReactNode {
  return (
    <ThemeProvider defaultTheme="system" storageKey="teamwise-theme">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ShownReferences>{children}</ShownReferences>
        </TooltipProvider>
        <Toaster position="bottom-right" />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
