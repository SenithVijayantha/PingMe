import type { Types } from "mongoose";
import { requiredEnv } from "../config/env.js";
import jwt from "jsonwebtoken";

// generate a token for a user
export const generateToken = (userId: Types.ObjectId) => {
  const token = jwt.sign({ userId }, requiredEnv("JWT_SECRET"), {
    expiresIn: "7d",
  });
  return token;
};
