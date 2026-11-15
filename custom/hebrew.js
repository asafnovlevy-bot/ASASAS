// SeedMaster Hebrew interface layer. The upstream world-generation engine remains unchanged.
const translations = new Map(Object.entries({
  "Edition":"מהדורה","Java":"Java","Bedrock":"Bedrock","Minecraft version":"גרסת Minecraft",
  "Measure from":"מדידה מנקודת","World origin (0, 0)":"מרכז העולם (0, 0)",
  "Estimated world spawn":"נקודת הופעה משוערת","Exact world spawn":"נקודת הופעה מדויקת",
  "Origin is around 50x faster to search.":"חיפוש ממרכז העולם מהיר בערך פי 50.",
  "Presets":"חיפושים מוכנים","Structures":"מבנים","Biomes":"ביומות",
  "Every criterion you tick must be satisfied inside the radius.":"כל התנאים שתבחר חייבים להתקיים בתוך טווח המרחק.",
  "Sampled on a grid around the target. Slower than structure searches.":"נבדק ברשת נקודות סביב היעד. איטי יותר מחיפוש מבנים.",
  "Selected (":"נבחרו (","Leave a dropdown on \"Any\" to not care about that detail.":"השארת אפשרות על «הכול» מתעלמת מהפרט הזה.",
  "Proximity rules":"כללי קרבה","Advanced":"הגדרות מתקדמות","Start seed":"סיד התחלתי",
  "Stop after":"לעצור אחרי","matches":"תוצאות מתאימות","Worker threads":"תהליכי חיפוש",
  "0 = auto (one per CPU core)":"0 = אוטומטי (אחד לכל ליבת מעבד)",
  "Double-check against the exact spawn":"בדיקה חוזרת לפי נקודת ההופעה המדויקת",
  "Check one seed":"בדיקת סיד יחיד","paste a seed":"הדבק סיד",
  "Runs your ticked criteria against that seed and maps what it finds.":"בודק את התנאים שבחרת בסיד הזה ומציג את הממצאים במפה.",
  "Search seeds":"חיפוש סידים","Pause":"השהיה","Stop":"עצירה","Clear results":"ניקוי תוצאות",
  "seeds scanned":"סידים שנבדקו","threads":"תהליכי חיפוש","Saved seeds":"סידים שמורים",
  "Kept in this browser only. A share link carries the seed inside it and stops working after a week.":"נשמרים בדפדפן הזה בלבד. קישור שיתוף מכיל את הסיד ופג אחרי שבוע.",
  "Results":"תוצאות","No results yet. Pick some structures and hit search.":"עדיין אין תוצאות. בחר מבנים או ביומות ולחץ על חיפוש.",
  "Closest first - sorted by the furthest structure in each seed.":"הקרובים ביותר תחילה, לפי המבנה הרחוק ביותר בכל סיד.",
  "Accuracy & limitations":"דיוק ומגבלות","Save current":"שמירת החיפוש","Name this search":"תן שם לחיפוש",
  "Check":"בדיקה","random":"אקראי","Any":"הכול","Add proximity rule":"הוספת כלל קרבה",
  "Structure placement is recomputed from Minecraft's own deterministic world-generation math. Nothing is looked up in a database, and nothing you type leaves your browser.":"מיקום המבנים מחושב מחדש לפי המתמטיקה הדטרמיניסטית של יצירת העולם במיינקראפט. אין חיפוש במסד נתונים והמידע שאתה מזין נשאר בדפדפן.",
  "Estimated world spawn can differ from the real in-game spawn by a few dozen blocks because the game's final spawn search depends on block-level terrain. Use exact world spawn for accuracy at a large speed cost.":"נקודת ההופעה המשוערת עשויה לסטות בכמה עשרות בלוקים מהנקודה במשחק. לדיוק גבוה יותר בחר נקודת הופעה מדויקת, במחיר של חיפוש איטי בהרבה.",
  "Search":"חיפוש","Village":"כפר","Ruined portal":"שער הרוס","Ancient city":"עיר עתיקה",
  "Stronghold":"מעוז","Mineshaft":"מכרה נטוש","Trial chamber":"חדר ניסוי",
  "Woodland mansion":"אחוזת יער","Pillager outpost":"מוצב שודדים","Ocean monument":"אנדרטת אוקיינוס",
  "Nether fortress":"מבצר נדר","Bastion remnant":"שרידי מעוז","Desert pyramid":"פירמידת מדבר",
  "Jungle temple":"מקדש ג'ונגל","Witch hut":"בקתת מכשפה","Igloo":"איגלו",
  "Cherry grove":"חורשת דובדבנים","Mushroom fields":"שדות פטריות","Deep dark":"מעמקים אפלים",
  "Lush caves":"מערות שופעות","Dripstone caves":"מערות נטיפים","Badlands":"אדמת ח badlands",
  "Spawn":"נקודת הופעה","Distance":"מרחק","Seed":"סיד","Copy":"העתקה"
}));
const attributes = ["placeholder","aria-label","title"];
function translate(value) {
  const key = value.trim();
  if (translations.has(key)) return value.replace(key, translations.get(key));
  return value;
}
function walk(root) {
  if (root.nodeType === Node.TEXT_NODE) {
    const next = translate(root.nodeValue || "");
    if (next !== root.nodeValue) root.nodeValue = next;
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root !== document) return;
  if (root instanceof Element) {
    for (const attr of attributes) {
      const value = root.getAttribute(attr);
      if (value) root.setAttribute(attr, translate(value));
    }
  }
  for (const child of root.childNodes) walk(child);
}
document.documentElement.lang = "he";
document.documentElement.dir = "rtl";
document.title = "SeedMaster | מנוע חיפוש סידים למיינקראפט";
walk(document);
new MutationObserver(records => {
  for (const record of records) {
    if (record.type === "childList") record.addedNodes.forEach(walk);
    else if (record.type === "characterData") walk(record.target);
  }
}).observe(document.documentElement, {subtree:true, childList:true, characterData:true});
