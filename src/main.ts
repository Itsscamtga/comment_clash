import { Devvit } from '@devvit/public-api';

// Configure Devvit with required capabilities
Devvit.configure({
  redditAPI: true,
  redis: true,
});

// Simple data structure for game sessions
interface GameSession {
  id: string;
  topic: string;
  participants: string[];
  comments: { [userId: string]: string };
  votes: { [userId: string]: string }; // userId -> commentAuthorId
  status: 'waiting' | 'commenting' | 'voting' | 'finished';
  createdAt: number;
  endTime: number;
}

// Menu action to start a new Comment Clash game
Devvit.addMenuItem({
  label: '🎮 Start Comment Clash',
  location: 'subreddit',
  onPress: async (event, context) => {
    const { ui, reddit, subredditName } = context;

    ui.showForm({
      title: '🎮 Start Comment Clash Game',
      description: 'Create an epic comment battle for your community!',
      fields: [
        {
          name: 'topic',
          label: 'Game Topic',
          type: 'string',
          required: true,
          placeholder: 'What should players comment about? (e.g., "Best pizza topping")',
        },
        {
          name: 'timeLimit',
          label: 'Comment Time Limit (minutes)',
          type: 'number',
          defaultValue: 5,
          min: 1,
          max: 15
        }
      ],
      onSubmit: async (values) => {
        try {
          // Create session ID
          const sessionId = `clash_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          
          // Create game session
          const session: GameSession = {
            id: sessionId,
            topic: values.topic,
            participants: [],
            comments: {},
            votes: {},
            status: 'waiting',
            createdAt: Date.now(),
            endTime: Date.now() + (values.timeLimit * 60 * 1000)
          };

          // Store session in Redis
          await context.redis.set(`session:${sessionId}`, JSON.stringify(session));

          // Create Reddit post for the game
          const post = await reddit.submitPost({
            title: `🎮 Comment Clash: ${values.topic}`,
            text: createGamePostText(values.topic, sessionId, values.timeLimit),
            subredditName: subredditName
          });

          // Store post ID with session
          await context.redis.set(`session_post:${sessionId}`, post.id);

          ui.showToast({
            text: `🎉 Comment Clash started! Session: ${sessionId}`,
            appearance: 'success'
          });
        } catch (error) {
          console.error('Failed to start Comment Clash:', error);
          ui.showToast({
            text: 'Failed to start game. Please try again.',
            appearance: 'neutral'
          });
        }
      }
    });
  }
});

// Menu action for players to join a game
Devvit.addMenuItem({
  label: '🚪 Join Comment Clash',
  location: 'post',
  onPress: async (event, context) => {
    const { ui, reddit } = context;

    try {
      // Get post content
      const post = await reddit.getPostById(context.postId);
      const sessionIdMatch = post.body?.match(/Session ID: (\w+)/);
      
      if (!sessionIdMatch) {
        ui.showToast('This is not a Comment Clash game post');
        return;
      }

      const sessionId = sessionIdMatch[1];
      const userId = context.userId;

      if (!userId) {
        ui.showToast('Please log in to join the game');
        return;
      }

      // Get session from Redis
      const sessionData = await context.redis.get(`session:${sessionId}`);
      if (!sessionData) {
        ui.showToast('Game session not found');
        return;
      }

      const session: GameSession = JSON.parse(sessionData);

      // Check if user already joined
      if (session.participants.includes(userId)) {
        ui.showToast('You are already in this game!');
        return;
      }

      // Add user to participants
      session.participants.push(userId);
      await context.redis.set(`session:${sessionId}`, JSON.stringify(session));

      ui.showToast({
        text: '🎉 Joined the game! Start commenting!',
        appearance: 'success'
      });
    } catch (error) {
      console.error('Failed to join game:', error);
      ui.showToast('Error joining game. Please try again.');
    }
  }
});

// Menu action to view game status
Devvit.addMenuItem({
  label: '📊 Game Status',
  location: 'post',
  onPress: async (event, context) => {
    const { ui, reddit } = context;

    try {
      // Get post content
      const post = await reddit.getPostById(context.postId);
      const sessionIdMatch = post.body?.match(/Session ID: (\w+)/);
      
      if (!sessionIdMatch) {
        ui.showToast('This is not a Comment Clash game post');
        return;
      }

      const sessionId = sessionIdMatch[1];

      // Get session from Redis
      const sessionData = await context.redis.get(`session:${sessionId}`);
      if (!sessionData) {
        ui.showToast('Game session not found');
        return;
      }

      const session: GameSession = JSON.parse(sessionData);
      const timeLeft = Math.max(0, session.endTime - Date.now());
      const minutesLeft = Math.floor(timeLeft / 60000);

      ui.showForm({
        title: '📊 Game Status',
        description: `Topic: ${session.topic}`,
        fields: [
          {
            name: 'status',
            label: 'Game Information',
            type: 'paragraph',
            defaultValue: `
Status: ${session.status}
Participants: ${session.participants.length}
Comments: ${Object.keys(session.comments).length}
Votes: ${Object.keys(session.votes).length}
Time Left: ${minutesLeft} minutes
            `.trim()
          }
        ],
        onSubmit: () => {
          ui.showToast('Status viewed!');
        }
      });
    } catch (error) {
      console.error('Failed to get game status:', error);
      ui.showToast('Error loading status. Please try again.');
    }
  }
});

// Comment trigger to handle game comments
Devvit.addTrigger({
  event: 'CommentSubmit',
  onEvent: async (event, context) => {
    try {
      const comment = event.comment;
      const post = event.post;

      // Check if this is a Comment Clash game post
      const sessionIdMatch = post?.body?.match(/Session ID: (\w+)/);
      if (!sessionIdMatch) return;

      const sessionId = sessionIdMatch[1];
      const userId = comment?.author?.id;
      const content = comment?.body;

      if (!userId || !content) return;

      // Get session from Redis
      const sessionData = await context.redis.get(`session:${sessionId}`);
      if (!sessionData) return;

      const session: GameSession = JSON.parse(sessionData);

      // Check if user is participant and hasn't commented yet
      if (!session.participants.includes(userId)) {
        // Auto-join if not already joined
        session.participants.push(userId);
      }

      if (session.comments[userId]) {
        console.log(`User ${userId} already commented in session ${sessionId}`);
        return;
      }

      // Store comment
      session.comments[userId] = content;
      await context.redis.set(`session:${sessionId}`, JSON.stringify(session));

      console.log(`Comment submitted to game ${sessionId} by ${userId}`);
    } catch (error) {
      console.error('Failed to process game comment:', error);
    }
  }
});

// Helper function to create game post text
function createGamePostText(topic: string, sessionId: string, timeLimit: number): string {
  return `
# 🎮 Comment Clash: ${topic}

**How to Play:**
1. Comment your best response to the topic above
2. Vote for your favorite comments from other players  
3. Earn karma and climb the leaderboards!

**Game Details:**
- 🕒 Comment Time: ${timeLimit} minutes
- 🆔 Session ID: ${sessionId}

**To Join:** Use the "Join Comment Clash" menu option or just start commenting!

**Rules:**
- One comment per player
- Be creative and engaging
- Respect community guidelines
- Have fun! 🎉

---
*Powered by Comment Clash - Epic comment battles for Reddit communities*
  `.trim();
}

export default Devvit;