/* Static copy: videos, questions, ranks, commendations, mascot lines. */

window.VIDEOS = [
  { id:'U5QlJpz5skI', tag:'Recruitment',
    title:'The NYPD Job Standards Test',
    desc:'What officers have to physically do to earn the badge — a run, a stair climb, a dummy drag, all against the clock. Watch it on a break and see if it makes your own next hour feel lighter.' },
  { id:'cIvUxM7u7_Q', tag:'Training',
    title:"The NYPD's Active Shooter Response",
    desc:'How officers are trained to move toward danger, and why every second of that training is drilled until it becomes automatic. A clear look at preparation turning into performance.',
    warn:'Covers armed-attack response. Serious subject matter.' },
  { id:'pzKmnBJajMY', tag:'Accountability',
    title:'How Corrupt NYPD Cops Actually Work',
    desc:"Insider's 'How Crime Works' series on police corruption — how it starts small, how it spreads, and how it gets caught. Useful context for several files in the Case File Room.",
    warn:'Adult language and frank discussion of crime.' },
  { id:'a1ztgb3MwZ0', tag:'Leadership',
    title:'Jessica Tisch on the reinvention of New York',
    desc:'A long-form conversation with the Police Commissioner and Seth Pinsky about where the city is heading. Good for a 40-minute End of Tour break.' },
  { id:'_ki2rgdFZho', tag:'Crime prevention',
    title:'Preventing identity theft',
    desc:'Short, practical advice on protecting your documents, cards and personal details. Two minutes that could save you months of paperwork.' },
  { id:'x4UGFVtPCrI', tag:'Crime prevention',
    title:"Don't leave valuables in plain view",
    desc:'Why an opportunist only needs a glimpse of a bag on a car seat, and the very simple habit that removes the temptation entirely.' },
  { id:'uVwbdH3dcmI', tag:'Crime prevention',
    title:'Never leave your car running unattended',
    desc:'A 30-second errand with the engine on is how a large share of stolen vehicles begin. Quick, memorable, genuinely worth knowing.' },
  { id:'YfUsPWKkzlk', tag:'Crime prevention',
    title:'Spotting scams aimed at older people',
    desc:'The scripts scammers use on elderly victims and how to shut them down. Worth sending to a grandparent after you watch it.' },
  { id:'EyVWb_XIHOI', tag:'Community',
    title:'A transit officer on reporting assault on the subway',
    desc:'An NYPD transit officer speaks about reporting sexual assault, from her own experience, and about why coming forward matters.',
    warn:'Discusses sexual assault. Please skip this one if it is not a good time for you.' }
];

window.FAQ = [
  { q:'Do I need to make an account?',
    a:'No. There is no sign-up, no email and no password. Everything you do is saved in this browser on this device. That also means your progress will not follow you to another computer or phone, and clearing your browser data will erase it.' },
  { q:'Will the timer keep running if I switch tabs or minimise the window?',
    a:'Yes. The clock works out how much time is left by reading your device\u2019s real time, rather than counting frames the way many web timers do. Browsers slow down background tabs, which is why those timers drift, but this one simply asks what time it is and stays correct. The alarm is also scheduled in advance through your sound card, so it fires on time even while the tab is hidden.' },
  { q:'What if I close the browser in the middle of a shift?',
    a:'Come back and it will work out what happened. If the block would have finished while you were away — within about half a day — it counts the shift and hands you the case file. If it has been longer than that, it assumes you walked away and leaves the clock ready to restart.' },
  { q:'Sixty minutes is too long for me. Can I change it?',
    a:'Absolutely, and you should. Open the gear icon at the top right and set the three numbers to anything you like. Twenty-five and five is the classic pomodoro. There are quick presets in there too. A finished 25-minute block is worth far more than an abandoned 60-minute one.' },
  { q:'How do I unlock the case files?',
    a:'One file unseals for every full hour of focused time you complete. Breaks do not count toward it. If you set your patrol length to 30 minutes, two finished patrols will unseal a file, because the app counts the minutes rather than the number of blocks.' },
  { q:'Why do the case files stop at fifty?',
    a:'Fifty hours is the finish line, and there are fifty landmark cases in NYPD history to match — one for each hour, running from 1841 to the present day. Reach the end and the city hits its safest point on record, and so does your study record.' },
  { q:'What happens after fifty hours?',
    a:'You get the closing ceremony, the Police Commissioner\u2019s rank and every file in the room. The timer keeps working forever after that, and your hours keep being counted — you have simply finished the story.' },
  { q:'Can I use this offline?',
    a:'Mostly. Once the page has loaded, the timer, the case files and the map all work without a connection. Only the fonts and the videos need the internet, and the page falls back to standard system fonts without them.' },
  { q:'Is my data sent anywhere?',
    a:'No. There is no analytics, no tracking and no server behind this. The one exception is the video room: if you press play on a video it loads from YouTube\u2019s no-cookie player, which is their more private embed. Nothing loads until you press play.' },
  { q:'The alarm did not make a sound. What went wrong?',
    a:'Browsers block sound until you have interacted with the page, so press Start once and audio unlocks for the rest of the visit. After that, check the speaker icon at the top right is not muted, and that the volume in Settings is not at zero. There is a "Test the alarm" button in there.' },
  { q:'Is this an official NYPD app?',
    a:'Not at all. It is a personal study project that borrows the department\u2019s history and visual style. The case summaries and precinct guides are written for learning, not for reference or research, and they are not endorsed by anyone.' },
  { q:'I broke my streak and now I want to quit. Any advice?',
    a:'Streaks are a motivation trick, and the trick stops working the moment it turns into a stick to hit yourself with. The hours you have banked have not gone anywhere and neither have your case files. Start a new shift today and the streak starts again at one. That is genuinely all there is to it.' }
];

