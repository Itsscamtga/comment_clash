import { VotingManager } from '../interfaces/VotingManager.js';
import { VoteRecord, CommentSubmission, LeaderboardEntry, GameResponse } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
export declare class VotingManagerImpl implements VotingManager {
    private dataStore;
    constructor(dataStore: DataStore);
    castVote(sessionId: string, voterId: string, commentId: string, isDoubleVote?: boolean): Promise<GameResponse<VoteRecord>>;
    getSessionVotes(sessionId: string): Promise<GameResponse<VoteRecord[]>>;
    getCommentVoteCount(commentId: string): Promise<GameResponse<number>>;
    hasUserVoted(sessionId: string, userId: string): Promise<GameResponse<boolean>>;
    calculateScores(sessionId: string): Promise<GameResponse<LeaderboardEntry[]>>;
    determineWinner(sessionId: string): Promise<GameResponse<LeaderboardEntry>>;
    getRealTimeVoteCounts(sessionId: string): Promise<GameResponse<Record<string, number>>>;
    canVote(sessionId: string, voterId: string, commentId: string): Promise<GameResponse<boolean>>;
    handleTieBreaker(sessionId: string, tiedComments: CommentSubmission[]): Promise<GameResponse<CommentSubmission>>;
    private validateVoteEligibility;
    private storeVote;
    private updateVoteCount;
    startVotingPeriod(sessionId: string, durationSeconds: number): Promise<GameResponse<boolean>>;
    closeVotingPeriod(sessionId: string): Promise<GameResponse<boolean>>;
    isVotingPeriodActive(sessionId: string): Promise<GameResponse<boolean>>;
}
