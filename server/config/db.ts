import { requiredEnv } from "./env.js";
import mongoose from "mongoose";

export const connectDB = async () => {
  try {
    mongoose.connection.on("connected", () =>
      console.log("Database Connected")
    );
    await mongoose.connect(requiredEnv("MONGO_URI"));
  } catch (error) {
    console.error(error);
  }
};
