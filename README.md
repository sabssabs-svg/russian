# Russian Practice

A plain black-and-white Russian self-study app: alphabet, spaced-repetition word cards, grammar units, listening, speaking and a daily plan. It runs entirely in the browser, with no server and no account.

## Put it online with GitHub Pages (free, about 5 minutes)

1. Sign in at github.com (create a free account if needed).
2. Click **+** (top right) → **New repository**. Name it `russian`, choose **Public**, tick **Add a README file**, then **Create repository**.
3. On the repository page click **Add file → Upload files**. Unzip `russian-practice.zip` on your computer, open the unzipped folder, select **everything inside it** (including the `data` folder) and drag it onto the page. Click **Commit changes**.
4. Go to **Settings → Pages**. Under **Branch** choose `main` and `/ (root)`, then **Save**.
5. Wait a minute or two and refresh. The page shows your address: `https://YOUR-USERNAME.github.io/russian/`.

Upload from a computer: phone browsers often can't upload folders.
The file `.nojekyll` may be hidden on your computer; it is optional.

## Install it on an Android phone

1. Open the address in **Chrome**.
2. Tap **⋮ → Add to Home screen → Install**.
3. It now opens like an app, full screen, and works offline after the first visit.
4. The first time you tap **Speak** or **Record**, allow the microphone.

For a Russian voice that starts instantly: phone Settings → General management → Text-to-speech → Google engine → install Russian voice data.

## What is different from the version inside Claude

- Voice: your device's Russian voice.
- Speech recognition: Chrome's own recogniser, set to Russian (needs an internet connection).
- Record and compare: in Speaking, **● Record** yourself, then **Compare** plays the model voice followed by your recording.
- Profiles (⚙): Albert and Test are always there; **+ New** adds more, each with its own progress and settings. Any profile can have its progress reset (settings stay). Profiles you added can also be renamed or deleted.
- Progress is saved on that device only. It is not shared between phone and computer, and clearing the browser's site data erases it.

## Updating

Upload the new files over the old ones (Add file → Upload files → Commit). The app picks up the change the next time it is opened online.

## Credits and licences

- Words, stress and glosses: OpenRussian.org dictionary data (github.com/Badestrand/russian-dictionary); ranking from the OpenSubtitles 2018 frequency list (github.com/hermitdave/FrequencyWords). Both CC BY-SA 4.0, so `data/vocab.json` is shared under CC BY-SA 4.0.
- Listening: dialogues and graded stories written for this app; three Chekhov stories (public domain) from the RusLit corpus (github.com/d0rj/RusLit); English translations original.
- Grammar units follow the topic order of three textbooks (Szczepanska; Potapova; Fourman); the explanations and drills are original.
