import mongoose from "mongoose";
import cloudinary from "../config/cloudinary.js";
import Message from "../models/messageModel.js";
import User from "../models/userModel.js";
import { io } from "../server.js";

// Get all users (exclude logged in User)
export const getUsersForSidebar = async (req, res) => {
  try {
    const userId = req.user._id;
    const filteredUsers = await User.find({ _id: { $ne: userId } }).select(
      "-password"
    );

    const counts = await Message.aggregate([
      { $match: { receiverId: userId, seen: false } },
      { $group: { _id: "$senderId", count: { $sum: 1 } } },
    ]);
    const unseenMessages = Object.fromEntries(counts.map(({ _id, count }) => [String(_id), count]));

    return res
      .status(200)
      .json({ success: true, users: filteredUsers, unseenMessages });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in getUsersForSidebar:", error);
    }
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const historyPageSize = 50;

// Load one conversation page, newest first in the database.
export const getMessages = async (req, res) => {
  try {
    const { id: selectedUserId } = req.params;
    const myID = req.user._id;

    const filter = {
      $or: [
        { senderId: myID, receiverId: selectedUserId },
        { senderId: selectedUserId, receiverId: myID },
      ],
    };
    const before = req.query.before;
    if (before !== undefined) {
      const cursor = typeof before === "string" && /^(\d{1,15})-([a-f\d]{24})$/i.exec(before);
      if (!cursor) return res.status(400).json({ success: false, message: "Invalid history cursor" });
      const time = new Date(Number(cursor[1]));
      filter.$and = [{ $or: [
        { createdAt: { $lt: time } },
        { createdAt: time, _id: { $lt: cursor[2] } },
      ] }];
    }
    const messages = await Message.find(filter).sort({ createdAt: -1, _id: -1 }).limit(historyPageSize + 1);
    const hasMore = messages.length > historyPageSize;
    if (hasMore) messages.pop();
    messages.reverse();
    const oldest = messages[0];
    const nextCursor = hasMore ? `${oldest.createdAt.getTime()}-${oldest._id}` : null;

    const unread = messages.filter((message) => !message.seen && String(message.receiverId) === String(myID));
    if (unread.length) {
      await Message.updateMany(
        { _id: { $in: unread.map((message) => message._id) }, receiverId: myID },
        { seen: true }
      );
      for (const message of unread) message.seen = true;
    }

    const remainingUnread = await Message.countDocuments({ senderId: selectedUserId, receiverId: myID, seen: false });
    return res.status(200).json({ success: true, messages, nextCursor, remainingUnread });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in getMessages:", error);
    }
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Mark messages as seen
export const markMessagesAsSeen = async (req, res) => {
  try {
    const { id } = req.params;
    const message = await Message.findOneAndUpdate({ _id: id, receiverId: req.user._id }, { seen: true });
    if (!message) return res.status(404).json({ success: false, message: "Message not found" });
    return res.status(200).json({ success: true });
  } catch (error) {
    if (process.env.NODE_ENV === "dev") {
      console.error("Error in markMessagesAsSeen:", error);
    }
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Send message to a user
export const sendMessage = async (req, res) => {
  try {
    const { text, image } = req.body ?? {};
    const receiverId = req.params.id;
    const senderId = req.user._id;

    if ((text != null && typeof text !== "string") ||
        (image != null && (typeof image !== "string" || !/^data:image\/[\w.+-]+;base64,[a-z\d+/]+=*$/i.test(image))) ||
        (!text?.trim() && !image)) {
      return res.status(400).json({ success: false, message: "Provide text or an image" });
    }
    if (!mongoose.isObjectIdOrHexString(receiverId)) {
      return res.status(400).json({ success: false, message: "Invalid recipient" });
    }
    if (!await User.exists({ _id: receiverId })) {
      return res.status(404).json({ success: false, message: "Recipient not found" });
    }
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
    io.to(`user:${receiverId}`).emit("newMessage", newMessage);

    return res.status(201).json({ success: true, newMessage });
  } catch (error) {
    console.error("Message delivery failed", error.name);
    return res.status(500).json({ success: false, message: "Could not send message" });
  }
};
