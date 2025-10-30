import { SessionState, GameConfig, GameResponse } from '../types/index.js';
export interface GameManager {
    /**
     * Create a new game session
     */
    createSession(subredditId: string, config: GameConfig): Promise<GameResponse<SessionState>>;
    /**
     * Get session by ID
     */
    getSession(sessionId: string): Promise<GameResponse<SessionState>>;
    /**
     * Update session state
     */
    updateSession(sessionId: string, updates: Partial<SessionState>): Promise<GameResponse<SessionState>>;
    /**
     * Delete/cleanup expired session
     */
    deleteSession(sessionId: string): Promise<GameResponse<boolean>>;
    /**
     * Get all active sessions for a subreddit
     */
    getActiveSessionsForSubreddit(subredditId: string): Promise<GameResponse<SessionState[]>>;
    /**
     * Transition session to next phase
     */
    transitionPhase(sessionId: string): Promise<GameResponse<SessionState>>;
    /**
     * Check and cleanup expired sessions
     */
    cleanupExpiredSessions(): Promise<GameResponse<number>>;
}
