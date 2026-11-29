"use strict";

/* ============================ קבועים ============================ */
const N_TOTAL = 100000000000;
const R_WORLD = 100000;
const MAX_DEPTH = 18;
const PERSON_ZOOM = 20;

/* ============================ האש ורנדומליות ============================ */
function strHash(s){
  let h1 = 0x9e3779b9 ^ s.length, h2 = 0x85ebca6b ^ s.length;
  for (let i = 0; i < s.length; i++){
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return [h1 >>> 0, h2 >>> 0];
}
function mulberry32(a){
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash01(str, salt){
  return strHash(str + "|" + (salt || ""))[0] / 4294967296;
}
function hashPair(str, salt){
  const h = strHash(str + "|" + (salt || ""));
  return [h[0] / 4294967296, h[1] / 4294967296];
}

/* ============================ מבנה הגלקסיה (עץ רביעי ספירלי) ============================ */
const nodeCache = new Map();
function nodeKey(path, depth){ return depth + ":" + path; }
function getChildren(path, parent, depth){
  const key = nodeKey(path, depth);
  const hit = nodeCache.get(key);
  if (hit) return hit;
  const kids = [];
  const rnd = mulberry32(strHash(key)[0]);
  const weights = [];
  let weightSum = 0;
  for (let i = 0; i < 4; i++){
    const weight = 0.18 + 0.64 * rnd();
    weights.push(weight);
    weightSum += weight;
  }
  const exact = weights.map(weight => parent.pop * weight / weightSum);
  const populations = exact.map(Math.floor);
  const remainder = parent.pop - populations.reduce((sum, value) => sum + value, 0);
  const order = [0, 1, 2, 3].sort((a, b) => (exact[b] - populations[b]) - (exact[a] - populations[a]));
  for (let i = 0; i < remainder; i++) populations[order[i]]++;
  const off = parent.r / 2;
  for (let i = 0; i < 4; i++){
    const ap1 = rnd();
    kids.push({
      x: parent.x + ((i & 1) ? off : -off),
      y: parent.y + ((i & 2) ? off : -off),
      r: off,
      pop: populations[i],
      swirl: parent.swirl + 0.5 + (ap1 - 0.5) * 0.6
    });
  }
  if (nodeCache.size > 150000) nodeCache.clear();
  nodeCache.set(key, kids);
  return kids;
}
function getSelf(path, depth){
  if (depth === 0) return { x:0, y:0, r:R_WORLD, pop:N_TOTAL, swirl:0 };
  const parent = getSelf(path.slice(0, -1), depth - 1);
  return getChildren(path.slice(0, -1), parent, depth - 1)[parseInt(path[path.length - 1], 10)];
}

/* ============================ קנבס ומצלמה ============================ */
const canvas = document.getElementById("galaxy");
const ctx = canvas.getContext("2d");
let W = 0, H = 0, DPR = 1;
const cam = { x:0, y:0, zoom:0.004, targetZoom:null, targetX:0, targetY:0, animT0:0, animT1:0, fromZoom:0, fromX:0, fromY:0 };
let bloodlineVisible = false;

function zoomMin(){ return (Math.min(W, H) / 2) / (R_WORLD * 1.18); }
function zoomMax(){ return 92; }
function clampZoom(z){ return Math.max(zoomMin(), Math.min(zoomMax(), z)); }
function toScreenX(wx){ return W / 2 + (wx - cam.x) * cam.zoom; }
function toScreenY(wy){ return H / 2 + (wy - cam.y) * cam.zoom; }
function toScreen(wx, wy){ return [toScreenX(wx), toScreenY(wy)]; }

function resize(){
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener("resize", resize);
resize();
cam.zoom = clampZoom(60);

/* ============================ ספרייטים זוהרים ============================ */
function makeGlowSprite(color, size){
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(size/2, size/2, 0, size/2, size/2, size/2);
  grad.addColorStop(0, color + "0.95)");
  grad.addColorStop(0.25, color + "0.5)");
  grad.addColorStop(0.6, color + "0.14)");
  grad.addColorStop(1, color + "0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}
const sprites = {
  deep: makeGlowSprite("rgba(90,110,255,", 64),
  mid: makeGlowSprite("rgba(150,130,255,", 64),
  near: makeGlowSprite("rgba(130,200,255,", 64),
  gold: makeGlowSprite("rgba(255,210,120,", 64),
  white: makeGlowSprite("rgba(255,255,255,", 64)
};

/* ============================ רקע ספירלי מרונדר ============================ */
const backdrop = document.createElement("canvas");
backdrop.width = backdrop.height = 1200;
(function renderBackdrop(){
  const g = backdrop.getContext("2d");
  const cx = 600, cy = 600, RR = 560;
  const core = g.createRadialGradient(cx, cy, 0, cx, cy, 240);
  core.addColorStop(0, "rgba(255,235,190,0.9)");
  core.addColorStop(0.35, "rgba(255,210,150,0.35)");
  core.addColorStop(1, "rgba(255,190,120,0)");
  g.fillStyle = core; g.fillRect(0, 0, 1200, 1200);
  const ARMS = 6;
  for (let arm = 0; arm < ARMS; arm++){
    for (let s = 0; s < 700; s++){
      const t = s / 700;
      const ang = arm * (Math.PI * 2 / ARMS) + t * 5.2;
      const rad = Math.pow(t, 0.72) * RR;
      const x = cx + Math.cos(ang) * rad + (hash01("bd" + arm + "_" + s, 1) - 0.5) * 46;
      const y = cy + Math.sin(ang) * rad + (hash01("bd" + arm + "_" + s, 2) - 0.5) * 46;
      g.fillStyle = t > 0.45 ? "rgba(130,150,255,0.05)" : "rgba(255,220,170,0.06)";
      g.beginPath(); g.arc(x, y, 12 + 26 * t, 0, 7); g.fill();
    }
  }
  for (let i = 0; i < 1600; i++){
    const ang = hash01("bs" + i, 1) * Math.PI * 2;
    const rad = Math.sqrt(hash01("bs" + i, 2)) * RR;
    const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
    g.fillStyle = "rgba(255,255,255," + (0.25 + 0.55 * hash01("bs" + i, 3)) + ")";
    g.fillRect(x, y, 1.4, 1.4);
  }
})();

/* כוכבי רקע לפרלקסה */
const bgStars = [];
for (let i = 0; i < 700; i++){
  bgStars.push({
    x: (hash01("bgs" + i, 1) - 0.5) * R_WORLD * 3.2,
    y: (hash01("bgs" + i, 2) - 0.5) * R_WORLD * 3.2,
    s: 0.4 + hash01("bgs" + i, 3) * 1.5,
    ph: hash01("bgs" + i, 4) * 6.28
  });
}

/* ============================ ידוענים אמיתיים ============================ */
const FAMOUS = [
  { n:"אלברט איינשטיין", y:"1879–1955", d:"פיזיקאי, אב התורת יחסות", t:"אלברט איינשטיין", tier:1 },
  { n:"משה רבנו", y:"המאה ה-13 לפנה\"ס", d:"מוביל עם ישראל ממצרים ומקבל התורה", t:"משה רבנו", tier:1 },
  { n:"דוד המלך", y:"~1000 לפנה\"ס", d:"מלך ישראל, משורר התהילים", t:"דוד המלך", tier:1 },
  { n:"אברהם אבינו", y:"~1800 לפנה\"ס", d:"אבי האומה ואיש האמונה הראשון", t:"אברהם אבינו", tier:1 },
  { n:"שרה אמנו", y:"~1700 לפנה\"ס", d:"אמנו שרה, אם עם ישראל", t:"שרה (דמות מקראית)", tier:2 },
  { n:"רבקה אמנו", y:"~1650 לפנה\"ס", d:"אמו של יעקב, יוזמת הברכות", t:"רבקה (דמות מקראית)", tier:2 },
  { n:"מרים הנביאה", y:"המאה ה-13 לפנה\"ס", d:"אחות משה, נביאה ומנהיגת נשים", t:"מרים הנביאה", tier:2 },
  { n:"שמשון הגיבור", y:"~1100 לפנה\"ס", d:"שופט ישראל בכוחו העצום", t:"שמשון", tier:2 },
  { n:"רבי עקיבא", y:"50–135", d:"גדול חכמי ישראל, מרטיר תורה", t:"רבי עקיבא", tier:2 },
  { n:"הרמב\"ם", y:"1138–1204", d:"הוגה, הלכה ורפואה — בעל המורה הנבוך", t:"משה בן מימון", tier:2 },
  { n:"רש\"י", y:"1040–1105", d:"פרשן התורה והתלמוד הגדול", t:"רש\"י", tier:2 },
  { n:"תיאודור הרצל", y:"1860–1904", d:"חוזה המדינה, אבי הציונות המדינית", t:"תיאודור הרצל", tier:1 },
  { n:"דוד בן-גוריון", y:"1886–1973", d:"ראש הממשלה הראשון של ישראל", t:"דוד בן-גוריון", tier:1 },
  { n:"גולדה מאיר", y:"1898–1978", d:"ראש הממשלה האישה הרביעית של ישראל", t:"גולדה מאיר", tier:2 },
  { n:"חנה סנש", y:"1921–1944", d:"משוררת וצנחת בשירות המחתרת", t:"חנה סנש", tier:2 },
  { n:"רחל המשוררת", y:"1890–1931", d:"משוררת העברית האהובה, 'גן נעול'", t:"רחל בלובשטיין", tier:2 },
  { n:"קלאופטרה השביעית", y:"69–30 לפנה\"ס", d:"מלכת מצרים האחרונה", t:"קלאופטרה השביעית", tier:1 },
  { n:"יוליוס קיסר", y:"100–44 לפנה\"ס", d:"מצביא ומדינאי רומי", t:"יוליוס קיסר", tier:1 },
  { n:"אלכסנדר מוקדון", y:"356–323 לפנה\"ס", d:"המצביא שכבש את העולם העתיק", t:"אלכסנדר הגדול", tier:1 },
  { n:"לאונרדו דה וינצ'י", y:"1452–1519", d:"אמן, ממציא ומדען — המונה ליזה", t:"לאונרדו דה וינצ'י", tier:1 },
  { n:"ויליאם שייקספיר", y:"1564–1616", d:"מחזאי העולם הגדול", t:"ויליאם שייקספיר", tier:1 },
  { n:"אייזק ניוטון", y:"1643–1727", d:"גילה את חוקי הכבידה והאופטיקה", t:"אייזק ניוטון", tier:1 },
  { n:"גלילאו גליליי", y:"1564–1642", d:"אב האסטרונומיה המודרנית", t:"גלילאו גליליי", tier:2 },
  { n:"צ'ארלס דרווין", y:"1809–1882", d:"אב תורת האבולוציה", t:"צ'ארלס דרווין", tier:1 },
  { n:"מארי קירי", y:"1867–1934", d:"חלוצת הרדיואקטיביות, שני פרסי נובל", t:"מארי קירי", tier:1 },
  { n:"וולפגנג אמדאוס מוצרט", y:"1756–1791", d:"מלחין גאון מווינה", t:"וולפגנג אמדאוס מוצרט", tier:2 },
  { n:"לודוויג ואן בטהובן", y:"1770–1827", d:"מלחין שהמשיך לחבר גם כשאיבד את שמיעתו", t:"לודוויג ואן בטהובן", tier:2 },
  { n:"וינסנט ואן גוך", y:"1853–1890", d:"צייר 'לילה כוכבים' ו'חמניות'", t:"וינסנט ואן גוך", tier:2 },
  { n:"נפוליאון בונפרטה", y:"1769–1821", d:"קיסר צרפת שטלטל את אירופה", t:"נפוליאון בונפרטה", tier:1 },
  { n:"תומאס אדיסון", y:"1847–1931", d:"ממציא הנורה החשמלית והפונוגרף", t:"תומאס אדיסון", tier:2 },
  { n:"ניקולה טסלה", y:"1856–1943", d:"אב הזרם החילופין והרדיו", t:"ניקולה טסלה", tier:2 },
  { n:"מוהנדס גנדי", y:"1869–1948", d:"מהפכן האי-אלימות של הודו", t:"מוהנדס קרמצ'נד גנדי", tier:1 },
  { n:"נלסון מנדלה", y:"1918–2013", d:"משחרר דרום אפריקה מהאפרטהייד", t:"נלסון מנדלה", tier:1 },
  { n:"מרטין לותר קינג", y:"1929–1968", d:"מנהיג זכויות האדם — 'יש לי חלום'", t:"מרטין לותר קינג", tier:1 },
  { n:"זיגמונד פרויד", y:"1856–1939", d:"אב הפסיכואנליזה", t:"זיגמונד פרויד", tier:2 },
  { n:"פרידה קאלו", y:"1907–1954", d:"ציירת מקסיקנית פורצת דרך", t:"פרידה קאלו", tier:2 },
  { n:"כריסטופר קולומבוס", y:"1451–1506", d:"הנווט שחצה את האוקיינוס האטלנטי", t:"כריסטופר קולומבוס", tier:2 },
  { n:"קונפוציוס", y:"551–479 לפנה\"ס", d:"פילוסוף סין העתיקה", t:"קונפוציוס", tier:2 },
  { n:"אריסטו", y:"384–322 לפנה\"ס", d:"פילוסוף יוון, מורו של אלכסנדר", t:"אריסטו", tier:2 },
  { n:"סוקרטס", y:"470–399 לפנה\"ס", d:"אב הפילוסופיה המערבית", t:"סוקרטס", tier:2 },
  { n:"הומרוס", y:"המאה ה-8 לפנה\"ס", d:"משורר האיליאדה והאודיסיאה", t:"הומרוס", tier:2 },
  { n:"אסתר המלכה", y:"~470 לפנה\"ס", d:"מלכת פרס שהצילה את עם ישראל", t:"אסתר המלכה", tier:2 },
  { n:"מרקו פולו", y:"1254–1324", d:"המטייל שחיבר את המזרח והמערב", t:"מרקו פולו", tier:2 },
  { n:"האחים רייט", y:"1871–1948", d:"הראשונים לטוס בהיסטוריה", t:"האחים רייט", tier:2 },
  { n:"היפטיה", y:"355–415", d:"מתמטיקאית ופילוסופית של אלכסנדריה", t:"היפטיה", tier:2 },
  { n:"מרים המגדלית", y:"המאה ה-1", d:"מהדמויות המרכזיות בבשורות", t:"מרים המגדלית", tier:2 }
];
const famousPos = FAMOUS.map((f, i) => {
  const ang = hash01("fam" + i, 1) * Math.PI * 2;
  const rad = Math.sqrt(hash01("fam" + i, 2)) * R_WORLD * 0.97;
  return { x: Math.cos(ang) * rad, y: Math.sin(ang) * rad };
});
const wikiCache = new Map();
function famousPhoto(f, imgEl){
  const url = "https://he.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(f.t) + "?redirect=true";
  if (wikiCache.has(f.t)){ imgEl.src = wikiCache.get(f.t); return; }
  imgEl.dataset.wikiTitle = f.t;
  fetch(url).then(r => r.ok ? r.json() : Promise.reject())
    .then(j => {
      const src = j.thumbnail && j.thumbnail.source ? j.thumbnail.source : (j.originalimage ? j.originalimage.source : null);
      if (src){
        wikiCache.set(f.t, src);
        if (imgEl.dataset.wikiTitle === f.t) imgEl.src = src;
      }
    }).catch(() => {});
}

/* ============================ אנשים פרוצדורליים ============================ */
const MALE = ["יוסף","שמואל","אהרון","יצחק","יעקב","דוד","משה","אברהם","נתן","עמי","שלום","מרדכי","יהודה","חיים","אליהו","זלמן","בנימין","אלחנן","ישראל","מנחם","אבשלום","גרשון","איתמר","עובדיה","אמיר","טוביה","שלמה","פנחס","מאיר","אליעזר","יהושע","קלמן","רפאל","אפרים","חנניה","עזריאל","מרקו","אנטוניו","קרלוס","עומר","חסן","לואיס","פדרו","אחמד","ג'ון","פיוטר","תיאו","אוסקר"];
const FEMALE = ["שרה","רבקה","רחל","לאה","מרים","אסתר","אביגיל","חנה","דבורה","יוכבד","ציפורה","בת שבע","מלכה","פרידה","רוזה","גיטל","שפרה","ביילה","חיה","שושנה","פנינה","אסנת","מרגלית","אהובה","נעמי","רות","תמר","יעל","חולדה","סלומית","מריה","אנה","קרמן","אמל","נור","לוסיה","איזבל","קטרין","מרגרט","עאישה","פאטמה","זהבה","טובה","ברכה","עופרה","ליאן","מאיה","סילביה"];
const LAST = ["כהן","לוי","מזרחי","שפירא","אברהמי","בן דוד","אדלר","רוזן","מלכה","חדד","אשכנזי","פרידמן","כץ","וייס","אוחנה","אלבז","דהן","עמר","בר","שגב","אלמוג","יפה","סעדון","עובדיה","הלוי","סגל","מרגולין","גרונר","ברנדט","קירשנבאום","זק","נחום","פרץ","מויאל","בוזגלו","סירי","קשת","גולן","ביטון","לביא","תמיר","רוזנטל","הולצמן","גרוסמן","לנדאו","משולם","אלנקוה","בן חמו"];
const PROF = [["נגן עוד","סנדלר","רוקח","סוחר תבלינים","טווה","נפח","חקלאי","דייג","רועה צאן","סופר סת\"ם","מרפא עממי","מיילדת","סוחר יין","בנאי","קדר","אורגת","צורף","שליח דואר","חייט","אופה","מלח באוניות","שומר כרמים","פקיד ארכיון","מורה דרך"],
             ["מורה","אחות","מהנדסת","טכנאי רדיו","דוור","קצב","בעלת מכולת","פקיד תחנת רכבת","תופרת","שען","ספרן","גננת","נהג אוטובוס","קונדיטור","עיתונאי","מדפיס","צלם סטודיו","מוכר פרחים","נגר","חשמלאי"]];
const PLACES = ["צפת","טבריה","חברון","ירושלים","סלוניקי","פאס","מרקש","בבל","צנעא","לובלין","וילנה","וינה","אלג'יר","בגדד","קורפו","גונדר","קוצ'ין","טולדו","ליסבון","אמסטרדם","לונדון","ניו יורק","קהיר","דמשק","חאלב","מוגדור","אודסה","קייב","טריאסטה","מרסיי","טנג'יר","איסטנבול","בוכרה","סמרקנד","מומבאי","שנגחאי"];
const ERA_EVENTS = [
  "חי בתקופה שבה כתבו עלי תור בקלף ושלחו יוני דואר",
  "זכר את השנים שבהן עוד האמינו שהשמש מקיפה את הארץ",
  "ראה במו עיניו את גלגל המזלות הראשון שהגיע לעיר",
  "סיפרו שהציל כפר שלם מרעב בשנת הבצורת",
  "העביר מכתב חשוב בין שתי ממלכות, ואף אחד לא ידע שזה הוא",
  "הלחין ניגון אחד שעבר מפה לפה במשך שלושה דורות",
  "בנה באר שעד היום קוראים לה על שם משפחתו",
  "היה הראשון במשפחה שידע קרוא וכתוב",
  "חצה את המדבר פעמיים עם שיירת גמלים",
  "שמר על סוד משפחתי כל חייו — וכתב אותו על גב מפה ישנה",
  "העביר את המסורת של המשפחה דרך שיר ערש שעוד שרים היום",
  "ניצל בנס מסערה בים, והבטיח לקרוא לבנו על שם הנמל שהציל אותו"
];
const RELATIONS = ["בן דוד של סבתא של סבא שלך","אחות של סבא רבא של סבא שלך","בן של בן דוד של סבתא רבתא שלך","דוד של סבתא שלך מצד אמא","בת דודה של סבא רבא שלך","סבתא רבתא של בן הדוד של סבתא שלך","בן של אחות של סבא רבא של סבא שלך","נכדת דוד של סבא של סבתא שלך"];

function fmtNum(n){
  function trim1(v){ return (Math.round(v * 10) / 10).toLocaleString("he-IL"); }
  if (n >= 1e9) return trim1(n / 1e9) + " מיליארד";
  if (n >= 1e6) return trim1(n / 1e6) + " מיליון";
  if (n >= 1e3) return trim1(n / 1e3) + " אלף";
  return String(Math.round(n));
}

function personFromId(id, mixSeed){
  const r = mulberry32(strHash(id + "|" + (mixSeed || ""))[0]);
  const female = r() < 0.5;
  const first = female ? FEMALE[(r() * FEMALE.length) | 0] : MALE[(r() * MALE.length) | 0];
  const last = LAST[(r() * LAST.length) | 0];
  const eraRoll = r();
  let birth;
  if (eraRoll < 0.34) birth = -1800 + ((r() * 2700) | 0);
  else if (eraRoll < 0.68) birth = 900 + ((r() * 700) | 0);
  else birth = 1600 + ((r() * 420) | 0);
  const life = 34 + ((r() * 58) | 0);
  const death = birth + life;
  const modern = birth >= 1850;
  const prof = modern ? PROF[1][(r() * PROF[1].length) | 0] : PROF[0][(r() * PROF[0].length) | 0];
  const place = PLACES[(r() * PLACES.length) | 0];
  const ev = ERA_EVENTS[(r() * ERA_EVENTS.length) | 0];
  const fame = "fictional";
  const badge = "דמות בדיונית שנוצרה אוטומטית";
  const years = birth < 0
    ? (Math.abs(birth) + " לפנה\"ס – " + (death < 0 ? Math.abs(death) + " לפנה\"ס" : death))
    : birth + " – " + (death > 2026 ? "היום" : death);
  const kin = null; // No generated profile is claimed to be a real relative.
  const story =
    (female ? "נולדה" : "נולד") + " בשנת " + (birth < 0 ? Math.abs(birth) + " לפנה\"ס" : birth) +
    " ב" + place + ", " + (female ? "עבדה כ" : "עבד כ") + prof + ". " + ev + ". " +
    (kin ? "הדם שלך עבר דרך המשפחה הזאת: " + kin + "." :
      "זו דמות בדיונית שנוצרה אוטומטית לצורך המחשה. הפרטים אינם תיעוד של אדם אמיתי."));
  return {
    name: first + " " + last, female, years, place, prof, fame, badge, kin, story,
    seedStr: id + "|" + (mixSeed || "")
  };
}

/* אווטאר פרוצדורלי — מופשט, לא תמונת פנים */
function avatarFor(p){
  const r = mulberry32(strHash(p.seedStr + "|av")[1]);
  const hue = (r() * 360) | 0, hue2 = (hue + 40 + r() * 90) % 360;
  const initial = p.name[0];
  const dots = [];
  for (let i = 0; i < 7; i++){
    dots.push('<circle cx="' + (10 + r() * 80).toFixed(1) + '" cy="' + (10 + r() * 80).toFixed(1) +
      '" r="' + (0.8 + r() * 1.6).toFixed(1) + '" fill="rgba(255,255,255,' + (0.3 + r() * 0.5).toFixed(2) + ')"/>');
  }
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="hsl(' + hue + ',45%,22%)"/><stop offset="1" stop-color="hsl(' + hue2 + ',55%,12%)"/>' +
    '</linearGradient></defs>' +
    '<rect width="120" height="120" fill="url(#g)"/>' +
    '<circle cx="60" cy="46" r="20" fill="rgba(10,12,26,0.85)"/>' +
    '<path d="M 24 112 Q 60 62 96 112 Z" fill="rgba(10,12,26,0.85)"/>' +
    '<circle cx="60" cy="46" r="20" fill="none" stroke="hsl(' + hue2 + ',70%,65%)" stroke-width="1.6"/>' +
    dots.join("") +
    '<text x="60" y="106" font-size="15" text-anchor="middle" fill="hsl(' + hue2 + ',80%,80%)" font-family="sans-serif">' + initial + '</text>' +
    '</svg>';
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

/* ============================ הזהות שלך ושושלת הדם ============================ */
let sessionSeed = null;
try { sessionSeed = localStorage.getItem("cosmic_seed"); } catch (e) {}
if (!sessionSeed){
  const bytes = new Uint8Array(16);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = (Math.random() * 256) | 0;
  sessionSeed = Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
  try { localStorage.setItem("cosmic_seed", sessionSeed); } catch (e) {}
}
let mySeed = sessionSeed;
let me = personFromId("me", mySeed);
function positionForSeed(seed){
  const angle = hash01(seed, "ang") * Math.PI * 2;
  const radius = (0.55 + hash01(seed, "rad") * 0.25) * R_WORLD;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}
let myPos = positionForSeed(mySeed);

const BLOOD = [];
const FAMOUS_ANCESTOR_GEN = -1; // Historical figures are never presented as relatives.
function setIdentitySeed(seed){
  mySeed = seed;
  me = personFromId("me", mySeed);
  myPos = positionForSeed(mySeed);
  try { localStorage.setItem("cosmic_seed", mySeed); } catch (error) {}
  computeBloodline(mySeed);
  buildBloodline();
}
function computeBloodline(seed){
  BLOOD.length = 0;
  for (let g = 1; g <= 24; g++){
    const profile = personFromId("story|" + g, seed);
    const angle = g * 2.39996 + hash01(seed + "_" + g, "storyAngle") * 0.8;
    const radius = 90 + Math.pow(g, 1.42) * 130;
    BLOOD.push({ gen: g, person: profile, x: myPos.x + Math.cos(angle) * radius, y: myPos.y + Math.sin(angle) * radius });
  }
}
computeBloodline(mySeed);

/* ============================ מזהה מקומי מתמונה (לא DNA) ============================ */
async function photoSeed(file){
  // Hash the file bytes only; this is not DNA or face analysis.
  const buf = await file.arrayBuffer();
  try {
    if (window.crypto && crypto.subtle){
      const digest = await crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (e) {}
  const bytes = new Uint8Array(buf);
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++){ h ^= bytes[i]; h = Math.imul(h, 16777619); }
  return "fnv" + (h >>> 0).toString(16) + bytes.length.toString(16);
}

async function handlePhoto(file){
  const state = document.getElementById("matchState");
  const sigEl = document.getElementById("sig");
  if (!file || !file.type || !file.type.startsWith("image/")){
    state.textContent = "יש לבחור קובץ תמונה תקין.";
    return;
  }
  if (file.size > 10 * 1024 * 1024){
    state.textContent = "התמונה גדולה מדי. אפשר לבחור תמונה עד 10MB.";
    return;
  }
  state.textContent = "מחשב מזהה קובץ מקומי…";
  try {
    const seed = await photoSeed(file);
    setIdentitySeed(seed);
    sigEl.style.display = "block";
    sigEl.textContent = "מזהה קובץ (SHA-256): " + seed.slice(0, 24) + "…";
    state.textContent = "נוצרו 24 דמויות סיפור בדיוניות. התמונה לא נשלחה לשרת; לא בוצע זיהוי DNA או איתור קרובי משפחה.";
    document.getElementById("showLineBtn").style.display = "inline-block";
    toast("הזהות הקוסמית נוצרה. הדמויות הן להמחשה בלבד.");
  } catch (error) {
    state.textContent = "לא הצלחנו לקרוא את התמונה. אפשר לנסות קובץ אחר.";
  }
}

function buildBloodline(){
  const strip = document.getElementById("bloodlineStrip");
  strip.innerHTML = "";
  BLOOD.forEach(b => {
    const isFamousAncestor = b.gen === FAMOUS_ANCESTOR_GEN;
    const div = document.createElement("div");
    div.className = "anc";
    const img = document.createElement("img");
    img.alt = b.person.name;
    if (isFamousAncestor){
      const f = FAMOUS[((hash01(mySeed, "fampick") * FAMOUS.length) | 0)];
      b.famous = f;
      img.src = avatarFor({ seedStr: "fam|" + f.n, name: f.n });
      famousPhoto(f, img);
    } else {
      img.src = avatarFor(b.person);
    }
    div.appendChild(img);
    const gEl = document.createElement("div");
    gEl.className = "g";
    gEl.textContent = "דמות " + b.gen;
    const nEl = document.createElement("div");
    nEl.className = "n";
    nEl.textContent = isFamousAncestor ? b.famous.n : b.person.name;
    div.appendChild(gEl); div.appendChild(nEl);
    div.addEventListener("click", () => {
      if (isFamousAncestor) showFamousCard(b.famous, "דור " + b.gen + " אחורה ★ דמות היסטורית בשושלת שלך");
      else showPersonCard(b.person, "דמות סיפור בדיונית מס' " + b.gen);
    });
    strip.appendChild(div);
  });
  strip.style.display = "block";
}

/* ============================ רינדור ============================ */
let visiblePop = 0;
function colorFor(depth){
  if (depth <= 2) return sprites.deep;
  if (depth <= 6) return sprites.mid;
  if (depth <= 10) return sprites.near;
  return sprites.white;
}
function drawGlow(x, y, size, sprite, alpha){
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
}
function leafZone(node, depth){ return node.pop <= 6 || depth >= MAX_DEPTH; }
function visFraction(sx, sy, sr){
  if (sr < 1) return 1;
  const fx = Math.min(Math.max((Math.min(sx + sr, W) - Math.max(sx - sr, 0)) / (2 * sr), 0), 1);
  const fy = Math.min(Math.max((Math.min(sy + sr, H) - Math.max(sy - sr, 0)) / (2 * sr), 0), 1);
  return fx * fy;
}

function visOffset(path, depth, node){
  const h = hashPair(depth + ":" + path, "vo");
  const mag = node.r * (0.12 + 0.26 * h[0]);
  const ang = node.swirl + (h[1] - 0.5) * 1.6;
  return [Math.cos(ang) * mag, Math.sin(ang) * mag];
}

function personPositions(path, depth, node, out){
  const vo = visOffset(path, depth, node);
  const sx = toScreenX(node.x + vo[0]), sy = toScreenY(node.y + vo[1]);
  const cnt = Math.max(1, Math.min(6, Math.ceil(node.pop)));
  for (let k = 0; k < cnt; k++){
    const jp = hashPair(depth + ":" + path + ":" + k, "pj");
    const ang = jp[0] * 6.2832;
    const rad = (0.25 + 0.55 * jp[1]) * Math.max(node.r, 0.3);
    out.push({ x: sx + Math.cos(ang) * rad * cam.zoom, y: sy + Math.sin(ang) * rad * cam.zoom, id: path + ":" + k });
  }
}

function traverse(depth, path, node){
  if (node.pop <= 0) return;
  const sx = toScreenX(node.x), sy = toScreenY(node.y);
  const sr = node.r * cam.zoom;
  const margin = Math.max(40, sr * 0.6);
  if (sx + sr < -margin || sx - sr > W + margin || sy + sr < -margin || sy - sr > H + margin) return;
  const isLeaf = leafZone(node, depth);
  if (!isLeaf && sr > 11 && depth < MAX_DEPTH){
    const kids = getChildren(path, node, depth);
    for (let i = 0; i < 4; i++) traverse(depth + 1, path + i, kids[i]);
    return;
  }
  visiblePop += node.pop * visFraction(sx, sy, sr);
  if (isLeaf && cam.zoom >= PERSON_ZOOM){
    const pts = [];
    personPositions(path, depth, node, pts);
    for (let i = 0; i < pts.length; i++){
      drawGlow(pts[i].x, pts[i].y, 10, sprites.white, 0.5);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 1.5, 0, 7); ctx.fill();
    }
    return;
  }
  const vo = visOffset(path, depth, node);
  const vx = toScreenX(node.x + vo[0]), vy = toScreenY(node.y + vo[1]);
  const sprite = colorFor(depth);
  const size = Math.max(2.5, Math.min(sr * 1.15, 320));
  const alpha = Math.max(0.1, Math.min(0.75, 1.15 - Math.log10(1 + sr) / 2.6));
  drawGlow(vx, vy, size, sprite, alpha);
  if (sr < 34){
    ctx.globalAlpha = Math.min(0.85, alpha + 0.25);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.beginPath();
    ctx.arc(vx, vy, Math.max(0.7, Math.min(sr * 0.09, 2.6)), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function pickPerson(rx, ry){
  let best = null, bestD = 26;
  let cell = null, cellDepth = -1;
  const stack = [{ depth: 0, path: "", node: getSelf("", 0) }];
  while (stack.length){
    const cur = stack.pop();
    const node = cur.node;
    if (node.pop <= 0) continue;
    const sx = toScreenX(node.x), sy = toScreenY(node.y);
    const sr = node.r * cam.zoom;
    const reach = 30 + sr * 0.25;
    if (sx + sr < rx - reach || sx - sr > rx + reach || sy + sr < ry - reach || sy - sr > ry + reach) continue;
    const isLeaf = leafZone(node, cur.depth);
    if (!isLeaf && sr > 11 && cur.depth < MAX_DEPTH){
      const kids = getChildren(cur.path, node, cur.depth);
      for (let i = 0; i < 4; i++) stack.push({ depth: cur.depth + 1, path: cur.path + i, node: kids[i] });
      continue;
    }
    if (cam.zoom >= PERSON_ZOOM){
      const pts = [];
      personPositions(cur.path, cur.depth, node, pts);
      for (let i = 0; i < pts.length; i++){
        const d = Math.hypot(pts[i].x - rx, pts[i].y - ry);
        if (d < bestD){ bestD = d; best = pts[i].id; }
      }
      if (rx > sx - sr && rx < sx + sr && ry > sy - sr && ry < sy + sr && cur.depth > cellDepth){
        cellDepth = cur.depth; cell = cur;
      }
    }
  }
  if (!best && cell){
    const pts = [];
    personPositions(cell.path, cell.depth, cell.node, pts);
    let bd = Infinity;
    for (let i = 0; i < pts.length; i++){
      const d = Math.hypot(pts[i].x - rx, pts[i].y - ry);
      if (d < bd){ bd = d; best = pts[i].id; }
    }
  }
  return best;
}

function render(now){
  ctx.fillStyle = "#030308";
  ctx.fillRect(0, 0, W, H);
  visiblePop = 0;

  const galaxyScreenR = R_WORLD * cam.zoom;
  const bdAlpha = Math.max(0, Math.min(0.5, 0.5 - Math.log10(Math.max(1, galaxyScreenR) / 40) * 0.14));
  if (bdAlpha > 0.02){
    const bs = Math.max(galaxyScreenR * 2.2, Math.min(W, H) * 0.9);
    ctx.globalAlpha = bdAlpha;
    ctx.drawImage(backdrop, W / 2 - bs / 2, H / 2 - bs / 2, bs, bs);
    ctx.globalAlpha = 1;
  }

  if (cam.zoom < 8){
    for (let i = 0; i < bgStars.length; i++){
      const s = bgStars[i];
      const x = toScreenX(s.x), y = toScreenY(s.y);
      if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue;
      const tw = 0.55 + 0.45 * Math.sin(now / 900 + s.ph);
      ctx.fillStyle = "rgba(255,255,255," + (0.35 * tw).toFixed(2) + ")";
      ctx.fillRect(x, y, s.s, s.s);
    }
  }

  traverse(0, "", getSelf("", 0));

  const showT2 = cam.zoom > 0.05;
  for (let i = 0; i < FAMOUS.length; i++){
    const f = FAMOUS[i];
    if (f.tier === 2 && !showT2) continue;
    const x = toScreenX(famousPos[i].x), y = toScreenY(famousPos[i].y);
    if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
    const size = f.tier === 1 ? 26 : 17;
    const pulse = 0.75 + 0.25 * Math.sin(now / 700 + i);
    drawGlow(x, y, size * pulse, sprites.gold, 0.9);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255,245,215,1)";
    ctx.beginPath(); ctx.arc(x, y, f.tier === 1 ? 2.4 : 1.7, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,220,150," + (0.35 * pulse).toFixed(2) + ")";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.45, y); ctx.lineTo(x + size * 0.45, y);
    ctx.moveTo(x, y - size * 0.45); ctx.lineTo(x, y + size * 0.45);
    ctx.stroke();
  }

  if (bloodlineVisible){
    ctx.strokeStyle = "rgba(255,210,120,0.5)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const mx = toScreenX(myPos.x), my = toScreenY(myPos.y);
    ctx.moveTo(mx, my);
    for (let i = 0; i < BLOOD.length; i++){
      ctx.lineTo(toScreenX(BLOOD[i].x), toScreenY(BLOOD[i].y));
    }
    ctx.stroke();
    drawGlow(mx, my, 30, sprites.gold, 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(mx, my, 3.4, 0, 7); ctx.fill();
    for (let i = 0; i < BLOOD.length; i++){
      const b = BLOOD[i];
      const x = toScreenX(b.x), y = toScreenY(b.y);
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
      drawGlow(x, y, b.gen === FAMOUS_ANCESTOR_GEN ? 26 : 18, sprites.gold, 0.95);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255,248,225,1)";
      ctx.beginPath(); ctx.arc(x, y, b.gen === FAMOUS_ANCESTOR_GEN ? 2.6 : 2, 0, 7); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  updateHud();
}

/* ============================ HUD ============================ */
const eraEl = document.getElementById("era");
const genEl = document.getElementById("genline");
const viewEl = document.getElementById("viewcount");
function updateHud(){
  const p = Math.max(1, visiblePop);
  let era;
  if (p < 2.5) era = "נקודה בודדת";
  else if (p < 150) era = "קבוצה קטנה";
  else if (p < 10000) era = "אזור קטן במפה";
  else if (p < 1000000) era = "אזור רחב במפה";
  else if (p < 100000000) era = "מקטע גלקטי";
  else if (p < 9000000000) era = "חלק גדול מהגלקסיה";
  else if (p < 60000000000) era = "כמעט כל הגלקסיה";
  else era = "כל 100 מיליארד הדמויות המדומות";
  eraEl.textContent = era;
  viewEl.textContent = "≈ " + fmtNum(p) + " אנשים בשדה הראייה";
  if (bloodlineVisible){
    const g = Math.max(0, Math.min(37, Math.round(Math.log2(p))));
    genEl.textContent = g > 0 ? "עומק תצוגה: " + g + " רמות" : "";
  } else {
    genEl.textContent = "";
  }
}

/* ============================ קלט ============================ */
let dragging = false, lastX = 0, lastY = 0, moved = 0;
let pinchD = 0;
canvas.addEventListener("pointerdown", e => {
  if (e.pointerType === "touch") return;
  dragging = true; moved = 0;
  lastX = e.clientX; lastY = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  canvas.classList.add("dragging");
  stopAnim();
});
canvas.addEventListener("pointermove", e => {
  if (e.pointerType === "touch" || !dragging) return;
  const dx = e.clientX - lastX, dy = e.clientY - lastY;
  moved += Math.abs(dx) + Math.abs(dy);
  cam.x -= dx / cam.zoom; cam.y -= dy / cam.zoom;
  lastX = e.clientX; lastY = e.clientY;
});
canvas.addEventListener("pointerup", e => {
  if (e.pointerType === "touch") return;
  dragging = false;
  canvas.classList.remove("dragging");
  if (moved < 8) handleClick(e.clientX, e.clientY);
});
canvas.addEventListener("pointercancel", e => {
  if (e.pointerType === "touch") return;
  dragging = false;
  canvas.classList.remove("dragging");
});
canvas.addEventListener("wheel", e => {
  e.preventDefault();
  stopAnim();
  zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0016));
}, { passive: false });
let touchDrag = null;
canvas.addEventListener("touchstart", e => {
  if (e.touches.length === 1){
    const touch = e.touches[0];
    touchDrag = { x: touch.clientX, y: touch.clientY, lastX: touch.clientX, lastY: touch.clientY, moved: 0 };
  } else if (e.touches.length === 2){
    touchDrag = null;
    pinchD = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  }
}, { passive: true });
canvas.addEventListener("touchmove", e => {
  if (e.touches.length === 2 && pinchD > 0){
    e.preventDefault();
    stopAnim();
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    zoomAt(mx, my, d / pinchD);
    pinchD = d;
  } else if (e.touches.length === 1 && touchDrag){
    e.preventDefault();
    stopAnim();
    const touch = e.touches[0];
    const dx = touch.clientX - touchDrag.lastX;
    const dy = touch.clientY - touchDrag.lastY;
    touchDrag.moved += Math.abs(dx) + Math.abs(dy);
    cam.x -= dx / cam.zoom;
    cam.y -= dy / cam.zoom;
    touchDrag.lastX = touch.clientX;
    touchDrag.lastY = touch.clientY;
  }
}, { passive: false });
canvas.addEventListener("touchend", e => {
  if (touchDrag && e.changedTouches.length === 1 && touchDrag.moved < 8){
    handleClick(touchDrag.x, touchDrag.y);
  }
  touchDrag = null;
  pinchD = 0;
});

function zoomAt(px, py, factor){
  const nz = clampZoom(cam.zoom * factor);
  const wx = cam.x + (px - W / 2) / cam.zoom;
  const wy = cam.y + (py - H / 2) / cam.zoom;
  cam.x = wx - (px - W / 2) / nz;
  cam.y = wy - (py - H / 2) / nz;
  cam.zoom = nz;
}
document.getElementById("zin").addEventListener("click", () => { stopAnim(); zoomAt(W / 2, H / 2, 1.7); });
document.getElementById("zout").addEventListener("click", () => { stopAnim(); zoomAt(W / 2, H / 2, 1 / 1.7); });
document.getElementById("flyMe").addEventListener("click", () => {
  bloodlineVisible = true;
  flyTo(myPos.x, myPos.y, 55, 1400);
  toast("זה אתה ✦ — הקו מציג דמויות סיפור בדיוניות, לא קרובי משפחה אמיתיים.");
});

function handleClick(x, y){
  for (let i = 0; i < FAMOUS.length; i++){
    const f = FAMOUS[i];
    if (f.tier === 2 && cam.zoom <= 0.05) continue;
    const fx = toScreenX(famousPos[i].x), fy = toScreenY(famousPos[i].y);
    if (Math.hypot(fx - x, fy - y) < 18){
      showFamousCard(f, null);
      return;
    }
  }
  if (bloodlineVisible){
    const mx = toScreenX(myPos.x), my = toScreenY(myPos.y);
    if (Math.hypot(mx - x, my - y) < 20){
      showPersonCard(me, "הזהות הקוסמית שלך • מזהה מקומי: " + mySeed.slice(0, 12) + "…");
      return;
    }
    for (let i = 0; i < BLOOD.length; i++){
      const b = BLOOD[i];
      const bx = toScreenX(b.x), by = toScreenY(b.y);
      if (Math.hypot(bx - x, by - y) < 18){
        if (b.famous) showFamousCard(b.famous, "דור " + b.gen + " אחורה ★ דמות היסטורית בשושלת שלך");
        else showPersonCard(b.person, "דמות סיפור בדיונית מס' " + b.gen);
        return;
      }
    }
  }
  if (cam.zoom >= PERSON_ZOOM){
    const id = pickPerson(x, y);
    if (id){
      const p = personFromId("p" + id, mySeed);
      showPersonCard(p, p.kin ? "קרוב משפחה • " + p.kin : null);
    }
  }
}

/* ============================ כרטיס אדם ============================ */
const modal = document.getElementById("modal");
const cardImg = document.getElementById("cardImg");
const cardName = document.getElementById("cardName");
const cardYears = document.getElementById("cardYears");
const cardBadges = document.getElementById("cardBadges");
const cardStory = document.getElementById("cardStory");
const cardWikiSec = document.getElementById("cardWikiSec");
const cardWiki = document.getElementById("cardWiki");

function badgeEl(text, cls){
  const s = document.createElement("span");
  s.className = "badge " + cls;
  s.textContent = text;
  return s;
}
function showPersonCard(p, subtitle){
  cardImg.onerror = () => { cardImg.onerror = null; cardImg.src = avatarFor(p); };
  cardImg.src = avatarFor(p);
  cardName.textContent = p.name;
  cardYears.textContent = p.years + " • " + p.place;
  cardBadges.innerHTML = "";
  cardBadges.appendChild(badgeEl(p.badge, p.fame === "known" ? "known" : "civ"));
  if (p.kin) cardBadges.appendChild(badgeEl("🧬 " + p.kin, "kin"));
  if (subtitle) cardBadges.appendChild(badgeEl(subtitle, "known"));
  cardStory.textContent = p.story;
  cardWikiSec.style.display = "none";
  modal.classList.add("open");
}
function showFamousCard(f, subtitle){
  cardImg.onerror = () => { cardImg.onerror = null; };
  cardImg.src = avatarFor({ seedStr: "fam|" + f.n, name: f.n });
  famousPhoto(f, cardImg);
  cardName.textContent = f.n;
  cardYears.textContent = f.y;
  cardBadges.innerHTML = "";
  cardBadges.appendChild(badgeEl(f.tier === 1 ? "🌍 דמות היסטורית עולמית" : "⭐ דמות היסטורית", "world"));
  if (subtitle) cardBadges.appendChild(badgeEl(subtitle, "kin"));
  cardStory.textContent = f.d + ". הדמות מסומנת במפה לצורכי היכרות בלבד. המיקום בגלקסיה הוא קישוטי ואינו מציין מקום מגורים או קשר משפחתי.";
  cardWikiSec.style.display = "block";
  cardWiki.href = "https://he.wikipedia.org/wiki/" + encodeURIComponent(f.t);
  modal.classList.add("open");
}
document.getElementById("cardClose").addEventListener("click", () => modal.classList.remove("open"));
modal.addEventListener("click", e => { if (e.target === modal) modal.classList.remove("open"); });

/* ============================ DNA UI ============================ */
document.getElementById("uploadBtn").addEventListener("click", () => document.getElementById("fileInput").click());
document.getElementById("fileInput").addEventListener("change", e => {
  if (e.target.files && e.target.files[0]) handlePhoto(e.target.files[0]);
  e.target.value = "";
});
document.getElementById("luckyBtn").addEventListener("click", () => {
  const bytes = new Uint8Array(12);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 12; i++) bytes[i] = (Math.random() * 256) | 0;
  const seed = Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
  setIdentitySeed(seed);
  const sigEl = document.getElementById("sig");
  sigEl.style.display = "block";
  sigEl.textContent = "מזהה אקראי: " + mySeed.slice(0, 24) + "…";
  document.getElementById("matchState").textContent = "נוצרו 24 דמויות סיפור בדיוניות. אין כאן מידע גנטי או קשרי משפחה אמיתיים.";
  document.getElementById("showLineBtn").style.display = "inline-block";
  toast("נוצרה זהות חדשה — כל האנשים סביבך התחלפו");
});
document.getElementById("showLineBtn").addEventListener("click", () => {
  bloodlineVisible = true;
  flyTo(myPos.x, myPos.y, 40, 1400);
});
document.getElementById("collapseDna").addEventListener("click", function(){
  const body = document.getElementById("dnaBody");
  const hidden = body.style.display === "none";
  body.style.display = hidden ? "block" : "none";
  this.textContent = hidden ? "—" : "+";
});

/* ============================ אנימציית מצלמה ============================ */
function flyTo(x, y, zoom, ms){
  cam.fromX = cam.x; cam.fromY = cam.y; cam.fromZoom = cam.zoom;
  cam.targetX = x; cam.targetY = y; cam.targetZoom = clampZoom(zoom);
  cam.animT0 = performance.now(); cam.animT1 = cam.animT0 + ms;
}
function stopAnim(){ cam.targetZoom = null; }
function animStep(now){
  if (cam.targetZoom !== null){
    let t = (now - cam.animT0) / Math.max(1, cam.animT1 - cam.animT0);
    if (t >= 1){ t = 1; cam.targetZoom = null; }
    const e = 0.5 - 0.5 * Math.cos(Math.PI * t);
    cam.x = cam.fromX + (cam.targetX - cam.fromX) * e;
    cam.y = cam.fromY + (cam.targetY - cam.fromY) * e;
    cam.zoom = cam.fromZoom + (cam.targetZoom - cam.fromZoom) * e;
  }
}

/* ============================ פתיחה ============================ */
function toast(msg){
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 3200);
}
document.getElementById("startBtn").addEventListener("click", () => {
  document.getElementById("intro").classList.add("hide");
  flyTo(myPos.x, myPos.y, 55, 10);
  setTimeout(() => {
    flyTo(myPos.x * 0.999, myPos.y * 0.999, zoomMin() * 6, 4200);
    toast("התרחק… כל נקודה היא אדם. לחץ על נקודת זהב כדי לפגוש דמות אמיתית");
  }, 400);
});

function loop(now){
  animStep(now);
  render(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
