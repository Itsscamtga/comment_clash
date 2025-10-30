import { Devvit } from '@devvit/public-api';
// Configure Devvit
Devvit.configure({
    redditAPI: true,
    redis: true,
});
// Simple menu action to test deployment
Devvit.addMenuItem({
    label: '🎮 Comment Clash (Test)',
    location: 'subreddit',
    onPress: async (event, context) => {
        const { ui } = context;
        ui.showToast({
            text: '🎉 Comment Clash is working!',
            appearance: 'success'
        });
    }
});
export default Devvit;
