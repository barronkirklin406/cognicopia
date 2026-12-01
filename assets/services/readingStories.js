/* The reading stories (hand-written data with no TypeScript; edit this file directly. It is listed in HAND_WRITTEN in scripts/build-services.mjs,
   so npm run services never builds or overwrites it).

   Short, original, large-print stories for the packet tool's reading page: an everyday scene set in a person's years (born + 7 to + 28,
   assets/services/eraWindow.js), followed by two conversational invitations. Every story here is new, written for Cognicopia from general
   knowledge of everyday life; none quotes a song, a book, a film or an advertisement, and none names a brand. The owner approved all 31 on December 1, 2026;
   a story added later carries review: true (listed in REVIEW and in docs/reading-stories-review.md) until the owner approves it.

   An entry is { id, title, years, tags, faith, text, talk, tips, review }:
     id     "rd-<decade>-<slug>"; the decade is where the scene mostly sits
     years  [from, to], the years the scene belongs to (CogniEra.overlaps with the person's window decides who is offered it)
     tags   everyday words ranked against the profile's hobbies and work (pick's prefer); never printed
     faith  "" for every story: no church, prayer or hymn words, so a blank faith on the profile is always safe
     text   150 to 250 words, paragraphs split by a blank line ("\n\n"); a neutral narrator or "you", never he or she aimed at the reader,
            no year, no age, no war or military, no illness, death or loss, no quizzing
     talk   exactly two invitations ("What would you have ...?", "Tell me about ..."); never a test, never "remember"
     tips   one or two short read-aloud or hand-under-hand tips for the Staff Companion Sheet only; {name} is the resident's name

   Rules the check enforces (scripts/check-reading-stories.mjs): unique ids, sane years, the word counts, two talk lines, the loss, quiz,
   dignity and safety word lists, no year or age, no he/she/his/her/him, no church or war words, no long quoted span, at least four stories
   a decade from the 1920s to the 1970s, at least six for every birth year 1915 to 1965, and pick's avoid, prefer, determinism and
   no-repeat behavior.

   wordCount(s)                    words in a text
   fits(entry, born, decades)      the CogniBanks.fits rule: with a birth year the scene's years touch born + 7 to + 28 and CogniEra.datedOk
                                   holds for its words; with no birth year the decades given (or every story when none is given)
   pick(o)                         o = { born, decades, prefer: [words], avoid: fn(text) -> true leaves it out, faith, R (R() in [0, 1)),
                                   n, pool: "reading", record }: fitting stories, fresh first (CogniVariety), preferred tags first among
                                   the fresh; only the first `record` (default 1) are marked used, the rest are spares
   use(entry, o)                   mark a spare as used when it is printed instead of the first (same o as pick)
   paragraphs(entry)               the text split into its paragraphs
   decadeOf(entry)                 the decade in its id */