/* Rank ladder across the 50-hour campaign. */
window.RANKS = [
  { at:0,  name:'Recruit',                shield:'0000' },
  { at:1,  name:'Police Officer',         shield:'1845' },
  { at:3,  name:'Detective, 3rd Grade',   shield:'0863' },
  { at:6,  name:'Detective, 2nd Grade',   shield:'1274' },
  { at:10, name:'Detective, 1st Grade',   shield:'1909' },
  { at:14, name:'Sergeant',               shield:'2312' },
  { at:19, name:'Lieutenant',             shield:'2857' },
  { at:24, name:'Captain',                shield:'3141' },
  { at:30, name:'Deputy Inspector',       shield:'3620' },
  { at:36, name:'Inspector',              shield:'4077' },
  { at:43, name:'Chief of Department',    shield:'4901' },
  { at:50, name:'Police Commissioner',    shield:'0001' }
];

/* City statistics, interpolated from hour 0 to hour 50. */
window.GAUGES = [
  { key:'safety',    label:'Safety Index',        from:41.0,  to:99.4,  dp:1, suffix:'/100', color:'#5fe0a0',
    note:'How safe the city feels, block by block.' },
  { key:'officers',  label:'Officers on Patrol',  from:11400, to:36000, dp:0, comma:true, color:'#3dc0e8',
    note:'Bodies on the street across all 78 commands.' },
  { key:'integrity', label:'Dept. Integrity',     from:48,    to:100,   dp:0, suffix:'%', color:'#f9ab22',
    note:'Public trust, oversight and clean conduct.' },
  { key:'response',  label:'Response Time',       from:11.4,  to:3.9,   dp:1, suffix:' min', color:'#ff8fa3', invert:true,
    note:'Average time from a 911 call to arrival.' },
  { key:'budget',    label:'Annual Budget',       from:2.1,   to:6.0,   dp:1, prefix:'$', suffix:'B', color:'#c9a9ff',
    note:'Funding for training, equipment and pay.' }
];

