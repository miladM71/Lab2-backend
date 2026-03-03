import { gql } from "graphql-tag";

export const typeDefs = gql`
  scalar Date

  type User {
    _id: ID!
    username: String!
    email: String!
    role: String!
    createdAt: String
    updatedAt: String
  }

  type Player {
    _id: ID!
    user: User!
    ranking: Int!
    tournaments: [Tournament!]!
    createdAt: String
    updatedAt: String
  }

  type Tournament {
    _id: ID!
    name: String!
    game: String!
    date: Date!
    players: [Player!]!
    status: String!
    createdAt: String
    updatedAt: String
  }

  type AuthPayload {
    user: User!
    player: Player
  }

  input RegisterInput {
    username: String!
    email: String!
    password: String!
    role: String
  }

  input LoginInput {
    email: String!
    password: String!
  }

  input CreateUserInput {
    username: String!
    email: String!
    password: String!
    role: String!
  }

  input CreateTournamentInput {
    name: String!
    game: String!
    date: Date!
    status: String
  }

  input UpdateTournamentInput {
    name: String
    game: String
    date: Date
    status: String
  }

  input UpdatePlayerRankingInput {
    playerId: ID!
    ranking: Int!
  }

  type Query {
    me: User
    myPlayer: Player

    users: [User!]!              # Admin
    players: [Player!]!          # Admin
    tournaments: [Tournament!]!
    upcomingTournaments: [Tournament!]!
    tournament(id: ID!): Tournament

    myTournamentHistory: [Tournament!]!  # Player
  }

  type Mutation {
    register(input: RegisterInput!): AuthPayload!
    login(input: LoginInput!): AuthPayload!
    logout: Boolean!

    createUser(input: CreateUserInput!): User!                 # Admin
    createTournament(input: CreateTournamentInput!): Tournament!# Admin
    updateTournament(id: ID!, input: UpdateTournamentInput!): Tournament! # Admin
    deleteTournament(id: ID!): Boolean!                         # Admin

    assignPlayerToTournament(playerId: ID!, tournamentId: ID!): Tournament! # Admin

    joinTournament(tournamentId: ID!): Tournament!              # Player
    updatePlayerRanking(input: UpdatePlayerRankingInput!): Player! # Admin
  }
`;