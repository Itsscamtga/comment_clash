import { CommentSubmission, GameResponse, CommentPower } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
export interface CommentSubmissionRequest {
    sessionId: string;
    userId: string;
    content: string;
    powerType?: CommentPower;
}
export interface CommentRetrievalOptions {
    sortBy?: 'timestamp' | 'length' | 'random';
    includeMetadata?: boolean;
    filterByUser?: string;
}
export declare class CommentService {
    private dataStore;
    constructor(dataStore: DataStore);
    submitComment(request: CommentSubmissionRequest): Promise<GameResponse<CommentSubmission>>;
    getComments(sessionId: string, options?: CommentRetrievalOptions): Promise<GameResponse<CommentSubmission[]>>;
    getCommentById(sessionId: string, commentId: string): Promise<GameResponse<CommentSubmission>>;
    getUserComment(sessionId: string, userId: string): Promise<GameResponse<CommentSubmission | null>>;
    getCommentStatistics(sessionId: string): Promise<GameResponse<any>>;
    private validateSessionForComment;
    private checkDuplicateComment;
    private validateCommentContent;
    private isSpamContent;
    private hasInappropriateContent;
    private assignRandomPower;
    private storeComment;
    private updateSessionCommentCount;
    private shuffleArray;
    private calculatePowerDistribution;
    enforceOneCommentPerUser(sessionId: string): Promise<GameResponse<boolean>>;
}
