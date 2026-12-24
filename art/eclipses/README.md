# 熔心圆庭 · 人物与场景素材

使用内置 ImageGen 的文生图模式生成三张原创画稿，再转为 JPEG。本版保留熔岩谷远景。前两张图是改用 [AI 选手形象](../../characters/README.md)之前的头像存档。

| 文件 | 内容（从左上到右下） |
| --- | --- |
| [heroes.jpg](heroes.jpg) | 星弦、烬羽、晷羽、折跃星陨 |
| [rivals.jpg](rivals.jpg) | 日珥、潮汐折跃师、氢曜、星棘 |
| [caldera.jpg](caldera.jpg) | 圆庭下方的熔岩谷 |

当前构建脚本只嵌入这里的 caldera.jpg。两张头像图各按 2 × 2 等分，留出三个像素的采样边界。下列内容为最终生成提示词。

## heroes.jpg

```text
Use case: stylized-concept
Asset type: one square 2 × 2 portrait texture atlas for an original high production value fantasy action game. Exactly FOUR equal SQUARE images, each its own edge-to-edge square artwork, meeting at the exact middle of the canvas. NO whitespace, margins, text, grids, borders or graphic frames whatsoever. All four are original adult human anime battle mages facing toward the RIGHT of the image. Chest-up close-up dynamic special-move portraits for a fast battle cut-in. In EACH quadrant compositional rule: striking beautiful face fills most of square, both eyes fully visible NEAR THE EXACT CENTER of that square, 3/4 facing right, forehead and neck visible, top of hair can be slightly cropped. Hair and elements streaming to the left. Extremely expressive, fierce eyes, clean sharp ink outlines, very fine intricate lashes, cel shaded and painterly layered lighting like premium anime key art. Distinct silhouettes, beautiful specular highlights, saturated backlit edge light on flowing strands of hair, glints on the gold trim of ornate fitted dark high-neck fantasy battle armor, abstract streaks of elemental magic and flying shards behind them, very dark shadows. NO weapons, NO hands covering faces. Very high definition, precise silhouettes, no photorealism, no brand or known characters.
TOP LEFT: silver-white haired STAR sorceress, prominent long high side ponytail, windswept fringe, electric cyan eyes, blue crystal star and sculpted gold four-pointed star clip in her bangs, high midnight blue collar, focused and serene looking, brilliant azure starlight.
TOP RIGHT: Phoenix pyromancer handsome fiery young man with messy spiked vermilion hair, two little tapered swept-back black and gold horns, orange eyes, yelling in battle, black crimson feather collar on a storm of flying orange cinders.
BOTTOM LEFT: indigo-haired woman with blunt bangs and long straight dark cobalt hair, gold circular sun-clock hair ornament at temple, turquoise eyes, blue and gold armor, cold confident expression, night blue dusk background, gold circular magic.
BOTTOM RIGHT: radiant purple and pink-haired woman with two long tails and jade earrings, lime green eyes, mischievous smile, pink luminous blur behind her. All four quadrants same art direction, no text.
```

## rivals.jpg

```text
Use case: stylized-concept
Asset type: one square 2 × 2 portrait texture atlas for an original high production value fantasy action game. Exactly FOUR equal SQUARE images, each its own edge-to-edge square artwork, meeting at the exact middle of the canvas. NO whitespace, margins, text, grids, borders or graphic frames whatsoever. All four are original adult human anime battle mages facing toward the RIGHT of the image. Chest-up close-up dynamic special-move portraits for a fast battle cut-in. In EACH quadrant compositional rule: striking beautiful face fills most of square, both eyes fully visible NEAR THE EXACT CENTER of that square, 3/4 facing right, forehead and neck visible, top of hair can be slightly cropped. Hair and elements streaming to the left. Extremely expressive, fierce eyes, clean sharp ink outlines, very fine intricate lashes, cel shaded and painterly layered lighting like premium anime key art. Distinct silhouettes, beautiful specular highlights, saturated backlit edge light on flowing strands of hair, glints on the gold trim of ornate fitted dark high-neck fantasy battle armor, abstract streaks of elemental magic and flying shards behind them, very dark shadows. NO weapons, NO hands covering faces. Very high definition, precise silhouettes, no photorealism, no brand or known characters.
TOP LEFT: tanned masculine sun magician, spiky honey blond hair with bright white highlights and a gold spiked diadem, amber eyes, proud confident grin, ochre armor and a corona of blazing gold sunshine.
TOP RIGHT: elegant sea wizard man, windswept blue-black hair in short layers with turquoise streaks, two swept-back teal fin-shaped horns, piercing turquoise eyes, iridescent dark turquoise high neck armor, sea spray with streaks of strong turquoise light.
BOTTOM LEFT: sparkling mint green wavy short hair, wind mage woman, long ivory wing barrettes on the left of her head, dark viridian eyes, white and deep green armor collar, fresh green light and feathers.
BOTTOM RIGHT: lavender-haired battle mage woman with a side braid and black thorn crown, bright purple eyes and dark violet high collar, angry expression, dark purple lightning arcs. All four quadrants same art direction, no text.
```

## caldera.jpg

```text
Use case: stylized-concept. A single full bleed 16:9 widescreen game background painting for an original dark fantasy 2.5D action arena. Very high overhead camera looking nearly straight down into a colossal caldera. The middle 65% is ONLY a continuous sunken SEA OF MOLTEN LAVA viewed from above, dark deep crimson and red-orange molten swirls threaded with smaller meandering yellow-hot streams under floating black obsidian crust, dynamic, rich detail, receding in smoky atmospheric perspective, NO land or floor or island in the center, absolutely no arena circle, empty of objects for a game engine to overlay a battle floor. Framing the extreme left and extreme right edges of the image are magnificent ruined gothic temple architecture, vertical jagged dark cliffs, gigantic broken ribbed columns wrapped in chains with gilded ancient inlaid designs and slender luminous gold-red runic accents, suspended heavy iron chains crossing over the lava at the corners, tiny falling rocks and glowing embers, dark slate-blue and black near-black silhouettes strongly rimlit by lava, a few narrow thin distant waterfalls of glowing lava at upper edge. Evocative and spectacular scale, graphic painterly high-end handpainted fantasy game environment concept art with stylized low-poly facets. Cinematic depth through soft haze and sharp foreground at the edges. dramatic dark values with luminous golden orange cracks, rich indigo shadows. No sun, no sky, no horizon, no buildings in middle, no figures, no characters, no UI, no text, no logo or symbols. Landscape 16:9.
```
