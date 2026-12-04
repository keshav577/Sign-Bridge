# SignBridge – Two-Way AI-Powered Sign Language Communication Platform

SignBridge is an AI-powered communication platform that bridges the gap between hearing and deaf individuals in educational and everyday environments.

## Major Capabilities

1. **Speech-to-Sign Language Translation:**
   - Real-time microphone audio capture and multi-language speech recognition (English & Hindi).
   - Indian Sign Language (ISL) grammar adaptation (Topic-Comment / SOV structure).
   - A signing character whose own arms, wrists and fingers move to perform each sign and fingerspell words (no overlay hands).
   - Comprehensive dictionary covering 150+ ISL signs and the full ISL fingerspelling alphabet (A-Z, 0-9).

2. **Sign Language-to-Text & Speech Translation (upgraded):**
   - Webcam video processed by MediaPipe (two hands, metric 3D landmarks, smoothing).
   - **Steady-hand recognition:** a sign is accepted only when the hand is held still, the same sign wins in 80% of frames, and it is clearly better than the second-best sign. Signs are never guessed while the hand is travelling.
   - **Train panel:** record your own still signs (words and letters) and moving signs (like a wave). The camera learns YOUR hands, saved in the browser (LocalStorage), with Export / Import.
   - **Accuracy check:** a leave-one-recording-out test shows which signs are mixed up.
   - **Sentence builder:** ISL word order is converted into correct English and (approximate) Hindi: tense, questions, negation, articles, "do/does/did", "want to ...". Other possible meanings are offered when the signs are ambiguous, and the sentence can be edited before it is spoken.
   - Text-to-speech output in English (India/US) or Hindi.

3. **Live Communication Mode (Two-Way Bridge):**
   - Concurrent split-screen interface designed for simultaneous communication.
   - **Section A (Hearing Person):** Microphone input translated live into ISL animated signs for the deaf person to watch.
   - **Section B (Deaf Person):** Webcam captures signs, translated into text and spoken aloud for the hearing person to hear.
   - Unified real-time transcript log recording both sides of the conversation.

4. **Conversation History:**
   - Every conversation log has a Save button.
   - Saved conversations are kept in the browser (LocalStorage), and can be viewed, copied, downloaded or deleted.

---

## 1. Prerequisites

| Item | Details |
|------|---------|
| Node.js | Version 18.18 or newer (20 LTS recommended). Download from https://nodejs.org |
| Browser | **Google Chrome** or **Microsoft Edge** (required for Web Speech API and MediaPipe WebAssembly) |
| Hardware | Microphone and Webcam |
| Network | Required for initial package installation, Web Speech service, and CDN model loading |

---

## 2. Installation & Quick Start

Open a terminal inside the `signbridge` directory and execute:

```bash
npm install
npm run dev
```

Open **http://localhost:3000** in your browser. When prompted, grant **microphone** and **camera** permissions.

> **Note on Permissions:** Camera and microphone APIs require a secure context (`http://localhost` or `https://`).

To build for production:

```bash
npm run build
npm start
```

---

## 3. Project Architecture

