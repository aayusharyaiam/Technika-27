"use client";

import { Hero } from "@/components/hero";
import { HogwartsScroll } from "@/components/HogwartsScroll";
import { CastleBackdrop } from "@/components/CastleBackdrop";
import { SceneProvider } from "@/components/home-motion";

export default function Home() {
  return (
    // `isolate` makes this div a stacking context, so the fixed <CastleBackdrop /> (-z-10) sits above the
    // #04050b fill but behind the hero and the chapters. The backdrop runs the whole story by itself:
    // castle exterior -> cloud -> inside the castle, driven by the hero's scroll track (#hero-track).
    // `overflow-x-clip` (not hidden) keeps wide drifting layers from adding a horizontal scrollbar
    // without breaking the pinned hero.
    <SceneProvider>
      <div
        className="relative isolate min-h-screen w-full overflow-x-clip home-page home-atelier bg-[#04050b]"
        data-home-ready="true"
      >
        <CastleBackdrop />
        <Hero />
        <HogwartsScroll />
      </div>
    </SceneProvider>
  );
}