(function (root) {
  "use strict";

  var DATA = [
    /* ---------------- the 1920s ---------------- */
    { id: "rd-1920-ice-wagon", title: "The Ice Wagon Comes Down the Street", years: [1920, 1932], tags: ["street", "summer", "horses", "kitchen", "neighborhood"],
      p: [
        "On hot mornings the ice wagon comes slowly down the street, pulled by a gentle horse that seems to know every stop by heart. The driver wears a leather cape over one shoulder to keep off the cold and the drips.",
        "In the front windows, square cards tell the driver how much ice each house would like today. One card is turned so the big number sits at the top; another asks for only a small block. The driver reads each one, chips a block free with a pick, and lifts it with iron tongs.",
        "Neighborhood kids gather at the back of the wagon. They know the driver will look the other way while they collect slivers of ice from the floorboards. The slivers are clear and cold and taste faintly of sawdust, and they melt down wrists faster than anyone can eat them.",
        "Inside the house, the icebox door swings open. The block slides in on top, and cool air spills out across the kitchen floor. A pan underneath catches the meltwater, to be emptied before supper.",
        "By noon the wagon has turned the corner, and the street smells of wet wood and horse."
      ],
      talk: ["What would you have liked best on a hot morning like that one?", "Tell me about a street you have lived on and the sounds it made."],
      tips: ["Read slowly and pause after each paragraph so {name} can picture the street.", "A cool glass of water or an ice cube in a cup to hold makes a good companion to this story."] },

    { id: "rd-1920-player-piano", title: "The Player Piano in the Parlor", years: [1920, 1930], tags: ["music", "piano", "home", "singing", "neighbors"],
      p: [
        "The player piano sits against the parlor wall, its wood polished until it shines like a dark mirror. Inside the bench lies a stack of paper rolls in narrow boxes, each with a title written on the end.",
        "Choosing a roll is the first pleasure. The roll slides into place above the keys, and the paper is hooked onto the take-up spool. Then someone sits on the bench and begins to pump the pedals, slowly at first, then steadily.",
        "The keys begin to move by themselves, pressing down and springing up as if invisible hands were playing. Music fills the room, bright and a bit tinny, and the paper unrolls with a soft whisper. Tiny holes punched in the paper pass over the reading bar, and each hole becomes a note.",
        "Neighbors on the porch lean toward the open window. Some hum along. Two cousins push back the rug and try a few dance steps on the bare floor.",
        "When the roll ends, it rewinds with a fast flutter. Everyone talks happily over which one to play next, and the pedaling starts again."
      ],
      talk: ["Which kind of music would you have chosen for the next roll?", "Tell me about a room where people gathered to hear music."],
      tips: ["Read this one aloud with a gentle rhythm, and hum a tune afterward if {name} enjoys music.", "If {name} would like to tap along, offer hand-under-hand support on the table and let {name} set the beat."] },

    { id: "rd-1920-general-store", title: "Saturday at the General Store", years: [1920, 1934], tags: ["shop", "store", "town", "farm", "candy"],
      p: [
        "Saturday is the busy day at the general store. Wagons and a few motorcars line up outside, and the wooden porch creaks under boots as farm families come in from the country.",
        "Inside, the store smells of coffee beans, leather, kerosene and pickles all at once. Barrels stand along the floor holding crackers, flour and dried beans. Behind the long counter, shelves climb almost to the ceiling, and the clerk rolls a ladder along a rail to reach the high cans.",
        "A list is handed across the counter: sugar, lard, thread, a spool of wire, a new lamp chimney. The clerk weighs the sugar on a brass scale, scoops it into a paper sack and folds the top neatly. Everything is written in a long account book, to be settled at harvest time.",
        "Near the window sits a case of penny candy, with jars of peppermint sticks, licorice and lemon drops. Choosing takes a long time, and no one minds.",
        "By the stove in the back, a few regulars sit on upturned crates, trading news about the weather and the price of corn. The store cat sleeps on a sack of feed, warm and unbothered."
      ],
      talk: ["What would you have picked from the candy case?", "Tell me about a store you liked to visit and what it smelled like."],
      tips: ["Pause at the list of smells and invite {name} to add one.", "A peppermint or a lemon drop to hold, if the diet allows, brings the candy case to the table."] },

    { id: "rd-1920-wash-day", title: "Monday Is Wash Day", years: [1920, 1935], tags: ["laundry", "home", "chores", "kitchen", "yard"],
      p: [
        "Monday is wash day, and it starts before breakfast. Water is heated in a big copper boiler on the stove until the kitchen windows steam over.",
        "The washtubs are set up on a bench by the back door. One tub holds hot soapy water, and the next holds clear water for rinsing. The washboard leans in the first tub, its ridged metal ready for the work ahead, and a bar of yellow soap waits on the edge.",
        "Sheets go in first, then shirts, then the dish towels. Each piece is scrubbed up and down the board, then fed through the hand-cranked wringer, which squeezes the water out with a satisfying squelch.",
        "Out in the yard, the clothesline stretches from the porch post to the big oak. Clothespins ride along in an apron pocket or a cloth bag hung on the line. The sheets snap in the breeze, white and bright against the sky.",
        "By afternoon the wash is dry and smells of sunshine. It is folded into the basket and carried inside, ready for Tuesday, which is ironing day."
      ],
      talk: ["Which part of wash day would you have chosen: scrubbing, turning the wringer or hanging the sheets?", "Tell me about the smell of sheets dried outdoors."],
      tips: ["Offer a clean, folded dish towel to hold and smooth while the story is read.", "If {name} likes to fold, folding a towel together, hand-under-hand, is a calm way to end the page."] },

    { id: "rd-1920-picture-house", title: "A Night at the Picture House", years: [1920, 1929], tags: ["movies", "town", "piano", "music", "evening"],
      p: [
        "On Friday evening the picture house on Main Street glows with electric lights around the entrance. A line forms at the ticket window, and the smell of roasted peanuts drifts from a cart by the curb.",
        "Inside, the seats are soft red velvet, and the ceiling is painted with stars. An usher with a small flashlight shows people to their rows. Down in front, the piano player arranges sheets of music on the stand.",
        "The lights dim. The screen flickers to life in silver and gray. There are no voices from the screen, only faces, gestures and big printed cards that tell what the actors are saying. The piano follows every moment: quick and jangly for a chase, slow and sweet for a moonlit stroll, thundering when a storm rolls in.",
        "The audience laughs together when the comedian slips on a banana peel and gasps together when a car teeters at the edge of a cliff. Someone in the back reads the cards aloud for a neighbor.",
        "Afterward, everyone spills out onto the sidewalk, talking over the best parts and humming the piano's tunes all the way home."
      ],
      talk: ["What kind of picture would you have wanted to see that night?", "Tell me about a theater or picture house you enjoyed."],
      tips: ["Read the chase and the storm a little faster and the stroll a little slower, the way the piano would.", "Let {name} hold the page; turning it is {name}'s choice."] },

    /* ---------------- the 1930s ---------------- */
    { id: "rd-1930-radio-evening", title: "The Radio in the Front Room", years: [1930, 1945], tags: ["radio", "home", "evening", "music", "comedy"],
      p: [
        "After supper the whole household gathers in the front room, because the radio is about to come on. It is a tall wooden cabinet with a rounded top and a glowing dial, and it takes a minute to warm up.",
        "Someone turns the knob slowly. Out comes a crackle, then a burst of music, then a voice so clear it seems to be sitting in the next chair. The dial is nudged a hair to the left until the sound is just right.",
        "Chairs are pulled close. Someone has mending in a lap, and someone else is shelling peas into a bowl. The youngest ones lie on the rug with their chins in their hands, staring at the speaker as if they could see the story inside it.",
        "There are comedy programs with jokes that make the whole room laugh, mystery programs with creaking doors and footsteps, and dance music from a hotel far away. The announcer's voice is warm and steady between programs.",
        "When it is time for bed, the radio is switched off. The dial fades from orange to dark, and the room is suddenly very quiet."
      ],
      talk: ["What kind of program would you have tuned in to first?", "Tell me about evenings at home in the house where you grew up."],
      tips: ["Read the creaking doors and footsteps in a softer voice, the way a radio actor might.", "Soft music from the era in the background, turned low, suits this story."] },

    { id: "rd-1930-putting-up-tomatoes", title: "Putting Up Tomatoes", years: [1930, 1950], tags: ["kitchen", "garden", "canning", "cooking", "farm", "summer"],
      p: [
        "At the end of summer the garden gives more tomatoes than anyone could eat, so it is time to put them up for winter. The kitchen becomes a busy place.",
        "Bushel baskets of red tomatoes sit on the floor. The big kettle bubbles on the stove, and the tomatoes are dipped in hot water just long enough for their skins to split. Then they are plunged into cold water, and the skins slip off in one smooth pull.",
        "Glass jars stand in rows on a clean towel, washed and still warm. Each jar is packed with tomatoes, a pinch of salt goes on top, and a new lid is set in place with a screw band. The jars go into the canner, a deep pot with a rack that keeps them from knocking together.",
        "The whole house smells of tomatoes and steam. Windows are open, and a fan turns slowly on the counter.",
        "Later, the jars cool on the table. Every so often a lid makes a small ping as it seals, and someone counts the pings with satisfaction. By evening the cellar shelves hold rows of red jars, shining like jewels."
      ],
      talk: ["What would you have made with a jar of tomatoes in the middle of winter?", "Tell me about a kitchen that was busy at harvest time."],
      tips: ["A clean, empty jar with a lid to hold and turn makes the story easy to touch.", "Pause at the ping of the lids and let {name} add any sounds of a busy kitchen."] },

    { id: "rd-1930-swimming-hole", title: "The Swimming Hole", years: [1930, 1945], tags: ["summer", "outdoors", "river", "swimming", "friends"],
      p: [
        "On the hottest afternoons there is only one place to be, and that is the swimming hole down past the pasture. A path through the tall grass leads there, worn smooth by many bare feet.",
        "The creek bends around a big sycamore and slows into a deep, green pool. A rope hangs from a thick branch, knotted at the bottom. One by one, everyone takes a turn: a run, a swing out over the water, a moment of flying, and then a great splash.",
        "The water is cold at first and then just right. Minnows dart around ankles in the shallows. Dragonflies hover over the reeds, and a turtle suns itself on a log, unimpressed by all the noise.",
        "Some would rather sit on the flat rocks and dangle their feet, skipping stones across the surface and counting the hops. Lunch is a sandwich wrapped in wax paper and an apple, eaten with wet hands.",
        "When the sun starts to sink behind the trees, everyone heads home with damp hair and grass-stained knees, tired in the best possible way."
      ],
      talk: ["What would you have done first at the swimming hole: the rope swing or the flat rocks?", "Tell me about a place you liked to go on a hot summer day."],
      tips: ["Read this one on a warm afternoon, and let {name} take the lead on any summer memories it brings.", "A smooth, flat stone to hold, like the ones for skipping, is a good prop."] },

    { id: "rd-1930-quilting-frame", title: "The Quilting Frame", years: [1930, 1950], tags: ["sewing", "quilting", "crafts", "home", "friends"],
      p: [
        "The quilting frame takes up most of the front room, a big wooden rectangle set on chairs with the quilt stretched tight across it. Today friends from up and down the road have come to help finish it.",
        "The top was pieced over the winter from scraps: a bit of a blue work shirt, a flowered feed sack, a yellow dress worn thin at the elbows. Each square holds a story, and the stories get told as the needles go in and out.",
        "Everyone sits around the frame with a thimble on one finger. The stitches are small and even, following lines marked in chalk. Thread is snipped, knotted and pulled through so the knot disappears inside the layers.",
        "Coffee is poured and passed around, along with slices of pound cake. There is laughter and teasing and news about the neighbors, and every so often a quiet stretch when the only sound is thread being drawn through cloth.",
        "By late afternoon the last corner is done. The quilt is lifted off the frame and spread across the bed, and everyone stands back to admire the colors."
      ],
      talk: ["What colors would you have chosen for a quilt?", "Tell me about a time you worked on something together with friends."],
      tips: ["A few fabric squares of different textures to feel and sort make a good companion to this story.", "If {name} would like to sort the squares, offer hand-under-hand help and let {name} choose where each one goes."] },

    { id: "rd-1930-train-depot", title: "The Train at the Depot", years: [1930, 1950], tags: ["trains", "travel", "town", "railroad"],
      p: [
        "Twice a day the passenger train comes through town, and the depot wakes up for it. The stationmaster checks the big clock on the wall and steps out onto the platform.",
        "Long before the train appears, you can hear it. First comes a faraway whistle, then a low rumble that you feel through the boards under your shoes. A plume of smoke rises above the trees, and then the engine rounds the bend, black and huge and breathing steam.",
        "The brakes hiss and squeal, and the cars roll to a stop. The conductor swings down with a step stool and calls out the name of the town. Passengers climb off with suitcases and hatboxes, and others climb on, waving to people on the platform.",
        "A baggage cart rattles along beside the train. Mail sacks are tossed up and down, and a crate of chickens has plenty to say about the whole business.",
        "Then the conductor calls out once more, the whistle blows, and the train pulls away, slowly at first and then faster. The smoke drifts over the platform, and the depot settles back into its quiet afternoon."
      ],
      talk: ["Where would you have liked to ride that train?", "Tell me about a trip you took, near or far."],
      tips: ["Read the whistle and the rumble slowly; some listeners like to make the train sounds along with the reader.", "If {name} worked on or rode the railroad, let {name} correct or add to any detail."] },

    /* ---------------- the 1940s ---------------- */
    { id: "rd-1940-soda-fountain", title: "At the Soda Fountain", years: [1940, 1955], tags: ["shop", "dessert", "ice cream", "town", "friends"],
      p: [
        "The soda fountain runs along one side of the drugstore, with a long marble counter and a row of stools that spin. On Saturday afternoons, every stool is taken.",
        "Behind the counter, the soda jerk wears a white paper hat and moves fast between the taps and the freezer. Chocolate syrup is pumped into a tall glass, then milk and a scoop of ice cream, and the whole thing whirs on the green mixer until it is thick and frothy.",
        "The menu on the wall lists sodas, malts, sundaes and floats. A cherry phosphate fizzes and tickles the nose. A banana split arrives in a long glass boat, with sliced banana, whipped cream, nuts and a cherry on top of every hill.",
        "Two straws in one glass means two friends are sharing. The jukebox in the corner plays something bright, and somebody taps along on the counter.",
        "When the glasses are empty, a few coins are left by the napkin holder. The stools spin one more time, and everyone heads out into the afternoon, a bit sticky and very content."
      ],
      talk: ["What would you have ordered at the counter?", "Tell me about a place where you and your friends liked to meet."],
      tips: ["A small dish of ice cream or a fizzy drink, if the diet allows, turns this page into a treat to share.", "Read the menu slowly and let {name} choose from it."] },

    { id: "rd-1940-dance-hall", title: "Saturday Night at the Dance Hall", years: [1938, 1950], tags: ["dancing", "music", "friends", "evening"],
      p: [
        "On Saturday night the dance hall by the lake is strung with lights, and you can hear the big band from the parking lot. Inside, the floor is polished smooth, and the bandstand gleams with brass.",
        "Everyone has dressed up for the evening. There are pressed trousers and shined shoes, flowered dresses and a dab of perfume, hair set just so. Friends find each other near the door and decide who will dance first.",
        "The band starts with something slow, and couples drift across the floor. Then the drummer kicks up the tempo, the trumpets blaze, and the jitterbug takes over. Partners swing out and spin back, skirts flare, and the floor thumps with the beat.",
        "Between numbers, people crowd around the refreshment table for lemonade and cookies. The windows are propped open, and the cool air off the lake feels wonderful after all that dancing.",
        "The last number of the night is always a slow one. The lights seem to soften, the crowd sways together, and nobody wants it to end. Then it is out to the parking lot, shoes in hand, humming all the way home."
      ],
      talk: ["Would you have been out on the floor for the fast numbers or the slow ones?", "Tell me about an evening when you dressed up to go out."],
      tips: ["Big band music played softly before or after the reading suits this page.", "If {name} would like to sway or tap, offer a hand, palm up, and let {name} lead."] },

    { id: "rd-1940-corner-bakery", title: "The Corner Bakery at Dawn", years: [1940, 1960], tags: ["baking", "bread", "shop", "morning", "cooking"],
      p: [
        "The corner bakery is warm and bright long before the rest of the street wakes up. The baker has been at work since the middle of the night, and the ovens have been roaring for hours.",
        "The smell reaches halfway down the block: yeast, butter, cinnamon and the toasty crust of fresh bread. Loaves come out on long wooden paddles and are set on racks to cool, crackling softly as they settle.",
        "By the time the doors open, the glass cases are full. There are braided loaves and round rye loaves, sugar cookies and jelly doughnuts, cinnamon rolls glistening with icing, and a tray of crumb cake cut into neat squares.",
        "A bell over the door rings each time someone comes in. The clerk at the counter ties each box with string from a spool that hangs from the ceiling, looping and knotting faster than the eye can follow.",
        "People on their way to work stop for a roll to eat on the bus. Someone buys a whole cake for a birthday. A loaf goes home still warm, and somehow the end of it never makes it to the table."
      ],
      talk: ["What would you have chosen from the glass case?", "Tell me about a bakery or a kitchen that smelled wonderful."],
      tips: ["A warm roll or a sniff of cinnamon from the kitchen brings this story to life.", "If {name} baked, invite {name} to tell how the dough should feel."] },

    { id: "rd-1940-haying-time", title: "Haying Time", years: [1940, 1955], tags: ["farm", "summer", "outdoors", "work", "harvest"],
      p: [
        "When the hay is cut and dried in the field, it must come in before the weather turns. Haying time means everyone pitches in, neighbors included.",
        "Early in the morning the meadow smells sweet and green. The hay lies in long rows called windrows, raked into lines that curve with the shape of the field. The tractor chugs along pulling the wagon, and the baler thumps out neat bales tied with twine.",
        "Bales are lifted by the twine and tossed up onto the wagon, where someone stacks them in a careful pattern so the load will not tip. The work is dusty and scratchy, and long sleeves are worn even in the heat to keep the stems from prickling.",
        "At noon, dinner comes out to the field in baskets: fried chicken, biscuits, sliced tomatoes, pie and a big jug of cold tea. Everyone sits in the shade of the wagon and eats as if they have never been so hungry.",
        "By sundown the barn loft is full. Bits of hay cling to hair and collars, and the air in the barn is thick with the sweet, dusty smell of summer."
      ],
      talk: ["What job would you have taken on at haying time?", "Tell me about a time a whole group worked together to get something done."],
      tips: ["A short length of twine or a handful of dried grass to hold makes the field easy to picture.", "If {name} grew up on a farm, let {name} tell how it was done there."] },

    { id: "rd-1940-streetcar", title: "Riding the Streetcar Downtown", years: [1940, 1955], tags: ["city", "town", "shopping", "streetcar", "travel"],
      p: [
        "The streetcar comes clanging up the avenue, its bell ringing at every crossing. It glides along the rails with a hum, and a long pole on the roof reaches up to the wire overhead, throwing a blue spark now and then.",
        "Climbing aboard, you drop a token in the fare box by the motorman. The seats are woven cane, warm from the sun, and the windows push up for a breeze. A row of advertising cards runs along the top of the car.",
        "Downtown is busy and grand. The department store windows are dressed for the season, with mannequins in new coats and hats. Inside, elevator operators call out the floors: housewares, millinery, shoes, toys.",
        "Lunch is at the counter in the store's tearoom, a chicken salad sandwich and a cup of tea. Then comes a stop at the five-and-dime for thread and a box of notepaper.",
        "On the ride home, shopping bags are tucked under the seat. The car sways gently, the bell rings, and the familiar streets roll past the window until it is time to pull the cord for your stop."
      ],
      talk: ["Which floor of the department store would you have visited first?", "Tell me about a trip downtown that you enjoyed."],
      tips: ["Ring a small bell, if one is handy, at the start and the end of the ride.", "Let {name} name a store or a street from a downtown {name} knew."] },

    /* ---------------- the 1950s ---------------- */
    { id: "rd-1950-pie-table", title: "The Pie Table at the Fair", years: [1946, 1962], tags: ["baking", "fair", "summer", "town", "cooking"],
      p: [
        "The county fair opens in August, and the exhibit hall is the first stop for anyone who loves to bake. Long tables covered with white paper hold rows and rows of pies, each with a small card in front.",
        "There are apple pies with lattice tops and cherry pies with sugar sparkling on the crust. There is a lemon meringue pie with peaks browned just at the tips, a pumpkin pie as smooth as satin, and a peach pie showing a bit of golden juice at the edges.",
        "The judges move slowly along the tables in white aprons. They look at the crust, cut a thin slice, taste, and write notes on a clipboard. The bakers stand nearby, trying hard to look calm.",
        "Outside the hall, the fair is in full swing. The Ferris wheel turns against the sky, the smell of popcorn and cotton candy drifts by, and there is mooing and bleating from the livestock barns.",
        "At the end of the day, ribbons are pinned beside the prize pies: blue, red and white. Then the best part arrives, when slices are sold for a nickel apiece and everyone gets a taste."
      ],
      talk: ["What kind of pie would you have brought to the fair?", "Tell me about a fair or a festival you enjoyed."],
      tips: ["A slice of pie or the smell of cinnamon and apple, if the diet allows, makes this page a treat.", "If {name} baked, invite {name} to share how the crust was made."] },

    { id: "rd-1950-drive-in", title: "A Night at the Drive-In", years: [1950, 1968], tags: ["movies", "cars", "summer", "evening", "family"],
      p: [
        "As the sky turns from orange to deep blue, cars roll slowly into the drive-in and find their places in the rows. Each spot has a metal post with a speaker on a cord, and the speaker hooks right onto the car window.",
        "Before the picture starts, there is time to visit the snack bar. It smells of popcorn and hot dogs, and the counter holds boxes of candy, paper cups of soda and pickles in a big jar. A short film of dancing hot dogs plays on the screen to tempt everyone over.",
        "Back in the car, the seats are pushed back and a blanket is spread over knees. Some families have brought the kids in their pajamas, half asleep in the back seat already. Others sit on the hood or set up lawn chairs.",
        "The screen lights up enormous against the night sky. The sound from the speaker is tinny, but nobody minds. Crickets chirp between scenes, and lightning bugs blink in the grass.",
        "When the last picture ends, headlights come on one by one, and the long line of cars creeps toward the exit, everyone tired and happy and smelling faintly of butter."
      ],
      talk: ["What would you have brought back from the snack bar?", "Tell me about a picture show you enjoyed with friends or family."],
      tips: ["A small bowl of popcorn, if the diet allows, makes a good companion to this story.", "Read the snack bar paragraph slowly and let {name} pick something from it."] },

    { id: "rd-1950-sock-hop", title: "The Sock Hop in the Gym", years: [1950, 1962], tags: ["dancing", "music", "school", "friends", "records"],
      p: [
        "On Friday night the gym is decorated with crepe paper streamers and paper stars taped to the walls. Shoes are lined up by the door in a jumble, because at a sock hop everyone dances in socks to protect the polished floor.",
        "A record player sits on a table at one end, with a stack of new records beside it. The volunteer in charge of the music sets the needle down, and the first notes crackle through the loudspeakers.",
        "At first, groups stand along the walls, talking and laughing and waiting to see who will dance first. Then one bold couple starts, and soon the floor is full. Socks slide on the smooth boards, skirts swing, and everyone tries the newest steps.",
        "At a table near the door, punch is ladled into paper cups, and there are cookies on a tray. The chaperones keep an eye on everything while tapping their feet.",
        "The last record is a slow one. Couples sway, friends link arms, and the crepe paper flutters in the breeze from an open door. Afterward, everyone hunts for shoes in the pile and walks home in the cool night air."
      ],
      talk: ["What would you have worn to a dance like this one?", "Tell me about a dance or a party you enjoyed."],
      tips: ["Music of the era, played softly, makes a good start or finish to this page.", "Invite {name} to describe the clothes or the steps, and follow wherever the talk goes."] },

    { id: "rd-1950-television-evening", title: "Gathering Around the Television", years: [1950, 1965], tags: ["television", "home", "evening", "family", "comedy"],
      p: [
        "The television set sits in the corner of the living room in a wooden cabinet, and in the evening it is the center of the house. The screen is small and rounded, and the picture comes in shades of gray.",
        "Turning it on takes patience. The set hums and warms up, a small dot of light grows into a picture, and then someone fiddles with the antenna on top until the snowy picture clears. A twist one way, a twist the other, and there it is.",
        "Supper is sometimes eaten on folding trays in front of the screen, which feels like a special treat. There are variety shows with singers and comedians, westerns with horses galloping across the plains, and family comedies where everything works out by the end.",
        "Neighbors without a set of their own sometimes drop by to watch, and chairs are borrowed from the kitchen. Everyone laughs at the same jokes at the same moment.",
        "When the programs end for the night, the set is clicked off. The picture shrinks to a tiny bright dot in the middle of the screen, and then it fades away, and the living room is quiet again."
      ],
      talk: ["What kind of program would you have picked for the evening?", "Tell me about the room where people gathered in the evenings."],
      tips: ["Read the antenna paragraph with a little humor; many listeners have a story about the picture coming in.", "Let {name} name a show or a performer; there is no need to know it to enjoy the talk."] },

    { id: "rd-1950-sunday-drive", title: "The Sunday Drive", years: [1950, 1965], tags: ["cars", "driving", "countryside", "outdoors", "family"],
      p: [
        "After the noon meal on Sunday, someone suggests a drive, and nobody says no. The car was washed and waxed the day before, and its chrome shines in the sun.",
        "The windows are rolled down by hand, and the car pulls out onto the road with no particular place to go. Town gives way to farms, and farms give way to rolling hills. The air smells of cut grass and warm pavement.",
        "Along the way there are things to point at: a red barn with a painted sign, a herd of cows resting in a field, a farm stand selling sweet corn and strawberries. Sometimes the car stops so everyone can buy a basket of peaches or a jar of apple butter.",
        "The radio plays softly, and someone in the back seat counts the cars going the other way. There is a stop at a roadside stand for ice cream cones, which melt faster than anyone can lick them.",
        "On the way home the sun gets low, and the light turns gold across the fields. Someone in the back has drifted off to sleep against the door, and the drive ends in the driveway with the engine ticking as it cools."
      ],
      talk: ["Where would you have liked to go on a drive with no plan at all?", "Tell me about a car or a road trip you enjoyed."],
      tips: ["Read slowly, as if looking out of the car window, and pause at each thing to point at.", "If {name} liked cars, invite {name} to describe one in detail."] },

    /* ---------------- the 1960s ---------------- */
    { id: "rd-1960-beach-day", title: "A Day at the Beach", years: [1958, 1972], tags: ["beach", "summer", "radio", "outdoors", "friends"],
      p: [
        "The car is packed early: a striped umbrella, a cooler full of sandwiches and cold drinks, folding chairs, towels, and a small transistor radio that goes everywhere.",
        "At the beach, the sand is already warm. Everyone hops across it to find the perfect spot, and the umbrella is twisted into the sand until it stands up straight. Towels are shaken out and anchored with shoes at the corners.",
        "The radio sits on the cooler, tuned to the station that plays all the new songs. The music mixes with the crash of the waves and the calls of the gulls. Someone rubs on suntan lotion that smells of coconut.",
        "The water is cold at first. The bold ones run straight in; others wade inch by inch, gasping. Later, there is a sandcastle with a moat, a long walk along the edge of the water looking for shells, and a nap under the umbrella.",
        "On the drive home, everyone is sandy and sun-pink and drowsy. The radio is still playing, a bit quieter now, and the smell of salt clings to everyone's hair."
      ],
      talk: ["What would you have packed in the cooler for a beach day?", "Tell me about a day by the water that you enjoyed."],
      tips: ["A seashell or a small dish of sand to touch makes the beach easy to picture.", "Leave this page out if water or the shore is on {name}'s list of topics to avoid."] },

    { id: "rd-1960-supermarket", title: "Shopping at the New Supermarket", years: [1958, 1972], tags: ["shop", "groceries", "kitchen", "town", "cooking"],
      p: [
        "The new supermarket on the edge of town is bigger than any store around. The doors swing open by themselves when you step on the mat, and the aisles go on and on under bright lights.",
        "Shopping carts stand nested in a long row. One gets pulled free, and its wheels squeak a bit as it rolls. Music plays softly from somewhere in the ceiling.",
        "There is so much to look at: pyramids of canned soup and stacks of cereal boxes, a freezer case full of frozen dinners in foil trays, and a bakery counter where the doughnuts are made right there. The produce section has oranges piled high and lettuce sprinkled with a fine mist.",
        "At the meat counter, the butcher wraps chops in white paper and writes the price in grease pencil. Someone hands out free samples of cheese on toothpicks.",
        "Trading stamps come with the receipt at the checkout, to be licked and pasted into stamp books at the kitchen table. The groceries go into tall brown paper bags, and a clerk carries them out to the car, where they are set carefully in the trunk beside the spare tire."
      ],
      talk: ["What would you have put in your cart first?", "Tell me about a store where you liked to shop for groceries."],
      tips: ["A grocery flyer or a few empty food boxes to look through make a good companion to this story.", "Invite {name} to plan a meal from the aisles in the story."] },

    { id: "rd-1960-backyard-cookout", title: "The Backyard Cookout", years: [1958, 1974], tags: ["cooking", "summer", "neighbors", "garden", "outdoors"],
      p: [
        "On long summer evenings the backyard grill comes out of the garage. The charcoal is piled into a pyramid and lit, and everyone waits for the coals to turn gray and glowing.",
        "Neighbors drift over from next door with a covered dish. There is potato salad in a big bowl, baked beans in a pot, deviled eggs on a special plate with hollows for each one, and a platter of sliced tomatoes from the garden.",
        "Hamburgers and hot dogs sizzle on the grill, and the smoke smells wonderful. The cook stands guard with a long spatula and an apron, flipping each burger at just the right moment.",
        "The picnic table is covered with a checked oilcloth. Ketchup, mustard and relish are passed from hand to hand. Lemonade sweats in a glass pitcher, and corn on the cob drips with butter.",
        "As the sky darkens, the kids run through the yard catching lightning bugs in jars with holes punched in the lids. The grownups sit in lawn chairs and talk while the coals fade to a soft glow. Someone brings out a watermelon, and the evening ends with sticky fingers and seeds spat into the grass."
      ],
      talk: ["What would you have brought to share at the cookout?", "Tell me about a summer evening outdoors that you enjoyed."],
      tips: ["Read this one outdoors or by a window on a warm day, if that is possible.", "Invite {name} to name a dish for the table, and add it to the story aloud."] },

    { id: "rd-1960-hardware-store", title: "The Hardware Store on Main Street", years: [1955, 1972], tags: ["tools", "shop", "workshop", "garden", "town", "repair"],
      p: [
        "The hardware store on Main Street has a wooden floor that creaks in all the same places, and a screen door that slaps shut behind every customer. Inside, it smells of oil, rope, cut keys and birdseed.",
        "The aisles are narrow and packed to the ceiling. There are bins of nails and screws sold by the pound, scooped into small paper bags and weighed on a scale. There are garden hoses in neat coils, cans of paint in every color, rakes and shovels standing in a barrel, and rows of hammers hung by their handles.",
        "At the back, the owner knows where everything is. Hold up a worn part, and its match is found in a drawer labeled in faded pencil. Advice comes free: how to fix a dripping faucet, which seed grows best in shade, when to set out the tomatoes.",
        "A key is cut on the grinding machine, which whines and throws a few sparks. A window screen is mended while you wait.",
        "On the way out, there is always one more thing to pick up, a box of matches or a packet of zinnia seeds, and the screen door slaps shut once more."
      ],
      talk: ["What project would you have come to the hardware store for?", "Tell me about a job around the house that you liked to do."],
      tips: ["A few safe, familiar things to hold, such as a large bolt and nut, a paintbrush or a seed packet, suit this story.", "If {name} would like to turn the nut on the bolt, offer hand-under-hand help and let {name} do the turning."] },

    { id: "rd-1960-beauty-parlor", title: "Saturday at the Beauty Parlor", years: [1958, 1972], tags: ["salon", "hair", "friends", "town", "shop"],
      p: [
        "On Saturday morning the beauty parlor is full, and the sound of conversation nearly drowns out the radio. The air smells of hair spray, shampoo and the sharp tang of a permanent wave.",
        "Along one wall stands a row of big hood dryers, each with a chair beneath it. Customers sit under them with rollers in their hair, leafing through magazines and raising their voices to be heard over the hum.",
        "At the sinks, hair is washed and rinsed with warm water, and a towel is wrapped around it like a turban. Then comes the setting: wet hair wound onto pink and blue rollers and pinned in place, row by row, with practiced fingers.",
        "The stylist and the customer chat the whole time about the weather, a favorite recipe, a wedding coming up and who has just moved onto the block. Everyone seems to know everyone.",
        "When the rollers come out, the curls are brushed and shaped. A cloud of hair spray settles it all into place, and a hand mirror is held up to show the back. Walking out the door, everyone stands a bit taller, careful not to let the wind get at the new set."
      ],
      talk: ["What would you have talked about under the dryer?", "Tell me about a place where you liked to have your hair done."],
      tips: ["A soft hairbrush or a few rollers to hold make a good companion to this story.", "If {name} would enjoy it, gentle hair brushing after the reading, with permission, continues the scene."] },

    /* ---------------- the 1970s ---------------- */
    { id: "rd-1970-roller-rink", title: "Skating at the Roller Rink", years: [1968, 1982], tags: ["skating", "music", "dancing", "friends", "evening"],
      p: [
        "On Friday night the roller rink is the place to be. Lights sparkle across the smooth wooden floor from a mirror ball hanging at the center, and the music is loud enough to feel in your chest.",
        "At the counter, rental skates are handed over in exchange for shoes. The skates are tan leather with orange wheels, laced up tight and double knotted. The first few steps onto the floor are wobbly, with a hand on the rail.",
        "Then the rhythm takes over. Skaters circle the rink in one long flowing stream, some gliding backward, some weaving in and out, some holding hands in pairs. The announcer calls a couples skate, and the lights dim to a soft blue.",
        "There are races for the bold and a limbo pole for the flexible. Between songs, everyone crowds the snack bar for soft pretzels and fountain drinks in waxy cups.",
        "By the end of the night, legs are tired and cheeks are flushed. The skates come off with a sigh of relief, and everyday shoes feel strange and heavy on the walk to the parking lot."
      ],
      talk: ["Would you have stayed near the rail or sailed around the rink?", "Tell me about a place where you liked to go on a Friday night."],
      tips: ["Music of the era, played softly, makes a good companion to this page.", "Let {name} tell about any skating, dancing or Friday nights out the story brings to mind."] },

    { id: "rd-1970-vegetable-patch", title: "The Backyard Vegetable Patch", years: [1968, 1985], tags: ["garden", "gardening", "outdoors", "kitchen", "summer"],
      p: [
        "Every spring the backyard vegetable patch is dug up and raked smooth, and the planting begins. Seed packets with bright pictures are lined up on the porch step: green beans, zucchini, cucumbers, lettuce and, of course, tomatoes.",
        "Rows are marked with string tied between two sticks. Seeds go into the soil a finger deep, and each packet is slipped over a stake at the end of its row, so every row keeps its name.",
        "Then comes the waiting and the watering. Every evening the hose is pulled out, and the soil darkens and smells rich and earthy. Tiny green shoots appear, then leaves, and then, almost overnight, the plants are knee high.",
        "By midsummer there is more than anyone can use. Zucchini grow as big as baseball bats, and bags of them are left on neighbors' doorsteps. Tomatoes ripen on the vine, warm from the sun, and the best ones are eaten right there with a shake of salt.",
        "Weeding is done in the cool of the morning, kneeling on a folded cushion. Rabbits nibble at the lettuce no matter what, and a scarecrow keeps watch over it all. When the first frost comes, the last green tomatoes go on the windowsill to ripen."
      ],
      talk: ["What would you have planted first in the vegetable patch?", "Tell me about a garden you enjoyed, your own or someone else's."],
      tips: ["A seed packet, a pot of soil or a fresh tomato to hold brings the garden to the table.", "If {name} would like to scoop soil into a pot, offer hand-under-hand help and let {name} set the pace."] },

    { id: "rd-1970-station-wagon", title: "The Road Trip in the Station Wagon", years: [1968, 1982], tags: ["cars", "travel", "driving", "summer", "family"],
      p: [
        "The station wagon is packed to the roof for the summer road trip. Suitcases are tied on top under a tarp, and the back is filled with pillows, a cooler, a bag of snacks and a stack of road maps folded every which way.",
        "The trip starts before sunrise, while the roads are empty. The engine hums, the headlights sweep across sleeping houses, and the radio is turned down low.",
        "Once the sun is up, the miles roll by. There are ways to pass the time, like spotting license plates from faraway states and counting cows on one side of the road. Billboards announce a cave to tour, a giant ball of twine and homemade fudge just ahead.",
        "Lunch is at a roadside picnic table, with sandwiches from the cooler and potato chips that crunch. At the gas station, the attendant fills the tank, checks the oil and washes the windshield, and there is a cold bottle of soda from the machine.",
        "In the evening the motel sign glows with a neon vacancy light. There is a swimming pool shaped like a kidney bean, and the day ends with a cannonball splash and a long, deep sleep."
      ],
      talk: ["Where would you have liked the station wagon to take you?", "Tell me about a trip or a vacation you enjoyed."],
      tips: ["A road map or a postcard to unfold and look at makes a good companion to this story.", "Invite {name} to name a place worth the drive, and follow the talk from there."] },

    { id: "rd-1970-dinner-party", title: "Friends Over for Dinner", years: [1968, 1982], tags: ["cooking", "friends", "kitchen", "evening", "entertaining"],
      p: [
        "Friends are coming over for dinner, and the whole afternoon goes into getting ready. The good dishes come down from the high shelf, and the table is set with cloth napkins and candles in tall holders.",
        "In the kitchen, a recipe card is propped against the sugar bowl. The fondue pot is the star of the evening, bright orange enamel with long skinny forks in matching colors. Cheese is grated into a mountain, and bread is cut into cubes and piled in a basket.",
        "There is also a gelatin salad set in a ring mold, a tray of deviled eggs, and a pineapple upside-down cake cooling on the counter. A cheese ball rolled in chopped nuts waits with a fan of crackers around it.",
        "When the doorbell rings, coats are hung in the hall closet and a record goes on the turntable. Everyone gathers around the table, dipping bread into the bubbling cheese and laughing whenever a piece slips off a fork into the pot.",
        "The talk goes on long after the plates are cleared. Coffee is poured, the cake is sliced, and the candles burn down low before anyone thinks of going home."
      ],
      talk: ["What dish would you have brought to a dinner party like this one?", "Tell me about a meal you enjoyed sharing with friends."],
      tips: ["A recipe card to hold and read together makes a good companion to this story.", "If {name} cooked for guests, invite {name} to describe a dish that always went over well."] },

    { id: "rd-1970-new-bicycle", title: "A Ride on the New Bicycle", years: [1968, 1985], tags: ["bicycle", "cycling", "outdoors", "neighborhood", "summer"],
      p: [
        "The new bicycle stands in the driveway, shining in the morning sun. It has a long banana seat, high handlebars with streamers at the ends, and a bell that rings with a bright, cheerful ding.",
        "The first ride is down the driveway and out into the street. The pedals turn, the wheels click, and the neighborhood rolls past faster than walking ever could. Wind rushes past your ears, and the streamers flutter and snap.",
        "All summer long, the bicycle goes everywhere: to the pool, to the corner store for a frozen treat, to a friend's house a few streets over. A playing card clipped to the frame with a clothespin flaps against the spokes and sounds like a motor.",
        "There are long rides to the edge of town and back, races down the hill on the quiet side street, and slow, lazy loops around the block in the evening, waiting to be called in for supper.",
        "At night the bicycle leans against the garage wall, its front wheel turned just so. In the morning it is ready to go again, and so is everyone who rides it."
      ],
      talk: ["Where would you have ridden first on a brand-new bicycle?", "Tell me about a way you liked to get around town."],
      tips: ["A bicycle bell to ring at the start and the end of the reading adds a cheerful sound.", "Let {name} describe a bicycle, a car or any way of getting around that comes to mind."] },

    { id: "rd-1970-public-library", title: "An Afternoon at the Public Library", years: [1965, 1985], tags: ["reading", "books", "library", "town", "quiet"],
      p: [
        "The public library sits on the corner behind a wide set of stone steps. Inside, it is cool and quiet, and the air smells of paper, floor wax and the radiators that tick in the winter.",
        "At the front desk, the librarian stamps due dates on cards with a rubber stamp that thumps on the ink pad. Each book has a paper pocket glued inside the cover, holding its card.",
        "The card catalog stands in the middle of the room, a tall wooden cabinet with dozens of small drawers. Pulling one out and flipping through the cards is a quiet pleasure. A pencil and a slip of scrap paper wait nearby for writing down where a book is shelved.",
        "There are tall shelves of novels, travel books with glossy photographs of faraway places, cookbooks, gardening guides and magazines hung on wooden rods. A long table by the window holds the newspapers, where a few regulars read every page.",
        "Some visitors carry a stack of books to a soft chair in the corner and stay for hours. Others leave with an armful, enough to last until the next visit, already looking forward to the first chapter."
      ],
      talk: ["What kind of book would you have carried home from the library?", "Tell me about a book or a magazine you enjoyed reading."],
      tips: ["A favorite magazine or a large-print book to hold after the reading continues the scene.", "Read in a calm, library voice, and let the quiet between paragraphs be part of the story."] }
  ];

  /* ---- build the entries ---- */
  var ALL = [], REVIEW = [], BY_ID = {};
  DATA.forEach(function (r) {
    var e = { id: r.id, title: r.title, years: [r.years[0], r.years[1]], tags: r.tags.slice(), faith: r.faith || "",
      text: r.p.join("\n\n"), talk: r.talk.slice(), tips: r.tips.slice(), review: r.review === true };   // a story is approved unless it says review: true
    if (e.review) REVIEW.push(e.id);
    BY_ID[e.id] = e;
    ALL.push(e);
  });

  function era() { return root.CogniEra || null; }
  function wordCount(s) { return String(s || "").split(/\s+/).filter(function (w) { return /[A-Za-z0-9]/.test(w); }).length; }
  function paragraphs(e) { return String(e && e.text || "").split(/\n\s*\n/); }
  function decadeOf(e) { var m = /^rd-(\d{4})-/.exec(e && e.id || ""); return m ? Number(m[1]) : Math.floor(((e.years[0] + e.years[1]) / 2) / 10) * 10; }
  function words(e) { return [e.title, e.text, e.talk.join(" ")].join("\n"); }

  /* the CogniBanks.fits rule, plus CogniEra.datedOk on the story's own words */
  function fits(e, born, decades) {
    born = Number(born) || 0;
    if (born > 1800) {
      var E = era();
      var touches = E ? E.overlaps(e.years[0], e.years[1], born) : (e.years[0] <= born + 28 && e.years[1] >= born + 7);
      return touches && (!E || E.datedOk(words(e), born));
    }
    if (decades && decades.length) return decades.some(function (d) { d = Number(d); return e.years[1] >= d && e.years[0] <= d + 9; });
    return true;
  }
  function faithOk(e, faith) { return !e.faith || (!!faith && String(faith).toLowerCase() === e.faith); }

  function randOf(R) {
    if (typeof R === "function") return R;
    if (R && typeof R.next === "function") return function () { return R.next(); };
    return Math.random;
  }
  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* "baking", "bakes" and "baker" meet the tag "baking"; "gardening" meets "garden" */
  function stem(w) { w = String(w).toLowerCase(); var s = w.replace(/(ing|ers|er|es|e|s)$/, ""); return s.length >= 3 ? s : w; }
  function preferStems(prefer) {
    var out = [];
    (Array.isArray(prefer) ? prefer : prefer ? [prefer] : []).forEach(function (p) {
      String(p || "").toLowerCase().split(/[^a-z]+/).forEach(function (w) { if (w.length >= 3) out.push(stem(w)); });
    });
    return out;
  }
  function preferred(e, stems) {
    if (!stems.length) return false;
    return e.tags.some(function (tag) {
      return String(tag).toLowerCase().split(/[^a-z]+/).some(function (tw) {
        if (tw.length < 3) return false;
        var t = stem(tw);
        return stems.some(function (s) { return s === t || (s.length >= 4 && t.length >= 4 && (s.indexOf(t) === 0 || t.indexOf(s) === 0)); });
      });
    });
  }

  function poolFor(o) {
    var avoid = typeof o.avoid === "function" ? o.avoid : null;
    return ALL.filter(function (e) {
      if (!fits(e, o.born, o.decades) || !faithOk(e, o.faith)) return false;
      if (!avoid) return true;
      var parts = [e.title, e.text].concat(e.talk, e.tips.map(function (t) { return t.replace(/\{name\}/g, ""); }));
      for (var i = 0; i < parts.length; i++) if (avoid(parts[i])) return false;
      return !avoid(words(e));
    });
  }
  function memoryName(o) { return "stories-" + (o.pool || "reading"); }

  /* record one story as used, through CogniVariety.take on the whole fitting pool (a smaller pool would make it forget the others) */
  function record(e, pool, o) {
    var V = root.CogniVariety;
    if (!V || !e || pool.indexOf(e) < 0) return;
    var front = { pick: function (l) { return l[0]; }, shuffle: function (l) { return l.indexOf(e) >= 0 ? [e].concat(l.filter(function (x) { return x !== e; })) : l.slice(); } };
    V.take(pool, "id", front, 1, { pool: memoryName(o) });
  }

  function pick(o) {
    o = o || {};
    var rand = randOf(o.R), n = Math.max(1, Number(o.n) || 1), V = root.CogniVariety;
    var pool = poolFor(o), stems = preferStems(o.prefer);
    if (!pool.length) return [];
    var order;
    if (V && typeof V.used === "function") {
      /* the same notion of "fresh" as CogniVariety.take: never used lately; with the pool spent, all but the quarter used most recently */
      var inPool = {}; pool.forEach(function (e) { inPool[e.id] = 1; });
      var used = V.used(memoryName(o)).filter(function (id) { return inPool[id]; });
      if (used.length >= pool.length) used = used.slice(used.length - Math.floor(used.length / 4));
      var at = {}; used.forEach(function (id, i) { at[id] = i + 1; });
      var fresh = pool.filter(function (e) { return !at[e.id]; }), stale = pool.filter(function (e) { return at[e.id]; });
      stale.sort(function (a, b) { return at[a.id] - at[b.id]; });
      var freshPref = fresh.filter(function (e) { return preferred(e, stems); }), freshRest = fresh.filter(function (e) { return !preferred(e, stems); });
      order = shuffle(freshPref, rand).concat(shuffle(freshRest, rand),
        stale.filter(function (e) { return preferred(e, stems); }), stale.filter(function (e) { return !preferred(e, stems); }));
    } else {
      order = shuffle(pool.filter(function (e) { return preferred(e, stems); }), rand).concat(shuffle(pool.filter(function (e) { return !preferred(e, stems); }), rand));
    }
    var out = order.slice(0, n);
    var keep = o.record === false ? 0 : typeof o.record === "number" ? Math.max(0, Math.floor(o.record)) : 1;
    for (var i = 0; i < out.length && i < keep; i++) record(out[i], pool, o);
    return out;
  }
  /* a spare from pick was printed instead of the first: mark it used too */
  function use(e, o) { o = o || {}; if (typeof e === "string") e = BY_ID[e]; record(e, poolFor(o), o); }

  var api = { ALL: ALL, REVIEW: REVIEW, BY_ID: BY_ID, wordCount: wordCount, fits: fits, pick: pick, use: use, paragraphs: paragraphs, decadeOf: decadeOf };
  root.CogniStories = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
