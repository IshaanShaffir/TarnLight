import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Trails | TarnLight",
  description:
    "Any trail on OpenStreetMap as a 3D mountain, with the forecast moving over it hour by hour.",
};

export default function TrailsLayout({ children }: { children: ReactNode }) {
  return children;
}
