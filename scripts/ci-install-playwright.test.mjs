import { describe, expect, test } from "bun:test";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scriptPath = fileURLToPath(
  new URL("./ci-install-playwright.sh", import.meta.url),
);

function createFakeBin(directory, name, body) {
  const target = join(directory, name);
  writeFileSync(target, body);
  chmodSync(target, 0o755);
  return target;
}

function setupHarness(options = {}) {
  const root = mkdtempSync(join(tmpdir(), "ci-install-playwright-"));
  const binDir = join(root, "bin");
  const aptConfDir = join(root, "apt.conf.d");
  const logFile = join(root, "events.log");
  const stateFile = join(root, "state.json");

  mkdirSync(binDir, { recursive: true });
  mkdirSync(aptConfDir, { recursive: true });
  writeFileSync(logFile, "");
  writeFileSync(
    stateFile,
    JSON.stringify({
      installCalls: 0,
      aptGetChecks: 0,
      dpkgChecks: 0,
      aptGetAliveAfterTerm: options.aptGetAliveAfterTerm ?? false,
      aptGetRunning: options.aptGetRunning ?? false,
      dpkgPendingPolls: options.dpkgPendingPolls ?? 0,
      installOutcomes: options.installOutcomes ?? [0],
      dpkgConfigureExitCode: options.dpkgConfigureExitCode ?? 0,
    }),
  );

  createFakeBin(
    binDir,
    "sudo",
    `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(logFile)}, "sudo " + args.join(" ") + "\\n");
const result = spawnSync(args[0], args.slice(1), { stdio: "inherit" });
process.exit(result.status ?? 1);
`,
  );

  createFakeBin(
    binDir,
    "timeout",
    `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(logFile)}, "timeout " + args.join(" ") + "\\n");
const command = args.slice(2);
const result = spawnSync(command[0], command.slice(1), { stdio: "inherit" });
process.exit(result.status ?? 1);
`,
  );

  createFakeBin(
    binDir,
    "pgrep",
    `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require("node:fs");
const target = process.argv[process.argv.length - 1];
const state = JSON.parse(readFileSync(${JSON.stringify(stateFile)}, "utf8"));
if (target === "apt-get") {
  state.aptGetChecks += 1;
  writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
  process.exit(state.aptGetRunning ? 0 : 1);
}
if (target === "dpkg") {
  state.dpkgChecks += 1;
  const stillRunning = state.dpkgPendingPolls > 0;
  if (stillRunning) state.dpkgPendingPolls -= 1;
  writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
  process.exit(stillRunning ? 0 : 1);
}
process.exit(1);
`,
  );

  createFakeBin(
    binDir,
    "pkill",
    `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require("node:fs");
const signal = process.argv[2];
const target = process.argv[process.argv.length - 1];
const state = JSON.parse(readFileSync(${JSON.stringify(stateFile)}, "utf8"));
if (target === "apt-get") {
  if (signal === "-KILL" || !state.aptGetAliveAfterTerm) {
    state.aptGetRunning = false;
  }
  writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
}
process.exit(0);
`,
  );

  createFakeBin(
    binDir,
    "dpkg",
    `#!/usr/bin/env node
const { appendFileSync, readFileSync } = require("node:fs");
const state = JSON.parse(readFileSync(${JSON.stringify(stateFile)}, "utf8"));
appendFileSync(
  ${JSON.stringify(logFile)},
  "dpkg DEBIAN_FRONTEND=" + (process.env.DEBIAN_FRONTEND ?? "") + " " + process.argv.slice(2).join(" ") + "\\n",
);
process.exit(state.dpkgConfigureExitCode);
`,
  );

  const installScript = createFakeBin(
    binDir,
    "fake-install",
    `#!/usr/bin/env node
const { readFileSync, writeFileSync } = require("node:fs");
const state = JSON.parse(readFileSync(${JSON.stringify(stateFile)}, "utf8"));
const index = state.installCalls;
state.installCalls += 1;
writeFileSync(${JSON.stringify(stateFile)}, JSON.stringify(state));
process.exit(state.installOutcomes[index] ?? 1);
`,
  );

  const aptConfPath = join(aptConfDir, "99-playwright-ci");

  return {
    root,
    binDir,
    aptConfPath,
    logFile,
    stateFile,
    installScript,
    run(extraEnv = {}) {
      return spawnSync("/bin/bash", [scriptPath, installScript], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${binDir}:${process.env.PATH ?? ""}`,
          PLAYWRIGHT_APT_CONF_PATH: aptConfPath,
          PLAYWRIGHT_APT_CLEANUP_WAIT_SECONDS: "2",
          PLAYWRIGHT_DPKG_WAIT_SECONDS: "3",
          PLAYWRIGHT_WAIT_INTERVAL: "0",
          ...extraEnv,
        },
      });
    },
    cleanup() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

describe("ci-install-playwright.sh", () => {
  test("writes APT resilience config and exits cleanly on first attempt", () => {
    const harness = setupHarness({ installOutcomes: [0] });

    try {
      const result = harness.run();
      expect(result.status).toBe(0);

      const aptConf = readFileSync(harness.aptConfPath, "utf8");
      expect(aptConf).toContain('DPkg::Lock::Timeout "120";');
      expect(aptConf).toContain('Acquire::Retries "3";');
      expect(aptConf).toContain('Acquire::http::Timeout "30";');
      expect(aptConf).toContain('Acquire::https::Timeout "30";');

      const log = readFileSync(harness.logFile, "utf8");
      expect(log).not.toContain("pkill");
      expect(log).not.toContain("dpkg --configure -a");
    } finally {
      harness.cleanup();
    }
  });

  test("cleans up orphaned root apt-get, waits for dpkg, repairs state, and succeeds on retry", () => {
    const harness = setupHarness({
      installOutcomes: [124, 0],
      aptGetRunning: true,
      aptGetAliveAfterTerm: true,
      dpkgPendingPolls: 2,
    });

    try {
      const result = harness.run();
      expect(result.status).toBe(0);
      expect(result.stdout).toContain(
        "::warning::Playwright install attempt 1 failed or exceeded 300s.",
      );

      const log = readFileSync(harness.logFile, "utf8");
      expect(log).toContain("sudo pkill -TERM -x apt-get");
      expect(log).toContain("sudo pkill -KILL -x apt-get");
      expect(log).toContain(
        "dpkg DEBIAN_FRONTEND=noninteractive --configure -a",
      );

      const state = JSON.parse(readFileSync(harness.stateFile, "utf8"));
      expect(state.installCalls).toBe(2);
      expect(state.aptGetRunning).toBe(false);
      expect(state.dpkgPendingPolls).toBe(0);
    } finally {
      harness.cleanup();
    }
  });

  test("continues to retry even if dpkg --configure -a warns and fails cleanly when all attempts fail", () => {
    const harness = setupHarness({
      installOutcomes: [100, 1],
      aptGetRunning: false,
      dpkgConfigureExitCode: 2,
    });

    try {
      const result = harness.run();
      expect(result.status).toBe(1);
      expect(result.stdout).toContain(
        "::warning::dpkg --configure -a failed; continuing to the next attempt.",
      );
      expect(result.stdout).toContain(
        "::warning::Playwright install attempt 2 failed or exceeded 300s.",
      );

      const state = JSON.parse(readFileSync(harness.stateFile, "utf8"));
      expect(state.installCalls).toBe(2);
    } finally {
      harness.cleanup();
    }
  });
});