```text
signbridge/
├── public/
│   ├── logo.png                        App logo
│   ├── character-head.png              The character's face (cropped from avatar-character.png)
│   └── avatar-character.png            Original character artwork (source of the face)
├── src/
│   ├── app/                            Next.js App Router Pages
│   │   ├── layout.js                   Global layout, fonts (Fraunces & DM Sans), theme
│   │   ├── globals.css                 Accessibility-focused 70/20/10 palette styles
│   │   ├── page.js                     Landing page with feature showcase
│   │   ├── dashboard/page.js           Unified navigation & recent transcripts
│   │   ├── speech-to-sign/page.js      Speech to ISL Translation Page
│   │   ├── sign-recognition/page.js    Sign Recognition Page
│   │   ├── live-communication/page.js  Two-Way Live Communication Page
│   │   └── history/page.js             Local Transcript History
│   ├── components/                     Reusable UI & AI Components
│   │   ├── Navbar.jsx                  Global top bar, dark mode switch, mobile menu
│   │   ├── Sidebar.jsx                 Left navigation sidebar
│   │   ├── FeatureCard.jsx             Landing page card component
│   │   ├── CaptionBox.jsx              Shared transcript viewer & history manager
│   │   ├── ISLAvatar.jsx               Playback UI + animation loop for the signing character
│   │   ├── SpeechToSign.jsx            Two-column Speech-to-ISL interface
│   │   ├── SignRecognition.jsx         Camera + sentence builder + speech (uses useSignCamera)
│   │   ├── SignTrainer.jsx             Train panel: record, check accuracy, export / import signs
│   │   └── LiveCommunication.jsx       Concurrent two-way communication bridge
│   └── lib/                            AI Engine & Domain Logic
│       ├── islDictionary.js            150+ ISL signs, grammar reordering (SOV)
│       ├── islFingerSpelling.js        ISL alphabet (A-Z, 0-9) geometric landmark rules
│       ├── signLanguageAI.js           Text -> ISL (speech-to-sign) + re-exports of the recognition modules
│       ├── handFeatures.js             Hand shape / orientation / motion numbers, smoothing, quality gate
│       ├── signClassifier.js           Trained-sign matcher (k-NN + DTW), built-in starter signs, accuracy test
│       ├── signRecognizer.js           Steady-hand pipeline: quality gate, voting, one-sign-one-time, motion cutting
│       ├── sentenceBuilder.js          ISL signs -> correct English / Hindi sentence (+ alternatives)
│       ├── islLexicon.js               Word list: nouns, verbs, adjectives with English and Hindi forms
│       ├── useSignCamera.js            React hook: webcam + tracker + recognizer (used by 2 pages)
│       ├── characterLayout.js          Shared measurements of the character (arm lengths, signing space)
│       ├── characterRig.js             The character itself: body, arms, hands, fingers (SVG, framework-free)
│       ├── signPoses.js                Turns a sign into hand positions, orientation and motion
│       ├── handShapes.js               Finger bends for every hand shape and every fingerspelling letter
│       └── holisticTracker.js          MediaPipe HandLandmarker wrapper (GPU/CPU, frame de-duplication, brightness)
├── package.json                        Project dependencies
├── next.config.mjs                     Next.js configuration
├── tailwind.config.js                  Tailwind CSS configuration
└── postcss.config.mjs                  PostCSS configuration
```

---

## 4. AI & Recognition Architecture

### A. Speech-to-ISL Translation
- **Input:** Captured via Web Speech API in English (India/US) or Hindi.
- **Syntactic Transformation:** Natural English/Hindi statements are parsed and reordered according to Indian Sign Language (ISL) grammar rules (Topic-Comment / Subject-Object-Verb). Articles and copulas ("is", "are", "the") are omitted.
- **Visual Synthesis:** The `ISLAvatar` component shows one character. Its face comes from `public/character-head.png`; its body, arms and hands are drawn and animated in `characterRig.js`. Unsupported vocabulary falls back to ISL fingerspelling.

#### How the character signs (only the character's own hands move)
1. `signPoses.js` reads a sign from the dictionary (hand shape, hand position, movement text) and builds a timeline of poses. A pose says where each palm is, how it is turned (palm towards you, back of hand, edge-on), and how bent every finger is.
2. `handShapes.js` holds the finger bends for each hand shape name (`open`, `fist`, `point`, `v-shape` ...) and for each fingerspelling letter, read from `islFingerSpelling.js`.
3. `characterRig.js` takes each pose and solves the arm like a real arm: the shoulder is fixed, and the elbow is calculated so the wrist reaches the hand. Then each finger is bent joint by joint (knuckle, middle, tip) and the thumb can reach a fingertip (for the O, F and number shapes).
4. Repeating movements written in the dictionary ("wave", "circular", "tap", "shake", "alternate") are added on top, and the character glides from one sign to the next.

Nothing else is drawn over the character: no separate hand, no arrows or badges.

**Honest limits:** the hand positions and shapes come from the dictionary in `islDictionary.js`, and the movement is an approximation. It is a teaching and communication aid, not a certified Indian Sign Language reproduction. Please check the signs with ISL users or an interpreter before relying on them. The character does not use facial expressions or body movement, which real sign languages also use.

To use a different face, replace `public/character-head.png` (232 x 276 px, transparent background, fading out at the bottom).

### B. Sign-to-Text & Speech Recognition

**Pipeline (every camera frame):**
1. **Quality gate** - hand too small, too big or partly outside the picture is ignored, and the screen says what to fix ("move closer", "add light").
2. **Smoothing** - the shaking of the 21 points is reduced.
3. **Steady check** - the hand speed and finger change are measured. While the hand is moving between signs nothing is classified. This removes most random letters.
4. **Voting** - the same sign must win in at least 80% of the frames for about 0.55 s (the "Hold" bar on screen).
5. **Confidence** - the pose must be close to the trained pose AND clearly better than the next sign.
6. **One sign, one time** - holding a sign adds it once. Lower or move the hand to repeat it.
7. **Moving signs** - when moving signs are trained, the movement is cut out of the video and compared with Dynamic Time Warping (speed differences do not matter).

