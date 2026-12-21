import { afterEach, expect, vi } from "bun:test";
import { fileURLToPath, URL } from "node:url";

import * as matchers from "@testing-library/jest-dom/matchers";

expect.extend(matchers);

afterEach(() => {
  vi.restoreAllMocks();
});

Bun.plugin({
  name: "next-test-aliases",
  setup(build) {
    const nextLinkPath = fileURLToPath(new URL("./next-link.tsx", import.meta.url));
    const nextNavigationPath = fileURLToPath(new URL("./next-navigation.ts", import.meta.url));

    build.onResolve({ filter: /^next\/link$/ }, () => ({ path: nextLinkPath }));
    build.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: nextNavigationPath }));
  },
});
