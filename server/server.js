import express from "express";
import "dotenv/config";
import cors from "cors";
import cookieParser from "cookie-parser";
import http from "node:http";
import { Server } from "socket.io";

import { connectDB } from "./config/db.js";
import { verifySessionToken } from "./lib/utils.js";
import User from "./models/userModel.js";
import userRouter from "./routes/userRoutes.js";
import messageRouter from "./routes/messageRoutes.js";

const app = express();
if (process.env.TRUSTED_PROXIES) app.set("trust proxy", process.env.TRUSTED_PROXIES.split(",").map((value) => value.trim()));
const port = process.env.PORT || 5001;
// const server = http.createServer(app);

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://ping-me-liyw.vercel.app", // no trailing slash
];

// Middleware
app.use(cookieParser());
app.use(
  cors({
    origin: allowedOrigins, // frontend origin
    credentials: true, // allow cookies to be sent
  }),
);

// Allow room for base64 encoding and the surrounding JSON.
app.use(express.json({ limit: "5mb" }));
app.use((error, req, res, next) => {
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Request too large. Images must be 3 MiB or smaller." });
  }
  next(error);
});
app.use((req, res, next) => {
  for (const image of [req.body?.image, req.body?.profilePic]) {
    if (typeof image !== "string" || !image.startsWith("data:")) continue;
    const payload = image.slice(image.indexOf(",") + 1);
    if (Buffer.byteLength(payload, "base64") > 3 * 1024 * 1024) {
      return res.status(413).json({ success: false, message: "Images must be 3 MiB or smaller" });
    }
  }
  next();
});

// routes
app.get("/api/status", (req, res) => {
  res.send("Server is listening");
});
app.use("/api/auth", userRouter);
app.use("/api/messages", messageRouter);

// create HTTP server
const server = http.createServer(app);

// Setup Socket.IO
export const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    callback(null, origin === undefined || allowedOrigins.includes(origin));
  },
});

io.engine.use(cookieParser());
io.use(async (socket, next) => {
  try {
    const session = verifySessionToken(socket.request.cookies.token);
    if (typeof session.userId !== "string")
      return next(new Error("Unauthorized"));
    const account = await User.exists({ _id: session.userId });
    if (
      !account ||
      !Number.isFinite(session.exp) ||
      session.exp * 1000 <= Date.now()
    ) {
      return next(new Error("Unauthorized"));
    }
    socket.data.userId = account._id.toString();
    socket.data.expiresAt = session.exp * 1000;
  } catch {
    return next(new Error("Unauthorized"));
  }
  next();
});

// store online users
const onlineUsers = new Set();

// Socket.io connection handler
io.on("connection", (socket) => {
  const { userId, expiresAt } = socket.data;
  const expiryTimer = setTimeout(
    () => {
      socket.emit("sessionExpired");
      socket.disconnect(true);
    },
    expiresAt - Date.now(),
  );
  console.log("User connected", userId);

  socket.join(`user:${userId}`);
  onlineUsers.add(userId);

  // Emit online users to all connected clients
  io.emit("getOnlineUsers", [...onlineUsers]);

  socket.on("disconnect", () => {
    clearTimeout(expiryTimer);
    console.log("User Disconnected", userId);
    if (!io.sockets.adapter.rooms.has(`user:${userId}`)) onlineUsers.delete(userId);
    io.emit("getOnlineUsers", [...onlineUsers]);
  });
});

// connect DB and start server
if (!process.env.JWT_SECRET?.trim()) throw new Error("JWT_SECRET is required");
await connectDB();
// Managed runtimes serve the exported server; local development binds a port.
if (process.env.NODE_ENV === "dev") {
  server.listen(port, () => console.log("Server started on PORT:", port));
}

// Export server for Vercel
export default server;
