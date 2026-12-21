import type { NextConfig } from "next";
import { existsSync } from "node:fs";
const config: NextConfig = {
  output: "export",
  env: { NEXT_PUBLIC_DRY_SPEECH: existsSync("public/audio/dry-speech.wav") ? "yes" : "no" },
  devIndicators: false,
  turbopack: { root: process.cwd() },
};
export default config;
