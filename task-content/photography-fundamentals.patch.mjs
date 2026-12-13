#!/usr/bin/env node
/**
 * photography-fundamentals.patch.mjs
 * Expands data/courses/photography-fundamentals.json:
 *  - Appends 10 interactive questions to each of the 8 existing lessons (ids i3..i12,
 *    since i1/i2 already exist; existing questions untouched).
 *  - Adds units m3 (Mastering Light) and m4 (Photo Projects) with 4 new lessons each
 *    (ph-l09..ph-l16, 15 questions each: q1..q5 + i1..i10).
 *  - Writes task-content/photography-fundamentals-report.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = '/home/z/Kodumi/data/courses/photography-fundamentals.json';
const REPORT = '/home/z/Kodumi/task-content/photography-fundamentals-report.json';
const course = JSON.parse(readFileSync(FILE, 'utf8'));
const CID = course.id;
const TOPIC = 't-photography';

/* ------------------------------ builders ------------------------------ */
const base = (lessonId, moduleId, localId, o) => ({
  id: `${lessonId}-${localId}`,
  courseId: CID,
  moduleId,
  lessonId,
  topicId: TOPIC,
  learningObjective: o.obj,
  type: o.type,
  difficulty: o.diff,
  prompt: o.prompt,
  explanation: o.expl,
  xp: o.xp,
});

const mc = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, texts, correctIdx) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'multiple_choice', diff, prompt, expl, xp });
  q.answers = texts.map((text, k) => ({ id: `${q.id}-a${k}`, text }));
  q.correctAnswerId = q.answers[correctIdx].id;
  return q;
};

const tf = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, correct) =>
  Object.assign(base(lessonId, moduleId, localId, { obj, type: 'true_false', diff, prompt, expl, xp }), { correctAnswer: correct });

const wb = (lessonId, moduleId, localId, obj, diff, sentence, bankTexts, correctIdx, expl, xp) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'word_bank', diff, prompt: 'Complete the sentence with the word that fits.', expl, xp });
  q.sentence = sentence;
  q.bank = bankTexts.map((text, k) => ({ id: `${q.id}-w${k}`, text }));
  q.correctWordIds = [q.bank[correctIdx].id];
  return q;
};

const pf = (lessonId, moduleId, localId, obj, diff, emoji, caption, scene, texts, correctIdx, xp = 10) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'picture_flashcard', diff, prompt: 'Which term matches the picture?', expl: 'Match the picture to the term it shows. Saying the term out loud helps it stick.', xp });
  q.emoji = emoji;
  if (caption) q.caption = caption;
  q.scene = scene;
  q.answers = texts.map((text, k) => ({ id: `${q.id}-a${k}`, text }));
  q.correctAnswerId = q.answers[correctIdx].id;
  return q;
};

const mp = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, pairs) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'match_pairs', diff, prompt, expl, xp });
  q.left = pairs.map(([text], k) => ({ id: `${q.id}-l${k}`, text }));
  // show right cards in reverse order so matches are not aligned
  q.right = pairs.map(([, text], k) => ({ id: `${q.id}-r${k}`, text })).reverse();
  q.correctPairs = pairs.map((_, k) => ({ leftId: `${q.id}-l${k}`, rightId: `${q.id}-r${k}` }));
  return q;
};

const sb = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, bucketLabels, items) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'sort_buckets', diff, prompt, expl, xp });
  q.buckets = bucketLabels.map((label, k) => ({ id: `${q.id}-b${k}`, label }));
  q.items = items.map(([text, b], k) => ({ id: `${q.id}-it${k}`, text, bucketId: q.buckets[b].id }));
  return q;
};

const os = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, stepTexts) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'order_steps', diff, prompt, expl, xp });
  const n = stepTexts.length;
  q.steps = stepTexts.map((text, k) => ({ id: `${q.id}-s${k}`, text }));
  // display rotated by one so the first shown card is not the first step
  q.steps = stepTexts.map((_, k) => ({ id: `${q.id}-s${(k + 1) % n}`, text: stepTexts[(k + 1) % n] }));
  q.correctOrder = stepTexts.map((_, k) => `${q.id}-s${k}`);
  return q;
};

const sc = (lessonId, moduleId, localId, obj, diff, scenario, prompt, expl, xp, texts, correctIdx, consTexts) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'scenario_choice', diff, prompt, expl, xp });
  q.scenario = scenario;
  q.answers = texts.map((text, k) => ({ id: `${q.id}-a${k}`, text }));
  q.correctAnswerId = q.answers[correctIdx].id;
  q.consequences = {};
  q.answers.forEach((a, k) => {
    q.consequences[a.id] = k === correctIdx
      ? `Right call. ${consTexts[k]}`
      : `Not this one. ${consTexts[k]}`;
  });
  return q;
};

const sw = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, leftLabel, rightLabel, cards) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'swipe_cards', diff, prompt, expl, xp });
  q.leftLabel = leftLabel;
  q.rightLabel = rightLabel;
  q.cards = cards.map(([text, correct], k) => ({ id: `${q.id}-c${k}`, text, correct }));
  return q;
};

const cr = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, messages, optionTexts, correctIdx, consTexts) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'chat_reply', diff, prompt, expl, xp });
  q.messages = messages.map(([from, text]) => ({ from, text }));
  q.options = optionTexts.map((text, k) => ({ id: `${q.id}-o${k}`, text }));
  q.correctAnswerId = q.options[correctIdx].id;
  q.consequences = {};
  q.options.forEach((a, k) => {
    q.consequences[a.id] = k === correctIdx
      ? `Perfect reply. ${consTexts[k]}`
      : `That reply would confuse them. ${consTexts[k]}`;
  });
  return q;
};

const si = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, chunks) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'spot_the_issue', diff, prompt, expl, xp });
  q.chunks = chunks.map(([text, isIssue], k) => ({ id: `${q.id}-ch${k}`, text, isIssue }));
  return q;
};

const vc = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, opts, correctIdx) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'visual_compare', diff, prompt, expl, xp });
  q.options = opts.map((o, k) => ({ id: `${q.id}-o${k}`, label: o.label, spec: o.spec }));
  q.correctAnswerId = q.options[correctIdx].id;
  return q;
};

const ab = (lessonId, moduleId, localId, obj, diff, prompt, expl, xp, total, tolerance, cats, target) => {
  const q = base(lessonId, moduleId, localId, { obj, type: 'allocate_budget', diff, prompt, expl, xp });
  q.currencyLabel = '₱';
  q.total = total;
  q.tolerance = tolerance;
  q.categories = cats;
  q.target = target;
  return q;
};