**Features:** finger joint angles, fingertip distances, finger spread, palm direction and 21 normalised points. They do not change with hand size, distance from the camera or screen position. Left hands are mirrored so one training fits both hands.

**Sentence builder:** `buildSentence()` joins fingerspelled letters into words (with "did you mean?" fixes), finds the sentence type, reorders ISL (topic-comment / SOV) into English, conjugates verbs and adds do/does/did, "not", articles and "to". Examples:

| Signs (ISL order) | English |
|---|---|
| YOUR NAME WHAT | What is your name? |
| WATER WANT | I want water. |
| TOMORROW SCHOOL I GO | I will go to school tomorrow. |
| TEACHER MEET WANT | I want to meet the teacher. |
| CLASS START WHEN | When does the class start? |
| BOOK OPEN | Open the book. |

### C. How to train (recommended before a demo)
1. Open **Sign Recognition**, press **Start Camera**, then **Train your signs**.
2. Type a sign name (pick from the list so the sentence builder knows the word), choose **Still** or **Moving**, press **Record**, wait for 3-2-1 and show the sign.
3. Record each sign **3 times** (still) or **5 times** (moving), slightly closer, further and tilted each time.
4. Press **Check accuracy**. If two signs are "mixed up", make their hand shapes more different and record them again.
5. Tick **Use only my trained signs** for the highest accuracy. Use **Export** to keep a backup file.
Training is stored in this browser and is also used on the **Live** page.

### D. Honest limits
- No camera system can promise 100% error-free recognition. This version removes the main causes of errors (guessing while moving, weak matches, flicker) and lets you train for your own hands. Always look at the sentence before relying on it; you can edit it.
- **Best guess mode (on by default):** when no sign is a clear match, the closest one is still added after a slightly longer hold (about 1.3x). Guessed signs appear as dashed chips with "?" so you can spot and remove them. A hand that fits no rule at all still gives no answer. Turn it off in the Train panel ("Give my best guess when unsure") if you prefer "not sure" over guessing.
- Built-in signs (no training needed): words HELLO, HELP, GOOD, PEACE, YOU, OKAY, I LOVE YOU; letters A to Y except J (Fingerspelling mode) and the numbers 1, 3, 4, 5. They are simple hand-shape rules written from the ASL-style one-hand alphabet and have **not been measured on real hands**. The look-alike fists (A S E M N T) and G H K P Q R X are the least reliable; when two letters fit almost equally the app prefers to show "not sure" instead of guessing. **J and Z are drawn in the air**, so they cannot be built in: train them as Moving signs. Your own trained sign always replaces the built-in rule for the same name.
- Real ISL also uses face, head and body movement. Only hands are read here, so question marks and emotions need the "?" sign or editing.
- The Hindi sentence is approximate (masculine forms are used). Check it before using it.
- The pretrained model is not included: training data must come from your own camera.

---

## 5. Design System

The application strictly follows an accessibility-focused **70 / 20 / 10** palette:
- **70% White (`#FFFFFF`):** Page backgrounds and clean cards.
- **20% Grey / Fog (`#D1D5DB`):** Borders, well containers, and secondary interactive elements.
- **10% Black / Ink (`#171717`):** Primary headings, buttons, and navigation accents.
- **Dark Mode Support:** Reversible high-contrast palette toggleable system-wide.


## Speech to Sign: live streaming and sentence queue

- `src/lib/speechStabilizer.js`: turns the browser's constantly revised speech text into stable words. Each word is sent once, so the character never restarts from the first sign.
- `src/lib/useSpeechStream.js`: microphone hook built on the stabilizer. Each spoken sentence has its own key.
- `src/lib/signQueueState.js` and `src/lib/useSignQueue.js`: the sentence queue. One sentence plays at a time, the others wait in order.
- `src/components/SignQueuePanel.jsx`: queue UI with "End & play next", Auto-play toggle, remove, clear and "sign again".
- `ISLAvatar` takes `sentenceKey` and `open`. Signs added to the same sentence continue without restarting. When it runs out of signs while you are still speaking, the character waits and relaxes.
- Typing no longer signs on every keystroke. Press Enter or Sign to add a sentence to the queue.
- Speech fills the sentence box so you can edit it; press Sign (or Enter) to add it to the queue. Nothing is signed until then.

## Accounts, MongoDB history and Contact Us

See **BACKEND_SETUP.md** for the login system, password reset email, MongoDB Atlas setup, environment variables (`.env.example`) and deployment to Render.
