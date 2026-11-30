import { describe, expect, it } from "vitest";
import { appSpecSchema } from "./types";

const validSpec = {
  version: 1 as const,
  appName: "Habit Tracker",
  packageId: "com.oneclickstudio.habit_tracker",
  language: "en",
  category: "productivity",
  description: "A simple habit tracker.",
  theme: {
    seedColor: "#6750A4",
    darkMode: true,
  },
  screens: [
    {
      key: "home",
      label: "Today",
      purpose: "Mark habits done for today.",
      route: "/",
      components: ["list", "checkbox"],
      data: ["habits"],
    },
    {
      key: "habit-detail",
      label: "Habit",
      purpose: "Review one habit's history.",
      route: "/habit/:id",
      components: ["detail", "chart"],
      data: ["habits"],
    },
    {
      key: "new-habit",
      label: "New Habit",
      purpose: "Create a habit.",
      route: "/habit/new",
      components: ["form"],
      data: ["habits"],
    },
  ],
  dataModels: [
    {
      name: "habits",
      storage: "local" as const,
      fields: [
        { name: "title", type: "text", required: true },
        { name: "created_at", type: "datetime", required: true },
      ],
    },
  ],
  auth: "none" as const,
  nativeFeatures: [],
  integrations: [],
  build: {
    targetSdk: 35,
    minSdk: 23,
    versionName: "1.0.0",
    versionCode: 1,
  },
};

describe("appSpecSchema", () => {
  it("accepts a valid 3-screen spec", () => {
    const result = appSpecSchema.safeParse(validSpec);

    expect(result.success).toBe(true);
  });

  it("rejects a spec without a packageId", () => {
    const { packageId: _packageId, ...withoutPackageId } = validSpec;

    expect(appSpecSchema.safeParse(withoutPackageId).success).toBe(false);
  });

  it("rejects an invalid package id", () => {
    const result = appSpecSchema.safeParse({
      ...validSpec,
      packageId: "1bad",
    });

    expect(result.success).toBe(false);
  });

  it("rejects a spec with zero screens", () => {
    const result = appSpecSchema.safeParse({
      ...validSpec,
      screens: [],
    });

    expect(result.success).toBe(false);
  });

  it("accepts a Bangla app spec", () => {
    const result = appSpecSchema.safeParse({
      ...validSpec,
      appName: "হabit ট্র্যাকার",
      language: "bn",
    });

    expect(result.success).toBe(true);
  });
});
