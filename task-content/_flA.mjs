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
  return l;
};

// ------------------------------------------ appends to the 10 existing lessons --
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
