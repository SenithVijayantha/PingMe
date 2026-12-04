import type { MessageDocument } from "./models/messageModel.js";
import express from "express";
import "dotenv/config";
import cors from "cors";
import cookieParser from "cookie-parser";
import http from "node:http";
import { Server } from "socket.io";

import { connectDB } from "./config/db.js";
import userRouter from "./routes/userRoutes.js";
import messageRouter from "./routes/messageRoutes.js";

const app = express();
const port = process.env.PORT || 5001;
// const server = http.createServer(app);

const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://ping-me-liyw.vercel.app" // no trailing slash
];

// Middleware
app.use(express.json({ limit: "4mb" }));
app.use(cookieParser());
app.use(
  cors({
    origin: allowedOrigins, // frontend origin
    credentials: true, // allow cookies to be sent
  })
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
interface ServerEvents {
  getOnlineUsers: (userIds: string[]) => void;
  newMessage: (message: MessageDocument) => void;
}

export const io = new Server<Record<string, never>, ServerEvents>(server, {
  cors: {
    origin: "*",
  },
});

// store online users
export const userSocketMap: Partial<Record<string, string>> = {}; // {userId: socketId}

// Socket.io connection handler
io.on("connection", (socket) => {
  const queryId = socket.handshake.query.userId;
  const userId = Array.isArray(queryId) ? queryId.join(",") : queryId;
  console.log("User connected", userId);

  if (userId) userSocketMap[userId] = socket.id;

  // Emit online users to all connected clients
  io.emit("getOnlineUsers", Object.keys(userSocketMap));

  socket.on("disconnect", () => {
    console.log("User Disconnected", userId);
    if (userId) delete userSocketMap[userId];
    io.emit("getOnlineUsers", Object.keys(userSocketMap));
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