/* --------------- append 10 interactive questions per existing lesson --------------- */
const appends = {
  'ph-l01-how-photography-works': (L, M) => [
    pf(L, M, 'i3', 'Connect window light to a food photo.', 1, '💡', 'window light on pancit', 'yellow', ['Lighting', 'Zoom', 'Timer', 'Filters'], 0),
    wb(L, M, 'i4', 'Trace the light path inside a camera.', 1, 'Light travels through the ___ before landing on the sensor.', ['lens', 'battery', 'charger', 'speaker'], 0, 'The lens gathers and focuses incoming light so the sensor can record a clean image.', 10),
    tf(L, M, 'i5', 'Confirm that photos record reflected light.', 1, 'A photo records the light that bounced off your subject.', 'Light leaves the source, bounces off the scene, passes the lens and lands on the sensor. That bounce is what you captured.', 10, true),
    sc(L, M, 'i6', 'Diagnose grainy photos in dim stores.', 2,
      'Jomar photographs canned goods inside a dim sari-sari store. The photos come out dark and grainy.',
      'What is the most likely cause?',
      'A dim scene gives the sensor little light, so it amplifies the signal, which shows up as grain, and slows the shot, which adds blur.',
      12, ['The sensor received very little light', 'The store had too many products', 'The phone battery was fully charged', 'The cans were arranged too neatly'], 0,
      ['Little light forces the sensor to amplify a weak signal — that amplification is the grain you see.', 'Shelf crowding changes composition, not grain. The dark grainy look is a light problem.', 'A full battery keeps the phone running well; it cannot brighten a dim scene.', 'Neat cans affect the picture order on screen, never the darkness or grain.']),
    mp(L, M, 'i7', 'Match camera parts to their jobs.', 1, 'Match each camera part to the job it does.', 'Light is the raw material, the lens focuses it, and the sensor records it. Every camera, phone included, runs this same pipeline.',
      12, [['light', 'the raw material of every photo'], ['lens', 'focuses incoming light'], ['sensor', 'records the image']]),
    sw(L, M, 'i8', 'Separate photo myths from photo truths.', 2, 'Swipe each claim to the correct pile.', 'Photography is light plus decisions. Gear helps, but the sensor, the light and the photographer do the real work.',
      12, 'Photo myth', 'Photo truth', [
        ['A better camera automatically makes better photos', false],
        ['Phone cameras contain real image sensors', true],
        ['Every photo is made of recorded light', true],
        ['Pinch-zooming adds more light to the scene', false],
        ['Dim rooms make dark, grainy photos', true],
        ['Editing can replace good light at the shoot', false],
      ]),
    si(L, M, 'i9', 'Spot planning steps that hurt photos.', 2, 'Tap every step in this shooting plan that will hurt the photos.', 'Light behind the phone and dark corners both starve the sensor. Light from a window onto the subject feeds it.',
      12, [
        ['Wipe the phone lens with a soft cloth', false],
        ['Shoot the adobo with the ceiling light behind the phone', true],
        ['Stand so window light falls across the bowl', false],
        ['Tap the bowl on screen before shooting', false],
        ['Shoot in the darkest corner for a moody look', true],
      ]),
    sb(L, M, 'i10', 'Separate the lens job from the sensor job.', 1, 'Sort each job by the part that does it.', 'The lens bends and focuses light; the sensor behind it turns that light into the photo.',
      12, ['Job of the lens', 'Job of the sensor'], [
        ['Bends incoming light rays', 0],
        ['Turns light into the image', 1],
        ['Focuses the subject sharply', 0],
        ['Records brightness and color', 1],
        ['Sits in front of the sensor', 0],
        ['Sits behind the lens', 1],
      ]),
    pf(L, M, 'i11', 'Recognize the everyday capture tool.', 1, '📸', 'point, tap, capture', 'mint', ['Camera', 'Tripod', 'Printer', 'Powerbank'], 0),
    cr(L, M, 'i12', 'Explain dim-scene results to a friend.', 2, 'How should you reply to Kuya Raffy?', 'Dark shots mean the sensor got too little light. Move the subject toward a window or lamp and retake — no new phone needed.',
      12, [['Kuya Raffy', 'Bro, shots ng lechon ko sa kusina madilim kahit may maliit na ilaw. Normal ba to?']],
      ['Move the lechon near the window or a brighter lamp, then retake', 'Buy a brand-new phone tomorrow', 'Delete the lechon photos and stop shooting food'],
      0, ['Yes — more light on the subject lets the sensor work normally, and the shots brighten immediately.', 'New gear will not fix a dim scene. The sensor still gets too little light.', 'Quitting deletes the problem only from your gallery. Add light to the scene instead.']),
  ],

  'ph-l02-understanding-exposure': (L, M) => [
    pf(L, M, 'i3', 'Name the brightness decision in a photo.', 1, '⚖️', 'balancing light and shadow', 'sky', ['Exposure', 'Focus', 'Crop', 'Filters'], 0),
    wb(L, M, 'i4', 'Link overexposure to washed-out photos.', 1, 'Too much light makes a photo ___ and washed out.', ['bright', 'dim', 'grainy', 'slow'], 0, 'When the sensor receives more light than it can record, highlights flatten to white and texture disappears.', 10),
    tf(L, M, 'i5', 'Connect ISO to brightness and grain.', 2, 'Raising ISO brightens a photo but can add grain.', 'ISO is the sensor sensitivity. Higher ISO brightens dim scenes, and the amplification that brightens them also shows as grain.', 10, true),
    sc(L, M, 'i6', 'Fix a blown-out window photo.', 2,
      'Bea photographs halo-halo beside a bright window. The ice and the white bowl melt into pure white.',
      'What should Bea do before retaking the shot?',
      'That washed-out white is overexposure. Nudging exposure down or moving the glass a step from the window returns texture to the highlights.',
      12, ['Slide the exposure down a touch or move the glass back from the window', 'Slide the exposure up to make it even brighter', 'Switch the halo-halo to a darker flavor', 'Turn off the phone before shooting'], 0,
      ['Correct — less light on the sensor keeps the whites detailed instead of flat.', 'Even more light would blow the highlights further into pure white.', 'Flavor changes the dessert, not the exposure. The light still floods the sensor.', 'The phone still needs to take the photo; the fix is in the light, not the power button.']),
    mp(L, M, 'i7', 'Match exposure terms to meanings.', 2, 'Match each exposure term to what it controls.', 'Shutter speed is time, ISO is sensitivity, the exposure slider is brightness, and overexposure is too much light.',
      12, [['shutter speed', 'how long light hits the sensor'], ['ISO', 'how sensitive the sensor is to light'], ['exposure slider', 'the phone brightness dial before shooting'], ['overexposed', 'too much light, whites burn out']]),
    sw(L, M, 'i8', 'Read a photo as too dark or too bright.', 2, 'Swipe each symptom to the exposure problem it names.', 'Underexposure buries shadows; overexposure burns highlights. A good exposure keeps detail at both ends.',
      12, 'Too dark (underexposed)', 'Too bright (overexposed)', [
        ['Shadows look like black pits with no detail', true],
        ['A white shirt glows with no fabric texture', false],
        ['Halo-halo looks muddy and dim near the wall', true],
        ['The sky flattens into pure white', false],
        ['Skin glows until the highlights lose detail', false],
      ]),
    si(L, M, 'i9', 'Spot exposure habits that mislead you.', 2, 'Tap every step in this checklist that will mislead the exposure.', 'Bright sunlight fools your eyes and the screen. Confirm exposure on the photo itself, not just the live preview.',
      12, [
        ['Tap the subject and slide exposure until skin looks natural', false],
        ['Trust the screen preview under harsh midday sun without checking', true],
        ['Shoot with the lamp directly behind the subject', true],
        ['Retake after moving one step sideways', false],
        ['Check the saved photo before packing up', false],
      ]),
    sb(L, M, 'i10', 'Sort controls by their effect on light.', 1, 'Sort each move by whether it brightens or darkens the photo.', 'Adding light or raising the slider brightens; shade and lowering the slider darken.',
      12, ['Brightens the photo', 'Darkens the photo'], [
        ['Slide the exposure control up', 0],
        ['Add a lamp to the scene', 0],
        ['Turn to face the window', 0],
        ['Slide the exposure control down', 1],
        ['Move into shade', 1],
        ['Turn your back to the sun', 1],
      ]),
    pf(L, M, 'i11', 'Recognize overexposure from the picture.', 2, '☀️', 'blown whites at noon', 'yellow', ['Overexposed', 'Underexposed', 'Out of focus', 'Off-center'], 0),
    cr(L, M, 'i12', 'Explain a white-out to a family member.', 2, 'How should you reply to Nanay Susan?', 'Pure white means overexposure. Slide the exposure down or step the dish back from the window, then retake.',
      12, [['Nay Susan', 'Anak, bakit puro puti na lang ang litrato ng sinigang sa bintana?']],
      ['Slide exposure down or move the bowl a step from the window, then retake', 'Add more soup so the photo looks fuller', 'Tell her the soup is simply too white'],
      0, ['Right — less light reaching the sensor brings back the texture in the broth and the sabaw shines again.', 'More soup changes the recipe, not the flood of light hitting the sensor.', 'The soup is fine; the exposure let too much light in. Fix the capture, not the meal.']),
  ],

  'ph-l03-focus-sharpness': (L, M) => [
    pf(L, M, 'i3', 'Identify deliberate focus in a photo.', 1, '🔍', 'eyes crisp, background soft', 'mint', ['Focus', 'Exposure', 'Zoom', 'Crop'], 0),
    wb(L, M, 'i4', 'Set focus by tapping the subject.', 1, 'Tap the subject on screen to set ___ before shooting.', ['focus', 'volume', 'alarm', 'vibration'], 0, 'Tapping tells the camera which spot must be sharp — usually the eyes or the detail that matters.', 10),
    tf(L, M, 'i5', 'Recognize the look of camera shake.', 1, 'Camera shake blurs the whole photo evenly.', 'Shake moves the whole camera, so every edge smears together. Missed focus behaves differently: one area is sharp, another is soft.', 10, true),
    sc(L, M, 'i6', 'Steady the phone for sharp products.', 2,
      'Marco photographs capiz shells for his online shop. Every photo is slightly soft because he shoots while walking past the shelf.',
      'What should Marco change to get sharp shots?',
      'Walking while shooting adds shake. Bracing the phone and shooting calmly gives the sensor a steady view to record.',
      12, ['Stop walking, brace his elbows on the table, then shoot', 'Zoom in further to hide the blur', 'Shoot faster while still walking', 'Wipe the capiz shells with oil'], 0,
      ['A steady phone is the whole fix — braced elbows stop the shake that smeared every shell.', 'Digital zoom enlarges the blur; it cannot create sharpness.', 'Shooting faster while moving adds even more shake to the capture.', 'Oiling the shells changes the product, not the steadiness of the camera.']),
    mp(L, M, 'i7', 'Tell the three blur types apart.', 2, 'Match each blur symptom to its cause.', 'Whole-photo smear is shake; a sharp background with a soft subject is missed focus; a hazy glow over everything is a dirty lens.',
      12, [['camera shake', 'the whole photo smeared from movement'], ['missed focus', 'subject soft while the background is sharp'], ['dirty lens', 'a hazy glow over everything']]),
    sw(L, M, 'i8', 'Sort sharp symptoms from blurry ones.', 1, 'Swipe each detail to the pile it belongs to.', 'Sharpness lives in small details: eyelashes, stitching, printed text. Blur smears exactly those details.',
      12, 'Sharp photo', 'Blurry photo', [
        ['Crisp eyelashes in a portrait', true],
        ['Smeared letters on the tarpaulin', false],
        ['Clean stitching on the barong', true],
        ['Ghost trails behind a moving tricycle', false],
        ['Steady shot braced on a wall', true],
      ]),
    si(L, M, 'i9', 'Spot habits that soften photos.', 2, 'Tap every step in this product-shoot plan that softens the photos.', 'Digital zoom stretches pixels and movement adds shake. Getting physically closer and bracing the phone keeps edges crisp.',
      12, [
        ['Rest the phone on a stack of books', false],
        ['Tap the stitching to focus before shooting', false],
        ['Use 5x digital zoom to crop tighter', true],
        ['Move closer instead of zooming', false],
        ['Shoot while walking past the stall', true],
      ]),
    sb(L, M, 'i10', 'Sort habits by their effect on sharpness.', 1, 'Sort each habit by whether it helps sharpness or causes blur.', 'Bracing, tapping focus and clean glass help; walking shots, extreme digital zoom and moving subjects blur.',
      12, ['Helps sharpness', 'Causes blur'], [
        ['Brace elbows on the table', 0],
        ['Tap the subject to focus', 0],
        ['Wipe the lens before shooting', 0],
        ['Shoot while walking', 1],
        ['Digital zoom past 2x', 1],
        ['Fast subject in dim light', 1],
      ]),
    os(L, M, 'i11', 'Follow the flow for a sharp shot.', 2, 'Arrange the sharp-shot routine in the correct order.', 'Clean glass first, set focus on what matters, steady the phone, then release gently — that sequence protects every edge.',
      15, ['Wipe the lens with a soft cloth', 'Tap the subject or the eyes to set focus', 'Brace both elbows or rest the phone', 'Release the shutter gently or use the timer']),
    cr(L, M, 'i12', 'Diagnose missed focus from a chat.', 2, 'How should you reply to Mika?', 'A soft subject with a sharp background means the camera focused on the wrong spot. Tap Papa\'s face and retake.',
      12, [['Mika', 'Pare, bakit malabo si Papa pero sharp yung pader sa likod niya?']],
      ['You tapped the wall — retake and tap Papa\'s face instead', 'The wall is simply too beautiful to blur', 'Delete Papa from the photo'],
      0, ['Exactly — the camera focused where you tapped. Putting the tap on the face flips the sharpness to him.', 'Praising the wall does not move the focus point. The tap decides what stays sharp.', 'Cropping him out dodges the lesson. Retake with the tap on his face.']),
  ],

  'ph-l04-composition-framing': (L, M) => [
    pf(L, M, 'i3', 'Name the framing choice in a photo.', 1, '🖼️', 'subject fills the frame', 'coral', ['Framing', 'ISO', 'Timer', 'Flash'], 0),
    wb(L, M, 'i4', 'Fill the frame by moving closer.', 1, 'Get ___ to your subject to fill the frame.', ['closer', 'faster', 'louder', 'higher'], 0, 'Filling the frame pushes clutter out and makes the subject feel immediate — usually you simply walk closer.', 10),
    tf(L, M, 'i5', 'Keep backgrounds part of composing.', 1, 'The background should never matter when composing.', 'Backgrounds make or break a photo. A clean one isolates the subject; a messy one fights it for attention.', 10, false),
    sc(L, M, 'i6', 'Simplify a cluttered food background.', 2,
      'A kariton food photo shows the puto beautifully, but trash bins and parked bikes crowd the frame behind it.',
      'What is the best fix for the next shot?',
      'Composition is about controlling what is in frame. A few steps sideways or a closer crop puts a clean wall behind the food.',
      12, ['Change your angle so a clean wall backs the puto', 'Shoot from farther away to include more bins', 'Photograph the bins instead', 'Leave it — clutter is part of food'], 0,
      ['Right — moving your feet is the cheapest composition tool. The food now owns the frame.', 'More distance adds more clutter, not less.', 'The bins were the problem; making them the subject does not save the puto shot.', 'Clutter steals attention from the food you are selling.']),
    mp(L, M, 'i7', 'Match composition tools to effects.', 2, 'Match each composition tool to what it does.', 'Thirds place the subject off-center, leading lines pull the eye in, and negative space isolates the subject.',
      12, [['rule of thirds', 'place the subject on the grid lines, off-center'], ['leading lines', 'edges that pull the eye toward the subject'], ['negative space', 'empty area that isolates the subject']]),
    sw(L, M, 'i8', 'Sort strong composition from weak.', 2, 'Swipe each framing choice to the correct pile.', 'Strong frames guide the eye and protect the subject; weak frames cut limbs, grow poles and drown in clutter.',
      12, 'Strong composition', 'Weak composition', [
        ['Subject placed on a thirds line', true],
        ['A lamp pole growing from the head', false],
        ['Clean, simple background', true],
        ['Subject cut off at the wrist', false],
        ['Horizon held level', true],
        ['Random clutter on every edge', false],
      ]),
    si(L, M, 'i9', 'Spot framing mistakes at a game.', 2, 'Tap every choice in this barangay-court plan that weakens the framing.', 'Leave running room, wait for calm backgrounds, and keep body parts inside the frame — those habits hold the viewer on the play.',
      12, [
        ['Leave space ahead of the runner', false],
        ['Zoom out until the crowd fills everything', true],
        ['Crouch low for a stronger angle', false],
        ['Crop off the player\'s feet in every shot', true],
        ['Wait for a clean background between plays', false],
      ]),
    sb(L, M, 'i10', 'Choose when to fill or step back.', 2, 'Sort each subject by whether to fill the frame or step back.', 'Single subjects reward closeness; scenes with many players need the wider view.',
      12, ['Fill the frame', 'Step back'], [
        ['One bowl of pancit, detail shot', 0],
        ['The whole barkada at the table', 1],
        ['A product on plain cloth', 0],
        ['A fiesta street scene', 1],
        ['A lola\'s face, portrait', 0],
        ['A parade with many dancers', 1],
      ]),
    pf(L, M, 'i11', 'Recognize the crop as a framing tool.', 1, '✂️', 'tightened after shooting', 'lavender', ['Crop', 'Flash', 'Timer', 'Slow-mo'], 0),
    cr(L, M, 'i12', 'Fix a messy festival frame.', 2, 'How should you reply to Tita Liza?', 'Festival chaos means the frame needs simplifying: get closer, change angle, and let a clean background back the subject.',
      12, [['Tita Liza', 'iho, ang gulo ng Sinulog shots ko — banners everywhere! Anong kulang?']],
      ['Get closer and pick an angle with a cleaner background', 'Photograph even more banners for context', 'Turn the phone upside down'],
      0, ['Exactly — simplifying the frame is the fix. Closer distance and a cleaner angle put the dancer back in charge.', 'More banners add more clutter. The frame is already fighting the subject.', 'Flipping the phone changes nothing about what crowds the frame.']),
  ],

  'ph-l05-natural-artificial-light': (L, M) => [
    pf(L, M, 'i3', 'Name the warm low-sun light.', 1, '🌅', 'warm light before sunset', 'coral', ['Golden hour', 'Midday sun', 'Flash', 'Blue hour'], 0),
    wb(L, M, 'i4', 'Explain why cloudy days photograph well.', 1, 'Overcast clouds act like a giant ___ for soft light.', ['softbox', 'mirror', 'battery', 'lens cap'], 0, 'The cloud spreads one harsh sun across the whole sky, so shadows turn gentle and skin tones stay even.', 10),
    tf(L, M, 'i5', 'Trust one window to light a portrait.', 1, 'A single window can light a whole portrait.', 'A window is a large, soft, steady source. Seat the person facing it and you have studio-quality light for free.', 10, true),
    sc(L, M, 'i6', 'Escape harsh noon light.', 2,
      'You must photograph a vendor\'s woven bags at 12 noon on Roxas Boulevard. Direct sun carves harsh black shadows into every weave.',
      'Where should you take the photos?',
      'Open shade gives you the same daylight, spread and softened. The bags keep their color and the shadows lose their bite.',
      12, ['Into open shade beside the stall, facing the bright sky', 'Straight under the noon sun for maximum light', 'Inside a closed dark bodega', 'Under a streetlamp at midnight'], 0,
      ['Open shade is daylight without the direct burn — soft, even and free.', 'Direct noon sun is exactly what carved the harsh shadows.', 'A bodega removes light entirely; the sensor will starve.', 'A streetlamp at night is a weak, colored source for product shots.']),
    mp(L, M, 'i7', 'Match light terms to their sources.', 2, 'Match each light term to what produces it.', 'Golden hour is the low warm sun, open shade is daylight out of direct sun, and mixed lighting is bulbs fighting daylight.',
      12, [['golden hour', 'warm low sun near sunrise or sunset'], ['open shade', 'even light just out of direct sun'], ['mixed lighting', 'bulbs and daylight fighting indoors']]),
    sw(L, M, 'i8', 'Sort natural from artificial light.', 1, 'Swipe each source to the correct pile.', 'Natural light comes free from the sky; artificial light is anything you plug in or light with a flame.',
      12, 'Natural light', 'Artificial light', [
        ['A window at 9 in the morning', true],
        ['A ring light on a tripod', false],
        ['An overcast afternoon sky', true],
        ['Candles at the altar', false],
        ['Golden hour glow on the baywalk', true],
        ['The fluorescent tube in a carinderia', false],
      ]),
    si(L, M, 'i9', 'Spot mixed-light mistakes indoors.', 2, 'Tap every step in this merienda-shoot plan that will hurt the photos.', 'Mixing a warm lamp with daylight window light splits your colors. Pick one source and let it do all the work.',
      12, [
        ['Keep the warm lamp on while daylight pours in the window', true],
        ['Turn the seat to face the window', false],
        ['Switch off the extra ceiling bulbs', false],
        ['Fire the flash on top of the window light', true],
        ['Serve the champorado near the light source', false],
      ]),
    sb(L, M, 'i10', 'Sort light scenes by quality.', 2, 'Sort each scene by whether its light is soft or hard.', 'Large or diffused sources soften light; small direct sources harden it.',
      12, ['Soft light', 'Hard light'], [
        ['A cloudy afternoon at the park', 0],
        ['A bare bulb over the dinner table', 1],
        ['Window light through a thin curtain', 0],
        ['Noon sun directly overhead', 1],
        ['Lamp light through wax paper', 0],
        ['A spotlight on a stage performer', 1],
      ]),
    pf(L, M, 'i11', 'Name the plugged-in light source.', 1, '💡', 'lamp glow at night', 'lavender', ['Artificial light', 'Golden hour', 'Crop', 'Focus'], 0),
    cr(L, M, 'i12', 'Untangle a mixed-light complaint.', 2, 'How should you reply to Ate Grace?', 'Yellow indoors plus blue daylight outside is mixed light. Choose one source — usually the window — and turn the rest off.',
      12, [['Ate Grace', 'Gapatay akong cake pics, pro dilaw man ang sulod, asul ang gawas. Bakit?']],
      ['Your room mixes two light colors — keep only the window light and retake', 'Bake a darker cake so the colors match', 'Tell buyers that cakes are naturally two-colored'],
      0, ['Yes — one light source means one color cast. The window alone will read true.', 'The cake is fine; the bulbs and the daylight are fighting over the color.', 'Color casts come from the lights, not from the recipe.']),
  ],

  'ph-l06-people-and-products': (L, M) => [
    pf(L, M, 'i3', 'Name the arm\'s-length self-portrait.', 1, '🤳', 'arm raised, face in frame', 'coral', ['Selfie', 'Panorama', 'Timelapse', 'Slow-mo'], 0),
    wb(L, M, 'i4', 'Set the camera height for portraits.', 1, 'Shoot people at ___ level for natural faces.', ['eye', 'ankle', 'elbow', 'ceiling'], 0, 'Eye level keeps faces proportional. Shooting down from above or up from below stretches and distorts them.', 10),
    tf(L, M, 'i5', 'Keep product backgrounds plain.', 1, 'A plain background makes product photos clearer.', 'Plain backgrounds leave nothing to compete with the item, so buyers read its shape, color and condition instantly.', 10, true),
    sc(L, M, 'i6', 'Rescue shirts shot on a busy bed.', 2,
      'Nanay lists ukay-ukay shirts online, but every photo shows the shirts lying on a busy floral bed with slippers beside them.',
      'What is the quickest upgrade for her photos?',
      'A clean backdrop is the fastest upgrade. Hang each shirt against a plain wall so the shirt, not the bedspread, is the subject.',
      12, ['Hang each shirt against a plain, bright wall', 'Add more slippers to the bed for styling', 'Photograph the shirts in the dark', 'Draw the shirt from memory instead'], 0,
      ['A plain bright backdrop removes every distraction, and buyers can finally judge the shirt.', 'More clutter competes harder with the product.', 'Darkness starves the sensor; the shirt will turn muddy and grainy.', 'Buyers need real photos of the actual shirt.']),
    mp(L, M, 'i7', 'Match people-and-product moves.', 2, 'Match each term to the move it describes.', 'Eye level flatters faces, clean backgrounds isolate subjects, and detail shots show texture up close.',
      12, [['eye level', 'camera straight with the subject\'s eyes'], ['clean background', 'nothing competes with the subject'], ['detail shot', 'a close-up of texture or hands']]),
    sw(L, M, 'i8', 'Judge people shots at a glance.', 2, 'Swipe each frame to the correct verdict.', 'Real expressions, sharp eyes and cleared backgrounds carry people photos; cut heads and shadowed faces need retakes.',
      12, 'Good people shot', 'Needs a retake', [
        ['A laugh caught mid-story', true],
        ['Head cut by the frame edge', false],
        ['Eyes open and sharp', true],
        ['A lamp glaring from behind the head only', false],
        ['Background cleared before the shot', true],
      ]),
    si(L, M, 'i9', 'Spot plan mistakes at a food stall.', 2, 'Tap every step in Kuya\'s burger-stall plan that will hurt the photos.', 'Angle, focus and a cleared counter sell the burger; elbows in frame and roof-fan views do not.',
      12, [
        ['Wipe the counter and clear the wrappers', false],
        ['Shoot upward so the roof fan shows', true],
        ['Take a close-up of the melting cheese', false],
        ['Tap the patty to focus', false],
        ['Shoot while a customer\'s elbow crosses the frame', true],
      ]),
    sb(L, M, 'i10', 'Sort moves by their subject.', 2, 'Sort each move by whether it serves portraits or products.', 'Portraits live on expression and eye level; products live on clean styling and appetite appeal.',
      12, ['Portrait move', 'Product move'], [
        ['Turn the face toward the window light', 0],
        ['Rotate the logo toward the camera', 1],
        ['Chat so the smile turns real', 0],
        ['Add steam or a fresh garnish', 1],
        ['Shoot at eye level', 0],
        ['Set the item on a plain cloth', 1],
      ]),
    pf(L, M, 'i11', 'Name the many-faces frame.', 1, '👨‍👩‍👧', 'three generations, one frame', 'yellow', ['Group photo', 'Timelapse', 'Panorama', 'Selfie'], 0),
    cr(L, M, 'i12', 'Advise a store owner in order.', 2, 'How should you reply to Boss Dan?', 'Light first, background second — with those fixed, his products finally read clearly on screen.',
      12, [['Boss Dan', 'Pre, ang product pics ko sa tindahan madilim at magulo. Anong unang aayusin?']],
      ['Fix the light first, then clear the background behind each product', 'Repaint the whole store a trendier color', 'Raise all the prices to seem premium'],
      0, ['Yes — light and background decide whether buyers can see the product at all.', 'Paint does not brighten a photo of a dim shelf.', 'Premium prices on dark, messy photos just hide the products further.']),
  ],

  'ph-l07-basic-photo-editing': (L, M) => [
    pf(L, M, 'i3', 'Name the color-cast fix.', 1, '🌈', 'sliding warmth and color', 'lavender', ['White balance', 'Timer', 'Flash', 'Focus'], 0),
    wb(L, M, 'i4', 'Keep edits restrained.', 1, 'Edit with a ___ hand so photos stay natural.', ['light', 'heavy', 'loud', 'hurried'], 0, 'Small, restrained adjustments keep skin and food believable. Heavy edits shout and date the photo.', 10),
    tf(L, M, 'i5', 'Respect what the sensor captured.', 2, 'Editing cannot recover detail a photo never captured.', 'If the highlights burned to pure white or the shadows went pure black, no slider can bring the missing information back.', 10, true),
    sc(L, M, 'i6', 'Pull back an over-saturated edit.', 2,
      'Marco edits his adobo photo until the sauce glows neon orange and the rice looks radioactive.',
      'What should he change in the edit?',
      'Oversaturation is the giveaway. Dialing saturation back toward natural restores the appetizing, believable look.',
      12, ['Dial the saturation back toward natural tones', 'Push the saturation even higher', 'Add three more filters on top', 'Convert the adobo to a black-and-white portrait'], 0,
      ['Yes — natural color reads as fresh and edible; neon reads as edited.', 'More saturation pushes the sauce further into neon.', 'Stacked filters deepen the problem instead of fixing it.', 'A portrait crop does not fix the radioactive color.']),
    mp(L, M, 'i7', 'Match editing tools to jobs.', 2, 'Match each editing tool to the job it does.', 'Crop trims the frame, brightness lifts the whole photo, and white balance corrects color casts.',
      12, [['crop', 'trims the frame to refocus attention'], ['brightness', 'lifts or darkens the whole photo'], ['white balance', 'fixes color casts from bulbs']]),
    sw(L, M, 'i8', 'Judge edits as keep or overdone.', 2, 'Swipe each edit to the correct verdict.', 'Good edits correct capture problems; over-edits invent looks the scene never had.',
      12, 'Keep the edit', 'Over-edited', [
        ['Straightened the tilted horizon', true],
        ['Skin smoothed until it looks like plastic', false],
        ['Warmth matched to the actual sunset', true],
        ['Saturation turned green leaves neon', false],
        ['A small crop for better balance', true],
      ]),
    si(L, M, 'i9', 'Spot editing-session mistakes.', 2, 'Tap every step in this fiesta-editing plan that will hurt the set.', 'Correct color and trim frames, but never push sliders to their ends — and always keep the original file.',
      12, [
        ['Crop distracting clutter off the edges', false],
        ['Push saturation to the maximum for extra pop', true],
        ['Correct the yellow cast from the tungsten hall lights', false],
        ['Sharpen every photo twice for crispness', true],
        ['Keep the original files untouched in a folder', false],
      ]),
    sb(L, M, 'i10', 'Separate editable from hopeless.', 2, 'Sort each problem by whether an edit can fix it.', 'Small geometry and color problems edit away; missing light or blocked lenses need a reshoot.',
      12, ['Editable', 'Needs a reshoot'], [
        ['A slight tilt to straighten', 0],
        ['A face in total darkness', 1],
        ['A yellow cast from bulbs', 0],
        ['A finger over the lens', 1],
        ['A simple crop for balance', 0],
      ]),
    pf(L, M, 'i11', 'Name the post-shoot step.', 1, '🎨', 'sliders for color and light', 'mint', ['Editing', 'Panorama', 'Timer', 'Charging'], 0),
    cr(L, M, 'i12', 'Explain an over-filtered photo.', 2, 'How should you reply to Ninang Baby?', 'Stacked beauty filters erased real faces. Dial the smoothing back until everyone looks like themselves again.',
      12, [['Ninang Baby', 'iho, in-edit ko ang reunion pics, parang naging mannequin ang mga mukha! Anong nangyari?']],
      ['The beauty filter went too far — dial the smoothing and filters back down', 'The relatives simply changed overnight', 'Add one more filter to even it out'],
      0, ['Yes — heavy smoothing erases the features that make faces recognizable. Restraint restores them.', 'Faces did not change; the edit erased their real texture.', 'Another filter stacks more erasing on top of the first one.']),
  ],

  'ph-l08-simple-photo-story': (L, M) => [
    pf(L, M, 'i3', 'Name the three-frame structure.', 1, '📖', 'opening, middle, closing frames', 'sky', ['Photo story', 'Timelapse', 'Selfie', 'Slow-mo'], 0),
    wb(L, M, 'i4', 'Recall the three-part story shape.', 1, 'A photo story needs a beginning, a ___ and an end.', ['middle', 'flash', 'filter', 'tripod'], 0, 'Place, action, feeling: an establishing shot, an action shot and a closing shot carry a viewer through.', 10),
    tf(L, M, 'i5', 'Keep story sets visually consistent.', 2, 'Consistent light helps a photo story feel connected.', 'When every frame shares the same light and framing mood, the set reads as one story instead of random photos.', 10, true),
    sc(L, M, 'i6', 'Give a scattered story a spine.', 2,
      'Jomar\'s palengke story jumps from a fish close-up to the parking lot to his lunch, in no order at all.',
      'What simple plan fixes the story?',
      'A story needs a spine. Fix the sequence — place, action, closing detail — and cut the frames that do not belong.',
      12, ['Shoot and arrange: the place first, then the action, then a closing detail', 'Upload all the photos in whatever order they load', 'Only photograph food close-ups from now on', 'Rename the album "chaos" and post it'], 0,
      ['Right — the place-action-feeling sequence gives viewers a path through the market morning.', 'Random order is exactly what made the story feel scattered.', 'Only close-ups erase the sense of place the story needs.', 'Naming the problem is not the same as fixing it.']),
    mp(L, M, 'i7', 'Match story shots to their roles.', 2, 'Match each story role to the shot that plays it.', 'The opening sets place and time, the action shows what happens, and the closing leaves the feeling.',
      12, [['establishing shot', 'sets the place and the time of day'], ['action shot', 'shows what is actually happening'], ['closing shot', 'leaves the feeling to remember']]),
    sw(L, M, 'i8', 'Sort story frames from strays.', 2, 'Swipe each frame to the correct pile.', 'Story frames carry the place, the action or the feeling; strays carry accidents.',
      12, 'Story shot', 'Random shot', [
        ['Wide view of the palengke at dawn', true],
        ['A blurry snap taken while running', false],
        ['Hands folding the walis tambo', true],
        ['An accidental pocket photo', false],
        ['Empty baskets after the morning rush', true],
      ]),
    si(L, M, 'i9', 'Spot story-plan gaps.', 2, 'Tap every choice in this baptism-story plan that weakens the story.', 'A story needs the full range — wide, mid, detail — and one consistent look from start to finish.',
      12, [
        ['Open with the church exterior in morning light', false],
        ['Shoot only close-up cake photos all day', true],
        ['Middle: the godparents arriving and greeting', false],
        ['Close with the family table after the rite', false],
        ['Use a different heavy filter on every photo', true],
      ]),
    sb(L, M, 'i10', 'Place frames into the story arc.', 2, 'Sort each frame into the story stage it belongs to.', 'Quiets and setup open, energy fills the middle, and emptiness or aftermath closes.',
      12, ['Beginning', 'Middle', 'End'], [
        ['The street before the parade starts', 0],
        ['Dancers spinning past the crowd', 1],
        ['Empty chairs as the lanterns glow', 2],
        ['The band tuning up at dawn', 0],
        ['Kids scrambling for candies', 1],
        ['The family walking home at dusk', 2],
      ]),
    os(L, M, 'i11', 'Plan the story-shooting flow.', 2, 'Arrange the photo-story workflow in the correct order.', 'Scout, open wide, capture the action, close with a quiet detail, then choose the three frames that connect.',
      15, ['Scout the place and its light', 'Shoot the opening wide shot', 'Capture the main action up close', 'Close with a quiet detail', 'Pick the three shots that connect']),
    cr(L, M, 'i12', 'Advise a student editor.', 2, 'How should you reply to Sir Paul?', 'Twenty connected frames beat two hundred random ones: choose a beginning, a middle and an end, and cut the rest.',
      12, [['Sir Paul', 'Ang Buwan ng Wika story mo ay 20 magkakahiwalay na photos. Paano natin aayusin?']],
      ['Pick a beginning, a middle and an end, and keep only the shots that connect', 'Upload all 200 photos from the whole event', 'Delete the story and submit nothing'],
      0, ['Yes — a story is a path. Selecting connected frames turns the pile into a narrative.', 'A bigger pile of random photos is still a pile, just louder.', 'The material is already there; it needs structure, not deletion.']),
  ],
};

