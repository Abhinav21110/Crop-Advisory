import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { execFileSync } from "node:child_process";
import { isIPv4 } from "node:net";

function tailnetOrigins(): string[] {
  try {
    const address = execFileSync("tailscale", ["ip", "-4"], {
      encoding: "utf8",
      timeout: 2000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const octets = address.split(".").map(Number);
    return isIPv4(address) &&
      octets[0] === 100 &&
      octets[1] >= 64 &&
      octets[1] <= 127
      ? [address]
      : [];
  } catch {
    return [];
  }
}

export default function nextConfig(phase: string): NextConfig {
  return {
    agentRules: false,
    env: { NEXT_PUBLIC_CROPCARE_BUILD: process.env.CROPCARE_BUILD_ID ?? String(Date.now()) },
    experimental: { agentUpgrade: false },
    devIndicators: false,
    // Permit this host's exact tailnet origin for development resources, never a wildcard.
    allowedDevOrigins:
      phase === PHASE_DEVELOPMENT_SERVER ? tailnetOrigins() : [],
  };
}
