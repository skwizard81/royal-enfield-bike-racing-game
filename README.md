# Royal Enfield Bike Racing Game

Unofficial fan project.

**[Play it in your browser](https://skwizard81.github.io/royal-enfield-bike-racing-game/)** (computer or phone).

A 3-lap motorcycle race against 7 computer riders on an off-road dirt trail at sunset, with jumps, dips, tyres, boulders and mud. It runs in the browser, on a computer or a phone.

![The player's Scram 411](docs/screenshot.jpg)

## How it was built

* Three.js and Vite, with no game engine.
* The bikes and riders are shaped in code. No bike models were downloaded.
* The player's Scram 411 is modeled from photos of a real bike.
* Built with Claude Code.

## Play

On a Mac, double-click `Play Royal Enfield Racing.command`. The game opens in your browser.

If macOS blocks the file, run `npm start` in this folder instead.

| Key | Action |
|---|---|
| Enter | Start, or race again |
| Up / W | Throttle |
| Down / S | Brake |
| Left, Right / A, D | Steer |
| Space | Nitro |
| F | Throw a water ball |
| Left and right on the start screen | Pick your bike |
| G | Kick |
| C | Change camera |
| P or Esc | Pause |
| M | Mute |
| R | Restart |

## Fighting

Riders throw water balls at whoever is ahead of them and kick whoever is alongside, including each other. Your throws hit a rider roughly in line with you, up to 45 m ahead. A rider with no health left falls off, and gets back up after a moment.

## On a phone

Hold the phone upright or sideways. Hold the screen to speed up, lift to slow down and brake, tilt to steer, and use the NITRO button for a burst, THROW to throw water balls and KICK to kick. The game offers full screen; on iPhone, use Share, then Add to Home Screen. If the tilt sensor is off or refused, drag your finger left and right to steer. Phones get lighter graphics.

## Bikes

You ride a Scram 411. The rivals ride a Himalayan, Classic 350, Continental GT 650, Interceptor 650, Hunter 350, Meteor 350 and Bullet 350. All are lookalikes shaped in code, not exact replicas.

This is an unofficial, non-commercial fan project. It is not affiliated with or endorsed by Royal Enfield. Royal Enfield's name, logo and designs belong to the company.

## Credits

* Sky `belfast_sunset_puresky`, texture `coast_sand_01` from Poly Haven (https://polyhaven.com), CC0.
* Three.js, MIT license.

## Racing

* Pick a difficulty on the start screen with 1, 2 or 3. Press Q after a race, or while paused, to change it.
* Brake when the red BRAKE arrow shows. Hitting a barrier costs more than half your speed.
* Ride close behind a rival (SLIPSTREAM) to go faster and refill nitro.

`node tools/simulate.mjs` runs whole races without graphics to check the balance.