/* ------------------------------ new lessons ------------------------------ */
const card = (text, icon, visual) => (visual ? { text, icon, visual } : { text, icon });

const newLessons = [
  {
    id: 'ph-l09-quality-of-light', moduleId: 'm3',
    title: 'Quality of Light', subtitle: 'Soft light flatters, hard light dramatizes.',
    intro: {
      body: 'Light has a quality, not just a quantity. Hard light comes from one small, direct source — the noon sun, a bare bulb — and it draws crisp, dark-edged shadows with strong contrast. Soft light comes from large or diffused sources — a window, a cloudy sky, a thin curtain — and it wraps subjects in gentle, gradual shading. Neither is bad: hard light is dramatic and textured, soft light is flattering and even. When noon sun turns your palengke photos harsh, you do not need new gear. One step into open shade, a curtain over the window, or waiting for a cloud turns the same day into soft, kind light for portraits and products alike.',
      cards: [
        card('Hard light comes from one small, direct source — noon sun or a bare bulb — drawing crisp, dark shadows.', 'flash'),
        card('Soft light comes from large or diffused sources — windows, clouds, curtains — wrapping subjects in gentle tones.', 'cloud'),
        card('An overcast sky works like a giant softbox: the whole sky becomes one big, kind light.', 'cloud', { kind: 'compare', beforeLabel: 'Direct sun', afterLabel: 'Cloudy sky', beforeNote: 'crisp shadows', afterNote: 'gentle shading' }),
        card('One step into open shade can rescue a harsh noon portrait.', 'bulb'),
      ],
    },
    objectives: ['Tell hard light from soft light', 'Soften harsh light with shade and diffusion'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Identify sources of hard light.', 1, 'Which light creates crisp, dark shadows?', 'Small, direct sources like the noon sun make hard light. Large or diffused sources make it soft.',
        10, ['Direct noon sun', 'A curtained window', 'An overcast sky', 'A lamp through wax paper'], 0),
      pf(L, M, 'q2', 'Read shadow edges as hard light.', 1, '💡', 'crisp edge shadows at noon', 'yellow', ['Hard light', 'Soft light', 'Crop', 'Timer'], 0),
      mc(L, M, 'q3', 'Explain why clouds flatter portraits.', 2, 'Why do overcast days flatter portraits?', 'The cloud layer spreads one harsh sun across the whole sky, so light arrives from everywhere and shadows fade.',
        12, ['Clouds spread the sunlight like a giant softbox', 'Clouds make the air cooler and people smile more', 'Clouds add a natural blue filter to skin', 'Clouds raise the ISO automatically'], 0),
      wb(L, M, 'q4', 'Name the effect of diffusion.', 1, 'A curtain turns a harsh bulb into ___ light.', ['soft', 'hard', 'colored', 'blinking'], 0, 'Diffusion enlarges the light source. A bigger source wraps the subject in gradual shading instead of crisp edges.', 10),
      mc(L, M, 'q5', 'Pick the cheapest softening move.', 2, 'What is the cheapest way to soften noon sun on a street portrait?', 'Open shade is daylight with the direct burn removed — free, nearby and instantly softer.',
        12, ['Step the subject into open shade', 'Buy a ring light online', 'Turn on the phone flash at noon', 'Zoom in to hide the shadows'], 0),
      mp(L, M, 'i1', 'Match light-quality terms.', 2, 'Match each term to what it describes.', 'Hard light is small and direct, soft light is large and diffused, and open shade is daylight softened by hiding from direct sun.',
        12, [['hard light', 'small direct source, crisp dark shadows'], ['soft light', 'large diffused source, gentle shadows'], ['open shade', 'the shaded side of a street with even sky light']]),
      tf(L, M, 'i2', 'Believe in the one-step fix.', 1, 'Moving your subject one step into shade can rescue a harsh photo.', 'Shade removes the direct burn while keeping the bright sky as the source — the fastest soft-light upgrade there is.', 10, true),
      os(L, M, 'i3', 'Run the softening routine in order.', 2, 'Arrange the steps for rescuing a harsh product shot.', 'See the harsh shadows, move into open shade, aim the items at the bright open sky, then retake and check the shadows again.',
        15, ['Spot the crisp black shadows', 'Move the setup into open shade', 'Face the items toward the brightest open sky', 'Retake and check the shadows again']),
      pf(L, M, 'i4', 'Credit clouds for soft light.', 1, '☁️', 'clouds spreading the sunlight', 'sky', ['Soft light', 'Hard light', 'Zoom', 'Selfie'], 0),
      sb(L, M, 'i5', 'Sort scenes by light quality.', 2, 'Sort each scene by its light quality.', 'Direct small sources harden; large, diffused or filtered sources soften.',
        12, ['Hard light scene', 'Soft light scene'], [
          ['Noon sun over the palengke', 0],
          ['A curtained window at 9am', 1],
          ['A bare bulb over the dinner table', 0],
          ['A shady balcony mid-morning', 1],
          ['A spotlight on a stage performer', 0],
          ['An overcast morning at the park', 1],
        ]),
      sw(L, M, 'i6', 'Choose the right light for the job.', 3, 'Swipe each job to the light quality that suits it.', 'Hard light carves drama and texture; soft light flatters faces and evens products.',
        12, 'Suits hard light', 'Suits soft light', [
          ['Dramatic texture on woven baskets', true],
          ['A flattering family portrait', false],
          ['Bold shadow patterns on a wall', true],
          ['Even light for product shots', false],
          ['Crisp detail on carved wood', true],
        ]),
      sc(L, M, 'i7', 'Soften light at a bibingka stall.', 2,
        'Aling Rosa photographs her bibingka trays at noon. The bamboo roof carves crisp black shadows across every tray.',
        'What is the quickest way to soften the light for the next tray?',
        'Moving the setup toward open shade keeps the daylight but removes the direct burn, so the shadows melt and the golden crust reads true.',
        12, ['Move the tray toward open shade and retake', 'Fire the flash straight into the shadows', 'Wait until midnight to shoot', 'Zoom in on the darkest shadow'], 0,
        ['Open shade is the fix — same daylight, spread wide, no harsh bite.', 'A phone flash adds a small harsh source, which deepens the problem.', 'Midnight removes daylight entirely; the sensor will starve.', 'Zooming enlarges the harsh shadows instead of softening them.']),
      si(L, M, 'i8', 'Spot bad softening attempts.', 2, 'Tap every step in this softening plan that will NOT soften the light.', 'Softening means enlarging or diffusing the source. Extra bare bulbs and overhead sun do the opposite.',
        12, [
          ['Diffuse the lamp with a sheet of wax paper', false],
          ['Move the subject into open shade', false],
          ['Add a second bare bulb to cancel the shadows', true],
          ['Wait for a cloud to cover the sun', false],
          ['Shoot with the sun directly overhead', true],
        ]),
      ab(L, M, 'i9', 'Budget a soft-light starter kit.', 3,
        'You have ₱1,500 to soften the harsh bulb light in your home mini-studio. Allocate it across the three categories so every category lands in its target range.',
        'A reflector bounces light into shadows, a clamp lamp can be diffused, and a tripod steadies long, soft exposures — a balanced kit spends across all three.',
        15, 1500, 100,
        [
          { id: 'reflector', label: 'Reflector or diffuser sheet', min: 100, max: 800 },
          { id: 'lamp', label: 'Clamp lamp with warm bulb', min: 100, max: 900 },
          { id: 'tripod', label: 'Small phone tripod', min: 100, max: 700 },
        ],
        { reflector: [300, 500], lamp: [500, 700], tripod: [400, 600] }),
      cr(L, M, 'i10', 'Coach a friend through harsh light.', 2, 'How should you reply to Kuya Jun?', 'At noon his best tools are shade and diffusion: turn backs to the sun, step under cover, or diffuse the light.',
        12, [['Kuya Jun', 'Pare, 12nn ang wedding sa plaza — araw na araw! Paano ko i-soften?']],
        ['Work in open shade and keep faces turned away from direct sun', 'Tell the couple to get married again at dawn', 'Shoot everything at 10x digital zoom'],
        0, ['Yes — shade plus careful facing softens noon light without any gear.', 'Rescheduling a wedding is beyond a lighting tip.', 'Digital zoom softens photos in the wrong way — by blurring them.']),
    ],
  },

  {
    id: 'ph-l10-direction-of-light', moduleId: 'm3',
    title: 'Direction of Light', subtitle: 'Where light comes from shapes the story.',
    intro: {
      body: 'Once you can read light quality, aim it. Front light lands on the subject face-on: colors read true and shadows hide, which makes it safe for products and ID-style portraits but a little flat. Side light rakes across the subject from one side, revealing texture — woven mats, brick, cheekbones — through long, sculpting shadows. Back light puts the source behind your subject: you get glowing rims and clean silhouettes, but faces go dark unless you expose for them. The free studio is your window. Seat a person facing it for front light, sideways for side light, and put it behind them only when you want the silhouette drama.',
      cards: [
        card('Front light hits the subject face-on: colors read true and shadows hide.', 'camera'),
        card('Side light rakes across a subject, revealing texture through long, sculpting shadows.', 'swap-horizontal'),
        card('Back light puts the source behind your subject — rim glow, silhouettes, careful exposure.', 'flash'),
        card('Seat people facing the window and stand with your back to it.', 'home'),
      ],
    },
    objectives: ['Choose front, side or back light on purpose', 'Use window direction for portraits and food'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Identify the setup that makes silhouettes.', 1, 'Which setup turns a subject into a silhouette?', 'With the bright source behind the subject, the camera exposes for the bright background and the subject darkens to a shape.',
        10, ['Light behind the subject', 'Light straight on the face', 'Light from a window at noon', 'A lamp aimed at the ceiling'], 0),
      pf(L, M, 'q2', 'Name light that comes from behind.', 1, '🌅', 'sun glowing behind the couple', 'coral', ['Backlight', 'Front light', 'Crop', 'Flash'], 0),
      mc(L, M, 'q3', 'Choose side light for texture.', 2, 'Side light from a window is the best choice for showing what?', 'Skimming across a surface at an angle, side light turns tiny bumps into visible texture through shadow.',
        12, ['Texture and depth', 'Flat, even color', 'A bright white background', 'The total absence of shadows'], 0),
      wb(L, M, 'q4', 'Name what side light reveals.', 2, 'Side light rakes across a subject and shows its ___.', ['texture', 'price', 'weight', 'owner'], 0, 'Angle plus shadow equals texture. Flat frontal light hides what side light proudly displays.', 10),
      mc(L, M, 'q5', 'Fix a window-behind-the-face portrait.', 1, 'Ate Nena\'s face is in shadow because the bright window sits behind her. Quickest fix?', 'Turning the subject to face the light flips it from backlit to frontlit in two seconds — no gear needed.',
        12, ['Turn her chair to face the window', 'Raise the ceiling fan for a breeze', 'Zoom into the shadowed face', 'Switch the camera to video mode'], 0),
      mp(L, M, 'i1', 'Match light directions to looks.', 2, 'Match each direction to the look it gives.', 'Front light is even, side light is sculpted, and back light glows or silhouettes.',
        12, [['front light', 'even colors with few shadows'], ['side light', 'long shadows and strong texture'], ['back light', 'a glowing rim or a full silhouette']]),
      tf(L, M, 'i2', 'Move the subject, move the light.', 1, 'Turning the subject toward the window changes the direction of light on their face.', 'You cannot move the sun, but you can move the subject. Turning changes which side of the face receives the light.', 10, true),
      os(L, M, 'i3', 'Set up a window portrait in order.', 2, 'Arrange the window-portrait setup in the correct order.', 'Find the brightest window, face the person toward it, stand with your back to it, then tap the face and shoot.',
        15, ['Pick the brightest window', 'Seat the person facing the window', 'Stand with your back to the window', 'Tap the face, then shoot']),
      pf(L, M, 'i4', 'Name the skimming direction.', 1, '💡', 'light raking from one side', 'mint', ['Side light', 'Backlight', 'Crop', 'Timer'], 0),
      sb(L, M, 'i5', 'Sort frames by light direction.', 2, 'Sort each frame by where the light is coming from.', 'Even faces and readable colors mean front light; rims, dark figures and sun-behind moments mean back light.',
        12, ['Front light', 'Back light'], [
          ['A face evenly lit for a portrait', 0],
          ['A golden rim around the hair', 1],
          ['Banderitas reading in true color', 0],
          ['A dark figure against a bright gate', 1],
          ['The lechon lit flat and even', 0],
          ['The sun behind a banca at sunset', 1],
        ]),
      sw(L, M, 'i6', 'Decide when side light shines.', 3, 'Swipe each shot to whether side light is the right call.', 'Side light earns its keep on texture, drama and shape — and loses it on anything that needs even, shadowless color.',
        12, 'Side light shines', 'Skip it here', [
          ['A woven mat\'s texture', true],
          ['An even ID-style photo', false],
          ['Long evening shadows down an alley', true],
          ['A group photo where half the faces fall dark', false],
          ['Sculpted cheekbones in a dramatic portrait', true],
        ]),
      sc(L, M, 'i7', 'Stage a silhouette on purpose.', 3,
        'At Taal Lake, late afternoon, you want a dramatic silhouette of a boatman crossing the water.',
        'Where should you stand and shoot?',
        'A silhouette needs the bright sky behind the subject. Shoot toward the sun with the boat between you and the glare.',
        12, ['Shoot toward the sun with the boat in front of it', 'Stand with the sun at your back', 'Row the boat into the shade of the cliff', 'Fire the flash at the boatman from the shore'], 0,
        ['Right — subject against the bright sky reads as a clean, dramatic shape.', 'Sun behind you gives front light: the boatman would be fully lit, not silhouetted.', 'Shade removes the bright background that a silhouette needs.', 'A flash would light the boatman and destroy the silhouette.']),
      si(L, M, 'i8', 'Spot direction mistakes in a plan.', 2, 'Tap every step in this portrait plan that misuses light direction.', 'Facing the window flatters; putting lamps or glare behind heads backfires. Direction is a decision, not an accident.',
        12, [
          ['Seat Lola facing the window', false],
          ['Stand the lamp behind her so it backlights only her head', true],
          ['Turn her slightly for gentle side light', false],
          ['Check what sits behind her head', false],
          ['Tap her cheek to set focus and exposure', false],
        ]),
      vc(L, M, 'i9', 'See direction change the portrait.', 2,
        'Both frames show the same lola. Which portrait should you keep?',
        'Version B turns the face toward the window: the light wraps her features and the background darkens behind her. Version A leaves the window at her back, so her face falls into shadow.',
        15, [
          { label: 'Version A', spec: { layout: 'photo-frame', title: 'Lola by the window', body: 'Shot: bright window behind her, face in shadow, eyes lost in gray.', bg: '5a5560', fg: 'c9c4c8', accent: '9c2f3a', contrast: 'low', crop: 'cut' } },
          { label: 'Version B', spec: { layout: 'photo-frame', title: 'Lola by the window', body: 'Shot: she faces the window — soft light across her smile, background fallen dark.', bg: '2f6f73', fg: 'fff6e6', accent: 'f2c14e', contrast: 'high', crop: 'tight' } },
        ], 1),
      cr(L, M, 'i10', 'Diagnose a backlit mishap.', 2, 'How should you reply to Bheng?', 'Full backlight darkens faces unless you expose for them. Turn the couple, tap their faces, or accept the silhouette as the style.',
        12, [['Bheng', 'Gumawa ako ng backlight prenup shoot, naging anino lang sila! Anong mali ko?']],
        ['Turn the couple or tap their faces and raise exposure so they read', 'Blame the couple for wearing dark clothes', 'Post the silhouettes and call the shoot done'],
        0, ['Yes — either move the light direction or expose for the faces. Both rescue a backlit portrait.', 'Dark clothes deepen silhouettes, but the light direction caused the blackout.', 'Silhouettes can be a style, but only when chosen before the shoot, not by accident.']),
    ],
  },

  {
    id: 'ph-l11-fixing-tricky-light', moduleId: 'm3',
    title: 'Fixing Tricky Light', subtitle: 'Every tricky scene has a one-move fix.',
    intro: {
      body: 'Most bad photos come from three light traps. Trap one: the subject is backlit and the face goes dark — turn them toward the light or move a step sideways. Trap two: the room is dim and everything blurs — bring the table nearer the brightest lamp or window, and steady the phone. Trap three: mixed light, warm bulbs fighting blue dusk — the fix is subtraction, not addition: keep one source and turn the rest off. In a small Manila apartment this is a nightly reality. One decision before the shutter saves an hour of failed editing later, because a photo can only be rescued if the light was there when you pressed.',
      cards: [
        card('Backlit face too dark? Turn the subject toward the light or move a step sideways.', 'repeat'),
        card('Dim room? Bring the table closer to the brightest lamp and steady the phone.', 'bulb'),
        card('Mixed light — warm bulbs against blue dusk — clears when you keep only one source.', 'color-palette'),
        card('Tap the face on screen and nudge exposure up a touch before you shoot.', 'hand-left'),
      ],
    },
    objectives: ['Fix backlit, dim and mixed-light scenes quickly', 'Tame indoor light before pressing the shutter'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Fix a dark face against a window.', 1, 'A face looks dark against a bright window. Fastest fix?', 'The face is backlit. Turning the subject toward the window light fills the face immediately.',
        10, ['Turn the subject toward the window light', 'Crop the face tighter later', 'Boost the saturation while editing', 'Wait until the window gets brighter'], 0),
      pf(L, M, 'q2', 'Name the two-source problem.', 2, '🌈', 'yellow bulb against blue dusk', 'lavender', ['Mixed light', 'Golden hour', 'Hard light', 'Crop'], 0),
      mc(L, M, 'q3', 'Fix blur in a dim carinderia.', 2, 'In a dim carinderia at night, your photos keep coming out blurry. Best first move?', 'Dim light forces slow captures. More light on the subject plus a steady phone removes both the darkness and the blur.',
        12, ['Move nearer the brightest lamp and steady the phone', 'Zoom digitally to magnify the dish', 'Switch to panorama mode', 'Shoot faster while walking past'], 0),
      wb(L, M, 'q4', 'Fix mixed light by subtraction.', 2, 'Mixed rooms look better when you keep only one ___.', ['source', 'filter', 'lens', 'tripod'], 0, 'Two light colors fight on every surface. One source means one color, and colors read true again.', 10),
      mc(L, M, 'q5', 'Lift a dark face in a backlit shot.', 2, 'In a backlit jeepney shot the passengers\' faces are dark. Which move helps most?', 'Tap a dark face to prioritize it, then slide exposure up slightly. The bright background compresses but the faces read.',
        12, ['Tap a face and slide the exposure up a touch', 'Slide the exposure down for drama', 'Zoom past 3x digital zoom', 'Switch to panorama mode'], 0),
      mp(L, M, 'i1', 'Match traps to their fixes.', 2, 'Match each tricky-light trap to its one-move fix.', 'Backlight wants turning or fill, mixed light wants subtraction, and dim rooms want proximity plus steadiness.',
        12, [['backlit face', 'turn toward the light or add fill'], ['mixed light', 'keep one source, turn off the rest'], ['dim room', 'move nearer the light and steady the phone']]),
      tf(L, M, 'i2', 'Distrust the screen in sunlight.', 2, 'Your phone screen can lie about exposure in bright sunlight.', 'Under the sun the screen dims or the glare fools your eyes — check the saved photo, not just the live view.', 10, true),
      os(L, M, 'i3', 'Rescue a backlit portrait in order.', 2, 'Arrange the rescue steps for a backlit portrait.', 'Notice the dark face, change the direction, prioritize the face with a tap, nudge exposure, then compare the retake.',
        15, ['See the face going dark', 'Turn the subject or step sideways', 'Tap the face on the screen', 'Nudge the exposure up slightly', 'Retake and compare']),
      pf(L, M, 'i4', 'Name the small-light scene.', 1, '💡', 'one small lamp, big dark room', 'lavender', ['Dim scene', 'Overexposed', 'Panorama', 'Timelapse'], 0),
      sb(L, M, 'i5', 'Sort symptoms by direction.', 2, 'Sort each symptom into too bright or too dim.', 'Blown whites and flattening signal too much light; mud, grain and murk signal too little.',
        12, ['Scene is too bright', 'Scene is too dim'], [
          ['Whites clipping on the sinigang', 0],
          ['Faces muddy in a dark corner', 1],
          ['The sky flattened to pure white', 0],
          ['Grainy night market shots', 1],
          ['The menu board glowing too hot', 0],
          ['Food lost in shadow by the wall', 1],
        ]),
      sw(L, M, 'i6', 'Separate good light habits from bad.', 2, 'Swipe each habit to the correct pile.', 'Scouting, checking shadows and moving one step are habits; flash-on-auto in a hall and fighting sources are not.',
        12, 'Good light habit', 'Bad light habit', [
          ['Scout the light before the shoot', true],
          ['Shoot with bulbs fighting the window', false],
          ['Check the shadows after each shot', true],
          ['Rely on the flash across a big dark hall', false],
          ['Move one step to soften harsh sun', true],
        ]),
      sc(L, M, 'i7', 'Pick one source at a birthday dinner.', 2,
        'It is Nanay\'s birthday dinner. The dining room mixes a warm chandelier with blue dusk light from the window, and the photos look strangely colored.',
        'What should you do before the cake arrives?',
        'One source, one color. Kill the chandelier, let the window dusk be the only light, and every face and icing color returns to normal.',
        12, ['Turn off the chandelier and use the window light alone', 'Turn on every light in the house', 'Leave the mix and fix all the colors while editing', 'Shoot only with the flash from across the room'], 0,
        ['Right — subtraction beats addition. One light source means one clean color cast.', 'More sources deepen the color war on every face.', 'Editing cannot fully unmix two fighting colors painted on skin.', 'A weak flash across a room barely reaches — you get a dark photo with a hot spot.']),
      si(L, M, 'i8', 'Spot night-market mistakes.', 2, 'Tap every step in this night-market plan that will fail.', 'Stall bulbs are your friends; long-range zoom and far-away flash are not. Work close and steady.',
        12, [
          ['Stand under the food stall\'s own bulb', false],
          ['Use 5x digital zoom from across the street', true],
          ['Steady your elbows on the stall counter', false],
          ['Tap the skewers to focus', false],
          ['Fire the flash from three meters away', true],
        ]),
      wb(L, M, 'i9', 'Combine steadiness with light.', 2, 'Steady elbows plus nearby light rescue most ___ rooms.', ['dim', 'sparkling', 'empty', 'loud'], 0, 'Dim rooms need both moves together: more light on the subject and a steadier phone for the slower capture.', 10),
      cr(L, M, 'i10', 'Call the fix for a mixed-light gym.', 2, 'How should you reply to Coach Ike?', 'Mixed light loses to subtraction: kill the orange or the blue, and shoot where a single source dominates.',
        12, [['Coach Ike', 'Mixed light na naman sa gym shoot — blue and orange everywhere! Anong play?']],
        ['Kill one light source and shoot where a single color dominates', 'Add two more colors for balance', 'Tell the players to wear gray only'],
        0, ['Yes — one dominant source cleans every skin tone and jersey color at once.', 'More sources mean more mixing, not balance.', 'Uniforms do not change the light; the sources paint the colors.']),
    ],
  },

  {
    id: 'ph-l12-golden-hour-playbook', moduleId: 'm3',
    title: 'Golden Hour Playbook', subtitle: 'Chase the warm hour, plan around the sun.',
    intro: {
      body: 'Golden hour is the warm stretch shortly after sunrise and before sunset, when the sun sits low and the light turns soft, directional and honey-colored. Long shadows stretch across the plaza, hair rims with glow, and even ordinary streets look staged. Direction still rules: face your subject toward the sun for warm, glowing portraits, or put the sun behind them for rim light and silhouettes. Plan like a pro — check the sunset time, arrive forty-five minutes early, shoot your key frames while the light is rich, and keep shooting through blue hour, when the sky cools and the city lights come alive, like Manila Bay at dusk.',
      cards: [
        card('Golden hour is the warm stretch shortly after sunrise and before sunset.', 'sparkles'),
        card('A low sun means long shadows, glowing rims and depth that noon never gives.', 'planet', { kind: 'timeline', blocks: [{ label: 'Sun drops low' }, { label: 'Shadows stretch' }, { label: 'Faces glow warm' }] }),
        card('Face the sun for silhouettes; turn your subject slightly for glowing portraits.', 'swap-horizontal'),
        card('After sunset, the blue hour brings cool skies and bright city lights.', 'time'),
      ],
    },
    objectives: ['Plan shoots around sunrise and sunset light', 'Expose for warm, backlit golden-hour scenes'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Define golden hour timing.', 1, 'When is golden hour?', 'The sun sits low and warm right after sunrise and again before sunset — those are the golden hours.',
        10, ['Shortly after sunrise and before sunset', 'At high noon', 'Only at midnight', 'During heavy rain'], 0),
      pf(L, M, 'q2', 'Name the warm low-sun hour.', 1, '🌅', 'sunset glow at Manila Bay', 'coral', ['Golden hour', 'High noon', 'Blue hour', 'Flash'], 0),
      mc(L, M, 'q3', 'Explain the golden-hour glow.', 2, 'Why do golden hour portraits glow?', 'Low, warm sun travels through more air, arrives soft and directional, and wraps faces in honey-colored light.',
        12, ['The low warm sun wraps subjects in soft directional light', 'The air is cooler so people relax', 'The camera secretly adds a sunset filter', 'The streets are emptier at that hour'], 0),
      wb(L, M, 'q4', 'Name the twilight after sunset.', 1, 'After sunset, the ___ hour brings blue tones and city lights.', ['blue', 'golden', 'noisy', 'white'], 0, 'Blue hour follows golden hour: the sky cools to deep blue while lamps and signage pop against it.', 10),
      mc(L, M, 'q5', 'Balance silhouette against a lit face.', 3, 'Shooting into the sunset, your friend is a full silhouette but you want a little light on the face. Best move?', 'Stepping sideways drops the sun behind a shoulder instead of the head — the sky still glows and the face catches grazing light.',
        12, ['Step sideways so the sun sits just behind one shoulder', 'Slide the exposure all the way up', 'Zoom in with 5x digital zoom', 'Wait for high noon and try again'], 0),
      mp(L, M, 'i1', 'Match hour terms to their light.', 2, 'Match each term to the light it names.', 'Golden hour is warm low sun; blue hour is cool twilight; and where the sun sits changes the whole mood.',
        12, [['golden hour', 'warm low sun after sunrise or before sunset'], ['blue hour', 'cool twilight when city lights pop'], ['sun position', 'the dial that changes a scene\'s whole mood']]),
      tf(L, M, 'i2', 'Shoot the key frames early.', 2, 'Golden hour light changes fast, so shoot your key frames early in the hour.', 'The sun drops quickly. Frames you postpone to the last minutes get shot in twilight, not gold.', 10, true),
      os(L, M, 'i3', 'Plan a golden-hour session in order.', 2, 'Arrange the golden-hour session plan in the correct order.', 'Check the sunset time, arrive early to scout, open with warm wide scenes, move closer as the sun drops, and finish with silhouettes.',
        15, ['Check sunset time and arrive 45 minutes early', 'Scout your spot facing the light', 'Start with warm wide scenes', 'Move closer as the sun drops', 'Finish with silhouettes at the horizon']),
      pf(L, M, 'i4', 'Name the city-lights twilight.', 1, '🌆', 'city lights on, deep blue sky', 'sky', ['Blue hour', 'Golden hour', 'High noon', 'Flash'], 0),
      sb(L, M, 'i5', 'Sort moves by time of day.', 3, 'Sort each move into the hour it belongs to.', 'Golden hour rewards silhouettes, rims and long shadows; noon rewards shade-hunting and diffusion.',
        12, ['Golden hour move', 'Noon move'], [
          ['Warm rim light on hair', 0],
          ['Hunt open shade for portraits', 1],
          ['Silhouettes along the baywalk', 0],
          ['Short crisp shadows overhead', 1],
          ['Long shadows across the plaza', 0],
          ['Diffuse with a curtain indoors', 1],
        ]),
      sw(L, M, 'i6', 'Separate golden-hour facts from myths.', 2, 'Swipe each claim to truth or myth.', 'Golden hour is real and specific: low warm sun, long shadows, fast-changing — but short and directional, not endless.',
        12, 'Golden hour truth', 'Golden hour myth', [
          ['The sun sits low and warm', true],
          ['It lasts three easy hours', false],
          ['Backlight makes glowing rims', true],
          ['Every direction looks the same', false],
          ['Shadows stretch long across the ground', true],
          ['It only happens at the beach', false],
        ]),
      sc(L, M, 'i7', 'Set a realistic meeting time.', 2,
        'You promise a friend golden hour portraits at Luneta on Saturday. Sunset is at 6:10pm. When should you meet — and why?',
        'Pick the meeting time that serves the light.',
        'Meeting before sunset gives you scouting time and the full warm window. Arriving at sunset means the golden light is already leaving.',
        12, ['Meet around 5:20pm to scout and shoot through the whole glow', 'Meet exactly at 6:10pm when the sun sets', 'Meet at 3:30pm while the sun is high and hot', 'Meet at 7:30pm when it is fully dark'], 0,
        ['Right — the fifty minutes buy you a scouted spot and the richest light of the day.', 'At sunset the light is ending; you would shoot the aftermath, not the gold.', 'Mid-afternoon is harsh and shadowless — the opposite of golden hour.', 'By 7:30pm only the blue hour remains: cool, dark and city-lit.']),
      si(L, M, 'i8', 'Spot weaknesses in a sunset plan.', 2, 'Tap every line in this baywalk plan that weakens the session.', 'Early arrival, western facing and steady shooting through the phases make a sunset session work.',
        12, [
          ['Arrive 45 minutes before sunset', false],
          ['Face the western sky for the warm light', false],
          ['Shoot one frame and pack up immediately', true],
          ['Turn slightly to avoid full lens flare', false],
          ['Keep shooting through the blue hour', false],
        ]),
      wb(L, M, 'i9', 'Name what low sun does to streets.', 1, 'A low golden sun turns simple streets into ___ scenes.', ['glowing', 'flashing', 'frozen', 'empty'], 0, 'Warm, directional light adds depth and glow that overhead sun flattens away.', 10),
      cr(L, M, 'i10', 'Give timing advice in chat.', 2, 'How should you reply to Aileen?', 'The playbook is timing: arrive before sunset, shoot the gold, then stay through the blue hour for the lights.',
        12, [['Aileen', 'Mag-shoot ako ng baywalk sunset bukas — anong oras ang best?']],
        ['Arrive about 45 minutes before sunset and stay through blue hour', 'Arrive exactly when the sun touches the sea', 'Arrive at noon for the brightest light'],
        0, ['Yes — early arrival catches the full golden slide and the cool city-lights finish.', 'At touchdown the gold is nearly over; you get minutes, not the hour.', 'Noon sun is harsh and flat — the opposite of what the baywalk needs.']),
    ],
  },

  {
    id: 'ph-l13-event-coverage', moduleId: 'm4',
    title: 'Covering Events and Fiestas', subtitle: 'One plan, every big moment covered.',
    intro: {
      body: 'Events are beautifully chaotic, so photographers work from a plan. The night before: charge the phone fully, clear storage, and wipe the lens. On arrival, early: scout the venue for light and clean backgrounds, then write a five-line shot list — arrivals, program highlights, crowd reactions, small details, and the group photo. During the program, hold positions near the action with a tidy background, and let candids come to you: real laughs caught quietly carry the whole day. One-time moments like the candle blowing get framed early and held steady. End with the full group shot and check every face before you lower the phone.',
      cards: [
        card('Prep the night before: full battery, cleared storage, wiped lens.', 'checkmark-circle', { kind: 'steps', steps: [{ label: 'Charge 100%' }, { label: 'Clear storage' }, { label: 'Wipe lens' }] }),
        card('Write a five-line shot list — arrivals, program, reactions, details, group photo.', 'clipboard'),
        card('Arrive early, scout clean backgrounds, and let moments come to you.', 'map'),
        card('Candids — real laughs caught quietly — carry the story of the day.', 'heart'),
      ],
    },
    objectives: ['Build a simple shot list for events', 'Anticipate one-time moments instead of chasing them'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Prep the right gear the night before.', 1, 'What should you prepare the night before a fiesta shoot?', 'Full battery, free storage and a clean lens — the three failures that ruin event shoots are all preventable at home.',
        10, ['Full battery, free storage, wiped lens', 'A brand-new phone', 'Ten extra lenses', 'A bigger folding chair'], 0),
      pf(L, M, 'q2', 'Name the unposed moment.', 1, '🎊', 'confetti and laughing crowd', 'coral', ['Candid moment', 'Product shot', 'Timelapse', 'Panorama'], 0),
      mc(L, M, 'q3', 'Choose a working position.', 2, 'During the program, where should you position yourself?', 'Near the action with a clean background angle — close enough for faces, tidy enough behind them.',
        12, ['Near the action with a clean background angle', 'Far behind the tallest tent', 'Always dead center in the loudest crowd', 'Outside the gate the whole time'], 0),
      wb(L, M, 'q4', 'Name the tool that keeps you calm.', 1, 'A shot ___ keeps you calm when the event gets busy.', ['list', 'filter', 'flash', 'selfie'], 0, 'A short shot list is a calm checklist: when chaos spikes, you already know what to catch next.', 10),
      mc(L, M, 'q5', 'Protect one-time moments.', 2, 'The candle blowing happens once. How do you avoid missing it?', 'Frame the table before the song ends and hold steady through the moment — anticipation beats reaction.',
        12, ['Frame the table early and hold steady through the moment', 'Scroll your gallery while waiting', 'Shoot the table after it is over', 'Rely on remembering the moment later'], 0),
      mp(L, M, 'i1', 'Match event terms to meanings.', 2, 'Match each event term to what it means.', 'A shot list is the plan, candids are the unposed catches, and the group photo gathers everyone.',
        12, [['shot list', 'a short checklist of must-catch moments'], ['candid', 'an unposed, real reaction caught quietly'], ['group photo', 'everyone gathered, every face checked']]),
      tf(L, M, 'i2', 'Check faces right after groups.', 1, 'Checking every face right after a group shot saves painful retakes.', 'One glance catches the closed eyes before everyone disperses — retakes get exponentially harder later.', 10, true),
      os(L, M, 'i3', 'Order the event coverage flow.', 2, 'Arrange the event coverage flow in the correct order.', 'Prep, scout early, work the list during the program, catch candids between parts, close with the group photo.',
        15, ['Charge up and clear storage', 'Arrive early and scout backgrounds', 'Work the shot list during the program', 'Catch candids between program parts', 'End with the full group photo']),
      pf(L, M, 'i4', 'Name the everyone-in frame.', 1, '👨‍👩‍👧‍👦', 'everyone squeezed, say cheese', 'yellow', ['Group photo', 'Selfie', 'Timelapse', 'Candid'], 0),
      sb(L, M, 'i5', 'Sort tasks by phase.', 2, 'Sort each task into before or during the event.', 'Prep happens at home; moments happen live. Mixing the two costs you both.',
        12, ['Before the event', 'During the event'], [
          ['Charge the phone fully', 0],
          ['Catch lola\'s laugh at the program', 1],
          ['Clear old videos for storage', 0],
          ['Shoot the pabitin scramble', 1],
          ['Wipe the lens clean', 0],
          ['Grab the candle blow-out', 1],
        ]),
      sw(L, M, 'i6', 'Separate pro moves from rookie moves.', 2, 'Swipe each habit to the correct pile.', 'Pros position early, mind backgrounds and keep moving; rookies camp in one spot and review instead of shooting.',
        12, 'Pro move', 'Rookie move', [
          ['Arrive early to scout light and angles', true],
          ['Shoot from beside the speaker all night', false],
          ['Check backgrounds before each frame', true],
          ['Review one photo the whole program', false],
          ['Move for a cleaner angle', true],
          ['Wait at the gate the whole time', false],
        ]),
      sc(L, M, 'i7', 'Adapt when the plan breaks.', 3,
        'Your shot list says "crowd reactions", but the pabitin is collapsing right now with kids swarming — and lola is watching from the shade.',
        'What do you shoot right now?',
        'The shot list serves the moment, not the reverse. One-time action beats any checklist line — catch the scramble.',
        12, ['Shoot the pabitin scramble — one-time moments beat the list', 'Stop and edit older photos instead', 'Leave early to set up the group photo', 'Film the ceiling while you think'], 0,
        ['Right — the list is a safety net, not a cage. Live moments never repeat.', 'Editing old photos while history collapses in front of you is the classic rookie loss.', 'Leaving now forfeits both the scramble and the calm you already scouted.', 'The ceiling is not the story; the collapsing pabitin is.']),
      si(L, M, 'i8', 'Spot coverage-plan mistakes.', 2, 'Tap every line in this event plan that will fail.', 'Prep and scouting win events. One-corner shooting and waiting for tags lose them.',
        12, [
          ['Charge to 100% and bring a power bank', false],
          ['Shoot the whole event from one corner at 0.5x', true],
          ['Scout a clean-background angle early', false],
          ['Clear storage the night before', false],
          ['Wait for someone to tag you the group photo', true],
        ]),
      wb(L, M, 'i9', 'Name the unposed prize.', 1, 'Real laughs caught quietly make the best ___ shots.', ['candid', 'posed', 'flashy', 'empty'], 0, 'Candids hold the truth of the day — the reactions nobody performed for the camera.', 10),
      cr(L, M, 'i10', 'Set first actions on arrival.', 2, 'How should you reply to Ate Chona?', 'On arrival the order is light, backgrounds, then shot list — coverage is a plan, not a scramble.',
        12, [['Ate Chona', 'Saturday na ang fiesta, ikaw ang photographer. Anong una mong gagawin pagdating?']],
        ['Scout the light and backgrounds, then set your shot list', 'Post a selfie at the gate first', 'Wait for the program to end before shooting'],
        0, ['Yes — scouting light and backgrounds first makes every later frame cleaner.', 'The gate selfie covers nobody\'s fiesta.', 'By program\'s end the candid day is already gone.']),
    ],
  },

  {
    id: 'ph-l14-selling-photos-online', moduleId: 'm4',
    title: 'Photos That Sell Online', subtitle: 'Clean light, clean background, clear details.',
    intro: {
      body: 'Online buyers judge with their thumbs, and photos do the selling. The hero shot — first photo in a listing — shows the whole item alone on a plain, bright background, filling the frame. Shoot beside a window so colors stay true; a warm bulb can paint a white shirt yellow, and buyers refund what surprises them. Then add the supporting cast: side and back shots, a close-up of the label, and an honest close-up of any flaw — a scratch or a run builds more trust than hiding it. Finish with a size reference: the bag beside a tape measure answers the question every buyer asks. Five to seven honest photos beat thirty filtered ones.',
      cards: [
        card('The hero shot: whole item, plain background, bright even light.', 'image'),
        card('Shoot beside a window so the colors buyers see are the colors you sent.', 'home'),
        card('Add side, back and close-up detail shots — including honest flaws.', 'search'),
        card('A tape measure or A4 paper beside the item answers size questions instantly.', 'pricetag'),
      ],
    },
    objectives: ['Shoot product photos buyers trust', 'Show size, texture and flaws honestly'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Define the hero shot.', 1, 'What should the first photo in a listing be?', 'The whole item on a clean, bright background — buyers decide from the thumb-stopping first frame.',
        10, ['The whole item on a clean, bright background', 'A random lifestyle collage', 'A text-heavy price banner', 'The darkest angle for mood'], 0),
      pf(L, M, 'q2', 'Name the clean listing shot.', 1, '📦', 'item alone on white cloth', 'mint', ['Product shot', 'Selfie', 'Panorama', 'Timelapse'], 0),
      mc(L, M, 'q3', 'Justify the honest flaw shot.', 2, 'Why photograph the item\'s flaw — a scratch, a run — up close?', 'Honest detail shots set expectations; buyers who see the truth do not feel tricked when the parcel arrives.',
        12, ['Buyers trust honest listings and return less', 'Flaws make items look cheaper on purpose', 'It cleverly hides the flaw', 'The selling app requires it by law'], 0),
      wb(L, M, 'q4', 'Keep colors true at the window.', 1, 'Shoot beside a window so colors stay ___.', ['true', 'dark', 'neon', 'hidden'], 0, 'Daylight renders color honestly; mixed bulbs paint casts that surprise buyers at delivery.', 10),
      mc(L, M, 'q5', 'Answer size questions with a photo.', 2, 'You are selling a jacket and buyers keep asking for the size. Best photo answer?', 'A flat-lay beside a tape measure or an A4 sheet answers size at a glance — no chat needed.',
        12, ['Lay it flat beside a tape measure or A4 sheet', 'Zoom the collar and hope', 'Shoot it worn at night', 'Skip it and let buyers guess'], 0),
      mp(L, M, 'i1', 'Match listing terms to shots.', 2, 'Match each listing term to the photo it names.', 'The hero shot opens, detail shots prove condition, and size references close the questions.',
        12, [['hero shot', 'first photo: whole item on a clean background'], ['detail shot', 'close-up of texture, label or flaw'], ['size reference', 'a common object that shows scale']]),
      tf(L, M, 'i2', 'Warn against heavy filters.', 1, 'Heavy filters can make the delivered item look different from the photos.', 'Filters shift color and texture. When the parcel looks different from the listing, trust collapses and refunds follow.', 10, true),
      os(L, M, 'i3', 'Order the listing shoot.', 2, 'Arrange the product-listing shoot in the correct order.', 'Clean everything, set the window light, take the hero shot, add the angles and details, then the size reference.',
        15, ['Clean the item and the backdrop', 'Set it near a bright window', 'Shoot the straight-on hero shot', 'Add side, back and detail shots', 'Include a size reference photo']),
      pf(L, M, 'i4', 'Name the scale answer.', 1, '📏', 'tape measure beside the bag', 'yellow', ['Size reference', 'White balance', 'Flash', 'Crop'], 0),
      sb(L, M, 'i5', 'Sort listing choices.', 2, 'Sort each choice into must-have or mistake.', 'Bright, plain and honest sell; dark, busy and filtered repel.',
        12, ['Listing must-have', 'Listing mistake'], [
          ['Bright, even light', 0],
          ['A dark, blurry corner shot', 1],
          ['A plain, clean background', 0],
          ['A busy bed as the backdrop', 1],
          ['A close-up of the actual flaw', 0],
          ['A heavy color filter', 1],
        ]),
      sw(L, M, 'i6', 'Separate magnets from repellents.', 2, 'Swipe each photo habit to the correct pile.', 'Buyers magnetize to whole, true, honest frames — and bounce off thumbs, neon and hidden damage.',
        12, 'Buyer magnet', 'Buyer repellent', [
          ['The whole item inside the frame', true],
          ['A thumb over the product', false],
          ['True-to-life colors', true],
          ['Neon saturation on the fabric', false],
          ['An honest close-up of the scratch', true],
          ['Hiding the torn strap', false],
        ]),
      sc(L, M, 'i7', 'Diagnose a color complaint.', 2,
        'Kuya sells capiz wall decor. A buyer messages: "Kulay iba sa pics — greenish ang dumating!" The listing photos were taken at night under a warm bulb.',
        'What most likely went wrong — and what is the fix?',
        'The warm bulb painted a color cast, so the capiz photographed warmer than reality. Reshooting in window daylight shows the true color.',
        12, ['The bulb colored the shots — reshoot beside a window in daylight', 'The buyer\'s screen is broken', 'Add a stronger filter to match the complaint', 'Raise the price to cover the returns'], 0,
        ['Yes — daylight is the reference. Listing photos taken in window light match what arrives.', 'Blaming screens does not change the cast the bulb painted into the files.', 'A filter stacks another lie on top of the first one.', 'Pricing cannot fix a photo that misrepresents the product.']),
      si(L, M, 'i8', 'Spot listing-shoot mistakes.', 2, 'Tap every step in this listing plan that will hurt sales.', 'Clean items, window light, plain backdrops and honest flaws build buyer trust.',
        12, [
          ['Wipe the dust off the item', false],
          ['Shoot beside the window mid-morning', false],
          ['Leave last night\'s dinner plates behind the vase', true],
          ['Photograph the small chip on the rim', false],
          ['Take only one photo for the whole listing', true],
        ]),
      wb(L, M, 'i9', 'Name the backdrop rule.', 1, 'A ___ backdrop keeps every buyer\'s eyes on the item.', ['plain', 'busy', 'neon', 'dark'], 0, 'Plain backdrops make the item the only subject — nothing competes for the thumb-tap.', 10),
      cr(L, M, 'i10', 'Turn a stalled listing around.', 2, 'How should you reply to Nay Vista?', 'Her planters are fine; the photos are not. Window light, plain background, full frame — the listing photographs itself after that.',
        12, [['Nay Vista', 'Anak, walang bumibili ng planters ko. Pics ko kasi madilim, sa kusina ko pa kinuha.']],
        ['Reshoot beside a window on a plain background with the planter filling the frame', 'Repaint all the planters a brighter color', 'Lower the price to almost nothing'],
        0, ['Yes — light, backdrop and framing are the three fixes every online listing needs first.', 'Paint changes the product, not the photo quality buyers judge.', 'Nearly-free prices still need photos that show what arrives.']),
    ],
  },

  {
    id: 'ph-l15-choosing-best-shots', moduleId: 'm4',
    title: 'Choosing Your Best Shots', subtitle: 'Shoot many, show few — choose like an editor.',
    intro: {
      body: 'Amateurs show everything; editors choose. Culling happens in passes. Pass one deletes technical failures: blur, closed eyes, fingers over the lens, accidental pocket shots. Pass two keeps only one winner per scene — usually the sharpest frame with the best light and the truest expression. Pass three sequences the survivors so they read in order: wide to set the place, mid to show the moment, detail to close with feeling. A set of ten strong photos outshines a folder of two hundred near-duplicates, and cutting your own work — even frames you sweated for — is the discipline that separates galleries from noise.',
      cards: [
        card('Culling is cutting a shoot down to its strongest frames.', 'funnel'),
        card('Pass one: delete blur, blinks and accidental pocket shots.', 'close-circle'),
        card('Keep one winner per scene — the sharpest frame with the best light.', 'star'),
        card('Sequence wide, then mid, then detail so the set reads like a story.', 'layers'),
      ],
    },
    objectives: ['Cull a shoot down to the strongest frames', 'Sequence photos so a set reads in order'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Define the first culling pass.', 1, 'What does the first culling pass remove?', 'Technical failures — blur, blinks, fingers and accidents go first.',
        10, ['Blurry and accidental frames', 'All vertical photos', 'Every photo with strangers', 'Your favorite shot'], 0),
      pf(L, M, 'q2', 'Call the frame a keeper.', 1, '⭐', 'sharp eyes, clean frame', 'mint', ['Keeper', 'Delete', 'Re-edit', 'Re-shoot'], 0),
      mc(L, M, 'q3', 'Choose between sharp and rare.', 3, 'Two frames of the same jump: one sharp with better light, one blurry but a rarer expression. For a client gallery you usually pick...', 'Galleries must deliver quality: the sharp frame reads as professional. The blurry one survives only if the moment is truly once-ever.',
        12, ['The sharp, well-lit frame', 'Always the blurry one, for authenticity', 'Both, always', 'Neither — delete the whole scene'], 0),
      wb(L, M, 'q4', 'Define culling plainly.', 1, 'Culling means keeping the best and ___ the rest.', ['dropping', 'printing', 'framing', 'selling'], 0, 'Culling is subtraction with judgment: the best stay, the rest go.', 10),
      mc(L, M, 'q5', 'Order a birthday gallery.', 2, 'What is the strongest order for a birthday gallery?', 'Wide setup, then the key moments, then a closing detail — viewers get place, story, feeling.',
        12, ['Wide setup, key moments, then a closing detail', 'Random shuffle for surprise', 'All detail close-ups first', 'Sorted by file size'], 0),
      mp(L, M, 'i1', 'Match editing-room terms.', 2, 'Match each term to its meaning.', 'Culling cuts, selects are the shortlist, and sequencing orders them to read smoothly.',
        12, [['culling', 'cutting a shoot down to the best frames'], ['selects', 'the shortlist you actually share'], ['sequencing', 'ordering photos so they read smoothly']]),
      tf(L, M, 'i2', 'Refuse to show everything.', 1, 'Showing all 300 photos makes your work look stronger.', 'Volume dilutes. Ten strong frames read as skill; three hundred read as an unedited camera roll.', 10, false),
      os(L, M, 'i3', 'Order the culling workflow.', 2, 'Arrange the culling workflow in the correct order.', 'Delete failures, keep one winner per scene, compare finalists, cut to the best ten to fifteen, then sequence.',
        15, ['Delete blur, blinks and accidents', 'Keep only one winner per scene', 'Compare finalists for light and story', 'Cut the set to your best 10-15', 'Sequence wide to mid to detail']),
      pf(L, M, 'i4', 'Call the frame for deletion.', 1, '🗑️', 'shake-blurred, eyes closed', 'coral', ['Delete', 'Keep', 'Post', 'Print'], 0),
      sb(L, M, 'i5', 'Sort keepers from cuts.', 2, 'Sort each frame into keeper or cut.', 'Sharp eyes, clean backgrounds and good light stay; obstruction, blinks and accidents go.',
        12, ['Keeper', 'Cut'], [
          ['Sharp eyes, a real smile', 0],
          ['A finger over the corner', 1],
          ['Clean background, good light', 0],
          ['A half-blink mid-shot', 1],
          ['An accidental pocket frame', 1],
          ['Golden hour glow on faces', 0],
        ]),
      sw(L, M, 'i6', 'Pick frames like an editor.', 2, 'Swipe each frame to pick or drop.', 'Editors reward sharpness, uniqueness and story; duplicates and test shots waste the viewer\'s time.',
        12, 'Pick this frame', 'Drop this frame', [
          ['Tissue-sharp detail of the weave', true],
          ['The same scene, darker and soft', false],
          ['The laugh between poses', true],
          ['A duplicate of the exact same angle', false],
          ['The wide shot that sets the place', true],
          ['A test shot of the ceiling', false],
        ]),
      sc(L, M, 'i7', 'Fix a coverage gap properly.', 3,
        'Your palengke story has three strong wide shots but not one food detail. The story feels hollow.',
        'What is the right move?',
        'Coverage beats settling. Going back for the missing detail completes the story; faking it with a heavy crop degrades quality.',
        12, ['Go back and shoot the missing detail shot', 'Post the wides only and apologize', 'Crop a wide shot heavily to fake a detail', 'Copy a detail photo from the internet'], 0,
        ['Right — one more visit with a checklist fills the hole honestly.', 'A story missing its close reads unfinished, apology or not.', 'A heavy crop of a wide shot turns mushy and fake at detail size.', 'Borrowed photos are neither yours nor of your market.']),
      si(L, M, 'i8', 'Spot sequencing mistakes.', 2, 'Tap every line in this gallery plan that weakens the sequence.', 'A sequence needs variety, an opening that sets place, and an ending that lands — not ten clones and a test shot.',
        12, [
          ['Start with a wide of the plaza', false],
          ['Ten near-identical group jumps in a row', true],
          ['One strong detail of the walis', false],
          ['End mid-story with a random test shot', true],
        ]),
      wb(L, M, 'i9', 'Recall the gallery rhythm.', 2, 'A gallery reads best from wide to ___ to detail.', ['mid', 'tall', 'loud', 'back'], 0, 'Wide sets the place, mid carries the action, detail closes with texture and feeling.', 10),
      cr(L, M, 'i10', 'Coach a friend sending 200 photos.', 2, 'How should you reply to Sir Rico?', 'Nobody views 200 photos. Cull to the strongest fifteen or twenty and sequence them wide to detail.',
        12, [['Sir Rico', 'Boss, 200 photos ko sa induction. Ipapadala ko na lahat?']],
        ['Cull to your best 15-20 and sequence them before sending', 'Send all 200 — more is more', 'Rename the files and send them as-is'],
        0, ['Yes — a culled, sequenced set respects the viewer and looks twice as professional.', 'Two hundred photos buries your fifteen best inside noise.', 'Renaming does not edit; the pile stays a pile.']),
    ],
  },

  {
    id: 'ph-l16-sharing-portfolio', moduleId: 'm4',
    title: 'Building a Simple Portfolio', subtitle: 'Ten great photos beat a hundred good ones.',
    intro: {
      body: 'A portfolio is your best eight to twelve photos, chosen to speak in one voice. Start from your culling winners and drop anything off-theme: if the set is warm street scenes, the random product shots wait in another album. Order the survivors for a smooth ride, then caption each with a place and a reason — "Manila Bay, 6pm, the last warm minute before blue hour" makes a viewer stay. Share where your audience already is, as one album or a grid, and ask two friends a specific question: which two photos are weakest, and why? Update every few months. A portfolio is a living shelf, not a museum.',
      cards: [
        card('A portfolio is eight to twelve photos — not everything you have ever shot.', 'albums'),
        card('One theme or consistent look makes a small set feel intentional.', 'color-palette'),
        card('Short captions — a place, a moment, a why — make photos linger.', 'pencil'),
        card('Ask for specific feedback: which two are weakest, and why?', 'chatbubbles'),
      ],
    },
    objectives: ['Curate a small, consistent portfolio', 'Caption work and gather specific feedback'],
    questions: (L, M) => [
      mc(L, M, 'q1', 'Size the starter portfolio.', 1, 'How many photos should a starter portfolio show?', 'Eight to twelve of your absolute best — small enough to view, strong enough to impress.',
        10, ['8-12 of your absolute best', 'Every photo you own', 'Only selfies', 'Screenshots of other people\'s work'], 0),
      pf(L, M, 'q2', 'Name the curated set.', 1, '🖼️', 'best frames, one consistent look', 'sky', ['Portfolio', 'Screenshot', 'Timelapse', 'Selfie'], 0),
      mc(L, M, 'q3', 'Write a caption that lands.', 2, 'Which caption works hardest for a golden hour baywalk shot?', 'Place plus moment plus meaning: "Manila Bay, 6pm — the last warm minute before blue hour" gives the photo a story.',
        12, ['"Manila Bay, 6pm — the last warm minute before blue hour"', '"Pic of the day lol"', 'No caption at all', 'A full paragraph of camera settings only'], 0),
      wb(L, M, 'q4', 'Name what unifies a portfolio.', 2, 'A portfolio gains power from a consistent ___ or look.', ['theme', 'battery', 'filter brand', 'camera price'], 0, 'A theme turns eight photos into one statement; mixing every style turns it into eight strangers.', 10),
      mc(L, M, 'q5', 'Ask feedback that teaches.', 2, 'What is the best way to ask a friend for feedback?', '"Which two are weakest, and why?" — specific, answerable, and aimed at improvement.',
        12, ['"Which two photos are weakest, and why?"', '"Like my photos please"', 'Ask nobody at all', '"Is my camera expensive enough?"'], 0),
      mp(L, M, 'i1', 'Match portfolio terms.', 2, 'Match each portfolio term to its meaning.', 'The portfolio is the curated set, captions add context, and consistency ties the look together.',
        12, [['portfolio', 'a small set of your very best work'], ['caption', 'a short line adding place or story'], ['consistency', 'one look that ties the set together']]),
      tf(L, M, 'i2', 'Keep the portfolio on one voice.', 2, 'A portfolio should mix every style you have ever tried.', 'Mixed styles read as indecision. One consistent voice reads as identity — save experiments for practice folders.', 10, false),
      os(L, M, 'i3', 'Order the portfolio build.', 2, 'Arrange the portfolio-building steps in the correct order.', 'Cull to the top ten, drop stragglers, order the ride, caption with places, then share and ask specific feedback.',
        15, ['Cull to your top ten keepers', 'Drop off-theme stragglers', 'Order them for a smooth ride', 'Write one-line captions with places', 'Share one album and ask two friends for specific feedback']),
      pf(L, M, 'i4', 'Name the line under the photo.', 1, '💬', 'one line under the photo', 'lavender', ['Caption', 'Filter', 'Flash', 'Crop'], 0),
      sb(L, M, 'i5', 'Sort portfolio candidates.', 2, 'Sort each frame into portfolio-ready or not yet.', 'Ready means sharp, lit and on theme; not yet means any test shot, blur or stray.',
        12, ['Portfolio-ready', 'Not yet'], [
          ['Sharp, well-lit, on-theme', 0],
          ['A slightly blurry market shot', 1],
          ['A consistent warm street series', 0],
          ['Random screenshots', 1],
          ['A test shot of the ceiling', 1],
          ['Strong baywalk silhouettes', 0],
        ]),
      sw(L, M, 'i6', 'Judge captions like an editor.', 2, 'Swipe each caption to the correct pile.', 'Working captions add a place, a person or a why; fading captions shrug.',
        12, 'Caption that works', 'Caption that fades', [
          ['"Golden hour, Manila Bay — 6:04pm"', true],
          ['"idk just a pic"', false],
          ['"Lola\'s hands — 40 years of pandesal"', true],
          ['"1/125 f2.0 iso100 only"', false],
          ['"Fiesta morning, our barangay"', true],
        ]),
      sc(L, M, 'i7', 'Split a mixed-looking album.', 2,
        'Your shared album mixes bright pastel food shots with dark moody street scenes, and viewers say it feels scattered.',
        'What is the strongest fix?',
        'Split by voice: two themed albums let each look speak clearly. Forcing unity with louder filters only mixes the mess further.',
        12, ['Make two themed albums instead of one mixed set', 'Post everything in one feed anyway', 'Delete photography from your life', 'Add louder filters to force unity'], 0,
        ['Right — curation by theme is the portfolio skill: each album now has one voice.', 'One feed of two voices keeps the scatter the viewers noticed.', 'The photos are fine; the curation is the problem.', 'Louder filters add noise to both voices at once.']),
      si(L, M, 'i8', 'Spot portfolio mistakes.', 2, 'Tap every line in this portfolio plan that weakens it.', 'Keepers only, one theme, short honest captions — quantity padding is the classic portfolio killer.',
        12, [
          ['Only keepers from the last three months', false],
          ['Twelve photos in one street theme', false],
          ['Include the blurry fiesta shot for quantity', true],
          ['Short captions with places', false],
          ['Add twenty vacation selfies to fill space', true],
        ]),
      wb(L, M, 'i9', 'Ask the question that teaches.', 1, 'Ask friends which two photos are ___ and why.', ['weakest', 'sharpest', 'newest', 'expensive'], 0, 'Specific weakness-finding turns friends into editors — and edits into growth.', 10),
      cr(L, M, 'i10', 'Choose prints for the shop.', 2, 'How should you reply to Kuya Val?', 'The portfolio rule holds on paper too: eight to twelve on-theme keepers, captioned, beat a stack of everything.',
        12, [['Kuya Val', 'Ipaprint natin ang portfolio mo sa shop — ilang pics ang ilalagay natin?']],
        ['Pick the best 8-12 on-theme photos with short captions', 'Print all 300 to show effort', 'Print none — photography is over'],
        0, ['Yes — a tight, captioned set is exactly what a portfolio wall or album is for.', 'Three hundred prints bury your twelve best under a paper avalanche.', 'The work is ready; it only needs curation, not surrender.']),
    ],
  },
];

