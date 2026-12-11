import fs from "node:fs/promises";
import { lookup as dnsLookup } from "node:dns/promises";
import path from "node:path";
import process from "node:process";
import { isIP } from "node:net";
import { pathToFileURL } from "node:url";

const DEFAULT_FILES = [
  "README.md",
  "README.en.md",
  "CONTRIBUTING.md",
  "CONTRIBUTING.en.md",
];

const REMOTE_PROTOCOL_PATTERN = /^https?:\/\//u;
const IGNORED_REMOTE_TARGET_PREFIXES = [
  "https://dartnode.com",
  "https://file.xi-xu.me/QR%20Codes/",
];

export function extractMarkdownLinks(markdown) {
  const withoutFencedCode = markdown.replace(/```[\s\S]*?```/gu, "");
  const matches = [...withoutFencedCode.matchAll(/\[[^\]]+\]\(([^)]+)\)/gu)];
  return matches.map((match) => match[1]);
}

function shouldIgnoreTarget(target) {
  return (
    target.startsWith("#") ||
    target.startsWith("mailto:") ||
    target.startsWith("tel:") ||
    IGNORED_REMOTE_TARGET_PREFIXES.some((prefix) => target.startsWith(prefix))
  );
}

export async function checkRelativeLink({ filePath, target, workspace }) {
  const fileDirectory = path.dirname(path.join(workspace, filePath));
  const [pathname] = target.split("#", 1);
  const resolvedPath = path.resolve(fileDirectory, pathname);

  try {
    await fs.access(resolvedPath);
    return { ok: true, path: resolvedPath };
  } catch {
    return { ok: false, path: resolvedPath };
  }
}

function isPrivateAddress(address) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return (
      a === 127 ||
      a === 10 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  if (isIP(address) === 6) {
    const normalized = address.toLowerCase();
    return (
      normalized === "::1" ||
      normalized.startsWith("fe80:") ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("::ffff:127.") ||
      normalized.startsWith("::ffff:169.254.")
    );
  }
  return false;
}

async function assertSafeRemoteTarget(target) {
  const { hostname } = new URL(target);
  if (hostname.toLowerCase() === "localhost") {
    throw new Error(`Refusing to fetch unsafe target: ${target}`);
  }

  const resolutions =
    isIP(hostname) !== 0
      ? [{ address: hostname }]
      : await dnsLookup(hostname, { all: true, verbatim: true });

  if (resolutions.some((resolution) => isPrivateAddress(resolution.address))) {
    throw new Error(`Refusing to fetch unsafe target: ${target}`);
  }
}

export async function checkRemoteLink({ target, fetchImpl = fetch }) {
  await assertSafeRemoteTarget(target);

  const headers = {
    "user-agent": "awesome-persona-distill-skills-link-checker",
  };
  const headResponse = await fetchImpl(target, {
    method: "HEAD",
    redirect: "follow",
    headers,
  });
  if (headResponse.ok) {
    return { ok: true, status: headResponse.status, url: target };
  }

  const getResponse = await fetchImpl(target, {
    method: "GET",
    redirect: "follow",
    headers,
  });
  return {
    ok: getResponse.ok,
    status: getResponse.status,
    url: target,
  };
}

async function validateFileLinks({ filePath, workspace }) {
  const absolutePath = path.join(workspace, filePath);
  const markdown = await fs.readFile(absolutePath, "utf8");
  const failures = [];

  for (const target of extractMarkdownLinks(markdown)) {
    if (shouldIgnoreTarget(target)) {
      continue;
    }

    if (REMOTE_PROTOCOL_PATTERN.test(target)) {
      try {
        const result = await checkRemoteLink({ target });
        if (!result.ok) {
          failures.push(`${filePath}: ${target} returned ${result.status}`);
        }
      } catch (error) {
        failures.push(`${filePath}: ${target} failed: ${error.message}`);
      }
      continue;
    }

    const result = await checkRelativeLink({ filePath, target, workspace });
    if (!result.ok) {
      failures.push(
        `${filePath}: ${target} resolved to missing path ${result.path}`,
      );
    }
  }

  return failures;
}

async function main() {
  const workspace = process.cwd();
  const failures = [];

  for (const filePath of DEFAULT_FILES) {
    const fileFailures = await validateFileLinks({ filePath, workspace });
    failures.push(...fileFailures);
  }

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(failure);
    }
    process.exitCode = 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
