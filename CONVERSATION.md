# The conversation behind Unknown Game

This game was made by Kevin, prompting almost entirely in emojis, and Claude, writing the code. This is what they said to each other on 28 December 2026, word for word.

Lines marked with a bar are what Claude said while working. The work itself (code, test runs, screenshots) is left out. The concept images and the video that come up are not in this repository.

## Kevin: the opening message

I want you to start a new folder in the games folder

We'll be making a browser game, but I'll be prompting you with only emojis after this message.

Some emojis you need to look out for:

✨ = make it look better  
🫣 = show me a preview  
🖼️ = use image generator via fal MCP to make concept images and show me (3 at a time)  
🚢 = push to Github

Github: https://github.com/kevintngo/unknown-game.git  
MIT License  
Hosted on Github Pages

**Claude**

> I'll set up the folder and check what's already in the GitHub repo.

> The repo is public and empty, so there's nothing to overwrite. I'll use plain files with no build step, which GitHub Pages can serve straight from the main branch.

The folder is ready at `games/unknown-game`. It runs locally with no errors, and for now it's just an empty dark canvas waiting for a game.

- **GitHub:** it's connected to your repo, which is public and still empty. I haven't committed or pushed anything; that waits for your first 🚢.
- **Hosting:** there's no build step, so GitHub Pages can serve the files as they are. I'll turn Pages on with the first 🚢, and the game will be at https://kevintngo.github.io/unknown-game/.
- **License:** MIT, in your name.
- **Emoji key:** ✨, 🫣, 🖼️ and 🚢 are saved to memory, so they'll still work in later sessions.

I'll read any other emoji as direction for the game, tell you in a line how I took it, and build from there.

Ready for your first emoji.

## Kevin: 🐭🧣🔫<br>🖼️

**Claude**

> A scarfed mouse with a gun. I'll make three concepts of that, each with a different look and way of playing. First I'm checking your saved art preferences and picking an image model.

> I'm using Nano Banana 3. The three concepts differ in camera, art style, setting and gun, so there's a real choice between them.

> All three came back in widescreen. I'll save them and look closely before showing you.

> All three are strong enough to show as they are, so here they are.

I read 🐭🧣🔫 as a small mouse in a big scarf with a gun. The three concepts are in the gallery above, in this order:

| | Game | Look | Scarf and gun | Enemies |
|---|---|---|---|---|
| 1️⃣ | **Greenhouse:** side-scrolling run-and-gun across potting benches on a rainy night | Ink and gouache painting | Long mustard scarf, brass blaster that fires dried peas | Armoured slugs and earwigs |
| 2️⃣ | **Fish market:** top-down arena shooter on wet tiles after closing time | Chunky stylised 3D | Teal and cream striped scarf, oversized brass hand cannon | Escaped crabs, some with rubber bands still on their claws |
| 3️⃣ | **Goose:** boss fights against ordinary animals that are enormous to a mouse | Bold linocut print | Red scarf, green toy water pistol | One goose, not impressed |

**My pick is 2️⃣.** Crabs coming from every side make a fun game straight away, it suits mouse and keyboard or touch, and the mouse stands out clearly against the floor. 3️⃣ is the funniest and most distinctive picture, but each boss would need a lot of animation. The goose could also turn up as a boss in 2️⃣.

The images are saved in `unknown-game/concepts/`, and I've set git to ignore that folder so they won't go up with a 🚢.

Which one should I build: 1️⃣, 2️⃣ or 3️⃣ (or 🖼️ for three more)?

## Kevin: 2️⃣ 🦀 ⛔

**Claude**

> I read that as: build the fish market, but no crabs. Other things will have to escape from the ice instead, and I'll keep every crustacean out so nothing comes across as a crab.

> Next, the market: floor, walls, crates, ice, lamps and the price paddle.

> Now the creatures, effects and game rules.

> Next: rendering (wet floor reflections, lamps, colour grade), controls, sound and the main loop.

