/**
 * Copy for the long pages rendered on the server only (Privacy, Terms): kept out of `en.ts`, whose
 * strings ship to the browser with every page, so the words of these pages never weigh on the game.
 */
export const pages = {
  'privacy.title': 'Privacy',
  'privacy.updated': 'Updated 23 December 2026',
  'privacy.intro':
    "Quiz Crown is a trivia game we're testing with friends and families. This is everything we keep, in plain words.",
  'privacy.keep.title': 'What we keep',
  'privacy.keep.body':
    "Your nickname and avatar, your answers and scores, and when you played. With each game we also note your browser's language, your country (two letters, worked out by Vercel from your connection) and whether you came from an invite link, a QR code, the share button or a friend's Daily challenge. To play, we never ask for your real name, email, exact location or contacts, and our database never stores your IP address. We also note which questions you've been asked, so only your first answer to each one counts in the world's totals. If you play the Daily, we also keep your time zone, so your day starts at your own midnight, and your streak. When you share your Daily, we note that you shared it; the link holds only the day and your score, never your name.",
  'privacy.feedback.title': 'Your feedback',
  'privacy.feedback.body':
    "If you rate a game, we keep your rating and anything you type. Only the Quiz Crown team reads it. Please leave out real names and personal details. If you report a question, we keep the reason you picked and which question it was, linked to your anonymous player id only so the same person isn't counted twice. Reports are deleted after 30 days; after that we keep only how many times each question was reported, with nothing that points to you.",
  'privacy.room.title': 'Who sees what',
  'privacy.room.body':
    'Players in your room see your nickname, avatar and score. A shared result card shows the same, nothing more. A solo game is seen by nobody else.',
  'privacy.delete.title': 'How long we keep it',
  'privacy.delete.body':
    "Rooms, games, feedback and those notes are deleted 30 days after the room was last used. After that we keep only daily totals, like how many games were played, how many players came back the next day, how many played in each country and how many people got each question right, with nothing that points to you. Small groups are counted together, so nobody stands out. The note of which questions you've been asked goes once you haven't played for 30 days.",
  'privacy.phone.title': 'On your phone',
  'privacy.phone.body':
    "Your phone keeps a sign-in token, your nickname and your avatar, so you can get back into a game, any facts you save from the Daily, and your solo settings and best scores, which never leave your phone. While you sign in with Google, a cookie carries your country and birth year for up to 30 minutes; if you're too young for now, your phone remembers that for a day. No ads and no tracking cookies.",
  'privacy.move.title': 'Moving to a new phone',
  'privacy.move.body':
    "If you move your progress to a new phone, this phone hands our server its sign-in key, locked so only our server can open it, and shows you a code. The key is kept until your new phone uses the code, or until you take it back on this phone; then it's deleted. The code itself is never stored, only a scrambled version of it. A note that a move happened is deleted after 24 hours, and a move nobody finishes goes after 30 days. Moving needs no email or name.",
  'privacy.account.title': 'Signing in with Google',
  'privacy.account.body':
    "Playing never needs an account. If you choose to sign in with Google, to keep your progress on any phone, to start a crew or, later, to make quizzes, Google tells us your email address, your name and a link to your profile picture, and Supabase keeps them with your sign-in. We also keep the country and birth year you give us, to check you're old enough, and the display name you choose. We use your email only for your account: only you see it, on Your progress, and we never send you email because you signed in. We never see your Google password. You can delete your account at any time under Your progress, and everything goes with it at once. Accounts nobody has used for 24 months are deleted.",
  'privacy.crews.title': 'Crews',
  'privacy.crews.body':
    "If you join a crew, it keeps the name and avatar you chose for it, your games, points, wins and crowns in that crew, and its crown history. Only the crew's members see them, and its owner can rename or remove members. Joining needs no sign-up; starting a crew needs a Google account and someone aged 18 or over. If you leave or are removed, your place in the crown history stays as Former member. While you have a place in a crew that has played in the last 12 months, we keep your sign-in, so your place stays yours. A crew is deleted 12 months after its last game, or straight away when its owner deletes it or their account. If the owner sends you a link to take your place on a new phone, we store only a scrambled version of it, and delete it once it's used or after 24 hours. When a crown changes hands, any player of that game can share it: the link works for 30 days and shows one question from the game, and names only if the sharer ticked Show names, never anything else about the crew. Answering a shared question stores nothing about you. This phone remembers that it's in a crew, so Home can show its crown.",
  'privacy.screens.title': 'Big screens',
  'privacy.screens.body':
    "A TV or laptop showing a game signs in like a guest phone, with no name and no account. Its 4-digit pairing code is kept for 10 minutes. A pairing link the host copies is stored only as a scrambled version, and deleted once it's used or after 10 minutes. We note which screens show a room, and that note goes with the room. A screen sees what the room's players see, never anyone's own answers.",
  'privacy.services.title': 'Who runs it',
  'privacy.services.body':
    'The game is hosted by Vercel, and the data is stored by Supabase. They store it for us and nothing else. If you sign in with Google, Google checks who you are.',
  'privacy.kids.title': 'Kids',
  'privacy.kids.body':
    "Everyone plays as a guest. Nicknames are checked for rude words, and the host can remove a player. There is no chat. Signing in with Google is only for those aged 13 or over, or older where a country's law says so; rooms hosted by someone under 18 with an account stay family-friendly.",
  'privacy.ask.title': 'Questions or deleting sooner',
  'privacy.ask.body':
    "Quiz Crown is made by Havilah Technologies LLC. Email us with any question, or to have your data or your email address deleted sooner, and we'll do it within 30 days. You can also ask the person who invited you to a game to pass it on.",
  'privacy.ask.link': 'info@havilahtec.com',
  'privacy.news.title': 'News by email',
  'privacy.news.body':
    "Adults can join our mailing list. We keep your email, your country if you choose one, when you signed up and the wording you agreed to. It's kept apart from your games, and we never share or sell it. We haven't sent any emails yet; when we do, each one will have a link to leave, and leaving deletes your address straight away. The list isn't cleared after 30 days, because you asked to hear from us. Under 18? Please don't sign up: we delete any address we learn belongs to a child.",
  'privacy.news.link': 'Get news',
  'privacy.terms': 'Read our terms',
  'terms.title': 'Terms',
  'terms.updated': 'Updated 22 December 2026',
  'terms.intro':
    'These are the rules for playing Quiz Crown, in plain words. By playing, you agree to them. Quiz Crown is still being tested, so they may change; when they do, the date at the bottom changes too.',
  'terms.who.title': 'Who we are',
  'terms.who.body':
    "Quiz Crown is made by Havilah Technologies LLC. It's a trivia game you play for fun: the Daily, solo games, and rooms with friends.",
  'terms.free.title': 'Free to play',
  'terms.free.body':
    'Playing is free and needs no account. There are no cash prizes and no betting, and money never buys points, answers, time or rank.',
  'terms.kind.title': 'Play kind',
  'terms.kind.body':
    "Pick a nickname you'd be happy for anyone to see: nothing rude, hateful or personal, and never someone else's name to fool people. Hosts can remove a player, and we may remove nicknames or rooms that break these rules.",
  'terms.fair.title': 'Play fair',
  'terms.fair.body':
    "Answer from what you know. Don't use bots or scripts, don't try to break or overload the game, and don't look for ways round its rules. We may remove scores that weren't won fairly.",
  'terms.questions.title': 'Our questions',
  'terms.questions.body':
    'Every question is checked by a person and has a source, but a mistake can still slip through. If you spot one, report it at the end of the game. The questions and explanations are for fun, not professional advice.',
  'terms.ours.title': "What's ours, and what you can share",
  'terms.ours.body':
    "The questions, the design, the avatars and the Quiz Crown name belong to Havilah Technologies LLC. Share your result cards, challenge links and invites as much as you like. Please don't copy the questions or the game itself.",
  'terms.testing.title': 'While we test',
  'terms.testing.body':
    "Quiz Crown is still being built. Features may change or stop, the game may sometimes be unavailable, and if something goes wrong we may have to reset scores or streaks. We'll keep that as rare as we can.",
  'terms.asis.title': 'As it is',
  'terms.asis.body':
    "We work hard to keep Quiz Crown running well, but we offer it as it is, without a promise that it will always work or be free of mistakes. As far as the law allows, we aren't responsible for losses from using it. Nothing here takes away rights the law gives you.",
  'terms.privacy.title': 'Your privacy',
  'terms.privacy.body': 'What we keep, and for how long, is on our privacy page.',
  'terms.privacy.link': 'Privacy',
  'terms.ask.title': 'Questions',
  'terms.ask.body': 'Email us about anything in these terms.',
  'terms.ask.link': 'info@havilahtec.com',
  // Home (ADR-0043): rendered on the server, and handed to Home's islands as templates.
  'home.headline': 'Seven questions. One crown.',
  'home.note': 'About 2 minutes. New at midnight.',
  'home.lead': 'The same seven for everyone, every day. It takes about 2 minutes.',
  'home.played.named': '{score} of seven, {name}.',
  'home.played.plain': '{score} of seven.',
  'home.played.note': '{points} points. Next set at midnight.',
  'home.played.challenge': 'Challenge a friend',
  'home.streak': '{n} day streak',
  'home.links.host': 'Host a game',
  'home.links.join': 'Join with a code',
  'home.links.crews': 'Your crews',
  'home.links.solo': 'Play solo',
  'home.number.zero': 'Zero',
  'home.number.one': 'One',
  'home.number.two': 'Two',
  'home.number.three': 'Three',
  'home.number.four': 'Four',
  'home.number.five': 'Five',
  'home.number.six': 'Six',
  'home.number.seven': 'Seven',
} as const;

export type PageKey = keyof typeof pages;
