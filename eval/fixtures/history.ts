import type { PageExtract } from '@/types/session';

const page = (index: number, markdown: string): PageExtract => ({
  index,
  sourceName: 'early-river-valley-civilisations.pdf',
  markdown,
  status: 'ok',
});

// Original, kid-level chapter written for the eval. No third-party text.
export const HISTORY_PAGES: readonly PageExtract[] = [
  page(1, `# Early River Valley Civilisations

Long ago, people moved from place to place hunting animals and gathering wild plants. Around 10,000 years ago some groups began to settle down. The first great civilisations grew up beside rivers, because rivers gave them water to drink, fish to eat and rich soil for crops. A civilisation is a large society with cities, rulers, laws, writing and specialised jobs.

Four famous river valley civilisations appeared in different parts of the world. Mesopotamia grew between the Tigris and Euphrates rivers in what is now Iraq, from about 3500 BCE. Egypt grew along the Nile, with a united kingdom by about 3100 BCE. The Indus Valley civilisation flourished along the Indus river in present-day Pakistan and India from about 2600 BCE. In China, people settled along the Yellow River, also called the Huang He, and the Shang dynasty rose around 1600 BCE.

Historians study these places because they show how people first learned to live together in large numbers.`),
  page(2, `## Farming and Floods

Farming was the foundation of every river valley civilisation. Each year the rivers flooded and left behind a layer of fertile silt, which is dark, rich mud. Farmers planted wheat and barley in Mesopotamia and Egypt, rice and millet in China, and wheat, barley and cotton in the Indus Valley.

The floods were useful but dangerous. In Mesopotamia the Tigris and Euphrates could flood suddenly and wash away whole villages. To control the water, farmers dug irrigation canals, built dikes and stored water in reservoirs. In Egypt the Nile flooded on a regular schedule every summer, so Egyptians learned to predict it and built a calendar of 365 days. They measured the height of the river with a tool called a Nilometer.

Because farmers could grow more food than they needed, a surplus was stored in granaries. A surplus meant that not everyone had to farm. Some people became potters, builders, priests or soldiers. This is called specialisation of labour, and it made cities possible.`),
  page(3, `## Cities and Rulers

The first cities appeared in Sumer, in southern Mesopotamia, around 3500 BCE. Uruk was one of the largest, with thousands of people living behind a great wall. At the centre of a Sumerian city stood a ziggurat, a tall stepped temple built of mud brick. City-states such as Ur, Uruk and Lagash each had their own king and fought over land and water.

In the Indus Valley, the cities of Mohenjo-daro and Harappa were carefully planned. Streets ran in a neat grid, houses were built of baked bricks of the same size, and many homes had bathrooms and drains that carried waste into covered sewers. Mohenjo-daro also had a Great Bath, probably used for ceremonies.

In Egypt a ruler called the pharaoh was seen as a god-king. Pharaohs ordered huge pyramids to be built as tombs, such as the Great Pyramid at Giza, finished around 2560 BCE. Around 1754 BCE the Babylonian king Hammurabi had a famous set of 282 laws carved on a stone pillar so that everyone could see them.`),
  page(4, `## Trade and Technology

River valley people did not live alone. Traders carried goods along rivers in boats and across land with donkeys. Mesopotamia had little wood or stone, so merchants brought timber, copper and precious stones from far away and sent back cloth, grain and pottery. Indus traders sailed across the Arabian Sea and sold beads and cotton cloth in Mesopotamian markets. Seals carved with animals and symbols were pressed into clay to mark who owned a package.

New tools and inventions spread along these trade routes. Sumerians invented the wheel around 3500 BCE, and soon it was used for carts and for potters wheels. Workers learned to mix copper and tin to make bronze, a metal harder than copper, and this period is called the Bronze Age. Boats with sails travelled up and down the Nile, with the wind carrying them south and the current carrying them north.

Standard weights and measures helped traders deal fairly. The Indus people used small stone cubes as weights, and Egyptians measured length in cubits.`),
  page(5, `## Writing and Religion

Writing began because people needed to keep records of grain, taxes and trade. The Sumerians pressed a reed stylus into wet clay tablets to make wedge-shaped marks called cuneiform, starting around 3200 BCE. Egyptians used hieroglyphs, picture symbols painted on walls and on papyrus, a paper made from reeds. The Rosetta Stone, found in 1799, helped scholars finally read hieroglyphs because it carried the same message in three scripts. In China, the Shang carved questions onto animal bones called oracle bones, an early form of Chinese writing. The Indus script has not yet been deciphered.

Most early people worshipped many gods. Mesopotamians prayed to gods of the sky, storms and rivers. Egyptians believed in life after death, so they preserved bodies as mummies and buried them with food and treasures. Scribes, who were trained to read and write, held respected jobs, and only a few boys went to scribe school.`),
  page(6, `## Decline and Legacy

No civilisation lasts forever. The Sumerian city-states were weakened by wars with each other, and around 2334 BCE Sargon of Akkad conquered them and created one of the first empires. Over time, too much irrigation caused salt to build up in the soil, so crops grew poorly. Later, Babylon was conquered by the Persians in 539 BCE.

The Indus Valley cities were slowly abandoned after about 1900 BCE. Scientists think that changes in climate and shifting rivers dried up farmland and made trade harder. Egypt stayed strong for nearly 3000 years, but it was weakened by invasions, and in 30 BCE it became part of the Roman Empire after the death of Cleopatra.

Even so, these civilisations left gifts we still use: the 60-minute hour, the 7-day week, written laws, the wheel, irrigation and the idea of cities with governments.`),
];
