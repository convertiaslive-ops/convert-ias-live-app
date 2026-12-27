# Convert IAS LIVE Solving

Students sign in with Google, watch the class on one half of the screen and solve on the other. You control every question. Every answer is saved and builds each student's subject-wise analysis.

- Student portal: your address, for example `https://convert-ias-live.onrender.com`
- Admin portal: the same address with `/admin` at the end

---

## Part 1. Put it online (once, about 20 minutes)

### 1A. GitHub
1. Create a free account at github.com.
2. Press **+ > New repository**. Name it `convert-ias-live`, choose **Private**, press **Create repository**.
3. Unzip this package. On the GitHub page click **uploading an existing file**.
4. Open the unzipped folder, press Cmd+A, and drag everything **inside it** onto the page (not the folder itself).
5. Wait for the uploads, press **Commit changes**. `render.yaml` and `server.js` must be visible in the main list.

### 1B. Render
1. Sign up at render.com **with GitHub** and add a payment card.
2. Press **New > Blueprint** and choose `convert-ias-live`.
3. For `ADMIN_PASSWORD` enter a long password of your own. Save it somewhere safe.
4. Apply, and wait until the service says **Live**.
5. Open the address it shows, add `/admin`, sign in and bookmark it.

## Part 2. Turn on Google sign-in (once, about 10 minutes)

1. In your admin portal open **Settings**. Under *Google sign-in*, press **Copy** beside the address.
2. Go to console.cloud.google.com and sign in with the Google account that should own this. Create a project named `Convert IAS`.
3. Search for **Google Auth Platform** and press **Get started**. App name: `Convert IAS LIVE Solving`. Support email: yours. Audience: **External**. Finish.
4. Open **Clients > Create client**. Type: **Web application**.
5. Under **Authorised JavaScript origins** press **Add URI** and paste the address from step 1. No slash at the end. Leave *redirect URIs* empty. Press **Create**.
6. Copy the **Client ID** (it ends with `.apps.googleusercontent.com`). You do not need the client secret.
7. Open **Audience** and press **Publish app**.
8. Back in your admin portal, paste the Client ID and press **Save client ID**. The label changes to **On**.
9. Open the student address in a private window and sign in with a Google account to test.

Google can take a few minutes (sometimes longer) to accept a new address. If you see `origin_mismatch`, the address in step 5 is not exactly the same as the one in your browser.

Until this is done the portal is in practice mode: anyone can enter any name and email. Practice accounts stop working when you save the Client ID.

## Part 3. Upload a test

1. **Tests**: drop your PDF on the box. If answers are in a second PDF, choose both together.
2. The questions, options, answers, explanations and (where printed) subjects are read and saved.
3. Anything doubtful is marked **Check** or **Needs …**. Press *Show only these* and fix them.
4. Use *Change all questions at once* to set subject, time or marks. For a mixed paper, set a subject on a question and press *Use for all below*.

What reads well: PDFs made from Word or a design program, one or two columns, numbered `1.` or `Q.1`, options `(a) (b) (c) (d)`. Answers can be under each question, in a table at the end, or in a second PDF.
What does not: scanned papers (they are only pictures), old non-Unicode Hindi fonts such as Kruti Dev, papers with Hindi and English versions of each question together, and pictures or maps. Paste a screenshot into those questions.

**Subjects matter.** Student analysis is grouped by them. The list is in *Settings*.

## Part 4. YouTube Live (set up two days before)

1. YouTube **Create > Go live**, and verify your phone. The first approval can take 24 hours.
2. YouTube Studio **Settings > Channel > Feature eligibility**: check that live stream embedding is allowed for your channel.
3. Install OBS Studio (obsproject.com). Add **Window Capture** (the portal's class screen), your camera and your microphone. Never capture the whole display: the control room shows the answers.
4. Create a stream: **Unlisted**, **Allow embedding** on, latency **Ultra low**, not made for kids. Connect OBS (**Settings > Stream > YouTube**).
5. Copy the stream's **Share** link.

If students see "Video unavailable", open the class **Settings** and untick *Show the video inside the page*. The video and the test then open as two windows, half and half.

## Part 5. Run a class

1. **Classes > New class**: name, test, start time, YouTube link. It appears on every student's home page. You can also send the link.
2. **Open control room**, then **Open class screen** (the window OBS shows), then **Start Streaming** in OBS.
3. The large button always does the next step: send question, stop answers, show the answer, show the solution, next question. Beside it: pause and add or cut time.
4. *Time for the next question* changes only the next one. *Send a quick question* gives A/B/C/D buttons for anything on your slides.
5. Doubts appear above the student list. *Show on class screen* puts one in the video.
6. **End class**. Students see their result, the solutions and their updated analysis.

Video reaches students a few seconds late but questions do not. Send first, then read aloud, and allow about 5 extra seconds. After you show an answer, start explaining at once.

## Part 6. After class

- **Results**: ranking, subject-wise accuracy of the class, every question, and an Excel download.
- **Students**: everyone who has signed in, with accuracy, score and weakest subject. Open one to see the same analysis they see. You can block or delete a student here.
- **Settings > Backup**: download one after important classes. It contains personal details, so keep it private.

## Good to know

- A question counts only after you show its answer. Accuracy is right answers out of attempted.
- Deleting a class removes it from every student's analysis.
- Do not change files on GitHub during a class: the portal restarts for a few seconds.
- Google blocks sign-in inside apps such as Instagram and Telegram. Ask students to open the link in Chrome or Safari.
- If you change the portal's address (for example to your own domain), add the new address in Google Cloud too (Part 2, step 5).

## Try it on a Mac first (optional)
In Terminal: `cd` into the folder, `npm install`, then `node server.js`. Open http://localhost:3000/admin with the password it prints.

## For a developer
Node 18+, one dependency (`ws`). Data is JSON in `DATA_DIR`: `db.json` (tests, settings), `classes/*.json`, `students.json`, `images/`. Run one instance only. Environment: `PORT`, `DATA_DIR`, `ADMIN_PASSWORD`, optional `GOOGLE_CLIENT_ID`. Tests: `npm test`.
