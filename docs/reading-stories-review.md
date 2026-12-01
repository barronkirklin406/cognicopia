# Reading stories: what the owner should look over

The packet tool's large-print reading page draws from `assets/services/readingStories.js`. Each story is a short, warm
scene from everyday life (a kitchen, a shop, a fair, a dance) set in the years a person was about 7 to 28, followed by two
questions that invite talk.

Every story was written new for Cognicopia, from general knowledge of everyday life in those years. None of them copies or
quotes a book, a song, a film or an advertisement, and none of them names a brand or a famous person. They were not checked
against a history source one by one, so please read them with that in mind.

## Approved

The owner approved all 31 stories on December 1, 2026, so none carries a review mark and `REVIEW` is empty. A story added
later gets `review: true` in the file and is listed in `REVIEW` ("waiting for the owner") until the owner has read it; then
remove the mark. The check (`scripts/check-reading-stories.mjs`) keeps the list and the marks in step.

## What to look for in a new story

While you read, look for:

1. **The years.** Each story has the years its scene belongs to (the third column below). Skim for a scene that seems set in
   the wrong years, for example something that arrived later than the story says. A wrong span means the story is offered to
   the wrong birth years.
2. **The feel.** Each story should read like a pleasant afternoon described by a friend: concrete sounds, smells and small
   tasks, nothing sad, nothing that sounds like a test. Change any word you would not say to an adult relative.
3. **The two questions.** They should invite ("What would you have ...?", "Tell me about ..."), never ask a person to recall a
   fact. Rewrite any that feel like a quiz.
4. **The staff tips.** Each story has one or two short tips (reading aloud, a thing to hold, hand-under-hand help). They print
   only on the Staff Companion Sheet, never on the resident's page.

The check refuses a story with a sad, medical, military, church or quiz word, a year or an age, "he" or "she", a brand, or a
long quotation, and it counts the words (150 to 250). If you edit a story, run `node scripts/check-reading-stories.mjs` to see
that it still passes.

## The stories

| Id | Title | Scene years | Decade |
|---|---|---|---|
| rd-1920-ice-wagon | The Ice Wagon Comes Down the Street | 1920 to 1932 | 1920s |
| rd-1920-player-piano | The Player Piano in the Parlor | 1920 to 1930 | 1920s |
| rd-1920-general-store | Saturday at the General Store | 1920 to 1934 | 1920s |
| rd-1920-wash-day | Monday Is Wash Day | 1920 to 1935 | 1920s |
| rd-1920-picture-house | A Night at the Picture House | 1920 to 1929 | 1920s |
| rd-1930-radio-evening | The Radio in the Front Room | 1930 to 1945 | 1930s |
| rd-1930-putting-up-tomatoes | Putting Up Tomatoes | 1930 to 1950 | 1930s |
| rd-1930-swimming-hole | The Swimming Hole | 1930 to 1945 | 1930s |
| rd-1930-quilting-frame | The Quilting Frame | 1930 to 1950 | 1930s |
| rd-1930-train-depot | The Train at the Depot | 1930 to 1950 | 1930s |
| rd-1940-soda-fountain | At the Soda Fountain | 1940 to 1955 | 1940s |
| rd-1940-dance-hall | Saturday Night at the Dance Hall | 1938 to 1950 | 1940s |
| rd-1940-corner-bakery | The Corner Bakery at Dawn | 1940 to 1960 | 1940s |
| rd-1940-haying-time | Haying Time | 1940 to 1955 | 1940s |
| rd-1940-streetcar | Riding the Streetcar Downtown | 1940 to 1955 | 1940s |
| rd-1950-pie-table | The Pie Table at the Fair | 1946 to 1962 | 1950s |
| rd-1950-drive-in | A Night at the Drive-In | 1950 to 1968 | 1950s |
| rd-1950-sock-hop | The Sock Hop in the Gym | 1950 to 1962 | 1950s |
| rd-1950-television-evening | Gathering Around the Television | 1950 to 1965 | 1950s |
| rd-1950-sunday-drive | The Sunday Drive | 1950 to 1965 | 1950s |
| rd-1960-beach-day | A Day at the Beach | 1958 to 1972 | 1960s |
| rd-1960-supermarket | Shopping at the New Supermarket | 1958 to 1972 | 1960s |
| rd-1960-backyard-cookout | The Backyard Cookout | 1958 to 1974 | 1960s |
| rd-1960-hardware-store | The Hardware Store on Main Street | 1955 to 1972 | 1960s |
| rd-1960-beauty-parlor | Saturday at the Beauty Parlor | 1958 to 1972 | 1960s |
| rd-1970-roller-rink | Skating at the Roller Rink | 1968 to 1982 | 1970s |
| rd-1970-vegetable-patch | The Backyard Vegetable Patch | 1968 to 1985 | 1970s |
| rd-1970-station-wagon | The Road Trip in the Station Wagon | 1968 to 1982 | 1970s |
| rd-1970-dinner-party | Friends Over for Dinner | 1968 to 1982 | 1970s |
| rd-1970-new-bicycle | A Ride on the New Bicycle | 1968 to 1985 | 1970s |
| rd-1970-public-library | An Afternoon at the Public Library | 1965 to 1985 | 1970s |

That is 31 stories: five for each decade from the 1920s to the 1960s and six for the 1970s. Each is 179 to 204 words long.

## How a person's years choose a story

- **With a birth year**, a person is offered only the stories whose scene years touch the years they were 7 to 28 (the same
  rule as the era facts everywhere else in Cognicopia). Someone born in 1946 is offered scenes that touch 1953 to 1974. Every
  birth year from 1915 to 1965 has at least 11 stories to choose from; most have 15 to 24.
- **With no birth year**, the packet tool mixes the decades it is given (for example the 1940s, 1950s and 1960s).
- **Interests come first.** If the profile lists hobbies or work, a story whose everyday tags match (baking, gardening,
  trains, dancing, cooking and so on) is offered before the others, as long as it has not been printed lately.
- **A new story each time.** The browser remembers which stories it printed lately (only their short ids, never a name), so a
  person sees every fitting story before one comes back. A Month packet never repeats a story.
- **Topics to avoid.** A story is left out when any of its words (title, story, questions or tips) touches a topic on the
  person's list of topics to avoid. "A Day at the Beach" also tells staff to leave it out when water is on that list.

## Known gaps

- **Faith.** Every story has a blank faith and no church, prayer or hymn words. There are no stories yet written for a
  particular tradition.
- **Length on the page.** At the larger print sizes, a story of about 190 words is more than one sheet holds with its two
  questions. The packet tool must split a story at a paragraph break or choose a shorter one; it must never add a
  "(continued)" page.
- **Wider years.** Nothing is set before the 1920s or after the mid 1980s. A person born after 1965 has only the 1960s and
  1970s stories.
- **Country.** The scenes are American small-town and city life. There is nothing yet for a person who grew up elsewhere.
- **Late stage.** There is no reading page at the late stage: one picture or one item per page suits that stage better.
