import { verifyToken } from "../utils/jwt.js";
import User from "../models/User.js";

export async function buildContext({ req, res }) {
  let user = null;

  const token = req.cookies?.token;
  if (token) {
    try {
      const decoded = verifyToken(token);
      user = await User.findById(decoded.userId);
    } catch (e) {
      user = null;
    }
  }

  return { req, res, user };
}