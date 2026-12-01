import React, { Suspense } from "react";
import { CompareClient } from "@/components/CompareClient";

export const metadata = {
  title: "Compare Opportunities — BuildWorth",
  description: "Side-by-side comparative analysis of live venture blueprints.",
};

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-sm text-zinc-400">
          Loading comparison workbench...
        </div>
      }
    >
      <CompareClient />
    </Suspense>
  );
}
