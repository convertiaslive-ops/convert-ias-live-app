# Prelims Arena, by Convert IAS

Daily tests, Live tests and play cards.

One portal for Prelims. Students sign in once with Google and get a daily test, live solving with you, a notebook, ranks and one analysis that covers everything.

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
3. Search for **Google Auth Platform** and press **Get started**. App name: `Prelims Arena`. Support email: yours. Audience: **External**. Finish.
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

Press **Save test** when a paper is ready. No series or date is needed: it waits under **Tests**, hidden from students, until you add it to a test series or use it as a daily test.

Each saved paper appears under **Tests**, and every question in it is also kept on its own in the **Questions**. The same paper can be used as a daily test, in a live class, or both.

## Questions (the question bank)

- Filter by words, subject, tags, test, or whether students have seen the question.
- Labels on each question show the tests it is in, and the daily tests and live classes where students met it.
- Tick questions, or pick some at random, then **Make a new test** or **Add to a test**.
- **Subject and tags** changes many questions at once. In a pasted paper, a line like `Tags: Rivers, PYQ 2024` adds tags.
- The same question uploaded again is recognised, not stored twice. Deleting a test keeps its questions.

## The four sections

The student home page shows the **Daily Current Affairs Test** on top, then every test series under GS or CSAT in your order, and **Live sessions**. Daily tests are free. For the others you choose **Free** or **Paid** each time, and can switch it later.

- **Access:** paste email addresses and tick the test series to open. See "Test series and access" below.
- **Settings > Prelims Arena Plus:** the message, link and button shown on a locked section.
- **Practice mode** shows each answer at once. **Test mode** shows answers and the score only after submitting. Tests set to "Test mode only" have no practice mode.
- **Ranks:** Overall Standing is the average percentile of the last 5 test series tests. Daily quizzes count only until a student has a ranked series test. Test-wise Rank shows the percentile, net score and top 5 of one test. A percentile needs at least 3 students.

## Recordings

End the class, open it from **Past classes**, and add the YouTube link. Play the video to the moment question 1 was sent and press **Question 1 is sent now**. The other questions follow the class's own timing and order. Correct any time by hand if the video was edited.

## Static and current affairs

Choose the type before uploading a paper. For a mixed paper, a heading `Static` or `Current Affairs`, or a line `Type: Static`, is read from the PDF.

## Team logins

Only the master admin sees **Team**. Add a person, choose a role, and send them the login it shows once.

| Role | Signs in at | Can do |
| --- | --- | --- |
| Master admin | `/admin` | Everything |
| Question team | `/team` | Upload, review and schedule questions and daily tests |
| Teacher | `/teacher` | Run the live classes assigned to them |

Choose the teacher when you create a class, or later in the class **Settings**. A new password or **Turn login off** signs that person out at once.

## Daily tests

1. **Daily tests > Schedule a test**. Choose a test and a date, then press **Publish now** or **Schedule**. You can set a whole week in advance. One test a day; it opens at midnight, Indian time.
2. Press **Share on WhatsApp** to send the link.
3. Click a test to see ranks, subject-wise accuracy and every question, or to download for Excel.
4. If you correct an answer under **Tests**, the daily test and everyone's score update by themselves.

Only tests taken on their own day are ranked and count for the streak. Older tests stay open for practice and still appear in the student's analysis.

**Posts** are shown on the screen after a daily test. Use them for courses and announcements. The newest three are shown.

## What students get

- **Top of every page:** the live class that is on now with a *Join now* button, or the next one with a countdown. Set *Starts at* when you create a class for the countdown.
- **Every question:** optional confidence (Sure, Unsure, Guess), Submit or Skip, then the solution.
- **Make a card:** on any solution, students highlight sentences (or any words), edit the text, and choose the deck: the subject, the test, or their own.
- **Swipe to revise:** left means *I remember*, right means *not yet*. Missed cards come round again in the same session until remembered. Remembered ones return after 1, 3, 7, 14, 30 and 60 days.
- **Daily goals, streak and reminders:** a day counts when the student finishes the day's test, swipes 10 cards (or all that are due), or answers in a live class. One missed day a week is forgiven. Students can turn on one reminder a day at a time they choose, plus one 10 minutes before a live class with a start time. iPhone users must first add the portal to the home screen.
- **Why did you miss or struggle?** Nine reasons and a note. These and the notebook are not shown to you in the admin portal, so students can be honest.
- **Notebook > Mistakes:** every wrong answer from tests and classes, by subject or reason. Getting one right in practice takes it off the list.
- **Analysis:** subject accuracy, most common reasons for mistakes and marks lost to each, how well they judge their confidence, and progress over time.