/* ------------------------------ assemble ------------------------------ */
// Idempotency reset: restore the original 8-lesson / 2-module state before
// patching, so re-running never double-appends.
course.lessons = course.lessons.filter((l) => !l.id.startsWith('ph-l09') && !l.id.startsWith('ph-l1'));
for (const l of course.lessons) l.questions = l.questions.slice(0, 7);
course.modules = course.modules.filter((m) => ['m1', 'm2'].includes(m.id));

const findLesson = (id) => course.lessons.find((l) => l.id === id);
const preExistingQIds = new Set(course.lessons.flatMap((l) => l.questions.map((q) => q.id))); // never modified
let appendedCount = 0;

for (const [lessonId, build] of Object.entries(appends)) {
  const lesson = findLesson(lessonId);
  if (!lesson) throw new Error(`missing lesson ${lessonId}`);
  const existingIdx = lesson.questions.length; // 7 -> next appended index
  if (existingIdx !== 7) throw new Error(`${lessonId}: expected 7 existing questions, found ${existingIdx}`);
  const qs = build(lessonId, lesson.moduleId);
  qs.forEach((q, j) => {
    const idx = existingIdx + j; // 7..16
    const expectedLocal = q.type === 'mini_challenge' ? 'xm1' : `i${idx - 4}`;
    if (q.id !== `${lessonId}-${expectedLocal}`) throw new Error(`${lessonId}: id ${q.id} should end -${expectedLocal}`);
  });
  lesson.questions.push(...qs);
  appendedCount += qs.length;
}

