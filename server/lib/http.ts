import type { Request, RequestHandler } from "express";
import type { SessionUser } from "../models/userModel.js";

declare module "express-serve-static-core" {
  interface Request {
    user?: SessionUser;
  }
}

type Failure = { success: false; message?: string };
type Empty = Record<string, never>;

export type Handler<Result extends object = object, Body = unknown, Params = Empty> =
  RequestHandler<Params, ({ success: true } & Result) | Failure, Body>;

export function sessionUser(req: Pick<Request, "user">): SessionUser {
  if (!req.user) throw new Error("Authenticated user missing");
  return req.user;
}

export function errorMessage(error: unknown): string | undefined {
  return typeof error === "object" && error !== null &&
    "message" in error && typeof error.message === "string"
    ? error.message
    : undefined;
}
