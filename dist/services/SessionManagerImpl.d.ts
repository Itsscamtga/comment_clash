import { SessionManager } from '../interfaces/SessionManager.js';
import { SessionState, CommentSubmission, GameResponse } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
export declare class SessionManagerImpl implements SessionManager {
    private dataStore;
    constructor(dataStore: DataStore);
    joinSession(sessionId: string, userId: string): Promise<GameResponse<SessionState>>;
    leaveSession(sessionId: string, userId: string): Promise<GameResponse<SessionState>>;
    submitComment(sessionId: string, userId: string, content: string): Promise<GameResponse<CommentSubmission>>;
    getSessionComments(sessionId: string): Promise<GameResponse<CommentSubmission[]>>;
    canParticipate(sessionId: string, userId: string): Promise<GameResponse<boolean>>;
    getParticipantCount(sessionId: string): Promise<GameResponse<number>>;
    validateComment(content: string): GameResponse<boolean>;
    handleSessionExpiration(sessionId: string): Promise<GameResponse<boolean>>;
    transitionToCommenting(sessionId: string): Promise<GameResponse<SessionState>>;
    transitionToVoting(sessionId: string): Promise<GameResponse<SessionState>>;
    transitionToResults(sessionId: string): Promise<GameResponse<SessionState>>;
}
