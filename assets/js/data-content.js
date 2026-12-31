/* Words and settings: videos, questions, ranks, ribbons, mascot lines. */

window.VIDEOS = [
  { id:'U5QlJpz5skI', tag:'Recruitment',
    title:'The NYPD Job Standards Test',
    desc:'What officers have to physically do to earn the badge: a run, a stair climb and a dummy drag, all against the clock. Watch it on a break and see if it makes your own next hour feel lighter.' },
  { id:'cIvUxM7u7_Q', tag:'Training',
    title:"The NYPD's Active Shooter Response",
    desc:'How officers are trained to move toward danger, and why every second of that training is drilled until it becomes automatic. A clear look at preparation turning into performance.',
    warn:'Covers armed-attack response. Serious subject matter.' },
  { id:'pzKmnBJajMY', tag:'Accountability',
    title:'How Corrupt NYPD Cops Actually Work',
    desc:"Insider's 'How Crime Works' series on police corruption: how it starts small, how it spreads, and how it gets caught. Useful context for several case files.",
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
    desc:'A 30-second errand with the engine on is how a large share of stolen vehicles begin. Quick, memorable and worth knowing.' },
  { id:'YfUsPWKkzlk', tag:'Crime prevention',
    title:'Spotting scams aimed at older people',
    desc:'The scripts scammers use on elderly victims and how to shut them down. Worth sending to a grandparent after you watch it.' },
  { id:'EyVWb_XIHOI', tag:'Community',
    title:'A transit officer on reporting assault on the subway',
    desc:'An NYPD transit officer speaks about reporting sexual assault, from her own experience, and about why coming forward matters.',
    warn:'Discusses sexual assault. Please skip this one if it is not a good time for you.' }
];

window.FAQ = [
  { q:'Do I need an account?', a:'No. Without one, your progress is saved in this browser, on this device. If you want the same hours on your phone and your computer, tap the person icon and make a free account. It is the same account as The Magic of America.' },
  { q:'How does it work with The Magic of America?', a:'The Magic of America is a daily planner for 2027. You can use this timer inside its Timer tab, or open it here. Every patrol lands on your calendar there with its real start and end, and counts as study or work hours. A patrol that you mark as General is kept, but not counted. When you finish all 84 hours, you receive 168 gems there, once.' },
  { q:'Will the timer keep going if I switch tabs or minimise the window?', a:'Yes. The clock checks the real time on your device instead of counting ticks, so a slow background tab cannot make it drift. The alarm is set in advance as well.' },
  { q:'What if I close the browser during a patrol?', a:'Come back within twelve hours and the patrol is counted if its time ran out while you were away. If time is still left, the clock carries on from the right place.' },
  { q:'Sixty minutes is too long for me. Can I change it?', a:'Yes, please do. Tap the gear icon and set any numbers you like, or pick a quick preset such as 25 / 5 / 20. A finished short patrol is worth much more than an abandoned long one.' },
  { q:'How do I open the files?', a:'One file opens for every full hour of focus. Breaks do not count. If your patrols are 30 minutes long, two of them open one file, because we count minutes and not patrols.' },
  { q:'What are the two chapters?', a:'Hours 1 to 50 are the Case Files: fifty real cases from NYPD history. Hours 51 to 84 are The Finest: special units, people who changed the department, famous objects and the big days they protect.' },
  { q:'I already had hours from the first version. Are they safe?', a:'Yes. Your hours, tasks and settings carry over in the same browser, and you can add them to an account. If you had already passed 50 hours, the matching new files open right away. The city numbers now grow over 84 hours, so they may look a little lower than before.' },
  { q:'What happens at 84 hours?', a:'You become Police Commissioner, every light in the skyline is on, and New York is officially the best city in the world. You also receive 168 gems in The Magic of America. After that the timer keeps working for as long as you want it.' },
  { q:'Are the city numbers real?', a:'No. The safety index, officers, integrity, response time and budget are part of the game. The history in the files is real.' },
  { q:'Can I use it offline?', a:'Once the page has loaded, the timer keeps working without a connection. Pictures you have not opened yet and the videos need the internet.' },
  { q:'Is my data sent anywhere?', a:'There is no tracking. Without an account, nothing leaves your device. With an account, your hours and tasks are saved in Google Firebase, where only you can read them. If you press play on a video, it loads from YouTube\u2019s no-cookie player. Nothing loads before that.' },
  { q:'The alarm made no sound. What can I do?', a:'Browsers block sound until you tap the page, so press Start once first. Then check that the speaker icon is not muted, that the volume in Settings is up, and that your phone is not on silent. Settings has a Test the alarm button.' },
  { q:'I broke my streak. Now what?', a:'Nothing is lost. Your hours and files are still here. Start one patrol today and the streak begins again.' },
  { q:'Is this an official NYPD website?', a:'No. It is a fan-made study project. It is not connected to or approved by the New York City Police Department.' }
];

