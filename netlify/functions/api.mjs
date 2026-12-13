// One private Uvicorn worker per warm Netlify function instance.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const runtime = path.resolve(".local/offbeat-runtime");
let worker;
async function start() {
  const socketPath = "/tmp/offbeat-" + randomUUID() + ".sock";
  const database = process.env.NETLIFY_DB_URL || process.env.DATABASE_URL;
  if (!database) throw new Error("Database unavailable");
  if (!process.env.JWT_SECRET) throw new Error("Missing signing key");
  const child = spawn(
    path.join(runtime, "bin/python3.13"),
    [
      "-B",
      "-m",
      "uvicorn",
      "entrypoint:app",
      "--uds",
      socketPath,
      "--no-access-log",
      "--log-level",
      "warning",
    ],
    {
      cwd: path.join(runtime, "backend"),
      env: {
        ...process.env,
        PYTHONTZPATH: path.join(runtime, "zoneinfo"),
        DATABASE_URL: database.replace(
          /^postgres(ql)?:\/\//,
          "postgresql+psycopg://",
        ),
      },
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  child.unref();
  let failed = false;
  child.on("error", (error) => {
    console.error("Uvicorn launch failed", error.code);
    failed = true;
  });
  child.on("exit", () => {
    worker = undefined;
  });
  for (let i = 0; i < 400 && !failed && child.exitCode === null; i++) {
    if (existsSync(socketPath)) return socketPath;
    await delay(25);
  }
  child.kill();
  throw new Error("API startup failed");
}

export default async function api(request) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/"))
    return new Response(null, { status: 404 });
  const headers = {};
  for (const name of ["authorization", "content-type", "idempotency-key"]) {
    if (request.headers.has(name)) headers[name] = request.headers.get(name);
  }
  const body = Buffer.from(await request.arrayBuffer());
  headers["content-length"] = body.length;
  const socketPath = await (worker ??= start().catch((err) => {
    worker = undefined;
    throw err;
  }));
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath,
        method: request.method,
        path: url.pathname + url.search,
        headers,
        agent: false,
      },
      (res) => {
        const responseHeaders = { "cache-control": "private, no-store" };
        for (const key of ["content-type", "x-has-more", "www-authenticate"]) {
          if (res.headers[key]) responseHeaders[key] = res.headers[key];
        }
        let result = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          result += chunk;
        });
        res.on("error", reject);
        res.on("end", () =>
          resolve(
            new Response(res.statusCode === 204 ? null : result, {
              status: res.statusCode,
              headers: responseHeaders,
            }),
          ),
        );
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

export const config = { path: "/api/*" };
