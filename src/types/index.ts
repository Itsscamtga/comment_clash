// Core data types for the Reddit Comment Game

export interface GameConfig {
  maxParticipants: number;
  commentTimeLimit: number; // in seconds
  votingTimeLimit: number; // in seconds
  chaosRoundProbability: number; // 0.25 = 25%
  commentPowerProbability: number; // 0.20 = 20%
}

export interface SessionState {
  id: string;
  subredditId: string;
  phase: GamePhase;
  participants: string[]; // Reddit user IDs
  comments: CommentSubmission[];
  votes: VoteRecord[];
  config: GameConfig;
  createdAt: Date;
  expiresAt: Date;
  isActive: boolean;
}

export enum GamePhase {
  WAITING = 'waiting',
  COMMENTING = 'commenting',
  VOTING = 'voting',
  RESULTS = 'results',
  EXPIRED = 'expired'
}

export interface CommentSubmission {
  id: string;
  sessionId: string;
  userId: string;
  content: string;
  submittedAt: Date;
  hasPower?: boolean;
  powerType?: CommentPower;
}

export interface VoteRecord {
  id: string;
  sessionId: string;
  voterId: string;
  commentId: string;
  votedAt: Date;
  isDoubleVote?: boolean; // for power effects
}

export interface Player {
  userId: string;
  username: string;
  role: PlayerRole;
  stats: PlayerStats;
  karmaBalance: number;
  joinedAt: Date;
}

export interface PlayerStats {
  totalGames: number;
  wins: number;
  totalVotes: number;
  averageEloquenceScore: number;
  winStreak: number;
  bestWinStreak: number;
  achievements: string[];
}

export enum PlayerRole {
  NEWCOMER = 'newcomer',
  WORDSMITH = 'wordsmith',
  DEBATE_MASTER = 'debate_master',
  LEGEND = 'legend'
}

export enum CommentPower {
  DOUBLE_VOTES = 'double_votes',
  EXTRA_TIME = 'extra_time',
  CHAOS_TRIGGER = 'chaos_trigger'
}

export interface PowerEffect {
  type: CommentPower;
  description: string;
  karmaCost: number;
  isActive: boolean;
}

export interface LeaderboardEntry {
  userId: string;
  username: string;
  score: number;
  rank: number;
  eloquenceScore?: number;
}

export interface TimeCapsule {
  id: string;
  weekOf: Date;
  topComments: CommentSubmission[];
  topicTags: string[];
  createdAt: Date;
}

export interface ChaosEvent {
  id: string;
  type: string;
  description: string;
  effect: string;
  triggeredAt: Date;
}

// Error types
export class GameError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'GameError';
  }
}

export class ValidationError extends GameError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR');
  }
}

export class SessionError extends GameError {
  constructor(message: string) {
    super(message, 'SESSION_ERROR');
  }
}

// Response types
export interface GameResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}