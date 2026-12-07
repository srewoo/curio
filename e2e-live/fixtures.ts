import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Realistic, ORIGINAL test material for the live run: a two-chapter science
// "textbook" PDF with bookmarks, a raster diagram and a vector chart; a photo
// of a worksheet page; and two Hindi chapters (multilingual retrieval + key
// collision check). Generated with headless Chromium so no binary fixtures
// live in the repo.

const DIAGRAM_SCRIPT = `
const c = document.createElement('canvas'); c.width = 520; c.height = 260;
const g = c.getContext('2d');
g.fillStyle = '#e8f4fb'; g.fillRect(0, 0, 520, 260);
g.fillStyle = '#3b82c4'; g.fillRect(0, 210, 520, 50);           // sea
g.fillStyle = '#f5c542'; g.beginPath(); g.arc(70, 60, 32, 0, 7); g.fill(); // sun
g.fillStyle = '#9aa7b3'; g.beginPath(); g.arc(330, 70, 34, 0, 7); g.arc(375, 60, 40, 0, 7); g.arc(420, 75, 30, 0, 7); g.fill(); // cloud
g.strokeStyle = '#1f2937'; g.lineWidth = 3;
g.beginPath(); g.moveTo(150, 200); g.lineTo(300, 110); g.stroke();  // evaporation arrow
g.beginPath(); g.moveTo(420, 120); g.lineTo(440, 200); g.stroke();  // rain arrow
g.fillStyle = '#111'; g.font = 'bold 18px sans-serif';
g.fillText('1. Evaporation', 150, 150); g.fillText('2. Condensation', 300, 30); g.fillText('3. Precipitation', 380, 190);
document.getElementById('diagram').src = c.toDataURL('image/png');`;

const BAR_CHART = Array.from({ length: 7 }, (_, i) => {
  const mm = [4, 12, 0, 7, 15, 3, 9][i]!;
  return `<rect x="${30 + i * 50}" y="${180 - mm * 10}" width="34" height="${mm * 10}" fill="#4f7cac"/><text x="${37 + i * 50}" y="198" font-size="12">${'MTWTFSS'[i]}</text><text x="${37 + i * 50}" y="${174 - mm * 10}" font-size="11">${mm}</text>`;
}).join('');

const BOOK_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { font-family: Georgia, serif; font-size: 15px; line-height: 1.55; margin: 0 40px; }
h1 { font-size: 26px; } h2 { font-size: 18px; } .page { page-break-after: always; } figcaption { font-style: italic; font-size: 13px; }
</style></head><body>
<div class="page">
<h1>Chapter 1: The Water Cycle</h1>
<p>Water on Earth is always moving. The same water has been used again and again for millions of years. It moves between the oceans, the air and the land in a never-ending loop called the water cycle. The Sun powers the whole cycle by giving water the energy it needs to change from one state to another.</p>
<h2>Evaporation</h2>
<p>When the Sun warms the surface of oceans, lakes and rivers, some of the liquid water turns into an invisible gas called water vapour. This change from liquid to gas is called evaporation. Warm, windy and dry days make evaporation faster, which is why washing dries quickly on a sunny, breezy day. Plants also release water vapour from tiny holes in their leaves; this is called transpiration.</p>
<figure><img id="diagram" width="520" height="260" alt="Water cycle diagram"><figcaption>Figure 1.1: The three main stages of the water cycle.</figcaption></figure>
</div>
<div class="page">
<h2>Condensation</h2>
<p>Water vapour rises with warm air. High in the sky the air is much colder, so the vapour cools down and turns back into tiny droplets of liquid water. This change from gas to liquid is called condensation. Millions of these droplets cling to specks of dust and together they form clouds. You can see condensation at home when droplets appear on the outside of a cold glass of juice.</p>
<h2>Precipitation</h2>
<p>Inside a cloud, droplets bump into each other and join to make bigger drops. When the drops become too heavy for the air to hold, they fall to the ground as precipitation. Precipitation can be rain, snow, sleet or hail, depending on how cold the air is. Rain that falls on land either soaks into the soil to become groundwater or runs downhill into streams and rivers, which carry it back to the sea. This flow over land is called runoff.</p>
<h2>Try it yourself</h2>
<p>A puddle holds 12 litres of water. On a hot day, 3 litres evaporate every hour. Work out how many hours it takes for the puddle to dry up completely. Explain which stage of the water cycle is happening.</p>
</div>
<div class="page">
<h1>Chapter 2: Measuring Rain</h1>
<p>Scientists who study the weather are called meteorologists. To find out how much rain has fallen, they use a simple instrument called a rain gauge. A rain gauge is a container with straight sides and a scale marked in millimetres. Rainfall is measured as the depth of water that collects, not the volume. One millimetre of rain over one square metre of ground is the same as one litre of water.</p>
<h2>Reading a rain gauge</h2>
<p>A rain gauge should stand in an open space, away from trees and buildings, so that it catches rain fairly. It is read at the same time every day, and then emptied. The readings are written in a weather diary so that patterns can be found over weeks and months.</p>
</div>
<div class="page">
<h2>A week of rainfall</h2>
<p>The bar chart shows the rainfall recorded by a school weather club during one week. The wettest day was Friday with 15 millimetres. Wednesday was completely dry. To find the total rainfall for the week, add the daily amounts together: the club recorded 50 millimetres in total. The mean (average) daily rainfall is the total divided by the number of days.</p>
<svg width="400" height="210" role="img" aria-label="Bar chart of daily rainfall">${BAR_CHART}<line x1="20" y1="180" x2="380" y2="180" stroke="#000"/></svg>
<p>Figure 2.1: Daily rainfall in millimetres for one week.</p>
<h2>Why measuring rain matters</h2>
<p>Farmers use rainfall records to decide when to plant seeds and when to water their crops. Towns use them to plan for floods and droughts, and to make sure there is enough drinking water stored in reservoirs.</p>
</div>
<script>${DIAGRAM_SCRIPT}</script>
</body></html>`;

const WORKSHEET_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { font-family: Arial, sans-serif; width: 760px; padding: 30px; background: #fffdf5; }
h1 { font-size: 24px; } p { font-size: 17px; line-height: 1.5; }
</style></head><body>
<h1>Magnets — Science Worksheet</h1>
<p>A magnet is an object that pulls, or attracts, some metals such as iron, nickel and cobalt. Every magnet has two ends called poles: a north pole and a south pole.</p>
<p>When two magnets are brought close together, opposite poles attract each other and like poles repel (push away) each other.</p>
<svg width="600" height="120"><rect x="20" y="40" width="120" height="40" fill="#d33"/><rect x="140" y="40" width="120" height="40" fill="#36c"/>
<text x="65" y="66" fill="#fff" font-size="20">N</text><text x="190" y="66" fill="#fff" font-size="20">S</text>
<rect x="330" y="40" width="120" height="40" fill="#36c"/><rect x="450" y="40" width="120" height="40" fill="#d33"/>
<text x="375" y="66" fill="#fff" font-size="20">S</text><text x="500" y="66" fill="#fff" font-size="20">N</text>
<text x="275" y="66" font-size="22">→ ←</text></svg>
<p><i>Figure: Opposite poles (S facing N) pull towards each other.</i></p>
<p>Magnets do not attract wood, plastic, glass or paper. A compass needle is a tiny magnet that always points north.</p>
</body></html>`;