window.MEDALS = [
  { key:'first',   r:['#1d3585','#f9ab22','#1d3585'], name:'First Tour',     desc:'Finish one patrol',         test:s=>s.totalMin>=1 },
  { key:'h5',      r:['#0e6c3c','#e6d8b6','#0e6c3c'], name:'Five Files',     desc:'Close five cases',          test:s=>s.cases>=5 },
  { key:'h10',     r:['#a3122a','#f9ab22','#a3122a'], name:'Double Digits',  desc:'Ten hours on duty',         test:s=>s.hours>=10 },
  { key:'h25',     r:['#3dc0e8','#00003c','#3dc0e8'], name:'Halfway',        desc:'Twenty-five hours',         test:s=>s.hours>=25 },
  { key:'h50',     r:['#f9ab22','#a3122a','#f9ab22'], name:'City Secured',   desc:'All fifty hours',           test:s=>s.hours>=50 },
  { key:'streak3', r:['#d81f3c','#e6d8b6','#d81f3c'], name:'Three Straight', desc:'Three days in a row',       test:s=>s.bestStreak>=3 },
  { key:'streak7', r:['#1fa05c','#f9ab22','#1fa05c'], name:'Full Week',      desc:'Seven days in a row',       test:s=>s.bestStreak>=7 },
  { key:'day4',    r:['#00003c','#3dc0e8','#00003c'], name:'Full Tour',      desc:'Four patrols in one day',   test:s=>s.bestDayShifts>=4 },
  { key:'early',   r:['#ffc555','#3dc0e8','#ffc555'], name:'First Platoon',  desc:'Finish a shift before 8am', test:s=>s.early },
  { key:'late',    r:['#161d4d','#8e96ad','#161d4d'], name:'Midnight Tour',  desc:'Finish a shift after 11pm', test:s=>s.late },
  { key:'reader',  r:['#cbb98d','#a3122a','#cbb98d'], name:'Records Clerk',  desc:'Open ten case files',       test:s=>s.read>=10 },
  { key:'map',     r:['#2a93b5','#e6d8b6','#2a93b5'], name:'Beat Cop',       desc:'Look up ten precincts',     test:s=>s.visited>=10 }
];

/* Officer Nakajima. Grouped by moment. */
window.BUDDY = {
  idle:[
    "Ready when you are. Pick one thing, not five — that's the whole trick.",
    "You don't have to feel motivated. You just have to press the button. Motivation usually shows up around minute ten.",
    "Whatever you're avoiding is probably the thing worth starting with. Sorry. It's true.",
    "Phone in another room. I'll wait. I've got nowhere to be.",
    "One hour. That's it. You've sat through worse for less.",
    "Write down what 'done' looks like before you start. Vague goals are how good sessions fall apart.",
    "Nobody's watching the clock but you. Start whenever you're ready.",
    "Rough day? Set the timer to twenty minutes instead. A short shift still counts."
  ],
  running:[
    "You're on post. If your mind wanders, just bring it back — that's the job, not a failure.",
    "Something popped into your head? Write it on paper, deal with it later. Keep going.",
    "Nobody's focused for sixty straight minutes. Staying in the chair is the win.",
    "Doing well. Don't check on me. Check on the work.",
    "This part isn't supposed to feel good. It's supposed to get done.",
    "Halfway is closer than you think. Keep at it."
  ],
  break:[
    "Off post. Stand up, look at something more than six feet away, drink water.",
    "Real rest, not scrolling. Your attention can't recover while it's being spent.",
    "Walk to the window. Roll your shoulders. Ten minutes goes quick.",
    "Good shift. Go stretch — I'll keep an eye on the clock.",
    "Breaks aren't a reward for working. They're part of it."
  ],
  done:[
    "That's a case closed. Nice work — genuinely.",
    "One more file in the room. The city's a little better than it was an hour ago.",
    "Shift complete. Take the break, then we go again.",
    "Logged and filed. That hour is yours forever now.",
    "Good tour. That's how the ranks get earned — one hour at a time."
  ],
  rank:[
    "Promotion. You earned every hour of that one.",
    "New stripes. Don't let it go to your head — there's more work tomorrow.",
    "Look at that. Moving up the house."
  ]
};

window.TICKER = [
  "<b>10-4</b> Message received",
  "<b>10-13</b> Officer requires assistance",
  "<b>10-2</b> Return to command",
  "<b>SIGNAL 30</b> Focus in progress \u2014 all units hold",
  "<b>10-85</b> Need additional unit at this location",
  "<b>10-63</b> Meal break authorized",
  "<b>10-90</b> Assignment complete",
  "<b>10-5</b> Repeat message",
  "<b>10-84</b> Arrived at scene",
  "<b>ROLL CALL</b> Second Platoon, fall in",
  "<b>10-98</b> Available for assignment",
  "<b>10-6</b> Stand by",
  "<b>CENTRAL</b> Be advised \u2014 all quiet in the five boroughs"
];
