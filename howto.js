/* How to play — always accessible mid-game via the top-bar "?" button AND lobby button.
   English, العربية and 中文 (the Chinese text is in i18n-zh.js) with zero-resize CSS Grid panes and sliding pill tabs.
   Every game's rules are short, scannable, and crystal clear for first-timers. */
(function(){
  const LANGS = [
    {id:"en", name:"English", dir:"ltr"},
    {id:"ar", name:"العربية", dir:"rtl", family:"'Cairo'"},
    {id:"zh", name:"中文", dir:"ltr"},
  ];
  const UI = {
    en:{title:"How to play", close:"Got it"},
    ar:{title:"طريقة اللعب", close:"فهمت"},
    zh:{title:"玩法说明", close:"知道了"},
  };

  const T = {};

  /* ---------- Guess the OP & Songs ---------- */
  T.op = {
    en:`Turn up your volume — a real 30-second music clip starts playing!
Pick <b>Anime OPs</b> (All, Shounen, Modern, Classics, Romance) OR switch to normal songs: <b>Global Pop</b>, <b>Hip-Hop</b>, <b>K-Pop</b>, <b>Rock</b>, <b>Bollywood</b>, or search any <b>Custom Artist</b>.
Want something different every time? Choose <b>AI DJ</b> and type any theme, or paste a YouTube playlist link. The AI finds the songs, and skips ones you heard recently.
In <b>4 Choices</b> mode, tap the right option fast (or press keys <b>1–4</b>). In <b>Type Name</b> mode, type the anime, song, or artist — small typos are forgiven!
# How to win
Faster correct answers earn up to <b>+1000</b> points. Answer right in a row to build a <b>Streak Bonus</b> (+150 per streak!).`,
    ar:`ارفع الصوت — سيعمل مقطع موسيقي حقيقي مدته 30 ثانية!
اختر <b>شارات الأنمي</b> أو بدّل إلى أغاني عادية: <b>بوب عالمي</b>، <b>راب</b>، <b>كيبوب</b>، <b>روك</b>، <b>بوليوود</b>، أو ابحث عن أي <b>فنان مخصص</b>.
تريد شيئاً مختلفاً كل مرة؟ اختر <b>دي جي الذكاء الاصطناعي</b> واكتب أي فكرة أو الصق رابط قائمة تشغيل يوتيوب، وسيجد الأغاني ويتجنب ما سمعتموه مؤخراً.
في وضع <b>4 خيارات</b>، اضغط الإجابة الصحيحة بسرعة (أو أزرار <b>1–4</b>). في وضع <b>كتابة الاسم</b>، اكتب اسم الأنمي أو الأغنية أو الفنان — والأخطاء الإملائية البسيطة مقبولة!
# كيف تفوز
كلما أجبت أسرع كسبت حتى <b>+1000</b> نقطة، ومع الإجابات الصحيحة المتتالية تحصل على <b>مكافأة سلسلة</b> (+150 لكل سلسلة!).`,
  };

  /* ---------- UNO (/lantern) ---------- */
  T.lantern = {
    en:`Match the top card's <b>colour</b> OR its <b>number / symbol</b>. Empty your hand first to win!
Can't play? Tap the deck to <b>Draw</b> a card. If it matches, play it right away or tap <b>Pass</b>.
<b>Block</b> skips the next player · <b>Reverse</b> flips turn direction · <b>+2</b> makes the next player draw 2 · <b>Wild / Wild +4</b> lets you pick the colour.
Down to 1 card? Tap <b>"Last card!"</b> before someone taps <b>"Catch!"</b> (or you draw 2!).
# Speed Mode & Stacking
In <b>Speed</b> mode, turns are 10 seconds — if you hold the <b>exact same card</b> (same colour & number), slam it down anytime even out of turn!
With <b>Stacking</b> on, play a +2 or +4 on top of a +2 to pass a bigger penalty to the next player.`,
    ar:`طابق <b>لون</b> الورقة العلوية أو <b>رقمها / رمزها</b>. أول من يُنهي أوراقه يفوز!
لا تملك ورقة مناسبة؟ اسحب ورقة من الكومة. إن طابقت يمكنك لعبها فوراً أو اضغط <b>تمرير</b>.
<b>تخطي</b> يتجاوز اللاعب التالي · <b>عكس</b> يقلب الاتجاه · <b>+2</b> يُجبر التالي على سحب ورقتين · <b>تغيير اللون / +4</b> يتيح اختيار اللون.
بقيت لك ورقة واحدة؟ اضغط <b>«آخر ورقة!»</b> قبل أن يضغط أحد <b>«اصطد!»</b> وإلا ستسحب ورقتين!
# وضع السرعة والتكديس
في <b>وضع السرعة</b> كل دور 10 ثوانٍ — وإن كان معك <b>نفس الورقة تماماً</b> يمكنك رميها في أي وقت حتى لو لم يكن دورك!
مع <b>التكديس</b>، العب +2 أو +4 فوق +2 لتمرير عقوبة أكبر للاعب التالي.`,
  };

  /* ---------- Go Fish (/gofish) ---------- */
  T.gofish = {
    en:`Collect <b>books</b>: all 4 cards of one rank (or any pair in <b>Quick Pairs</b>). Most books when the cards run out wins!
On your turn, <b>tap a card</b> in your hand, then <b>tap a player</b> at the table. That asks them for that rank. (With 2 players one tap is enough.)
<b>They have it:</b> they hand over every card of that rank and <b>you go again</b>.
<b>They don't:</b> they say <b>Go Fish!</b> Tap the <b>pond</b> in the middle to draw a card.
# Tips
Small tags under a player, like <b>7</b>, are cards the table knows they hold, because they asked for it or were given it. Ask them for it!
Draw the exact rank you asked for (<b>Fished your wish</b>) and you keep your turn. Run out of cards and you draw one automatically.`,
    ar:`اجمع <b>كتباً</b>: الأوراق الأربع من نفس الرتبة (أو أي زوج في <b>الأزواج السريعة</b>). صاحب أكبر عدد عند نفاد الأوراق يفوز!
في دورك <b>اضغط ورقة</b> من يدك، ثم <b>اضغط لاعباً</b> على الطاولة لتطلب منه تلك الرتبة. (مع لاعبَين تكفي ضغطة واحدة.)
<b>إن كانت لديه:</b> يعطيك كل أوراق تلك الرتبة <b>وتلعب مجدداً</b>.
<b>إن لم تكن لديه:</b> يقول <b>اصطد!</b> اضغط <b>البركة</b> في الوسط لتسحب ورقة.
# نصائح
الوسوم الصغيرة تحت اللاعب مثل <b>7</b> هي أوراق تعرف الطاولة أنها لديه، لأنه طلبها أو أخذها. اطلبها منه!
إذا سحبت نفس الرتبة التي طلبتها (<b>صيد الأمنية</b>) تحتفظ بدورك. وإذا نفدت أوراقك تسحب ورقة تلقائياً.`,
  };

  /* ---------- Circle Royale (/circle) ---------- */
  T.circle = {
    en:`Everyone drops into the arena as a round badge: your <b>anime avatar</b> or a <b>country flag</b> (pick it in the lobby). Bots fill the empty spots.
Walk over weapons, ammo, bandages, medkits and shields to pick them up. You carry <b>2 weapons</b>; stand on another one and tap <b>Swap</b> (or press E).
The purple <b>storm</b> closes in. Stay inside the circle or you lose health fast. The dashed ring shows where the next safe zone will be.
# Controls
<b>Phone:</b> left thumb moves. <b>Easy:</b> push the right stick to the edge to fire. <b>Pro:</b> drag to aim and hold FIRE. With Pro you can also tap <b>Move the buttons</b> in the lobby to put every button, the map and the health bar where you like. Matches turn sideways by themselves.
<b>Computer:</b> WASD to move, mouse to aim, click to fire. R reloads (press R again inside the gold part of the ring for an instant reload), H heals, 1 / 2 / Q switch weapons.
# How to win
Be the <b>last circle standing</b>. Out early? You watch whoever got you.`,
    ar:`يدخل الجميع الساحة كدائرة: <b>صورتك الأنمي</b> أو <b>علم بلدك</b> (اختره في الردهة). البوتات تملأ الأماكن الفارغة.
امشِ فوق الأسلحة والذخيرة والضمادات وحقائب الإسعاف والدروع لتأخذها. تحمل <b>سلاحين</b>؛ قف فوق سلاح آخر واضغط <b>تبديل</b> (أو E).
<b>العاصفة</b> البنفسجية تقترب. ابقَ داخل الدائرة وإلا تخسر صحتك بسرعة. الحلقة المتقطعة تُظهر المنطقة الآمنة التالية.
# التحكم
<b>الهاتف:</b> الإبهام الأيسر للحركة. <b>سهل:</b> ادفع العصا اليمنى للحافة لتطلق. <b>محترف:</b> اسحب للتصويب واضغط مطولاً على FIRE. ومع «محترف» اضغط <b>تحريك الأزرار</b> في الردهة لوضع كل زر والخريطة وشريط الصحة أينما تريد. المباراة تنقلب أفقياً تلقائياً.
<b>الكمبيوتر:</b> WASD للحركة، الفأرة للتصويب، النقر للإطلاق. R لإعادة التعبئة، H للعلاج، 1 / 2 / Q لتبديل السلاح.
# كيف تفوز
كن <b>آخر دائرة صامدة</b>. خرجت مبكراً؟ تشاهد من هزمك.`,
  };

  /* ---------- Last Fuse (/fuse) ---------- */
  T.fuse = {
    en:`The host picks one of five modes. Bots fill the empty spots. The host can also turn bots off.
<b>Bomb:</b> one team attacks, one defends, and you swap sides at half-time.
<b>Deathmatch, Snipers only, Shotguns only:</b> you come back 3 seconds after every knockout, and most kills wins. Play in teams or everyone for themselves.
<b>Gun race:</b> every kill gives you the next gun. The first to finish with the knife wins.
# Bomb mode
<b>Attack:</b> one of you carries the bomb. Take it to <b>A</b> or <b>B</b>, hold <b>Plant</b> for 3 seconds, then guard it until it blows.
<b>Defend:</b> keep them off both spots. If the bomb is planted you have 38 seconds. Defusing takes 7.5 seconds, or 4.5 with a <b>defuse kit</b>.
You get one life per round. Nothing tells you when somebody plants or defuses, but you can <b>hear</b> it, so listen for where it comes from.
Shots to the head do the most damage, and standing still makes you more accurate.
Some maps have stairs to a raised spot above a bomb site: a strong place to defend from.
# Money and guns
Everyone starts with a pistol and <b>$800</b>. Open <b>Buy</b> while the round counts down (or in its first 15 seconds, at your start).
You earn money for kills, for planting and defusing, and after every round. Losing several rounds in a row pays more each time. Money starts over at half-time.
Survive and you keep your gun. Die and it drops: anyone can pick it up. You can also drop a gun you bought for a friend.
A vest softens hits to the body, a helmet hits to the head. The lighter your weapon, the faster you run, and the <b>knife</b> is fastest.
# Controls
<b>Phone:</b> left thumb moves, right thumb looks. The gun fires by itself when you're on an enemy (turn that off in Menu). <b>Move the buttons</b> puts every button and the mini map where you like, and sets how see-through each one is.
<b>Play style:</b> choose Relaxed or Classic in the lobby. Relaxed has a steadier gun, a bit more health and aim help on phones and controllers. Classic has full recoil, so stop moving before you shoot. You can turn aim help on or off by itself.
<b>Computer:</b> WASD to move, mouse to look, left click to fire, right click to aim. B buys, 1 2 3 switch weapon, R reloads, X drops your gun. E plants, defuses or picks up. Space jumps, C crouches, Shift walks quietly, V swings the knife, G grenade, F smoke, middle click points at a spot for your team. Crouch while running to <b>slide</b>. Hold 4 or 5 to <b>peek</b> left or right round a corner. Change any key in Menu.
<b>Controller:</b> left stick moves, right stick looks. RT / R2 fires, LT / L2 aims, X / □ reloads, plants, defuses or picks up, Y / △ swaps weapon, A / ✕ jumps, B / ○ crouches, LB / L1 grenade, RB / R1 smoke, D-pad up buys. While you aim, click a stick to peek to that side.
<b>Gyro:</b> aim by tilting your phone, or a PlayStation or Switch Pro controller in Chrome or Edge on a computer. Turn it on in <b>Settings</b>, where you can also draw your own crosshair.
Everyone has the same field of view.
# How to win
Win a round by taking out the other team, by the bomb going off (attack), or by defusing it or running out the clock (defend). First team to the target wins the match. In the other modes, reach the number of kills first or be ahead when time runs out.`,
    ar:`يختار المضيف واحداً من خمسة أنماط. البوتات تملأ الأماكن الفارغة. ويمكن للمضيف إيقاف البوتات.
<b>القنبلة:</b> فريق يهاجم وفريق يدافع، وتتبدلون في منتصف المباراة.
<b>قتال مفتوح، قنّاصات فقط، بنادق خرطوش فقط:</b> تعود بعد 3 ثوانٍ من كل خروج، والأكثر قتلاً يفوز. العبوا فرقاً أو كل لاعب لنفسه.
<b>سباق الأسلحة:</b> كل قتل يمنحك السلاح التالي. أول من ينهي بالسكين يفوز.
# نمط القنبلة
<b>الهجوم:</b> أحدكم يحمل القنبلة. خذها إلى <b>A</b> أو <b>B</b> واضغط مطولاً على <b>زرع</b> لمدة 3 ثوانٍ، ثم احمها حتى تنفجر.
<b>الدفاع:</b> امنعهم من الموقعين. إذا زُرعت القنبلة فأمامك 38 ثانية. التفكيك يستغرق 7.5 ثوانٍ، أو 4.5 مع <b>عدة التفكيك</b>.
لك حياة واحدة في كل جولة. لا شيء يخبرك متى يزرع أحد القنبلة أو يفككها، لكنك <b>تسمع</b> ذلك، فأنصت لتعرف المصدر.
إصابة الرأس هي الأقوى، والوقوف ثابتاً يزيد الدقة.
في بعض الخرائط درج إلى مكان مرتفع فوق موقع القنبلة، وهو مكان قوي للدفاع.
# المال والأسلحة
يبدأ الجميع بمسدس و<b>800$</b>. افتح <b>شراء</b> أثناء العد التنازلي (أو في أول 15 ثانية من الجولة عند نقطة بدايتك).
تكسب المال من القتل والزرع والتفكيك وبعد كل جولة. خسارة عدة جولات متتالية تمنحك أكثر في كل مرة. يُصفَّر المال في منتصف المباراة.
إن نجوت تحتفظ بسلاحك، وإن مت سقط ويمكن لأي شخص التقاطه. ويمكنك أيضاً إسقاط سلاح اشتريته لصديق.
السترة تخفف إصابات الجسم، والخوذة إصابات الرأس. كلما كان سلاحك أخف ركضت أسرع، و<b>السكين</b> هي الأسرع.
# التحكم
<b>الهاتف:</b> الإبهام الأيسر للحركة والأيمن للنظر. السلاح يطلق وحده عندما تصوّب على خصم (يمكن إيقاف ذلك من القائمة). <b>تحريك الأزرار</b> يضع كل زر والخريطة الصغيرة حيث تريد، ويحدد وضوح كل منها.
<b>أسلوب اللعب:</b> اختر «مريح» أو «كلاسيكي» في غرفة الانتظار. المريح: سلاح أثبت وصحة أكثر قليلاً ومساعدة في التصويب على الهاتف ويد التحكم. الكلاسيكي: ارتداد كامل، فتوقف عن الحركة قبل أن تطلق. ويمكنك تشغيل مساعدة التصويب أو إيقافها وحدها.
<b>الكمبيوتر:</b> WASD للحركة والفأرة للنظر، النقر الأيسر للإطلاق والأيمن للتصويب. B للشراء، 1 2 3 لتبديل السلاح، R لإعادة التعبئة، X لإسقاط سلاحك. E للزرع أو التفكيك أو الالتقاط. المسافة للقفز، C للانحناء، Shift للمشي بهدوء، V للطعن، G قنبلة يدوية، F دخان، والنقر الأوسط يشير إلى مكان لفريقك. انحنِ أثناء الركض <b>لتنزلق</b>. اضغط مطولاً على 4 أو 5 <b>لتميل</b> يساراً أو يميناً من خلف زاوية. غيّر أي زر من القائمة.
<b>ذراع التحكم:</b> العصا اليسرى للحركة واليمنى للنظر. RT / R2 للإطلاق، LT / L2 للتصويب، X / □ لإعادة التعبئة أو الزرع أو التفكيك أو الالتقاط، Y / △ لتبديل السلاح، A / ✕ للقفز، B / ○ للانحناء، LB / L1 قنبلة يدوية، RB / R1 دخان، والسهم العلوي للشراء. أثناء التصويب اضغط إحدى العصوين لتميل إلى جهتها.
<b>الجايرو:</b> صوّب بإمالة هاتفك، أو بذراع PlayStation أو Switch Pro في Chrome أو Edge على الكمبيوتر. شغّله من <b>الإعدادات</b>، وفيها أيضاً تصمّم علامة التصويب.
مجال الرؤية واحد للجميع.
# كيف تفوز
تفوز بالجولة بإقصاء الفريق الآخر، أو بانفجار القنبلة (هجوم)، أو بتفكيكها أو انتهاء الوقت (دفاع). أول فريق يصل إلى الهدف يفوز بالمباراة. في الأنماط الأخرى، ابلغ عدد القتلات أولاً أو كن متقدماً عند انتهاء الوقت.`,
  };
  /* ---------- Skull (/bluff) ---------- */
  T.bluff = {
    en:`Everyone starts with 4 coasters: <b>3 Safe Sakura Blossoms</b> and <b>1 Trap Skull/Fox</b>.
<b>Step 1 — Stack:</b> Everyone secretly places 1 coaster face-down in front of them. On your turn, either stack another coaster OR start a <b>Bid</b>.
<b>Step 2 — Bid:</b> Guess how many <b>safe blossoms</b> you can flip without hitting a trap (e.g. "I can flip 3!"). Others must bid higher or <b>Pass</b>.
<b>Step 3 — Flip:</b> The highest bidder flips that many coasters — <b>always flipping their own stack first</b>!
# How to win
Flip all safe blossoms = <b>+1 point</b> (first to 2 points wins!). Hit a trap = you lose 1 coaster permanently.`,
    ar:`يبدأ كل لاعب بـ 4 أقراص: <b>3 أزهار آمنة</b> و<b>فخ واحد ملعون</b>.
<b>الخطوة 1 — الوضع:</b> يضع الجميع قرصاً واحداً مقلوباً أمامهم. في دورك إما أن تضيف قرصاً آخر أو تبدأ <b>المزايدة</b>.
<b>الخطوة 2 — المزايدة:</b> راهن كم <b>زهرة آمنة</b> تستطيع قلبها دون لمس الفخ (مثلاً: «أقلب 3!»). الباقون إما يرفعون الرهان أو ينسحبون.
<b>الخطوة 3 — القلب:</b> صاحب أعلى رهان يقلب العدد المطلوب — <b>ويبدأ دائماً بكومته الخاصة أولاً</b>!
# كيف تفوز
قلب كل الأزهار بنجاح = <b>+1 نقطة</b> (أول من يصل لنقطتين يفوز!). لمس الفخ = تخسر أحد أقراصك نهائياً.`,
  };

  /* ---------- Who Am I? (/mask) ---------- */
  T.mask = {
    en:`Everyone gets a secret card. <b>You can see everyone's card except your own.</b>
On your turn, ask <b>one yes/no question</b>. Type it and tap <b>Send</b>, or just ask on voice and tap <b>Asked out loud</b>.
Everyone else taps <b>Yes</b>, <b>No</b> or <b>Maybe</b>. Then it's the next player's turn.
Think you know? Tap <b>Guess who I am</b>. Type it, or say it on voice. If it's close or out loud, your friends tap <b>Right</b> or <b>Wrong</b>.
Stuck? You get one free clue, and can buy two more for 1 point each. Or tap <b>Give up</b> to see your card.
<b>Friends pick:</b> you choose the card for the next player round the table. Tap an idea or type any name.
# How to win
Get your card first for <b>+5</b>, second <b>+3</b>, third <b>+2</b>, then <b>+1</b>. Most points after all rounds wins.`,
    ar:`كل لاعب يحصل على بطاقة سرية. <b>ترى بطاقات الجميع ما عدا بطاقتك.</b>
في دورك اسأل <b>سؤال نعم/لا واحداً</b>. اكتبه واضغط <b>أرسل</b>، أو اسأله بصوتك واضغط <b>سألت بصوتي</b>.
الباقون يضغطون <b>نعم</b> أو <b>لا</b> أو <b>ربما</b>، ثم ينتقل الدور للاعب التالي.
تظن أنك عرفت؟ اضغط <b>خمّن من أنا</b>. اكتبه أو قله بصوتك. إذا كان التخمين قريباً أو بالصوت، يضغط أصدقاؤك <b>صح</b> أو <b>خطأ</b>.
علقت؟ لديك تلميح مجاني، ويمكنك أخذ تلميحين إضافيين مقابل نقطة لكل واحد. أو اضغط <b>استسلم</b> لترى بطاقتك.
<b>الأصدقاء يختارون:</b> أنت تختار بطاقة اللاعب التالي حول الطاولة. اختر فكرة أو اكتب أي اسم.
# كيف تفوز
أول من يعرف بطاقته يحصل على <b>+5</b>، الثاني <b>+3</b>، الثالث <b>+2</b>، ثم <b>+1</b>. صاحب أعلى نقاط بعد كل الجولات يفوز.`,
  };

  /* ---------- Codenames ---------- */
  T.codenames = {
    en:`Two teams: <b>Red</b> vs <b>Blue</b>. Each team picks 1 <b>Spymaster</b>; everyone else guesses.
Only Spymasters see the secret colour map of the 25 cards (your team's agents, neutral bystanders, and the deadly <b>Assassin</b>).
The Spymaster gives <b>one word + a number</b> (e.g. <b>OCEAN 2</b> = "2 of our cards link to ocean").
Guessers tap a card to mark it, then press <b>Lock in</b> to flip it.
# How to win
Find all your team's cards first to win! Picking a bystander or enemy card ends your turn. Picking the <b>Assassin</b> loses the game immediately.`,
    ar:`فريقان: <b>الأحمر</b> ضد <b>الأزرق</b>. يختار كل فريق <b>قائد جواسيس</b> واحداً والباقون يخمّنون.
القادة فقط يرون خريطة الألوان السرية للبطاقات الـ 25 (عملاء فريقك، بطاقات محايدة، و<b>القاتل</b>).
يعطي القائد <b>كلمة واحدة + رقماً</b> (مثلاً: <b>بحر 2</b> = «بطاقتان لنا مرتبطتان بالبحر»).
يضغط المخمّنون على بطاقة لتحديدها ثم <b>تأكيد</b> لكشفها.
# كيف تفوز
اعثر على كل بطاقات فريقك أولاً للفوز! كشف بطاقة محايدة أو للخصم يُنهي دوركم، ولمس <b>القاتل</b> يُخسّركم فوراً.`,
  };

  /* ---------- Fake Artist (/forged) ---------- */
  T.forged = {
    en:`Everyone gets the same secret thing to draw on one shared canvas — except the <b>Fake Artist</b>!
In <b>Clueless</b> mode, the Fake Artist only sees the category. In <b>Decoy</b> mode, they get a similar word and don't even know they're the fake!
On your turn, draw <b>one single brushstroke</b> and tap <b>Lock stroke</b>. Be clear enough to prove you know it, without making it too obvious for the fake!
When painting ends, inspect every artist's strokes (or hit <b>Replay</b>) and vote out the Fake Artist.
# How to win
Catch the Fake Artist = <b>+2 pts</b>. If caught, they get <b>one last guess</b> at the real subject to steal the round!`,
    ar:`يحصل الجميع على نفس الموضوع السري ليرسموه معاً على لوحة واحدة — ما عدا <b>الرسام المزوّر</b>!
في وضع <b>لا يعلم شيئاً</b> يرى المزوّر الفئة فقط. في وضع <b>مموّه</b> يحصل على كلمة قريبة ولا يعرف أنه المزوّر!
في دورك ارسم <b>خطاً واحداً متصلاً</b> ثم اضغط <b>تثبيت الخط</b>. لا تجعل رسمك واضحاً جداً حتى لا يكتشف المزوّر الكلمة!
بعد انتهاء الرسم افحصوا خطوط كل لاعب (أو اضغطوا <b>إعادة العرض</b>) وصوّتوا لكشف المزوّر.
# كيف تفوز
كشف المزوّر = <b>+2 نقطة</b>. إذا انكشف يحصل على <b>محاولة أخيرة</b> لتخمين الموضوع وسرقة الجولة!`,
  };

  /* ---------- Gartic Phone (/scroll) ---------- */
  T.scroll = {
    en:`<b>Step 1:</b> Everyone secretly writes a funny sentence (or taps <b>Inspire me</b>).
<b>Step 2:</b> Pass it on! Next you <b>draw</b> what someone else wrote, then the next person <b>guesses</b> your drawing, back and forth until every chain finishes.
<b>Step 3:</b> Watch every hilarious mutation unfold step-by-step in the <b>Reveal Theater</b> — and export any chain as a <b>Comic Strip PNG</b>!
# Modes
<b>Classic Telephone:</b> Write → Draw → Guess → Draw.
<b>Speed Chaos:</b> Fast 45s draw & 20s guess timers.
<b>Memory Knock-Off:</b> Study a drawing for 7 seconds, then redraw it from memory!`,
    ar:`<b>الخطوة 1:</b> يكتب كل لاعب جملة مضحكة سرّاً (أو يضغط <b>أعطني فكرة</b>).
<b>الخطوة 2:</b> تمرّر اللفافات! في كل خطوة إما <b>ترسم</b> ما كتبه غيرك أو <b>تخمّن</b> ما رسمه، بالتناوب حتى تنتهي السلسلة.
<b>الخطوة 3:</b> شاهدوا الكوارث المضحكة خطوة بخطوة في <b>مسرح الكشف</b> — واحفظوا أي سلسلة كـ <b>صورة كوميك PNG</b>!
# الأوضاع
<b>الهاتف الكلاسيكي:</b> كتابة ← رسم ← تخمين ← رسم.
<b>فوضى السرعة:</b> وقت سريع ومجنون (45ث رسم و20ث تخمين).
<b>نسخ من الذاكرة:</b> شاهد الرسمة 7 ثوانٍ فقط ثم أعد رسمها من ذاكرتك!`,
  };

  /* ---------- Quiplash (/clash) ---------- */
  T.clash = {
    en:`Every player secretly writes the funniest answer to 2 wild prompts.
Then answers go <b>head-to-head</b> on stage! Everyone else votes for the funnier punchline (and the AI roasts the losers).
# How to win
Every vote earns points, and winning 100% of votes triggers a <b>Unanimous Sweep Bonus</b>! The final round is worth <b>2× Double Points</b>.`,
    ar:`يكتب كل لاعب سرّاً أطرف رد على موقفين مجنونين.
بعدها تتواجه الردود <b>وجهاً لوجه</b> على المسرح! يصوّت الباقون للرد الأطرف، ويقصف الذكاء الاصطناعي الخاسرين.
# كيف تفوز
كل صوت يمنحك نقاطاً، والفوز بكل الأصوات يمنح <b>مكافأة الاكتساح</b>! والجولة الأخيرة بنقاط <b>مضاعفة ×2</b>.`,
  };

  /* ---------- Wavelength (/dial) ---------- */
  T.dial = {
    en:`One player is the <b>Psychic</b> and sees a hidden target spot on a two-sided scale (like <b>Overrated ↔ Underrated</b>).
The Psychic writes <b>one short clue</b> that sits at that exact spot on the scale.
Everyone else slides the <b>dial needle</b> to where they think the target is hiding and taps <b>Lock in</b>!
# Points
<b>Bullseye</b> = +4 pts · <b>Close</b> = +3 pts · <b>Warm</b> = +2 pts. The Psychic also earns up to +3 pts if friends guess close!`,
    ar:`يصبح أحد اللاعبين <b>العرّاف</b> ويرى هدفاً مخفياً على مقياس من طرفين (مثل <b>مبالغ فيه ↔ مظلوم</b>).
يكتب العرّاف <b>تلميحاً واحداً قصيراً</b> يناسب ذلك الموضع تماماً.
يحرّك باقي اللاعبين <b>إبرة المؤشر</b> إلى مكان الهدف المتوقع ويضغطون <b>تأكيد</b>!
# النقاط
<b>إصابة مباشرة</b> = +4 · <b>قريب</b> = +3 · <b>دافئ</b> = +2. ويكسب العرّاف حتى +3 نقاط عند نجاح تلميحه!`,
  };

  /* ---------- Guess the Silhouette ---------- */
  T.silhouette = {
    en:`<b>Silhouette Reveal:</b> An anime portrait starts hidden in shadow, blur, or zoom and clears up over time — answer faster for up to <b>+1000</b> points!
<b>Higher or Lower:</b> Pick which of the two anime characters has more AniList favourites.
<b>Speed Trivia:</b> Fast 4-choice trivia on anime, pop culture, food, or any custom AI topic.
# Streaks
Chain correct answers in a row for a <b>Streak Bonus</b> (up to +300 extra points per round!).`,
    ar:`<b>كشف الظل:</b> تبدأ صورة شخصية الأنمي مخفية بظل أو ضبابية أو تكبير وتوضح تدريجياً — أجب أسرع لتحصل حتى <b>+1000</b> نقطة!
<b>أعلى أم أقل:</b> اختر أي شخصية أنمي لديها معجبون أكثر على AniList.
<b>أسئلة السرعة:</b> أسئلة سريعة من 4 خيارات عن الأنمي أو الثقافة أو الطعام أو موضوع مخصص.
# السلسلة
الإجابات الصحيحة المتتالية تمنحك <b>مكافأة سلسلة</b> (حتى +300 نقطة إضافية في كل جولة!).`,
  };

  /* ---------- Werewolf ---------- */
  T.werewolf = {
    en:`Everyone gets a secret role: most are <b>Good (Village)</b>, and a few are <b>Evil (Werewolves)</b>.
<b>Night:</b> Wolves secretly pick someone to eliminate while special Good roles (Seer, Doctor, etc.) use their powers.
<b>Day:</b> See who fell, discuss in chat or VC, and vote out who you suspect!
# How to win
<b>Village wins</b> when all Evil players are gone. <b>Evil wins</b> when Evil outnumbers or equals Good.
# Key Roles
<b>Seer:</b> checks if 1 player is Good or Evil each night · <b>Doctor:</b> saves 1 player each night · <b>Knight:</b> survives 1 attack · <b>Mayor:</b> vote counts 2× · <b>Jester:</b> wins if voted out!`,
    ar:`يحصل الجميع على دور سري: الأغلبية في <b>فريق الخير (القرية)</b>، وقلّة في <b>فريق الشر (المستذئبون)</b>.
<b>الليل:</b> تختار الذئاب ضحية سرّاً بينما تستخدم أدوار الخير قدراتها (العرّاف، الطبيب، وغيرها).
<b>النهار:</b> تعرفون من سقط، تتناقشون، وتصوّتون لطرد المشتبه به!
# كيف تفوز
<b>تفوز القرية</b> عند إقصاء كل الأشرار. <b>يفوز الشر</b> عندما يتساوى عددهم مع الخير.
# أبرز الأدوار
<b>العرّاف:</b> يكشف الخير أو الشر ليلاً · <b>الطبيب:</b> يحمي لاعباً كل ليلة · <b>الفارس:</b> ينجو من هجوم واحد · <b>العمدة:</b> صوته يُحسب مرتين · <b>المهرّج:</b> يفوز إذا طُرد!`,
  };

  /* ---------- Imposter ---------- */
  T.imposter = {
    en:`Everyone gets the exact same secret word — except the <b>Imposter</b>!
In <b>Undercover</b> mode, the Imposter gets a similar word and doesn't know they're the fake. In <b>Clueless</b> mode, they only see the category.
Take turns giving <b>one short clue</b> without giving the word away, then debate and vote out the fake!
If a clue is way too obvious, tap <b>"Too obvious"</b> to flag it.
# How to win
Catch the Imposter = <b>+2 pts</b> (they still get 1 last guess at the secret word for +3!). Imposter escapes = <b>+3 to +4 pts</b>. Watch out for the <b>Jester</b> who wants to get voted out!`,
    ar:`يحصل الجميع على نفس الكلمة السرية — ما عدا <b>المحتال</b>!
في وضع <b>متخفّي</b> يحصل المحتال على كلمة قريبة ولا يعرف أنه المحتال. في وضع <b>لا يعلم الكلمة</b> يرى الفئة فقط.
أعطوا بالدور <b>تلميحاً قصيراً</b> دون فضح الكلمة، ثم تناقشوا وصوّتوا لطرد المحتال!
إذا كان تلميح ما فاضحاً جداً، اضغط <b>«واضح جداً»</b> للتبليغ عنه.
# كيف تفوز
كشف المحتال = <b>+2</b> (ويحصل على محاولة أخيرة لتخمين الكلمة مقابل +3!). هروب المحتال = <b>+3 إلى +4</b>. واحذروا <b>المهرّج</b> الذي يريد أن يُطرد!`,
  };

  /* ---------- Tier List ---------- */
  T.tierlist = {
    en:`Everyone ranks the same list of anime, characters, movies, or food from <b>S</b> (best) down to <b>F</b> (worst).
On phones, tap a poster then tap a tier letter. On desktop, drag and drop it!
Tap <b>"I'm done ranking"</b> when finished (or wait for the timer).
# The Reveal
Everyone's boards are revealed one by one, combined into the group's official tier list, and ruthlessly roasted by the AI!`,
    ar:`يرتّب الجميع نفس القائمة من الأنمي أو الشخصيات أو الأفلام أو الطعام من <b>S</b> (الأفضل) حتى <b>F</b> (الأسوأ).
على الجوال: اضغط على الصورة ثم على حرف الدرجة. على الكمبيوتر: اسحبها وأفلتها!
اضغط <b>«انتهيت من الترتيب»</b> عند الانتهاء (أو بانتهاء المؤقت).
# الكشف
تُكشف لوحات الجميع واحدة تلو الأخرى، وتُجمع في الترتيب الرسمي للمجموعة، ثم يقصف الذكاء الاصطناعي أذواقكم!`,
  };

  /* ---------- Draw It ---------- */
  T.draw = {
    en:`The AI invents a funny drawing prompt for everyone — play <b>Solo</b> or in <b>Teams</b> on one live shared canvas!
Draw before the timer runs out using brush, eraser, fill bucket, colours, undo & redo.
# Scoring
When rounds finish, either the <b>AI</b> or <b>other players</b> score every drawing out of 10 with roasts and comments. Highest total wins!`,
    ar:`يخترع الذكاء الاصطناعي فكرة مضحكة ليرسمها الجميع — العبوا <b>فردياً</b> أو في <b>فرق</b> على لوحة مشتركة مباشرة!
ارسم قبل انتهاء الوقت باستخدام الفرشاة والممحاة والتعبئة والألوان والتراجع.
# التقييم
عند انتهاء الجولات، يقيّم <b>الذكاء الاصطناعي</b> أو <b>اللاعبون</b> كل رسمة من 10 مع تعليقات وقصف. أعلى مجموع يفوز!`,
  };

  /* ---------- Zero-Resize Smooth Modal & Always-On Topbar "?" Button ---------- */
  const css = `
.howto-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:14px;border:1px solid var(--line-2,color-mix(in srgb,var(--fg) 20%,transparent));background:color-mix(in srgb,var(--fg) 5%,transparent);color:inherit;border-radius:0;padding:13px 16px;font:700 15px var(--body,system-ui);cursor:pointer;transition:background .15s,border-color .15s}
.howto-btn:hover{background:color-mix(in srgb,var(--fg) 10%,transparent);border-color:color-mix(in srgb,var(--lantern,#FF3E78) 55%,var(--line-2))}
.howto-btn svg{width:18px;height:18px}
.howto-btn small{font-weight:600;opacity:.65;font-size:12px}
.ht-top-btn{width:38px;height:38px;border-radius:50%;padding:0;flex:none;cursor:pointer;border:1px solid var(--line,color-mix(in srgb,var(--fg) 14%,transparent));background:color-mix(in srgb,var(--fg) 6%,transparent);color:var(--fg,#F4F6FF);display:inline-grid;place-items:center;transition:background .16s,border-color .16s,transform .14s,box-shadow .16s}
.ht-top-btn svg{width:19px;height:19px;display:block}
.ht-top-btn:hover{background:color-mix(in srgb,var(--fg) 13%,transparent);border-color:color-mix(in srgb,var(--gold,#FFC83D) 65%,var(--line-2));box-shadow:none;transform:translateY(-1px)}
@media (max-width:480px){.ht-top-btn{width:34px!important;height:34px!important}}
.howto-scrim{position:fixed;inset:0;z-index:270;direction:ltr;background:rgba(4,6,14,.76);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:flex;align-items:flex-end;justify-content:center;animation:howtoFade .18s ease-out}
@media (min-width:700px){.howto-scrim{align-items:center;padding:24px}}
.howto{background:linear-gradient(180deg,var(--night-2,#12172B),var(--night,#0A0D18));color:var(--fg,#F4F6FF);border:1px solid var(--line-2,color-mix(in srgb,var(--fg) 18%,transparent));width:min(620px,100%);max-height:86vh;max-height:86svh;border-radius:0 0 0 0;display:grid;grid-template-rows:auto auto 1fr auto;overflow:hidden;box-shadow:0 -20px 60px rgba(0,0,0,.82);animation:howtoUp .26s cubic-bezier(.22,1,.36,1)}
@media (min-width:700px){.howto{border-radius:0}}
.howto header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 18px 10px}
.howto header h2{font-size:23px;margin:0;line-height:1.2}
.howto .x{border:1px solid var(--line,color-mix(in srgb,var(--fg) 12%,transparent));background:color-mix(in srgb,var(--fg) 7%,transparent);color:inherit;width:36px;height:36px;border-radius:50%;font-size:20px;line-height:1;cursor:pointer;flex:none;transition:background .15s}
.howto .x:hover{background:color-mix(in srgb,var(--fg) 14%,transparent)}
.howto .langs{position:relative;display:grid;grid-template-columns:1fr 1fr 1fr;gap:0;margin:4px 18px 12px;padding:4px;border-radius:0;background:color-mix(in srgb,var(--fg) 6%,transparent);border:1px solid var(--line,color-mix(in srgb,var(--fg) 12%,transparent))}
.howto .langs .pill{position:absolute;top:4px;bottom:4px;left:4px;width:calc((100% - 8px)/3);border-radius:0;background:var(--paper,#F5F7FF);box-shadow:0 4px 14px rgba(0,0,0,.3);transition:transform .24s cubic-bezier(.22,1,.36,1);pointer-events:none}
.howto .langs[data-active="ar"] .pill{transform:translateX(100%)}
.howto .langs[data-active="zh"] .pill{transform:translateX(200%)}
.howto .langs button{position:relative;z-index:1;border:0;background:none;color:var(--muted,#97A3C6);border-radius:0;padding:9px 8px;font:700 15px/1.2 var(--body,system-ui);cursor:pointer;transition:color .2s ease}
.howto .langs button.on{color:var(--ink,#0D1122)}
.howto .body-scroll{overflow-y:auto;overscroll-behavior:contain;padding:2px 20px 18px;scrollbar-gutter:stable}
.howto .panes{display:grid;align-items:start}
.howto .pane{grid-area:1/1;transition:opacity .2s cubic-bezier(.22,1,.36,1),transform .22s cubic-bezier(.22,1,.36,1);will-change:opacity,transform}
.howto .pane[aria-hidden="true"]{opacity:0;transform:translateY(5px);pointer-events:none;visibility:hidden}
.howto .pane[aria-hidden="false"]{opacity:1;transform:none;visibility:visible}
.howto .pane h3{font-size:16.5px;font-weight:800;letter-spacing:0;margin:16px 0 8px;font-family:inherit;color:var(--gold,#FFC83D)}
.howto .pane ol{margin:0;padding:0;list-style:none;display:grid;gap:10px;counter-reset:s}
.howto .pane li{position:relative;padding-inline-start:36px;font-size:15px;line-height:1.58;color:inherit}
.howto .pane ol.steps li::before{counter-increment:s;content:counter(s);position:absolute;inset-inline-start:0;top:2px;width:26px;height:26px;border-radius:50%;background:var(--lantern,#FF3E78);color:var(--on-lantern,#fff);font:800 13px/26px var(--body,system-ui);text-align:center}
.howto .pane ol.bullets li::before{content:"";position:absolute;inset-inline-start:9px;top:.62em;width:8px;height:8px;border-radius:50%;background:var(--gold,#FFC83D)}
.howto .pane.ar{font-family:"Cairo","Plus Jakarta Sans",system-ui,sans-serif}
.howto .pane.ar li{font-size:15.5px;line-height:1.7}
.howto footer{padding:10px 18px calc(14px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--line,color-mix(in srgb,var(--fg) 10%,transparent))}
.howto footer button{width:100%;border:0;border-radius:0;padding:13px;background:var(--lantern,#FF3E78);color:var(--on-lantern,#fff);font:800 16px var(--body,system-ui);cursor:pointer;transition:filter .15s,transform .12s}
.howto footer button:active{transform:scale(.98)}
@keyframes howtoUp{from{transform:translateY(22px);opacity:0}}
@keyframes howtoFade{from{opacity:0}}
@media (prefers-reduced-motion:reduce){.howto,.howto-scrim,.howto .langs .pill,.howto .pane{animation:none;transition:none}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const ICON = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5"/><path d="M12 17.5h.01"/></svg>';
  const get = () => {
    if(window.I18n) return I18n.get();
    try{ return localStorage.getItem("agn:lang") === "ar" || localStorage.getItem("howtoLang") === "ar" ? "ar" : "en"; }catch(e){ return "en"; }
  };
  const set = l => {
    const clean = l === "ar" || l === "zh" ? l : "en";
    if(window.I18n) I18n.set(clean);
    else{ try{ localStorage.setItem("agn:lang", clean); localStorage.setItem("howtoLang", clean); }catch(e){} }
  };
  function bodyHTML(game, lang){
    const lines = ((lang === "zh" ? window.AGN_ZH?.how[game] : T[game]?.[lang]) || T[game]?.en || "").split("\n").map(s=>s.trim()).filter(Boolean);
    let html = "", list = [], first = true;
    const flush = () => { if(list.length) html += `<ol class="${first ? "steps" : "bullets"}">${list.map(x=>`<li>${x}</li>`).join("")}</ol>`; list = []; };
    for(const ln of lines){
      if(ln.startsWith("#")){ flush(); first = false; html += `<h3>${ln.slice(1).trim()}</h3>`; }
      else list.push(ln);
    }
    flush();
    return html;
  }
  function open(game){
    close();
    let lang = get();
    const box = document.createElement("div"); box.className = "howto-scrim"; box.id = "howto";
    box.setAttribute("data-no-i18n", "1");
    box.innerHTML = `<div class="howto" role="dialog" aria-modal="true">
      <header><h2></h2><button class="x" type="button">×</button></header>
      <div class="langs" role="tablist" data-active="${lang}"><span class="pill" aria-hidden="true"></span>${LANGS.map(x=>`<button type="button" role="tab" data-lang="${x.id}" lang="${x.id}">${x.name}</button>`).join("")}</div>
      <div class="body-scroll"><div class="panes">${LANGS.map(L=>`<div class="pane ${L.id}" data-pane="${L.id}" dir="${L.dir}" lang="${L.id}" aria-hidden="${L.id!==lang}">${bodyHTML(game, L.id)}</div>`).join("")}</div></div>
      <footer><button type="button" class="done"></button></footer></div>`;
    const dlg = box.querySelector(".howto");
    const h2 = box.querySelector("header h2");
    const xBtn = box.querySelector(".x");
    const tabsEl = box.querySelector(".langs");
    const scrollEl = box.querySelector(".body-scroll");
    const doneBtn = box.querySelector(".done");

    const paint = (resetScroll) => {
      const ui = UI[lang] || UI.en;
      dlg.setAttribute("aria-label", ui.title);
      h2.textContent = ui.title;
      h2.style.fontFamily = lang === "ar" ? '"Cairo","Plus Jakarta Sans",system-ui,sans-serif' : "";
      xBtn.setAttribute("aria-label", ui.close);
      doneBtn.textContent = ui.close;
      tabsEl.dataset.active = lang;
      box.querySelectorAll("[data-lang]").forEach(btn => {
        const on = btn.dataset.lang === lang;
        btn.classList.toggle("on", on);
        btn.setAttribute("aria-selected", String(on));
      });
      box.querySelectorAll("[data-pane]").forEach(p => {
        p.setAttribute("aria-hidden", String(p.dataset.pane !== lang));
      });
      if(resetScroll) scrollEl.scrollTop = 0;
    };
    paint(false);
    box.onclick = e => {
      const b = e.target.closest("[data-lang]");
      if(b){
        if(b.dataset.lang === lang) return;
        lang = b.dataset.lang;
        paint(true);
        set(lang);
        if(lang === "zh" && !window.AGN_ZH && window.I18n) I18n.onChange(() => { if(box.isConnected) box.querySelector('[data-pane="zh"]').innerHTML = bodyHTML(game, "zh"); });
        return;
      }
      if(e.target === box || e.target.closest(".x") || e.target.closest(".done")) close();
    };
    document.body.appendChild(box);
  }
  function close(){
    const b = document.getElementById("howto");
    if(!b) return false;
    b.remove();
    return true;
  }
  function button(game, extraStyle=""){
    return `<button type="button" class="howto-btn" data-howto="${game}" style="${extraStyle}">${ICON}<span>How to play</span> <small data-no-i18n="1">English · العربية · 中文</small></button>`;
  }

  // Always mount a quick "?" rules button in the top bar of every game page so players can check rules mid-game!
  function mountTopbarButton(){
    const slug = (location.pathname || "").replace(/^\/+|\/+$/g, "").toLowerCase();
    if(!slug || !T[slug]) return;
    const hdr = document.querySelector("header.top, .bar .wrap");
    if(!hdr || hdr.querySelector(":scope > .ht-top-btn")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ht-top-btn";
    b.title = "How to play";
    b.setAttribute("aria-label", "How to play");
    b.innerHTML = ICON;
    b.onclick = () => { if(window.Juice && Juice.sfx) Juice.sfx.click(); open(slug); };
    const before = hdr.querySelector(":scope > .lang-btn, :scope > .th-btn, :scope > #soundBtn, :scope > .timer");
    before ? hdr.insertBefore(b, before) : hdr.appendChild(b);
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountTopbarButton);
  else mountTopbarButton();
  document.addEventListener("click", e => { const b = e.target.closest("[data-howto]"); if(b) open(b.dataset.howto); });
  document.addEventListener("keydown", e => { if(e.key === "Escape") close(); });
  if(window.BackGuard) BackGuard.onBack(close);
  window.HowTo = {button, open, close, mountTopbarButton};
})();
