// Base game error classes

export enum ErrorCode {
  // General errors
  UNKNOWN_ERROR = 'UNKNOWN_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  
  // Session errors
  SESSION_ERROR = 'SESSION_ERROR',
  SESSION_NOT_FOUND = 'SESSION_NOT_FOUND',
  SESSION_EXPIRED = 'SESSION_EXPIRED',
  SESSION_FULL = 'SESSION_FULL',
  SESSION_CREATION_FAILED = 'SESSION_CREATION_FAILED',
  
  // Player errors
  PLAYER_ERROR = 'PLAYER_ERROR',
  PLAYER_NOT_FOUND = 'PLAYER_NOT_FOUND',
  PLAYER_ALREADY_EXISTS = 'PLAYER_ALREADY_EXISTS',
  PLAYER_CREATION_FAILED = 'PLAYER_CREATION_FAILED',
  PLAYER_UPDATE_FAILED = 'PLAYER_UPDATE_FAILED',
  PLAYER_RETRIEVAL_FAILED = 'PLAYER_RETRIEVAL_FAILED',
  PLAYER_QUERY_FAILED = 'PLAYER_QUERY_FAILED',
  
  // Voting errors
  VOTING_ERROR = 'VOTING_ERROR',
  DUPLICATE_VOTE = 'DUPLICATE_VOTE',
  VOTING_CLOSED = 'VOTING_CLOSED',
  VOTE_VALIDATION_FAILED = 'VOTE_VALIDATION_FAILED',
  
  // Comment errors
  COMMENT_ERROR = 'COMMENT_ERROR',
  DUPLICATE_COMMENT = 'DUPLICATE_COMMENT',
  COMMENT_TOO_LONG = 'COMMENT_TOO_LONG',
  COMMENTING_CLOSED = 'COMMENTING_CLOSED',
  NO_COMMENTS_TO_ANALYZE = 'NO_COMMENTS_TO_ANALYZE',
  
  // Karma errors
  INSUFFICIENT_KARMA = 'INSUFFICIENT_KARMA',
  KARMA_RETRIEVAL_FAILED = 'KARMA_RETRIEVAL_FAILED',
  KARMA_EARN_FAILED = 'KARMA_EARN_FAILED',
  KARMA_SPEND_FAILED = 'KARMA_SPEND_FAILED',
  KARMA_UPDATE_FAILED = 'KARMA_UPDATE_FAILED',
  KARMA_AWARD_FAILED = 'KARMA_AWARD_FAILED',
  KARMA_VALIDATION_FAILED = 'KARMA_VALIDATION_FAILED',
  KARMA_TRANSFER_FAILED = 'KARMA_TRANSFER_FAILED',
  INVALID_KARMA_AMOUNT = 'INVALID_KARMA_AMOUNT',
  
  // Statistics errors
  STATS_UPDATE_FAILED = 'STATS_UPDATE_FAILED',
  ANALYTICS_FAILED = 'ANALYTICS_FAILED',
  GLOBAL_STATS_FAILED = 'GLOBAL_STATS_FAILED',
  COMPARISON_FAILED = 'COMPARISON_FAILED',
  LEADERBOARD_FAILED = 'LEADERBOARD_FAILED',
  TRANSACTION_HISTORY_FAILED = 'TRANSACTION_HISTORY_FAILED',
  
  // Achievement errors
  ACHIEVEMENT_NOT_FOUND = 'ACHIEVEMENT_NOT_FOUND',
  ACHIEVEMENT_AWARD_FAILED = 'ACHIEVEMENT_AWARD_FAILED',
  
  // Power system errors
  POWER_PURCHASE_FAILED = 'POWER_PURCHASE_FAILED',
  POWER_ACTIVATION_FAILED = 'POWER_ACTIVATION_FAILED',
  POWER_CONSUMPTION_FAILED = 'POWER_CONSUMPTION_FAILED',
  INVENTORY_RETRIEVAL_FAILED = 'INVENTORY_RETRIEVAL_FAILED',
  ACTIVE_POWERS_FAILED = 'ACTIVE_POWERS_FAILED',
  ACTIVATION_NOT_FOUND = 'ACTIVATION_NOT_FOUND',
  MARKETPLACE_STATS_FAILED = 'MARKETPLACE_STATS_FAILED',
  RECOMMENDATIONS_FAILED = 'RECOMMENDATIONS_FAILED',
  
  // Kiro AI errors
  KIRO_ANALYSIS_FAILED = 'KIRO_ANALYSIS_FAILED',
  KIRO_TIMEOUT = 'KIRO_TIMEOUT',
  VERDICT_GENERATION_FAILED = 'VERDICT_GENERATION_FAILED',
  FEEDBACK_DELIVERY_FAILED = 'FEEDBACK_DELIVERY_FAILED',
  FEEDBACK_SYSTEM_ERROR = 'FEEDBACK_SYSTEM_ERROR',
  FEEDBACK_RETRIEVAL_FAILED = 'FEEDBACK_RETRIEVAL_FAILED',
  SESSION_FEEDBACK_NOT_FOUND = 'SESSION_FEEDBACK_NOT_FOUND',
  PERSONALIZED_FEEDBACK_FAILED = 'PERSONALIZED_FEEDBACK_FAILED',
  FEEDBACK_HISTORY_FAILED = 'FEEDBACK_HISTORY_FAILED',
  WILD_CARD_FAILED = 'WILD_CARD_FAILED',
  