let newCount = 0;
for (const spec of newLessons) {
  const L = spec.id;
  const M = spec.moduleId;
  const qs = spec.questions(L, M);
  if (qs.length !== 15) throw new Error(`${L}: expected 15 questions, got ${qs.length}`);
  qs.forEach((q, i) => {
    const expectedLocal = i < 5 ? `q${i + 1}` : q.type === 'mini_challenge' ? 'xm1' : `i${i - 4}`;
    if (q.id !== `${L}-${expectedLocal}`) throw new Error(`${L}: id ${q.id} should end -${expectedLocal}`);
    if (i < 5) {
      (q.answers ?? []).forEach((a, k) => {
        if (a.id !== `${L}-q${i + 1}-a${k}`) throw new Error(`${L}: answer id ${a.id} wrong`);
      });
    }
  });
  course.lessons.push({
    id: spec.id,
    moduleId: spec.moduleId,
    title: spec.title,
    subtitle: spec.subtitle,
    intro: spec.intro,
    objectives: spec.objectives,
    questions: qs,
  });
  newCount += qs.length;
}

course.modules.push({
  id: 'm3',
  title: 'Mastering Light',
  description: 'Go deeper on light: read hard and soft light, direct it around your subject, rescue tricky scenes, and plan shoots around golden hour.',
  accent: 'mint',
  lessons: ['ph-l09-quality-of-light', 'ph-l10-direction-of-light', 'ph-l11-fixing-tricky-light', 'ph-l12-golden-hour-playbook'],
  objectives: [
    'Tell hard light from soft light and choose between them',
    'Direct front, side and back light with intention',
    'Fix backlit, dim and mixed-light scenes on the spot',
    'Plan and shoot golden hour sessions',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: 't-photography', count: 10 }],
  },
});

