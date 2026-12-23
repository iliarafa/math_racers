import React from "react";
import { Flag, GraduationCap, Monitor, Trophy, UsersRound, Wrench } from "lucide-react";
import { address, type Section } from "../shared/privacy";
import { CURRENT_SEASON } from "../client/src/lib/seasonCalendar";

export const faqs = [
  {
    title: "Where did my progress go?",
    body: <p>Check the driver at the top of the Paddock. Junior and Pro have separate saves. Switch back to the driver you used on the same device and, if you play on the web, in the same browser. Avoid resetting your profile or reinstalling the app while troubleshooting.</p>,
  },
  {
    title: "Why can’t I join my friend’s race?",
    body: <p>Check that you’re both online and using the latest version. Ask the host to keep the lobby open, then enter the six-character code in <strong>Multiplayer → Join a race</strong>. If the room has expired, ask for a new code. Tap <strong>Ready</strong> again after the host changes the setup.</p>,
  },
  {
    title: "What if Find a Rival can’t find a match?",
    body: <p>The search runs for up to a minute. If there’s no match, try again or choose <strong>Host a race</strong> to invite a friend. If you see a connection error, check your internet connection and tap <strong>Try again</strong>.</p>,
  },
  {
    title: "Why isn’t my score on the leaderboard?",
    body: <p>Check the circuit, maths and, for Quick Race, lap count. Only your best eligible result appears. You need a connection and a saved driver name to post. Free Practice only posts 100-lap sessions. Track of the Day keeps scores on your device.</p>,
  },
  {
    title: "How do I earn my Superlicence?",
    body: <p>Clear all ten Flashcard stages, launch in under 0.40 seconds in the Reaction Test, then beat the instructor in Simulator. A win from the Paddock counts too. Find your badge in <strong>Garage → Trophies</strong>.</p>,
  },
  {
    title: "How do I report or remove a public name?",
    body: <p>Ask a parent or guardian to email <a href={`mailto:${address}?subject=Math%20Racer%20leaderboard`}>{address}</a> with the driver name, circuit and race mode. Please leave out real names, school details and private room codes. Resetting a profile only clears local progress.</p>,
  },
];

export const guide: Section[] = [
  {
    id: "start", name: "Your first race", title: "Your first race", icon: Flag,
    body: <>
      <p>Choose <strong>Try a lap</strong> on the Welcome screen to practise the race controls. When you’re ready, enter the Paddock and press the green <strong>Start race</strong> button for Track of the Day. The 20-lap challenge changes at local midnight.</p>
      <p>Wait for the red lights to go out. Enter the answer to move forward. A correct answer normally earns one lap. If you see red, try the same question again.</p>
      <p>In a solo race, four misses on the same question can end your run. Try <strong>Free Practice</strong> for unlimited retries. With Team Radio on, you’ll get help after a second miss.</p>
    </>,
  },
  {
    id: "school", name: "Driving School", title: "Earn your Superlicence", icon: GraduationCap,
    body: <ol>
      <li><strong>Flashcards.</strong> Work through ten stages. To pass a stage, get at least 15 purple cards out of 20 with no red cards. Green and red cards come back for another try.</li>
      <li><strong>Reaction Test.</strong> Wait for all five lights to go out, then tap in under 0.40 seconds. Tapping early is a jump start.</li>
      <li><strong>Simulator.</strong> Beat the instructor. You can also complete this step from the Paddock.</li>
    </ol>,
  },
  {
    id: "simulator", name: "Simulator", title: "Steer to the answer", icon: Monitor,
    body: <>
      <p>Choose your circuit, team, maths and level. Switch <strong>Chase Cam</strong> on for a view behind the car or off for a view from above.</p>
      <p>Swipe left or right, or use the arrow keys, to line up with the correct answer. Use Pause in either view to resume or exit.</p>
    </>,
  },
  {
    id: "season", name: CURRENT_SEASON + " Season", title: "Choose a race", icon: Trophy,
    body: <>
      <p>Open <strong>{CURRENT_SEASON} Season</strong> in the Paddock. You can enter any mode before earning your Superlicence.</p>
      <ul>
        <li><strong>Quick Race.</strong> Race the bot for 10, 20 or 40 laps. Pick a circuit, maths type and level. Adaptive changes difficulty as you drive.</li>
        <li><strong>Season Map.</strong> Choose a region and round for a Grand Prix. Complete Practice, then beat the bot in Qualifying for pole position. Finish Race Day for a trophy. On iPad, turn to landscape.</li>
        <li><strong>Free Practice.</strong> Choose 25, 50 or 100 laps. Tap Box to review your answers, start another stint or end the session.</li>
        <li><strong>Driver Standings.</strong> Your best trophy in each round counts towards the championship. Finish every round in a region to earn its Regional Cup.</li>
      </ul>
    </>,
  },
  {
    id: "multiplayer", name: "Multiplayer", title: "Race another driver", icon: UsersRound,
    body: <>
      <p><strong>Private race.</strong> Open Multiplayer and select <strong>Host a race</strong>. Choose your setup and share the six-character code privately with your friend. They select <strong>Join a race</strong>, enter the code and tap Ready. The host can then start the race.</p>
      <p><strong>Find a Rival.</strong> Search for a driver near your level. The lights start automatically when you match. You’ll race 20 laps of addition with power-ups off.</p>
      <p>When you both finish, fewer mistakes wins. Time breaks a tie. Leaving early counts as a DNF (did not finish). If you lose your connection, leave the room and start a new one.</p>
    </>,
  },
  {
    id: "garage", name: "Garage & scores", title: "Find your results", icon: Wrench,
    body: <>
      <p>In the Garage, open <strong>Racer Log</strong> for your lap history or <strong>Trophies</strong> for awards, streaks and facts you’ve mastered. Strategy has worked maths examples. Regulations explains scoring, sector colours and power-ups.</p>
      <p>The public <strong>Leaderboard</strong> covers Quick Race, Grand Prix Race Day and 100-lap Free Practice. Select the matching circuit and maths type. Quick Race also separates results by lap count.</p>
      <p>Choose <strong>Skip</strong> at the driver name prompt to keep that score off the public board. If you choose to post, use a nickname that doesn’t identify you.</p>
    </>,
  },
];
