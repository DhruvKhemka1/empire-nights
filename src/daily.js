// What's waiting at home: the answering machine, the news, a dead man's desk and Lena's wall. All of it moves on with the story.
import { G } from './g.js';
import { AT } from './missions.js';
import { speak } from './kit.js';

const now = (L) => { const n = G.story.data.i; let b = L[0]; for (const q of L) if (n > (AT[q[0]] ?? -1)) b = q; return b[1]; };
let busy = false; const play = async (L) => { if (busy || G.talk.busy || G.talk.now) return; busy = true; try { for (const s of L) await speak(s); } catch { /* walked off */ } finally { busy = false; } };

const TAPE = [
  ['', ['danny: No messages. That’s the nicest thing that’s happened all day.']],
  ['dead', ['theo: Danny, it’s Theo. Whatever it is, don’t bring it here. Okay. You’re going to bring it here.']],
  ['interest', ['kostas: This is Kostas, from downstairs. Your pipe is singing. Also, rent.']],
  ['hands', ['vince: Daniel. I came by. You weren’t in. I watered your plant. It’s plastic, isn’t it.']],
  ['branch', ['bank: This is Ironbridge Savings. Following a recent incident, we are pleased to offer you a free pen.']],
  ['locked', ['kostas: I fixed your door. I used the wood from my door. Now I have no door.']],
  ['refund', ['bash: Hey, it’s Bash! I got your number from Theo! Is this, like, a landline? Is this a museum?']],
  ['evidence', ['grady: Hey, kid. Nice place you got. I’m calling from inside it. Ah, I’m kidding. I’m across the street.']],
  ['tuesday', ['lena: It’s me. Don’t say anything out loud in that flat. And wash your windows, I can hardly see in.']],
  ['fare', ['raul: Danny? It’s your father. I don’t know why I’m calling. I just wanted to hear the machine. You kept my message on it.']],
  ['tide', ['theo: It’s four in the morning and everybody’s still singing. Oskar’s singing. I’m holding up the phone. Listen to that.']],
  ['block', ['oskar: This is Oskar. I am calling about cab. Brake pads are in. Come Thursday.', 'danny: …He left this on Wednesday.']],
  ['receipts', ['ana: It’s Ana. I sent something to all eleven of their families. I thought somebody should.']],
  ['palm', ['raul: If you get this, I’m sorry. If you don’t get this, I’m also sorry.']],
  ['closing', ['dolly: Happy New Year, sugar. I made you a cake. Don’t drop it.']],
];
const NEWS = [
  ['', ['news: Good evening. The city council has voted to study the potholes. The study fell in one.', 'news: And a man in Brooklyn has been found living inside a vending machine. He says it’s a studio.']],
  ['dead', ['news: Police are looking for a yellow taxi. Police have been asked to be more specific.']],
  ['disposal', ['news: Crownpoint chairman Walter Pell has missed a third board meeting. A spokesman said he was hands-off.']],
  ['rocky', ['news: An ice cream van has opened fire in the East Village. Witnesses described the service as friendly.']],
  ['stones', ['news: Nineteen kilos of diamonds were stolen from Forty-Seventh Street this week. The owner says it was six. Then he says it was none. Then he asked us to leave.']],
  ['branch', ['news: A Brooklyn savings bank was robbed today by a man the manager called overdrawn. Customers will receive a free pen.']],
  ['balance', ['news: A well-known debt collector has retired. Flowers are being sent by everyone who owed him money. They are all alive, and they are all singing.']],
  ['refund', ['news: The son of developer Marcus Hale was kidnapped this week, and returned himself. His father has asked for proof.']],
  ['evidence', ['news: The police have lost a truck. It was full of evidence. They would like it back, and they would like you not to look inside.']],
  ['bus', ['news: A sightseeing bus went through midtown at seventy miles an hour today. Four passengers have asked to go again.']],
  ['tide', ['news: First Tidewater Bank was robbed this morning. Discretion since eighteen seventy-one, the bank confirmed, to eleven television crews.', 'news: The suspects escaped in an ambulance. The patient inside says it was the best care he’s had in years.']],
  ['block', ['news: A garage on the West Side burned down last night. The fire department is calling it electrical. The neighbours are calling it something else.']],
  ['receipts', ['news: Ten private security contractors were found at a warehouse on Pier 36. Crownpoint says it has never heard of Pier 36. Crownpoint owns Pier 36.']],
  ['armoured', ['news: Free money on Seventh Avenue today, after a dump truck met an armoured van. The money was described as flat.']],
  ['palm', ['news: Happy New Year, New York. The fireworks over Crownpoint Tower were not, we are told, fireworks.']],
  ['closing', ['news: Marcus Hale could not be reached for comment. We have tried the usual places. We have also tried the river.']],
];
const DESK = [
  ['', ['danny: Same desk. He’d sit here with the door shut, whistling. I thought he was doing the taxes.', 'danny: We never paid any taxes.']],
  ['tuesday', ['danny: Every Tuesday in this book. And he’s still signing in every Tuesday. So whose grave did I pay for?']],
  ['fare', ['danny: G, thirty. That’s Grady. W. P., Walter Pell. H, forty. That’s the kid who held the car door. That’s Hale.']],
  ['palm', ['danny: There’s a page torn out of the back. December thirty-first. He planned it in this chair. He planned all of it in this chair.']],
  ['fathers', ['danny: I should rent this room out. I won’t. But I should.']],
];
const WALL = [
  ['', ['lena: Red string’s money, blue string’s bodies. When they meet, I have a drink. I’m nearly out of string.']],
  ['evidence', ['lena: There’s Pell, there’s Hale, there’s Grady. And there’s a hole in the middle the size of a taxi driver.']],
  ['tuesday', ['danny: That photograph. Nineteen ninety-eight. Papi, Grady, and a kid nobody wrote down.', 'lena: Somebody wrote him down. Somebody just crossed him out again.']],
  ['fare', ['lena: The kid with the car door is Marcus Hale. Your father’s driver. The driver had a driver. I’ve been a detective nineteen years and that one hurt.']],
  ['block', ['lena: I put Oskar up there. Not with a string. Just up there.']],
  ['fathers', ['lena: One string left, and it goes to the top floor.']],
  ['closing', ['lena: I took it all down and then I missed it. So now it’s a map of pizza places.']],
];
export const DAILY = { tape: () => { G.audio.ui(4); return play(now(TAPE)); }, watch: () => play(now(NEWS)), desk: () => play(now(DESK)), wall: () => play(now(WALL)) };
export const HOMELINES = [TAPE, NEWS, DESK, WALL].flat().flatMap((q) => q[1]);
