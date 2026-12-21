import test from "node:test";
import assert from "node:assert/strict";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../../src/application/errors/app-error.js";
import { parsePagination } from "../../src/lib/pagination.js";
import { createRateLimiter } from "../../src/middleware/rate-limit.js";

test("pagination accepts bounded integer pages", () => {
  const req = { query: { page: "2", limit: "25" } } as unknown as Request;
  assert.deepEqual(parsePagination(req, { maxLimit: 50 }), {
    page: 2,
    limit: 25,
    skip: 25,
  });
});

test("pagination rejects fractional, zero and oversized values", () => {
  for (const query of [
    { page: "0" },
    { page: "-1" },
    { page: "1.5" },
    { limit: "101" },
    { page: ["1", "2"] },
  ]) {
    const req = { query } as unknown as Request;
    assert.throws(() => parsePagination(req, { maxLimit: 100 }), AppError);
  }
});

test("rate limiter emits headers and blocks requests above its limit", () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 1 });
  const req = { ip: "127.0.0.9" } as Request;
  const headers = new Map<string, string>();
  const res = {
    setHeader: (key: string, value: string) => headers.set(key, value),
  } as unknown as Response;

  let nextError: unknown;
  const next = ((error?: unknown) => { nextError = error; }) as NextFunction;

  limiter(req, res, next);
  assert.equal(nextError, undefined);
  assert.equal(headers.get("RateLimit-Limit"), "1");
  assert.equal(headers.get("RateLimit-Remaining"), "0");

  limiter(req, res, next);
  assert.ok(nextError instanceof AppError);
  assert.equal((nextError as AppError).statusCode, 429);
  assert.ok(headers.has("Retry-After"));
});
