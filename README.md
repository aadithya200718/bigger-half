# Bigger Half

**One straight cut, and you both get more than half.**

[Open the app](https://aadithya200718.github.io/bigger-half/)

![A cake split by one straight cut, with each person's share adding up to more than 100%](og.png)

Photograph a pizza or cake, circle it, tap the toppings people care about, and say who loves what. Bigger Half finds the straight cuts that give everyone more than a fair share, judged by their own taste.

It's for the parent holding a knife over an unevenly topped cake while two kids watch. Today they eyeball it, or use "you cut, I choose".

## How can the shares add up to more than 100%?

People value different bites. If one person would trade frosting for strawberries and the other would trade the opposite way, a cut that sends each topping to its fan leaves both with more than half *of what they care about*.

1. Each person's taste gives every ingredient a weight. The whole food is worth exactly 1 to everybody.
2. For two people, the solver tries 180 angles and 95 positions per angle, then zooms in on the best few. It keeps the line where the least happy person is happiest.
3. For three to six people it cuts pieces again, choosing who goes on each side. Each step keeps at least a proportional share for everyone, following the Even–Paz argument.

**Identical pieces** mode ignores taste and splits every ingredient as evenly as straight cuts allow. With two people and two ingredients, an exact split always exists (the ham sandwich theorem).

## Limits

- It sees only the top and assumes even thickness. Photograph from straight above.
- Toppings are found by colour, so tomato sauce and pepperoni can blur together. Paint and Erase fix that.
- With three or more people everyone gets a fair share, but someone may still prefer another piece. The app says so when that happens.
- It believes what people say about their tastes. Someone who knows the others' answers can lie to gain.
- With several toppings, one cut usually can't make identical pieces. The app shows how far off it is.

## Privacy

There is no server and no tracking. Photos are processed in the browser and never uploaded. Only the names you type are saved, in your browser's local storage.

## Run it

Plain HTML, CSS and JavaScript, with no build step and no dependencies.

```sh
npm run serve   # http://localhost:8123 (needs Python)
npm test        # needs Node 22 or newer
```

| File | Job |
| --- | --- |
| `js/solver.js` | Finds and measures the cuts |
| `js/segment.js` | Finds the food and toppings by colour |
| `js/stage.js` | Geometry and drawing |
| `js/demo.js` | Draws random example foods |
| `js/app.js` | Interface, camera and editor |

[docs/ideas.md](docs/ideas.md) lists the 30 ideas considered, and what already existed.

MIT licensed. The bundled fonts, Bagel Fat One and Familjen Grotesk, are under the SIL Open Font License.