> It already looks like the concept on the first load. The ice looks like sugar, though, the mouse is washed out, and shadows are weak. I'll look closer and watch it play.

> The pufferfish are very funny, and the eel coming up through a real drain works. Now a proper look from the game camera, with the autopilot playing several waves.

> The culprit is the pool of unused pearls, parked under the floor at zero size. Drawing only the ones in use is better for the game too, so I'll do that for every effect pool.

> I'm fixing the last few spots where creatures and ice press into each other, then I'll test the game properly in the browser.

> The ending framed the mouse but left the "Sold" paddle off screen, so I'm fixing that, then checking restart and phone layout.

I read `2️⃣ 🦀 ⛔` as "build the fish market, but no crabs", so there are no shellfish with claws at all. The game is playable now, open in the browser pane at http://localhost:5240.

**Who escapes from the ice instead**
- **Whelks** duck into their shells when shot and skate off, knocking the others over.
- **Pufferfish** swell up when you get close and whizz away like balloons when beaten. A giant one comes every fifth wave.
- **Eels** push up through the floor drains and wind after you.
- **Scallops** clap their way around and spit pearls. Their shells protect them when shut.

**How it plays**
- **Health:** the scarf is your health bar. Each hit snips a piece off both ends, and after a wave a ball of yarn rolls in to knit some back.
- **Score:** it's written on the market's price sign. When you lose, the sign lands next to the mouse and reads "Sold".
- **Controls:** WASD and mouse, two thumbs on a phone, or a gamepad. M mutes the sound.

**What I checked**
- Shooting, waves, losing, restarting, yarn and the phone layout all work, with no errors.
- I haven't listened to the sound, or tried a gamepad or a real phone.
- I measured whether things pass through each other. The big overlaps are fixed, but small brief ones remain. The longest-lasting is a spike on the giant puffer grazing a foam box; fins also clip crates and the mouse's feet cross in quick turns.
- I left ice chunks touching in their piles and tiny shell bits overlapping on purpose.

Everything is drawn in code with three.js, which is included in the project, and nothing was spent on fal for this step. Nothing is on GitHub yet.

Shall I 🚢 it?

## Kevin: 🚢

**Claude**

> Your other public repos use GitHub's private no-reply address, so I'll use that here instead of publishing your real email.

## Kevin: 🐭 ➡️

**Claude**

I read 🐭 ➡️ as "the mouse moves on": once the market is cleared, a way out opens on the right and leads to a new area, instead of staying in one room. That's queued for my next step, alongside finishing the 🚢. If you meant something else, like the mouse simply facing or running right, send me another emoji and I'll switch.

## Kevin: 🔊 🎶 ✨

**Claude**

I read 🔊 🎶 ✨ as "make it sound better, and add music". That's queued for my next step: richer sound effects, plus a soundtrack, since the game has no music yet. M will mute both.

## Kevin: 🐌 🐍 ❌<br>👾 ✅

**Claude**

I read 🐌 🐍 ❌ 👾 ✅ as "drop the snails and the snakes, and bring in little monsters instead". At my next step I'll take out the whelks and the eels and put original alien-style creatures in their place; the pufferfish and scallops stay unless you ❌ them too.

## Kevin: ✨✨✨

**Claude**

I read ✨✨✨ as "make it look much better", so I'm queuing a big visual pass as my next step. It will cover the market, the new area and the new monsters: richer lighting, materials and effects, still dark and moody.

> I'm building now, starting with the new little monsters that replace the snails and eels. After those come the way out and the new area, then the visual pass, then sound and music.

## Kevin: 🐭 ❤️ ❤️ ❤️‍🩹

**Claude**

I read 🐭 ❤️ ❤️ ❤️‍🩹 as "give the mouse three hearts that can be hurt and healed". At my next step I'll add them to the screen: each hit takes half a heart, and the ball of yarn mends half. The scarf will still get shorter with each hit too.

