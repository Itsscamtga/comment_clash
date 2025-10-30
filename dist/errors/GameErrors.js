// Base game error classes
export var ErrorCode;
(function (ErrorCode) {
    // General errors
    ErrorCode["UNKNOWN_ERROR"] = "UNKNOWN_ERROR";
    ErrorCode["VALIDATION_ERROR"] = "VALIDATION_ERROR";
    // Session errors
    ErrorCode["SESSION_ERROR"] = "SESSION_ERROR";
    ErrorCode["SESSION_NOT_FOUND"] = "SESSION_NOT_FOUND";
    ErrorCode["SESSION_EXPIRED"] = "SESSION_EXPIRED";
    ErrorCode["SESSION_FULL"] = "SESSION_FULL";
    ErrorCode["SESSION_CREATION_FAILED"] = "SESSION_CREATION_FAILED";
    // Player errors
    ErrorCode["PLAYER_ERROR"] = "PLAYER_ERROR";
    ErrorCode["PLAYER_NOT_FOUND"] = "PLAYER_NOT_FOUND";
    ErrorCode["PLAYER_ALREADY_EXISTS"] = "PLAYER_ALREADY_EXISTS";
    ErrorCode["PLAYER_CREATION_FAILED"] = "PLAYER_CREATION_FAILED";
    ErrorCode["PLAYER_UPDATE_FAILED"] = "PLAYER_UPDATE_FAILED";
    ErrorCode["PLAYER_RETRIEVAL_FAILED"] = "PLAYER_RETRIEVAL_FAILED";
    ErrorCode["PLAYER_QUERY_FAILED"] = "PLAYER_QUERY_FAILED";
    // Voting errors
    ErrorCode["VOTING_ERROR"] = "VOTING_ERROR";
    ErrorCode["DUPLICATE_VOTE"] = "DUPLICATE_VOTE";
    ErrorCode["VOTING_CLOSED"] = "VOTING_CLOSED";
    ErrorCode["VOTE_VALIDATION_FAILED"] = "VOTE_VALIDATION_FAILED";
    // Comment errors
    ErrorCode["COMMENT_ERROR"] = "COMMENT_ERROR";
    ErrorCode["DUPLICATE_COMMENT"] = "DUPLICATE_COMMENT";
    ErrorCode["COMMENT_TOO_LONG"] = "COMMENT_TOO_LONG";
    ErrorCode["COMMENTING_CLOSED"] = "COMMENTING_CLOSED";
    ErrorCode["NO_COMMENTS_TO_ANALYZE"] = "NO_COMMENTS_TO_ANALYZE";
    // Karma errors
    ErrorCode["INSUFFICIENT_KARMA"] = "INSUFFICIENT_KARMA";
    ErrorCode["KARMA_RETRIEVAL_FAILED"] = "KARMA_RETRIEVAL_FAILED";
    ErrorCode["KARMA_EARN_FAILED"] = "KARMA_EARN_FAILED";
    ErrorCode["KARMA_SPEND_FAILED"] = "KARMA_SPEND_FAILED";
    ErrorCode["KARMA_UPDATE_FAILED"] = "KARMA_UPDATE_FAILED";
    ErrorCode["KARMA_AWARD_FAILED"] = "KARMA_AWARD_FAILED";
    ErrorCode["KARMA_VALIDATION_FAILED"] = "KARMA_VALIDATION_FAILED";
    ErrorCode["KARMA_TRANSFER_FAILED"] = "KARMA_TRANSFER_FAILED";
    ErrorCode["INVALID_KARMA_AMOUNT"] = "INVALID_KARMA_AMOUNT";
    // Statistics errors
    ErrorCode["STATS_UPDATE_FAILED"] = "STATS_UPDATE_FAILED";
    ErrorCode["ANALYTICS_FAILED"] = "ANALYTICS_FAILED";
    ErrorCode["GLOBAL_STATS_FAILED"] = "GLOBAL_STATS_FAILED";
    ErrorCode["COMPARISON_FAILED"] = "COMPARISON_FAILED";
    ErrorCode["LEADERBOARD_FAILED"] = "LEADERBOARD_FAILED";
    ErrorCode["TRANSACTION_HISTORY_FAILED"] = "TRANSACTION_HISTORY_FAILED";
    // Achievement errors
    ErrorCode["ACHIEVEMENT_NOT_FOUND"] = "ACHIEVEMENT_NOT_FOUND";
    ErrorCode["ACHIEVEMENT_AWARD_FAILED"] = "ACHIEVEMENT_AWARD_FAILED";
    // Power system errors
    ErrorCode["POWER_PURCHASE_FAILED"] = "POWER_PURCHASE_FAILED";
    ErrorCode["POWER_ACTIVATION_FAILED"] = "POWER_ACTIVATION_FAILED";
    ErrorCode["POWER_CONSUMPTION_FAILED"] = "POWER_CONSUMPTION_FAILED";
    ErrorCode["INVENTORY_RETRIEVAL_FAILED"] = "INVENTORY_RETRIEVAL_FAILED";
    ErrorCode["ACTIVE_POWERS_FAILED"] = "ACTIVE_POWERS_FAILED";
    ErrorCode["ACTIVATION_NOT_FOUND"] = "ACTIVATION_NOT_FOUND";
    ErrorCode["MARKETPLACE_STATS_FAILED"] = "MARKETPLACE_STATS_FAILED";
    ErrorCode["RECOMMENDATIONS_FAILED"] = "RECOMMENDATIONS_FAILED";
    // Kiro AI errors
    ErrorCode["KIRO_ANALYSIS_FAILED"] = "KIRO_ANALYSIS_FAILED";
    ErrorCode["KIRO_TIMEOUT"] = "KIRO_TIMEOUT";
    ErrorCode["VERDICT_GENERATION_FAILED"] = "VERDICT_GENERATION_FAILED";
    ErrorCode["FEEDBACK_DELIVERY_FAILED"] = "FEEDBACK_DELIVERY_FAILED";
    ErrorCode["FEEDBACK_SYSTEM_ERROR"] = "FEEDBACK_SYSTEM_ERROR";
    ErrorCode["FEEDBACK_RETRIEVAL_FAILED"] = "FEEDBACK_RETRIEVAL_FAILED";
    ErrorCode["SESSION_FEEDBACK_NOT_FOUND"] = "SESSION_FEEDBACK_NOT_FOUND";
    ErrorCode["PERSONALIZED_FEEDBACK_FAILED"] = "PERSONALIZED_FEEDBACK_FAILED";
    ErrorCode["FEEDBACK_HISTORY_FAILED"] = "FEEDBACK_HISTORY_FAILED";
    ErrorCode["WILD_CARD_FAILED"] = "WILD_CARD_FAILED";
    // Integration errors
    ErrorCode["INTEGRATION_ERROR"] = "INTEGRATION_ERROR";
    ErrorCode["KIRO_API_ERROR"] = "KIRO_API_ERROR";
    ErrorCode["REDDIT_API_ERROR"] = "REDDIT_API_ERROR";
})(ErrorCode || (ErrorCode = {}));
export class GameError extends Error {
    code;
    statusCode;
    constructor(message, code, statusCode = 500) {
        super(message);
        this.name = 'GameError';
        this.code = code;
        this.statusCode = statusCode;
    }
}
export class ValidationError extends GameError {
    constructor(message, field) {
        super(message, 'VALIDATION_ERROR', 400);
        this.name = 'ValidationError';
        if (field) {
            this.message = `${field}: ${message}`;
        }
    }
}
export class SessionError extends GameError {
    constructor(message, code = 'SESSION_ERROR') {
        super(message, code, 400);
        this.name = 'SessionError';
    }
}
export class SessionNotFoundError extends SessionError {
    constructor(sessionId) {
        super(`Session ${sessionId} not found`, 'SESSION_NOT_FOUND');
    }
}
export class SessionExpiredError extends SessionError {
    constructor(sessionId) {
        super(`Session ${sessionId} has expired`, 'SESSION_EXPIRED');
    }
}
export class SessionFullError extends SessionError {
    constructor(sessionId) {
        super(`Session ${sessionId} is full`, 'SESSION_FULL');
    }
}
export class PlayerError extends GameError {
    constructor(message, code = 'PLAYER_ERROR') {
        super(message, code, 400);
        this.name = 'PlayerError';
    }
}
export class PlayerNotFoundError extends PlayerError {
    constructor(userId) {
        super(`Player ${userId} not found`, 'PLAYER_NOT_FOUND');
    }
}
export class InsufficientKarmaError extends PlayerError {
    constructor(required, available) {
        super(`Insufficient karma: required ${required}, available ${available}`, 'INSUFFICIENT_KARMA');
    }
}
export class VotingError extends GameError {
    constructor(message, code = 'VOTING_ERROR') {
        super(message, code, 400);
        this.name = 'VotingError';
    }
}
export class DuplicateVoteError extends VotingError {
    constructor(userId, sessionId) {
        super(`User ${userId} has already voted in session ${sessionId}`, 'DUPLICATE_VOTE');
    }
}
export class VotingClosedError extends VotingError {
    constructor(sessionId) {
        super(`Voting is closed for session ${sessionId}`, 'VOTING_CLOSED');
    }
}
export class CommentError extends GameError {
    constructor(message, code = 'COMMENT_ERROR') {
        super(message, code, 400);
        this.name = 'CommentError';
    }
}
export class DuplicateCommentError extends CommentError {
    constructor(userId, sessionId) {
        super(`User ${userId} has already commented in session ${sessionId}`, 'DUPLICATE_COMMENT');
    }
}
export class CommentTooLongError extends CommentError {
    constructor(length, maxLength) {
        super(`Comment too long: ${length} characters, maximum ${maxLength}`, 'COMMENT_TOO_LONG');
    }
}
export class CommentingClosedError extends CommentError {
    constructor(sessionId) {
        super(`Commenting is closed for session ${sessionId}`, 'COMMENTING_CLOSED');
    }
}
export class IntegrationError extends GameError {
    constructor(message, service) {
        super(`${service} integration error: ${message}`, 'INTEGRATION_ERROR', 502);
        this.name = 'IntegrationError';
    }
}
export class KiroAPIError extends IntegrationError {
    constructor(message) {
        super(message, 'Kiro API');
    }
}
export class RedditAPIError extends IntegrationError {
    constructor(message) {
        super(message, 'Reddit API');
    }
}
// Error handler utility
export class ErrorHandler {
    static handle(error) {
        if (error instanceof GameError) {
            return error;
        }
        if (error instanceof Error) {
            return new GameError(error.message, 'UNKNOWN_ERROR');
        }
        return new GameError('An unknown error occurred', 'UNKNOWN_ERROR');
    }
    static isRetryable(error) {
        const retryableCodes = [
            'INTEGRATION_ERROR',
            'REDIS_CONNECTION_ERROR',
            'TIMEOUT_ERROR'
        ];
        return retryableCodes.includes(error.code);
    }
}
