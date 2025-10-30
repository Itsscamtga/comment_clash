import { GameResponse, CommentSubmission, LeaderboardEntry } from '../types/index.js';
import { DataStore } from '../storage/DataStore.js';
import { VotingManagerImpl } from './VotingManagerImpl.js';
import { CommentService } from './CommentService.js';
export interface MicroTopic {
    id: string;
    title: string;
    description: string;
    timeLimit: number;
    order: number;
}
export interface TripleThreadSession {
    sessionId: string;
    microTopics: MicroTopic[];
    currentTopicIndex: number;
    topicStartTimes: Record<string, Date>;
    topicEndTimes: Record<string, Date>;
    participantProgress: Record<string, TopicParticipation[]>;
    isTripleThreadMode: boolean;
}
export interface TopicParticipation {
    topicId: string;
    hasCommented: boolean;
    hasVoted: boolean;
    commentId?: string;
    voteCount: number;
    score: number;
}
export interface TopicLeaderboard {
    topicId: string;
    topicTitle: string;
    entries: LeaderboardEntry[];
    winner: LeaderboardEntry | null;
    totalParticipants: number;
    totalComments: number;
    totalVotes: number;
}
export interface CombinedResults {
    overallWinner: LeaderboardEntry | null;
    topicLeaderboards: TopicLeaderboard[];
    combinedLeaderboard: LeaderboardEntry[];
    participationStats: Record<string, {
        topicsParticipated: number;
        totalScore: number;
        averageScore: number;
        bestTopicPerformance: string;
    }>;
}
export declare class TripleThreadModeSystem {
    private dataStore;
    private votingManager;
    private commentService;
    constructor(dataStore: DataStore, votingManager: VotingManagerImpl, commentService: CommentService);
    createTripleThreadSession(sessionId: string, microTopics: Omit<MicroTopic, 'id' | 'order'>[]): Promise<GameResponse<TripleThreadSession>>;
    startNextTopic(sessionId: string): Promise<GameResponse<MicroTopic>>;
    advanceToNextTopic(sessionId: string): Promise<GameResponse<MicroTopic | null>>;
    submitTopicComment(sessionId: string, topicId: string, userId: string, content: string): Promise<GameResponse<CommentSubmission>>;
    getTopicComments(sessionId: string, topicId: string): Promise<GameResponse<CommentSubmission[]>>;
    getCurrentTopic(sessionId: string): Promise<GameResponse<MicroTopic | null>>;
    getTopicLeaderboard(sessionId: string, topicId: string): Promise<GameResponse<TopicLeaderboard>>;
    isTripleThreadMode(sessionId: string): Promise<boolean>;
    getParticipantProgress(sessionId: string, userId: string): Promise<GameResponse<TopicParticipation[]>>;
    getAllTopicsProgress(sessionId: string): Promise<GameResponse<Record<string, TopicParticipation[]>>>;
    private getTripleThreadSession;
    private storeTripleThreadSession;
    private calculateTopicScores;
    getTopicTimeRemaining(sessionId: string, topicId: string): Promise<GameResponse<number>>;
    isTopicExpired(sessionId: string, topicId: string): Promise<boolean>;
    getCompletedTopics(sessionId: string): Promise<GameResponse<MicroTopic[]>>;
}