## Kevin: 🐭 ➡️<br>🐭 ➡️<br>🐭 ➡️

**Claude**

I read three 🐭 ➡️ as "keep moving on": three new areas in a row instead of one, each with its own way out on the right once it's cleared. I'll plan for that at my next step, starting with the first exit and area. If you just meant "hurry up and get to the next area", send ⏩ and I'll stick to one for now.

## Kevin: 😱 🔺 🔺 🔺

**Claude**

I read 😱 🔺 🔺 🔺 as "turn up the fear, step by step": each of the three new areas gets scarier and harder than the one before, with darker rooms, nastier monsters and tenser music. That's queued for my next step. If you meant scarier everywhere from the start, send 😱 on its own.

## Kevin: 🐭 ➡️ 👹

**Claude**

I read 🐭 ➡️ 👹 as "the mouse's journey ends at a big bad boss": a huge original monster waiting at the end of the third new area, as the last and scariest fight. That's queued for my next step. If you meant a boss guarding every exit, send 👹👹👹.

## Kevin: ✨✨✨<br>✨✨✨<br>✨✨✨

**Claude**

I read nine ✨ as "go all out on the looks", with one row of ✨✨✨ for each of the three new areas. At my next step I'll stretch the visual pass so each area gets its own full treatment (its own light, floor, air and effects), and the market, the monsters and the boss get polished too. If you meant one particular thing should shine, send its emoji with a ✨.

## Kevin: 🎥 ▶️ 🎮 💾 Ⓜ️ 🅿️ 4️⃣

**Claude**

I read 🎥 ▶️ 🎮 💾 Ⓜ️🅿️4️⃣ as "record a video of the game being played and save it as an MP4". It's queued for my next step, and I'll record once the new looks, sound and music are in, so the video shows the mouse going from the market through all three new areas to the boss. If you want a quick clip of how it looks right now instead, send ⏩ 🎥.

> All four rooms and the boss now run in the browser, and I'm polishing the look of each one. The boss comes first, because the camera cuts off its head. Sound, music and the MP4 come after that.

> The market already looks right. In the boss room I'll pull the camera back, tilt it up and give the boss its own light.

> Winning, losing and the doorway all work. Next I'll clean up the noisy eyes, add morning light when you win, and look at the frozen shapes in the cold store.

> The cold store needs its scare to read more clearly. I'll make the ice glow and crack inside, and give each frozen thing hands that press on the side nearest the mouse.

> The ice is properly creepy now, and frames take about 8 ms even at 2880×1620, so there's room to spare. Next is sound: richer effects, a different echo for each room, and the soundtrack.

> Now I'll measure the sound. I can't hear it, so I'll render every tune and effect to files and check levels, clipping and spectra.

> The pitch and tempo are right and nothing clips. But the mix is almost all deep bass, which laptop speakers would swallow, and some monster voices are too quiet. I'll rebalance it.

> Levels are balanced now. While checking the harmony I found one wrong chord in the packing hall tune, so I'll fix that. Then I'll play the whole game through with real damage switched on.

> Good thing I checked: monsters get wedged behind boxes and never reach the mouse, and one game stalled on the way to the hall's exit. I'll look at both.

> Better, but a few rounds still stall, so I'll watch exactly what happens in three of them.

> The "monsters inside each other" were knocked-out ones skating through one another. They'll now bounce off each other like curling stones.

> A replay turned up a real problem: in one game the mouse got stuck in the doorway to the second area. Fixing that first.

> The giant puffer can land in a pocket behind a foam box that it's too fat to leave, and the box blocks the shots. I'll have it leap over the boxes and land in the open.

> All 145 starting spots in the four rooms can walk to the way out, and all seven replays win. Now the full check of every scene, with no shortcuts, while I set up the video recorder.

> The full check is finished after the last code change, and no monster's feet go through the floor any more. Now picking a good game to film.

