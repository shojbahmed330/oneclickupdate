// Device runtime QA for a generated APK. Installs the APK, launches the app,
// taps elements by their visible text (uiautomator), captures screenshots and
// checks logcat for fatal errors.
//
// Usage:
//   node scripts/runtime-qa.mjs --apk <path> --package <id> --out <dir> [--steps <json>]
//
// Steps JSON is an array:
//   { "action": "screenshot", "name": "05-dashboard" }
//   { "action": "tapText", "text": "Get started" }
//   { "action": "wait", "ms": 1000 }
//   { "action": "back" }

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ADB_CANDIDATES = [
  process.env.ADB,
  "C:/Users/rajsh/AppData/Local/Android/Sdk/platform-tools/adb.exe",
  "G:/Android/Sdk/platform-tools/adb.exe",
  "adb",
].filter(Boolean);

export function parseAdbDevices(output) {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("List of devices"))
    .map((line) => {
      const [serial, state] = line.split(/\s+/);
      return { serial, state };
    })
    .filter((device) => device.serial && device.state === "device");
}

function decodeXml(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export function parseUiNodes(xml) {
  const nodes = [];
  for (const match of xml.matchAll(/<node\b[^>]*>/g)) {
    const tag = match[0];
    const text = tag.match(/\btext="([^"]*)"/)?.[1] ?? "";
    const desc = tag.match(/\bcontent-desc="([^"]*)"/)?.[1] ?? "";
    const bounds = tag.match(/\bbounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (!bounds) continue;
    const [x1, y1, x2, y2] = bounds.slice(1).map(Number);
    nodes.push({
      text: decodeXml(text),
      description: decodeXml(desc),
      x: Math.round((x1 + x2) / 2),
      y: Math.round((y1 + y2) / 2),
      x1,
      y1,
      x2,
      y2,
    });
  }
  return nodes;
}

function findAdb() {
  for (const candidate of ADB_CANDIDATES) {
    try {
      execFileSync(candidate, ["version"], { stdio: "ignore" });
      return candidate;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function run(adb, args, options = {}) {
  return execFileSync(adb, args, {
    encoding: options.encoding ?? "utf8",
    maxBuffer: options.maxBuffer ?? 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function screenshot(adb, outDir, name) {
  const data = run(adb, ["exec-out", "screencap", "-p"], { encoding: "buffer" });
  const path = join(outDir, `${name}.png`);
  writeFileSync(path, data);
  return path;
}

function uiNodes(adb, serial) {
  run(adb, ["-s", serial, "shell", "uiautomator", "dump", "/sdcard/window.xml"]);
  const xml = run(adb, ["-s", serial, "exec-out", "cat", "/sdcard/window.xml"]);
  return parseUiNodes(xml);
}

function tapText(adb, serial, text) {
  const nodes = uiNodes(adb, serial);
  const query = text.toLowerCase();
  const node = nodes.find((item) =>
    `${item.text} ${item.description}`.toLowerCase().includes(query)
  );
  if (!node) {
    const labels = [...new Set(nodes.map((item) => item.text).filter(Boolean))];
    throw new Error(`text not found: "${text}". Visible: ${labels.slice(0, 30).join(" | ")}`);
  }
  run(adb, ["-s", serial, "shell", "input", "tap", String(node.x), String(node.y)]);
  return node;
}

export async function main() {
  const apk = arg("apk");
  const packageId = arg("package");
  const outDir = arg("out", "docs/runtime-qa");
  const stepsPath = arg("steps");
  if (!apk || !packageId) {
    console.error("usage: node scripts/runtime-qa.mjs --apk <apk> --package <id> --out <dir> [--steps <json>]");
    process.exit(2);
  }
  if (!existsSync(apk)) {
    console.error(`APK not found: ${apk}`);
    process.exit(2);
  }
  const steps = stepsPath
    ? JSON.parse(readFileSync(stepsPath, "utf8"))
    : [{ action: "screenshot", name: "01-launch" }];

  const adb = findAdb();
  if (!adb) {
    console.error("adb not found. Set ADB or install Android platform-tools.");
    process.exit(2);
  }
  const devices = parseAdbDevices(run(adb, ["devices"]));
  if (devices.length === 0) {
    console.error("No Android device connected. Connect the phone with USB debugging on and retry.");
    process.exit(3);
  }
  const serial = arg("serial", devices[0].serial);
  mkdirSync(outDir, { recursive: true });

  const result = { apk, packageId, serial, screenshots: [], steps: [], errors: [] };
  try {
    run(adb, ["-s", serial, "install", "-r", apk]);
    run(adb, ["-s", serial, "shell", "monkey", "-p", packageId,
      "-c", "android.intent.category.LAUNCHER", "1"]);
    await new Promise((resolve) => setTimeout(resolve, 3000));

    for (const step of steps) {
      const action = String(step.action);
      if (action === "screenshot") {
        const path = screenshot(adb, outDir, String(step.name ?? `shot-${result.screenshots.length + 1}`));
        result.screenshots.push(path);
      } else if (action === "tapText") {
        const node = tapText(adb, serial, String(step.text));
        result.steps.push({ action, text: step.text, x: node.x, y: node.y });
        await new Promise((resolve) => setTimeout(resolve, step.waitMs ?? 800));
      } else if (action === "wait") {
        await new Promise((resolve) => setTimeout(resolve, Number(step.ms ?? 1000)));
      } else if (action === "back") {
        run(adb, ["-s", serial, "shell", "input", "keyevent", "4"]);
        await new Promise((resolve) => setTimeout(resolve, 800));
      } else {
        throw new Error(`unsupported action: ${action}`);
      }
    }

    const logcat = run(adb, ["-s", serial, "logcat", "-d", "-t", "400"]);
    const fatal = logcat
      .split(/\r?\n/)
      .filter((line) => /FATAL EXCEPTION|E\/flutter|Unhandled Exception/.test(line));
    result.errors = fatal.slice(0, 20);
    result.ok = fatal.length === 0;
  } catch (error) {
    result.ok = false;
    result.errors.push(error instanceof Error ? error.message : String(error));
  }

  writeFileSync(join(outDir, "runtime-qa.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1]?.endsWith("runtime-qa.mjs")) {
  await main();
}
