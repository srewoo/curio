import type { PageExtract } from '@/types/session';

const page = (index: number, markdown: string): PageExtract => ({
  index,
  sourceName: 'the-water-cycle.pdf',
  markdown,
  status: 'ok',
});

// Original, kid-level chapter written for the eval. No third-party text.
export const WATER_CYCLE_PAGES: readonly PageExtract[] = [
  page(1, `# The Water Cycle

Water is everywhere on our planet. Oceans, lakes, rivers, ice caps and even the air around us all hold water. About 97 percent of Earth's water is salty and lives in the oceans. Only about 3 percent is fresh water, and most of that is frozen in glaciers and ice sheets near the poles. That leaves a very small share in lakes, rivers and underground for people, plants and animals to drink.

The water we have today is the same water that has been here for billions of years. Nothing new is made and nothing is lost. Instead, water keeps travelling in a big loop called the water cycle. A glass of water you drink today may once have been part of a dinosaur's swamp, a snowy mountain, or a rain cloud over a faraway sea.

The water cycle has four main steps: evaporation, condensation, precipitation and collection. The sun is the engine that powers the whole loop. Without the heat of the sun, the water would just sit still and the cycle would stop. In this chapter we will follow one drop of water on its journey and learn what happens at every step along the way, from the sea to the sky and back again.`),
  page(2, `## Step One: Evaporation

Evaporation is when liquid water turns into an invisible gas called water vapor. It happens when the sun warms the surface of oceans, lakes and puddles. The heat gives the tiny particles of water, called molecules, so much energy that they zoom up and escape into the air. Most evaporation, about 86 percent, comes from the oceans because they cover so much of the planet.

Wet clothes drying on a washing line are a great example. The sun and wind lift the water out of the cloth and into the air, and soon the clothes feel dry. A puddle that disappears on a sunny afternoon has not vanished. Its water has simply gone up into the sky.

Plants also add water vapor to the air. They take water up through their roots and release it through tiny holes in their leaves. This is called transpiration. A single large oak tree can release hundreds of litres of water in one summer day. Warm, windy and dry weather makes evaporation faster, while cool, still and humid weather makes it slower. Salt is left behind when seawater evaporates, so the vapor that rises is fresh and clean.`),
  page(3, `## Step Two: Condensation

As water vapor rises higher into the sky, it meets colder air. The temperature drops about 6 degrees Celsius for every kilometre you climb. When the vapor cools down, it turns back into tiny drops of liquid water. This change is called condensation.

The drops are so small that thousands of them could fit on the head of a pin. They cling to little specks of dust, smoke and pollen floating in the air. When millions of these drops gather together, we see them as a cloud. Different clouds have different shapes. Puffy white cumulus clouds usually mean fair weather, thin wispy cirrus clouds float very high up, and dark, heavy nimbus clouds bring rain.

You can see condensation without leaving home. When you pour a cold drink on a warm day, little drops appear on the outside of the glass. The water did not leak through the glass! Vapor in the warm air touched the cold surface and turned into liquid. Fog is simply a cloud that forms near the ground, and the mist on a bathroom mirror after a hot shower is condensation too.`),
  page(4, `## Step Three: Precipitation

When the drops in a cloud bump into each other, they join and grow bigger and heavier. Once they are too heavy for the air to hold up, gravity pulls them down to the ground. Water that falls from clouds is called precipitation. Rain is the most common kind, but there are others.

If the air is below freezing, water freezes into delicate ice crystals and falls as snow. Every snowflake has six sides. Sleet starts as rain, then freezes into little ice pellets as it passes through a layer of cold air near the ground. Hail is the biggest and most dangerous kind. Strong winds inside thunderstorm clouds toss ice up and down, and each trip adds another icy layer, like an onion. Some hailstones grow as large as a tennis ball.

Rain is important because it refills rivers, soaks into farmland and helps crops grow. Meteorologists measure rainfall with a tool called a rain gauge, which is a tube marked in millimetres. A place that gets less than 250 millimetres of rain in a year is called a desert, while rainforests can get more than 2000 millimetres.`),
  page(5, `## Step Four: Collection

After precipitation lands on Earth, it has to go somewhere. This step is called collection. Some of the water runs downhill over the ground. This is called runoff. Runoff gathers into streams, then flows into rivers, and finally rivers carry the water back to the sea, ready to start the cycle again.

Another part of the water soaks down into the soil. This is called infiltration. Deep below, the water fills the gaps between soil and rock and forms groundwater. The top of this underground store is called the water table. People dig wells to reach groundwater, and in some places it bubbles up naturally as a spring. Groundwater moves very slowly, sometimes only a few centimetres a day, so it can take hundreds of years to travel to a river.

A third part of the water is trapped as ice. Snow that falls on high mountains may stay frozen for thousands of years in glaciers. When the weather warms up, snow and ice melt and feed rivers in spring. Lakes also collect water and store it for a time. In this way, every raindrop eventually returns to the oceans, lakes or ground to begin its trip again.`),
  page(6, `## Taking Care of Our Water

Because fresh water is so limited, it is important to use it wisely. Every person can help save water at home. Turning off the tap while you brush your teeth can save about 6 litres each time. A short shower uses far less water than a bath. A dripping tap may seem small, but it can waste more than 5000 litres in a year.

Water can also be spoiled by pollution. When people drop litter, oil or chemicals on the ground, rain washes them into streams and rivers. This harms fish and makes the water unsafe to drink. Treatment plants clean dirty water by filtering out solids and killing germs before it reaches our taps.

Some places collect rainwater from rooftops in big tanks, called rainwater harvesting, and use it to water gardens. Farmers can use drip pipes that give plants water slowly, right at their roots, instead of spraying it everywhere. Weather is changing in some parts of the world, bringing floods in one place and droughts in another, so learning how the water cycle works helps us plan ahead. World Water Day is celebrated every year on 22 March to remind everyone to protect this precious resource.`),
];
