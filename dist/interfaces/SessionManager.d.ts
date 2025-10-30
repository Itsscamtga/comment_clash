import { SessionState, CommentSubmission, GameResponse } from '../types/index.js';
export interface SessionManager {
    /**
     * Add participant to session
     */
    joinSession(sessionId: string, userId: string): Promise<GameResponse<SessionState>>;
    /**
     * Remove participant from session
     */
    leaveSession(sessionId: string, userId: string): Promise<GameResponse<SessionState>>;
    /**
     * Submit comment to session
     */
    submitComment(sessionId: string, userId: string, content: string): Promise<GameResponse<CommentSubmission>>;
    /**
     * Get all comments for a session
     */
    getSessionComments(sessionId: string): Promise<GameResponse<CommentSubmission[]>>;
    /**
     * Check if user can participate in session
     */
    canParticipate(sessionId: string, userId: string): Promise<GameResponse<boolean>>;
    /**
     * Get session participant count
     */
    getParticipantCount(sessionId: string): Promise<GameResponse<number>>;
    /**
     * Validate comment submission
     */
    validateComment(content: string): GameResponse<boolean>;
    /**
     * Handle session expiration
     */
    handleSessionExpiration(sessionId: string): Promise<GameResponse<boolean>>;
}
