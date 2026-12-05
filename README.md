# Wordkitchen

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/moonku-ai/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-v4/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/moonku-ai/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01-v4/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

A word cooking game for the [Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) bounty on make.fun.

**Spell it. Serve it.** Customers sit down and order a word. Spell it from your
letter pantry and serve it before their patience runs out. Serve dishes in a
row to build your Rush multiplier — but watch the stove: serving in the golden
zone (40–80°) doubles your tips, and at 90° the dish burns. Survive 5 days,
spend your coins in the shop between days, and earn five stars.

## How to play

- **Read the ticket** — the word on it is what the customer wants.
- **Spell it** — click pantry letters or type. Enter serves, Backspace undoes a letter, R refreshes the pantry, Esc pauses.
- **Serve it** — a matching word pays its letter value plus a speed tip. Any other real word sells as the cheaper Daily Special. A made-up word burns: no pay, more heat.
- **Mind the stove** — every dish adds heat. Golden zone doubles tips; 90° burns the next dish.
- **Survive 5 days** — a customer who waits too long leaves angry and costs a heart. Lose all 3 hearts and the kitchen closes.

## Run it

Serve `game/` with any static server and open `game/index.html` — no build
step, no network, no dependencies. Or open the file directly in desktop Chrome.

## Files

- `game/index.html` — markup and styles
- `game/js/words.js` — the word list, letter values, and the letter bag
- `game/js/logic.js` — the pure game rules (testable in Node)
- `game/js/audio.js` — synthesized Web Audio SFX and music
- `game/js/render.js` — everything the player sees
- `game/js/app.js` — wiring: input, loop, screens, screenshot scenes
- `main.ts` — the make.fun hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `screenshots/` — 3–4 real renders of the game
- `tests/` — Node tests for the word list and the rules, plus a balance simulation

## License

MIT — see [LICENSE](LICENSE).
