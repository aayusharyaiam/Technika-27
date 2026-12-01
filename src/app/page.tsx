"use client";

import { Hero } from "@/components/hero";
import { HogwartsScroll } from "@/components/HogwartsScroll";
import { Atmosphere } from "@/components/Atmosphere";
import { SceneProvider } from "@/components/home-motion";

export default function Home() {
  return (
    // `isolate` makes this div a stacking context, so the fixed <Atmosphere /> (-z-10) sits above the
    // #04050b fill but behind the hero and the chapters. `overflow-x-clip` (not hidden) keeps the
    // wide drifting clouds from adding a horizontal scrollbar without breaking the pinned hero.
    <SceneProvider>
      <div
        className="relative isolate min-h-screen w-full overflow-x-clip home-page home-atelier bg-[#04050b]"
        data-home-ready="true"
      >
        <Atmosphere />
        <Hero />
        <HogwartsScroll />
      </div>
    </SceneProvider>
  );
}
