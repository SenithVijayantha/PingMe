import type { Handler } from "../lib/http.js";
import { errorMessage, sessionUser } from "../lib/http.js";
import type { SessionUser } from "../models/userModel.js";
import type { MessageDocument } from "../models/messageModel.js";
import cloudinary from "../config/cloudinary.js";
import Message from "../models/messageModel.js";
import User from "../models/userModel.js";
import { io, userSocketMap } from "../server.js";

type IdParams = { id: string };
type SendBody = { text?: string; image?: string };

// Get all users (exclude logged in User)
export const getUsersForSidebar: Handler<{ users: SessionUser[]; unseenMessages: Record<string, number> }> = async (req, res) => {
  try {
    const userId = sessionUser(req)._id;
    const filteredUsers = await User.find({ _id: { $ne: userId } }).select(
      "-password"
    );

    // Count unseen messages
    const unseenMessages: Record<string, number> = {};
    const promises = filteredUsers.map(async (user) => {
      const messages = await Message.find({
        senderId: user._id, // the other user’s ID (who sent the messages)
        receiverId: userId, // the currently logged-in user (the one viewing the sidebar)
        seen: false,
      });

      if (messages.length > 0) {
        unseenMessages[user._id.toString()] = messages.length;
      }
    });

    // Wait for all asynchronous message queries to complete before continuing.
    // Using Promise.all allows all database calls to run in parallel instead of sequentially,
    // improving performance and ensuring unseenMessages is fully populated.
    await Promise.all(promises);

    return res
      .status(200)
      .json({ success: true, users: filteredUsers, unseenMessages });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in getUsersForSidebar:", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// Get all messages for selected user
export const getMessages: Handler<{ messages: MessageDocument[] }, unknown, IdParams> = async (req, res) => {
  try {
    const { id: selectedUserId } = req.params;
    const myID = sessionUser(req)._id;

    const messages = await Message.find({
      $or: [
        { senderId: myID, receiverId: selectedUserId },
        { senderId: selectedUserId, receiverId: myID },
      ],
    });

    await Message.updateMany(
      { senderId: selectedUserId, receiverId: myID },
      { seen: true }
    );

    return res.status(200).json({ success: true, messages });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in getMessages:", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// Mark messages as seen
export const markMessagesAsSeen: Handler<object, unknown, IdParams> = async (req, res) => {
  try {
    const { id } = req.params;
    await Message.findByIdAndUpdate(id, { seen: true });
    return res.status(200).json({ success: true });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in markMessagesAsSeen:", error);
    }
    return res.status(500).json({
      success: false,
      message: errorMessage(error),
    });
  }
};

// Send message to a user
export const sendMessage: Handler<{ newMessage: MessageDocument }, SendBody, IdParams> = async (req, res) => {
  try {
    const { text, image } = req.body;
    const receiverId = req.params.id;
    const senderId = sessionUser(req)._id;

    let imageUrl;
    if (image) {
      const uploadResponse = await cloudinary.uploader.upload(image);
      imageUrl = uploadResponse.secure_url;
    }

    const newMessage = await Message.create({
      senderId,
      receiverId,
      text,
      image: imageUrl,
    });

    // Emit the new message to the receiver's socket
    const receiverSocketId = userSocketMap[receiverId];
    if (receiverSocketId) {
      io.to(receiverSocketId).emit("newMessage", newMessage);
    }

    return res.status(201).json({ success: true, newMessage });
  } catch {
    // Preserve the existing send failure behavior.
  }
};
