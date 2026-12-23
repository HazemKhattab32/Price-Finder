// Understands what the user typed, per category ("pc" or "electronics"):
//  - rejects anything that is not hardware of that category
//  - fixes typos and partial words: "arduino un" -> "arduino uno", "esp 32" -> "esp32", "rtx 4060 ti" stays
//  - tells the UI when the query belongs to the OTHER category ("arduino" typed in the PC tab)

const PC = [
  'rtx', 'gtx', 'radeon rx', 'nvidia geforce', 'graphics card', 'gpu', 'video card',
  'ryzen', 'intel core', 'cpu processor', 'ram memory', 'ddr4', 'ddr5', 'nvme ssd', 'sata ssd', 'ssd', 'hdd hard disk', 'external hard drive',
  'motherboard', 'power supply psu', 'cpu cooler', 'pc case', 'case fan', 'thermal paste', 'monitor', 'keyboard', 'mouse', 'mousepad', 'laptop',
  'router', 'webcam', 'headset', 'printer', 'usb flash drive', 'sound card', 'network card', 'ups',
];
const EL = [
  'arduino uno', 'arduino nano', 'arduino mega', 'arduino pro mini', 'arduino leonardo', 'arduino due',
  'esp32', 'esp8266', 'nodemcu', 'raspberry pi', 'raspberry pi pico', 'stm32', 'atmega328p', 'atmega32', 'attiny85', 'pic16f877a',
  'ne555 timer ic', 'lm7805 voltage regulator', 'lm317', 'lm358', 'l298n motor driver', 'l293d', 'uln2003', 'optocoupler', 'shift register 74hc595',
  'resistor', 'capacitor', 'electrolytic capacitor', 'transistor', 'mosfet', 'diode', 'led', 'potentiometer', 'push button', 'buzzer',
  'crystal oscillator', 'inductor', 'fuse', 'switch', 'connector', 'header pins', 'pcb', 'perfboard',
  'jumper wires', 'dupont cable', 'breadboard', 'usb cable', 'soldering iron', 'solder wire', 'multimeter', 'oscilloscope',
  'relay module', 'servo motor', 'stepper motor', 'dc motor', 'motor driver', 'sensor module', 'ultrasonic sensor hc-sr04', 'dht11 sensor', 'dht22 sensor',
  'ds18b20 sensor', 'pir sensor', 'ir sensor', 'gas sensor', 'oled display', 'lcd display', 'i2c module', 'bluetooth module', 'wifi module', 'gps module',
  'rfid reader', 'battery', 'lithium battery', 'power bank', 'charger', 'solar panel', 'power supply',
];
const EXTRA = {
  pc: ['gpu', 'cpu', 'ram', 'psu', 'cooler', 'fan', 'cooling', 'drive', 'disk', 'hdmi', 'displayport', 'screen', 'gaming', 'cable', 'usb', 'hardware', 'components', 'processor', 'graphic', 'graphics', 'card'],
  electronics: ['ics', 'chip', 'chips', 'wire', 'wires', 'cable', 'cables', 'resistors', 'capacitors', 'transistors', 'sensors', 'modules', 'motors', 'servo', 'relay',
    'display', 'screen', 'usb', 'driver', 'shield', 'kit', 'electronic', 'electronics', 'component', 'components', 'hardware', 'raspberry', 'pi', 'pico', 'jumpers', 'jumper',
    'dupont', 'solder', 'soldering', 'batteries', 'leds', 'sensor', 'module', 'arduino', 'microcontroller'],
};
// known words that help typo-fixing but do NOT make a query count as hardware on their own
const STOP = new Set(['module', 'sensor', 'card', 'memory', 'disk', 'hard', 'timer', 'voltage', 'regulator', 'ic', 'case', 'video', 'external', 'flash', 'sound', 'network', 'paste', 'thermal', 'core', 'nvidia', 'geforce', 'intel', 'amd',
  'asus', 'msi', 'gigabyte', 'corsair', 'kingston', 'samsung', 'wd', 'seagate', 'logitech', 'tp', 'link', 'cooler', 'gaming', 'cooling', 'drive', 'screen', 'display', 'usb', 'cable', 'cables', 'wire', 'wires', 'kit', 'components', 'component', 'hardware', 'electronic', 'electronics', 'hdmi', 'displayport', 'power', 'supply', 'pi', 'basic']);
