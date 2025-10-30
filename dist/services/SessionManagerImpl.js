import { GamePhase, ValidationError, SessionError, SessionNotFoundError, SessionExpiredError, SessionFullError, CommentingClosedError, DuplicateCommentError, CommentTooLongError } from '../types/index.js';
import { SessionStateModel, CommentSubmissionModel } from '../models/SessionModels.js';
import { ErrorHandler } from '../errors/GameErrors.js';
export class SessionManagerImpl {
    dataStore;
    constructor(dataStore) {
        this.dataStore = dataStore;
    }
    async joinSession(sessionId, userId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.isExpired()) {
                throw new SessionExpiredError(sessionId);
            }
            if (!session.canAcceptParticipants()) {
                if (session.participants.length >= session.config.maxParticipants) {
                    throw new SessionFullError(sessionId);
                }
                throw new SessionError(`Session ${sessionId} is not accepting participants`);
            }
            // Check if user is already a participant
            if (session.participants.includes(userId)) {
                return {
                    success: true,
                    data: session
                };
            }
            // Add participant
            session.addParticipant(userId);
            await this.dataStore.addParticipant(sessionId, userId);
            await this.dataStore.setSession(sessionId, session.toJSON());
            return {
                success: true,
                data: session
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async leaveSession(sessionId, userId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            // Remove participant
            session.removeParticipant(userId);
            await this.dataStore.removeParticipant(sessionId, userId);
            await this.dataStore.setSession(sessionId, session.toJSON());
            return {
                success: true,
                data: session
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async submitComment(sessionId, userId, content) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.isExpired()) {
                throw new SessionExpiredError(sessionId);
            }
            if (!session.canAcceptComments()) {
                throw new CommentingClosedError(sessionId);
            }
            // Check if user is a participant
            if (!session.participants.includes(userId)) {
                throw new SessionError(`User ${userId} is not a participant in session ${sessionId}`);
            }
            // Check if user has already commented
            const existingComments = await this.dataStore.getComments(sessionId);
            const userComment = Object.values(existingComments).find((comment) => comment.userId === userId);
            if (userComment) {
                throw new DuplicateCommentError(userId, sessionId);
            }
            // Validate comment content
            const validationResult = this.validateComment(content);
            if (!validationResult.success) {
                throw new ValidationError(validationResult.error || 'Invalid comment');
            }
            // Create comment
            const comment = new CommentSubmissionModel({
                sessionId,
                userId,
                content: content.trim()
            });
            // Store comment
            await this.dataStore.addComment(sessionId, comment.id, comment.toJSON());
            // Update session with comment reference
            session.comments.push(comment);
            await this.dataStore.setSession(sessionId, session.toJSON());
            return {
                success: true,
                data: comment
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getSessionComments(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const commentsData = await this.dataStore.getComments(sessionId);
            const comments = Object.values(commentsData).map((commentData) => CommentSubmissionModel.fromJSON(commentData));
            // Sort by submission time
            comments.sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime());
            return {
                success: true,
                data: comments
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async canParticipate(sessionId, userId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                return {
                    success: true,
                    data: false
                };
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.isExpired() || !session.isActive) {
                return {
                    success: true,
                    data: false
                };
            }
            const canJoin = session.canAcceptParticipants() &&
                !session.participants.includes(userId);
            return {
                success: true,
                data: canJoin
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async getParticipantCount(sessionId) {
        try {
            const count = await this.dataStore.getParticipantCount(sessionId);
            return {
                success: true,
                data: count
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    validateComment(content) {
        try {
            if (!content || content.trim().length === 0) {
                throw new ValidationError('Comment content cannot be empty');
            }
            const trimmedContent = content.trim();
            if (trimmedContent.length < 10) {
                throw new CommentTooLongError(trimmedContent.length, 10);
            }
            if (trimmedContent.length > 500) {
                throw new CommentTooLongError(trimmedContent.length, 500);
            }
            // Check for inappropriate content patterns
            const inappropriatePatterns = [
                /spam/i,
                /\b(fuck|shit|damn)\b/i, // Basic profanity filter
                /(.)\1{4,}/i, // Repeated characters (spam detection)
                /^[A-Z\s!]{20,}$/ // All caps spam
            ];
            for (const pattern of inappropriatePatterns) {
                if (pattern.test(trimmedContent)) {
                    throw new ValidationError('Comment contains inappropriate content');
                }
            }
            // Check for minimum word count
            const wordCount = trimmedContent.split(/\s+/).length;
            if (wordCount < 3) {
                throw new ValidationError('Comment must contain at least 3 words');
            }
            return {
                success: true,
                data: true
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async handleSessionExpiration(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                return {
                    success: true,
                    data: false
                };
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.isExpired()) {
                // Mark session as expired
                session.isActive = false;
                session.phase = GamePhase.EXPIRED;
                await this.dataStore.setSession(sessionId, session.toJSON());
                // Clean up related data after a delay (could be handled by a cleanup job)
                // For now, we'll just mark it as expired
                return {
                    success: true,
                    data: true
                };
            }
            return {
                success: true,
                data: false
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    // Additional utility methods for session lifecycle
    async transitionToCommenting(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.phase !== GamePhase.WAITING) {
                throw new SessionError(`Cannot transition to commenting from phase ${session.phase}`);
            }
            if (session.participants.length < 2) {
                throw new SessionError('Need at least 2 participants to start commenting phase');
            }
            session.phase = GamePhase.COMMENTING;
            await this.dataStore.setSession(sessionId, session.toJSON());
            return {
                success: true,
                data: session
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async transitionToVoting(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.phase !== GamePhase.COMMENTING) {
                throw new SessionError(`Cannot transition to voting from phase ${session.phase}`);
            }
            const commentsData = await this.dataStore.getComments(sessionId);
            const commentCount = Object.keys(commentsData).length;
            if (commentCount < 2) {
                throw new SessionError('Need at least 2 comments to start voting phase');
            }
            session.phase = GamePhase.VOTING;
            await this.dataStore.setSession(sessionId, session.toJSON());
            return {
                success: true,
                data: session
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
    async transitionToResults(sessionId) {
        try {
            const sessionData = await this.dataStore.getSession(sessionId);
            if (!sessionData) {
                throw new SessionNotFoundError(sessionId);
            }
            const session = SessionStateModel.fromJSON(sessionData);
            if (session.phase !== GamePhase.VOTING) {
                throw new SessionError(`Cannot transition to results from phase ${session.phase}`);
            }
            session.phase = GamePhase.RESULTS;
            await this.dataStore.setSession(sessionId, session.toJSON());
            return {
                success: true,
                data: session
            };
        }
        catch (error) {
            const gameError = ErrorHandler.handle(error);
            return {
                success: false,
                error: gameError.message,
                code: gameError.code
            };
        }
    }
}