export const HINDI_WATER = [
  'जल चक्र',
  'पृथ्वी पर पानी लगातार घूमता रहता है। सूरज की गर्मी से नदियों, झीलों और समुद्रों का पानी भाप बनकर हवा में ऊपर उठता है। इसे वाष्पीकरण कहते हैं। गर्म और हवादार दिनों में वाष्पीकरण तेज़ी से होता है।',
  'ऊपर आसमान में हवा ठंडी होती है, इसलिए भाप ठंडी होकर पानी की छोटी-छोटी बूंदों में बदल जाती है। इसे संघनन कहते हैं। ये बूंदें मिलकर बादल बनाती हैं।',
  'जब बादलों की बूंदें भारी हो जाती हैं, तो वे बारिश, ओले या बर्फ़ के रूप में नीचे गिरती हैं। इसे वर्षण कहते हैं। बारिश का पानी नदियों के रास्ते फिर से समुद्र में पहुँच जाता है और चक्र दोबारा शुरू होता है।',
].join('\n\n');

export const HINDI_PLANTS = [
  'पौधों का भोजन',
  'हरे पौधे अपना भोजन खुद बनाते हैं। पत्तियों में एक हरा पदार्थ होता है जिसे पर्णहरित (क्लोरोफ़िल) कहते हैं। यह सूरज की रोशनी को सोखता है।',
  'पौधे जड़ों से पानी और पत्तियों के छोटे छेदों से कार्बन डाइऑक्साइड गैस लेते हैं। सूरज की रोशनी की मदद से वे इनसे शर्करा बनाते हैं और ऑक्सीजन गैस बाहर छोड़ते हैं। इस प्रक्रिया को प्रकाश संश्लेषण कहते हैं।',
  'प्रकाश संश्लेषण से बनी ऑक्सीजन ही वह गैस है जिसे हम और सभी जानवर सांस में लेते हैं।',
].join('\n\n');

export interface LiveFixtures {
  readonly bookPdf: string;
  readonly worksheetPng: string;
  readonly hindiWater: string;
  readonly hindiPlants: string;
}

export async function makeFixtures(dir: string): Promise<LiveFixtures> {
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ channel: 'chromium' });
  const page = await browser.newPage();
  await page.setContent(BOOK_HTML);
  await page.waitForFunction(() => (document.getElementById('diagram') as HTMLImageElement | null)?.complete === true);
  const bookPdf = join(dir, 'science-book.pdf');
  await page.pdf({ path: bookPdf, format: 'A4', outline: true, tagged: true, printBackground: true });
  await page.setViewportSize({ width: 820, height: 760 });
  await page.setContent(WORKSHEET_HTML);
  const worksheetPng = join(dir, 'magnets-worksheet.png');
  await page.screenshot({ path: worksheetPng, fullPage: true });
  await browser.close();
  const hindiWater = join(dir, 'जल-चक्र.txt');
  const hindiPlants = join(dir, 'पौधों-का-भोजन.txt');
  writeFileSync(hindiWater, HINDI_WATER, 'utf8');
  writeFileSync(hindiPlants, HINDI_PLANTS, 'utf8');
  return { bookPdf, worksheetPng, hindiWater, hindiPlants };
}