course.modules.push({
  id: 'm4',
  title: 'Photo Projects',
  description: 'Put your camera to work: cover fiestas and events with a shot plan, shoot product photos that sell online, cull your shoots like an editor, and share a small consistent portfolio.',
  accent: 'lavender',
  lessons: ['ph-l13-event-coverage', 'ph-l14-selling-photos-online', 'ph-l15-choosing-best-shots', 'ph-l16-sharing-portfolio'],
  objectives: [
    'Cover events and fiestas with a simple shot plan',
    'Shoot honest product photos that sell online',
    'Cull and sequence your strongest frames',
    'Build and share a small consistent portfolio',
  ],
  exam: {
    questionCount: 10,
    durationMinutes: 10,
    passScore: 70,
    passBonusXp: 40,
    blueprint: [{ topicId: 't-photography', count: 10 }],
  },
});

/* ------------------------------ self-audit ------------------------------ */
const INTERACTIVE = new Set(['scenario_choice', 'order_steps', 'allocate_budget', 'visual_compare', 'mini_challenge', 'match_pairs', 'sort_buckets', 'true_false', 'word_bank', 'chat_reply', 'swipe_cards', 'spot_the_issue', 'picture_flashcard']);
const CHOICE = new Set(['multiple_choice', 'predict_output', 'missing_code', 'correct_syntax', 'find_error']);
const wc = (s) => String(s ?? '').trim().split(/\s+/).filter(Boolean).length;
const problems = [];
const perLesson = [];

