import type { PageExtract } from '@/types/session';

const page = (index: number, markdown: string): PageExtract => ({
  index,
  sourceName: 'photosynthesis-and-plant-nutrition.pdf',
  markdown,
  status: 'ok',
});

// Original, kid-level chapter written for the eval. No third-party text.
export const BIOLOGY_PAGES: readonly PageExtract[] = [
  page(1, `# Photosynthesis and Plant Nutrition

Animals must eat other living things to get energy, but green plants make their own food. The process they use is called photosynthesis, a word that means putting together with light. Plants are therefore called producers, and almost every food chain on Earth begins with them.

Photosynthesis needs three raw materials: sunlight, water and carbon dioxide. It produces two things: glucose, a sugar that stores energy, and oxygen, which is released into the air. The overall idea can be written as a word equation: carbon dioxide plus water, in the presence of light, gives glucose plus oxygen. In chemical symbols, 6CO2 + 6H2O gives C6H12O6 + 6O2.

Organisms that make their own food are called autotrophs. Organisms that cannot, such as cows, fungi and people, are called heterotrophs, and they depend on autotrophs directly or indirectly.`),
  page(2, `## Where Photosynthesis Happens

Most photosynthesis takes place in the leaves. A leaf is thin and flat so that it can catch as much light as possible. Inside leaf cells are tiny green structures called chloroplasts. Each chloroplast is filled with chlorophyll, the green pigment that absorbs light energy, mainly red and blue light. Green light is reflected, which is why leaves look green.

The leaf has several layers. The top layer is a waxy cuticle and the upper epidermis, which protect the leaf and let light through. Under it lies the palisade layer, where cells are packed tightly and hold the most chloroplasts. Below that is the spongy layer, which has air spaces so gases can move around. On the underside are small pores called stomata, singular stoma. Each stoma is surrounded by two guard cells that open and close it. Carbon dioxide enters through the stomata, and oxygen and water vapour leave.

Veins carry water up from the roots in xylem tubes and carry sugar away in phloem tubes.`),
  page(3, `## The Steps of Photosynthesis

Photosynthesis happens in stages. In the first stage, called the light-dependent reactions, chlorophyll in the chloroplast absorbs sunlight. This energy is used to split water molecules into hydrogen and oxygen. The oxygen is released through the stomata as a waste gas. The energy is captured in small carrier molecules called ATP and NADPH.

In the second stage, the Calvin cycle, the plant uses the energy from ATP and NADPH to build sugar. The carbon dioxide that came in through the stomata is joined onto other molecules in a series of steps, and glucose is made. The Calvin cycle does not need light directly, but it depends on the products made in the light stage. It takes place in the fluid part of the chloroplast, called the stroma.

Step by step: 1) roots absorb water, 2) leaves take in carbon dioxide, 3) chlorophyll traps light, 4) water is split and oxygen released, 5) glucose is built.`),
  page(4, `## What Plants Do With Glucose

Glucose is the plant's energy food, and it is used in several ways. Some glucose is broken down in cellular respiration to release energy for growing. Some is turned into starch for storage in roots, seeds and tubers, such as potatoes. Some is changed into cellulose, which builds strong cell walls. Plants also combine glucose with nitrates from the soil to make proteins, and with other substances to make oils and fats.

Sugar is moved around the plant by phloem in a process called translocation. Starch is useful because it does not dissolve in water, so it can be stored without changing the water balance of a cell. To test for starch in a leaf, scientists boil it in ethanol to remove the chlorophyll, rinse it, and add iodine solution. If starch is present the leaf turns blue-black. A leaf kept in the dark for a few days has no starch and stays brown.`),
  page(5, `## Plant Nutrition and Minerals

Besides glucose, plants need mineral ions from the soil, which roots absorb through tiny root hairs. The three big nutrients are nitrogen, phosphorus and potassium, which are the N, P and K printed on fertiliser bags. Nitrogen, taken up as nitrates, is needed to make proteins and chlorophyll. Without it older leaves turn pale yellow, a problem called chlorosis. Phosphorus helps roots grow and helps in energy transfer. Potassium helps enzymes work and keeps the plant healthy against disease. Magnesium is needed because it sits at the centre of every chlorophyll molecule.

Soil bacteria help too. In a process called nitrogen fixation, bacteria living in the root nodules of pea and bean plants change nitrogen gas from the air into nitrates the plant can use. Farmers rotate crops with beans to refresh the soil. Some unusual plants, like the Venus flytrap, grow in poor soil and catch insects for the nitrogen they contain.`),
  page(6, `## Factors Affecting Photosynthesis

The rate of photosynthesis depends on conditions. Three main limiting factors are light intensity, carbon dioxide concentration and temperature. A limiting factor is the one in shortest supply, which holds back the whole process. On a dim day, more light raises the rate. Once light is plentiful, the rate may be limited by carbon dioxide instead.

Temperature matters because enzymes control the reactions. The rate rises as it gets warmer, up to about 40 degrees Celsius. Above that, enzymes are denatured, which means their shape is destroyed, and photosynthesis falls sharply. Gardeners can use greenhouses to control light, warmth and carbon dioxide and get bigger crops.

A way to measure the rate is to count the bubbles of oxygen given off by pondweed, such as Elodea, placed in water under a lamp. Bringing the lamp closer produces more bubbles per minute. Plants also protect the planet because they take in carbon dioxide and release the oxygen we breathe.`),
];
