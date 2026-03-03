import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Player from "../models/Player.js";
import Tournament from "../models/Tournament.js";
import { signToken } from "../utils/jwt.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === "production";

  res.cookie("token", token, {
    httpOnly: true,
    secure: isProd,           // true on production (https)
    sameSite: isProd ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export const resolvers = {
  Date: {
    __serialize(value) {
      return new Date(value).toISOString();
    },
    __parseValue(value) {
      return new Date(value);
    },
    __parseLiteral(ast) {
      return ast.value ? new Date(ast.value) : null;
    },
  },

  Player: {
    user: async (parent) => User.findById(parent.user),
    tournaments: async (parent) => Tournament.find({ _id: { $in: parent.tournaments } }),
  },

  Tournament: {
    players: async (parent) => Player.find({ _id: { $in: parent.players } }),
  },

  Query: {
    me: async (_, __, ctx) => ctx.user,

    myPlayer: async (_, __, ctx) => {
      const u = requireAuth(ctx);
      return Player.findOne({ user: u._id });
    },

    users: async (_, __, ctx) => {
      requireRole(ctx, "Admin");
      return User.find().sort({ createdAt: -1 });
    },

    players: async (_, __, ctx) => {
      requireRole(ctx, "Admin");
      return Player.find().sort({ createdAt: -1 });
    },

    tournaments: async () => {
      return Tournament.find().sort({ date: 1 });
    },

    upcomingTournaments: async () => {
      return Tournament.find({ status: "Upcoming" }).sort({ date: 1 });
    },

    tournament: async (_, { id }) => {
      return Tournament.findById(id);
    },

    myTournamentHistory: async (_, __, ctx) => {
      const u = requireAuth(ctx);
      const player = await Player.findOne({ user: u._id });
      if (!player) return [];
      return Tournament.find({ _id: { $in: player.tournaments } }).sort({ date: -1 });
    },
  },

  Mutation: {
    register: async (_, { input }, ctx) => {
      const { username, email, password, role } = input;

      const existing = await User.findOne({ email: email.toLowerCase() });
      if (existing) throw new Error("Email already registered");

      const passwordHash = await bcrypt.hash(password, 10);

      const user = await User.create({
        username,
        email,
        passwordHash,
        role: role === "Admin" ? "Admin" : "Player",
      });

      // Create Player record automatically if role is Player
      let player = null;
      if (user.role === "Player") {
        player = await Player.create({ user: user._id, ranking: 1000, tournaments: [] });
      }

      const token = signToken({ userId: user._id, role: user.role });
      setAuthCookie(ctx.res, token);

      return { user, player };
    },

    login: async (_, { input }, ctx) => {
      const { email, password } = input;

      const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
      if (!user) throw new Error("Invalid email or password");

      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) throw new Error("Invalid email or password");

      const token = signToken({ userId: user._id, role: user.role });
      setAuthCookie(ctx.res, token);

      const safeUser = await User.findById(user._id);

      const player = await Player.findOne({ user: user._id });
      return { user: safeUser, player };
    },

    logout: async (_, __, ctx) => {
      ctx.res.clearCookie("token", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      });
      return true;
    },

    // ------------------- ADMIN -------------------
    createUser: async (_, { input }, ctx) => {
      requireRole(ctx, "Admin");
      const { username, email, password, role } = input;

      const exists = await User.findOne({ email: email.toLowerCase() });
      if (exists) throw new Error("Email already exists");

      const passwordHash = await bcrypt.hash(password, 10);

      const user = await User.create({
        username,
        email,
        passwordHash,
        role: role === "Admin" ? "Admin" : "Player",
      });

      if (user.role === "Player") {
        await Player.create({ user: user._id, ranking: 1000, tournaments: [] });
      }

      return user;
    },

    createTournament: async (_, { input }, ctx) => {
      requireRole(ctx, "Admin");
      const { name, game, date, status } = input;

      return Tournament.create({
        name,
        game,
        date,
        status: status || "Upcoming",
        players: [],
      });
    },

    updateTournament: async (_, { id, input }, ctx) => {
      requireRole(ctx, "Admin");
      const updated = await Tournament.findByIdAndUpdate(id, input, { new: true });
      if (!updated) throw new Error("Tournament not found");
      return updated;
    },

    deleteTournament: async (_, { id }, ctx) => {
      requireRole(ctx, "Admin");

      const t = await Tournament.findById(id);
      if (!t) throw new Error("Tournament not found");

      // remove tournament reference from players
      await Player.updateMany(
        { tournaments: id },
        { $pull: { tournaments: id } }
      );

      await Tournament.findByIdAndDelete(id);
      return true;
    },

    assignPlayerToTournament: async (_, { playerId, tournamentId }, ctx) => {
      requireRole(ctx, "Admin");

      const tournament = await Tournament.findById(tournamentId);
      if (!tournament) throw new Error("Tournament not found");

      const player = await Player.findById(playerId);
      if (!player) throw new Error("Player not found");

      // add player to tournament if not already
      if (!tournament.players.map(String).includes(String(playerId))) {
        tournament.players.push(playerId);
        await tournament.save();
      }

      // add tournament to player if not already
      if (!player.tournaments.map(String).includes(String(tournamentId))) {
        player.tournaments.push(tournamentId);
        await player.save();
      }

      return tournament;
    },

    updatePlayerRanking: async (_, { input }, ctx) => {
      requireRole(ctx, "Admin");
      const { playerId, ranking } = input;

      const player = await Player.findByIdAndUpdate(
        playerId,
        { ranking },
        { new: true }
      );
      if (!player) throw new Error("Player not found");
      return player;
    },

    // ------------------- PLAYER -------------------
    joinTournament: async (_, { tournamentId }, ctx) => {
      const u = requireAuth(ctx);
      if (u.role !== "Player") throw new Error("Only players can join tournaments");

      const tournament = await Tournament.findById(tournamentId);
      if (!tournament) throw new Error("Tournament not found");
      if (tournament.status !== "Upcoming") throw new Error("You can only join upcoming tournaments");

      const player = await Player.findOne({ user: u._id });
      if (!player) throw new Error("Player profile not found");

      const alreadyInTournament = tournament.players.map(String).includes(String(player._id));
      if (alreadyInTournament) throw new Error("Already joined this tournament");

      tournament.players.push(player._id);
      await tournament.save();

      player.tournaments.push(tournament._id);
      await player.save();

      return tournament;
    },
  },
};