for (const lesson of course.lessons) {
  const qs = lesson.questions;
  const types = {};
  for (const q of qs) types[q.type] = (types[q.type] ?? 0) + 1;
  const mcCount = types.multiple_choice ?? 0;
  let run = 0, worst = 0;
  for (const q of qs) { if (CHOICE.has(q.type)) { run += 1; worst = Math.max(worst, run); } else run = 0; }
  const inter = qs.filter((q) => INTERACTIVE.has(q.type)).length;
  if (qs.length < 15 || qs.length > 20) problems.push(`${lesson.id}: ${qs.length} questions`);
  if (!(types.match_pairs >= 1)) problems.push(`${lesson.id}: no match_pairs`);
  if (!(types.word_bank >= 1)) problems.push(`${lesson.id}: no word_bank`);
  if (!(types.picture_flashcard >= 1)) problems.push(`${lesson.id}: no picture_flashcard`);
  if (!((types.order_steps ?? 0) + (types.sort_buckets ?? 0) + (types.scenario_choice ?? 0) + (types.true_false ?? 0) >= 1)) problems.push(`${lesson.id}: no order/sort/scenario/tf`);
  if (mcCount > 3) problems.push(`${lesson.id}: ${mcCount} MC`);
  if (worst > 2) problems.push(`${lesson.id}: ${worst} choice in a row`);
  if (inter / qs.length < 0.4) problems.push(`${lesson.id}: interactive ${(100 * inter / qs.length).toFixed(0)}%`);
  for (const q of qs) {
    if (preExistingQIds.has(q.id)) continue; // untouched originals: authoring limits not enforced
    if (q.xp < 10 || q.xp > 20) problems.push(`${q.id}: xp ${q.xp}`);
    if (![1, 2, 3].includes(q.difficulty)) problems.push(`${q.id}: difficulty`);
    if (q.type === 'word_bank' && wc(q.sentence) > 12) problems.push(`${q.id}: sentence ${wc(q.sentence)} words`);
    if (q.type === 'picture_flashcard' && q.caption && wc(q.caption) > 8) problems.push(`${q.id}: caption ${wc(q.caption)} words`);
    if (q.type === 'picture_flashcard') for (const a of q.answers) if (wc(a.text) > 3) problems.push(`${q.id}: answer "${a.text}" >3 words`);
    if (q.type === 'swipe_cards' && (q.cards.length < 5 || q.cards.length > 6)) problems.push(`${q.id}: swipe cards ${q.cards.length}`);
    if (q.type === 'chat_reply' && q.options.length !== 3) problems.push(`${q.id}: chat options`);
    if (q.type === 'scenario_choice') {
      for (const a of q.answers) if (!q.consequences[a.id]) problems.push(`${q.id}: missing consequence`);
    }
    if (q.type === 'spot_the_issue') {
      const issues = q.chunks.filter((c) => c.isIssue).length;
      if (issues < 1 || issues > 2) problems.push(`${q.id}: ${issues} issues`);
    }
    if (q.type === 'match_pairs' && (q.left.length < 3 || q.left.length > 4)) problems.push(`${q.id}: pairs ${q.left.length}`);
  }
  const bodyWords = wc(lesson.intro?.body);
  if (bodyWords < 55 || bodyWords > 140) problems.push(`${lesson.id}: intro body ${bodyWords} words`);
  for (const c of lesson.intro?.cards ?? []) {
    if (wc(c.text) > 28) problems.push(`${lesson.id}: card text ${wc(c.text)} words`);
  }
  perLesson.push(`${lesson.id}: ${qs.length}q ${JSON.stringify(types)} inter=${inter}/${qs.length}`);
}

writeFileSync(FILE, JSON.stringify(course, null, 2) + '\n');

const report = {
  courseId: 'photography-fundamentals',
  modules: course.modules.map((m) => ({ id: m.id, lessons: m.lessons })),
  lessonCount: course.lessons.length,
};
writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');

console.log(`appended ${appendedCount} questions to 8 existing lessons; added ${newLessons.length} new lessons (${newCount} questions); total questions = ${course.lessons.reduce((s, l) => s + l.questions.length, 0)}`);
console.log(`report written to ${REPORT}`);
console.log(perLesson.join('\n'));
if (problems.length) {
  console.log('\nSELF-AUDIT PROBLEMS:');
  problems.forEach((p) => console.log('  - ' + p));
  process.exit(1);
}
console.log('SELF-AUDIT: all lesson-level rules satisfied');
