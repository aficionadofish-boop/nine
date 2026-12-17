# Nine

Nine Men's Morris (malom) against the clock, for two players on one screen or online. Any move can be made. An illegal one loses the game.

- Open `index.html`. Nothing to install.
- Clock: seconds in total and seconds gained per move, both multiples of 9. Presets 81 + 0, 9 + 9, 27 + 9.
- Online: press PLAY ONLINE and send the link. The page has to be hosted somewhere both players can open.
- Moves travel through a public MQTT relay, so the players never connect to each other directly. Each player's own page keeps their clock, so lag doesn't cost time. That also means a determined cheat could fake it.
- If the link drops, the missing player's clock is stopped on the other screen. Reloading the page returns to the game.
- Draw: 27 turns each without a capture, once all pieces are placed.

Tests: `node --test "tests/*.test.js"`. MQTT.js is MIT licensed, the fonts are OFL (see `fonts/`).