['asus', 'msi', 'gigabyte', 'corsair', 'kingston', 'samsung', 'wd', 'seagate', 'logitech', 'nvidia', 'geforce', 'amd'].forEach((b) => PC.push(b));

// well-known part numbers, used to fix typos like "max30201" -> "max30102" (like Google does)
const PARTS = ['max30102','max30100','max30101','max30105','max30205','max31855','max6675','max7219','max232','max485','max9814','max4466',
  'mpu6050','mpu9250','mpu6500','adxl345','adxl335','bmp180','bmp280','bme280','bme680','bmp388','bmp390','dht11','dht22','ds18b20','ds3231','ds1307','lm35','lm35dz','lm393','lm393','lm358','lm324','lm317','lm7805','lm7812','lm2596','lm386','lm741','lm555','ne555','ne556',
  'tp4056','tp5100','ina219','ina226','ads1115','ads1015','hx711','mfrc522','rc522','pn532','nrf24l01','nrf52840','sx1278','sx1276','rfm95','hc05','hc06','hc12','hc-sr04','hcsr04','hc-sr501','hc-sr505','hw-690','hw-605',
  'ssd1306','ssd1331','st7735','ili9341','ili9488','st7789','pca9685','pcf8574','pcf8591','mcp23017','mcp3008','mcp4725','mcp2515','tca9548','l298n','l293d','l9110','drv8825','a4988','tb6612','uln2003','uln2803','irf540','irf520','irfz44','irlz44','bc547','bc557','2n2222','2n3904','2n3906','tip120','tip122','tip31',
  'atmega328p','atmega2560','atmega32u4','atmega8','atmega16','atmega32','attiny85','attiny13','pic16f877a','pic18f4550','stm32f103','stm32f401','stm32f411','esp32','esp8266','esp01','esp12e','rp2040','sg90','mg995','mg996r','ws2812b','ws2811','apa102','sk6812','tcs3200','tcs34725','vl53l0x','vl53l1x','gy-521','gy-91','gy-302','bh1750','apds9960','paj7620','tsop1738','pir501','acs712','zmpt101b','ams1117','xl6009','xl4015','mt3608','ld1117','a7805','dfplayer','sim800l','sim900','sim808','neo6m','neo-6m','w5500','enc28j60','cp2102','ch340','ch340g','ft232','pl2303','ir2104','irs2104','tl431','tl494','tl072','tl082','4n35','pc817','ptc','74hc595','74hc165','74hc04','74hc00','cd4017','cd4051','cd4066','cd4511','cd4029','tda2030','tda2822','pam8403','lm3886','irfp260','mj2955'];
const PARTSET = new Set(PARTS.map((p) => p.replace(/[^a-z0-9]/g, '')));
// very popular parts win ties, like Google's suggestion (max30201 -> max30102, not the rarer max30101)
const POPULAR = new Set(['max30102','mpu6050','bme280','bmp280','dht11','dht22','tp4056','l298n','nrf24l01','ssd1306','ina219','ads1115','hx711','mfrc522','ds18b20','pca9685','atmega328p','esp32','esp8266','lm7805','lm35','ne555','hcsr04','hc05','hc06','sg90','neo6m','sim800l','acs712','irf540']);
function fixPart(t) {
  if (PARTSET.has(t)) return t;
  if (t.length < 5) return t;
  const lead = (x) => x.match(/^[a-z]+/)?.[0] || '';
  let best = null, bestD = Infinity;
  for (const p of PARTSET) {
    if (lead(p) !== lead(t) || Math.abs(p.length - t.length) > 1) continue;
    const d = dist(t, p), limit = t.length >= 7 ? 2 : 1;
    const score = d - (POPULAR.has(p) ? 1.5 : 0);
    if (d <= limit && score < bestD) { best = p; bestD = score; }
  }
  return best || t;
}
const tok = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
const PATTERN = {
  pc: /^(rtx|gtx|rx|radeon|ryzen|ddr\d|nvme|ssd|hdd|i[3579]|\d+tb|\d+gb)$/,
  electronics: /^(lm\d+|l\d{3}\w*|ne\d+|esp\d*|atmega\w*|attiny\w*|stm32\w*|dht\d+|ds\d+\w*|pic\d+\w*|hc\w*\d+|sr\d+)$/,
};
function build(cat) {
  const phrases = (cat === 'pc' ? PC : EL).map(tok);
  const vocab = new Set([...phrases.flat(), ...EXTRA[cat]]);
  return { phrases, vocab };
}
const CATS = { pc: build('pc'), electronics: build('electronics') };
const OTHER = { pc: 'electronics', electronics: 'pc' };
// words that are plain hardware (count as proof) in this category
// part numbers: max30102, mpu6050, bmp280, tp4056 (electronics) / b550, 5600x, 12400f (PC) - but not phone models
const PART = {
  electronics: /^[a-z]{2,6}\d{2,}[a-z0-9]*$/,
  pc: /^([a-z]{2,6}\d{2,}[a-z0-9]*|[a-z]\d{3}[a-z]?|\d{4,5}[a-z]{1,3}\d?[a-z]?)$/,
};
const PHONE = /^(iphone|galaxy|pixel|redmi|oppo|vivo|airpods|xbox|nokia|poco|realme|samsung|huawei|honor|xiaomi|ps)\d/;
const isHw = (cat, t) => (CATS[cat].vocab.has(t) && !STOP.has(t)) || PATTERN[cat].test(t) || (PART[cat].test(t) && !PHONE.test(t));