/* Rank ladder across the 84 hours. */
window.RANKS = [
  { at:0,  name:'Recruit',                   shield:'0000' },
  { at:1,  name:'Police Officer',            shield:'1845' },
  { at:3,  name:'Detective, 3rd Grade',      shield:'0863' },
  { at:6,  name:'Detective, 2nd Grade',      shield:'1274' },
  { at:10, name:'Detective, 1st Grade',      shield:'1909' },
  { at:14, name:'Sergeant',                  shield:'2312' },
  { at:19, name:'Lieutenant',                shield:'2857' },
  { at:24, name:'Captain',                   shield:'3141' },
  { at:30, name:'Deputy Inspector',          shield:'3620' },
  { at:36, name:'Inspector',                 shield:'4077' },
  { at:43, name:'Chief of Department',       shield:'4901' },
  { at:50, name:'Deputy Commissioner',       shield:'0050' },
  { at:67, name:'First Deputy Commissioner', shield:'0002' },
  { at:84, name:'Police Commissioner',       shield:'0001' }
];

/* City numbers, from hour 0 to hour 84. Part of the game, not real statistics. */
window.GAUGES = [
  { key:'safety',    label:'Safety index',         from:41.0,  to:99.4,  dp:1, suffix:'/100' },
  { key:'officers',  label:'Officers on patrol',   from:11400, to:36000, dp:0, comma:true },
  { key:'integrity', label:'Department integrity', from:48,    to:100,   dp:0, suffix:'%' },
  { key:'response',  label:'Response time',        from:11.4,  to:3.9,   dp:1, suffix:'min' },
  { key:'budget',    label:'Annual budget',        from:2.1,   to:6.0,   dp:1, prefix:'$', suffix:'B' }
];

window.MEDALS = [
  { key:'first',   r:['#1c55b8','#f9ab22','#1c55b8'], name:'First Tour',      desc:'Finish one patrol',         test:s=>s.totalMin>=1 },
  { key:'h5',      r:['#0e6c3c','#fdeccb','#0e6c3c'], name:'Five Files',      desc:'Open five files',           test:s=>s.cases>=5 },
  { key:'h10',     r:['#a3122a','#f9ab22','#a3122a'], name:'Double Digits',   desc:'Ten hours of focus',        test:s=>s.hours>=10 },
  { key:'h25',     r:['#3dc0e8','#fdeccb','#3dc0e8'], name:'Quarter Century', desc:'Twenty-five hours',         test:s=>s.hours>=25 },
  { key:'h50',     r:['#fdeccb','#c8203a','#fdeccb'], name:'Cases Closed',    desc:'All fifty case files',      test:s=>s.hours>=50 },
  { key:'h62',     r:['#3dc0e8','#f9ab22','#3dc0e8'], name:'All Units',       desc:'Meet all twelve units',     test:s=>s.hours>=62 },
  { key:'h84',     r:['#f9ab22','#a3122a','#f9ab22'], name:'City Secured',    desc:'All eighty-four hours',     test:s=>s.hours>=84 },
  { key:'streak3', r:['#d81f3c','#fdeccb','#d81f3c'], name:'Three Straight',  desc:'Three days in a row',       test:s=>s.bestStreak>=3 },
  { key:'streak7', r:['#1fa05c','#f9ab22','#1fa05c'], name:'Full Week',       desc:'Seven days in a row',       test:s=>s.bestStreak>=7 },
  { key:'day4',    r:['#1c55b8','#3dc0e8','#1c55b8'], name:'Full Tour',       desc:'Four patrols in one day',   test:s=>s.bestDayShifts>=4 },
  { key:'early',   r:['#ffc555','#3dc0e8','#ffc555'], name:'First Platoon',   desc:'Finish before 8 in the morning', test:s=>s.early },
  { key:'late',    r:['#2a3170','#aab4dd','#2a3170'], name:'Midnight Tour',   desc:'Finish after 11 at night',  test:s=>s.late },
  { key:'reader',  r:['#cbb98d','#a3122a','#cbb98d'], name:'Records Clerk',   desc:'Read ten files',            test:s=>s.read>=10 },
  { key:'map',     r:['#2a93b5','#fdeccb','#2a93b5'], name:'Beat Cop',        desc:'Visit ten precincts',       test:s=>s.visited>=10 }
];

/* Officer Nakajima. Grouped by moment. */
window.BUDDY = {
  idle:[
    "Ready when you are. Pick one thing, not five. That's the whole trick.",
    "You don't have to feel motivated. You just have to press the button. Motivation usually shows up around minute ten.",
    "Whatever you're avoiding is probably the thing worth starting with. Sorry. It's true.",
    "Phone in another room. I'll wait. I've got nowhere to be.",
    "One hour. That's it. You've sat through longer meetings than this.",
    "Write down what 'done' looks like before you start. Vague goals are how good sessions fall apart.",
    "Nobody's watching the clock but you. Start whenever you're ready.",
    "Rough day? Set the timer to twenty minutes instead. A short shift still counts."
  ],
  running:[
    "You're on post. If your mind wanders, just bring it back. That's the job, not a failure.",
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
    "Good shift. Go stretch. I'll keep an eye on the clock.",
    "Breaks aren't a reward for working. They're part of it."
  ],
  done:[
    "Another file opened. Nice work.",
    "One more light in the skyline. The city's a little better than it was an hour ago.",
    "Shift complete. Take the break, then we go again.",
    "Logged and filed. That hour is yours forever now.",
    "Good tour. That's how the ranks get earned, one hour at a time."
  ],
  rank:[
    "Promotion. You earned every hour of that one.",
    "New stripes. Don't let it go to your head. There's more work tomorrow.",
    "Look at that. Moving up the house."
  ]
};