  // Integration errors
  INTEGRATION_ERROR = 'INTEGRATION_ERROR',
  KIRO_API_ERROR = 'KIRO_API_ERROR',
  REDDIT_API_ERROR = 'REDDIT_API_ERROR'
}

export class GameError extends Error {
  public readonly code: string;
  public readonly statusCode: number;

  constructor(message: string, code: string, statusCode: number = 500) {
    super(message);
    this.name = 'GameError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export class ValidationError extends GameError {
  constructor(message: string, field?: string) {
    super(message, 'VALIDATION_ERROR', 400);
    this.name = 'ValidationError';
    if (field) {
      this.message = `${field}: ${message}`;
    }
  }
}

export class SessionError extends GameError {
  constructor(message: string, code: string = 'SESSION_ERROR') {
    super(message, code, 400);
    this.name = 'SessionError';
  }
}

export class SessionNotFoundError extends SessionError {
  constructor(sessionId: string) {
    super(`Session ${sessionId} not found`, 'SESSION_NOT_FOUND');
  }
}

export class SessionExpiredError extends SessionError {
  constructor(sessionId: string) {
    super(`Session ${sessionId} has expired`, 'SESSION_EXPIRED');
  }
}

export class SessionFullError extends SessionError {
  constructor(sessionId: string) {
    super(`Session ${sessionId} is full`, 'SESSION_FULL');
  }
}

export class PlayerError extends GameError {
  constructor(message: string, code: string = 'PLAYER_ERROR') {
    super(message, code, 400);
    this.name = 'PlayerError';
  }
}

export class PlayerNotFoundError extends PlayerError {
  constructor(userId: string) {
    super(`Player ${userId} not found`, 'PLAYER_NOT_FOUND');
  }
}

export class InsufficientKarmaError extends PlayerError {
  constructor(required: number, available: number) {
    super(`Insufficient karma: required ${required}, available ${available}`, 'INSUFFICIENT_KARMA');
  }
}

export class VotingError extends GameError {
  constructor(message: string, code: string = 'VOTING_ERROR') {
    super(message, code, 400);
    this.name = 'VotingError';
  }
}

export class DuplicateVoteError extends VotingError {
  constructor(userId: string, sessionId: string) {
    super(`User ${userId} has already voted in session ${sessionId}`, 'DUPLICATE_VOTE');
  }
}

export class VotingClosedError extends VotingError {
  constructor(sessionId: string) {
    super(`Voting is closed for session ${sessionId}`, 'VOTING_CLOSED');
  }
}

export class CommentError extends GameError {
  constructor(message: string, code: string = 'COMMENT_ERROR') {
    super(message, code, 400);
    this.name = 'CommentError';
  }
}

export class DuplicateCommentError extends CommentError {
  constructor(userId: string, sessionId: string) {
    super(`User ${userId} has already commented in session ${sessionId}`, 'DUPLICATE_COMMENT');
  }
}

export class CommentTooLongError extends CommentError {
  constructor(length: number, maxLength: number) {
    super(`Comment too long: ${length} characters, maximum ${maxLength}`, 'COMMENT_TOO_LONG');
  }
}

export class CommentingClosedError extends CommentError {
  constructor(sessionId: string) {
    super(`Commenting is closed for session ${sessionId}`, 'COMMENTING_CLOSED');
  }
}

export class IntegrationError extends GameError {
  constructor(message: string, service: string) {
    super(`${service} integration error: ${message}`, 'INTEGRATION_ERROR', 502);
    this.name = 'IntegrationError';
  }
}

export class KiroAPIError extends IntegrationError {
  constructor(message: string) {
    super(message, 'Kiro API');
  }
}

export class RedditAPIError extends IntegrationError {
  constructor(message: string) {
    super(message, 'Reddit API');
  }
}

// Error handler utility
export class ErrorHandler {
  static handle(error: unknown): GameError {
    if (error instanceof GameError) {
      return error;
    }

    if (error instanceof Error) {
      return new GameError(error.message, 'UNKNOWN_ERROR');
    }

    return new GameError('An unknown error occurred', 'UNKNOWN_ERROR');
  }

  static isRetryable(error: GameError): boolean {
    const retryableCodes = [
      'INTEGRATION_ERROR',
      'REDIS_CONNECTION_ERROR',
      'TIMEOUT_ERROR'
    ];
    return retryableCodes.includes(error.code);
  }
}