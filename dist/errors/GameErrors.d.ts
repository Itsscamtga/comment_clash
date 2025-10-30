export declare enum ErrorCode {
    UNKNOWN_ERROR = "UNKNOWN_ERROR",
    VALIDATION_ERROR = "VALIDATION_ERROR",
    SESSION_ERROR = "SESSION_ERROR",
    SESSION_NOT_FOUND = "SESSION_NOT_FOUND",
    SESSION_EXPIRED = "SESSION_EXPIRED",
    SESSION_FULL = "SESSION_FULL",
    SESSION_CREATION_FAILED = "SESSION_CREATION_FAILED",
    PLAYER_ERROR = "PLAYER_ERROR",
    PLAYER_NOT_FOUND = "PLAYER_NOT_FOUND",
    PLAYER_ALREADY_EXISTS = "PLAYER_ALREADY_EXISTS",
    PLAYER_CREATION_FAILED = "PLAYER_CREATION_FAILED",
    PLAYER_UPDATE_FAILED = "PLAYER_UPDATE_FAILED",
    PLAYER_RETRIEVAL_FAILED = "PLAYER_RETRIEVAL_FAILED",
    PLAYER_QUERY_FAILED = "PLAYER_QUERY_FAILED",
    VOTING_ERROR = "VOTING_ERROR",
    DUPLICATE_VOTE = "DUPLICATE_VOTE",
    VOTING_CLOSED = "VOTING_CLOSED",
    VOTE_VALIDATION_FAILED = "VOTE_VALIDATION_FAILED",
    COMMENT_ERROR = "COMMENT_ERROR",
    DUPLICATE_COMMENT = "DUPLICATE_COMMENT",
    COMMENT_TOO_LONG = "COMMENT_TOO_LONG",
    COMMENTING_CLOSED = "COMMENTING_CLOSED",
    NO_COMMENTS_TO_ANALYZE = "NO_COMMENTS_TO_ANALYZE",
    INSUFFICIENT_KARMA = "INSUFFICIENT_KARMA",
    KARMA_RETRIEVAL_FAILED = "KARMA_RETRIEVAL_FAILED",
    KARMA_EARN_FAILED = "KARMA_EARN_FAILED",
    KARMA_SPEND_FAILED = "KARMA_SPEND_FAILED",
    KARMA_UPDATE_FAILED = "KARMA_UPDATE_FAILED",
    KARMA_AWARD_FAILED = "KARMA_AWARD_FAILED",
    KARMA_VALIDATION_FAILED = "KARMA_VALIDATION_FAILED",
    KARMA_TRANSFER_FAILED = "KARMA_TRANSFER_FAILED",
    INVALID_KARMA_AMOUNT = "INVALID_KARMA_AMOUNT",
    STATS_UPDATE_FAILED = "STATS_UPDATE_FAILED",
    ANALYTICS_FAILED = "ANALYTICS_FAILED",
    GLOBAL_STATS_FAILED = "GLOBAL_STATS_FAILED",
    COMPARISON_FAILED = "COMPARISON_FAILED",
    LEADERBOARD_FAILED = "LEADERBOARD_FAILED",
    TRANSACTION_HISTORY_FAILED = "TRANSACTION_HISTORY_FAILED",
    ACHIEVEMENT_NOT_FOUND = "ACHIEVEMENT_NOT_FOUND",
    ACHIEVEMENT_AWARD_FAILED = "ACHIEVEMENT_AWARD_FAILED",
    POWER_PURCHASE_FAILED = "POWER_PURCHASE_FAILED",
    POWER_ACTIVATION_FAILED = "POWER_ACTIVATION_FAILED",
    POWER_CONSUMPTION_FAILED = "POWER_CONSUMPTION_FAILED",
    INVENTORY_RETRIEVAL_FAILED = "INVENTORY_RETRIEVAL_FAILED",
    ACTIVE_POWERS_FAILED = "ACTIVE_POWERS_FAILED",
    ACTIVATION_NOT_FOUND = "ACTIVATION_NOT_FOUND",
    MARKETPLACE_STATS_FAILED = "MARKETPLACE_STATS_FAILED",
    RECOMMENDATIONS_FAILED = "RECOMMENDATIONS_FAILED",
    KIRO_ANALYSIS_FAILED = "KIRO_ANALYSIS_FAILED",
    KIRO_TIMEOUT = "KIRO_TIMEOUT",
    VERDICT_GENERATION_FAILED = "VERDICT_GENERATION_FAILED",
    FEEDBACK_DELIVERY_FAILED = "FEEDBACK_DELIVERY_FAILED",
    FEEDBACK_SYSTEM_ERROR = "FEEDBACK_SYSTEM_ERROR",
    FEEDBACK_RETRIEVAL_FAILED = "FEEDBACK_RETRIEVAL_FAILED",
    SESSION_FEEDBACK_NOT_FOUND = "SESSION_FEEDBACK_NOT_FOUND",
    PERSONALIZED_FEEDBACK_FAILED = "PERSONALIZED_FEEDBACK_FAILED",
    FEEDBACK_HISTORY_FAILED = "FEEDBACK_HISTORY_FAILED",
    WILD_CARD_FAILED = "WILD_CARD_FAILED",
    INTEGRATION_ERROR = "INTEGRATION_ERROR",
    KIRO_API_ERROR = "KIRO_API_ERROR",
    REDDIT_API_ERROR = "REDDIT_API_ERROR"
}
export declare class GameError extends Error {
    readonly code: string;
    readonly statusCode: number;
    constructor(message: string, code: string, statusCode?: number);
}
export declare class ValidationError extends GameError {
    constructor(message: string, field?: string);
}
export declare class SessionError extends GameError {
    constructor(message: string, code?: string);
}
export declare class SessionNotFoundError extends SessionError {
    constructor(sessionId: string);
}
export declare class SessionExpiredError extends SessionError {
    constructor(sessionId: string);
}
export declare class SessionFullError extends SessionError {
    constructor(sessionId: string);
}
export declare class PlayerError extends GameError {
    constructor(message: string, code?: string);
}
export declare class PlayerNotFoundError extends PlayerError {
    constructor(userId: string);
}
export declare class InsufficientKarmaError extends PlayerError {
    constructor(required: number, available: number);
}
export declare class VotingError extends GameError {
    constructor(message: string, code?: string);
}
export declare class DuplicateVoteError extends VotingError {
    constructor(userId: string, sessionId: string);
}
export declare class VotingClosedError extends VotingError {
    constructor(sessionId: string);
}
export declare class CommentError extends GameError {
    constructor(message: string, code?: string);
}
export declare class DuplicateCommentError extends CommentError {
    constructor(userId: string, sessionId: string);
}
export declare class CommentTooLongError extends CommentError {
    constructor(length: number, maxLength: number);
}
export declare class CommentingClosedError extends CommentError {
    constructor(sessionId: string);
}
export declare class IntegrationError extends GameError {
    constructor(message: string, service: string);
}
export declare class KiroAPIError extends IntegrationError {
    constructor(message: string);
}
export declare class RedditAPIError extends IntegrationError {
    constructor(message: string);
}
export declare class ErrorHandler {
    static handle(error: unknown): GameError;
    static isRetryable(error: GameError): boolean;
}
