/* Full-Site Bilingual Engine (English <-> العربية) + Zero-Hiccup Speculative Prefetch & SW Loader.
   - Instant in-place EN <-> AR toggle across Hub + all 14 games + all shared modals with ZERO page reload.
   - Remembers original English strings in WeakMaps so toggling back restores exact original text cleanly.
   - Supports compound strings ("A · B", multi-sentence notices) and dynamic game-state patterns.
   - Pre-warms internal pages on hover/touchstart for instant navigation. */
(function(){
  const KEY = "agn:lang";
  const listeners = [];
  const origText = new WeakMap(), put = new WeakMap();   // the English a piece of text started as, and what we last wrote there
  const origAttr = new WeakMap();
  const ATTRS = ["placeholder", "title", "aria-label"];

  function readLang(){
    try{
      const v = localStorage.getItem(KEY) || localStorage.getItem("howtoLang");
      if(ok(v)) return v;
    }catch(e){}
    return ok(window.__AGN_LANG__) ? window.__AGN_LANG__ : "en";   // the page's first script works out a visitor's language when they never picked one
  }
  const LANGS = {en:["English", "EN"], ar:["العربية", "ع"], zh:["中文", "中"]};
  function ok(v){ return v === "en" || v === "ar" || v === "zh"; }
  let lang = readLang();

  /* Chinese lives in its own file, fetched only by people who use it. */
  let zhRules = null, zhMemo = new Map(), zhWait = null;
  function needZh(){
    if(window.AGN_ZH) return Promise.resolve();
    return zhWait = zhWait || new Promise(done => {
      const s = document.createElement("script"); s.src = "/i18n-zh.js?v=" + (window.__AGN_VER__ || "");
      s.onload = done; s.onerror = () => { zhWait = null; s.remove(); done(); }; document.head.appendChild(s);
    });
  }
  function zhRule([from, to]){
    const re = new RegExp("^" + from.replace(/[.*+?^${}()|[\]\\#]/g, "\\$&").replace(/\\\(s\\\)/g, "s?").replace(/\\\{\\#\\\}/g, "(\\d+)").replace(/\\\{A\\\}/g, "([A-Z0-9]+)").replace(/\\\{\\\}/g, "(.+?)") + "$");
    return [re, to];
  }
  function lookupZh(core){
    const Z = window.AGN_ZH; if(!Z) return null;
    const norm = core.replace(/’/g, "'"), own = k => Object.prototype.hasOwnProperty.call(Z.d, k) ? Z.d[k] : null;
    const hit = own(core) ?? own(norm); if(hit !== null) return hit;
    if(zhMemo.has(norm)) return zhMemo.get(norm);
    let out = null;
    if(norm.length < 260 && /[A-Za-z]/.test(norm)){
      zhRules = zhRules || Z.r.map(zhRule);
      for(const [re, to] of zhRules){ const m = norm.match(re); if(m){ out = to.replace(/\{(\d)([tL]?)\}/g, (_, i, t) => t === "L" ? m[i].split(", ").map(x => lookupZh(x) ?? x).join("、") : t || m[i] === "You" || m[i] === "you" ? lookupZh(m[i]) ?? m[i] : m[i]); break; } }
    }
    if(zhMemo.size > 3000) zhMemo.clear();
    zhMemo.set(norm, out); return out;
  }

  /* ---------- Complete English -> Arabic UI Dictionary (Hub + All 14 Games + Shared Modals) ---------- */
  const AR = {
    "Shibuya Nights": "ليالي شيبويا",
    "Walled Town": "البلدة المسوّرة",
    "Moon Shrine": "معبد القمر",
    "Mech Hangar": "حظيرة الروبوتات",
    "Pirate Cove": "خليج القراصنة",
    "Neon crossing and a train bridge": "تقاطع نيون وجسر قطار",
    "Something looks over the wall": "شيء ما يطل من فوق السور",
    "Torii gates and wisteria": "بوابات توري وأزهار الوستارية",
    "Fight at a giant robot's feet": "قتال عند قدمي روبوت عملاق",
    "A beach, a deck and a stone fort": "شاطئ وسطح سفينة وحصن حجري",
    "All maps": "كل الخرائط",
    "A new one each match": "خريطة جديدة كل مباراة",
    /* === Brand, Nav & Hub === */
    "Anime Game Night": "ليلة ألعاب الأنمي",
    "Anime Game Night · Neon Tokyo Arcade": "ليلة ألعاب الأنمي · أركيد طوكيو النيون",
    "Neon Tokyo Arcade": "أركيد طوكيو النيون",
    "Avatar": "الأفاتار",
    "Your avatar": "صورتك الشخصية",
    "14 Multiplayer Games · Zero Downloads": "14 لعبة جماعية · بدون تحميل",
    "Play together.": "العبوا معاً.",
    "Chaos included.": "والفوضى علينا.",
    "Jump into a room with friends on Discord or mobile—anime OP & music quizzes, card tables, live sketching, bluffing, and social deduction.": "ادخل غرفة مع أصدقائك على ديسكورد أو الجوال — اختبارات أغاني الأنمي والموسيقى، طاولات الورق، الرسم المباشر، الخداع، والأدوار السرية.",
    "Enter room code...": "أدخل رمز الغرفة...",
    "Room code": "رمز الغرفة",
    "Code": "الرمز",
    "Join": "انضمام",
    "Join room": "انضمام للغرفة",
    "Join a room": "انضم لغرفة",
    "Join a game": "انضم للعبة",
    "Join game": "انضم للعبة",
    "Join this game": "انضم لهذه اللعبة",
    "Join this table": "انضم لهذه الطاولة",
    "Join the table": "انضم للطاولة",
    "Pick a game, share the code, and play with friends on any phone or computer.": "اختر لعبة، شارك الرمز، والعب مع أصدقائك على أي هاتف أو كمبيوتر.",
    "Surprise us": "فاجئنا!",
    "Pick a game, share the code, play on any phone.": "اختر لعبة، شارك الرمز، والعب من أي هاتف.",
    "White paper": "ورق أبيض", "Black ink and one red": "حبر أسود ولون أحمر واحد",
    "Black paper": "ورق أسود", "Easier on the eyes at night": "أريح للعين ليلاً",
    "Blue ink": "حبر أزرق", "White paper with a pen blue": "ورق أبيض بأزرق القلم",
    "Flash": "وميض", "Black paper with bright yellow": "ورق أسود مع أصفر ساطع",
    "Choose your game": "اختر لعبتك",
    "All": "الكل",
    "All games": "كل الألعاب",
    "Card & Bluff": "ورق وخداع",
    "Draw & Laugh": "رسم وضحك",
    "Social & Deduction": "اجتماعية واستنتاج",
    "Quiz & Rank": "تحديات وتصنيف",
    "Play →": "العب ←",
    "Play": "العب",
    "← Games": "← الألعاب",
    "Language": "اللغة",
    "Move the buttons": "تحريك الأزرار",
    "Music quiz · 30-second previews": "اختبار موسيقى · مقاطع 30 ثانية",
    "4 choices (keys 1–4 work too).": "4 خيارات (أزرار 1–4 تعمل أيضاً).",
    "← Arcade": "← الألعاب",
    "Back to all games": "العودة لكل الألعاب",
    "Back": "رجوع",
    "Back to the lobby": "العودة للردهة",
    "Lobby": "الردهة",

    /* === All 14 Game Names, Tags, Meta & Descriptions === */
    "Guess the OP": "خمّن الشارة والأغنية",
    "Guess the OP & Songs": "خمّن شارات الأنمي والأغاني",
    "Music Quiz": "اختبار موسيقى",
    "Anime OPs & Normal Songs": "شارات أنمي وأغاني عادية",
    "Tell the AI DJ any theme and it finds fresh songs on YouTube, or play anime openings, pop, hip-hop, K-pop, rock and Bollywood.": "قل لـ AI DJ أي موضوع وسيجد أغاني جديدة على يوتيوب، أو العب بشارات الأنمي والبوب والهيب هوب والكيبوب والروك وبوليوود.",
    "Blast live 30-second previews of iconic Anime Openings—or switch to Global Pop, Hip-Hop, K-Pop, Rock, Bollywood, or any Custom Artist!": "استمع لمقاطع حقيقية مدتها 30 ثانية لأشهر شارات الأنمي — أو بدّل إلى البوب العالمي، الراب، الكيبوب، الروك، بوليوود، أو أي فنان تريده!",
    "Blast real 30-second previews of iconic Anime Openings—or switch to Global Pop, Hip-Hop, K-Pop, Rock, Bollywood, or any Custom Artist!": "استمع لمقاطع حقيقية مدتها 30 ثانية لأشهر شارات الأنمي — أو بدّل إلى البوب العالمي، الراب، الكيبوب، الروك، بوليوود، أو أي فنان تريده!",
    "Last Card": "أونو",
    "UNO": "أونو",
    "UNO!": "أونو!",
    "Card Table": "طاولة ورق",
    "Fast Uno · Speed mode": "أونو سريع · وضع السرعة",
    "Stack +2s · Speed mode": "تكديس +2 · وضع السرعة",
    "Match the colour or symbol and empty your hand first. Stack +2s and catch anyone who forgets their last card.": "طابق اللون أو الرمز وتخلّص من أوراقك أولاً. كدّس بطاقات +2 واصطد من ينسى إعلان ورقته الأخيرة.",
    "Match the colour or symbol and empty your hand first. Stack +2s and catch anyone who forgets to call UNO on their last card.": "طابق اللون أو الرمز وتخلّص من أوراقك أولاً. كدّس بطاقات +2 واصطد من ينسى قول أونو على ورقته الأخيرة.",
    "Go Fish": "اصطد سمكة (Go Fish)",
    "Circle Royale": "Circle Royale",
    "Action": "أكشن",
    "Battle Royale": "باتل رويال",
    "Bots fill the arena · Flags & avatars": "البوتات تملأ الساحة · أعلام وصور",
    "Drop in as a round badge with your anime avatar or any country's flag. Loot weapons, stay inside the shrinking zone, and be the last circle standing.": "ادخل كدائرة بصورتك الأنمي أو علم أي بلد. اجمع الأسلحة، ابقَ داخل المنطقة التي تضيق، وكن آخر دائرة صامدة.",
    "Your circle": "دائرتك",
    /* Last Fuse */
    "How good the bots are": "مستوى البوتات",
    "Bots are off, so you need at least two players.": "البوتات متوقفة، لذا تحتاج إلى لاعبين اثنين على الأقل.",
    "Bots are off, so each team needs at least one player.": "البوتات متوقفة، لذا يحتاج كل فريق إلى لاعب واحد على الأقل.",
    "Everyone on the other team left": "غادر كل لاعبي الفريق الآخر",
    "Everyone else left": "غادر الجميع",
    "Join the match": "انضم إلى المباراة",
    "On": "تشغيل",
    "Your fighter": "مقاتلك",
    "Someone new each match": "مقاتل جديد في كل مباراة",
    "Surprise me": "فاجئني",
    "Storm fighter": "مقاتل العاصفة",
    "Calm chemist": "كيميائية هادئة",
    "Thief of the night": "لصة الليل",
    "Quiet swordsman": "سيّاف صامت",
    "Kind student": "طالب لطيف",
    "Sleepy mage": "ساحرة نعسانة",
    "Trooper": "جندي",
    "Classic soldier": "الجندي المعتاد",
    "How you like to play": "كيف تحب أن تلعب",
    "Relaxed": "مريح",
    "Steadier gun, a bit more health, and aim help on phones and controllers.": "سلاح أثبت وصحة أكثر قليلاً ومساعدة في التصويب على الهاتف ويد التحكم.",
    "Full recoil. Stop moving before you shoot.": "ارتداد كامل. توقف عن الحركة قبل أن تطلق.",
    "3D sound for headphones": "صوت ثلاثي الأبعاد لسماعات الرأس",
    "A 3D shooter for you and up to 13 friends. Five ways to play, nine maps, and bots fill the empty spots.": "لعبة تصويب ثلاثية الأبعاد لك ولما يصل إلى 13 صديقاً. خمس طرق للعب وتسع خرائط، والبوتات تملأ الأماكن الفارغة.",
    "Reset all": "إعادة الكل",
    "Peek left": "ميل لليسار",
    "Peek right": "ميل لليمين",
    "Peek": "ميل",
    "Mini map": "الخريطة الصغيرة",
    "Second fire button": "زر الإطلاق الثاني",
    "Drag anything to move it": "اسحب أي شيء لتحريكه",
    "Press again to reset": "اضغط مرة أخرى لإعادة الضبط",
    "Press again to end": "اضغط مرة أخرى للإنهاء",
    "Click to keep playing": "انقر لمتابعة اللعب",
    "Picture": "الصورة",
    "Leave this match?": "مغادرة هذه المباراة؟",
    "A bot plays for you while you're gone. To come back, open the room again with this code:": "يلعب بوت مكانك أثناء غيابك. للعودة، افتح الغرفة مجدداً بهذا الرمز:",
    "Stay": "البقاء",
    "Leave the match": "مغادرة المباراة",
    "End the match for everyone": "إنهاء المباراة للجميع",
    "Quick settings": "إعدادات سريعة",
    "Place, size and visibility of each button": "مكان كل زر وحجمه ووضوحه",
    "Peek buttons": "أزرار الميل",
    "Looking around": "النظر",
    "Where it is": "مكانها",
    "Follows your thumb": "تتبع إبهامك",
    "How far it moves": "مدى حركتها",
    "Help": "مساعدة",
    "Peek keys": "أزرار الميل",
    "Click one, then press the new key.": "انقر على أحدها ثم اضغط الزر الجديد.",
    "To peek, click the left or right stick while you aim.": "للميل، اضغط العصا اليسرى أو اليمنى أثناء التصويب.",
    "Changes are saved as you make them": "تُحفظ التغييرات تلقائياً",
    "Reset this page": "إعادة ضبط هذه الصفحة",
    "Smaller": "أصغر",
    "Bigger": "أكبر",
    "A 3D shooter for you and up to nine friends. Five ways to play, nine maps, and bots fill the empty spots.": "لعبة تصويب ثلاثية الأبعاد لك ولما يصل إلى تسعة أصدقاء. خمس طرق للعب وتسع خرائط، والبوتات تملأ الأماكن الفارغة.",
    "Sides": "الفرق",
    "Two teams": "فريقان",
    "Everyone for themselves": "كل لاعب لنفسه",
    "One team plants it, the other stops them. No coming back until the next round.": "فريق يزرعها والآخر يمنعه. من يخرج لا يعود حتى الجولة التالية.",
    "Deathmatch": "قتال مفتوح",
    "Choose any gun. Get knocked out and you're back in 3 seconds.": "اختر أي سلاح. إن خرجت تعود بعد 3 ثوانٍ.",
    "Snipers only": "قنّاصات فقط",
    "Scopes and pistols, long views. You keep coming back.": "مناظير ومسدسات ومسافات طويلة. تعود بعد كل مرة.",
    "Shotguns only": "بنادق خرطوش فقط",
    "Two shotguns and tight corners. You keep coming back.": "بندقيتا خرطوش وزوايا ضيقة. تعود بعد كل مرة.",
    "Gun race": "سباق الأسلحة",
    "Every kill gives you the next gun. The first to finish with the knife wins.": "كل قتل يمنحك السلاح التالي. أول من ينهي بالسكين يفوز.",
    "Two kills each": "قتلتان لكل سلاح",
    "guns": "أسلحة",
    "kills": "قتلة",
    "kill": "قتلة",
    "hits": "إصابات",
    "hit": "إصابة",
    "You win": "فزت",
    "wins": "يفوز",
    "Guns done": "أسلحة منجزة",
    "Protected": "محمي",
    "Space": "المسافة",
    "Quick knife": "طعنة سريعة",
    "Point at a spot": "الإشارة إلى مكان",
    "Look at your gun": "تفحّص السلاح",
    "Left click": "النقر الأيسر",
    "Right click": "النقر الأيمن",
    "Middle click": "النقر الأوسط",
    "You come back after every death. Choose any gun.": "تعود بعد كل موت. اختر أي سلاح.",
    "Snipers and pistols only. You come back after every death.": "قنّاصات ومسدسات فقط. تعود بعد كل موت.",
    "Shotguns only. You come back after every death.": "بنادق خرطوش فقط. تعود بعد كل موت.",
    "Every kill gives you the next gun. Finish with the knife.": "كل قتل يمنحك السلاح التالي. أنهِ بالسكين.",
    "Finished the gun race": "أنهى سباق الأسلحة",
    "Last one alive": "آخر من بقي",
    "Reached the goal": "بلغ الهدف",
    "Won alone against": "فاز وحده ضد",
    "Ace": "إبادة كاملة",
    "Double kill": "قتل مزدوج",
    "Triple kill": "قتل ثلاثي",
    "Four kills": "أربع قتلات",
    "in a row": "على التوالي",
    "Knocked out": "خرجت",
    "The bomb got you": "أصابتك القنبلة",
    "You knocked yourself out": "أخرجت نفسك",
    "Knocked out by": "أخرجك",
    "Damage you took": "الضرر الذي تلقيته",
    "Damage you did": "الضرر الذي سببته",
    "Their health": "صحته",
    "Gun": "السلاح",
    "Snipers and heavy": "قنّاصات وأسلحة ثقيلة",
    "Heavy": "ثقيل",
    "Shotguns": "بنادق خرطوش",
    "Snipers": "قنّاصات",
    "Takes some of the damage from body hits.": "تخفف جزءاً من ضرر إصابات الجسم.",
    "Takes some of the damage from body hits and headshots.": "تخفف جزءاً من ضرر إصابات الجسم والرأس.",
    "Defuse the bomb in 4.5 seconds instead of 7.5.": "فكك القنبلة في 4.5 ثوانٍ بدلاً من 7.5.",
    "Bounces, then blows up. Bank it round a corner.": "ترتد ثم تنفجر. ارمها خلف الزاوية.",
    "A thick cloud nobody can see through for 15 seconds.": "سحابة كثيفة لا يرى أحد من خلالها لمدة 15 ثانية.",
    "You'll have it when you come back": "ستحصل عليه عند عودتك",
    "In the gun race, every kill gives you the next gun": "في سباق الأسلحة، كل قتل يمنحك السلاح التالي",
    "Silenced": "كاتم صوت",
    "Steadiness": "الثبات",
    "Bullets": "الرصاص",
    "Shots to the body": "طلقات للجسم",
    "Shots to the head": "طلقات للرأس",
    "The line is the gun you have now": "الخط يمثل سلاحك الحالي",
    "Your phone took those touches. Turn off the three-finger screenshot in its settings": "أوقف هاتفك هذه اللمسات. عطّل لقطة الشاشة بثلاثة أصابع من إعداداته",
    "Choose your guns": "اختر أسلحتك",
    "Next round, even if you lose": "الجولة التالية حتى لو خسرت",
    "Press a number for the column, then one for the gun": "اضغط رقماً للعمود ثم رقماً للسلاح",
    "Now press the number of the gun": "الآن اضغط رقم السلاح",
    "Planted": "زُرعت",
    "Last one": "الأخير",
    "No bullets left": "نفد الرصاص",
    "Back in": "تعود خلال",
    "Coming back…": "جارٍ العودة…",
    "Enemy": "عدو",
    "Crouch key": "زر الانحناء",
    "Aim key": "زر التصويب",
    "Show messages about the bomb": "إظهار رسائل عن القنبلة",
    "Planting, defusing and the bomb itself are heard, not announced. Listen for where they come from.": "الزرع والتفكيك والقنبلة نفسها تُسمع ولا يُعلن عنها. أنصت لتعرف مصدرها.",
    "Frost Peak": "قمة الصقيع",
    "Long, clear lines across the snow": "خطوط رؤية طويلة وواضحة عبر الثلج",
    "Night Bathhouse": "حمّام الليل",
    "Small rooms around steaming pools": "غرف صغيرة حول أحواض يتصاعد منها البخار",
    "Last Fuse": "Last Fuse",
    "3D Shooter": "تصويب ثلاثي الأبعاد",
    "Bots fill the teams": "البوتات تكمل الفرق",
    "A 3D shooter with five ways to play: bomb, deathmatch, snipers only, shotguns only and a gun race. Nine maps, and bots fill the empty spots.": "لعبة تصويب ثلاثية الأبعاد بخمس طرق للعب: القنبلة، وقتال مفتوح، وقنّاصات فقط، وبنادق خرطوش فقط، وسباق أسلحة. تسع خرائط، والبوتات تملأ الأماكن الفارغة.",
    "A 3D shooter with two teams. One plants the bomb, the other defuses it. Pick your gun, learn the map, and let bots fill the empty spots.": "لعبة تصويب ثلاثية الأبعاد بفريقين. فريق يزرع القنبلة والآخر يفككها. اختر سلاحك وتعلّم الخريطة، والبوتات تملأ الأماكن الفارغة.",
    "One team plants the bomb, the other stops them. Bots fill the empty spots.": "فريق يزرع القنبلة والآخر يمنعه. البوتات تملأ الأماكن الفارغة.",
    "One team plants the bomb, the other stops them. Teams swap sides at half-time.": "فريق يزرع القنبلة والآخر يمنعه. يتبدل الفريقان في منتصف المباراة.",
    "You're invited to room": "أنت مدعو إلى الغرفة",
    "Enter the room code.": "اكتب رمز الغرفة.",
    "Create a room": "أنشئ غرفة",
    "Join the room": "انضم إلى الغرفة",
    "I have a room code": "لدي رمز غرفة",
    "Create a new room instead": "أنشئ غرفة جديدة بدلاً من ذلك",
    "Orange": "البرتقالي",
    "bots": "بوتات",
    "bot": "بوت",
    "Join this team": "انضم لهذا الفريق",
    "Start the match": "ابدأ المباراة",
    "Waiting for the host to start the match.": "بانتظار المضيف ليبدأ المباراة.",
    "Waiting for the host.": "بانتظار المضيف.",
    "Match settings": "إعدادات المباراة",
    "Map": "الخريطة",
    "Old Town": "البلدة القديمة",
    "Dockyard": "الميناء",
    "Both": "كلتاهما",
    "Sunny streets and arches": "شوارع مشمسة وأقواس",
    "Containers and a warehouse": "حاويات ومستودع",
    "Take turns": "بالتناوب",
    "Players per team": "اللاعبون في كل فريق",
    "Easy": "سهل",
    "Hard": "صعب",
    "Length": "المدة",
    "Short": "قصيرة",
    "Long": "طويلة",
    "First to 3": "أول من يصل إلى 3",
    "First to 5": "أول من يصل إلى 5",
    "First to 7": "أول من يصل إلى 7",
    "First to": "أول من يصل إلى",
    "Rifle": "بندقية",
    "SMG": "رشاش خفيف",
    "Shotgun": "بندقية صيد",
    "Sniper": "قناص",
    "Pistol": "مسدس",
    "Knife": "سكين",
    "Move the touch buttons": "تحريك أزرار اللمس",
    "It's a draw": "تعادل",
    "Orange wins": "فاز البرتقالي",
    "Blue wins": "فاز الأزرق",
    "Orange wins the match": "البرتقالي يفوز بالمباراة",
    "Blue wins the match": "الأزرق يفوز بالمباراة",
    "Orange wins the round": "البرتقالي يفوز بالجولة",
    "Blue wins the round": "الأزرق يفوز بالجولة",
    "Best player:": "أفضل لاعب:",
    "Player": "اللاعب",
    "Kills": "القتلات",
    "Deaths": "الوفيات",
    "Assists": "المساعدات",
    "Attack": "هجوم",
    "Defend": "دفاع",
    "Attacking": "يهاجم",
    "Defending": "يدافع",
    "Watching": "تشاهد",
    "Plant the bomb at A or B": "ازرع القنبلة في A أو B",
    "Don't let them plant the bomb": "لا تدعهم يزرعون القنبلة",
    "Round": "الجولة",
    "Bomb planted at": "زُرعت القنبلة في",
    "Guard it until it blows": "احمها حتى تنفجر",
    "Get there and defuse it": "اذهب وفككها",
    "You have the bomb": "القنبلة معك",
    "Plant it at A or B": "ازرعها في A أو B",
    "dropped the bomb": "أسقط القنبلة",
    "has the bomb": "يحمل القنبلة",
    "is defusing": "يفكك القنبلة",
    "Everyone on the other team is out": "خرج كل لاعبي الفريق الآخر",
    "The bomb was defused": "تم تفكيك القنبلة",
    "The bomb went off": "انفجرت القنبلة",
    "Time ran out": "انتهى الوقت",
    "Half-time: teams swap sides": "منتصف المباراة: يتبدل الفريقان",
    "Dropped bomb": "قنبلة ساقطة",
    "Hold": "اضغط مطولاً على",
    "to plant the bomb": "لزرع القنبلة",
    "to defuse the bomb": "لتفكيك القنبلة",
    "Plant": "زرع",
    "Defuse": "تفكيك",
    "Damage": "الضرر",
    "Range": "المدى",
    "Building the map…": "جارٍ بناء الخريطة…",
    "Getting the match": "جارٍ تحميل المباراة",
    "Sorry": "عذراً",
    "This browser can't show 3D (WebGL 2). Update it, or try Chrome.": "هذا المتصفح لا يعرض ثلاثي الأبعاد (WebGL 2). حدّثه أو جرّب Chrome.",
    "The graphics stopped. Reload the page to come back.": "توقفت الرسوميات. أعد تحميل الصفحة للعودة.",
    "The 3D view couldn't start on this device.": "تعذر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز.",
    "Take over a bot": "خذ مكان بوت",
    "You're in when the next round starts": "تدخل عند بدء الجولة التالية",
    "Menu": "القائمة",
    "Grenade": "قنبلة",
    "Smoke": "دخان",
    "Drag any button": "اسحب أي زر",
    "Reset": "إعادة",
    "Fire": "إطلاق",
    "Aim": "تصويب",
    "Jump": "قفز",
    "Crouch": "انحناء",
    "Reload": "تعبئة",
    "Swap": "تبديل",
    "Paused": "متوقف",
    "The match keeps going while this is open.": "المباراة مستمرة أثناء فتح هذه القائمة.",
    "Keep playing": "تابع اللعب",
    "End match": "إنهاء المباراة",
    "Tap again to end": "اضغط مرة أخرى للإنهاء",
    "Turning speed": "سرعة الدوران",
    "Mouse speed": "سرعة الفأرة",
    "Fire by itself when aimed at an enemy": "إطلاق تلقائي عند التصويب على خصم",
    "Aim help": "مساعدة التصويب",
    "Aim button": "زر التصويب",
    "Aim by tilting your phone, or a controller with a motion sensor.": "صوّب بإمالة هاتفك، أو بذراع تحكم فيها مستشعر حركة.",
    "Always": "دائمًا",
    "Back to normal": "إعادة الوضع الأصلي",
    "Buttons": "الأزرار",
    "Choose another controller": "اختيار ذراع أخرى",
    "Circle": "دائرة",
    "Connect a controller and press any button on it.": "وصّل ذراع تحكم واضغط أي زر فيها.",
    "Connect the motion sensor": "توصيل مستشعر الحركة",
    "Connected": "متصلة",
    "Controller": "ذراع التحكم",
    "Controller connected": "ذراع التحكم متصلة",
    "Controller motion sensor": "مستشعر الحركة في الذراع",
    "Cross": "صليب",
    "Crosshair": "علامة التصويب",
    "Crosshair and controls": "علامة التصويب والتحكم",
    "Crouch button": "زر الانحناء",
    "Dark outline": "إطار داكن",
    "Dot": "نقطة",
    "Dot in the middle": "نقطة في المنتصف",
    "Draw your own crosshair, set your speeds and buttons, connect a controller, or aim by tilting. Everyone has the same field of view.": "صمّم علامة التصويب، واضبط السرعات والأزرار، ووصّل ذراع تحكم، أو صوّب بإمالة الجهاز. مجال الرؤية واحد للجميع.",
    "Everyone has the same field of view, so nobody sees more than anyone else.": "مجال الرؤية واحد للجميع، فلا أحد يرى أكثر من غيره.",
    "Gap": "المسافة",
    "Gyro": "الجايرو",
    "Gyro speed": "سرعة الجايرو",
    "Gyro speed while aiming": "سرعة الجايرو أثناء التصويب",
    "How visible the buttons are": "وضوح الأزرار",
    "Invert left and right": "عكس اليمين واليسار",
    "Mouse and keys": "الفأرة ولوحة المفاتيح",
    "Mouse speed in the scope": "سرعة الفأرة في المنظار",
    "Mouse speed while aiming": "سرعة الفأرة أثناء التصويب",
    "Move": "الحركة",
    "Move stick": "عصا الحركة",
    "Open settings": "فتح الإعدادات",
    "Opens up when you move or fire": "تتسع عند الحركة أو الإطلاق",
    "Put the buttons back to normal": "إعادة الأزرار إلى الوضع الأصلي",
    "Reload, or use": "إعادة التلقيم أو الاستخدام",
    "Second fire button on the left": "زر إطلاق ثانٍ على اليسار",
    "Shape": "الشكل",
    "Sound and picture": "الصوت والصورة",
    "Stays in place": "ثابتة في مكانها",
    "Stick dead zone": "المنطقة الميتة للعصا",
    "Line length": "طول الخط",
    "Thickness": "السماكة",
    "Left stick press": "ضغط العصا اليسرى",
    "Right stick press": "ضغط العصا اليمنى",
    "D-pad up": "السهم العلوي",
    "D-pad down": "السهم السفلي",
    "D-pad left": "السهم الأيسر",
    "D-pad right": "السهم الأيمن",
    "Swap weapon": "تبديل السلاح",
    "T shape": "شكل T",
    "Tap": "ضغطة",
    "That controller couldn't be opened.": "تعذّر فتح ذراع التحكم هذه.",
    "Tilt to move the dot": "أمِل الجهاز لتحريك النقطة",
    "To use a controller's motion sensor, open the game in Chrome or Edge on a computer.": "لاستخدام مستشعر الحركة في الذراع، افتح اللعبة في Chrome أو Edge على كمبيوتر.",
    "Touch": "اللمس",
    "Turning speed in the scope": "سرعة الدوران في المنظار",
    "Turning speed while aiming": "سرعة الدوران أثناء التصويب",
    "Under your thumb": "تحت إبهامك",
    "Up and down speed": "سرعة الأعلى والأسفل",
    "Vibration": "الاهتزاز",
    "Visibility": "الوضوح",
    "Ping": "البنغ",
    "Server": "الخادم",
    "Main server": "الخادم الرئيسي",
    "Your ping": "سرعة اتصالك",
    "Slowest": "الأبطأ",
    "Best for everyone": "الأفضل للجميع",
    "Checking…": "جارٍ الفحص…",
    "Waking up, about a minute…": "يستيقظ، نحو دقيقة…",
    "Not answering": "لا يستجيب",
    "That server is still waking up. Try again in a minute, or pick another one.": "هذا الخادم ما زال يستيقظ. حاول بعد دقيقة أو اختر خادمًا آخر.",
    "The server you picked didn't answer, so this match runs on the main one.": "لم يستجب الخادم الذي اخترته، لذلك تعمل هذه المباراة على الخادم الرئيسي.",
    "The connection to the match was lost. Start a new one from the lobby.": "انقطع الاتصال بالمباراة. ابدأ مباراة جديدة من الردهة.",
    "The match stopped. Start a new one from the lobby.": "توقفت المباراة. ابدأ مباراة جديدة من الردهة.",
    "Show ping": "إظهار البنغ",
    "Ping: shown": "البنغ: ظاهر",
    "Ping: hidden": "البنغ: مخفي",
    "Your phone wants your OK before it shares its motion sensor.": "يحتاج هاتفك إلى موافقتك قبل استخدام مستشعر الحركة.",
    "Motion was refused. Close this tab, open the game again, and choose Allow when it asks.": "تم رفض مستشعر الحركة. أغلق هذه الصفحة وافتح اللعبة من جديد واختر «سماح» عند السؤال.",
    "Brave turns motion sensors off on Android. Open the game in Chrome, or use our Android app.": "متصفح Brave يوقف مستشعرات الحركة على أندرويد. افتح اللعبة في Chrome أو استخدم تطبيقنا لأندرويد.",
    "This browser is blocking the motion sensor. Allow motion sensors in its site settings, open the game in Chrome, or use our Android app.": "هذا المتصفح يمنع مستشعر الحركة. اسمح به في إعدادات الموقع، أو افتح اللعبة في Chrome، أو استخدم تطبيقنا لأندرويد.",
    "No gyro found. Some phones don't have one, and a page can't aim by tilting without it.": "لم نجد جايرو. بعض الهواتف لا تحتوي عليه، ولا يمكن التصويب بالإمالة من دونه.",
    "Starting the motion sensor…": "جارٍ تشغيل مستشعر الحركة…",
    "Turn on the motion sensor": "تشغيل مستشعر الحركة",
    "Open in Chrome": "فتح في Chrome",
    "Get the Android app": "تنزيل تطبيق أندرويد",
    "Server test": "اختبار الخوادم",
    "Back to the games": "العودة إلى الألعاب",
    "Find the server location that suits the whole group. Everyone opens this page once, on the connection they play with, and presses Start. Lower numbers are better.": "اعثر على موقع الخادم الأنسب للمجموعة كلها. يفتح كل لاعب هذه الصفحة مرة واحدة من الاتصال الذي يلعب به ويضغط «ابدأ». الأرقام الأقل أفضل.",
    "Everyone's results": "نتائج الجميع",
    "Singapore": "سنغافورة",
    "Frankfurt": "فرانكفورت",
    "Virginia": "فرجينيا",
    "Ohio": "أوهايو",
    "Oregon": "أوريغون",
    "VPN on": "VPN مفعّل",
    "Average": "المتوسط",
    "Slowest player": "أبطأ لاعب",
    "Fairest so far:": "الأنسب حتى الآن:",
    "Testing": "جارٍ اختبار",
    "None of the servers answered. An ad blocker or your network may be stopping the test.": "لم يستجب أي خادم. ربما يمنع مانع الإعلانات أو شبكتك الاختبار.",
    "Done. You're on Cloudflare WARP, which can make a game slower. Turn it off and test again to compare.": "انتهى. أنت تستخدم Cloudflare WARP وقد يبطئ اللعبة. أوقفه وأعد الاختبار للمقارنة.",
    "Done. Send this page to the others.": "انتهى. أرسل هذه الصفحة إلى الآخرين.",
    "Waiting for a motion sensor": "بانتظار مستشعر الحركة",
    "While aiming": "أثناء التصويب",
    "Works with PlayStation 4, PlayStation 5 and Switch Pro controllers.": "يعمل مع أذرع PlayStation 4 وPlayStation 5 وSwitch Pro.",
    "Your phone didn't allow the motion sensor.": "لم يسمح هاتفك باستخدام مستشعر الحركة.",
    "Invert up and down": "عكس الأعلى والأسفل",
    "Graphics": "الرسوميات",
    "Automatic": "تلقائي",
    "Low": "منخفضة",
    "High": "عالية",
    "Keys": "الأزرار",
    "Put the keys back to normal": "إعادة الأزرار الأصلية",
    "Move forward": "للأمام",
    "Move back": "للخلف",
    "Move left": "يساراً",
    "Move right": "يميناً",
    "Walk quietly": "مشي بهدوء",
    "Buy": "شراء",
    "Buy menu": "قائمة الشراء",
    "Quick buy": "شراء سريع",
    "Drop": "إسقاط",
    "Drop your gun": "إسقاط سلاحك",
    "Plant, defuse or pick up": "زرع أو تفكيك أو التقاط",
    "Pick up": "التقاط",
    "Swap for": "استبدال بـ",
    "Pistols": "مسدسات",
    "Close range": "مدى قريب",
    "Rifles": "بنادق",
    "Gear": "عتاد",
    "Vest": "سترة واقية",
    "Vest and helmet": "سترة وخوذة",
    "Defuse kit": "عدة تفكيك",
    "Defenders only": "للمدافعين فقط",
    "Fire rate": "سرعة الإطلاق",
    "Run speed": "سرعة الركض",
    "Money": "المال",
    "Not enough money": "المال لا يكفي",
    "You can only buy at your start, early in the round": "الشراء فقط عند نقطة بدايتك في أول الجولة",
    "Press a number, or click. Press again to give it back.": "اضغط رقماً أو انقر. اضغط مرة أخرى للإرجاع.",
    "Buy guns and gear": "شراء الأسلحة والعتاد",
    "Guns and money": "الأسلحة والمال",
    "Everyone starts with a pistol and $800. You earn money for kills, for planting and defusing, and after every round. Spend it in the buy menu while the round counts down. Survive and you keep your gun; die and anyone can pick it up.": "يبدأ الجميع بمسدس و800$. تكسب المال من القتل والزرع والتفكيك وبعد كل جولة. أنفقه في قائمة الشراء أثناء العد التنازلي. إن نجوت تحتفظ بسلاحك، وإن مت يمكن لأي شخص التقاطه.",
    "Main gun": "السلاح الرئيسي",
    "Last weapon": "السلاح السابق",
    "Throw grenade": "رمي قنبلة",
    "Throw smoke": "رمي دخان",
    "Drop the bomb": "إسقاط القنبلة",
    "Scoreboard": "لوحة النتائج",
    "You were removed from this room.": "تمت إزالتك من هذه الغرفة.",
    "New graphics start with the next match": "تبدأ الرسوميات الجديدة مع المباراة التالية",
    "Anime avatar": "صورة أنمي",
    "Country flag": "علم بلد",
    "Match rules": "قواعد المباراة",
    "Weapons": "الأسلحة",
    "Guns": "أسلحة نارية",
    "Melee": "قتال قريب",
    "Bots": "البوتات",
    "Phone controls": "تحكم الهاتف",
    "Drop everyone in": "أنزل الجميع",
    "Waiting for the host to start the match...": "بانتظار المضيف لبدء المباراة...",
    "Search countries…": "ابحث عن بلد…",
    "Your turn: tap a card, then a player": "دورك: اضغط ورقة ثم لاعباً",
    "Asking…": "جارٍ الطلب…",
    "Recent moves": "آخر الحركات",
    "Small tags like": "الوسوم الصغيرة مثل",
    "under a player are cards they're known to hold.": "تحت اللاعب هي أوراق معروف أنها لديه.",
    "in the pond": "في البركة",
    "Waiting for a card…": "بانتظار ورقة…",
    "Invite": "دعوة",
    "is fishing…": "يصطاد…",
    "is asking…": "يطلب…",
    "says Go Fish! Tap the pond": "يقول اصطد! اضغط البركة",
    "End this game and go back to the lobby?": "إنهاء هذه اللعبة والعودة للردهة؟",
    "Go Fish Lobby": "ردهة Go Fish",
    "Join Go Fish": "انضم إلى Go Fish",
    "Classic books & Quick pairs": "كتب كلاسيكية وأزواج سريعة",
    "Ask friends for matching cards, collect sets of four, and draw from the pond when they say Go Fish!": "اطلب من أصدقائك أوراقاً مطابقة، اجمع مجموعات من أربع أوراق، واسحب من البركة عندما يقولون اصطد!",
    "Ask friends for matching cards, collect sets of four, and fish from the pond when they say Go Fish!": "اطلب من أصدقائك أوراقاً مطابقة، اجمع مجموعات من أربع أوراق، واسحب من البركة عندما يقولون اصطد!",
    "Start a table": "ابدأ طاولة",
    "Create table": "إنشاء طاولة",
    "Join a table": "انضم لطاولة",
    "Join table": "انضم للطاولة",
    "2 to 8 players · Classic books or Quick Pairs.": "من 2 إلى 8 لاعبين · كتب كلاسيكية أو أزواج سريعة.",
    "Table rules": "قواعد الطاولة",
    "Books to score": "نظام المجموعات",
    "Classic (4 of a kind)": "كلاسيكي (4 متطابقة)",
    "Collect all 4 suits of a rank · 13 books total": "اجمع الأوراق الأربع من نفس الرتبة · 13 مجموعة",
    "Quick Pairs (2 of a kind)": "أزواج سريعة (ورقتان)",
    "Any pair scores a book · Fast & snappy": "أي زوج يسجّل نقطة · لعب سريع وخفيف",
    "Starting hand": "أوراق البداية",
    "Auto (7 / 5)": "تلقائي (7 / 5)",
    "5 cards": "5 أوراق",
    "7 cards": "7 أوراق",
    "Turn timer": "مؤقت الدور",
    "Fished your wish": "صيد الأمنية",
    "Draw the exact rank you just asked for from the pond to reveal it and go again.": "إذا سحبت نفس الرتبة التي طلبتها من البركة، تُكشف وتلعب مجدداً.",
    "Deal cards & start": "وزّع الأوراق وابدأ",
    "Need at least 2 players": "يلزم لاعبان على الأقل",
    "Waiting for the host to deal the cards...": "بانتظار المضيف لتوزيع الأوراق...",
    "Change avatar": "تغيير الصورة",
    "Copy invite link": "نسخ رابط الدعوة",
    "Go Fish!": "اصطد سمكة!",
    "Draw from Pond": "اسحب من البركة",
    "Tap to Go Fish!": "اضغط للسحب من البركة!",
    "Draw here when told Go Fish": "اسحب من هنا عندما يقولون اصطد",
    "Pond is empty": "البركة فارغة",
    "Finish matching cards in hand": "أكمل مطابقة الأوراق المتبقية",
    "Your turn!": "دورك الآن!",
    "Tap a card in your hand and tap a player above to ask.": "اضغط على ورقة في يدك ثم اضغط على لاعب بالأعلى لتسأله.",
    "Tap any card rank in your hand to ask for it.": "اضغط على أي رتبة في يدك لطلبها.",
    "Tap Ask to send, or pick another rank or player.": "اضغط اسأل للإرسال، أو اختر رتبة أو لاعباً آخر.",
    "Tap the pond or press the button to draw a card.": "اضغط على البركة أو الزر لسحب ورقة.",
    "Fishing a card from the pond...": "يسحب ورقة من البركة...",
    "Choosing someone to ask...": "يختار لاعباً ليسأله...",
    "Out of cards": "انتهت أوراقه",
    "None yet": "لا شيء بعد",
    "It's a tie!": "تعادل!",
    "Game over": "انتهت اللعبة",
    "Play again": "العب مجدداً",
    "Back to lobby": "العودة للردهة",
    "Skip turn": "تخطي الدور",
    "End & Lobby": "إنهاء والعودة للردهة",
    "Waiting for the host to start another round...": "بانتظار المضيف لبدء جولة جديدة...",
    "Clear": "مسح",
    "Sitting out": "مستريح",
    "Fox's Bluff": "سكال",
    "Skull": "سكال",
    "Join Skull": "انضم إلى سكال",
    "Bluff Table": "طاولة خداع",
    "Pure mind games": "ألعاب عقل وخداع",
    "Hide Sakura Blossoms or your Cursed Fox Mask face-down, raise the bid, and flip coasters without hitting a trap.": "أخفِ أزهار الساكورا أو قناع الثعلب الملعون، ارفع الرهان، واقلب الأقراص دون الوقوع في الفخ.",
    "Hide Roses or your Skull face-down, raise the bid, and flip coasters without hitting a trap.": "أخفِ الورود أو جمجمتك مقلوبة، ارفع الرهان، واقلب الأقراص دون الوقوع في الفخ.",
    "Forged Brush": "الرسام المزوّر",
    "Fake Artist": "الرسام المزوّر",
    "Join Fake Artist": "انضم إلى الرسام المزوّر",
    "Draw & Deduce": "ارسم واكتشف",
    "Fake Artist Game": "لعبة الرسام المزوّر",
    "1 stroke per turn": "ضربة واحدة لكل دور",
    "Everyone draws the same secret subject together—one stroke each—except the Forger, who has to fake it.": "يرسم الجميع نفس الموضوع السري معاً — ضربة فرشاة لكل لاعب — ما عدا المزوّر الذي يتظاهر بالرسم.",
    "Everyone draws the same secret subject together—one stroke each—except the Fake Artist, who has to blend in.": "يرسم الجميع نفس الموضوع السري معاً — ضربة فرشاة لكل لاعب — ما عدا الرسام المزوّر الذي يتظاهر بالرسم.",
    "Everyone draws the same secret subject—one brushstroke per turn—except the Forger, who has to fake it.": "يرسم الجميع نفس الموضوع السري — ضربة فرشاة واحدة في كل دور — ما عدا المزوّر الذي يتظاهر بالرسم.",
    "Broken Scroll": "جارتيك فون",
    "Gartic Phone": "جارتيك فون",
    "Join Gartic Phone": "انضم إلى جارتيك فون",
    "Gartic Phone Gallery": "معرض جارتيك فون",
    "Drawing Telephone": "هاتف الرسم",
    "Telephone": "هاتف الرسم",
    "Drawing Telephone Game": "لعبة هاتف الرسم",
    "3 modes · Comic export": "3 أوضاع · حفظ ككوميك",
    "Write a wild prompt, draw it, guess the drawing, repeat—then watch every chain derail in the reveal theater.": "اكتب جملة مجنونة، ارسمها، خمّن الرسمة، كرّر — ثم شاهدوا التحولات الكارثية في مسرح الكشف.",
    "Caption Clash": "كويبلاش",
    "Quiplash": "كويبلاش",
    "Join Quiplash": "انضم إلى كويبلاش",
    "Comedy Battle": "معركة كوميديا",
    "The Comedy Battle Stage": "مسرح معركة الكوميديا",
    "2× Finale · AI Roast": "نهائي مضاعف · قصف ذكاء اصطناعي",
    "Secretly write the funniest reply to unhinged prompts, vote head-to-head, and watch the AI roast the losers.": "اكتب سرّاً أطرف تعليق على مواقف مجنونة، صوّتوا وجهاً لوجه، وشاهدوا الذكاء الاصطناعي يقصف الخاسرين.",
    "Guess the Silhouette": "خمّن الظل",
    "Silhouette": "خمّن الظل",
    "Speed Quiz": "اختبار سرعة",
    "Anime Speed Quiz": "اختبار الأنمي السريع",
    "Reveal · Higher/Lower · AI": "كشف · أعلى أم أقل · ذكاء اصطناعي",
    "Name anime characters as shadows, blurs, or zooms clear up—or play Higher or Lower and AI speed trivia.": "تعرّف على شخصيات الأنمي مع تلاشي الظل أو الضبابية — أو العب أعلى أم أقل وأسئلة سرعة بالذكاء الاصطناعي.",
    "Spectrum Dial": "ويف لينث",
    "Wavelength": "ويف لينث",
    "Join Wavelength": "انضم إلى ويف لينث",
    "Spectrum": "مقياس الطيف",
    "Psychic Spectrum Game": "لعبة مقياس الطيف",
    "Zero typing for guessers": "بدون كتابة للمخمّنين",
    "One Psychic sees a hidden target on a wild spectrum and gives one clue. Everyone else slides the dial to match.": "يرى العرّاف هدفاً مخفياً على مقياس مجنون ويعطي تلميحاً واحداً، ويحرّك الباقون المؤشر لمطابقته.",
    "Forehead Mask": "من أنا؟",
    "Who Am I?": "من أنا؟",
    "Join Who Am I?": "انضم إلى من أنا؟",
    "Tabletop": "طاولة",
    "Seated table · Anime & Mix": "طاولة دائرية · أنمي ومنوعات",
    "Seated Party Tabletop": "طاولة الحفلة الدائرية",
    "Sit around the table seeing everyone's card except your own. Slide Yes/No questions across the table—or ask on Discord VC!": "اجلس حول الطاولة وشاهد بطاقة الجميع عدا بطاقتك. مرّر أسئلة نعم/لا على الطاولة — أو اسأل في ديسكورد!",
    "Sit around the table seeing everyone's card except your own. Slide Yes/No questions across the felt—or ask live on Discord VC!": "اجلس حول الطاولة وشاهد بطاقة الجميع عدا بطاقتك. مرّر أسئلة نعم/لا على الطاولة — أو اسأل بصوتك في ديسكورد!",
    "Table Setup": "إعداد الطاولة",
    "Pick a deck & sit down": "اختر المجموعة واجلس",
    "Share link": "مشاركة الرابط",
    "🔗 Share link": "🔗 مشاركة الرابط",
    "Create table": "إنشاء طاولة",
    "Join table": "انضم للطاولة",
    "Pull up a chair": "اسحب كرسياً",
    "Sit at the table": "اجلس على الطاولة",
    "Anime Characters": "شخصيات أنمي",
    "Famous characters with portraits": "شخصيات مشهورة مع صورها",
    "Guess the Anime": "خمّن الأنمي",
    "Iconic anime series & posters": "مسلسلات أنمي شهيرة وبوستراتها",
    "Movies & Party Mix": "أفلام ومنوعات",
    "Pop culture, movies & everyday fun": "ثقافة عامة وأفلام وأشياء ممتعة",
    "Friends Pick": "اختيار الأصدقاء",
    "Secretly write each other's card": "اكتبوا بطاقات بعضكم سرّاً",
    "✨ Custom AI Topic": "✨ موضوع مخصص بالذكاء الاصطناعي",
    "Use Topic": "اعتماد الموضوع",
    "Turn Timer": "مؤقت الدور",
    "Hints": "التلميحات",
    "3 Hints": "3 تلميحات",
    "Questions": "عدد الأسئلة",
    "2 Easy": "2 سهل",
    "3 Med": "3 وسط",
    "5 Hard": "5 صعب",
    "Extra Hints": "تلميحات إضافية",
    "Your Info:": "معلوماتك:",
    "Final Guess!": "التخمين الأخير!",
    "🎯 Final Guess! (0 questions left)": "🎯 التخمين الأخير! (0 أسئلة متبقية)",
    "Time to lock in your guess!": "حان وقت تأكيد تخمينك!",
    "Out of guesses this round — cheer on the rest of the table!": "انتهت محاولاتك هذه الجولة — شجّع البقية!",
    "Thinking…": "يفكّر…",
    "Sign in": "دخول",
    "Deal Cards & Sit Down": "وزّع البطاقات واجلسوا",
    "Waiting for at least 2 players…": "بانتظار لاعبين على الأقل…",
    "Waiting for the host to deal the cards…": "بانتظار المضيف لتوزيع البطاقات…",
    "Dealing the cards…": "جارٍ توزيع البطاقات…",
    "Setting up seats, portraits & mystery hints.": "جارٍ تجهيز المقاعد والصور والتلميحات.",
    "Card sealed! ✓": "تم تثبيت البطاقة! ✓",
    "Place card in front of them": "ضع البطاقة أمامه",
    "Start with auto-fill for remaining": "ابدأ بتعبئة تلقائية للبقية",
    "📝 Clues & Log": "📝 التلميحات والسجل",
    "Reveal All": "كشف الكل",
    "Your Turn!": "دورك الآن!",
    "Ask, Guess, or ask on VC": "اسأل، خمّن، أو اسأل بالصوت",
    "Thinking of a question…": "يفكّر في سؤال…",
    "🎙️ Asked on Discord VC": "🎙️ سُئل في ديسكورد الصوتي",
    "✨ Your turn at the table": "✨ دورك على الطاولة",
    "💬 Ask Question": "💬 اسأل سؤالاً",
    "🎯 Guess": "🎯 خمّن",
    "💬 Slide a Yes/No Question": "💬 مرّر سؤال نعم/لا",
    "Slide Card →": "مرّر البطاقة ←",
    "🎯 Who do you think you are?": "🎯 من تعتقد أنك؟",
    "Got it → Next": "فهمت ← التالي",
    "Skip turn": "تخطي الدور",
    "Cards on the table!": "كل البطاقات مكشوفة!",
    "Next Round →": "الجولة التالية ←",
    "Final Results 🏆": "النتائج النهائية 🏆",
    "Master detective of the table!": "المحقق الأسطوري للطاولة!",
    "✓ Count as Correct": "✓ احتسابها صحيحة",
    "✓ Award Correct (Voice / Typo)": "✓ احتسابها صحيحة (صوت / خطأ إملائي)",
    "Send a subtle 1-word hint…": "أرسل تلميحاً خفيفاً من كلمة…",
    "Hint sent!": "تم إرسال التلميح!",
    "👑 Already unmasked!": "👑 كشف هويته بالفعل!",
    "📝 Your Clues & Log": "📝 تلميحاتك وسجل الأسئلة",
    "Your unlocked hints, friend nudges, and past Q&As appear here!": "ستظهر هنا تلميحاتك المفتوحة ومساعدات أصدقائك وأسئلتك السابقة!",
    "Anime & Characters · Hints": "أنمي وشخصيات · تلميحات",
    "Play Which Character Am I? or Which Anime Am I? with genre filters. Unlock progressive hints or ask Yes/No questions!": "العب «أي شخصية أنا؟» أو «أي أنمي أنا؟» مع فلاتر التصنيف. افتح تلميحات تدريجية أو اسأل أسئلة نعم/لا!",
    "Codenames": "الأسماء السرية",
    "Team Spy": "جواسيس فرق",
    "AI Spymaster optional": "قائد ذكاء اصطناعي اختياري",
    "Two teams, one grid of words or anime characters. Give one-word clues and find all your agents before the assassin.": "فريقان على شبكة واحدة من الكلمات أو شخصيات الأنمي. أعطِ تلميحاً من كلمة واحدة واعثر على عملائك قبل القاتل.",
    "Werewolf": "المستذئبون",
    "Hidden Roles": "أدوار سرية",
    "13 roles · Built-in chat": "13 دوراً · دردشة مدمجة",
    "Secret roles under a midnight sky. Wolves hunt at night, special powers clash, and the village votes by day.": "أدوار سرية تحت سماء منتصف الليل. الذئاب تصطاد ليلاً والقرية تصوّت نهاراً.",
    "Imposter": "المحتال",
    "Word Fake": "كلمة خفية",
    "Undercover & Clueless": "متخفّي أو بدون علم",
    "Everyone gets the same secret word except one. Give careful clues, spot the fake, and survive the vote.": "يحصل الجميع على نفس الكلمة السرية عدا واحد. أعطِ تلميحات ذكية واكشف المحتال قبل التصويت.",
    "Tier List": "قائمة الترتيب",
    "Tier List Night": "ليلة الترتيب",
    "Rank & Roast": "رتّب واقصف",
    "Reveal show · AI Roast": "عرض الكشف · قصف AI",
    "Rank anime, characters, movies, or food together. Watch every board reveal and get roasted mercilessly by AI.": "رتّبوا الأنمي أو الشخصيات أو الأفلام أو الطعام معاً، وشاهدوا كشف القوائم مع قصف الذكاء الاصطناعي.",
    "Draw It": "ارسمها",
    "Sketch Arena": "ساحة الرسم",
    "Shared canvas · AI Score": "لوحة مشتركة · تقييم AI",
    "The AI invents ridiculous prompts to draw solo or on a live team canvas—then friends or AI judge the masterpieces.": "يخترع الذكاء الاصطناعي أفكاراً مجنونة لترسموها فردياً أو كفريق — ثم يقيّمها الأصدقاء أو الذكاء الاصطناعي.",
    "Solo / Teams": "فردي / فرق",
    "Any": "أي عدد",

    /* === Shared Chrome: Theme, RoomBar, Avatars, Chat, Pranks, HowTo, Errors === */
    "Theme": "المظهر",
    "Theme and settings": "المظهر والإعدادات",
    "Only you see this. It applies to every game on this device.": "أنت فقط ترى هذا. يُطبّق على كل الألعاب على هذا الجهاز.",
    "Soft Night": "ليل هادئ",
    "Charcoal with a gentle periwinkle": "رمادي داكن مع بنفسجي هادئ",
    "Peach": "خوخي",
    "Warm grey with a soft coral": "رمادي دافئ مع مرجاني ناعم",
    "Ocean": "محيط",
    "Deep slate with a calm blue": "أردوازي داكن مع أزرق هادئ",
    "Matcha": "ماتشا",
    "Dark olive with a fresh green": "زيتوني داكن مع أخضر منعش",
    "Arcade theme": "مظهر الأركيد",
    "Only you see this. Applies across all 14 games on this device.": "أنت فقط ترى هذا. يُطبّق على جميع الألعاب الـ 14 على جهازك.",
    "Neon Tokyo": "نيون طوكيو",
    "Obsidian glass, electric rose & cyan": "زجاج أسود ووردي كهربائي وسماوي",
    "Cyber Shibuya": "سايبر شيبويا",
    "Midnight void, hyper cyan & violet": "ليل عميق مع سماوي وبنفسجي",
    "Synthwave Dusk": "غسق سينثويف",
    "Deep plum, arcade coral & gold": "بنفسجي داكن ومرجاني وذهبي",
    "Akihabara Mint": "أكيهابارا نعناعي",
    "Carbon dark, neon emerald & amber": "داكن كربوني مع زمردي وكهرماني",
    "Done": "تم",
    "Close": "إغلاق",
    "Exit": "خروج",
    "How to play": "طريقة اللعب",
    "Players & Room": "اللاعبون والغرفة",
    "Players and Room controls": "التحكم بالغرفة واللاعبين",
    "Room & Players": "الغرفة واللاعبون",
    "Players": "اللاعبون",
    "Sit out next round": "الاستراحة في الجولة القادمة",
    "Stay in the room to watch, chat and throw pranks without being dealt in.": "ابقَ في الغرفة للمشاهدة والدردشة والمقالب بدون المشاركة في الجولة.",
    "Switch game together": "تبديل اللعبة معاً",
    "Moves everyone in this room into another game together with their names and avatars.": "ينقل جميع من في الغرفة إلى لعبة أخرى معاً بنفس الأسماء والصور.",
    "Online": "متصل",
    "Offline": "غير متصل",
    "Host": "المضيف",
    "Host:": "المضيف:",
    "The host": "المضيف",
    "Sitting out": "مستريح",
    "Make host": "تعيين مضيفاً",
    "Confirm?": "تأكيد؟",
    "Sure?": "متأكد؟",
    "Kick": "طرد",
    "Confirm kick": "تأكيد الطرد",
    "Here": "هنا",
    "Go!": "انطلق!",
    "Jump back in": "العودة للعب",
    "You're sitting out this round. You can still chat and throw pranks!": "أنت مستريح في هذه الجولة. يمكنك الدردشة وإرسال المقالب!",
    "You'll sit out the next round.": "ستستريح في الجولة القادمة.",
    "You joined mid-round — sit tight and you'll be dealt in automatically next round!": "انضممت وسط الجولة — استعد وستدخل تلقائياً في الجولة القادمة!",
    "You are now the host!": "أنت الآن المضيف!",
    "You were removed from this game": "تمت إزالتك من هذه اللعبة",
    "You were removed from this room by the host": "أزالك المضيف من هذه الغرفة",
    "Invite link copied!": "تم نسخ رابط الدعوة!",
    "Invite link copied": "تم نسخ رابط الدعوة",
    "Copy invite link": "نسخ رابط الدعوة",
    "Room not found": "الغرفة غير موجودة",
    "Room not found.": "الغرفة غير موجودة.",
    "No room with that code. Check the letters and try again.": "لا توجد غرفة بهذا الرمز. تأكد من الحروف وحاول مجدداً.",
    "That game doesn't exist anymore.": "هذه اللعبة لم تعد موجودة.",
    "That room doesn't exist anymore.": "هذه الغرفة لم تعد موجودة.",
    "The server didn't answer. Try again.": "لم يستجب الخادم. حاول مجدداً.",
    "Server didn't answer. Is it still running?": "لم يستجب الخادم. هل لا يزال يعمل؟",
    "Something went wrong": "حدث خطأ ما",
    "Someone": "أحدهم",
    "Someone who left": "لاعب غادر",
    "someone who left": "لاعب غادر",
    "This player left": "هذا اللاعب غادر",
    "You": "أنت",
    "Pick your picture": "اختر صورتك",
    "Choose your avatar": "اختر صورتك",
    "Change avatar": "تغيير الصورة",
    "Change my picture": "تغيير صورتي",
    "Change your picture": "تغيير صورتك",
    "Tap to change your picture.": "اضغط لتغيير صورتك.",
    "Tap to change your picture": "اضغط لتغيير صورتك",
    "Tap to change your avatar.": "اضغط لتغيير صورتك.",
    "Tap your avatar to customize it.": "اضغط على صورتك لتغييرها.",
    "Tap your picture to change it.": "اضغط على صورتك لتغييرها.",
    "Tap to pick your avatar.": "اضغط لاختيار صورتك.",
    "Pick an anime character or upload a photo.": "اختر شخصية أنمي أو ارفع صورة.",
    "Pick an anime character or a photo. It shows when you mark cards.": "اختر شخصية أنمي أو صورة. ستظهر عند تحديد البطاقات.",
    "Pick an anime character or a photo. It goes on your envelope.": "اختر شخصية أنمي أو صورة. ستظهر على ملفك.",
    "Pick an anime character or a picture from your gallery.": "اختر شخصية أنمي أو صورة من جهازك.",
    "Search a character or show": "ابحث عن شخصية أو أنمي",
    "Search characters": "ابحث عن الشخصيات",
    "Upload a photo": "رفع صورة",
    "Loading characters…": "جارٍ تحميل الشخصيات…",
    "No character matches that.": "لا توجد شخصية مطابقة.",
    "Characters couldn't load right now. Upload a picture instead.": "تعذّر تحميل الشخصيات الآن. يمكنك رفع صورة بدلاً من ذلك.",
    "That file isn't a picture we can read.": "هذا الملف ليس صورة صالحة.",
    "That picture didn't work. Try another one.": "لم تنجح هذه الصورة. جرّب صورة أخرى.",
    "Everyone": "الجميع",
    "Chat": "الدردشة",
    "No messages yet. Say hi.": "لا توجد رسائل بعد. قل مرحباً!",
    "Open chat": "فتح الدردشة",
    "Close chat": "إغلاق الدردشة",
    "Send": "إرسال",
    "Message": "رسالة",
    "You can't write here right now.": "لا يمكنك الكتابة هنا الآن.",
    "Prank someone": "أرسل مقلباً",
    "Then tap who gets it": "ثم اضغط على من سيستلمه",
    "You can't throw anything right now.": "لا يمكنك إرسال مقالب الآن.",
    "Sound": "الصوت",
    "Sound on": "الصوت شغّال",
    "Sound off": "الصوت مكتوم",
    "Toggle sound effects": "تشغيل/كتم المؤثرات الصوتية",
    "Mute sound": "كتم الصوت",
    "Unmute sound": "تشغيل الصوت",
    "Fart": "فرقعة",
    "Bomb": "قنبلة",
    "Duck": "بطة",
    "Pigeon": "حمامة",
    "Firecracker": "مفرقعة نارية",
    "Water balloon": "بالون ماء",
    "Curse charm": "تعويذة لعنة",
    "Goldfish": "سمكة ذهبية",
    "Takoyaki": "تاكوياكي",
    "Kiss": "قبلة",
    "Boo them": "صيحة استهجان",
    "Floating hearts": "قلوب متطايرة",
    "Flower crown": "تاج زهور",
    "Boo": "شبح!",
    "Chill": "تجميد",

    /* === Common Forms, Lobby, Timers, Controls === */
    "Host a music quiz": "أنشئ اختبار موسيقى",
    "Host a quiz": "أنشئ اختباراً",
    "Host a game": "أنشئ لعبة",
    "Host a table": "أنشئ طاولة",
    "Host a room": "أنشئ غرفة",
    "Host a clash": "أنشئ معركة",
    "Host a gallery": "أنشئ مرسم",
    "Start a room": "أنشئ غرفة",
    "Start a game": "ابدأ لعبة جديدة",
    "Create game": "إنشاء لعبة",
    "Create room": "إنشاء غرفة",
    "New room": "غرفة جديدة",
    "Join with a code": "انضم برمز الغرفة",
    "Your name": "اسمك",
    "Pick your name": "اختر اسمك",
    "Room name": "اسم الغرفة",
    "Enter your name.": "أدخل اسمك.",
    "Enter a name.": "أدخل اسماً.",
    "Enter code and name.": "أدخل الرمز واسمك.",
    "Enter both the code and your name.": "أدخل الرمز واسمك معاً.",
    "Enter the room code and your name.": "أدخل رمز الغرفة واسمك.",
    "Choose": "اختر",
    "Settings": "الإعدادات",
    "Settings (the host picks)": "الإعدادات (يختارها المضيف)",
    "Quiz Settings": "إعدادات الاختبار",
    "Quiz settings": "إعدادات الاختبار",
    "Game settings": "إعدادات اللعبة",
    "Game setup": "إعداد اللعبة",
    "Game setup (host picks)": "إعداد اللعبة (يختارها المضيف)",
    "Table settings": "إعدادات الطاولة",
    "Table rules": "قواعد الطاولة",
    "Rules": "القواعد",
    "Show settings": "إعدادات العرض",
    "Choose Playlist & Rules": "اختر القائمة والقواعد",
    "Share code": "شارك الرمز",
    "Share the code": "شارك الرمز",
    "or the invite link.": "أو رابط الدعوة.",
    "Start": "ابدأ",
    "Start game": "ابدأ اللعبة",
    "Start Game": "ابدأ اللعبة",
    "Start the game": "ابدأ اللعبة",
    "Start quiz": "ابدأ الاختبار",
    "Start the show": "ابدأ العرض",
    "Start round now": "ابدأ الجولة الآن",
    "Play Again": "العب مجدداً",
    "Play again": "العب مجدداً",
    "Play in full screen": "اللعب بملء الشاشة",
    "Ctrl and W together close a browser tab. Playing in full screen stops that in Chrome and Edge.": "ضغط Ctrl و W معًا يغلق تبويب المتصفح. اللعب بملء الشاشة يمنع ذلك في Chrome و Edge.",
    "Lock in": "تأكيد",
    "Lock it in": "تأكيد الإجابة",
    "Next": "التالي",
    "Next round": "الجولة التالية",
    "Next Round": "الجولة التالية",
    "Next question": "السؤال التالي",
    "Next battle": "المعركة التالية",
    "Continue": "متابعة",
    "Reveal": "كشف",
    "Reveal now": "اكشف الآن",
    "Skip": "تخطي",
    "Skip turn": "تخطي الدور",
    "Skip this turn": "تخطي هذا الدور",
    "Skip stuck turn": "تخطي الدور العالق",
    "Skip ahead": "تخطي للأمام",
    "Pass": "تمرير",
    "Pass turn": "تمرير الدور",
    "Draw": "سحب",
    "Vote": "تصويت",
    "Voting": "التصويت",
    "Submit": "إرسال",
    "Save": "حفظ",
    "Saved": "تم الحفظ",
    "Saved! ✓": "تم الحفظ! ✓",
    "Submitted": "تم الإرسال",
    "Submitted!": "تم الإرسال!",
    "Saving…": "جارٍ الحفظ…",
    "Cancel": "إلغاء",
    "Update": "تحديث",
    "Edit": "تعديل",
    "Remove": "حذف",
    "Removed": "تم الحذف",
    "Add": "إضافة",
    "Search": "بحث",
    "Searching…": "جارٍ البحث…",
    "Undo": "تراجع",
    "Redo": "إعادة",
    "Clear": "مسح",
    "Clear canvas": "مسح اللوحة",
    "Tap again to clear": "اضغط مجدداً للمسح",
    "Replay": "إعادة عرض",
    "▶ Replay": "▶ إعادة العرض",
    "■ Stop replay": "■ إيقاف العرض",
    "Try again": "حاول مجدداً",
    "Final Results": "النتائج النهائية",
    "Final Standings": "الترتيب النهائي",
    "Final standings": "الترتيب النهائي",
    "Final scores": "النتائج النهائية",
    "Final leaderboard": "لوحة الصدارة النهائية",
    "Scores": "النقاط",
    "Winner": "الفائز",
    "Champion": "البطل",
    "That's a wrap": "انتهينا",
    "Game over": "انتهت اللعبة",
    "Quiz over": "انتهى الاختبار",
    "It's a tie!": "تعادل!",
    "Show's over": "انتهى العرض",
    "Time's Up!": "انتهى الوقت!",
    "Correct!": "إجابة صحيحة!",
    "correct!": "صحيح!",
    "correct": "صحيح",
    "wrong": "خطأ",
    "Missed!": "خطأ!",
    "✕ Missed!": "✕ إجابة خاطئة!",
    "Waiting": "انتظار",
    "Waiting for host…": "بانتظار المضيف…",
    "Waiting for host to start.": "بانتظار المضيف لبدء اللعبة.",
    "Waiting for the host to start.": "بانتظار المضيف لبدء اللعبة.",
    "Waiting for host to deal.": "بانتظار المضيف لتوزيع الأوراق.",
    "Waiting for the host to deal.": "بانتظار المضيف لتوزيع الأوراق.",
    "Waiting for the host to deal again.": "بانتظار المضيف للتوزيع مجدداً.",
    "Waiting for players…": "بانتظار اللاعبين…",
    "Waiting for everyone else…": "بانتظار باقي اللاعبين…",
    "Waiting for everyone else to finish…": "بانتظار انتهاء الجميع…",
    "Waiting for answers…": "بانتظار الإجابات…",
    "Waiting for one more agent": "بانتظار عميل إضافي واحد",
    "Waiting for at least 1 more friend": "بانتظار صديق واحد على الأقل",
    "Need 1 more player": "تحتاج لاعباً إضافياً واحداً",
    "Nobody else yet.": "لا يوجد أحد آخر بعد.",
    "Nobody else yet. Share the code.": "لا يوجد أحد آخر بعد. شارك الرمز.",
    "Nobody here yet. Share the invite link.": "لا يوجد أحد هنا بعد. شارك رابط الدعوة.",
    "Nobody has joined yet.": "لم ينضم أحد بعد.",
    "Nobody has joined yet. Share the invite link.": "لم ينضم أحد بعد. شارك رابط الدعوة.",
    "No timer": "بدون مؤقت",
    "Off": "إيقاف",
    "Auto": "تلقائي",
    "Added 30 seconds": "تمت إضافة 30 ثانية",
    "+30 seconds": "+30 ثانية",
    "15 sec": "15 ثانية",
    "20 sec": "20 ثانية",
    "30 sec": "30 ثانية",
    "35 sec": "35 ثانية",
    "45 sec": "45 ثانية",
    "75 sec": "75 ثانية",
    "90 sec": "90 ثانية",
    "90 seconds": "90 ثانية",
    "1 min": "دقيقة واحدة",
    "1 minute": "دقيقة واحدة",
    "2 min": "دقيقتان",
    "2 minutes": "دقيقتان",
    "3 min": "3 دقائق",
    "3 minutes": "3 دقائق",
    "5 min": "5 دقائق",
    "5 minutes": "5 دقائق",
    "10 minutes": "10 دقائق",
    "12s (fast)": "12ث (سريع)",
    "AI": "ذكاء اصطناعي",
    "The AI": "الذكاء الاصطناعي",
    "the AI": "الذكاء الاصطناعي",
    "Wholesome": "لطيف",
    "Spicy": "حار",
    "Unhinged": "مجنون",
    "AI tone": "أسلوب الذكاء الاصطناعي",
    "AI roast": "قصف الذكاء الاصطناعي",
    "AI Roast": "قصف الذكاء الاصطناعي",
    "Spice": "مستوى القصف",
    "Mode": "الوضع",
    "Rounds": "الجولات",
    "Turns": "الأدوار",
    "Questions": "الأسئلة",
    "Topic": "الموضوع",
    "Turn timer": "مؤقت الدور",
    "Turn Timer": "مؤقت الدور",
    "Discussion": "النقاش",
    "Start the vote": "ابدأ التصويت",
    "Count the votes": "احسب الأصوات",
    "The verdict": "الحكم النهائي",
    "Your role": "دورك",
    "Your turn": "دورك",
    "Your turn!": "دورك!",
    "VS": "ضد",
    "vs": "ضد",

    /* === Codenames (Classic Red vs Blue!) === */
    "Red": "الأحمر",
    "Blue": "الأزرق",
    "Red team": "الفريق الأحمر",
    "Blue team": "الفريق الأزرق",
    "Join Red": "انضم للأحمر",
    "Join Blue": "انضم للأزرق",
    "Spymaster": "قائد الجواسيس",
    "Guesser": "مخمّن",
    "Be a guesser": "كن مخمّناً",
    "Tap to step down": "اضغط للتنحّي",
    "No guessers yet": "لا يوجد مخمّنون بعد",
    "Pick your sides": "اختر فريقك",
    "Teams": "الفرق",
    "Shuffle teams": "خلط الفرق",
    "Shuffle with spymasters": "خلط مع القادة",
    "Words": "الكلمات",
    "Words about": "كلمات حول",
    "Classic": "كلاسيكي",
    "Video games": "ألعاب فيديو",
    "Anime characters (pictures)": "شخصيات أنمي (صور)",
    "Mix of everything": "خليط من كل شيء",
    "Custom (AI)": "مخصص (ذكاء اصطناعي)",
    "Custom": "مخصص",
    "Board": "اللوحة",
    "5 × 5 classic": "كلاسيكي 5 × 5",
    "4 × 4 quick": "سريع 4 × 4",
    "9 vs 8 agents": "9 مقابل 8 عملاء",
    "6 vs 5 agents, faster games": "6 مقابل 5 عملاء، جولات أسرع",
    "Assassins": "القتلة",
    "ASSASSIN": "القاتل",
    "One": "واحد",
    "The classic rule": "القاعدة الكلاسيكية",
    "Two": "اثنان",
    "Hard mode. Every clue is a risk": "وضع صعب. كل تلميح مخاطرة",
    "Spymaster timer": "مؤقت القائد",
    "Guessing timer": "مؤقت التخمين",
    "Team chats": "دردشات الفرق",
    "Each team talks privately": "كل فريق يتحدث بسرية",
    "One chat for trash talk": "دردشة واحدة للجميع",
    "You're all in the same room": "أنتم جميعاً في نفس الغرفة",
    "Spymasters can read, but can't type while a game is on.": "يمكن للقادة القراءة فقط ولا يمكنهم الكتابة أثناء اللعب.",
    "AI spymaster": "قائد ذكاء اصطناعي",
    "AI spy": "قائد AI",
    "AI spymaster is plotting": "القائد الذكي يخطط للتلميح",
    "An empty spymaster seat is taken by the AI, so even two of you can play.": "يملأ الذكاء الاصطناعي أي مقعد قائد فارغ، حتى يمكن اللعب بلاعبين فقط.",
    "Fills any empty spymaster seat. It's sneaky.": "يملأ مقعد القائد الفارغ. تلميحاته ماكرة!",
    "Not available: no AI key on this server.": "غير متاح: لا يوجد مفتاح ذكاء اصطناعي على الخادم.",
    "The host deals when everyone's in.": "يبدأ المضيف توزيع اللوحة عند اكتمال الجميع.",
    "The host starts the next game.": "يبدأ المضيف الجولة القادمة.",
    "Each team needs at least one guesser.": "كل فريق يحتاج مخمّناً واحداً على الأقل.",
    "Each team needs a spymaster.": "كل فريق يحتاج قائد جواسيس.",
    "Teams, word packs, timers and the AI spymaster are set in the lobby.": "تُضبط الفرق وحزم الكلمات والمؤقتات في الردهة.",
    "Your spymaster sees which slips are your team's and gives one-word clues. Find all of yours first. Never touch the assassin.": "يرى قائد فريقك البطاقات السرية ويعطي تلميحاً من كلمة واحدة. اعثروا على عملائكم أولاً وتجنّبوا القاتل!",
    "The cards are anime characters. Clue by their show, powers, look or vibe.": "البطاقات عبارة عن شخصيات أنمي. لمّح بأنميهم أو قدراتهم أو شكلهم!",
    "The AI makes a fresh board on this topic every game.": "يصنع الذكاء الاصطناعي لوحة جديدة حول هذا الموضوع في كل جولة.",
    "Deal the board": "وزّع اللوحة",
    "Dealing the board": "جارٍ توزيع اللوحة",
    "Shuffling the codenames…": "جارٍ خلط الأسماء السرية…",
    "Recruiting anime characters…": "جارٍ استدعاء شخصيات الأنمي…",
    "One-word clue": "تلميح من كلمة واحدة",
    "Type a clue first.": "اكتب تلميحاً أولاً.",
    "Unlimited guesses": "تخمينات غير محدودة",
    "End turn": "إنهاء الدور",
    "End this turn": "إنهاء هذا الدور",
    "Skip this clue": "تخطي هذا التلميح",
    "Ask the AI again": "اسأل الذكاء الاصطناعي مجدداً",
    "Your team is guessing. Keep a straight face.": "فريقك يخمّن الآن. حافظ على هدوئك!",
    "Becoming a spymaster shows you the key, so only do it if your team needs one.": "أن تصبح قائداً سيكشف لك خريطة البطاقات، فاختر ذلك فقط إن احتاج فريقك قائداً.",
    "Tap a card to mark it, tap again to unmark. Press": "اضغط على بطاقة لتحديدها، واضغط مجدداً لإلغائها. ثم اضغط",
    "to reveal it.": "لكشفها.",
    "Game log": "سجل اللعبة",
    "Log": "السجل",
    "No clues yet.": "لا توجد تلميحات بعد.",
    "Host controls": "أدوات المضيف",
    "Clue of the game": "تلميح المباراة",
    "Sharpest agent": "أذكى عميل",
    "Friendly fire": "نيران صديقة",
    "What the AI was thinking": "كيف فكّر الذكاء الاصطناعي",
    "Shook hands with the assassin": "صافح القاتل!",
    "Game over, courtesy of them": "انتهت اللعبة بفضلهم!",
    "Play again · new spymasters": "العب مجدداً · قادة جدد",
    "Same roles": "نفس الأدوار",
    "series": "سلسلة",
    "goes first": "يبدأ أولاً",
    "ended their turn": "أنهى دوره",
    "wrong card": "بطاقة خاطئة",
    "out of guesses": "انتهت التخمينات",
    "ran out of time": "انتهى الوقت",
    "no clue in time": "لم يُعطَ تلميح في الوقت",
    "host skipped": "تخطّى المضيف",
    "turn skipped": "تم تخطي الدور",
    "e.g. Marvel, football, our school, Pakistan": "مثال: مارفل، كرة قدم، مدرستنا، أنمي",

    /* === Guess the OP & Songs === */
    "AI DJ": "دي جي الذكاء الاصطناعي",
    "New": "جديد",
    "Type any theme or paste a playlist link. The AI finds the songs on YouTube": "اكتب أي فكرة أو الصق رابط قائمة تشغيل، والذكاء الاصطناعي يجد الأغاني على يوتيوب",
    "What should the AI DJ play?": "ماذا يشغّل الدي جي؟",
    "Any theme, or a YouTube playlist link": "أي فكرة، أو رابط قائمة تشغيل يوتيوب",
    "How well known?": "ما مدى شهرتها؟",
    "Big hits": "الأشهر",
    "A bit of both": "مزيج",
    "Deep cuts": "أغاني نادرة",
    "Sad anime endings": "نهايات أنمي حزينة",
    "90s anime openings": "شارات أنمي التسعينات",
    "Anime openings everyone skips": "شارات يتخطاها الجميع",
    "2010s throwbacks": "ذكريات 2010",
    "TikTok hits": "أغاني تيك توك",
    "Punjabi party songs": "أغاني حفلات بنجابية",
    "Movie soundtracks": "موسيقى أفلام",
    "Songs for a road trip": "أغاني للسفر",
    "The AI isn't set up on this server yet.": "الذكاء الاصطناعي غير مفعّل على هذا الخادم بعد.",
    "The AI isn't set up on this server yet. Playlist links still work.": "الذكاء الاصطناعي غير مفعّل بعد، لكن روابط قوائم التشغيل تعمل.",
    "YouTube search isn't switched on yet, so the AI picks from what it knows.": "بحث يوتيوب غير مفعّل بعد، لذلك يختار الذكاء الاصطناعي مما يعرفه.",
    "The AI DJ is digging for": "الدي جي يبحث عن",
    "This can take up to a minute.": "قد يستغرق هذا حتى دقيقة.",
    "▶ Watch the video": "▶ شاهد الفيديو",
    "Songs you heard": "الأغاني التي سمعتموها",
    "Type a theme for the AI DJ first.": "اكتب فكرة للدي جي أولاً.",
    "Couldn't find enough playable songs for that. Try a broader theme.": "لم نجد أغاني كافية لهذه الفكرة. جرّب فكرة أوسع.",
    "Neon Music Quiz · 30s Live Previews": "اختبار موسيقى نيون · مقاطع 30 ثانية",
    "Sound Booth Lobby": "ردهة استوديو الموسيقى",
    "Music Playlist (Anime OPs OR Normal Songs)": "قائمة الموسيقى (شارات أنمي أو أغاني عادية)",
    "Anime": "أنمي",
    "Normal": "عادي",
    "Desi": "هندي",
    "Anime OPs & EDs": "شارات الأنمي",
    "54 iconic bangers: JJK, AoT, Naruto, Chainsaw Man & more": "54 شارة أيقونية: جوجوتسو، العمالقة، ناروتو، رجل المنشار والمزيد",
    "Global Pop": "بوب عالمي",
    "The Weeknd, Dua Lipa, Billie Eilish, Bruno Mars, Taylor Swift": "ذا ويكند، دوا ليبا، بيلي إيليش، برونو مارس، تايلور سويفت",
    "Hip-Hop & Rap": "هيب هوب وراب",
    "Kendrick, Travis Scott, Eminem, Drake, Post Malone": "كندريك، ترافيس سكوت، إيمينيم، دريك، بوست مالون",
    "K-Pop Hits": "أشهر أغاني الكيبوب",
    "BTS, BLACKPINK, NewJeans, Stray Kids, ROSÉ, aespa": "BTS، بلاك بينك، نيوجينز، ستراي كيدز، روزي، إيسبا",
    "Rock & Throwbacks": "روك وكلاسيكيات",
    "Queen, Linkin Park, Nirvana, Arctic Monkeys, Coldplay": "كوين، لينكن بارك، نيرفانا، أركتيك مونكيز، كولدبلاي",
    "Bollywood & Desi": "بوليوود وأغاني هندية",
    "Arijit Singh, AP Dhillon, Pasoori, Diljit Dosanjh": "أريجيت سينغ، AP ديلون، باسوري، ديلجيت",
    "All Songs Mix": "كوكتيل كل الأغاني",
    "Shuffle Pop, Rap, K-Pop, Rock & Desi together!": "خليط من البوب والراب والكيبوب والروك والهندي معاً!",
    "Custom Search": "بحث مخصص",
    "Type any artist, anime, or genre to build a live quiz!": "اكتب أي فنان أو أنمي أو نوع لبناء اختبار فوري!",
    "Anime OP Vibe": "تصنيف شارات الأنمي",
    "All OPs": "كل الشارات",
    "Shounen Bangers": "أغاني الشونين الحماسية",
    "Modern (2019+)": "حديثة (+2019)",
    "Classics": "كلاسيكيات",
    "Movies & Romance": "أفلام ورومانسية",
    "Search Any Artist, Anime, or Genre": "ابحث عن أي فنان أو أنمي أو نوع موسيقي",
    "Answer Style": "طريقة الإجابة",
    "Answer style": "طريقة الإجابة",
    "4 Choices (Fast)": "4 خيارات (سريع)",
    "4 Choices": "4 خيارات",
    "Type Name (Hardcore)": "كتابة الاسم (تحدي)",
    "Type Name": "كتابة الاسم",
    "Forgives typos — accepts anime title, song name, or artist!": "يتسامح مع الأخطاء الإملائية — يقبل اسم الأنمي أو الأغنية أو الفنان!",
    "4 glowing arcade choices (keys 1–4 supported).": "4 خيارات أركيد متوهجة (يدعم أزرار 1–4).",
    "Songs": "عدد الأغاني",
    "Clip Timer": "مدة المقطع",
    "Cueing up the tracks…": "جارٍ تجهيز المقاطع الموسيقية…",
    "Fetching live 30-second previews and cover art for": "جارٍ تحميل مقاطع 30 ثانية والأغلفة لقائمة",
    "Which Anime is this Opening from?": "من أي أنمي هذه الشارة؟",
    "Name this Song!": "ما اسم هذه الأغنية؟",
    "▶ Tap here to play the song!": "▶ اضغط هنا لتشغيل الأغنية!",
    "▶ Play Clip": "▶ تشغيل المقطع",
    "↻ Replay": "↻ إعادة التشغيل",
    "Answer locked in! Waiting for the rest of the room…": "تم تثبيت إجابتك! بانتظار باقي اللاعبين…",
    "Type the anime or song name…": "اكتب اسم الأنمي أو الأغنية…",
    "Type the song or artist name…": "اكتب اسم الأغنية أو الفنان…",
    "Join Guess the OP & Songs": "انضم إلى خمّن الشارة والأغنية",
    "Next Song →": "الأغنية التالية ←",
    "See Final Podium →": "عرض منصة الفائزين ←",
    "Reveal Answer Now": "كشف الإجابة الآن",
    "Share room code": "شارك رمز الغرفة",
    "— turn up your volume!": "— ارفع الصوت!",
    "Locked in:": "تم التثبيت:",
    "— waiting for everyone else…": "— بانتظار الجميع…",
    "Music volume": "مستوى الصوت",
    "e.g. Gojo": "مثال: غوجو",
    "e.g. Taylor Swift, Naruto, Eminem, Studio Ghibli, Arijit Singh": "مثال: ناروتو، ذا ويكند، إيمينيم، ستوديو غيبلي، أريجيت سينغ",

    /* === Last Card (Uno) === */
    "House rules": "قواعد اللعب",
    "House rules (the host picks)": "قواعد اللعب (يختارها المضيف)",
    "House rules and the turn timer are set in the lobby.": "تُضبط القواعد ومؤقت الدور في الردهة.",
    "Match the colour or the symbol, hit the next player with action cards, and empty your hand first. Down to one card? Call it before someone catches you.": "طابق اللون أو الرمز، استخدم البطاقات الخاصة، وتخلّص من أوراقك أولاً. بقيت لك ورقة واحدة؟ أعلنها قبل أن يصطادك أحد!",
    "Deal the cards": "وزّع الأوراق",
    "Deal again": "وزّع مجدداً",
    "Deal again when everyone's ready.": "وزّع مجدداً عندما يستعد الجميع.",
    "Draw a card": "اسحب ورقة",
    "Draw card": "اسحب ورقة",
    "End round": "إنهاء الجولة",
    "Last card!": "آخر ورقة!",
    "Last card": "آخر ورقة",
    "Catch!": "اصطد!",
    "Speed": "سرعة",
    "SPEED": "سريع",
    "Speed mode": "وضع السرعة",
    "10 seconds a turn. Hold the exact same card as the top one? Slam it down out of turn.": "10 ثوانٍ لكل دور. معك نفس الورقة العلوية تماماً؟ ارمها في أي وقت!",
    "Take your time. Turn timer below.": "خذ وقتك. مؤقت الدور بالأسفل.",
    "Stack +2 and +4": "تكديس +2 و +4",
    "Hit with a +2? Play your own +2 (or a +4) to pass it on bigger.": "أصابتك +2؟ العب +2 أو +4 لتمررها للتالي بشكل أكبر.",
    "Draw until you can play": "اسحب حتى تستطيع اللعب",
    "Keep drawing until you get a card that fits.": "استمر بالسحب حتى تحصل على ورقة مناسبة.",
    "Cards in your starting hand": "عدد أوراق البداية",
    "Card style · just for your screen": "شكل البطاقات · لشاشتك فقط",
    "Change the card style": "تغيير شكل البطاقات",
    "Pick a colour": "اختر لوناً",
    "Green": "الأخضر",
    "Yellow": "الأصفر",
    "Block": "تخطي",
    "Blocked": "محظور",
    "Turn back": "عكس الاتجاه",
    "⇄ Turned back": "⇄ انعكس الاتجاه",
    "Wild": "تغيير اللون",
    "Wild +4": "تغيير اللون +4",
    "It fits! Play it or pass": "ورقة مناسبة! العبها أو مرّر",
    "Play goes clockwise": "اللعب باتجاه عقارب الساعة",
    "Play goes anticlockwise": "اللعب عكس عقارب الساعة",
    "You win the round!": "فزت بالجولة!",
    "You jumped in!": "قفزت في الدور!",
    "You need at least 2 players.": "تحتاج لاعبين اثنين على الأقل.",
    "Not your turn. In Speed you can only jump in with the exact same card.": "ليس دورك. في وضع السرعة يمكنك القفز بنفس الورقة تماماً فقط.",
    "That one doesn't match. Same colour or symbol, or draw.": "هذه الورقة لا تطابق. اختر نفس اللون أو الرمز أو اسحب.",
    "2 to 10 players.": "من 2 إلى 10 لاعبين.",
    "Manga": "مانغا",
    "Neon": "نيون",
    "Sakura": "ساكورا",

    /* === Fox's Bluff === */
    "Circular Mind-Game Table": "طاولة الخداع الدائرية",
    "Join Fox's Bluff": "انضم إلى خدعة الثعلب",
    "Take a seat": "اجلس على الطاولة",
    "3 Sakura Blossoms, 1 Cursed Fox Trap. Stack coasters face-down around the table, bluff your friends into bidding too high, and survive the flips!": "3 أزهار ساكورا وفخ ثعلب واحد ملعون. كدّس الأقراص مقلوبة، اخدع أصدقاءك في المزايدة، وانجُ من القلب!",
    "Deal the coasters": "وزّع الأقراص",
    "Points to win": "نقاط الفوز",
    "1 point (turbo)": "نقطة واحدة (سريع)",
    "2 points (classic)": "نقطتان (كلاسيكي)",
    "3 points": "3 نقاط",
    "Sakura Blossom": "زهرة ساكورا",
    "Sakura Blossom (safe)": "زهرة ساكورا (آمنة)",
    "Fox Mask": "قناع الثعلب",
    "Cursed Fox Mask (trap)": "قناع الثعلب الملعون (فخ)",
    "Place": "ضع",
    "Place 1 coaster face-down": "ضع قرصاً واحداً مقلوباً",
    "Tap a coaster to place face-down": "اضغط على قرص لوضعه مقلوباً",
    "Waiting for everyone to place…": "بانتظار الجميع لوضع قرصهم…",
    "Your turn — stack a coaster or start bidding!": "دورك — ضع قرصاً إضافياً أو ابدأ المزايدة!",
    "All your coasters are stacked on the table!": "كل أقراصك موضوعة على الطاولة!",
    "Or bid how many safe blossoms you can flip:": "أو راهن كم زهرة آمنة يمكنك قلبها:",
    "Current Bid": "الرهان الحالي",
    "Start Bid": "ابدأ المزايدة",
    "Raise Bid": "ارفع الرهان",
    "Flip": "اقلب",
    "Flip!": "اقلب!",
    "Flipping": "جارٍ القلب",
    "Flip your own stack first!": "اقلب كومتك الخاصة أولاً!",
    "Challenger": "المتحدي",
    "Passed": "انسحب",
    "Out": "خارج اللعبة",
    "Bluff Won": "نجحت الخدعة!",
    "Trap Sprung": "انفجر الفخ!",
    "Challenge!": "تحدّي!",
    ". 2 to 8 players.": ". من 2 إلى 8 لاعبين.",

    /* === Forehead Mask === */
    "Who Am I? · Discord VC Edition": "من أنا؟ · إصدار ديسكورد",
    "Join Forehead Mask": "انضم إلى قناع الجبهة",
    "Put on a mask": "ارتدِ القناع",
    "Game version": "نوع اللعبة",
    "Game Mode": "وضع اللعبة",
    "👤 Which Character Am I?": "👤 أي شخصية أنا؟",
    "📺 Which Anime Am I?": "📺 أي أنمي أنا؟",
    "Which Character Am I?": "أي شخصية أنا؟",
    "Which Anime Am I?": "أي أنمي أنا؟",
    "🎬 Movies & Games": "🎬 أفلام وألعاب",
    "🦊 Animals & Objects": "🦊 حيوانات وأشياء",
    "🎲 Party Mix": "🎲 كوكتيل جماعي",
    "✨ Custom AI Topic": "✨ موضوع ذكاء اصطناعي مخصص",
    "AniList portraits · filter by genre": "صور شخصيات أنمي · تصفية بالتصنيف",
    "Official anime posters · filter by genre": "بوسترات أنمي رسمية · تصفية بالتصنيف",
    "Heroes, villains & pop-culture icons": "أبطال وأشرار وأيقونات مشهورة",
    "Classic Headbands party deck": "بطاقات حفلات كلاسيكية",
    "Characters, movies & objects mixed": "خليط شخصيات وأفلام وأشياء",
    "Type any fandom, sports, or inside joke": "اكتب أي أنمي أو رياضة أو نكتة خاصة",
    "Anime Genres": "تصنيفات الأنمي",
    "All Genres": "كل التصنيفات",
    "(All genres)": "(كل التصنيفات)",
    "Up to 4 genres at once": "حتى 4 تصنيفات معاً",
    "Action": "أكشن",
    "Adventure": "مغامرة",
    "Comedy": "كوميديا",
    "Drama": "دراما",
    "Fantasy": "خيال",
    "Horror": "رعب",
    "Mystery": "غموض",
    "Romance": "رومانسي",
    "Sci-Fi": "خيال علمي",
    "Slice of Life": "شريحة من الحياة",
    "Sports": "رياضة",
    "Supernatural": "خارق للطبيعة",
    "Thriller": "إثارة",
    "Who picks the masks?": "من يختار الأقنعة؟",
    "Auto Deal (AniList / AI)": "توزيع تلقائي (AniList / AI)",
    "Automatic posters, portraits & progressive hints": "بوسترات وصور وتلميحات تدريجية تلقائياً",
    "Friends Pick!": "اختيار الأصدقاء!",
    "Secretly write an identity + vibe for the player next to you": "اكتب سرّاً هوية وتلميحاً للاعب الذي بجانبك",
    "Mystery Hints (so nobody gets stuck)": "تلميحات تدريجية (حتى لا يعلق أحد)",
    "Helpful (3 hints)": "مساعد (3 تلميحات)",
    "Genre/Era, starting letter & big clue": "التصنيف والحقبة والحرف الأول وتلميح كبير",
    "Subtle (1 hint)": "خفيف (تلميح واحد)",
    "Only genre & era clue": "تلميح التصنيف والحقبة فقط",
    "Hardcore (Off)": "صعب (بدون تلميحات)",
    "Zero hints, pure Yes/No": "بدون تلميحات، أسئلة نعم/لا فقط",
    "Custom topic": "موضوع مخصص",
    "Hand out the masks": "وزّع الأقنعة",
    "Dealing the masks…": "جارٍ توزيع الأقنعة…",
    "Loading portraits, posters & hints.": "جارٍ تحميل الصور والبوسترات والتلميحات.",
    "Secret character, anime, or thing": "شخصية أو أنمي أو شيء سري",
    "Optional vibe / category hint": "تلميح فئة اختياري",
    "Stick it on their forehead": "ألصقه على جبهته",
    "Mask sealed!": "تم تثبيت القناع!",
    "Everyone can see your card except you. Ask yes/no questions until you work out who you are.": "الجميع يرى بطاقتك ما عداك. اسأل أسئلة نعم/لا حتى تعرف من أنت.",
    "Set up the table": "جهّز الطاولة",
    "Who picks the cards?": "من يختار البطاقات؟",
    "What kind of cards?": "ما نوع البطاقات؟",
    "Random cards": "بطاقات عشوائية",
    "The game deals everyone a card": "اللعبة توزّع بطاقة لكل لاعب",
    "Friends pick": "الأصدقاء يختارون",
    "You name the card for the next player": "أنت تختار بطاقة اللاعب التالي",
    "Anime characters": "شخصيات أنمي",
    "Anime series": "مسلسلات أنمي",
    "Movies & more": "أفلام وأكثر",
    "Movies, games, animals, things": "أفلام، ألعاب، حيوانات، أشياء",
    "Movies, games & more": "أفلام وألعاب وأكثر",
    "AI picks from any topic": "الذكاء الاصطناعي يختار من أي موضوع",
    "Genres": "التصنيفات",
    "All genres": "كل التصنيفات",
    "Clues": "التلميحات",
    "Start: pick each other's cards": "ابدأ: اختاروا بطاقات بعضكم",
    "Waiting for the host to start…": "بانتظار المضيف ليبدأ…",
    "Getting ideas ready…": "جارٍ تجهيز الأفكار…",
    "One moment.": "لحظة واحدة.",
    "You're watching this round": "أنت تشاهد هذه الجولة",
    "Pick a card for": "اختر بطاقة لـ",
    "Locked in ✓ You can still change it below.": "تم ✓ ما زال بإمكانك تغييرها بالأسفل.",
    "Give it": "أعطه إياها",
    "Ideas": "أفكار",
    "More ideas": "أفكار أخرى",
    "Type a name or tap an idea": "اكتب اسماً أو اختر فكرة",
    "Asked out loud": "سألت بصوتي",
    "Guess": "خمّن",
    "Said it out loud": "قلتها بصوتي",
    "Ask a question or guess": "اسأل سؤالاً أو خمّن",
    "Asking or guessing…": "يسأل أو يخمّن…",
    "Round over": "انتهت الجولة",
    "Maybe": "ربما",
    "YES": "نعم",
    "NO": "لا",
    "MAYBE": "ربما",
    "Is it right?": "هل هذا صحيح؟",
    "Guessing out loud": "يخمّن بصوته",
    "Everyone answered!": "الجميع أجاب!",
    "Next turn starts in a moment.": "الدور التالي يبدأ بعد لحظة.",
    "You can move on whenever you've heard enough.": "يمكنك المتابعة متى ما اكتفيت.",
    "Next turn →": "الدور التالي ←",
    "Your friends are checking your guess…": "أصدقاؤك يتحققون من تخمينك…",
    "One of them taps Right or Wrong.": "أحدهم يضغط صح أو خطأ.",
    "✓ Right": "✓ صح",
    "✕ Wrong": "✕ خطأ",
    "Who are you?": "من أنت؟",
    "Type it, or say it on voice and leave this empty.": "اكتبه، أو قله بصوتك واترك الخانة فارغة.",
    "I think I'm…": "أظن أنني…",
    "Ask one yes/no question. Type it, or just ask on voice.": "اسأل سؤال نعم/لا واحداً. اكتبه أو اسأله بصوتك.",
    "Type a question…": "اكتب سؤالاً…",
    "🎯 Guess who I am": "🎯 خمّن من أنا",
    "What you know": "ما تعرفه",
    "Another clue (−1 pt)": "تلميح آخر (−1 نقطة)",
    "Give up": "استسلم",
    "Card": "البطاقة",
    "Your questions": "أسئلتك",
    "🎙️ Asked out loud": "🎙️ سألت بصوتي",
    "Here's who everyone was": "هذه هويات الجميع",
    "👑 Got it": "👑 عرفها",
    "Gave up": "استسلم",
    "Didn't get it": "لم يعرفها",
    "Count as correct": "احسبها صحيحة",
    "See final scores": "النتائج النهائية",
    "Next round →": "الجولة التالية ←",
    "End game": "أنهِ اللعبة",
    "✓ They got it (count as correct)": "✓ عرفها (احسبها صحيحة)",
    "Their card:": "بطاقته:",
    "Answer for": "أجب عن",
    "That's you! Ask questions to find out.": "هذا أنت! اسأل لتعرف.",
    "Type a name first": "اكتب اسماً أولاً",
    "Topic saved": "تم حفظ الموضوع",
    "Am I a guy?": "هل أنا رجل؟",
    "Do I have powers?": "هل لدي قوى؟",
    "Am I a villain?": "هل أنا شرير؟",
    "Is it a shounen?": "هل هو شونين؟",
    "Did it come out after 2015?": "هل صدر بعد 2015؟",
    "Is it still airing?": "هل ما زال يُعرض؟",
    "Is it mostly action?": "هل هو أكشن غالباً؟",
    "Does it have romance?": "هل فيه رومانسية؟",
    "Am I a real person?": "هل أنا شخص حقيقي؟",
    "Am I an animal?": "هل أنا حيوان؟",
    "Am I from a game?": "هل أنا من لعبة؟",
    "Am I famous?": "هل أنا مشهور؟",
    "Am I a thing?": "هل أنا شيء؟",
    "Am I from after 2000?": "هل أنا من بعد 2000؟",
    "Waiting for the host…": "بانتظار المضيف…",
    "Who am I?": "من أنا؟",
    "Only others can see your mask!": "الآخرون فقط يرون قناعك!",
    "Your turn — Ask 1 question or Guess!": "دورك — اسأل سؤالاً واحداً أو خمّن!",
    "Choosing 1 question or taking a guess…": "يختار سؤالاً واحداً أو يخمن هويته…",
    "💬 Ask 1 Question": "💬 اسأل سؤالاً واحداً",
    "🎯 Guess Who I Am": "🎯 خمّن من أنا",
    "🎙️ Asked out loud on Discord VC": "🎙️ سألت بصوتي في ديسكورد",
    "Asked out loud on Discord voice": "سُئل صوتياً في ديسكورد",
    "Ask": "اسأل",
    "Ask a Yes/No Question": "اسأل سؤال نعم/لا",
    "Take a Guess": "خمّن هويتك",
    "Lock Guess!": "تأكيد التخمين!",
    "Type your 1 Yes/No question for this turn…": "اكتب سؤال نعم/لا واحد لهذا الدور…",
    "Type the character or anime name…": "اكتب اسم الشخصية أو الأنمي…",
    "Live answers:": "الإجابات المباشرة:",
    "✓ Yes": "✓ نعم",
    "✕ No": "✕ لا",
    "≈ Kinda": "≈ نوعاً ما",
    "Yes": "نعم",
    "No": "لا",
    "Kinda": "نوعاً ما",
    "Got it → Next player": "فهمت ← اللاعب التالي",
    "Unlock Hint": "افتح تلميحاً",
    "Unlock Hint 1 (Genre & Era)": "افتح التلميح 1 (التصنيف والحقبة)",
    "Unlock Hint 2 (Letters)": "افتح التلميح 2 (الحروف)",
    "Unlock Hint 3 (Big Clue)": "افتح التلميح 3 (تلميح كبير)",
    "Want to help?": "تريد المساعدة؟",
    "Send hint": "إرسال تلميح",
    "Give Nudge": "أرسل تلميحاً",
    "Optional 1–2 word hint…": "تلميح اختياري من كلمة أو كلمتين…",
    "A friend sent you a 1-word hint!": "أرسل لك صديق تلميحاً سريعاً!",
    "Unmasked ✓": "تم كشف القناع ✓",
    "Unmasked! You nailed it!": "كشفت هويتك! أحسنت!",
    "Masks off!": "ارفعوا الأقنعة!",
    "Reveal all masks": "كشف كل الأقنعة",
    "✓ Award Correct": "✓ اعتبارها صحيحة",
    "Award Correct ✓": "اعتبارها صحيحة ✓",
    "✓ Count as Correct (Typo / Alias)": "✓ احتسابها صحيحة (خطأ إملائي / لقب)",
    "Award correct (for typos or voice guesses)": "احتساب إجابة صحيحة (للأخطاء الإملائية أو الصوت)",
    "Misspellings? The host can always count close answers as correct!": "خطأ إملائي؟ يستطيع المضيف دائماً احتساب الإجابات القريبة كصحيحة!",
    "— didn't auto-match.": "— لم تتطابق تلقائياً.",
    "guessed": "خمّن",
    "End Turn": "إنهاء الدور",
    "Turn": "دور",
    "1 round": "جولة واحدة",
    "2 rounds": "جولتان",
    "3 rounds": "3 جولات",
    "5 rounds": "5 جولات",
    "Am I a hero?": "هل أنا بطل؟",
    "Am I alive?": "هل أنا على قيد الحياة؟",
    "Am I animated?": "هل أنا شخصية كرتونية/أنمي؟",
    "Am I from a Shounen?": "هل أنا من أنمي شونين؟",
    "Am I from a movie?": "هل أنا من فيلم؟",
    "Am I human?": "هل أنا بشري؟",
    "Am I the main character?": "هل أنا البطل الرئيسي؟",
    "Do I have superpowers?": "هل لدي قوى خارقة؟",
    "Do I use a weapon?": "هل أستخدم سلاحاً؟",
    "Do I use electricity?": "هل أستخدم الكهرباء؟",
    "Does it have superpowers?": "هل فيه قوى خارقة؟",
    "Can you eat me?": "هل يمكن أكلي؟",
    "Found inside a house?": "هل أوجد داخل المنزل؟",
    "From after 2000?": "هل صدر بعد عام 2000؟",
    "Is it a Shounen?": "هل هو أنمي شونين؟",
    "Is it a movie?": "هل هو فيلم؟",
    "Is it an Action anime?": "هل هو أنمي أكشن؟",
    "Over 50 episodes?": "هل يتجاوز 50 حلقة؟",
    "Released after 2015?": "هل صدر بعد عام 2015؟",
    "Smaller than a backpack?": "هل أنا أصغر من حقيبة ظهر؟",
    "e.g. Anime villain, 2000s anime, Kitchen item": "مثال: شرير أنمي، أنمي من الألفينات، أداة مطبخ",
    "e.g. One Piece characters, Football players, Pokemon, Video Games": "مثال: شخصيات ون بيس، لاعبو كرة قدم، بوكيمون، ألعاب",
    "e.g. Satoru Gojo, Death Note, Shrek, Toaster": "مثال: غوجو ساتورو، ديث نوت، شريك، محمصة خبز",

    /* === Guess the Silhouette === */
    "Join Guess the Silhouette": "انضم إلى خمّن الظل",
    "Join quiz": "انضم للاختبار",
    "Race to spot clearing anime silhouettes, play Higher or Lower on AniList popularity, or battle in AI speed trivia!": "سابق أصدقاءك في كشف ظلال شخصيات الأنمي، أو العب أعلى أم أقل، أو تحدى في أسئلة السرعة!",
    "Setting up the shadow screen…": "جارٍ تجهيز شاشة التحدي…",
    "Loading characters and questions.": "جارٍ تحميل الشخصيات والأسئلة.",
    "Silhouette Reveal": "كشف الظل",
    "Anime portraits clear from shadow, blur, or zoom!": "تتضح صور شخصيات الأنمي تدريجياً من الظل أو الضبابية أو التكبير!",
    "Higher or Lower": "أعلى أم أقل",
    "Which anime character has more AniList favourites?": "أي شخصية أنمي لديها معجبون أكثر على AniList؟",
    "Speed Trivia": "أسئلة السرعة",
    "Fast 4-choice trivia on anime, pop culture, food, or custom AI topic.": "أسئلة سريعة من 4 خيارات عن الأنمي والثقافة والطعام أو موضوع مخصص.",
    "Reveal effect": "تأثير الكشف",
    "Mix": "متنوع",
    "Shadow": "ظل",
    "Shadow Silhouette": "ظل داكن",
    "Blur": "ضبابي",
    "Clearing Blur": "ضبابية تتلاشى",
    "Zoom": "تكبير",
    "Zoom Out": "تكبير متراجع",
    "Food": "طعام",
    "Pop culture": "ثقافة عامة",
    "Custom trivia topic": "موضوع الأسئلة المخصص",
    "Seconds per question": "الثواني لكل سؤال",
    "Who is this character?": "من هذه الشخصية؟",
    "Who is more popular?": "من الأكثر شهرة؟",
    "Pick who has more AniList favourites!": "اختر من لديه معجبون أكثر على AniList!",
    "Type character name…": "اكتب اسم الشخصية…",
    ". Works solo or up to 12 friends!": ". تعمل فردياً أو حتى 12 صديقاً!",
    "e.g. One Piece arcs, Marvel movies, Football": "مثال: آركات ون بيس، أفلام مارفل، كرة القدم",

    /* === Spectrum Dial === */
    "Join Spectrum Dial": "انضم إلى مؤشر الطيف",
    "The Psychic gives one clue for a hidden spot on a spectrum. Slide the dial to match their mind!": "يعطي العرّاف تلميحاً واحداً لموضع مخفي على المقياس. حرّك المؤشر لتقرأ أفكاره!",
    "Spectrum pack": "حزمة المقاييس",
    "Spectrum dial": "مؤشر الطيف",
    "Everyday": "يومي",
    "Custom spectrum theme": "موضوع المقاييس المخصص",
    "Clue timer": "مؤقت التلميح",
    "Guess timer": "مؤقت التخمين",
    "Preparing spectra…": "جارٍ تجهيز المقاييس…",
    "Give a clue": "أعطِ تلميحاً",
    "Send clue": "إرسال التلميح",
    "Skip clue": "تخطي التلميح",
    "HIDDEN TARGET": "الهدف المخفي",
    "One clue pointing at the golden target…": "تلميح واحد يشير إلى الهدف الذهبي…",
    "Aim them at the golden +4 bullseye without naming the sides.": "وجّههم نحو الهدف الذهبي (+4) دون ذكر طرفي المقياس.",
    "Waiting for the Psychic's clue…": "بانتظار تلميح العرّاف…",
    "Slide the dial!": "حرّك المؤشر!",
    "Watch them guess!": "شاهد تخميناتهم!",
    "Dial locked!": "تم تثبيت المؤشر!",
    "· Your guess is locked (you can still adjust)": "· تم تثبيت تخمينك (لا يزال بإمكانك التعديل)",
    "Reveal dial": "اكشف المؤشر",
    "Open the fan": "افتح المؤشر",
    "Target revealed!": "تم كشف الهدف!",
    "Next Psychic": "العرّاف التالي",
    ". Need at least 2 players.": ". تحتاج لاعبين اثنين على الأقل.",
    "e.g. Video games, School life, Pakistani food": "مثال: ألعاب الفيديو، حياة المدرسة، الأكلات الشعبية",

    /* === Caption Clash === */
    "Join Caption Clash": "انضم إلى معركة التعليقات",
    "Take the stage": "اصعد للمسرح",
    "Write the funniest answer to unhinged prompts, go head-to-head for the room's votes, and let the AI roast the losers!": "اكتب أطرف رد على مواقف مجنونة، تنافسوا على أصوات الغرفة، ودع الذكاء الاصطناعي يقصف الخاسرين!",
    "Prompt pack": "حزمة المواقف",
    "Discord & Party": "ديسكورد وحفلات",
    "Custom prompt theme": "موضوع المواقف المخصص",
    "Write time": "وقت الكتابة",
    "Warming up the mic…": "جارٍ تجهيز المايك…",
    "Write your funniest answers": "اكتب أطرف إجاباتك",
    "Type your punchline…": "اكتب ردّك المضحك…",
    "Type a joke first!": "اكتب نكتة أولاً!",
    "Saved! You can still tweak it.": "تم الحفظ! لا يزال بإمكانك التعديل.",
    "Start voting": "ابدأ التصويت",
    "Reveal votes": "اكشف الأصوات",
    "2× DOUBLE POINTS": "نقاط مضاعفة ×2",
    "· 2× DOUBLE POINTS": "· نقاط مضاعفة ×2",
    "UNANIMOUS SWEEP!": "اكتساح بالإجماع!",
    "Watching this round": "تشاهد هذه الجولة",
    ". Best with 3+ players!": ". الأفضل مع 3 لاعبين فأكثر!",
    "e.g. Inside jokes about our server, Dragon Ball, School": "مثال: نكت سيرفرنا، دراغون بول، المدرسة",

    /* === Forged Brush === */
    "Join Forged Brush": "انضم إلى الفرشاة المزوّرة",
    "Sit at the easel": "اجلس أمام اللوحة",
    "Pick up a brush": "التقط فرشاة",
    "Set up the gallery": "جهّز المرسم",
    "Prepare the canvas": "جهّز اللوحة",
    "Start painting now": "ابدأ الرسم الآن",
    "Mixing the inks": "جارٍ خلط الألوان",
    "Clueless Forger": "مزوّر لا يعلم شيئاً",
    "The Forger sees only the category and improvises strokes to blend in": "يرى المزوّر الفئة فقط ويرتجل خطوطاً ليندمج مع الباقين",
    "Decoy Forger": "مزوّر بموضوع مشابه",
    "The Forger gets a similar subject and doesn't know they're the Forger": "يحصل المزوّر على موضوع مشابه ولا يعرف أنه المزوّر",
    "Forgers": "عدد المزوّرين",
    "Subjects": "المواضيع",
    "Describe what to draw": "صف ما تريد رسمه",
    "Strokes each": "الخطوط لكل لاعب",
    "1 stroke": "خط واحد",
    "2 strokes": "خطّان",
    "3 strokes": "3 خطوط",
    "Time per stroke": "وقت كل خط",
    "Animals": "حيوانات",
    "Objects": "أشياء",
    "Places": "أماكن",
    "Movies & TV": "أفلام ومسلسلات",
    "Movies and TV": "أفلام ومسلسلات",
    "Your secret scroll": "بطاقتك السرية",
    "Hide your screen, then tap to open.": "أخفِ شاشتك ثم اضغط للفتح.",
    "Tap to open": "اضغط للفتح",
    "You are the Forger": "أنت المزوّر!",
    "You were the Forger": "كنت أنت المزوّر",
    "The Forger": "المزوّر",
    "FORGER": "المزوّر",
    "Innocent": "بريء",
    "Got it · Ready to paint": "فهمت · جاهز للرسم",
    "Draw together": "ارسموا معاً",
    "Your brushstroke": "دورك في الرسم",
    "Brush size": "حجم الفرشاة",
    "Thin": "رفيع",
    "Medium": "متوسط",
    "Bold": "عريض",
    "Draw ONE continuous line on the paper, then lock it in.": "ارسم خطاً واحداً متصلاً على اللوحة ثم ثبّته.",
    "Happy with that stroke?": "راضٍ عن هذا الخط؟",
    "Tap Lock stroke to keep it, or Redraw to try again.": "اضغط «تثبيت الخط» للاحتفاظ به أو «إعادة الرسم» للمحاولة مجدداً.",
    "Lock stroke": "تثبيت الخط",
    "Locking…": "جارٍ التثبيت…",
    "Redraw": "إعادة الرسم",
    "Skip this stroke": "تخطي هذا الخط",
    "Tap to peek at your subject": "اضغط لإلقاء نظرة على الموضوع",
    "Watch closely—every artist only gets one continuous stroke per turn.": "راقب جيداً — لكل رسام خط واحد متصل فقط في كل دور.",
    "Inspect the painting": "افحص اللوحة",
    "All strokes": "كل الخطوط",
    "Tap any artist below to spotlight only their strokes.": "اضغط على أي رسام بالأسفل لإبراز خطوطه فقط.",
    "Tap any artist to spotlight their strokes.": "اضغط على أي رسام لإبراز خطوطه.",
    "Who drew something suspicious? Use the artist chips or Replay, then debate in chat.": "من رسم خطاً مشبوهاً؟ استخدم أسماء الرسامين أو إعادة العرض ثم تناقشوا!",
    "No strokes to replay yet": "لا توجد خطوط لإعادة عرضها بعد",
    "Spot the Forger": "اكشف المزوّر",
    "The gallery's verdict": "حكم المرسم",
    "Accused artist": "الرسام المتّهم",
    "No one was accused": "لم يُتّهم أحد",
    "The vote split. The Forger slips away cleanly.": "توزعت الأصوات. أفلت المزوّر بنجاح!",
    "Busted!": "مكشوف!",
    "Caught! Now they get one last guess at the secret subject.": "تم كشفه! الآن لديه محاولة أخيرة لتخمين الموضوع السري.",
    "The Forger is guessing": "المزوّر يخمّن الآن",
    "Last chance": "الفرصة الأخيرة",
    "What were they drawing?": "ماذا كانوا يرسمون؟",
    "Type your guess": "اكتب تخمينك",
    "Lock in guess": "تثبيت التخمين",
    "Skip the guess": "تخطي التخمين",
    "Last guess:": "آخر تخمين:",
    "The real subject": "الموضوع الحقيقي",
    "The Forger's decoy": "موضوع المزوّر المموّه",
    "The Forger had": "كان لدى المزوّر",
    "The Forger fooled everyone": "خدع المزوّر الجميع!",
    "Caught, but stole the subject!": "انكشف، لكنه سرق الموضوع!",
    "The artists win this round": "فاز الرسامون بهذه الجولة!",
    "Wrong artist! The real Forger fooled the room.": "رسام خاطئ! خدع المزوّر الحقيقي الجميع.",
    "AI critic": "ناقد الذكاء الاصطناعي",
    "The AI art critic is studying the painting…": "ناقد الذكاء الاصطناعي يتأمل اللوحة…",
    "Gallery of the night": "معرض الليلة",
    "Final gallery": "المعرض النهائي",
    "Gallery closed": "أُغلق المعرض",
    "Save PNG": "حفظ كصورة PNG",
    "Spectating this round": "تشاهد هذه الجولة",
    "You joined mid-round, so you'll watch this one and join next round.": "انضممت وسط الجولة، لذا ستشاهد هذه وتدخل في الجولة القادمة.",
    "The host starts when everyone is ready.": "يبدأ المضيف عندما يستعد الجميع.",
    "Your ink": "لون حبرك",
    "Ink": "الحبر",
    "No word": "بدون كلمة",
    "no subject": "بدون موضوع",
    "(or tap it in the header). Need at least 3 artists.": "(أو اضغط عليه بالأعلى). تحتاج 3 رسامين على الأقل.",

    /* === Broken Scroll === */
    "Join Broken Scroll": "انضم إلى اللفافة المكسورة",
    "Set up the relay": "جهّز التتابع",
    "Start the scrolls": "ابدأ اللفافات",
    "Write a prompt, pass the scroll, draw what you read, guess what you see—then watch every scroll derail in the reveal theater.": "اكتب جملة، مرّر اللفافة، ارسم ما تقرأ، خمّن ما ترى — ثم شاهد التحولات المضحكة في مسرح الكشف.",
    "Classic Telephone": "هاتف الرسم الكلاسيكي",
    "Write → Draw → Guess → Draw. Watch prompts mutate wildly.": "كتابة ← رسم ← تخمين ← رسم. شاهد الجمل تتحوّل بجنون!",
    "Speed Chaos": "فوضى السرعة",
    "45s to draw, 20s to guess. Pure frantic panic.": "45 ثانية للرسم و20 للتخمين. ذعر كامل!",
    "Memory Knock-Off": "نسخ من الذاكرة",
    "Stare at the last drawing for 7 seconds, then redraw it from memory!": "حدّق بالرسمة السابقة 7 ثوانٍ ثم أعد رسمها من الذاكرة!",
    "Scroll length": "طول اللفافة",
    "Auto (everyone)": "تلقائي (الجميع)",
    "4 steps (quick)": "4 خطوات (سريع)",
    "6 steps": "6 خطوات",
    "8 steps (long)": "8 خطوات (طويل)",
    "Draw time": "وقت الرسم",
    "Drawing time": "وقت الرسم",
    "Write / Guess time": "وقت الكتابة / التخمين",
    "Scrolls in motion": "اللفافات تدور الآن",
    "Start your scroll": "ابدأ لفافتك",
    "Write a funny prompt": "اكتب جملة مضحكة",
    "Something hilarious for the next person to draw:": "شيء مضحك ليرسمه الشخص التالي:",
    "✨ Inspire me": "✨ أعطني فكرة",
    "Inspire me": "أعطني فكرة",
    "Type something first!": "اكتب شيئاً أولاً!",
    "Draw this prompt": "ارسم هذه الجملة",
    "Draw something hilarious!": "ارسم شيئاً مضحكاً!",
    "Start drawing": "ابدأ الرسم",
    "What did they draw?": "ماذا رسموا؟",
    "Describe this drawing": "صف هذه الرسمة",
    "Describe this masterpiece in one line:": "صف هذه التحفة في سطر واحد:",
    "The previous artist ran out of time! Make up a wild caption anyway.": "نفد وقت الرسام السابق! اخترع تعليقاً مجنوناً على أي حال.",
    "Study the picture, then recreate it!": "احفظ الصورة ثم أعد رسمها!",
    "Redraw from memory!": "أعد الرسم من الذاكرة!",
    "Redrawn from memory": "مُعاد رسمها من الذاكرة",
    "Drawing submitted!": "تم إرسال الرسمة!",
    "Keep editing": "متابعة التعديل",
    "I'm done!": "انتهيت!",
    "End step now": "إنهاء الخطوة الآن",
    "Unroll a scroll": "افتح لفافة",
    "Next scroll": "اللفافة التالية",
    "Auto-play": "تشغيل تلقائي",
    "Pause auto": "إيقاف التلقائي",
    "Original prompt": "الجملة الأصلية",
    "Started as": "بدأت كـ",
    "Ended as": "انتهت كـ",
    "Drew it": "رسمها",
    "Guessed it": "خمّنها",
    "No drawing": "لا توجد رسمة",
    "Ran out of time to draw!": "نفد وقت الرسم!",
    "(ran out of time)": "(نفد الوقت)",
    "All scrolls unrolled": "فُتحت كل اللفافات",
    "Gallery of Broken Scrolls": "معرض اللفافات المكسورة",
    "Full gallery": "المعرض الكامل",
    "Replay in theater": "إعادة العرض في المسرح",
    "Save Comic Strip PNG": "حفظ الشريط القصصي PNG",
    "Save Strip PNG": "حفظ الشريط PNG",
    "Building comic strip PNG…": "جارٍ إنشاء صورة الشريط القصصي…",
    "AI Scroll Critic": "ناقد اللفافات الذكي",
    "AI Scroll Critic's Pick": "اختيار ناقد الذكاء الاصطناعي",
    "The host starts when everyone is here.": "يبدأ المضيف عند حضور الجميع.",
    "You joined mid-game—sit tight and watch the reveal show when they finish!": "انضممت وسط اللعبة — استمتع بمشاهدة عرض الكشف عند انتهائهم!",
    "Brush": "فرشاة",
    "Eraser": "ممحاة",
    "Fill": "تعبئة",
    "Colour": "اللون",
    "Any colour": "أي لون",
    "(or tap it in the header). Best with 4+ friends!": "(أو اضغط عليه بالأعلى). الأفضل مع 4 أصدقاء فأكثر!",

    /* === Imposter === */
    "Everyone gets the same secret word except one. Give a clue, find the fake, and don't give yourself away.": "يحصل الجميع على نفس الكلمة السرية عدا واحد. أعطِ تلميحاً، اكشف المحتال، ولا تفضح نفسك.",
    "You'll pick the mode, words and timers in the lobby.": "ستختار الوضع والكلمات والمؤقتات في الردهة.",
    "Set up the game": "جهّز اللعبة",
    "Hand out the files": "وزّع الملفات",
    "Sealing the envelopes": "جارٍ ختم الملفات السرية",
    "Undercover": "متخفّي",
    "The imposter gets a similar word and doesn't know they're the imposter": "يحصل المحتال على كلمة مشابهة ولا يعرف أنه المحتال",
    "Clueless": "لا يعلم الكلمة",
    "The imposter knows, gets no word, only the category": "يعرف المحتال دوره ولا يحصل على كلمة بل الفئة فقط",
    "Imposters": "عدد المحتالين",
    "Clues each": "التلميحات لكل لاعب",
    "1 clue": "تلميح واحد",
    "2 clues": "تلميحان",
    "3 clues": "3 تلميحات",
    "Time per clue": "وقت كل تلميح",
    "Special roles": "أدوار خاصة",
    "Roles go to random crew members, and only once there are enough players. Not every role shows up every round.": "تُوزّع الأدوار عشوائياً على الفريق عند توفر عدد كافٍ من اللاعبين.",
    "Jester": "المهرّج",
    "The Jester": "المهرّج",
    "Wants to be voted out": "يريد أن يُطرد بالتصويت",
    "Detective": "المحقّق",
    "Checks one player in secret": "يفحص لاعباً واحداً سرّاً",
    "Accomplice": "الشريك",
    "Knows the imposter": "يعرف المحتال",
    "Lovers": "العاشقان",
    "Lover": "عاشق",
    "Two crew who know each other": "لاعبان من الفريق يعرفان بعضهما",
    "Jobs": "مهن",
    "Describe the words you want": "صف الكلمات التي تريدها",
    "Your envelope": "ملفك السري",
    "Shield your screen, then open it.": "أخفِ شاشتك ثم افتحه.",
    "The secret word": "الكلمة السرية",
    "Your part": "دورك",
    "You are the imposter": "أنت المحتال!",
    "You're the imposter": "أنت المحتال!",
    "You were the imposter": "كنت أنت المحتال",
    "There's no word for you. The category is": "لا توجد كلمة لك. الفئة هي",
    ". Listen to the clues, blend in, and work out the word.": ". استمع للتلميحات واندمج لتكتشف الكلمة.",
    "You had no word.": "لم تكن لديك كلمة.",
    "Got it. Close the file": "فهمت. أغلق الملف",
    "Start the clues now": "ابدأ التلميحات الآن",
    "Your clue": "تلميحك",
    "One word or a few": "كلمة واحدة أو بضع كلمات",
    "Pin it to the board": "ثبّته على اللوحة",
    "Give one short clue. Don't say the word.": "أعطِ تلميحاً قصيراً دون ذكر الكلمة.",
    "Clues go up on the board as people give them.": "تظهر التلميحات على اللوحة مع تقديمها.",
    "Argue it out. Flag any hint that gave the word away. The vote opens when the timer ends.": "تناقشوا! أبلغوا عن أي تلميح فاضح. يفتح التصويت بانتهاء المؤقت.",
    "Too obvious": "واضح جداً",
    "This hint gave the word away": "هذا التلميح كشف الكلمة",
    "Detective: check one player": "المحقّق: افحص لاعباً واحداً",
    "Only you see the answer. You get one check per round.": "أنت فقط ترى النتيجة. لديك فحص واحد في الجولة.",
    "Your check": "نتيجة فحصك",
    "is the imposter.": "هو المحتال.",
    "is not the imposter.": "ليس المحتال.",
    "Name the imposter": "سمّ المحتال",
    "Who's the fake?": "من هو المحتال؟",
    "Accused": "المتّهم",
    "Nobody was accused": "لم يُتّهم أحد",
    "The vote was split. The imposter slips away into the night.": "توزعت الأصوات. أفلت المحتال!",
    "Busted": "مكشوف",
    "Caught. But they get one last guess at the word.": "انكشف! لكنه يحصل على محاولة أخيرة لتخمين الكلمة.",
    "The imposter is guessing": "المحتال يخمّن الآن",
    "Final answer": "الإجابة الأخيرة",
    "The crew's word": "كلمة الفريق",
    "The imposter's word": "كلمة المحتال",
    "The imposter had": "كان لدى المحتال",
    "The crew wins this round": "فاز الفريق بهذه الجولة!",
    "The imposter got away": "هرب المحتال!",
    "Caught, but stole the word": "انكشف، لكنه خمّن الكلمة!",
    "The Jester fooled you all": "خدعكم المهرّج جميعاً!",
    "The Jester wanted this. Everyone who voted for them got played.": "هذا ما أراده المهرّج! كل من صوّت ضده وقع في الفخ.",
    "Wrong person. The real imposter is still out there.": "شخص خاطئ! المحتال الحقيقي لا يزال طليقاً.",
    "You caught the accomplice, but the real imposter is still out there.": "قبضتم على الشريك، لكن المحتال الحقيقي لا يزال طليقاً.",
    "Best mask of the night": "أفضل متخفٍّ في الليلة",
    "Every round": "كل الجولات",
    "The fox": "المحتال",
    "· clueless": "· بدون كلمة",
    ". You need at least 3 players.": ". تحتاج 3 لاعبين على الأقل.",
    "The AI is reading everyone's clues…": "الذكاء الاصطناعي يقرأ تلميحات الجميع…",

    /* === Werewolf === */
    "Take a seat at the table. Someone here is a wolf. Find them before they find you.": "اجلس حول الطاولة. بينكم مستذئب — اكشفوه قبل أن يصطادكم!",
    "Set the table": "جهّز الطاولة",
    "Sit down": "اجلس",
    "There's a free seat": "يوجد مقعد شاغر",
    "Evil team size": "حجم فريق الشر",
    "Good": "الخير",
    "Evil": "الشر",
    "Good team": "فريق الخير",
    "Evil team": "فريق الشر",
    "The host deals the cards when everyone is seated.": "يوزّع المضيف البطاقات عند جلوس الجميع.",
    "Ready when the host is": "جاهزون بانتظار المضيف",
    "The cards are dealt": "تم توزيع البطاقات",
    "Keep it secret": "أبقِه سراً",
    "Hide your screen, then tap the card. Night falls when everyone is ready.": "أخفِ شاشتك ثم اضغط على البطاقة. يحل الليل عند استعداد الجميع.",
    "Tap to reveal": "اضغط للكشف",
    "I've memorized it": "حفظت دوري",
    "Night": "الليل",
    "Night falls.": "يحلّ الليل.",
    "Dawn": "الفجر",
    "Day": "النهار",
    "Start the night": "ابدأ الليل",
    "End the night": "أنهِ الليل",
    "Talk it out": "تناقشوا",
    "Accuse, defend, bluff. The vote opens when the clock runs out.": "اتّهم، دافع، اخدع. يبدأ التصويت عند انتهاء الوقت.",
    "The vote": "التصويت",
    "Point the finger.": "وجّه أصابع الاتهام.",
    "Nobody tonight": "لا أحد الليلة",
    "Not tonight": "ليس الليلة",
    "Nobody was voted out": "لم يُطرد أحد بالتصويت",
    "VOTED OUT": "طُرد بالتصويت",
    "KILLED": "قُتل",
    "SURVIVED": "نجا",
    "Survived": "نجا",
    "Revived": "عادت له الحياة",
    "Role hidden": "الدور مخفي",
    "IS EVIL": "من فريق الشر",
    "is Good": "من فريق الخير",
    "Your vision": "رؤيتك",
    "Your visions": "رؤاك",
    "The Seer's visions": "رؤى العرّاف",
    "Choose your prey.": "اختر فريستك.",
    "Peer into a soul.": "اكشف روح أحدهم.",
    "Protect someone.": "احمِ أحدهم.",
    "Raise the dead.": "أعِد ميتاً للحياة.",
    "Strike from the shadows.": "اضرب من الظلال.",
    "Who's suspicious?": "من المشبوه؟",
    "Your power is gone tonight.": "قوتك معطّلة الليلة.",
    "Your vote counts twice.": "صوتك يُحسب مرتين.",
    "Keep a straight face.": "حافظ على هدوئك.",
    "Protect an ally from today's vote (once per game)": "احمِ حليفاً من تصويت اليوم (مرة واحدة في اللعبة)",
    "Your dark charm protects": "تعويذتك تحمي",
    "from today's vote.": "من تصويت اليوم.",
    "The village wins": "فازت القرية!",
    "The whole evil team has been found.": "تم كشف جميع الأشرار!",
    "Evil wins": "فاز فريق الشر!",
    "The evil team took over the village.": "سيطر فريق الشر على القرية.",
    "How it went": "كيف جرت اللعبة",
    "This game:": "في هذه اللعبة:",
    "Prank awards": "جوائز المقالب",
    "Biggest troublemaker": "أكبر مشاغب",
    "Most pranked": "الأكثر تعرضاً للمقالب",
    "You are a ghost. You can see every role, so no spoilers out loud.": "أنت شبح الآن. ترى جميع الأدوار فلا تحرق اللعبة بصوتك!",
    "You joined mid-game, so you're watching this one.": "انضممت وسط اللعبة، لذا تشاهد هذه الجولة.",
    "The village sleeps. You watch from beyond.": "القرية نائمة وأنت تراقب من بعيد.",
    "Ghosts don't vote. Watch the arrows fly.": "الأشباح لا تصوّت. شاهد السهام تتطاير!",
    "Their role stays a secret until the game ends.": "يبقى دوره سراً حتى نهاية اللعبة.",

    /* === Draw It === */
    "The AI picks what everyone draws. Beat the clock alone or as a team, then friends and the AI score every drawing.": "يختار الذكاء الاصطناعي ما سيرسمه الجميع. تسابقوا مع الوقت فردياً أو كفريق ثم يقيّمكم الأصدقاء والذكاء الاصطناعي.",
    "How this game works": "كيف تعمل هذه اللعبة",
    "What do people draw?": "ماذا سيرسم اللاعبون؟",
    "Tell the AI what to make you draw": "أخبر الذكاء الاصطناعي بما تريد رسمه",
    "Describe what you want people to draw, or pick a category.": "صف ما تريد رسمه أو اختر فئة.",
    "Play as": "العب كـ",
    "Solo": "فردي",
    "Everyone draws their own picture": "كل لاعب يرسم صورته الخاصة",
    "Teams, shared canvas": "فرق، لوحة مشتركة",
    "Teammates draw on one shared canvas, live": "يرسم أعضاء الفريق معاً على لوحة واحدة مباشرة",
    "Scored by": "التقييم بواسطة",
    "Who scores the drawings": "من يقيّم الرسومات",
    "The AI, out of 10": "الذكاء الاصطناعي، من 10",
    "It looks at every drawing, scores it out of 10 and roasts it": "ينظر لكل رسمة ويمنحها درجة من 10 ويقصفها!",
    "The players": "اللاعبون",
    "The players, out of 10 with comments": "اللاعبون، من 10 مع تعليقات",
    "Everyone rates the others out of 10 and leaves a comment. The AI still adds a roast.": "يقيّم الجميع رسومات الآخرين من 10 مع تعليق، ويضيف الذكاء الاصطناعي قصفه.",
    "Everyday objects": "أشياء يومية",
    "Flags": "أعلام دول",
    "Funny situations": "مواقف مضحكة",
    "Places and landmarks": "أماكن ومعالم",
    "Friday draw-off": "تحدي رسم الجمعة",
    "Shuffle": "خلط",
    "The AI is picking what you'll draw…": "الذكاء الاصطناعي يختار ما سترسمونه…",
    "Go! Start drawing": "انطلق! ابدأ الرسم",
    "Draw this": "ارسم هذا",
    "Drawing": "جارٍ الرسم",
    "Drawing tools": "أدوات الرسم",
    "Tools": "الأدوات",
    "Close tools": "إغلاق الأدوات",
    "Full screen": "ملء الشاشة",
    "Size": "الحجم",
    "Opacity": "الشفافية",
    "Pick": "التقاط",
    "Colours you used": "الألوان التي استخدمتها",
    "Brush (B)": "فرشاة (B)",
    "Eraser (E)": "ممحاة (E)",
    "Fill bucket (G)": "تعبئة (G)",
    "Pick a colour from the drawing (I)": "التقاط لون (I)",
    "Undo (Ctrl+Z)": "تراجع (Ctrl+Z)",
    "Redo (Ctrl+Y)": "إعادة (Ctrl+Y)",
    "I'm done": "انتهيت",
    "We're done": "انتهينا",
    "Update my drawing": "تحديث رسمتي",
    "Drawing submitted": "تم إرسال الرسمة",
    "Submitted. You can keep drawing and update it until time's up.": "تم الإرسال. يمكنك المتابعة والتحديث حتى انتهاء الوقت.",
    "Your team's drawing is in": "تم تسليم رسمة فريقك",
    "End drawing now": "إنهاء الرسم الآن",
    "End rating now": "إنهاء التقييم الآن",
    "Start next round now": "ابدأ الجولة التالية الآن",
    "Rate every drawing": "قيّم كل رسمة",
    "All rounds are done. Give each drawing a score out of 10. Leave a comment if you want: a roast or a compliment. Names stay hidden until the reveal.": "انتهت كل الجولات! امنح كل رسمة درجة من 10 واترك تعليقاً إن أردت. تبقى الأسماء مخفية حتى الكشف.",
    "Leave a roast or a compliment (optional)": "اترك تعليقاً أو قصفاً (اختياري)",
    "Pick a score first": "اختر درجة أولاً",
    "Done rating": "انتهيت من التقييم",
    "This is yours. Sit tight.": "هذه رسمتك. استرح قليلاً!",
    "No score": "بدون تقييم",
    "no comment": "بدون تعليق",
    "Empty": "فارغة",
    "No drawings this round.": "لا توجد رسومات في هذه الجولة.",
    "Here it comes…": "ها هي قادمة…",
    "Best of this round": "أفضل رسمة في الجولة",
    "Every drawing": "كل الرسومات",
    "The host moves the show along": "يحرّك المضيف العرض للأمام",
    "Then the showcase starts.": "ثم يبدأ عرض الرسومات.",
    "Results come at the end, after every round.": "تظهر النتائج في النهاية بعد كل الجولات.",
    "Crown the winner": "تتويج الفائز",
    "You're not on a team this round. Watch and get ready for the next one.": "لست في فريق هذه الجولة. شاهد واستعد للقادمة.",
    "No AI that can see pictures is set up on this server, so AI scoring and roasts will not work.": "لا يوجد نموذج ذكاء اصطناعي للصور على هذا الخادم، لذا التقييم بالذكاء الاصطناعي غير متاح.",

    /* === Tier List === */
    "Rank anime, characters, movies or anything else with friends. Then the boards are revealed and the AI roasts your taste.": "رتّب الأنمي أو الشخصيات أو الأفلام أو أي شيء مع أصدقائك، ثم تُكشف القوائم ويقصف الذكاء الاصطناعي أذواقكم!",
    "Who makes the list?": "من يصنع القائمة؟",
    "Secret picks": "اختيارات سرية",
    "Everyone secretly adds their favorites, then ranks the whole pool against a timer": "يضيف كل لاعب مفضلاته سرّاً ثم يرتب الجميع القائمة قبل انتهاء الوقت",
    "Host's list": "قائمة المضيف",
    "You type the list and everyone ranks it": "تكتب القائمة ويرتبها الجميع",
    "AI's pick": "اختيار الذكاء الاصطناعي",
    "The AI's pick": "اختيار الذكاء الاصطناعي",
    "Pick a theme and the AI chooses what everyone ranks": "اختر موضوعاً ويختار الذكاء الاصطناعي القائمة للجميع",
    "What are you ranking?": "ماذا ترتّبون؟",
    "Characters": "شخصيات",
    "Movies": "أفلام",
    "TV shows": "مسلسلات",
    "Cartoons": "كرتون",
    "Manga": "مانغا",
    "Manhwa": "مانهوا",
    "Anime movies": "أفلام أنمي",
    "Theme": "الموضوع",
    "Theme (optional)": "الموضوع (اختياري)",
    "Picks per person": "اختيارات كل شخص",
    "How many": "العدد",
    "Ranking timer": "مؤقت الترتيب",
    "AI roast at the end": "قصف الذكاء الاصطناعي في النهاية",
    "Wholesome: friendly teasing": "لطيف: مزاح خفيف",
    "Spicy: proper roast": "حار: قصف محترم",
    "Unhinged: no mercy": "مجنون: بدون رحمة",
    "Your list, one per line": "قائمتك، عنصر في كل سطر",
    "Add more, one per line": "أضف المزيد، عنصر في كل سطر",
    "One per line": "واحد في كل سطر",
    "Leave empty and we'll name it": "اتركه فارغاً وسنسمّيها لك",
    "Waiting room": "غرفة الانتظار",
    "Your secret picks": "اختياراتك السرية",
    "Secretly picked": "اختيار سري",
    "All picks in. Remove one to swap it.": "اكتملت اختياراتك. احذف واحداً لتغييره.",
    "Everyone is still adding secret picks.": "لا يزال الجميع يضيفون اختياراتهم السرية.",
    "Nobody sees who picked what until the results. If two people pick the same show, it becomes one card.": "لا أحد يرى من اختار ماذا حتى النتائج. التكرار يُدمج في بطاقة واحدة.",
    "The host starts the ranking when everyone is in.": "يبدأ المضيف الترتيب عند اكتمال الجميع.",
    "The host starts the ranking when everyone is here.": "يبدأ المضيف الترتيب عند حضور الجميع.",
    "Start the ranking": "ابدأ الترتيب",
    "Ranking started. Go!": "بدأ الترتيب. انطلقوا!",
    "Ranking in progress": "الترتيب جارٍ الآن",
    "My board": "لوحتي",
    "Everyone together": "الجميع معاً",
    "Group tier list": "قائمة المجموعة",
    "Group verdict": "حكم المجموعة",
    "The group verdict": "حكم المجموعة",
    "The list": "القائمة",
    "Unranked": "غير مصنّف",
    "Everything is ranked. Nice.": "تم تصنيف كل شيء! ممتاز.",
    "Move everything back to unranked": "إرجاع الكل لغير مصنّف",
    "I'm done ranking": "انتهيت من الترتيب",
    "Marked done ✓ (tap to undo)": "تم الإنهاء ✓ (اضغط للتراجع)",
    "Boards are hidden": "اللوحات مخفية",
    "Boards hidden": "اللوحات مخفية",
    "Boards revealed": "تم كشف اللوحات",
    "Reveal everyone's boards": "كشف لوحات الجميع",
    "Hide again": "إخفاء مجدداً",
    "End now": "إنهاء الآن",
    "Round finished": "انتهت الجولة",
    "The results are in": "ظهرت النتائج!",
    "Ranking's over! Here come the results": "انتهى الترتيب! إليكم النتائج",
    "Most divisive": "الأكثر إثارة للجدل",
    "Where the room disagreed the most.": "حيث اختلف الجميع أكثر شيء.",
    "And the awards go to…": "وتذهب الجوائز إلى…",
    "Final word": "الكلمة الأخيرة",
    "Roast everyone": "اقصف الجميع!",
    "No roast yet": "لا يوجد قصف بعد",
    "The AI is judging everyone's taste…": "الذكاء الاصطناعي يحكم على ذوق الجميع…",
    "The AI roast didn't work.": "لم ينجح قصف الذكاء الاصطناعي.",
    "Host tools": "أدوات المضيف",
    "New list": "قائمة جديدة",
    "Replay the show": "إعادة العرض",
    "Skip show": "تخطي العرض",
    "Pause": "إيقاف مؤقت",
    "Finish": "إنهاء",
    "No players yet": "لا يوجد لاعبون بعد",
    "No rankings yet": "لا توجد تصنيفات بعد",
    "Nothing": "لا شيء",
    "Change": "تغيير",
    "Choose a poster": "اختر بوستراً",
    "Choose the right picture": "اختر الصورة المناسبة",
    "Picture updated": "تم تحديث الصورة",
    "No picture found": "لم يُعثر على صورة",
    "Finding a picture…": "جارٍ البحث عن صورة…",
    "Use an image link instead": "استخدم رابط صورة بدلاً من ذلك",
    "Use image": "استخدم الصورة",
    "Remove it from the room": "حذفها من الغرفة",
    "In this room · fix pictures here": "في هذه الغرفة · تعديل الصور هنا",
    "Use your own key": "استخدم مفتاحك الخاص",
    "Use my own key": "استخدم مفتاحي الخاص",
    "API key": "مفتاح API",
    "Model": "النموذج",
    "Load": "تحميل",
    "Load models first": "حمّل النماذج أولاً",
    "Paste the API key first": "الصق مفتاح API أولاً",
    "Paste this AI's key": "الصق مفتاح هذا الذكاء الاصطناعي",
    "The host can try again.": "يمكن للمضيف المحاولة مجدداً.",
    "Waiting for the AI…": "بانتظار الذكاء الاصطناعي…",
    "Everyone's in!": "الجميع جاهز!",
    "Add to room": "إضافة للغرفة",
    "Type a name": "اكتب اسماً",
    "just now": "الآن",
    "· done": "· انتهى",
    "Install Anime Game Night": "ثبّت تطبيق ليلة ألعاب الأنمي",
    "Play full-screen like a real app — faster loads & instant rooms": "العب بملء الشاشة كتطبيق حقيقي — أسرع وأسهل على الجوال",
    "Install": "تثبيت",
    "Install App": "تثبيت التطبيق",
    "Add to Home Screen": "أضف إلى الشاشة الرئيسية",
    "Tap the Share button (⎋) at the bottom of Safari": "اضغط على زر المشاركة (⎋) أسفل متصفح سفاري",
    "Scroll down and tap \"Add to Home Screen\"": "مرّر للأسفل واضغط «إضافة إلى الشاشة الرئيسية»",
    "Got it": "فهمت",
    "App installed!": "تم تثبيت التطبيق!",
    "App Installed ✓": "التطبيق مثبّت ✓",
    "App & Phone": "التطبيق والجوال",
    "Phone Haptics": "اهتزاز اللمس",
    "Feel crisp vibration feedback on taps & turns": "اهتزاز خفيف عند الضغط وعند بدء دورك",
    "Open links in App": "فتح الروابط في التطبيق",
    "Automatically open game links in the installed app": "فتح روابط الغرف تلقائياً في التطبيق المثبّت",
    "Open in Game Night App?": "فتح في تطبيق ليلة ألعاب الأنمي؟",
    "Remembered — change anytime in Settings": "يُحفظ اختيارك — يمكنك تغييره من الإعدادات بأي وقت",
    "Always App": "دائماً بالتطبيق",
    "Stay here": "هنا بالمتصفح",
    "Don't ask": "لا تسألني مجدداً",
    "Install popup": "إشعار التثبيت",
    "Already installed on this phone": "مثبّت بالفعل على هذا الهاتف",
    "Install on Home Screen for full-screen play": "ثبّته على الشاشة الرئيسية لتجربة أسرع بملء الشاشة",
    "What's New": "ما الجديد؟",
    "Version": "الإصدار",
    "View updates": "عرض التحديثات",
    "Awesome, let's play!": "رائع، لنلعب!",
    "New update ready!": "يتوفر تحديث جديد!",
    "Reload now": "تحديث الآن",
    "Test": "اختبار",
    "Pulsed! If you felt nothing, enable Android Touch Feedback or disable Battery Saver.": "تم الاهتزاز! إن لم تشعر به، فعّل «اهتزاز اللمس» في إعدادات أندرويد أو أوقف توفير البطارية.",
    "This browser/device blocked web vibration.": "هذا المتصفح أو الجهاز يمنع اهتزاز الويب.",
    "· picking…": "· يختار…",
  };

  /* ---------- Dynamic Pattern Rules for Live Game Strings ---------- */
  const RULES = [
    [/^(\d+) at the table$/, (_, n) => `${n} على الطاولة`],
    [/^(\d+) players? ready$/, (_, n) => `${n} ${n === "1" ? "لاعب جاهز" : "لاعبين جاهزون"}`],
    [/^(\d+) players?$/, (_, n) => `${n} ${n === "1" ? "لاعب" : "لاعبين"}`],
    [/^(\d+) wins?$/, (_, n) => `${n} فوز`],
    [/^Reached (\d+) kills$/, (_, a) => `بلغ ${a} قتلة`],
    [/^Won alone against (\d+)$/, (_, a) => `فاز وحده ضد ${a}`],
    [/^First to (\d+)$/, (_, a) => `أول من يصل إلى ${a}`],
    [/^Agent (.+)$/, (_, n) => `العميل ${n}`],
    [/^(.+) \(you\)$/, (_, n) => `${n} (أنت)`],
    [/^Track (\d+) of (\d+) · (.+)$/, (_, a, b, c) => `مقطع ${a} من ${b} · ${translateText(c)}`],
    [/^Track (\d+) of (\d+)$/, (_, a, b) => `مقطع ${a} من ${b}`],
    [/^Round (\d+) of (\d+)$/, (_, a, b) => `الجولة ${a} من ${b}`],
    [/^Question (\d+) of (\d+)$/, (_, a, b) => `السؤال ${a} من ${b}`],
    [/^Turn (\d+) of (\d+)$/, (_, a, b) => `الدور ${a} من ${b}`],
    [/^Step (\d+) of (\d+)$/, (_, a, b) => `الخطوة ${a} من ${b}`],
    [/^▶ Start Music Quiz \((\d+) songs\)$/, (_, n) => `▶ ابدأ اختبار الموسيقى (${n} أغاني)`],
    [/^(\d+) songs$/, (_, n) => `${n} أغاني`],
    [/^(\d+) sec$/, (_, n) => `${n} ثانية`],
    [/^(\d+)s$/, (_, n) => `${n}ث`],
    [/^Room ([A-Z0-9]+)$/, (_, c) => `غرفة ${c}`],
    [/^Players \((\d+)\/(\d+) online\)$/, (_, a, b) => `اللاعبون (${a}/${b} متصل)`],
    [/^(.+?) Wins!$/, (_, n) => `فوز ${n}!`],
    [/^(.+?) wins!$/, (_, n) => `فوز ${n}!`],
    [/^(.+?)'s turn!?$/, (_, n) => `دور ${translateText(n)}`],
    [/^✓ Correct! \+(\d+) pts(?: · 🔥 (\d+)× Streak)?$/, (_, p, s) => s ? `✓ صحيح! +${p} نقطة · 🔥 سلسلة ×${s}` : `✓ صحيح! +${p} نقطة`],
    [/^\+(\d+) pts$/, (_, p) => `+${p} نقطة`],
    [/^Music champion across (\d+) tracks\.$/, (_, n) => `بطل الموسيقى عبر ${n} مقاطع.`],
    [/^Final score across (\d+) tracks!$/, (_, n) => `النتيجة النهائية عبر ${n} مقاطع!`],
    [/^Message (.+)$/, (_, c) => `راسل ${translateText(c)}`],
    [/^Locked in: (.+) — waiting for everyone else…$/, (_, t) => `تم تثبيت: ${t} — بانتظار البقية…`],
    [/^Guessed: “(.+)” ([✓✕])$/, (_, t, m) => `التخمين: «${t}» ${m}`],
    [/^(\d+)–(\d+)P$/, (_, a, b) => `${a}–${b} لاعبين`],
    [/^(\d+)\+P$/, (_, a) => `+${a} لاعبين`],
    [/^Room code: (.+)$/, (_, c) => `رمز الغرفة: ${c}`],
    [/^(\d+) left$/, (_, n) => `متبقي ${n}`],
    [/^(\d+) cards?$/, (_, n) => `${n} ${n === "1" ? "ورقة" : "أوراق"}`],
    [/^(\d+) guesses? left$/, (_, n) => `متبقي ${n} تخمين`],
    [/^Bid (\d+)$/, (_, n) => `راهن على ${n}`],
    [/^Raise to (\d+)$/, (_, n) => `ارفع إلى ${n}`],
    [/^Red team (.+)$/, (_, rest) => `الفريق الأحمر ${translateText(rest)}`],
    [/^Blue team (.+)$/, (_, rest) => `الفريق الأزرق ${translateText(rest)}`],
  ];

  function lookupSingle(core){
    if(lang === "zh") return lookupZh(core);
    if(Object.prototype.hasOwnProperty.call(AR, core)) return AR[core];
    const norm = core.replace(/’/g, "'");
    if(norm !== core && Object.prototype.hasOwnProperty.call(AR, norm)) return AR[norm];
    for(const [re, fn] of RULES){
      const m = norm.match(re);
      if(m) return fn(...m);
    }
    return null;
  }

  function translateText(str){
    if(lang === "en" || !str) return str;
    const lead = (str.match(/^\s*/) || [""])[0];
    const trail = (str.match(/\s*$/) || [""])[0];
    const core = str.trim();
    if(!core) return str;
    const hit = lookupSingle(core);
    if(hit !== null) return lead + hit + trail;
    // Compound "A · B" segments
    if(core.includes(" · ")){
      const parts = core.split(" · ");
      const mapped = parts.map(p => lookupSingle(p) ?? p);
      if(mapped.some((v, i) => v !== parts[i])) return lead + mapped.join(" · ") + trail;
    }
    // Multi-sentence notices ("Each team needs at least one guesser. Each team needs a spymaster.")
    if(core.includes(". ")){
      const sents = core.split(/(?<=\.)\s+/);
      if(sents.length > 1){
        const mapped = sents.map(s => lookupSingle(s) ?? lookupSingle(s.replace(/\.$/, "")) ?? s);
        if(mapped.some((v, i) => v !== sents[i])) return lead + mapped.join(" ") + trail;
      }
    }
    return str;
  }

  // Words the game deals out, answers and things people wrote: everyone must see the same ones, so they are never translated.
  const CARD = "button.card[data-i]", DEALT = ".card .up,.card .word,.card .wl,.wordcard .w,.slip .txt,.quote,.qt,.roast>span:last-child,.jcard .ans,.battle-q h2,[data-pf] h3,.pole,.clue-banner b,.showtag,.vcard .info b,.opt[data-idx]>span,.opt[data-ch]>span,.opt.ok>span,.opt.bad>span,#peekBtn b,.le .w";
  function skipElement(el){
    if(!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if(tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA" || tag === "CODE" || tag === "PRE" || tag === "SVG") return true;
    if(el.hasAttribute("data-no-i18n") || el.classList.contains("code") || el.classList.contains("rev-title") || el.classList.contains("rev-artst")) return true;
    if(el.matches(DEALT)) return true;
    if(el.classList.contains("nm") && !(el.textContent || "").includes("(you)")) return true;
    return false;
  }

  let applying = false;
  function translateNode(root){
    if(!root) return;
    const walk = node => {
      if(node.nodeType === 3){
        const parent = node.parentElement;
        if(!parent || skipElement(parent)) return;
        const cur = node.nodeValue;
        if(!cur || !cur.trim()) return;
        let base = origText.get(node);
        if(base === undefined || put.has(node) && cur !== put.get(node)){   // new, or the page has written something else since
          origText.set(node, cur);
          base = cur;
        }
        const target = translateText(base);
        put.set(node, target);
        if(node.nodeValue !== target) node.nodeValue = target;
        return;
      }
      if(node.nodeType !== 1 || skipElement(node)) return;
      for(const a of ATTRS){
        if(!node.hasAttribute(a) || node.matches(CARD)) continue;   // a card's label is its word
        let map = origAttr.get(node);
        if(!map){ map = {}; origAttr.set(node, map); }
        if(map[a] === undefined || node.getAttribute(a) !== map["=" + a]) map[a] = node.getAttribute(a);
        const target = map["=" + a] = translateText(map[a]);
        if(node.getAttribute(a) !== target) node.setAttribute(a, target);
      }
      for(let c = node.firstChild; c; c = c.nextSibling) walk(c);
    };
    applying = true;
    try{ walk(root); } finally { applying = false; }
  }

  function syncDoc(){
    document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.querySelectorAll(".lang-btn").forEach(b => {
      label(b);
    });
    if(document.body) translateNode(document.body);
  }

  function set(next){
    const n = ok(next) ? next : "en";
    if(n === lang) return;
    if(n === "zh" && !window.AGN_ZH){ needZh().then(() => { if(window.AGN_ZH) set("zh"); }); return; }
    lang = n;
    try{
      localStorage.setItem(KEY, lang);
      localStorage.setItem("howtoLang", lang);
    }catch(e){}
    if(window.Juice && Juice.sfx) Juice.sfx.click();
    syncDoc();
    listeners.forEach(f => { try{ f(lang); }catch(e){} });
  }

  function label(b){ b.textContent = LANGS[lang][1]; b.title = "Language · اللغة · 语言"; b.setAttribute("aria-label", b.title); b.setAttribute("aria-haspopup", "menu"); }

  /* The language button opens a short list right under it. */
  let menuOff = null;
  function toggle(e){
    if(menuOff){ menuOff(); return; }
    const from = e && e.currentTarget && e.currentTarget.getBoundingClientRect ? e.currentTarget : null, box = document.createElement("div");
    box.className = "lang-menu"; box.setAttribute("role", "menu"); box.setAttribute("data-no-i18n", "1"); box.dir = "ltr";
    box.innerHTML = Object.entries(LANGS).map(([k, [n]]) => `<button type="button" role="menuitemradio" aria-checked="${k === lang}" class="${k === lang ? "on" : ""}" data-l="${k}" lang="${k}">${n}</button>`).join("");
    box.insertAdjacentHTML("afterbegin", `<style>.lang-menu{position:fixed;z-index:400;display:grid;min-width:150px;background:var(--night,#fff);border:3px solid var(--fg,#111)}
.lang-menu button{min-height:46px;padding:0 16px;border:0;border-radius:0;background:none;color:var(--fg,#111);font:700 16px/1.2 "Cairo","PingFang SC","Microsoft YaHei",system-ui,sans-serif;text-align:start;cursor:pointer}
.lang-menu button+button{border-top:2px solid var(--fg,#111)}
.lang-menu button.on,.lang-menu button:hover{background:var(--fg,#111);color:var(--night,#fff)}
.lang-menu button:focus-visible{outline:3px solid var(--lantern,#e5202b);outline-offset:-5px}</style>`);
    document.body.appendChild(box);
    const r = from ? from.getBoundingClientRect() : {right:innerWidth/2+80, bottom:innerHeight/2-70}, w = box.offsetWidth;
    box.style.left = Math.max(8, Math.min(innerWidth-w-8, r.right-w)) + "px"; box.style.top = Math.min(r.bottom+8, innerHeight-box.offsetHeight-8) + "px";
    const away = ev => { if(!box.contains(ev.target) && !(from && from.contains(ev.target))) menuOff(); }, key = ev => { if(ev.key === "Escape"){ menuOff(); from && from.focus(); } };
    menuOff = () => { box.remove(); removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true); removeEventListener("scroll", menuOff, true); menuOff = null; };
    addEventListener("pointerdown", away, true); addEventListener("keydown", key, true); addEventListener("scroll", menuOff, true);
    box.onclick = ev => { const b = ev.target.closest("[data-l]"); if(b){ menuOff(); set(b.dataset.l); } };
    box.querySelector(".on").focus({preventScroll:true});
  }

  function mountButton(){
    const slots = document.querySelectorAll("[data-theme-slot]");
    const targets = slots.length ? slots : document.querySelectorAll(document.querySelector("header.top") ? "header.top" : ".bar .wrap, .hero");
    targets.forEach(h => {
      if(h.querySelector(":scope > .lang-btn")) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "lang-btn";
      b.setAttribute("data-no-i18n", "1");
      label(b);
      b.onclick = toggle;
      if(h.classList.contains("hero")) b.style.cssText = "position:absolute;top:0;inset-inline-end:48px";
      const before = h.querySelector(":scope > .th-btn, :scope > #soundBtn, :scope > .timer");
      before ? h.insertBefore(b, before) : h.appendChild(b);
    });
  }

  /* ---------- MutationObserver so dynamically rendered game phases translate instantaneously ---------- */
  let pending = new Set(), rafScheduled = false;
  function flushPending(){
    rafScheduled = false;
    const list = [...pending];
    pending.clear();
    if(lang === "en") return;
    list.forEach(el => { if(el && el.isConnected) translateNode(el); });
  }
  function startObserver(){
    if(!document.body) return;
    const obs = new MutationObserver(muts => {
      if(applying) return;
      for(const m of muts){
        if(m.type === "characterData"){
          if(lang !== "en"){
            const v = m.target.nodeValue;
            if(v && v !== put.get(m.target)){
              origText.set(m.target, v);
              pending.add(m.target.parentElement || document.body);
            }
          }
        } else if(m.type === "childList"){
          for(const n of m.addedNodes){
            if(n.nodeType === 1 || n.nodeType === 3) pending.add(n.nodeType === 1 ? n : n.parentElement);
          }
        }
      }
      if(pending.size && !rafScheduled){
        rafScheduled = true;
        queueMicrotask(flushPending);
      }
    });
    obs.observe(document.body, {childList: true, subtree: true, characterData: true});
  }

  /* ---------- Instant Speculative Hover / Touch Prefetcher + Service Worker ---------- */
  const prefetched = new Set();
  function prefetchUrl(href){
    if(!href || prefetched.has(href)) return;
    try{
      const u = new URL(href, location.origin);
      if(u.origin !== location.origin || u.pathname === location.pathname || u.pathname.startsWith("/api/")) return;
      prefetched.add(href);
      const l = document.createElement("link");
      l.rel = "prefetch"; l.as = "document"; l.href = u.pathname + u.search;
      document.head.appendChild(l);
    }catch(e){}
  }
  function wirePrefetch(){
    const onHint = e => {
      const a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if(a) prefetchUrl(a.getAttribute("href"));
    };
    document.addEventListener("pointerenter", onHint, true);
    document.addEventListener("touchstart", onHint, {passive: true, capture: true});
    document.addEventListener("focusin", onHint, true);
    if("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")){
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }

  /* ---------- Smart Mobile PWA Install + Zero-Duplicate Detection + Ask-Once "Open in App" Preference ---------- */
  function wireInstallPrompt(){
    const INSTALLED_KEY = "agn:installed";
    const INSTALL_PREF_KEY = "agn:installPref";   // "ask" | "never"
    const OPEN_PREF_KEY = "agn:openInApp";        // "ask" | "auto" | "browser"
    const lsGet = (k, d="") => { try{ return localStorage.getItem(k) || d; }catch(e){ return d; } };
    const lsSet = (k, v) => { try{ localStorage.setItem(k, v); }catch(e){} };

    const isStandalone = () =>
      !!window.AndroidHaptic ||
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;

    if(isStandalone()) lsSet(INSTALLED_KEY, "1");

    const ua = navigator.userAgent || "";
    const isAndroid = /Android/i.test(ua);
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const isIOSSafari = /iP(hone|ad|od)/.test(ua) && /WebKit/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua);
    let deferred = null, popEl = null, detectedInstalled = lsGet(INSTALLED_KEY) === "1";

    async function checkRelatedApps(){
      if(detectedInstalled) return true;
      if(typeof navigator.getInstalledRelatedApps === "function"){
        try{
          const apps = await navigator.getInstalledRelatedApps();
          if(apps && apps.length > 0){
            detectedInstalled = true;
            lsSet(INSTALLED_KEY, "1");
            if(popEl && popEl.dataset.mode === "install"){ popEl.remove(); popEl = null; }
            return true;
          }
        }catch(e){}
      }
      return detectedInstalled;
    }

    function openInInstalledApp(){
      if(!isAndroid) return;
      try{
        // Guard against redirect loops if user bounced back to browser
        const k = "agn:handoff:" + location.pathname + location.search;
        if(sessionStorage.getItem(k)) return;
        sessionStorage.setItem(k, "1");
        const target = location.host + location.pathname + location.search;
        const scheme = location.protocol.replace(":", "") || "https";
        location.href = `intent://${target}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
      }catch(e){}
    }

    function openIOSGuide(){
      const sc = document.createElement("div");
      sc.className = "pwa-ios-scrim";
      sc.innerHTML = `<div class="pwa-ios-sheet" role="dialog" aria-label="Install App">
        <div class="pwa-handle" aria-hidden="true"></div>
        <h3>Install Anime Game Night</h3>
        <ol class="pwa-ios-steps">
          <li><b>1</b><span>Tap the Share button (⎋) at the bottom of Safari</span></li>
          <li><b>2</b><span>Scroll down and tap "Add to Home Screen"</span></li>
        </ol>
        <button type="button" class="pwa-ios-done">Got it</button>
      </div>`;
      sc.onclick = e => { if(e.target === sc || e.target.closest(".pwa-ios-done")){ sc.remove(); lsSet(INSTALL_PREF_KEY, "never"); if(popEl){ popEl.remove(); popEl = null; } } };
      document.body.appendChild(sc);
      if(lang === "ar") translateNode(sc);
    }

    function showOpenInAppBar(){
      if(popEl || isStandalone() || !isAndroid) return;
      if(lsGet(OPEN_PREF_KEY, "ask") !== "ask") return;
      popEl = document.createElement("div");
      popEl.className = "pwa-pop";
      popEl.dataset.mode = "openapp";
      popEl.setAttribute("role", "region");
      popEl.setAttribute("aria-label", "Open links in App");
      popEl.innerHTML = `<img src="/icon-192.png" alt="">
        <div class="pwa-txt"><b>Open in Game Night App?</b><small>Remembered — change anytime in Settings</small></div>
        <button type="button" class="pwa-go">Always App</button>
        <button type="button" class="pwa-x" aria-label="Stay here" title="Stay here">×</button>`;
      popEl.querySelector(".pwa-go").onclick = () => {
        lsSet(OPEN_PREF_KEY, "auto");
        if(window.Juice) Juice.sfx.pop();
        popEl.remove(); popEl = null;
        openInInstalledApp();
      };
      popEl.querySelector(".pwa-x").onclick = () => {
        lsSet(OPEN_PREF_KEY, "browser");
        popEl.remove(); popEl = null;
      };
      document.body.appendChild(popEl);
      if(lang === "ar") translateNode(popEl);
    }

    function showInstallBar(mode){
      if(popEl || isStandalone() || detectedInstalled) return;
      if(lsGet(INSTALL_PREF_KEY, "ask") === "never") return;
      popEl = document.createElement("div");
      popEl.className = "pwa-pop";
      popEl.dataset.mode = "install";
      popEl.setAttribute("role", "region");
      popEl.setAttribute("aria-label", "Install App");
      popEl.innerHTML = `<img src="/icon-192.png" alt="">
        <div class="pwa-txt"><b>Install Anime Game Night</b><small>Play full-screen like a real app — faster loads &amp; instant rooms</small></div>
        <button type="button" class="pwa-go">${mode === "ios" ? "Install App" : "Install"}</button>
        <button type="button" class="pwa-x" aria-label="Don't ask" title="Don't ask">×</button>`;
      popEl.querySelector(".pwa-x").onclick = () => {
        lsSet(INSTALL_PREF_KEY, "never");
        popEl.remove(); popEl = null;
      };
      popEl.querySelector(".pwa-go").onclick = async () => {
        if(window.Juice) Juice.sfx.pop();
        if(mode === "ios"){ openIOSGuide(); return; }
        await triggerInstall();
      };
      document.body.appendChild(popEl);
      if(lang === "ar") translateNode(popEl);
    }

    async function triggerInstall(){
      if(isIOSSafari){ openIOSGuide(); return false; }
      if(!deferred) return false;
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => null);
      deferred = null;
      if(choice && choice.outcome === "accepted"){
        detectedInstalled = true;
        lsSet(INSTALLED_KEY, "1");
        if(window.Juice){ Juice.sfx.win(); Juice.confetti({count: 40}); }
        if(popEl){ popEl.remove(); popEl = null; }
        return true;
      }
      lsSet(INSTALL_PREF_KEY, "never");
      if(popEl){ popEl.remove(); popEl = null; }
      return false;
    }

    window.addEventListener("beforeinstallprompt", async e => {
      e.preventDefault();
      deferred = e;
      const already = await checkRelatedApps();
      if(already) return; // NEVER show install popup if app is already installed!
      if(isMobile && lsGet(INSTALL_PREF_KEY, "ask") !== "never"){
        setTimeout(() => showInstallBar("android"), 1400);
      }
    });
    window.addEventListener("appinstalled", () => {
      detectedInstalled = true;
      lsSet(INSTALLED_KEY, "1");
      if(popEl){ popEl.remove(); popEl = null; }
    });

    // On boot: check if app is already installed; handle ask-once / auto "Open in App" preference
    checkRelatedApps().then(already => {
      if(already && !isStandalone() && isAndroid){
        const pref = lsGet(OPEN_PREF_KEY, "ask");
        if(pref === "auto") openInInstalledApp();
        else if(pref === "ask") setTimeout(showOpenInAppBar, 900);
      } else if(!already && !isStandalone() && isIOSSafari && lsGet(INSTALL_PREF_KEY, "ask") !== "never"){
        setTimeout(() => showInstallBar("ios"), 2200);
      }
    });

    window.AppInstall = {
      isInstalled: () => detectedInstalled || isStandalone(),
      isStandalone,
      canInstall: () => !detectedInstalled && !isStandalone() && (!!deferred || isIOSSafari),
      promptInstall: triggerInstall,
      getOpenPref: () => lsGet(OPEN_PREF_KEY, "ask"),
      setOpenPref: v => {
        const clean = (v === "auto" || v === "browser") ? v : "ask";
        lsSet(OPEN_PREF_KEY, clean);
        if(clean === "auto" && detectedInstalled && !isStandalone() && isAndroid) openInInstalledApp();
      },
      getInstallPref: () => lsGet(INSTALL_PREF_KEY, "ask"),
      setInstallPref: v => lsSet(INSTALL_PREF_KEY, v === "never" ? "never" : "ask"),
    };
  }

  /* ---------- Site Version, Silent Auto-Update & Major-Release "What's New" Popup ---------- */
  const APP_VERSION = window.__AGN_VER__ || "3.6.1";
  const CHANGELOG_VER = "3.6"; // Only bump for major feature drops — silent hotfixes never spam What's New!
  const CHANGELOG = {
    version: APP_VERSION,
    en: {
      title: "What's New in Game Night",
      cta: "Let's play",
      items: [
        ["🧑‍🎤", "Six anime fighters", "Raiko, Mio, Vesper, Genta, Toma and Liora join Last Fuse. Pick yours in the lobby, or let the game surprise you."],
        ["⚖️", "Relaxed or Classic", "Choose how you like to play. Relaxed has a steadier gun, a bit more health and aim help. Classic has stronger recoil, and you need to stop before you shoot."],
        ["🎯", "Four new ways to play Last Fuse", "Deathmatch, snipers only, shotguns only and a gun race. Knocked out? You're back in 3 seconds. Play in teams or everyone for themselves."],
        ["🔫", "Six new guns, two new maps", "Frost Peak is made for long shots, Night Bathhouse for close ones. The shop is new too, and the money is fairer after a lost round."],
        ["🎧", "Hear the bomb, don't read about it", "Planting and defusing now have their own sounds, so listen for where they come from. Every gun, step and hit sounds new."],
        ["👀", "Peek round corners", "Lean left or right without stepping out: 4 and 5 on a computer, two new buttons on a phone, or a stick click while you aim. Five maps also have a raised spot above a bomb site."],
        ["🎛️", "A new menu, and up to 14 players", "The menu now starts with Keep playing, Settings and Leave. On phones, move the mini map, set how see-through each button is, and choose how far the stick moves."],
        ["🏃", "Slide, quick knife and pointing", "Crouch while running to slide. V swings the knife, and the middle mouse button points at a spot for your team."],
        ["🗺️", "Five new Last Fuse maps", "Shibuya Nights, Walled Town, Moon Shrine, Mech Hangar and Pirate Cove join Old Town and Dockyard. Pick one in the lobby, or let all seven take turns."],
        ["🇨🇳", "The whole site in Chinese", "Every page, game and how-to guide now speaks Chinese. Visitors from China get it by themselves, and the language button switches any time."],
        ["🌍", "Pick your server", "In the Last Fuse and Circle Royale lobbies, the host picks where the match runs. Everyone sees their own ping to each server, and the best one for the group is marked."],
        ["📶", "See everyone's ping", "Last Fuse and Circle Royale show your ping in the corner. Tap it to see everyone's. In Last Fuse it's on the scoreboard too."],
        ["📱", "Tilt aiming fixed", "The gyro now starts properly, and if your browser is blocking it, the game tells you what to do. There's also a new Android app with its own gyro."],
        ["💣", "New Game: Last Fuse", "A 3D first-person shooter for up to 10 friends, with bots. Plant or defuse the bomb on seven maps, earn money, buy real guns like the AK-47 and AWP, and play with touch, mouse, a controller or by tilting your phone."],
        ["📖", "A whole new look", "Every page and all 16 games are redrawn like a manga: black ink, white paper, one red. Want it dark? Tap the palette and pick Black paper."],
        ["🎧", "AI DJ in Guess the OP", "Type any theme, or paste a YouTube playlist, and the AI picks songs from YouTube. It remembers what you've heard, so games stop repeating. Watch the video on the reveal."],
        ["🟢", "Circle Royale runs smoother", "New live connection: players no longer freeze, jump or vanish, and your shots land where you saw your target. Matches turn sideways on phones, and in Pro you can put every button where you like."],
        ["👤", "Silhouettes you can read", "Shadow rounds in Guess the Silhouette now show a real dark shape instead of a black box, and phone layouts are tidier in every game."],
        ["🟢", "New Game: Circle Royale", "A top-down battle royale for 1–16 friends plus bots. Every player is a round badge: your anime avatar or any country's flag. Loot up, stay in the zone, be the last circle standing."],
        ["🐟", "New Game: Go Fish", "Classic 2–8 player card table! Ask friends for matching ranks, collect sets of 4 (or Quick Pairs), tap the Pond when told Go Fish, and keep your turn if you fish your wish."],
        ["🎭", "Who Am I? made simple", "One question per turn: type it and tap Send, or ask on voice and tap Asked out loud. Friends answer Yes, No or Maybe. Guess by typing or out loud, and friends confirm it."],
      ],
    },
    ar: {
      title: "جديد ليلة ألعاب الأنمي",
      cta: "لنلعب",
      items: [
        ["🧑‍🎤", "ستة مقاتلين بأسلوب الأنمي", "ينضم Raiko وMio وVesper وGenta وToma وLiora إلى Last Fuse. اختر مقاتلك في غرفة الانتظار أو دع اللعبة تفاجئك."],
        ["⚖️", "مريح أو كلاسيكي", "اختر كيف تحب أن تلعب. المريح: سلاح أثبت وصحة أكثر قليلاً ومساعدة في التصويب. الكلاسيكي: ارتداد أقوى، وعليك أن تتوقف قبل أن تطلق."],
        ["🎯", "أربع طرق جديدة للعب Last Fuse", "قتال مفتوح، وقنّاصات فقط، وبنادق خرطوش فقط، وسباق أسلحة. إن خرجت تعود بعد 3 ثوانٍ. العبوا فرقاً أو كل لاعب لنفسه."],
        ["🔫", "ستة أسلحة جديدة وخريطتان", "قمة الصقيع للطلقات البعيدة، وحمّام الليل للقتال القريب. المتجر جديد أيضاً، والمال أكثر عدلاً بعد خسارة الجولة."],
        ["🎧", "اسمع القنبلة ولا تقرأ عنها", "للزرع والتفكيك الآن أصوات خاصة، فأنصت لتعرف مصدرها. وكل سلاح وخطوة وإصابة بصوت جديد."],
        ["👀", "انظر من خلف الزوايا", "مِل يساراً أو يميناً دون أن تخرج: الزران 4 و5 على الكمبيوتر، أو زران جديدان على الهاتف، أو ضغطة العصا أثناء التصويب. وفي خمس خرائط مكان مرتفع فوق موقع القنبلة."],
        ["🎛️", "قائمة جديدة وحتى 14 لاعباً", "تبدأ القائمة الآن بمتابعة اللعب والإعدادات والمغادرة. وعلى الهاتف حرّك الخريطة الصغيرة، وحدّد وضوح كل زر ومدى حركة العصا."],
        ["🏃", "انزلاق وطعنة سريعة وإشارة", "انحنِ أثناء الركض لتنزلق. زر V للطعن، وزر الفأرة الأوسط يشير إلى مكان لفريقك."],
        ["🗺️", "خمس خرائط جديدة في Last Fuse", "ليالي شيبويا والبلدة المسوّرة ومعبد القمر وحظيرة الروبوتات وخليج القراصنة، مع البلدة القديمة والميناء. اختر خريطة من غرفة الانتظار أو دع السبع تتناوب."],
        ["🇨🇳", "الموقع كله بالصينية", "كل صفحة ولعبة وشرح متاح الآن بالصينية. يراها الزائر من الصين تلقائيًا، ويمكنك تغيير اللغة من زر اللغة في أي وقت."],
        ["🌍", "اختر الخادم", "في غرف Last Fuse وCircle Royale يختار المضيف مكان تشغيل المباراة. يرى كل لاعب سرعة اتصاله بكل خادم، ويُحدَّد الأفضل للمجموعة."],
        ["📶", "شاهد سرعة اتصال الجميع", "تعرض Last Fuse وCircle Royale سرعة اتصالك في الزاوية. اضغط عليها لترى سرعة الجميع. وفي Last Fuse تظهر أيضًا في لوحة النتائج."],
        ["📱", "إصلاح التصويب بالإمالة", "أصبح الجايرو يعمل كما يجب، وإن كان متصفحك يمنعه فستخبرك اللعبة بما عليك فعله. وهناك أيضًا تطبيق أندرويد جديد بجايرو خاص به."],
        ["💣", "لعبة جديدة: Last Fuse", "لعبة تصويب ثلاثية الأبعاد من منظور الشخص الأول لما يصل إلى 10 أصدقاء مع بوتات. ازرع القنبلة أو فككها على سبع خرائط، واكسب المال، واشترِ أسلحة حقيقية مثل AK-47 وAWP، والعب باللمس أو الفأرة أو ذراع التحكم أو بإمالة هاتفك."],
        ["📖", "شكل جديد بالكامل", "كل الصفحات والألعاب الـ 16 أصبحت مثل صفحات المانغا: حبر أسود وورق أبيض ولون أحمر واحد. تريده داكناً؟ اضغط على لوحة الألوان واختر «ورق أسود»."],
        ["🎧", "AI DJ في خمن الأوبننغ", "اكتب أي موضوع أو الصق قائمة تشغيل من يوتيوب، والذكاء الاصطناعي يختار الأغاني. يتذكر ما سمعته فلا تتكرر الأغاني، وشاهد الفيديو عند كشف الإجابة."],
        ["🟢", "Circle Royale أكثر سلاسة", "اتصال مباشر جديد: اللاعبون لا يتجمدون ولا يقفزون ولا يختفون، وطلقاتك تصيب حيث رأيت هدفك. المباراة تنقلب أفقياً على الهاتف، ومع «محترف» ضع كل زر أينما تريد."],
        ["👤", "ظلال واضحة", "جولات الظل تعرض الآن شكلاً داكناً حقيقياً بدل مربع أسود، والتصميم على الهاتف أرتب في كل الألعاب."],
        ["🟢", "لعبة جديدة: Circle Royale", "معركة من الأعلى لـ 1 إلى 16 صديقاً مع بوتات. كل لاعب دائرة: صورتك الأنمي أو علم أي بلد. اجمع الأسلحة، ابقَ داخل المنطقة، وكن آخر دائرة صامدة."],
        ["🐟", "لعبة جديدة: Go Fish", "طاولة ورق كلاسيكية من 2 إلى 8 لاعبين! اطلب الأوراق المتطابقة من أصدقائك، اجمع مجموعات من 4 (أو أزواج سريعة)، واسحب من البركة عند «اصطد!» — واحتفظ بدورك إذا سحبت ما طلبته."],
        ["🎭", "من أنا؟ أصبحت أسهل", "سؤال واحد في كل دور: اكتبه واضغط أرسل، أو اسأله بصوتك واضغط سألت بصوتي. الأصدقاء يجيبون نعم أو لا أو ربما."],
      ],
    },
  };

  let wnOpen = null;
  function showWhatsNew(force=false){
    const SEEN_KEY = "agn:seenVersion";
    if(!force){
      try{ if(localStorage.getItem(SEEN_KEY) === CHANGELOG_VER) return; }catch(e){}
    }
    if(wnOpen) wnOpen();
    const isA = lang === "ar";
    const data = isA ? CHANGELOG.ar : lang === "zh" && window.AGN_ZH ? AGN_ZH.log : CHANGELOG.en;
    const sc = document.createElement("div");
    sc.className = "wn-scrim";
    sc.setAttribute("data-no-i18n", "1");
    sc.innerHTML = `<div class="wn-sheet" role="dialog" aria-modal="true" dir="${isA ? "rtl" : "ltr"}" aria-label="${data.title}">
      <div class="wn-handle" aria-hidden="true"></div>
      <div class="wn-top"><span class="wn-ver">v${APP_VERSION}</span><button type="button" class="wn-x" aria-label="${isA ? "إغلاق" : "Close"}">×</button></div>
      <h2>${data.title}</h2>
      <ul class="wn-list">${data.items.map(([ico, b, sm]) => `<li><span class="wi">${ico}</span><div><b>${b}</b><small>${sm}</small></div></li>`).join("")}</ul>
      <button type="button" class="wn-go">${data.cta}</button>
    </div>`;
    const close = () => {
      try{ localStorage.setItem(SEEN_KEY, CHANGELOG_VER); }catch(e){}
      sc.remove(); wnOpen = null;
    };
    wnOpen = close;
    sc.onclick = e => {
      if(e.target === sc || e.target.closest(".wn-x") || e.target.closest(".wn-go")){
        if(e.target.closest(".wn-go") && window.Juice) Juice.sfx.pop();
        close();
      }
    };
    document.body.appendChild(sc);
  }

  function wireVersionCheck(){
    let handled = false;
    async function checkLiveVersion(){
      if(handled) return;
      try{
        const r = await fetch("/api/version?_=" + Date.now(), {cache: "no-store"});
        if(!r.ok) return;
        const j = await r.json();
        if(j && j.version && j.version !== APP_VERSION){
          handled = true;
          // Clear old SW caches silently so next load is guaranteed fresh
          try{
            if("caches" in window){
              const ks = await caches.keys();
              await Promise.all(ks.map(k => caches.delete(k)));
            }
          }catch(e){}
          // Only show a reload pill if the major.minor version changed (e.g. 2.4 -> 2.6); patch hotfixes stay silent!
          const curMM = APP_VERSION.split(".").slice(0, 2).join(".");
          const remMM = String(j.version).split(".").slice(0, 2).join(".");
          if(curMM !== remMM){
            const bar = document.createElement("div");
            bar.className = "upd-bar";
            bar.innerHTML = `<span>Update ready <b>v${j.version}</b></span><button type="button">Reload</button>`;
            bar.querySelector("button").onclick = () => location.reload();
            document.body.appendChild(bar);
            if(lang === "ar") translateNode(bar);
          }
        }
      }catch(e){}
    }
    setTimeout(checkLiveVersion, 2500);
    document.addEventListener("visibilitychange", () => { if(!document.hidden) checkLiveVersion(); });
    setTimeout(() => { if(!document.body.classList.contains("playing")) showWhatsNew(false); }, 700);   // never on top of a match
  }

  window.WhatsNew = { version: APP_VERSION, open: () => showWhatsNew(true) };

  function boot(){
    mountButton();
    syncDoc();
    if(lang === "zh" && !window.AGN_ZH) needZh().then(() => { if(window.AGN_ZH){ syncDoc(); listeners.forEach(f => { try{ f(lang); }catch(e){} }); } });
    startObserver();
    wirePrefetch();
    wireInstallPrompt();
    wireVersionCheck();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.I18n = {
    get: () => lang,
    isAr: () => lang === "ar",
    set, toggle,
    langs: LANGS,
    t: (en, ar) => (lang === "ar" && ar !== undefined ? ar : translateText(en)),
    apply: el => translateNode(el || document.body),
    onChange: f => listeners.push(f),
    mountButton,
  };
})();