## Part 4. YouTube Live (set up two days before)

1. YouTube **Create > Go live**, and verify your phone. The first approval can take 24 hours.
2. YouTube Studio **Settings > Channel > Feature eligibility**: check that live stream embedding is allowed for your channel.
3. Install OBS Studio (obsproject.com). Add **Window Capture** (the portal's class screen), your camera and your microphone. Never capture the whole display: the control room shows the answers.
4. Create a stream: **Unlisted**, **Allow embedding** on, latency **Ultra low**, not made for kids. Connect OBS (**Settings > Stream > YouTube**).
5. Copy the stream's **Share** link.

If students see "Video unavailable", open the class **Settings** and untick *Show the video inside the page*. The video and the test then open as two windows, half and half.

## Part 5. Run a class

1. **Live tests > New class**: name, test, start time, YouTube link. It appears at the top of every student's page. You can also send the link.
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

## Updating the portal later

On GitHub open the `convert-ias-live` folder, press **Add file > Upload files**, drag in everything from inside the new folder, and commit. Render updates by itself in 2 to 3 minutes. Students, tests and results are kept on Render's disk and are not touched. Download a backup first, and do not update during a class.

## Good to know

- A question counts only after you show its answer. Accuracy is right answers out of attempted.
- Deleting a class removes it from every student's analysis.
- Do not change files on GitHub during a class: the portal restarts for a few seconds.
- Google blocks sign-in inside apps such as Instagram and Telegram. Ask students to open the link in Chrome or Safari.
- If you change the portal's address (for example to your own domain), add the new address in Google Cloud too (Part 2, step 5).

## Try it on a Mac first (optional)
In Terminal: `cd` into the folder, `npm install`, then `node server.js`. Open http://localhost:3000/admin with the password it prints.

## For a developer
Node 18+, one dependency (`ws`). Data is JSON in `DATA_DIR`: `db.json` (tests, settings), `classes/*.json`, `students.json`, `daily/*.json`, `work/*.json` (each student's test answers, notes and reasons), `images/`. Run one instance only. Environment: `PORT`, `DATA_DIR`, `ADMIN_PASSWORD`, optional `GOOGLE_CLIENT_ID`. Tests: `npm test`.

## Test series and access
- **Test series > Create a test series**: name, GS, CSAT or both, an optional subscribe link, and whether students can see it. Open a series, drag uploaded tests across or press **Add**, set the dates, and press **Save** once.
- **See schedule**: every test with its date, to copy or download for Excel. Students have a Schedule button inside the series.
- **Launch a new batch**: paste a new schedule, or choose a new starting date. A sister test is made from each test, with its own results and ranks, and opens on its date. From then, students who are not in an older batch see only the new one, and students in the older batch keep theirs.
- Add the new students to the new batch on the Access page. A test added later goes only into the batch you add it to.
- **Order**: the number beside each series is its position. A student's own series always come first; both groups follow this order.
- **Access**: paste email addresses, then tick chosen series, or **All test series**, which also covers series added later. Live sessions are separate. A last date is optional and applies to everything that address has.
- A test marked Free opens for everyone. A hidden series is shown to nobody.
- Each test is **Practice or test mode**, or **Test mode only** (for full mocks).
- Each test has a subject (or mixed), a length and a topic. On Automatic: one subject if at least 80% of questions are on it; half-length from 40 questions (CSAT 30) and full-length from 80 (CSAT 65); topics from the question tags.
- Students are compared only within the same test of the same batch, once at least three students have taken it.
- Tests and access from earlier versions move to "Prelims Test Series" and "Mock Tests" by themselves.
