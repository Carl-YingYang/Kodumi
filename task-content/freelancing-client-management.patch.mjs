#!/usr/bin/env node
/**
 * Task 1b-R3 patch: freelancing-client-management
 * - Appends 10 interactive questions (position ids i3..i12) to each of the 10
 *   existing lessons (7 -> 17 questions). Existing questions untouched.
 * - Adds unit m3 "Working Like a Pro" (fl-l11..l14) and unit m4 "Growing Your
 *   Freelance Career" (fl-l15..l18), 16 questions per new lesson.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILE = join(root, 'data', 'courses', 'freelancing-client-management.json');
const courseId = 'freelancing-client-management';
const topicId = 't-freelancing';
const course = JSON.parse(readFileSync(FILE, 'utf8'));
const L = (id) => {
  const l = course.lessons.find((x) => x.id === id);
  if (!l) throw new Error('missing lesson ' + id);
  autoL = l; // helper calls right after L() bind to this lesson
  return l;
};
let autoL = null;

// ------------------------------------------ appends to the 10 existing lessons --
function appendToExistingLessons() {
{
  const l = L('fl-l01-how-freelancing-works');
  pf(l, '🤝', 'Agree first, deliver, then get paid', 'mint', ['Client deal', 'Roommate pact', 'Classmate bet', 'Random favor'], 0, 'Recognize the client agreement step.', 'Every freelance cycle starts with an agreed deal and ends with payment for delivered work.');
  wb('Freelancing cycles from agreement to work to ___.', ['payment', 'party', 'panic', 'parade'], 0, 'Recall the freelancing cycle.', 'Agreement, work, delivery, payment — the loop that repeats with every client.');
  tf('A freelancer is responsible for finding clients and delivering the work.', true, 'State freelancer responsibilities.', 'There is no boss handing tasks — the freelancer hunts work, delivers it, and bills for it.');
  sc('Mia finished the logo files last week, but the client has not paid the invoice yet.', 'What is the professional next step?', ['Send a polite payment reminder with the invoice attached', 'Post the client\'s name shaming them online', 'Delete the files quietly', 'Offer more free work to soften them'], 0, 'Handle late payment professionally.', 'A calm reminder with the invoice reopens the conversation without burning the relationship.');
  mp('Match each freelancing term to its meaning.', [
    ['Agreement', 'What work and price are set'],
    ['Deliverable', 'The work you hand over'],
    ['Invoice', 'Your request for payment'],
    ['Client', 'The one who pays for the work'],
  ], 'Connect the freelancing cycle terms.', 'Agree on work, hand over deliverables, invoice the client — then payment closes the loop.');
  sb('Sort each task: the freelancer\'s job or the client\'s job?', ['Freelancer\'s job', 'Client\'s job'], [
    ['Delivering the design on time', 0],
    ['Approving the final design', 1],
    ['Sending the invoice', 0],
    ['Paying the agreed amount', 1],
    ['Communicating requirements clearly', 1],
  ], 'Separate the two sides of the cycle.', 'Freelancers deliver and invoice; clients approve and pay — knowing your side keeps projects clean.');
  os('Order the freelancing cycle for one project.', ['Agree on scope and price', 'Do the work', 'Deliver and revise', 'Invoice and get paid'], 'Sequence the freelancing cycle.', 'Agreement protects both sides, work creates value, delivery proves it, payment rewards it.');
  cr('Friend', 'Freelance ka na lang! Easy money daw yan diba?', 'Correct the easy-money myth.', [
    'It is a real job: finding clients, hitting deadlines, and sending invoices',
    'Yes, money falls from the sky',
    'Freelancing means never working',
  ], 0, 'Explain what freelancing really involves.', 'Freelancing trades a boss for full responsibility — the money is real, and so is the work.');
  si('Nico reviews his first project. Tap the step he skipped.', [
    ['Agreed ₱2,500 for five social posts', false],
    ['Delivered five posts on time', false],
    ['Sent an invoice for ₱2,500', false],
    ['Waited three weeks silently without any follow-up', true],
  ], 'Spot the missing follow-up.', 'Silence after invoicing stalls payment; one polite reminder usually solves it.');
  sw('Amateur move', 'Pro move', 'Swipe each line: amateur or pro?', [
    ['Sets scope before starting', true],
    ['Starts work with no agreement', false],
    ['Invoices right after delivery', true],
    ['Works free for exposure', false],
    ['Follows up politely on late pay', true],
    ['Ghosts the client after paying work', false],
  ], 'Reinforce professional freelance habits.', 'Pros agree first, invoice promptly, and follow up calmly.');
}

{
  const l = L('fl-l02-service-and-niche');
  pf(l, '🎯', 'A specific group you serve best', 'lavender', ['Niche', 'Noise', 'Nomad camp', 'Neutral zone'], 0, 'Recognize a niche.', 'A niche is the specific market where your service fits best and wins easiest.');
  wb('A niche is a specific group you ___ best.', ['serve', 'ignore', 'avoid', 'forget'], 0, 'Define a niche.', 'Your niche is the group you serve best — not the biggest group you can imagine.');
  tf('Saying "I do everything for everyone" makes your proposals weaker.', true, 'Reject the everything-for-everyone trap.', 'Generalists compete on price; a clear niche competes on fit and wins on trust.');
  sc('Kai edits videos. He is choosing a niche for his freelance profile.', 'Which focus is strongest?', [
    'Wedding highlight reels for couples in Pampanga',
    'Any video ever made by anyone',
    'Videos, photos, coding, and taxes together',
    'Whatever pays even ₱50',
  ], 0, 'Choose a strong niche focus.', 'A named audience with a named service makes you the obvious choice for that job.');
  mp('Match each term to what it describes.', [
    ['Service', 'What you do for pay'],
    ['Niche', 'The specific market you serve'],
    ['Skill', 'What you can do well'],
    ['Portfolio piece', 'Proof of your service'],
  ], 'Connect service and niche vocabulary.', 'Your skill powers a service aimed at a niche, and portfolio pieces prove all three.');
  sb('Sort each positioning: focused niche or too broad?', ['Focused niche', 'Too broad'], [
    ['Thesis formatting for engineering students', 0],
    ['All writing for all people', 1],
    ['GCash store banners for online sellers', 0],
    ['Design, dev, video, SEO, and ads', 1],
    ['Food photos for carinderia owners', 0],
  ], 'Practice judging niche focus.', 'Focused niches name a buyer and a job; broad lists promise everything and mean nothing.');
  os('Order the steps to pick your niche.', ['List your strongest skills', 'Find who needs them most', 'Check that they can pay', 'Test with three sample offers'], 'Sequence niche selection.', 'Skills first, demand second, budgets third — then prove it with samples.');
  cr('Barkada', 'Dapat sumali ka sa lahat ng job categories para mas maraming maka-hire sa iyo!', 'Reply about niche versus categories.', [
    'A clear niche wins more hires than a scattered profile — clients hire the obvious fit',
    'Sure, I will join everything',
    'Categories do not matter at all',
  ], 0, 'Defend niche focus over scattering.', 'Clients search for the exact fit; scattered profiles look risky and get skipped.');
  si('Kai drafts his positioning. Tap the line that weakens it.', [
    ['Service: short-form video editing', false],
    ['Niche: fitness coaches on TikTok', false],
    ['Also targeting: everyone on earth, all services', true],
    ['Rate: ₱500 per 60-second edit', false],
  ], 'Spot the scattered line.', 'The everyone-on-earth line cancels the sharp positioning the first two lines built.');
  sw('Scattered', 'Focused', 'Swipe each offer: scattered or focused?', [
    ['Thumbnails for gaming channels', true],
    ['Anything for anybody', false],
    ['Product photos for shampoo sellers', true],
    ['Every skill I can Google', false],
    ['Wedding reels in Pampanga', true],
    ['Chases every trend blindly', false],
  ], 'Train focused positioning.', 'Focused offers name audience and job; scattered offers chase everything and land nowhere.');
}

{
  const l = L('fl-l03-simple-portfolio');
  pf(l, '🖼️', 'Samples that speak for your skill', 'sky', ['Portfolio', 'Photo album', 'Selfie wall', 'Screenshots folder'], 0, 'Recognize a portfolio.', 'A portfolio is a small, curated set of samples that proves you can do the job.');
  wb('A portfolio shows samples that ___ your skill.', ['prove', 'hide', 'bury', 'question'], 0, 'Define what a portfolio does.', 'Every sample is evidence; three strong pieces out-argue ten random ones.');
  tf('Three strong, relevant samples beat ten random ones.', true, 'Value relevance over volume.', 'Clients hire for their job, so samples close to that job carry all the weight.');
  sc('You have no paying clients yet and need a portfolio.', 'What belongs in it?', [
    'Self-made sample projects made exactly for your niche',
    'Childhood drawings for personality',
    'Screenshots of other people\'s work',
    'An empty page with just your name',
  ], 0, 'Build a portfolio without clients.', 'Spec work for your niche is honest, relevant proof — stoling others\' work is not.');
  mp('Match each portfolio element to its job.', [
    ['Sample', 'A piece showing your work'],
    ['Case note', 'The problem your sample solved'],
    ['Before/after', 'Improvement shown side by side'],
    ['Niche fit', 'The sample matches your target work'],
  ], 'Connect portfolio pieces to their purpose.', 'Samples show, case notes explain, before/afters prove improvement, fit connects to the buyer.');
  sb('Sort each item: portfolio-ready or not yet?', ['Portfolio-ready', 'Not yet'], [
    ['Menu design made for an imaginary café', 0],
    ['Half-finished file with errors', 1],
    ['Before/after of a cleaned-up resume', 0],
    ['Screenshot stolen from a pro', 1],
    ['Your three best logo drafts with notes', 0],
  ], 'Curate portfolio content.', 'Finished, honest, relevant work belongs; broken files and stolen shots do not.');
  os('Order the steps to build a starter portfolio.', ['Make three niche samples', 'Add a short case note to each', 'Upload to one clean page', 'Ask for feedback and improve'], 'Sequence portfolio building.', 'Create, explain, publish, refine — a weekend of work produces a working portfolio.');
  cr('Friend', 'Wala ka pang client kaya wala kang portfolio — dead end na?', 'Reply with the practical fix.', [
    'Make sample projects for your niche — that becomes your first portfolio',
    'Yes, it is hopeless without clients',
    'Just steal samples from the internet',
  ], 0, 'Solve the no-client-no-portfolio loop.', 'Spec samples break the loop: make the proof first, clients follow.');
  si('Mia assembles her portfolio page. Tap the part that turns clients away.', [
    ['Three poster samples for campus events', false],
    ['Case note: goal, process, result', false],
    ['Page titled "WORK (coming soon)"', true],
    ['A clear contact line', false],
  ], 'Spot the unfinished portfolio part.', 'Coming-soon pages promise everything and show nothing — publish fewer, finished pieces.');
  sw('Weak portfolio', 'Strong portfolio', 'Swipe each portfolio: weak or strong?', [
    ['Shows niche-relevant samples', true],
    ['Ten unrelated doodles', false],
    ['Explains each sample\'s goal', true],
    ['Hides all the process', false],
    ['Easy contact information', true],
    ['Password-protected mystery page', false],
  ], 'Audit portfolio quality.', 'Strong portfolios are relevant, explained, and reachable; weak ones are random and hidden.');
}

{
  const l = L('fl-l04-freelancer-profile');
  pf(l, '👤', 'How clients see you at a glance', 'mint', ['Freelancer profile', 'School ID', 'Game avatar', 'Fake name'], 0, 'Recognize a freelancer profile.', 'Your profile is your storefront: photo, headline, bio, skills, and proof.');
  wb('A profile headline states your service and ___.', ['niche', 'nickname', 'nebula', 'noodle'], 0, 'Recall the headline formula.', 'Service plus niche in one line lets the right client stop scrolling.');
  tf('Copying a template bio word-for-word builds trust with clients.', false, 'Reject copy-paste bios.', 'Clients read dozens of profiles; a copied one says nothing about you.');
  sc('A client skims your profile for five seconds.', 'Which opening line keeps them?', [
    'I edit short videos for fitness coaches — three-day turnaround',
    'Hire me!! I am the best in the world!!!',
    'Student looking for any online job',
    'Profile under construction, check back later',
  ], 0, 'Write a client-winning profile opening.', 'Service, niche, and speed in one line answer the client\'s first three questions.');
  mp('Match each profile part to its job.', [
    ['Headline', 'Service and niche in one line'],
    ['Bio', 'Who you help and how'],
    ['Skills list', 'The tools you actually use'],
    ['Reviews', 'What past clients say'],
  ], 'Connect profile sections to trust.', 'Headline hooks, bio explains, skills list proves capability, reviews prove experience.');
  sb('Sort each profile item: builder or breaker?', ['Profile builder', 'Profile breaker'], [
    ['Clear photo and real name', 0],
    ['Blank profile photo', 1],
    ['Specific service description', 0],
    ['Forty emojis and slang everywhere', 1],
    ['Working sample links', 0],
  ], 'Audit profile elements.', 'Real photos, specifics, and working links build trust; blanks and clutter break it.');
  os('Order the one-hour profile polish.', ['Write a one-line headline', 'Draft a three-sentence bio', 'List real skills and tools', 'Add samples and ask for review'], 'Sequence profile improvement.', 'Headline, bio, skills, proof — then a second pair of eyes before publishing.');
  cr('Client', 'Ang gulo ng profile mo. Ano bang offer mo talaga?', 'Reply with a clear positioning line.', [
    'Short-form editing for coaches — here are three samples and my rate',
    'Everything, honestly, whatever you need',
    'Hard to explain, just DM me',
  ], 0, 'Answer confusion with clarity.', 'A confused client leaves; a one-line offer with samples keeps them reading.');
  si('Rhea reviews her profile. Tap the line that scares clients off.', [
    ['Headline: logo designer for milk-tea shops', false],
    ['Bio: two clear sentences', false],
    ['Skills: "everything, including surgery"', true],
    ['Portfolio link works', false],
  ], 'Spot the trust-breaking claim.', 'Impossible skill lists read as jokes; clients hire believable specialists.');
  sw('Trust killer', 'Trust builder', 'Swipe each profile detail: killer or builder?', [
    ['Real name and clear photo', true],
    ['Anonymous egg avatar', false],
    ['Clear service and rate', true],
    ['Cryptic DM-for-price only', false],
    ['Working sample links', true],
    ['Bio full of typos', false],
  ], 'Train profile trust signals.', 'Trust comes from being findable, specific, and working — typos and mystery do the opposite.');
}

{
  const l = L('fl-l05-client-proposals');
  pf(l, '✉️', 'Your plan, sent to win the job', 'coral', ['Proposal', 'Chain letter', 'Spam mail', 'Grocery list'], 0, 'Recognize a client proposal.', 'A proposal restates the client\'s problem and offers your plan, proof, and price.');
  wb('A proposal replies to the brief and shows your ___ plan.', ['clear', 'crazy', 'casual', 'cloudy'], 0, 'Recall what a proposal contains.', 'A clear plan — steps, price, timeline — is what turns a reply into a hire.');
  tf('Naming the client\'s problem in your first lines makes your proposal stand out.', true, 'Value problem-first proposals.', 'Clients instantly see you read the brief and understood their situation.');
  sc('A client posts: "Need five posts for a milk-tea shop, ₱2,000 budget."', 'Which opening line wins the reply?', [
    'I run milk-tea shop pages — here is how I would plan your five posts',
    'Dear Sir, please hire me, I need money for tuition',
    'Cheapest rate here!!! First bidder!!!',
    'What is a milk-tea shop?',
  ], 0, 'Write a proposal opening that fits.', 'Opening with their business and a plan shows fit — desperation and questions show none.');
  mp('Match each proposal element to its role.', [
    ['Brief', 'What the client needs'],
    ['Proposal', 'Your plan to deliver it'],
    ['Sample', 'Proof you can do it'],
    ['Call to action', 'The next step you propose'],
  ], 'Assemble a proposal from its parts.', 'Restate the need, plan the delivery, attach proof, and end with one clear next step.');
  sb('Sort each proposal detail: winner or instant reject?', ['Proposal winner', 'Instant reject'], [
    ['Mentions the shop\'s goal', 0],
    ['Copy-paste letter sent to all jobs', 1],
    ['One relevant sample attached', 0],
    ['"Pls pick me I\'m desperate"', 1],
    ['States price and timeline', 0],
  ], 'Evaluate proposals like a client.', 'Fit, proof, and numbers win; boilerplate and begging lose.');
  os('Order the four-step winning proposal.', ['Restate their problem', 'Give your simple plan', 'Attach one fitting sample', 'State price and next step'], 'Sequence proposal writing.', 'Problem first, plan second, proof third, price and next step last.');
  cr('Client', 'Proposal mo medyo mahaba. Diretso mo na lang kung paano mo gagawin.', 'Reply with a direct plan.', [
    'Three steps, five posts, ₱2,000, done in four days — deal?',
    'I will explain everything again later',
    'No plan, just trust me',
  ], 0, 'Compress a proposal to its core.', 'Clients want steps, price, and dates in one line they can say yes to.');
  si('Niko sends a proposal. Tap the part that will get it ignored.', [
    ['Opens with the shop\'s goal', false],
    ['Plans five posts with themes', false],
    ['Attaches twelve unrelated samples', true],
    ['Ends with price and a question', false],
  ], 'Spot the proposal mistake.', 'A pile of unrelated attachments buries the one sample that mattered.');
  sw('Template smell', 'Client fit', 'Swipe each proposal trait: template or fit?', [
    ['Uses the client\'s name and goal', true],
    ['Dear Sir/Madam boilerplate', false],
    ['One fitting sample', true],
    ['Twenty random attachments', false],
    ['Clear price and timeline', true],
    ['Hides the price until the end', false],
  ], 'Train client-fit proposals.', 'Fit means their name, their goal, relevant proof, and honest numbers.');
}

{
  const l = L('fl-l06-pricing-and-scope');
  pf(l, '💰', 'The price that covers the real work', 'lavender', ['Project pricing', 'Monopoly money', 'Charity jar', 'Blind guessing'], 0, 'Recognize project pricing.', 'Pricing starts from the deliverables list, not from a feeling.');
  wb('Scope lists what the price ___ and excludes.', ['covers', 'doubles', 'hides', 'forgets'], 0, 'Define project scope.', 'Scope is the fence around the price: what is included, and what is not.');
  tf('Writing "two revision rounds included" prevents endless free edits.', true, 'Set revision limits in writing.', 'A written limit turns "just one more tweak" into a billing decision, not a trap.');
  sc('Mid-project, the client asks: "Can you also make a logo? It\'s just small."', 'What protects your time and rate?', [
    'Quote it as an add-on with its own price and time',
    'Do it free to be agreeable',
    'Say yes and quietly forget it',
    'Quit the project on the spot',
  ], 0, 'Handle extra requests with add-on quotes.', 'Extras are normal business — they just need their own price and deadline.');
  mp('Match each pricing term to its meaning.', [
    ['Scope', 'What the price includes'],
    ['Deliverable', 'A file or result handed over'],
    ['Add-on', 'Extra work with extra pay'],
    ['Deadline', 'The agreed finish date'],
  ], 'Connect scope and pricing vocabulary.', 'Scope fences the work; deliverables fill it; add-ons and deadlines manage the rest.');
  sb('Sort each request: inside the scope, or needs a new quote?', ['Inside scope', 'Needs new quote'], [
    ['Five posts, as agreed', 0],
    ['A full brand guide added mid-project', 1],
    ['Two revision rounds, as written', 0],
    ['A ten-page website as a "bonus"', 1],
    ['Source files, if agreed', 0],
  ], 'Classify requests against the scope.', 'Agreed items are included; anything new gets its own quote — even "small" ones.');
  os('Order the steps to price a project.', ['List every deliverable', 'Estimate hours per deliverable', 'Set your rate and total', 'Write scope and revision limits'], 'Sequence project pricing.', 'Deliverables drive hours, hours drive price, and writing closes the fence.');
  ab('Mia prices a ₱4,000 package: logo plus five posts, across design work, revision buffer, and admin time.', 4000, [
    ['Design work', 2400, 2600],
    ['Revision buffer', 800, 1000],
    ['Admin and calls', 500, 700],
  ], [[2400, 2600], [800, 1000], [500, 700]], 'Split a project price across work types.', 'Real prices include the invisible work: revisions, calls, and invoices.');
  cr('Client', 'Pwede mo ba idagdag yung menu design? Konti lang naman eh.', 'Reply with a fair add-on quote.', [
    'Sure — menu design is ₱1,200 as an add-on, two days after approval',
    'Sure, free, anything for you',
    'No, and I am offended you asked',
  ], 0, 'Quote extras without friction.', 'Warm yes plus a clear price keeps both the client and the margin.');
  si('Mia writes the scope email. Tap the line that will cause problems.', [
    ['Includes: five posts, two revisions', false],
    ['Timeline: four days', false],
    ['Also everything else the client imagines', true],
    ['Price: ₱2,500', false],
  ], 'Spot the open-ended scope line.', 'Everything-you-imagine invites unlimited work for a fixed price.');
  sw('Scope creep', 'Clear scope', 'Swipe each habit: creep or clear?', [
    ['Extra logo quoted separately', true],
    ['Free "small" favors all month', false],
    ['Revision rounds in writing', true],
    ['Unlimited edits promised', false],
    ['Extras priced before starting', true],
    ['Verbal promises only', false],
  ], 'Reinforce scope discipline.', 'Written scope plus priced extras keep projects profitable and friendly.');
}

{
  const l = L('fl-l07-client-briefs-requirements');
  pf(l, '📄', 'The client\'s instructions, in writing', 'sky', ['Project brief', 'Love note', 'Random memo', 'Weather bulletin'], 0, 'Recognize a project brief.', 'A brief holds the deliverables, specs, deadline, and references — read it twice before working.');
  wb('Before working, restate the brief to ___ you understood.', ['confirm', 'confuse', 'cancel', 'crash'], 0, 'Value brief confirmation.', 'One confirming message prevents a week of wrong work.');
  tf('Asking questions about a brief is professional, not annoying.', true, 'Normalize clarifying questions.', 'Clients prefer two sharp questions to one wrong delivery.');
  sc('A brief says: "Make it pop, youth audience, post Monday."', 'What is missing before you can start?', [
    'Concrete deliverables, sizes, and formats',
    'Nothing, it is perfect as is',
    'The client\'s zodiac sign',
    'Your personal opinion of the brand',
  ], 0, 'Find the gaps in a vague brief.', "Make it pop is not a spec — ask what to make, in what size, by when.");
  mp('Match each brief element to what it pins down.', [
    ['Deliverable', 'Exactly what file to make'],
    ['Specs', 'Sizes, formats, and limits'],
    ['Deadline', 'When it must be done'],
    ['Reference', 'An example the client likes'],
  ], 'Connect brief elements to clarity.', 'Deliverables and specs define the what; deadlines and references define when and how it should feel.');
  sb('Sort each requirement: clear or foggy?', ['Clear requirement', 'Foggy request'], [
    ['1080×1080 PNG for the feed', 0],
    ['Make it beautiful', 1],
    ['Three posts by Friday 5 p.m.', 0],
    ['Vibes of success', 1],
    ['Brand colors: green and white', 0],
  ], 'Separate specs from vibes.', 'Numbers, sizes, and dates can be delivered; feelings cannot.');
  os('Order the professional brief process.', ['Read twice and mark unclear parts', 'Ask two or three sharp questions', 'Restate scope and deadline', 'Start only after confirmation'], 'Sequence brief handling.', 'Read, ask, restate, confirm — then the work has a stable target.');
  cr('Client', 'Bahala ka na diyan, alam mo na yan!', 'Confirm the plan before working.', [
    'I will restate my plan — three posts, green-white theme, Friday — confirm?',
    'Okay, I will guess everything',
    'Fine, I will start with no plan',
  ], 0, 'Convert bahala-na into a written plan.', 'Restating the plan turns a shrug into an agreement you can deliver against.');
  si('Rhea processes a brief. Tap the line she should have questioned.', [
    ['Deliverable: three feed posts', false],
    ['Sizes: 1080×1080 PNG', false],
    ['Deadline: "soon-ish maybe"', true],
    ['Brand colors noted', false],
  ], 'Spot the unusable deadline.', 'Soon-ish is not a date; unconfirmed deadlines guarantee a conflict.');
  sw('Assumption trap', 'Confirmed detail', 'Swipe each habit: trap or confirmed?', [
    ['Asks what "pop" means', true],
    ['Guesses the client\'s taste', false],
    ['Restates the deadline in reply', true],
    ['Starts before answers arrive', false],
    ['Sizes and formats written down', true],
    ['Whatever feels right in the moment', false],
  ], 'Train confirm-first habits.', 'Confirmed details survive contact with reality; assumptions collapse at delivery.');
}

{
  const l = L('fl-l08-client-communication');
  pf(l, '💬', 'Short updates before they ask', 'mint', ['Client update', 'Gossip thread', 'Group hype', 'Silent treatment'], 0, 'Recognize proactive updates.', 'A two-line update builds trust; silence makes clients imagine the worst.');
  wb('Send progress updates before clients ___ to ask.', ['need', 'nag', 'nap', 'negotiate'], 0, 'Recall the update timing rule.', 'Updates that arrive before the question feel like professionalism; after it, like an excuse.');
  tf('Telling a client about a delay early protects the relationship.', true, 'Value early bad news.', 'Early warnings give clients time to adjust; late surprises burn trust.');
  sc('You will miss Friday\'s deadline by two days.', 'Which message protects the relationship?', [
    'Heads-up: delivery Monday instead — here is why and what is already done',
    'Disappear until Monday and pretend nothing happened',
    'Blame your internet loudly in the group chat',
    'Deliver something half-finished silently',
  ], 0, 'Communicate a delay honestly.', 'Reason plus new date plus progress shown turns a delay into a managed event.');
  mp('Match each communication tool to its use.', [
    ['Update', 'A short progress report'],
    ['ETA', 'When the work will arrive'],
    ['Clarifying question', 'Asked to avoid wrong work'],
    ['Follow-up', 'A polite message awaiting reply'],
  ], 'Connect communication tools.', 'Updates report, ETAs commit, questions prevent mistakes, follow-ups nudge.');
  sb('Sort each behavior: builds trust or breaks trust?', ['Builds trust', 'Breaks trust'], [
    ['Monday plan message with ETA', 0],
    ['Ghosting for a week', 1],
    ['Honest reason for the delay', 0],
    ['Blaming the client', 1],
    ['Replying within the day', 0],
  ], 'Audit communication habits.', 'Timely, honest replies build; silence and blame break.');
  os('Order the way to answer a tricky client message.', ['Read fully and stay calm', 'Answer the actual question', 'Give status and next time', 'Confirm the agreement in writing'], 'Sequence a professional reply.', 'Calm read, direct answer, status plus date, written confirmation.');
  cr('Client', 'Asan na yung update? Parang nawawala ka na eh.', 'Reply to a worried client.', [
    'Sorry for the wait — three of five posts done; the rest arrive tomorrow at 5 p.m.',
    'Relax, I will send it whenever',
    'My internet is the worst, blame PLDT',
  ], 0, 'Answer worry with status and a date.', 'Apology, progress, and a specific time replace anxiety with confidence.');
  si('Rhea reviews her week. Tap the moment that damaged trust.', [
    ['Monday: plan sent with ETA', false],
    ['Wednesday: progress plus screenshot', false],
    ['Friday delay revealed Saturday at 11 p.m.', true],
    ['Saturday: delivered with notes', false],
  ], 'Spot the late announcement.', 'A deadline missed silently until midnight is a trust wound, not a delay.');
  sw('Trust breaker', 'Trust builder', 'Swipe each habit: breaker or builder?', [
    ['Warns early about delays', true],
    ['Ghosts until the deadline', false],
    ['Answers within the day', true],
    ['Replies only when chased', false],
    ['Confirms agreements in writing', true],
    ['Vague whenever-you-can updates', false],
  ], 'Reinforce trust-building replies.', 'Early warnings and same-day replies keep clients calm and loyal.');
}

{
  const l = L('fl-l09-delivering-and-revisions');
  pf(l, '📦', 'Final files, delivered cleanly', 'yellow', ['Final delivery', 'Mystery box', 'Lost parcel', 'Empty folder'], 0, 'Recognize a final delivery.', 'Delivery is more than sending files: correct format, complete contents, and a clear note.');
  wb('A revision round fixes feedback without ___ the scope.', ['expanding', 'exploding', 'expiring', 'evaporating'], 0, 'Define a revision round.', 'Revisions polish the agreed work; new work is new scope.');
  tf('Feedback about the agreed goal counts as a revision; brand-new requests are new scope.', true, 'Separate revisions from new requests.', 'Changing the blue to green is a revision; asking for a video is a new project.');
  sc('Round 3, and the client now wants a completely different concept.', 'What is the professional reply?', [
    'Happy to — big changes fit a new round with added cost',
    'Free unlimited redesigns, sure!',
    'No, never, goodbye forever',
    'Deliver the old files angrily',
  ], 0, 'Handle big changes with new terms.', 'Concept changes are new work; quoting a new round keeps it fair both ways.');
  mp('Match each revision term to its meaning.', [
    ['Revision', 'Adjustment toward the agreed goal'],
    ['New request', 'Work outside the scope'],
    ['Feedback', 'What to change and why'],
    ['Final files', 'Delivery after approval'],
  ], 'Connect delivery vocabulary.', 'Revisions refine, new requests requote, feedback explains, finals ship.');
  sb('Sort each client note: revision in scope, or new request to requote?', ['Revision (in scope)', 'New request (requote)'], [
    ['Blue header instead of red, per round one notes', 0],
    ['Now add a video too', 1],
    ['Make the logo bigger, as flagged', 0],
    ['Also design our full menu', 1],
    ['Fix the typo I marked', 0],
  ], 'Classify client feedback.', 'Adjustments to agreed work are revisions; additions are new work with new pricing.');
  os('Order the feedback-processing routine.', ['Read all notes fully', 'Sort revisions from new asks', 'Fix revisions in this round', 'Quote new asks separately'], 'Sequence feedback handling.', 'Read everything, sort, fix what is included, quote what is new.');
  cr('Client', 'Ang ganda! Pero pwede dagdagan ng tatlong posts, libre na lang?', 'Reply to the free-extra request.', [
    'Glad you love it! Three extra posts are ₱1,200 as an add-on — same quality',
    'Sure, free extras forever',
    'No, and I will charge you for asking',
  ], 0, 'Decline free extras while staying warm.', 'Praise plus price plus warmth keeps the client and the income.');
  si('Mia handles a feedback round. Tap the decision she will regret.', [
    ['Round 1: sent drafts and asked for notes', false],
    ['Sorted: four revisions, one new ask', false],
    ['Fixed the four revisions on time', false],
    ['Did the new ask free, silently doubling the work', true],
  ], 'Spot the unpriced extra work.', 'Free extras teach clients that scope is negotiable — the next round gets bigger.');
  sw('Boundary blur', 'Boundary clear', 'Swipe each habit: blur or clear?', [
    ['Counts rounds as written', true],
    ['Endless free edits', false],
    ['Quotes new requests', true],
    ['Punishes clients with silence', false],
    ['Confirms final approval', true],
    ['Sends finals without asking', false],
  ], 'Reinforce revision boundaries.', 'Written rounds and quoted extras protect both quality and income.');
}

{
  const l = L('fl-l10-invoices-payments-relationships');
  pf(l, '🧾', 'The formal ask for your money', 'coral', ['Invoice', 'Movie ticket', 'Birthday invite', 'Junk mail'], 0, 'Recognize an invoice.', 'An invoice states the work, the amount, and the due date — the professional way to get paid.');
  wb('An invoice states the work, the amount, and the ___ date.', ['due', 'dance', 'distant', 'doubtful'], 0, 'Recall invoice essentials.', 'Work, amount, due date — an invoice missing any of them invites delay.');
  tf('A happy client can become repeat income and referrals.', true, 'Value the relationship after payment.', 'The project ends; the relationship pays again — thank-yous and feedback open the next job.');
  sc('Payment is six days late for your ₱2,500 invoice.', 'What is the professional follow-up?', [
    'A friendly reminder with the invoice re-attached and the due date stated',
    'Posting the client\'s shame on social media',
    'Never mentioning money again',
    'Doing extra free work to please them',
  ], 0, 'Follow up on late payments politely.', 'Calm, specific reminders collect money while keeping the client.');
  mp('Match each payment document to its purpose.', [
    ['Invoice', 'Formal request for payment'],
    ['Due date', 'When payment is expected'],
    ['Receipt', 'Proof payment was made'],
    ['Referral', 'A client sent by a happy client'],
  ], 'Connect payment and relationship terms.', 'Invoices request, due dates schedule, receipts confirm, referrals multiply.');
  sb('Sort each invoice line: must-have or optional extra?', ['Must-have', 'Optional extra'], [
    ['Amount and due date', 0],
    ['A dancing GIF', 1],
    ['Your payment details', 0],
    ['The client\'s life story', 1],
    ['A short work summary', 0],
  ], 'Build a professional invoice.', 'Amounts, dates, and details are required; decorations are not.');
  os('Order the clean project close-out.', ['Deliver finals and get approval', 'Send the invoice with due date', 'Send a receipt and thank-you note', 'Ask for feedback or a referral'], 'Sequence the project close.', 'Approval, invoice, receipt, then the ask — that order turns clients into repeat income.');
  cr('Client', 'Pasensya na, nalimutan ko bayaran — bukas ko na ilalagay.', 'Reply to the late-payment message.', [
    'No problem! I will resend the invoice — tomorrow works, salamat',
    'Okay, whenever, no rush at all',
    'You are banned forever',
  ], 0, 'Accept commitments and confirm them.', 'Grace plus a resent invoice plus a date keeps money moving and mood calm.');
  si('Niko checks his invoice. Tap the missing piece that slows payment.', [
    ['Amount ₱2,500 with breakdown', false],
    ['Due date written', false],
    ['Payment details included', false],
    ['Sends "bayad pls" daily with crying emojis', true],
  ], 'Spot the unprofessional follow-up.', 'Daily emotional pings annoy; one clear invoice plus reminders collects.');
  sw('One-time gig', 'Long-term client', 'Swipe each habit: gig or relationship?', [
    ['Thanks and asks for feedback', true],
    ['Disappears after payment', false],
    ['Sends the receipt promptly', true],
    ['Invoices with no details', false],
    ['Offers a return-package deal', true],
    ['Ignores messages after finals', false],
  ], 'Turn payments into relationships.', 'Gratitude and follow-ups build repeat income; vanishing builds nothing.');
}
autoL = null; // stop auto-binding before the newLesson closure arrays are built
}
// --------------------------------------------------------------- builders --
function Q(l, type, o) {
  const i = l.questions.length;
  const id = i < 5 ? `${l.id}-q${i + 1}` : (type === 'mini_challenge' ? `${l.id}-xm1` : `${l.id}-i${i - 4}`);
  const q = {
    id, courseId, moduleId: l.moduleId, lessonId: l.id, topicId,
    learningObjective: o.lo, type, difficulty: o.d ?? 1, prompt: o.p,
    explanation: o.ex, xp: o.xp ?? 10,
  };
  if (o.ans) {
    q.answers = o.ans.map((t, k) => ({ id: `${id}-a${k}`, text: t }));
    q.correctAnswerId = `${id}-a${o.c ?? 0}`;
  }
  Object.assign(q, typeof o.x === 'function' ? o.x(id) : (o.x ?? {}));
  l.questions.push(q);
}
// Helpers may be called with a lesson (top-level appends) or without one.
// Without a lesson: if an auto-bind context is active (set by L() inside the
// append blocks) the helper runs against it immediately; otherwise it returns
// a closure that newLesson invokes as fn(l).
const lazy = (fn) => (...args) => {
  if (args[0] && typeof args[0] === 'object' && Array.isArray(args[0].questions)) return fn(...args);
  const bound = (l) => fn(l, ...args);
  if (autoL) return bound(autoL);
  return bound;
};
const mc = lazy((l, p, ans, c, lo, ex, d = 1, xp = 10) => Q(l, 'multiple_choice', { p, ans, c, lo, ex, d, xp }));
const tf = lazy((l, p, v, lo, ex, d = 1, xp = 10) => Q(l, 'true_false', { p, lo, ex, d, xp, x: { correctAnswer: v } }));
const wb = lazy((l, sentence, words, c, lo, ex, d = 1, xp = 10) => Q(l, 'word_bank', {
  p: 'Complete the sentence.', lo, ex, d, xp,
  x: (id) => ({ sentence, bank: words.map((t, k) => ({ id: `${id}-w${k}`, text: t })), correctWordIds: [`${id}-w${c}`] }),
}));
const mp = lazy((l, prompt, pairs, lo, ex, d = 1, xp = 12) => Q(l, 'match_pairs', {
  p: prompt, lo, ex, d, xp,
  x: (id) => {
    const n = pairs.length;
    const left = pairs.map(([t], k) => ({ id: `${id}-l${k}`, text: t }));
    const right = [...pairs].reverse().map(([, r], k) => ({ id: `${id}-r${k}`, text: r }));
    const correctPairs = pairs.map((_, k) => ({ leftId: `${id}-l${k}`, rightId: `${id}-r${n - 1 - k}` }));
    return { left, right, correctPairs };
  },
}));
const pf = lazy((l, emoji, caption, scene, ans, c, lo, ex, d = 1, xp = 10) => Q(l, 'picture_flashcard', {
  p: 'Which term matches the picture?', ans, c, lo, ex, d, xp, x: { emoji, caption, scene },
}));
const sc = lazy((l, scenario, p, ans, c, lo, ex, d = 2, xp = 12) => {
  if (Array.isArray(p)) { ex = lo; lo = c; c = ans; ans = p; p = scenario; }
  return Q(l, 'scenario_choice', {
    p, ans, c, lo, ex, d, xp,
    x: (id) => ({ scenario, consequences: Object.fromEntries(ans.map((t, k) => [`${id}-a${k}`, k === c ? `Right on — ${ex}` : `Choosing "${t}" sends you the wrong way. ${ex}`])) }),
  });
});
const sb = lazy((l, p, buckets, items, lo, ex, d = 2, xp = 12) => Q(l, 'sort_buckets', {
  p, lo, ex, d, xp,
  x: (id) => ({
    buckets: buckets.map((t, k) => ({ id: `${id}-b${k}`, label: t })),
    items: items.map(([t, b], k) => ({ id: `${id}-t${k}`, text: t, bucketId: `${id}-b${b}` })),
  }),
}));
const os = lazy((l, p, steps, lo, ex, d = 2, xp = 12) => Q(l, 'order_steps', {
  p, lo, ex, d, xp,
  x: (id) => ({ steps: steps.map((t, k) => ({ id: `${id}-s${k}`, text: t })), correctOrder: steps.map((_, k) => `${id}-s${k}`) }),
}));
const cr = lazy((l, from, text, p, options, c, lo, ex, d = 2, xp = 12) => Q(l, 'chat_reply', {
  p, lo, ex, d, xp,
  x: (id) => ({
    messages: [{ from, text }], options: options.map((t, k) => ({ id: `${id}-o${k}`, text: t })),
    correctAnswerId: `${id}-o${c}`,
    consequences: Object.fromEntries(options.map((t, k) => [`${id}-o${k}`, k === c ? `Right on — ${ex}` : `"${t}" would backfire. ${ex}`])),
  }),
}));
const sw = lazy((l, leftLabel, rightLabel, p, cards, lo, ex, d = 1, xp = 12) => Q(l, 'swipe_cards', {
  p, lo, ex, d, xp,
  x: (id) => ({ leftLabel, rightLabel, cards: cards.map(([t, ok], k) => ({ id: `${id}-c${k}`, text: t, correct: ok })) }),
}));
const si = lazy((l, p, chunks, lo, ex, d = 2, xp = 12) => Q(l, 'spot_the_issue', {
  p, lo, ex, d, xp,
  x: (id) => ({ chunks: chunks.map(([t, iss], k) => ({ id: `${id}-ch${k}`, text: t, isIssue: iss })) }),
}));
const ab = lazy((l, p, total, cats, targets, lo, ex, d = 2, xp = 15) => Q(l, 'allocate_budget', {
  p, lo, ex, d, xp,
  x: (id) => ({
    currencyLabel: '₱', total, tolerance: 0,
    categories: cats.map(([label, min, max], k) => ({ id: `${id}-c${k}`, label, min, max })),
    target: Object.fromEntries(cats.map((_, k) => [`${id}-c${k}`, targets[k]])),
  }),
}));
const xm = lazy((l, p, starter, checks, sample, lo, ex, d = 2, xp = 20) => Q(l, 'mini_challenge', {
  p, lo, ex, d, xp,
  x: { starter, checks: checks.map(([label, pattern], k) => ({ id: `c${k + 1}`, label, pattern, regex: true, multiline: true })), sampleSolution: sample },
}));


// ------------------------------------------------- new unit m3 (l11..l14) --
appendToExistingLessons();

function newLesson(def, qs) {
  const l = { id: def.id, moduleId: def.moduleId, title: def.title, subtitle: def.subtitle, intro: { body: def.body, cards: def.cards }, objectives: def.objectives, questions: [] };
  for (const fn of qs) fn(l);
  course.lessons.push(l);
}

newLesson({
  id: 'fl-l11-contracts-and-agreements', moduleId: 'm3',
  title: 'Simple Contracts and Agreements',
  subtitle: 'Write the deal before the work',
  body: 'Most freelance disputes come from two people remembering the deal differently. The fix is boring and powerful: write it down. A simple agreement lists the deliverables, the price, the deadline, the revision rounds, and how payment happens — five lines is enough, sent in chat or as a one-page form. A 30–50% deposit before starting filters out non-serious clients and protects your time. If a client refuses any written terms, summarize the deal in chat and keep the screenshots: "5 posts, 2 revisions, ₱2,500, due four days after delivery — confirm?" When both sides reply "confirmed", the project starts on solid ground.',
  cards: [
    { text: 'Write the deal: deliverables, price, deadline, revision rounds, payment terms.', icon: 'document-text', visual: { kind: 'steps', steps: [{ label: 'Write the scope' }, { label: 'Ask for deposit' }, { label: 'Get confirmation' }, { label: 'Start the work' }] } },
    { text: 'A 30–50% deposit proves commitment and protects your time.', icon: 'cash' },
    { text: 'Chat summaries count: "5 posts, 2 revisions, ₱2,500 — confirm?"', icon: 'chatbubbles' },
    { text: 'Written terms protect BOTH sides — frame it that way and clients agree.', icon: 'shield-checkmark' },
  ],
  objectives: ['Start projects with written scope and payment terms', 'Use deposits to filter and protect'],
}, [
  mc('Why should the agreement be written down?', [
    'So both sides remember the same deal',
    'So the paper looks busy and official',
    'To scare the client into silence',
    'Contracts are pure decoration',
  ], 0, 'State the purpose of written agreements.', 'Written terms are the single source of truth when memories disagree.'),
  mp('Match each agreement clause to what it sets.', [
    ['Scope clause', 'What work is included'],
    ['Payment terms', 'Amount, method, and dates'],
    ['Revision clause', 'How many edit rounds'],
    ['Deposit', 'Money paid before starting'],
  ], 'Connect contract clauses to protections.', 'Scope fences the work, terms schedule the money, revisions bound the edits, deposits secure the start.'),
  mc('Which agreement line prevents the most disputes?', [
    'Five posts, two revisions, ₱2,500, due four days after delivery',
    'Trust me, we are friends naman',
    'Whatever happens, happens',
    'Price negotiable forever, dates flexible',
  ], 0, 'Recognize a dispute-proof term.', 'Numbers, counts, and dates leave nothing to argue about later.'),
  tf('A 30–50% deposit before starting is a normal freelance protection.', true, 'Normalize asking for deposits.', 'Deposits are standard practice — serious clients expect them.'),
  mc('A client refuses any written agreement form. What is your safest move?', [
    'Summarize the deal in chat and keep the screenshots',
    'Start with no record at all',
    'Demand a signed barangay ceremony',
    'Pay the client first as a gesture',
  ], 0, 'Protect yourself without a formal contract.', 'A confirmed chat summary with screenshots is a usable record of the deal.'),
  pf('📝', 'The deal, written before work starts', 'yellow', ['Written agreement', 'Handshake only', 'Oral rumor', 'Blank paper'], 0, 'Recognize a written agreement.', 'The pen before the shovel: written terms come first, work follows.'),
  wb('A deposit proves the client is ___ to start.', ['committed', 'confused', 'curious', 'careless'], 0, 'Explain what a deposit signals.', 'Deposits separate serious buyers from time-wasters.'),
  sc('The client agrees on chat but refuses to sign any form. How does Mia still protect the deal?', [
    'Send a chat summary — scope, price, deadline — and ask "confirm?"',
    'Rely on the verbal promise only',
    'Start and hope for the best',
    'Post the deal publicly for witnesses',
  ], 0, 'Secure a deal without a formal form.', 'A confirmed chat summary is a lightweight contract anyone can re-read.'),
  sb('Sort each item: belongs in the agreement, or skip it?', ['In the agreement', 'Skip it'], [
    ['Deliverables list', 0],
    ['The client\'s birthday', 1],
    ['Payment terms and deposit', 0],
    ['Your family tree', 1],
    ['Revision rounds', 0],
  ], 'Draft a minimal agreement.', 'Work, money, and edits belong in writing; trivia does not.'),
  os('Order the protected project kickoff.', ['Send scope and price in writing', 'Ask for the deposit', 'Receive deposit and confirmation', 'Begin the work'], 'Sequence a safe start.', 'Terms first, deposit second, confirmation third, work last — never reordered.'),
  cr('Client', 'Wag na natin isulat, best friends na tayo diba?', 'Reply while keeping the deal safe.', [
    'Written scope protects BOTH of us — here is a five-line summary to confirm',
    'Sure, who needs writing between friends',
    'Fine, I will work without any terms',
  ], 0, 'Reframe written terms as mutual protection.', 'Friendship and contracts are not enemies — writing keeps both alive.'),
  sw('Risky start', 'Protected start', 'Swipe each start: risky or protected?', [
    ['Scope confirmed in writing', true],
    ['Verbal "sure na yan" only', false],
    ['Deposit received first', true],
    ['Works on pure hope', false],
    ['Revision limits stated', true],
    ['Unlimited edits promised', false],
  ], 'Audit project kickoff habits.', 'Protected starts write, collect, and limit; risky starts hope.'),
  si('Nico reviews his kickoff. Tap the missing protection.', [
    ['Scope: five posts, two revisions', false],
    ['₱1,250 deposit received', false],
    ['Deadline "around next week, I think"', true],
    ['Payment method: GCash noted', false],
  ], 'Spot the vague kickoff term.', 'An unfixed deadline is an open door for "urgent" chaos later.'),
  tf('Chat messages can serve as a simple agreement record.', true, 'Value chat records as evidence.', 'Confirmed chat summaries with screenshots are enforceable enough for small projects.'),
  mp('Match each money term to its moment.', [
    ['Contract', 'The full written deal'],
    ['Deposit', 'Paid before work starts'],
    ['Scope', 'The included work list'],
    ['Balance', 'Payment after delivery'],
  ], 'Order the money terms across a project.', 'Contract frames, deposit starts, scope bounds, balance finishes.'),
  sc('Mid-project the client says: "Wala naman tayong kontrata, eh." What is your reply?', [
    'Our confirmed chat says the scope and price — here is the screenshot',
    'You are right, everything is free now',
    'Fine, I will work forever unpaid',
    'Delete all the files in protest',
  ], 0, 'Use your written record in a dispute.', 'The confirmed summary turns "walang kontrata" into a checkable agreement.'),
]);

newLesson({
  id: 'fl-l12-time-and-deadlines', moduleId: 'm3',
  title: 'Managing Your Time and Deadlines',
  subtitle: 'Buffers turn chaos into schedule',
  body: 'Freelancers sell output, but what they really manage is time. Two habits keep deadlines safe: time-blocking and buffer days. Block your best focus hours for deep work — two hours of real editing beats six distracted ones. Then leave one buffer day before every deadline so a surprise becomes an inconvenience, not a disaster. The killer habit is overcommitting: saying yes to four rush jobs and delivering all of them late. When two projects collide, renegotiate one deadline honestly and today — clients forgive a heads-up on Tuesday, not silence on Friday. Rhea blocks 9–12 and 2–4 for edits, keeps Thursday as buffer, and her clients never chase her.',
  cards: [
    { text: 'Block your best focus hours for deep work — protect them like client meetings.', icon: 'timer', visual: { kind: 'steps', steps: [{ label: 'Break into tasks' }, { label: 'Block focus hours' }, { label: 'Keep a buffer day' }, { label: 'Send updates' }] } },
    { text: 'One buffer day before every deadline absorbs every surprise.', icon: 'calendar' },
    { text: 'Never say yes to more rush jobs than your week can hold.', icon: 'alert-circle' },
    { text: 'Renegotiate deadlines honestly and early — Tuesday, not Friday.', icon: 'chatbubbles' },
  ],
  objectives: ['Plan work with time blocks and buffer days', 'Renegotiate deadlines honestly and early'],
}, [
  mc('Why add buffer time before deadlines?', [
    'So surprises stop becoming disasters',
    'Because buffers waste days impressively',
    'Clients love waiting longer',
    'Deadlines are only suggestions',
  ], 0, 'Explain the purpose of buffers.', 'A buffer day absorbs the printer failure, the sick morning, the extra revision request.'),
  mp('Match each time term to its meaning.', [
    ['Deadline', 'The promised finish date'],
    ['Buffer', 'Extra time for surprises'],
    ['Overcommit', 'Taking more than you can do'],
    ['Priority', 'What must be done first'],
  ], 'Connect time-management vocabulary.', 'Deadlines promise, buffers protect, priorities direct, overcommitment destroys.'),
  mc('Two clients, both due Friday, and you can only do one well. Best move?', [
    'Renegotiate one deadline honestly today',
    'Deliver both late and silent',
    'Do both badly and hope',
    'Ghost the smaller client',
  ], 0, 'Resolve deadline collisions honestly.', 'An early renegotiation keeps both clients; silent lateness loses both.', 2),
  tf('Saying yes to every rush job protects your reputation.', false, 'Refute the yes-to-everything habit.', 'Every broken yes costs more trust than the polite no would have.'),
  mc('You have 20 freelance hours beside school this week. What can you honestly promise?', [
    'One project with clear daily blocks',
    'Five full projects at once',
    '24/7 availability to everyone',
    'No schedule, vibes-based delivery',
  ], 0, 'Match commitments to real capacity.', 'One well-planned project beats five broken promises.'),
  pf('📅', 'The date you promised to deliver', 'sky', ['Deadline', 'Suggestion', 'Memory', 'Myth'], 0, 'Recognize what a deadline is.', 'A deadline is a promise with a date — buffers and blocks are how you keep it.'),
  wb('Block your best ___ hours for deep work.', ['focus', 'fiesta', 'faucet', 'fortune'], 0, 'Recall the deep-work habit.', 'Focus hours are where quality comes from; protect them first.'),
  sc('At 9 p.m. a client demands delivery by tomorrow morning, but the work needs six hours.', 'What is the honest reply?', [
    'I can deliver tomorrow 3 p.m. — or a partial draft tonight at 9 a.m.',
    'Sure!! then fail silently',
    'Ignore the message until morning',
    'Refuse rudely and block them',
  ], 0, 'Negotiate an impossible rush.', 'Offer real options — a realistic time or a partial delivery — instead of a promise you cannot keep.'),
  sb('Sort each habit: protects the deadline or kills it?', ['Protects deadline', 'Kills deadline'], [
    ['Daily two-hour work block', 0],
    ['Netflix until 2 a.m.', 1],
    ['Buffer day kept free', 0],
    ['Four rush jobs accepted at once', 1],
    ['Notifications off while working', 0],
  ], 'Audit deadline habits.', 'Blocks, buffers, and focus protect; nightlife and overbooking kill.'),
  os('Order the project-week plan.', ['Break work into daily tasks', 'Block focus hours per day', 'Leave one buffer day', 'Send progress updates'], 'Sequence weekly planning.', 'Tasks, blocks, buffer, updates — the loop that makes deadlines boring.'),
  cr('Client', 'Pwede bukas na lang talaga? Kasi madami akong i-interviewhin mamaya eh.', 'Reply with realistic options.', [
    'Tomorrow 3 p.m. is safe for full quality — I can send a partial draft at 9 a.m.',
    'Sure!! then disappear',
    'No. Never. Blocked.',
  ], 0, 'Offer options instead of false promises.', 'A real alternative keeps the client moving without wrecking your quality.'),
  sw('Deadline risk', 'Deadline safe', 'Swipe each habit: risk or safe?', [
    ['Buffer day kept free', true],
    ['Every hour double-booked', false],
    ['Progress updates on time', true],
    ['Promises made while exhausted', false],
    ['One big task per focus block', true],
    ['Starts the night before', false],
  ], 'Reinforce safe scheduling.', 'Safe schedulers protect hours and buffers; risky schedulers promise from exhaustion.'),
  si('Rhea reviews her Friday plan. Tap the decision that will break it.', [
    ['Blocks 9–12 and 2–4 for edits', false],
    ['Keeps Thursday as buffer', false],
    ['Accepts three extra rush jobs Wednesday night', true],
    ['Updates the client on Wednesday', false],
  ], 'Spot the overcommitment.', 'Nighttime yeses are how full weeks turn into broken promises.'),
  tf('A to-do list kept only in your head is enough for client work.', false, 'Reject memory-based planning.', 'Written plans survive stress; mental ones collapse exactly when busy.'),
  mp('Match each tool to what it buys you.', [
    ['Time block', 'Reserved focused hours'],
    ['Buffer day', 'Space for the unexpected'],
    ['Renegotiation', 'An honest deadline change'],
    ['Overcommitment', 'Promising beyond capacity'],
  ], 'Review the time toolkit.', 'Blocks buy focus, buffers buy calm, renegotiation buys trust, overcommitment buys chaos.'),
  sc('You feel busy all day but produce little. What is the first fix?', [
    'Track where your hours actually go for three days',
    'Buy three productivity apps immediately',
    'Blame the clients for everything',
    'Work 24 hours straight once',
  ], 0, 'Diagnose time leaks before fixing.', 'You cannot fix a leak you have not located — measure first.'),
]);

newLesson({
  id: 'fl-l13-money-records-and-tax', moduleId: 'm3',
  title: 'Keeping Money Records',
  subtitle: 'Income, expenses, and the tax slice',
  body: 'Freelance money arrives in bursts — ₱2,500 today, nothing for two weeks — which is exactly why records matter. List every payment as it lands, list every cost of working (platform fees, internet load, Canva, transport), and the difference is your real profit. Then set aside a slice for tax the day money arrives, not in a panic later: many freelancers move 10% of every payment to a separate wallet they pretend does not exist. Mia\'s month: ₱12,000 in, ₱2,000 costs, ₱10,000 profit, ₱1,000 already parked for tax. Separate accounts keep business money from quietly becoming milk tea, and monthly lists turn tax season into fifteen minutes.',
  cards: [
    { text: 'List every payment and every working cost — the difference is your real profit.', icon: 'calculator', visual: { kind: 'steps', steps: [{ label: 'List income' }, { label: 'List costs' }, { label: 'Compute profit' }, { label: 'Park tax slice' }] } },
    { text: 'Move a tax slice (like 10%) to a separate wallet the day payment lands.', icon: 'shield-checkmark' },
    { text: 'Keep business money in its own account — it stops accidental spending.', icon: 'wallet' },
    { text: 'Small fees count too: platform cuts, load, subscriptions, transport.', icon: 'document-text' },
  ],
  objectives: ['Track freelance income and working costs monthly', 'Set aside a tax slice from every payment'],
}, [
  mc('Why should freelancers track income and expenses?', [
    'To know real profit and set aside tax money',
    'Records are only for big companies',
    'To forget payments more efficiently',
    'There is no reason at all',
  ], 0, 'State why freelancers keep records.', 'Records reveal true profit and fund tax time — both impossible from memory.'),
  mp('Match each record to what it tracks.', [
    ['Income record', 'Every payment received'],
    ['Expense record', 'Tools, fees, and load paid'],
    ['Tax fund', 'A percent saved for taxes'],
    ['Receipt', 'Proof of a purchase'],
  ], 'Connect money-record terms.', 'Income in, expenses out, tax parked, receipts prove — the four-piece money system.'),
  mc('You earned ₱12,000 this month; fees and tools cost ₱2,000. What is your freelance profit?', [
    '₱10,000',
    '₱12,000',
    '₱2,000',
    '₱14,000',
  ], 0, 'Compute freelance profit.', 'Profit = income − costs: 12,000 − 2,000 = ₱10,000.'),
  tf('Freelancers should keep business money in a separate wallet or account.', true, 'Value account separation.', 'Separation turns abstract discipline into a wall you cannot accidentally spend through.'),
  mc('What is the best monthly money habit for a freelancer?', [
    'List income and expenses, then set aside the tax percent',
    'Spend everything immediately and proudly',
    'Wait for tax season and panic there',
    'Guess the year\'s income in December',
  ], 0, 'Choose the monthly money routine.', 'A monthly list plus an instant tax slice keeps every season calm.'),
  pf('💰', 'Every peso in and out, listed', 'mint', ['Money records', 'Movie stubs', 'Game scores', 'Random slips'], 0, 'Recognize money records.', 'The record sheet is where burst income becomes a clear monthly picture.'),
  wb('Set aside a ___ of every payment for tax.', ['percent', 'pizza', 'puzzle', 'parade'], 0, 'Recall the tax-slice habit.', 'A fixed percent moved immediately beats whatever is left in December (nothing).'),
  sc('Tax season arrives and you kept no records all year.', 'What is the responsible recovery move?', [
    'Start records now and estimate from GCash and bank history',
    'Ignore taxes forever and hope',
    'Invent random numbers for the form',
    'Panic-free guessing with vibes',
  ], 0, 'Recover from missing records.', 'Payment histories are a usable fallback — and the nudge to never skip records again.'),
  sb('Sort each cost: business expense or personal spend?', ['Business expense', 'Personal spend'], [
    ['Canva subscription for client work', 0],
    ['A new game console', 1],
    ['Internet load for client calls', 0],
    ['Birthday blowout for yourself', 1],
    ['Portfolio domain fee', 0],
  ], 'Classify freelance costs.', 'Costs that exist to earn client income are business; everything else is personal.'),
  os('Order the monthly money routine.', ['List every payment received', 'List tools and fees paid', 'Compute the profit', 'Move the tax percent to savings'], 'Sequence the monthly routine.', 'Income, costs, profit, tax slice — fifteen minutes that buy year-long calm.'),
  cr('Mother', 'Anak, magkano na kinikita mo sa freelance? Basta malaki?', 'Answer with real numbers.', [
    'Here is the record: ₱12,000 in, ₱2,000 costs, ₱10,000 profit this month',
    'Lots! I never write anything down',
    'Secret, even from me',
  ], 0, 'Report freelance income with evidence.', 'Records answer money questions in one line — and build family trust.'),
  sw('Money fog', 'Money clear', 'Swipe each habit: fog or clear?', [
    ['Separate account for work money', true],
    ['Everything in one wallet', false],
    ['Tax percent moved monthly', true],
    ['Spends the tax fund on shoes', false],
    ['Keeps fee receipts in one place', true],
    ['No records at all', false],
  ], 'Audit money-clarity habits.', 'Separation, slices, and receipts give clarity; single wallets and memory give fog.'),
  si('Mia reviews her money sheet. Tap the habit that will hurt her in March.', [
    ['Income listed per client', false],
    ['Fees: platform and load, listed', false],
    ['Skips recording "maliit lang naman"', true],
    ['Sets 10% aside every payday', false],
  ], 'Spot the skipped record.', 'Small unrecorded fees distort profit — and small habits collapse tax estimates.'),
  ab('Mia plans her ₱10,000 profit month: living costs, tax fund, and a skills-and-gear fund.', 10000, [
    ['Living costs', 5000, 5500],
    ['Tax fund', 900, 1100],
    ['Skills and gear fund', 3400, 3800],
  ], [[5000, 5500], [900, 1100], [3400, 3800]], 'Split freelance profit across three jobs.', 'Living costs first, tax protected, and a growth fund that raises future rates.'),
  tf('Small fees like platform charges still count as expenses.', true, 'Value small-cost tracking.', 'Platform cuts and load feel tiny but change real profit and tax math.'),
  mp('Match each money term to its meaning.', [
    ['Gross income', 'All money received'],
    ['Expenses', 'The costs of working'],
    ['Net profit', 'Income minus expenses'],
    ['Tax fund', 'The saved percent for taxes'],
  ], 'Review the freelancer money math.', 'Gross minus expenses is net; the tax slice comes out of net, immediately.'),
]);

newLesson({
  id: 'fl-l14-getting-paid-safely', moduleId: 'm3',
  title: 'Getting Paid Safely',
  subtitle: 'Deposits, milestones, and calm follow-ups',
  body: 'Getting paid is a skill, and it starts before any work: take a deposit. For big projects, break payment into milestones — half at kickoff, part at the mid-check, the rest on final delivery — so no single invoice grows too big to pay. Write the payment terms into the agreement: amount, method (GCash, bank, or platform), and the due date. When payment slips past due, the sequence is calm: a friendly reminder, a firmer second notice, then pausing new work until the balance settles. Nico records every transfer in a sheet and sends receipts instantly — his clients learn that paying him is easy and professional.',
  cards: [
    { text: 'Deposits before work; milestones for big projects.', icon: 'card', visual: { kind: 'timeline', blocks: [{ label: 'Kickoff 50%' }, { label: 'Mid-check 30%' }, { label: 'Final 20%' }] } },
    { text: 'Write amount, method, and due date into the agreement — not into memory.', icon: 'document-text' },
    { text: 'Late payment sequence: friendly reminder, firmer notice, pause new work.', icon: 'time' },
    { text: 'Record every transfer and send receipts instantly.', icon: 'wallet' },
  ],
  objectives: ['Structure payments with deposits and milestones', 'Follow up on late payments professionally'],
}, [
  mc('Why ask for a deposit before starting work?', [
    'The client commits, and you are not working on hope',
    'Deposits are illegal in freelancing',
    'To buy gifts with client money',
    'No reason, it is just tradition',
  ], 0, 'Explain the purpose of deposits.', 'Deposits transfer commitment and cover your first hours of work.'),
  mp('Match each payment term to its meaning.', [
    ['Deposit', 'Part payment before work'],
    ['Milestone', 'Payment at a project stage'],
    ['Payment terms', 'When and how you get paid'],
    ['Reminder', 'A polite due-date message'],
  ], 'Connect safe-payment vocabulary.', 'Deposits start, milestones stage, terms define, reminders collect.'),
  mc('A brand-new client offers an ₱8,000 project with no history. Which terms are safest?', [
    '50% deposit, 50% on delivery',
    '100% payment after six months, maybe',
    'All work first, no agreement',
    'A free sample week first',
  ], 0, 'Set safe terms with strangers.', 'Half upfront halves your risk; the rest arrives against delivery.'),
  tf('GCash, bank transfers, and platform payments all leave records you can check.', true, 'Value traceable payment methods.', 'Traceable payments are evidence — cash in an envelope is not.'),
  mc('An invoice is seven days past due. What is the correct sequence?', [
    'Friendly reminder, firmer notice, then pause new work',
    'Threaten immediately and loudly',
    'Do nothing forever out of hiya',
    'Delete their files at once',
  ], 0, 'Sequence late-payment escalation.', 'Escalate in steps — politeness first, firmness second, paused work last.'),
  pf('💳', 'Deposit first, then the balance', 'lavender', ['Getting paid', 'Freebies', 'Lottery', 'Charity'], 0, 'Recognize safe payment structure.', 'The card stands for structured payment: deposit, milestones, balance, receipt.'),
  wb('Break big projects into ___ payments.', ['milestone', 'mystery', 'mosaic', 'mirror'], 0, 'Recall milestone payments.', 'Milestones keep every invoice small enough to pay — and every stage funded.'),
  sc('A client delays payment two weeks with excuses, and wants to start another project with you.', 'What is the professional move?', [
    'Pause new work until the old balance is settled',
    'Start anyway and hope harder',
    'Work free to rebuild trust',
    'Shame them in freelancer groups',
  ], 0, 'Link new work to settled balances.', 'Pausing is business, not revenge: unpaid balances come before new promises.'),
  sb('Sort each habit: safe payment practice or risky habit?', ['Safe practice', 'Risky habit'], [
    ['Deposit before starting', 0],
    ['Full work with zero deposit', 1],
    ['Written payment terms', 0],
    ['"Bayad na lang kapag mayaman na ako"', 1],
    ['Milestone payments for big projects', 0],
  ], 'Audit payment habits.', 'Deposits, terms, and milestones protect; hope-based terms invite losses.'),
  os('Order the smooth collection flow.', ['Send invoice with the due date', 'Confirm the client received it', 'Send a reminder on the due day', 'Send a receipt when paid'], 'Sequence payment collection.', 'Invoice, confirm, remind, receipt — the quiet machine that gets freelancers paid.'),
  cr('Client', 'Bayaran kita pagkatapos ng project, promise! Basta simulan mo na ngayon.', 'Reply with your standard terms.', [
    '50% deposit today, balance on delivery — that is how I start every project',
    'Sure, free work until you feel like paying',
    'Fine, and I will wait forever',
  ], 0, 'Hold your payment line kindly.', 'Standard terms stated calmly feel professional, not confrontational.'),
  sw('Payment risk', 'Payment safe', 'Swipe each habit: risk or safe?', [
    ['Deposit received first', true],
    ['Months of free work on hope', false],
    ['Milestones for big projects', true],
    ['Verbal promise-only terms', false],
    ['Records every transfer', true],
    ['Loses invoice copies', false],
  ], 'Reinforce safe collection habits.', 'Safety is deposits, milestones, and records; risk is hope and memory.'),
  si('Nico reviews his payment plan. Tap the decision that will hurt him.', [
    ['Invoice sent with due date', false],
    ['50% deposit received', false],
    ['Starts a ₱15,000 project with zero deposit because "mabait naman siya"', true],
    ['Records transfers in a sheet', false],
  ], 'Spot the depositless start.', 'Kindness is not collateral — a ₱15,000 start with zero deposit is a gamble.'),
  ab('Nico plans a ₱12,000 three-week brand kit as milestones: kickoff, mid-check, and final delivery.', 12000, [
    ['Kickoff deposit', 5000, 5500],
    ['Mid-project payment', 3500, 4000],
    ['Final delivery payment', 3200, 3400],
  ], [[5000, 5500], [3500, 4000], [3200, 3400]], 'Split a project into milestone payments.', 'Front-load the deposit, keep the final slice real — every stage funds the next.'),
  tf('Polite reminders often collect faster than angry threats.', true, 'Prefer calm collections.', 'Anger makes clients defensive; a clear reminder makes paying easy.'),
  mp('Match each collection tool to its moment.', [
    ['Invoice', 'Sent at delivery or milestone'],
    ['Due date', 'Written on the invoice'],
    ['Reminder', 'Sent on and after due day'],
    ['Receipt', 'Sent the moment payment lands'],
  ], 'Place collection tools in order.', 'Invoice opens, due date schedules, reminders nudge, receipts close.'),
]);

// ------------------------------------------------- new unit m4 (l15..l18) --
newLesson({
  id: 'fl-l15-finding-more-clients', moduleId: 'm4',
  title: 'Finding More Clients',
  subtitle: 'Referrals, repeats, and quiet presence',
  body: 'The fastest client you will ever win is the one a happy client sends you. Referrals cost nothing and come pre-trusted — which is why the best time to ask is right after delivering great work: "Salamat! If you know anyone who needs this, my portfolio link is here." The second-fastest is the repeat client: offer a monthly or standing package while the project high is still fresh. Between projects, keep a quiet presence: one helpful post in your niche, one updated case study with results. Kai asks two past clients for referrals every month and posts before/after shots with permission; slow months became rare because his pipeline never fully empties.',
  cards: [
    { text: 'Ask for referrals right after delivering great work — the yes is warmest then.', icon: 'people', visual: { kind: 'steps', steps: [{ label: 'Deliver great work' }, { label: 'Ask for referral' }, { label: 'Offer repeat package' }, { label: 'Post the case' }] } },
    { text: 'Offer repeat clients a standing package before they drift away.', icon: 'star' },
    { text: 'Keep a quiet presence: one helpful niche post, one updated case study.', icon: 'megaphone' },
    { text: 'Begging and spamming repel the clients that helpful content attracts.', icon: 'thumbs-up' },
  ],
  objectives: ['Turn delivered work into referrals and repeats', 'Keep a simple client-attracting presence'],
}, [
  mc('What is the most reliable source of new freelance clients?', [
    'Referrals from happy past clients',
    'Random DMs to strangers',
    'Bought followers and likes',
    'Waiting silently and hoping',
  ], 0, 'Rank client sources by reliability.', 'Referrals arrive pre-trusted; strangers and bots must be convinced from zero.'),
  mp('Match each client-source term to its meaning.', [
    ['Referral', 'A client sent by a happy client'],
    ['Repeat client', 'Comes back with new work'],
    ['Cold outreach', 'A first message to a stranger'],
    ['Presence', 'Where clients can find you'],
  ], 'Connect client-acquisition terms.', 'Referrals and repeats are warm; cold outreach and presence are the cold layer that feeds them.'),
  mc('When is the best moment to ask for a referral?', [
    'Right after delivering great work',
    'During a disagreement about payment',
    'Never, asking is shameful',
    'Before you have done any work',
  ], 0, 'Time the referral ask correctly.', 'Satisfaction is highest at delivery — that is when "know anyone who needs this?" lands.'),
  tf('A niche post showing your process and results can attract the right clients.', true, 'Value quiet content marketing.', 'Clients stalk profiles before hiring; helpful posts do the convincing while you sleep.'),
  mc('Your milk-tea design client loved the menu. What do you offer next?', [
    'A monthly poster plus promo-post package',
    'Nothing, wait silently for them to return',
    'A demand for double payment',
    'Disappear for a full year',
  ], 0, 'Convert finished projects into repeats.', 'A standing package catches the next need before they shop around.'),
  pf('🤝', 'A happy client sends a friend', 'mint', ['Referral', 'Rebellion', 'Rehearsal', 'Rejection'], 0, 'Recognize a referral.', 'The handshake is the warm introduction — the cheapest, fastest client you will get.'),
  wb('Happy clients are your best ___ engine.', ['referral', 'reward', 'rumor', 'recipe'], 0, 'Recall the referral engine.', 'Referred clients close faster, pay fairer, and complain less.'),
  sc('You just finished a brand kit the client loves. Which message turns it into more work?', [
    'Thank you! If you know anyone who needs this, here is my portfolio link',
    'Silence forever, let them find me',
    'Spam their friends list with your rates',
    'Complain that the pay was too low',
  ], 0, 'Write the referral-ask message.', 'Gratitude plus one soft ask plus an easy link — that is the whole technique.'),
  sb('Sort each behavior: attracts clients or repels them?', ['Attracts clients', 'Repels clients'], [
    ['A case post with real results', 0],
    ['Begging in comment sections', 1],
    ['Helpful tips in your niche', 0],
    ['Arguing with strangers online', 1],
    ['A working portfolio link in bio', 0],
  ], 'Audit your client-facing presence.', 'Useful and finished attracts; desperate and hostile repels.'),
  os('Order the turn-one-client-into-three loop.', ['Deliver excellent work', 'Ask for a referral', 'Offer a repeat package', 'Post the case with permission'], 'Sequence client multiplication.', 'Deliver, ask, package, publish — every project seeds the next two.'),
  cr('Client', 'Galing mo! Saan ba ako pwedeng mag-refer sa iyo?', 'Reply to the referral offer.', [
    'Salamat! Here is my portfolio link — design work for milk-tea shops',
    'Anywhere, whatever, thanks',
    'Do not bother referring me',
  ], 0, 'Make referring you effortless.', 'A ready link with a clear niche makes the referral one tap away.'),
  sw('Client repellent', 'Client magnet', 'Swipe each behavior: repellent or magnet?', [
    ['Asks happy clients for referrals', true],
    ['Spams every group chat', false],
    ['Posts helpful niche tips', true],
    ['Argues in comment sections', false],
    ['Keeps a case-study post updated', true],
    ['Portfolio link is broken', false],
  ], 'Train magnetic presence.', 'Magnets are helpful, finished, and reachable; repellents are loud, broken, and hostile.'),
  si('Kai reviews his growth week. Tap the move that will cost him clients.', [
    ['Asked two past clients for referrals', false],
    ['Posted a before/after case', false],
    ['Offered "anything for cheap, please hire"', true],
    ['Followed up politely on a proposal', false],
  ], 'Spot the desperate positioning.', 'Cheap-and-anything invites the worst clients and repels the good ones.'),
  tf('Posting your process and results helps clients trust you before the first message.', true, 'Value proof-first presence.', 'Trust built in advance shortens every future sales conversation.'),
  mp('Match each presence tool to what it does.', [
    ['Case post', 'The story of a solved problem'],
    ['Referral ask', 'A simple request after good work'],
    ['Repeat package', 'A standing offer for past clients'],
    ['Warm outreach', 'A message to people who know you'],
  ], 'Review the client-growth toolkit.', 'Cases convince, asks multiply, packages retain, warm outreach revives.'),
  sc('It is a slow month with no client inquiries. What are the best two hours to spend today?', [
    'Message five past clients with a helpful check-in and offer',
    'Redesign your logo for the tenth time',
    'Post memes all afternoon',
    'Complain publicly about slow months',
  ], 0, 'Spend slow days on warm outreach.', 'Past clients already trust you — a check-in revives pipelines fastest.'),
]);

newLesson({
  id: 'fl-l16-raising-your-rates', moduleId: 'm4',
  title: 'Raising Your Rates',
  subtitle: 'Charge for value, with evidence',
  body: 'If your calendar is full and clients keep asking, the market is telling you something: your price is too low. The signals are simple — fully booked weeks, a waitlist, consistent five-star feedback, and skills that grew since your last price. Raising rates is a process, not a mood: collect proof of results, set the new rate, announce it with a start date, and give current clients a bridge month at the old rate. Never double prices overnight with zero notice. When a client says the new rate is too high, show the value and offer a smaller package — never panic-halve. Mia raised ₱500 to ₱700 per post after three booked months; two clients left, four better ones arrived.',
  cards: [
    { text: 'Fully booked with a waitlist is the market saying: raise your rate.', icon: 'trending-up', visual: { kind: 'compare', beforeLabel: 'Old rate', afterLabel: 'New rate', beforeNote: 'Booked three weeks', afterNote: 'Fewer, better clients' } },
    { text: 'Announce with a start date and a bridge month for current clients.', icon: 'calendar' },
    { text: 'When pushed back, show value and offer a smaller package — never panic.', icon: 'scale' },
    { text: 'Being cheapest attracts the hardest clients; being worth it attracts the best.', icon: 'ribbon' },
  ],
  objectives: ['Recognize when and how to raise rates', 'Communicate rate changes without fear'],
}, [
  mc('Which signal says it is time to raise your rates?', [
    'Fully booked for weeks with clients still asking',
    'Zero clients and zero samples',
    'Feeling bored on a Tuesday',
    'A dream told you last night',
  ], 0, 'Read the market signals for pricing.', 'Demand you cannot serve is unpriced value waiting for a higher rate.'),
  mp('Match each rate term to its meaning.', [
    ['Rate', 'Your price for the work'],
    ['Value', 'The result the client gets'],
    ['Increase notice', 'A message about new pricing'],
    ['Bridge month', 'Old rate kept for current clients'],
  ], 'Connect rate-change vocabulary.', 'Rates state, value justifies, notices announce, bridge months keep goodwill.'),
  mc('How do you announce a rate increase to current clients?', [
    'Explain the change, give a start date, offer the old rate for one month',
    'Double prices silently on the next invoice',
    'Apologize forever and never raise',
    'Complain that clients are too cheap',
  ], 0, 'Communicate a rate increase properly.', 'Notice plus date plus bridge month respects clients while fixing your price.'),
  tf('Raising rates may lose some clients but frees time for better ones.', true, 'Accept the trade of a rate increase.', 'Fewer clients at higher rates often means the same income with better work.'),
  mc('A client says your new rate is too high. What is the best response?', [
    'Show the value and results, then offer a smaller package',
    'Instantly halve the rate in panic',
    'Insult their budget',
    'Work free to prove your worth',
  ], 0, 'Handle rate pushback with value.', 'Value plus a scoped-down package gives the client a real choice without a discount spiral.'),
  pf('💰', 'The rate that matches your results', 'coral', ['Rate increase', 'Rate decay', 'Rate confusion', 'Rate lottery'], 0, 'Recognize a rate increase.', 'The peso sign with an upward story: prices that follow proven value.'),
  wb('Charge for the ___ your work creates, not just hours.', ['value', 'voltage', 'vanilla', 'voyage'], 0, 'Recall value-based pricing.', 'Clients buy outcomes — the sold thumbnail, the booked events — not your clock.'),
  sc('You are booked three weeks ahead at ₱500 per post.', 'What is the data-backed move?', [
    'Raise to ₱700 for new clients next month',
    'Drop to ₱300 out of kindness',
    'Take ten more clients anyway',
    'Quit freelancing while ahead',
  ], 0, 'Act on demand signals.', 'Excess demand at a price means the price is wrong — raise it and let data decide.'),
  sb('Sort each situation: raise-ready, or not yet?', ['Raise-ready', 'Not yet'], [
    ['A waitlist of interested clients', 0],
    ['No portfolio and no reviews', 1],
    ['Consistent five-star feedback', 0],
    ['Missed your last two deadlines', 1],
    ['New skills with fresh samples', 0],
  ], 'Judge readiness for a rate increase.', 'Demand and proof make raises safe; broken delivery makes them risky.'),
  os('Order the confident rate-raise process.', ['Collect proof of your results', 'Set the new rate', 'Announce it with a start date', 'Offer old clients a bridge month'], 'Sequence a rate increase.', 'Proof first, price second, notice third, bridge last — calm at every step.'),
  cr('Client', 'Bakit tumaas? Dati ₱500 lang ah.', 'Answer the rate question with value.', [
    'New rates start with my improved process — here is what is included now',
    'Sorry sorry, I will charge the old price forever',
    'Because I feel like it, that is why',
  ], 0, 'Justify a rate with what changed.', 'New price pairs with new value: process, speed, or results the client receives.'),
  sw('Underpricing', 'Right pricing', 'Swipe each habit: underpricing or right?', [
    ['Reviews rates every six months', true],
    ['2019 prices forever', false],
    ['Explains value to clients', true],
    ['Apologizes for existing', false],
    ['Offers a smaller package instead', true],
    ['Panics and halves rates', false],
  ], 'Reinforce confident pricing.', 'Right pricers review, explain, and re-scope; underpricers apologize and shrink.'),
  si('Mia plans her rate increase. Tap the move that will burn goodwill.', [
    ['Booked out three weeks', false],
    ['New rate announced for next month', false],
    ['Doubles all prices tonight with zero notice', true],
    ['Bridge month offered to regulars', false],
  ], 'Spot the rate-change mistake.', 'Overnight doublings feel like ambushes; dated notices feel like business.'),
  tf('Competing only on being the cheapest attracts the hardest clients.', true, 'Reject the race to the bottom.', 'Price shoppers haggle hardest, pay worst, and leave fastest — value buyers do the opposite.'),
  mp('Match each pricing model to its fit.', [
    ['Hourly rate', 'Open-ended, time-based work'],
    ['Package rate', 'A defined, repeated output'],
    ['Value proof', 'Results and testimonials shown'],
    ['Bridge offer', 'A temporary old-rate period'],
  ], 'Review pricing structures.', 'Hours fit unclear work, packages fit repeats, proof justifies, bridges soften.'),
  sc('A big client offers steady work at 40% below your new rate.', 'What is the professional counter?', [
    'Counter with a scoped-down package at a fair rate',
    'Accept and resent it forever',
    'Refuse with insults',
    'Accept and secretly do bad work',
  ], 0, 'Counter low offers with re-scoping.', 'Shrink the package to match the budget — the rate stays fair, the choice stays theirs.'),
]);

newLesson({
  id: 'fl-l17-difficult-clients-and-boundaries', moduleId: 'm4',
  title: 'Handling Difficult Clients',
  subtitle: 'Kind boundaries, written early',
  body: 'Difficult clients rarely arrive shouting; they arrive agreeing to everything and then adding "one tiny thing" every day. The defense is set early: scope in writing, revision rounds counted, reply hours stated, deposits taken. When extras pile up, log each ask and quote the batch as a new round — kindly, in one message. Real red flags are worth respecting too: refusing any written terms, insulting you then asking for free work, or big projects with no deposit and a payment "promise". State limits like Rhea does: "I reply 9 a.m.–6 p.m.; urgent = call." And when a project turns toxic, end it respectfully — a clean exit costs less than months of unpaid resentment.',
  cards: [
    { text: 'Set boundaries early and kindly: reply hours, revision counts, deposit rules.', icon: 'shield-checkmark', visual: { kind: 'steps', steps: [{ label: 'Name the issue' }, { label: 'State your limit' }, { label: 'Offer alternative' }, { label: 'Confirm in writing' }] } },
    { text: 'Log every "tiny" extra, then quote the batch as a new round.', icon: 'clipboard' },
    { text: 'Red flags: no written terms, insults plus free-work asks, big job, no deposit.', icon: 'alert-circle' },
    { text: 'Ending a toxic project respectfully beats months of unpaid resentment.', icon: 'scale' },
  ],
  objectives: ['Set and keep professional boundaries', 'Recognize red flags and exit respectfully'],
}, [
  mc('Why does a client keep adding "small" extras every day?', [
    'The scope was never locked with written limits',
    'Clients are simply evil creatures',
    'The phase of the moon',
    'Your work is too good to stop',
  ], 0, 'Diagnose scope creep at the source.', 'Extras keep coming when nothing written says where the price ends.'),
  mp('Match each boundary term to its meaning.', [
    ['Scope creep', 'Extras beyond the agreement'],
    ['Boundary', 'A limit stated kindly'],
    ['Red flag', 'An early warning sign'],
    ['Exit clause', 'How the project can end'],
  ], 'Connect boundary vocabulary.', 'Creep drains, boundaries stop, red flags warn, exits protect.'),
  mc('A client messages at 1 a.m. demanding instant replies every day. What is a healthy boundary?', [
    'State reply hours: 9 a.m.–6 p.m., urgent = call',
    'Reply instantly forever to keep peace',
    'Never reply again at all',
    'Argue with them at 1 a.m.',
  ], 0, 'Set a sustainable reply boundary.', 'Stated hours protect your sleep and set client expectations at once.'),
  tf('Ending a project respectfully is better than months of toxic free work.', true, 'Value clean professional exits.', 'A polite exit preserves your energy, reputation, and calendar.'),
  mc('A client refuses payment for delivered work. What is the order of moves?', [
    'Reminder, formal notice, stop new work, then mediation or small claims',
    'Threaten their family immediately',
    'Forget it instantly to keep peace',
    'Work more for free as a strategy',
  ], 0, 'Sequence nonpayment responses.', 'Escalate in writing, step by step — never skip to rage or surrender.'),
  pf('🚩', 'The warning sign before the trouble', 'coral', ['Red flag', 'Green light', 'Gold medal', 'Blue moon'], 0, 'Recognize client red flags.', 'Red flags are cheap to respect now and expensive to ignore later.'),
  wb('State boundaries ___ and early, not angrily and late.', ['kindly', 'quietly', 'quickly', 'madly'], 0, 'Recall how boundaries land best.', 'Kind and early sets expectations; angry and late reads as an ambush.'),
  sc('Round 2 is done, but the client adds "one tiny thing" every single day.', 'What is the professional response?', [
    'Log each ask and quote the batch as a new round',
    'Accept all of them forever silently',
    'Explode in the chat',
    'Deliver garbage as revenge',
  ], 0, 'Convert creep into quoted rounds.', 'Logged and batched extras become a fair new round instead of free labor.'),
  sb('Sort each client behavior: red flag or normal request?', ['Red flag', 'Normal request'], [
    ['Insults you, then asks for free work', 0],
    ['Wants one revision round', 1],
    ['Refuses any written scope', 0],
    ['Asks for a Tuesday deadline', 1],
    ['Big project, no deposit, payment "promise"', 0],
  ], 'Screen clients for red flags.', 'Insults, no terms, and no deposits warn; normal asks do not.'),
  os('Order the clean boundary-setting message.', ['Name the issue factually', 'State your limit and hours', 'Offer the fair alternative', 'Confirm it in writing'], 'Sequence a boundary message.', 'Facts, limit, alternative, written confirmation — no anger needed at any step.'),
  cr('Client', 'Grabe ka naman, konting edit lang naman ito diba? Diba?!', 'Hold the boundary kindly.', [
    'Round 3 edits are ₱400 per batch — I can start once you confirm',
    'Fine, free edits forever',
    'You are the worst client alive',
  ], 0, 'Price the pressure politely.', 'A fixed price for the batch answers pressure with process, not emotion.'),
  sw('Boundary blur', 'Boundary firm', 'Swipe each habit: blur or firm?', [
    ['Reply hours stated up front', true],
    ['24/7 instant replies promised', false],
    ['Extras quoted as new rounds', true],
    ['Free "tiny" favors forever', false],
    ['Respectful project exit', true],
    ['Silent treatment for weeks', false],
  ], 'Audit boundary habits.', 'Firm boundaries are stated, priced, and confirmed; blurs are silent and infinite.'),
  si('Rhea reviews her client log. Tap what she did right and one slip.', [
    ['Scope signed with two rounds', false],
    ['Client added nine "small" asks for free', true],
    ['Sent a kind boundary message', false],
    ['Quoted the batch as round 3', false],
  ], 'Spot the boundary that slipped.', 'Nine free extras mean the written rounds were not enforced early.'),
  tf('Difficult clients are pure bad luck; there is nothing you can do.', false, 'Reject the luck theory.', 'Deposits, written terms, and early boundaries screen and defuse most difficult clients.'),
  mp('Match each defense to what it prevents.', [
    ['Scope in writing', 'Endless extras'],
    ['Deposit', 'Non-serious clients'],
    ['Written terms', 'Memory disputes'],
    ['Walk-away', 'Months of resentment'],
  ], 'Review the client-defense kit.', 'Writing prevents drift, deposits filter, terms settle arguments, exits protect you.'),
  sc('After a rough patch, which client is actually worth keeping?', [
    'Pays fairly, accepts boundaries, gives clear feedback',
    'Pays late, insults, adds extras',
    'Demands 24/7 instant replies',
    'Refuses all written terms',
  ], 0, 'Choose which relationships deserve repair.', 'Fair pay plus respected boundaries plus clear feedback is a client worth the conversation.'),
]);

newLesson({
  id: 'fl-l18-planning-your-freelance-future', moduleId: 'm4',
  title: 'Planning Your Freelance Future',
  subtitle: 'Goals, runway, and the full-time leap',
  body: 'Freelancing becomes a career when you plan it like one. Start with an income goal and a client mix: Niko targets ₱40,000 a month spread across four steady clients, so losing one hurts instead of zeroing him out. Track your numbers monthly — income, expenses, profit — and invest in one skill each quarter that raises what you can charge. Before going full-time, build a runway: savings covering three months of expenses, plus six months of income history that matches or beats a salary. Then set a switch date, not a vibe. Freelance growth is a series of small planned steps: one client, one skill, one review at a time — never one lucky break.',
  cards: [
    { text: 'Set an income goal and a client mix — no single client above 50%.', icon: 'pie-chart', visual: { kind: 'board', groups: [{ label: 'Steady clients', items: ['Four repeats', 'Monthly packages'] }, { label: 'Growth layer', items: ['New niche offers', 'Referral flow'] }, { label: 'Safety layer', items: ['3-month runway', 'Monthly review'] }] } },
    { text: 'Learn one paid skill per quarter — skills are how rates climb.', icon: 'school' },
    { text: 'Build a three-month runway before leaving any stable income.', icon: 'wallet' },
    { text: 'Review numbers monthly and set the switch date on evidence.', icon: 'calendar' },
  ],
  objectives: ['Plan income goals with a diversified client mix', 'Prepare savings and evidence before going full-time'],
}, [
  mc('Why avoid having one client provide 100% of your income?', [
    'One lost contract should not zero your income',
    'More clients always means more chaos',
    'One client is against the law',
    'There is no reason at all',
  ], 0, 'Explain income diversification.', 'A single client is a single point of failure — the mix turns layoffs into dips.'),
  mp('Match each career term to its meaning.', [
    ['Income goal', 'A monthly target to plan around'],
    ['Client mix', 'Several steady income sources'],
    ['Skill upgrade', 'Learning that raises your rates'],
    ['Runway', 'Savings covering slow months'],
  ], 'Connect career-planning vocabulary.', 'Goals aim the mix, skills raise rates, runway buys the time to grow safely.'),
  mc('Which freelance goal is written like a professional\'s?', [
    'Reach ₱40,000 a month with four steady clients by December',
    'Be internet famous eventually',
    'Grow vibes by 200%',
    'Maybe raise rates sometime',
  ], 0, 'Write career goals properly.', 'Amount, structure, and date — a goal you can actually steer toward monthly.'),
  tf('A three-month savings runway makes going full-time freelance safer.', true, 'Value the runway before leaping.', 'Runway converts a scary leap into a planned step with months of margin.'),
  mc('Which combination says you are ready for full-time freelancing?', [
    'Income matched a salary for six months, with runway saved',
    'One good week',
    'Everyone in the barkada said so',
    'You simply hate Mondays',
  ], 0, 'Read readiness signals honestly.', 'Sustained income plus savings is evidence; vibes and one good week are not.'),
  pf('🗺️', 'The plan for where your career goes', 'sky', ['Career plan', 'School map', 'Treasure hunt', 'Bus route'], 0, 'Recognize a career plan.', 'The map is the plan: goals, mix, skills, runway — drawn before the leap.'),
  wb('Save a ___ of months before going full-time.', ['runway', 'rainbow', 'robot', 'rocket'], 0, 'Recall the runway rule.', 'Three months of expenses saved is the minimum safe runway.'),
  sc('One client is 90% of your income and just hinted at cutting your hours.', 'What is the first move?', [
    'Start client outreach now and rebuild the mix',
    'Panic and quit freelancing',
    'Hope harder and change nothing',
    'Raise your rate five times on them',
  ], 0, 'Respond to concentration risk.', 'Rebuild the mix immediately — outreach started today pays out in weeks, not months.'),
  sb('Sort each move: grows your career or stalls it?', ['Grows career', 'Stalls career'], [
    ['Learning a paid skill this quarter', 0],
    ['Binging series every night', 1],
    ['Saving a three-month runway', 0],
    ['One client, forever, unexamined', 1],
    ['Reviewing numbers monthly', 0],
  ], 'Audit career habits.', 'Skills, savings, and reviews compound; comfort habits stall careers quietly.'),
  os('Order the leap to full-time freelancing.', ['Track six months of income', 'Build a three-month runway', 'Test one more steady client', 'Set the switch date'], 'Sequence the full-time switch.', 'Evidence, savings, a fifth client for margin, then a dated switch.'),
  cr('Tita', 'Freelance na buo? Walang benefits at seguro yan! Sigurado ka ba?', 'Answer the family concern with your plan.', [
    'Runway saved, four steady clients, health plan budgeted — I checked the numbers',
    'Wala, vibes ko lang talaga',
    'I have not thought about any of that',
  ], 0, 'Answer worry with evidence.', 'Family objections soften when the plan has numbers behind it.'),
  sw('Fragile freelance', 'Sturdy freelance', 'Swipe each habit: fragile or sturdy?', [
    ['Four income sources', true],
    ['One client at 100%', false],
    ['Monthly number review', true],
    ['No savings at all', false],
    ['Skills upgraded yearly', true],
    ['Rates frozen since signup', false],
  ], 'Audit career sturdiness.', 'Sturdy careers diversify, review, and upgrade; fragile ones concentrate and freeze.'),
  si('Niko reviews his leap plan. Tap the line that will hurt him.', [
    ['Six months of income tracked', false],
    ['₱60,000 runway saved', false],
    ['Quits school Monday on one lucky week', true],
    ['Second steady client signed', false],
  ], 'Spot the evidence-free leap.', 'One lucky week is weather, not climate — full-time switches need months of data.'),
  tf('Freelance growth is a series of small planned steps, not one lucky break.', true, 'Set the growth philosophy.', 'Steady systems — reviews, skills, referrals — compound; luck does not schedule itself.'),
  mp('Match each career asset to what it provides.', [
    ['Income goal', 'Your monthly money target'],
    ['Runway', 'Savings that buy time'],
    ['Steady client', 'A repeating income source'],
    ['Skill upgrade', 'A higher price you can charge'],
  ], 'Review the career asset list.', 'Goals direct, runway protects, clients pay, skills appreciate.'),
  xm('Mini challenge: write your six-month freelance plan — income goal with a number, your client mix, one skill to learn, and your switch rule.', 'Income goal: \nClient mix: \nSkill to learn: \nSwitch rule: \n', [
    ['Income goal includes a number', '^Income goal:.*\\d'],
    ['Client mix is filled in', '^Client mix:\\s*\\S+'],
    ['Skill to learn is filled in', '^Skill to learn:\\s*\\S+'],
    ['Switch rule is filled in', '^Switch rule:\\s*\\S+'],
  ], 'Income goal: ₱40,000 per month by December.\nClient mix: four steady clients, none above 50% of income.\nSkill to learn: motion graphics (one course + two portfolio pieces).\nSwitch rule: go full-time only after six months at goal level and a three-month runway saved.', 'Write a dated, evidence-based freelance plan.', 'Real plans carry a number, a mix, a skill, and a rule for the leap.'),
]);

// ---------------------------------------------------------------- finalize --
course.modules.push(
  {
    id: 'm3',
    title: 'Working Like a Pro',
    description: 'Protect your work and your time like a professional: write simple agreements, manage deadlines with buffers, keep clean money records with a tax slice, and collect payments through deposits and milestones.',
    accent: 'mint',
    lessons: ['fl-l11-contracts-and-agreements', 'fl-l12-time-and-deadlines', 'fl-l13-money-records-and-tax', 'fl-l14-getting-paid-safely'],
    objectives: ['Start projects with written scope and deposits', 'Plan time realistically and protect deadlines', 'Track income and collect payments with confidence'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-freelancing', count: 10 }] },
  },
  {
    id: 'm4',
    title: 'Growing Your Freelance Career',
    description: 'Turn one-off gigs into a career: win clients through referrals and repeats, raise your rates with evidence, handle difficult clients with kind boundaries, and plan your future with goals, runway, and a switch date.',
    accent: 'blue',
    lessons: ['fl-l15-finding-more-clients', 'fl-l16-raising-your-rates', 'fl-l17-difficult-clients-and-boundaries', 'fl-l18-planning-your-freelance-future'],
    objectives: ['Win repeat and referred clients consistently', 'Price your work with confidence and evidence', 'Handle boundaries and plan long-term growth'],
    exam: { questionCount: 10, durationMinutes: 10, passScore: 70, passBonusXp: 40, blueprint: [{ topicId: 't-freelancing', count: 10 }] },
  },
);

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n', 'utf8');

// ------------------------------------------------------------- summary log --
console.log('PATCHED', courseId);
course.modules.forEach((m) => console.log(m.id, m.title, '->', m.lessons.length, 'lessons'));
course.lessons.forEach((l) => {
  const types = {};
  l.questions.forEach((q) => { types[q.type] = (types[q.type] || 0) + 1; });
  console.log(l.id, l.questions.length + 'q', JSON.stringify(types));
});
console.log('total questions:', course.lessons.reduce((s, l) => s + l.questions.length, 0));
