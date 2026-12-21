import type { Request } from "express";
import { AppError } from "../application/errors/app-error.js";

export interface Pagination {
  page: number;
  limit: number;
  skip: number;
}

const parsePositiveInteger = (
  value: unknown,
  fallback: number,
  field: string,
  maximum: number
): number => {
  if (value === undefined) return fallback;

  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < 1 ||
    Number(value) > maximum
  ) {
    throw new AppError(400, `${field} must be an integer between 1 and ${maximum}`);
  }

  return Number(value);
};

export const parsePagination = (
  req: Request,
  options: { defaultLimit?: number; maxLimit?: number } = {}
): Pagination => {
  const maxLimit = options.maxLimit ?? 100;
  const page = parsePositiveInteger(req.query.page, 1, "page", 1_000_000);
  const limit = parsePositiveInteger(
    req.query.limit,
    options.defaultLimit ?? 20,
    "limit",
    maxLimit
  );

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};