// optimal-string-alignment distance (a swapped pair of letters counts as 1 edit)
function dist(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[m][n];
}
function candidatesAfter(cat, prev) {
  const { phrases, vocab } = CATS[cat];
  if (!prev) return [...vocab];
  const out = new Set();
  for (const p of phrases) { const i = p.indexOf(prev); if (i >= 0) p.forEach((w, k) => k !== i && out.add(w)); }
  return out.size ? [...out] : [...vocab];
}
function fixToken(cat, t, prev) {
  if (CATS[cat].vocab.has(t)) return t;
  if (/\d/.test(t)) return cat === 'electronics' ? fixPart(t) : t; // model numbers: 4060, r3, 10k, i5 ...
  let best = null, bestCost = Infinity;
  for (const w of candidatesAfter(cat, prev)) {
    let cost = dist(t, w);
    if (t.length >= 2 && w.startsWith(t)) cost = Math.min(cost, 0.5); // partial word: "un" -> "uno"
    const limit = t.length <= 6 ? 1 : 2;
    if (cost <= limit && (w[0] === t[0] || cost === 0.5) && (cost < bestCost || (cost === bestCost && w.length < best.length))) { best = w; bestCost = cost; }
  }
  return best || t;
}
function analyse(raw, cat, exact = false) {
  const tokens = tok(String(raw || ''));
  const { vocab } = CATS[cat];
  const glued = [];
  for (let i = 0; i < tokens.length; i++) { // "esp 32" -> "esp32"
    const j = tokens[i] + (tokens[i + 1] || '');
    if (tokens[i + 1] && /^\d+$/.test(tokens[i + 1]) && (vocab.has(j) || (cat === 'electronics' && /^(esp|ne|lm|dht|ds)$/.test(tokens[i])))) { glued.push(j); i++; } else glued.push(tokens[i]);
  }
  const fixed = [];
  glued.forEach((t, i) => fixed.push(exact ? t : fixToken(cat, t, fixed[i - 1])));
  const original = tokens.join(' '), query = fixed.join(' ');
  // a whole known phrase ("video card", "sound card") also counts, even if each word alone is too generic
  const phraseHit = CATS[cat].phrases.some((p) => p.length >= 2 && fixed.join(' ').includes(p.join(' ')));
  return { ok: fixed.length > 0 && (fixed.some((t) => isHw(cat, t)) || phraseHit), original, query, corrected: query !== original, tokens: fixed };
}

function interpret(raw, cat = 'electronics', opts = {}) {
  cat = cat === 'pc' ? 'pc' : 'electronics';
  const a = analyse(raw, cat, !!opts.exact);
  if (a.ok) return { ...a, category: cat };
  const o = analyse(raw, OTHER[cat], !!opts.exact);
  if (o.ok) return { ...a, ok: false, wrongCategory: OTHER[cat], category: cat };
  return { ...a, ok: false, category: cat };
}

// keep only results that look like hardware of this category, or contain what the user searched for
function relevant(title, tokens, cat = 'electronics') {
  const t = tok(title);
  return t.some((w) => isHw(cat, w)) || tokens.some((q) => q.length >= 3 && t.includes(q));
}
export { interpret, relevant };
