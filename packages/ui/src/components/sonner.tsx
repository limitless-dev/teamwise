"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

import { Spinner } from "@teamwise/ui/components/spinner";
import { useTheme } from "@teamwise/ui/hooks/use-theme";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-5" />,
        info: <InfoIcon className="size-5" />,
        warning: <TriangleAlertIcon className="size-5" />,
        error: <OctagonXIcon className="size-5" />,
        loading: <Spinner className="size-5" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius-md)",
          "--width": "484px",
        } as React.CSSProperties
      }
      toastOptions={{
        // DGA toast: 484 wide, shadow-3xl, no border, and an 8px bar on the
        // leading edge in the status colour at 70%, which the icon repeats.
        classNames: {
          toast:
            "cn-toast font-sans shadow-3xl! border-0! border-s-8! border-s-pressed!",
          title: "text-heading! text-base! font-semibold!",
          description: "text-paragraph!",
          success: "border-s-success-solid/70! [&_[data-icon]]:text-success",
          info: "border-s-info-solid/70! [&_[data-icon]]:text-info",
          warning: "border-s-warning-solid/70! [&_[data-icon]]:text-warning",
          error:
            "border-s-destructive-solid/70! [&_[data-icon]]:text-destructive",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
