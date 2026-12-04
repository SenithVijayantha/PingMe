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

    // Count unseen messages
    const unseenMessages = {};
    const promises = filteredUsers.map(async (user) => {
      const messages = await Message.find({
        senderId: user._id, // the other user’s ID (who sent the messages)
        receiverId: userId, // the currently logged-in user (the one viewing the sidebar)
        seen: false,
      });

      if (messages.length > 0) {
        unseenMessages[user._id] = messages.length;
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
      message: error.message,
    });
  }
};

// Get all messages for selected user
export const getMessages = async (req, res) => {
  try {
    const { id: selectedUserId } = req.params;
    const myID = req.user._id;

    const messages = await Message.find({
      $or: [
        { senderId: myID, receiverId: selectedUserId },
        { senderId: selectedUserId, receiverId: myID },
      ],
    });

    const unread = messages.filter((message) => !message.seen && String(message.receiverId) === String(myID));
    if (unread.length) {
      await Message.updateMany(
        { _id: { $in: unread.map((message) => message._id) }, receiverId: myID },
        { seen: true }
      );
      for (const message of unread) message.seen = true;
    }

    return res.status(200).json({ success: true, messages });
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
    const { text, image } = req.body;
    const receiverId = req.params.id;
    const senderId = req.user._id;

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
