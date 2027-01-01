"use client";

import type { House } from "@/lib/houses";

export type ProfileHouse = Exclude<House, "default">;

/**
 * House assignments are locked server-side and cannot be changed from the browser.
 * Theme previews remain frontend-only via HouseProvider.
 */
export async function saveHousePreference(_userId: string, _house: ProfileHouse) {
  void _userId;
  void _house;
  return new Error(
    "House assignment is managed by the server and cannot be changed here.",
  );
}
