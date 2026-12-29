# Unknown Game

A browser game, prompted entirely in emojis.

Play it at https://kevintngo.github.io/unknown-game/

## The game

A mouse with a long scarf and a brass cannon is locked in a fish market after closing time, and it isn't alone.

- Clear a room and the shutter on the right rolls up. The way leads from the market through the packing hall and the cold store down to the sump, where the Landlord lives.
- Each room is darker, harder and tenser than the last, and the band plays along.
- Three hearts, half a heart to a hit. The scarf gets shorter too, until a ball of yarn turns up.

| | Move | Aim and shoot | Mute |
|---|---|---|---|
| Keyboard and mouse | WASD or arrows | Mouse, hold the button | M |
| Phone | Left thumb | Right thumb | |
| Gamepad | Left stick | Right stick | |

Pictures, sound and music are all made by the code while you play.

## Run it locally

```bash
python3 tools/serve.py
```

Then open http://localhost:5240. Add `?room=1`, `?room=2` or `?room=3` to start further on, or `?auto` to watch it play itself. There is no build step: the files in this repository are the site.

## License

[MIT](LICENSE). Drawn with [three.js](https://threejs.org), which is included in `vendor/three` under its own MIT license.
