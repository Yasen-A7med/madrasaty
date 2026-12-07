"use client";

import { Sparkles } from "lucide-react";
import { triggerOnboardingGuide } from "@/components/onboarding/FirstTimeGuideModal";
import { Button } from "@/components/ui/Button";

export function OpenGuideButton({
  label = "ابدأ الجولة التفاعلية",
}: {
  readonly label?: string;
}) {
  return (
    <Button
      type="button"
      variant="gold"
      size="lg"
      onClick={triggerOnboardingGuide}
      leftIcon={<Sparkles className="h-5 w-5" />}
    >
      {label}
    </Button>
  );
}
