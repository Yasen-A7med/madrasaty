"use client";

import * as React from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";

export function CopyProfileUrlButton({ teacherCode }: { readonly teacherCode: string }) {
  const { toast } = useToast();
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://madrasaty-eg.vercel.app";
    const url = `${origin}/teachers/${teacherCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast({ title: "تم نسخ رابط الصفحة ✓", description: url, variant: "success" });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "انسخ الرابط", description: url, variant: "info" });
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleCopy}
      leftIcon={copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Share2 className="h-4 w-4" />}
    >
      {copied ? "تم النسخ" : "مشاركة الصفحة"}
    </Button>
  );
}
