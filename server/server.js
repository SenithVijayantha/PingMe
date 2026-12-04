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
const port = process.env.PORT || 5001;
// const server = http.createServer(app);

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://ping-me-liyw.vercel.app", // no trailing slash
];

// Middleware
app.use(express.json({ limit: "4mb" }));
app.use(cookieParser());
app.use(
  cors({
    origin: allowedOrigins, // frontend origin
    credentials: true, // allow cookies to be sent
  }),
);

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
    () => socket.disconnect(true),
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
try {
  await connectDB();
  // Vercel provides the HTTP listener for the exported server; only bind a
  // port when running locally (`npm run server` / `npm start`).
  if (process.env.NODE_ENV === "dev") {
    server.listen(port, () => console.log("Server started on PORT:", port));
  }
} catch (error) {
  console.error(error);
}

// Export server for Vercel
export default server;
