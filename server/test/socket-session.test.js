import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createRequire } from "node:module";
import test from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/userModel.js";
import Message from "../models/messageModel.js";
import { generateToken } from "../lib/utils.js";

// Exercise the same Socket.IO client version used by the browser.
const { io: connect } = createRequire(
  new URL("../../client/package.json", import.meta.url),
)("socket.io-client");

test(
  "socket admission and private delivery use the session cookie",
  { timeout: 10000 },
  async (t) => {
    process.env.JWT_SECRET = randomBytes(32).toString("hex");
    process.env.NODE_ENV = "test";
    const sender = new mongoose.Types.ObjectId().toString();
    const recipient = new mongoose.Types.ObjectId().toString();
    const accounts = new Set([sender, recipient]);
    t.mock.method(mongoose, "connect", async () => mongoose);
    t.mock.method(User, "exists", async ({ _id }) =>
      accounts.has(_id) ? { _id } : null,
    );
    t.mock.method(Message, "create", async (message) => message);

    const { default: server, io } = await import("../server.js");
    const { sendMessage } = await import("../controllers/messageController.js");
    const clients = [];
    t.after(async () => {
      for (const client of clients) client.close();
      await io.close();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;

    function client(
      token,
      transport = "websocket",
      origin = "http://localhost:5173",
    ) {
      const headers = { Origin: origin };
      if (token) headers.Cookie = "token=" + token;
      const socket = connect(url, {
        transports: [transport],
        extraHeaders: headers,
        reconnection: false,
        forceNew: true,
      });
      clients.push(socket);
      return socket;
    }

    const expired = jwt.sign({ userId: sender }, process.env.JWT_SECRET, {
      expiresIn: -1,
    });
    const removed = generateToken(new mongoose.Types.ObjectId());
    for (const token of [undefined, "invalid", expired, removed]) {
      const [error] = await once(client(token), "connect_error");
      assert.equal(error.message, "Unauthorized");
    }
    await once(
      client(generateToken(sender), "websocket", "https://untrusted.invalid"),
      "connect_error",
    );
    assert.equal(io.sockets.sockets.size, 0);

    const senderSocket = client(generateToken(sender));
    await once(senderSocket, "connect");
    const recipientSocket = client(generateToken(recipient), "polling");
    await once(recipientSocket, "connect");
    const secondTab = client(generateToken(recipient));
    await once(secondTab, "connect");
    const presence = once(senderSocket, "getOnlineUsers");
    secondTab.disconnect();
    const [online] = await presence;
    assert.ok(online.includes(recipient));

    const received = once(recipientSocket, "newMessage");
    const senderEvents = [];
    senderSocket.on("newMessage", (message) => senderEvents.push(message));
    const response = { status: () => response, json: () => {} };
    await sendMessage(
      {
        user: { _id: sender },
        params: { id: recipient },
        body: { text: "hello" },
      },
      response,
    );
    const [message] = await received;
    assert.equal(message.text, "hello");
    assert.equal(message.receiverId, recipient);
    // A later event on the same connection acts as a delivery barrier.
    const barrier = once(senderSocket, "auditComplete");
    io.emit("auditComplete");
    await barrier;
    assert.deepEqual(senderEvents, []);
  },
);
