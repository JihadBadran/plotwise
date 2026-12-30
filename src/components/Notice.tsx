"use client";

import type { ReactNode } from "react";
import { Alert, AlertContent, AlertDescription, AlertIcon, type AlertVariant } from "@/components/motion/alert";

export function Notice({ variant, children }: { variant: AlertVariant; children: ReactNode }) {
  return (
    <Alert variant={variant} className="p-3">
      <AlertIcon />
      <AlertContent>
        <AlertDescription className="text-foreground">{children}</AlertDescription>
      </AlertContent>
    </Alert>
  );
}