> Game 17 is the one: about two minutes, two hits in the boss fight, and yarn mending the hearts before the win. Checking the first frame, then filming.

> Filming runs at about 38 frames a second, so roughly three minutes in total. Meanwhile I'm updating the README and my notes.

> The picture is done: 2 minutes 4 seconds, from the market to the win. The sound is rendering, so I'm looking through the frames in the meantime.

> The full check matches the last one, so softening the flash changed nothing else. The filming hadn't started, so I'm starting it now.

> Filmed: 1 minute 58 seconds, ending in a win. Checking the flashing and the frames while the sound renders.

> The sound is nearly rendered. The ending isn't good enough yet: the "Open" sign is washed out and the room doesn't feel like morning. I'm fixing the light.

> Sound is done, with no clipping. Now the morning light.

> Both signs are readable now and the ending feels like morning. I'm filming the whole thing once more so the video matches the final game, with the full check running alongside.

> This take played out slightly differently from the last one, so it needs its own soundtrack. I'll render that next, and look at the phone layout in a second tab while it runs.

> The ending is right now: morning light, a readable "Open" sign, and three mended hearts. Checking the phone layout while the sound finishes.

> The MP4 is finished: 2:04, 1080p at 60 frames a second, with sound. Last step: a flash check on the final file, a clean load of the game, and clearing away my recording tools.

> With the monsters calmed, what's left shows up on every shot. It could be the muzzle light, or just tiles sliding past the camera, so I'm testing each separately.

> The muzzle light does add real flashes in the bright market, where it falls on pale tiles. In the darker rooms it's harmless. Finding a level that keeps the look without the strobing.

> At half strength or less, the muzzle light disappears into the normal movement of the scene. I'm setting it lower in the two brighter rooms, then doing the final filming and the full check together.

> The final take looks right in every room, and its sound is ready. Putting the MP4 together and clearing up.

The whole journey is playable now, and the video is saved as an MP4: `unknown-game.mp4` (2:04, 1080p, with sound). All of it is only on this Mac so far.

**The way right**

| | Area | What's new there |
|---|---|---|
| 1 | Fish market | Little monsters stacked on each other's heads; a purple one that uses a drain grate as a shield |
| 2 | Packing hall | Conveyor belts that carry you, the monsters and the ice |
| 3 | Cold store | Things frozen in ice that watch you, and creatures that only creep closer when you look away |
| 4 | The sump | The Landlord 👹, who fills the back wall |

- **Harder and scarier:** each area is darker and tougher than the last, with tenser music. If you lose, you restart in the area you reached.
- **Boss:** it slams, sweeps, spits monsters and breathes in. Knock a monster down its throat while it does.
- **Hearts:** you have three, and each hit costs half a heart. Yarn mends half.
- **Flashing:** the boss and the giant pufferfish flashed white too fast when hit, so I toned that down.

**The video:** the computer is playing, not a person. It skips some waves to stay short, so a full game takes about three and a half minutes.

**What I checked**
- The computer finished every full game in the last rounds of test runs, and there are no errors.
- Some things still pass through each other briefly. The worst is the cannon dipping into a drum for a split second on a fast turn; the scarf and whiskers also clip things.
- On a phone held upright, the boss can be partly off screen. Sideways is fine.
- I haven't heard the sound, only measured it, and I haven't tried a gamepad or a real phone.

To skip ahead, add `?room=1`, `?room=2` or `?room=3` to http://localhost:5240.

Shall I 🚢 it?

## Kevin: 🗒️ 💾

**Claude**

> I read that as "write up the notes and save them", so I'm making one notes file for the project, checked against the code as it is now.

## Kevin: 🚢

**Claude**

I read 🚢 as "push it to GitHub", so at my next step I'll commit and push the new version: all four areas, the monsters, the Landlord, the hearts, and the new looks, sound and music. That also updates the live game at https://kevintngo.github.io/unknown-game/. The video and concept images stay on this Mac, since git ignores those folders.
