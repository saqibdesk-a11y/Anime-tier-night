/* Country flags drawn in code (no downloads, works offline), for round player badges.
   Flags.list  -> [[code, name], ...] sorted by name
   Flags.name(code), Flags.has(code)
   Flags.canvas(code, size=96) -> a square canvas (cached), ready to clip into a circle.
   Simple flags are exact; ones with detailed emblems are simplified so they still read at badge size. */
(function(){
  const PI2 = Math.PI * 2;
  function star(c,x,y,r,col,n){n=n||5;c.fillStyle=col;c.beginPath();for(let i=0;i<n*2;i++){const a=-Math.PI/2+i*Math.PI/n,rr=i%2?r*.42:r;c.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}c.closePath();c.fill()}
  function disc(c,x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,PI2);c.fill()}
  const hz=(c,s,cols,ws)=>{ws=ws||cols.map(()=>1);const t=ws.reduce((a,b)=>a+b,0);let y=0;cols.forEach((k,i)=>{c.fillStyle=k;const h=s*ws[i]/t;c.fillRect(0,y,s,h+1);y+=h})};
  const vt=(c,s,cols,ws)=>{ws=ws||cols.map(()=>1);const t=ws.reduce((a,b)=>a+b,0);let x=0;cols.forEach((k,i)=>{c.fillStyle=k;const w=s*ws[i]/t;c.fillRect(x,0,w+1,s);x+=w})};

  /* Hand-drawn ones (from the original Circle Royale). */
  const DRAWN = {
    PK:(c,s)=>{c.fillStyle='#01411c';c.fillRect(0,0,s,s);c.fillStyle='#fff';c.fillRect(0,0,s*.25,s);disc(c,s*.6,s*.52,s*.24,'#fff');disc(c,s*.67,s*.45,s*.21,'#01411c');star(c,s*.74,s*.36,s*.08,'#fff')},
    US:(c,s)=>{for(let i=0;i<13;i++){c.fillStyle=i%2?'#fff':'#b22234';c.fillRect(0,i*s/13,s,s/13+1)}c.fillStyle='#3c3b6e';c.fillRect(0,0,s*.48,s*7/13);for(let i=0;i<4;i++)for(let j=0;j<3;j++)disc(c,s*(.07+i*.11),s*(.08+j*.14),s*.025,'#fff')},
    GB:(c,s)=>{c.fillStyle='#012169';c.fillRect(0,0,s,s);const ln=(w,col)=>{c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(0,0);c.lineTo(s,s);c.moveTo(s,0);c.lineTo(0,s);c.stroke()};ln(s*.2,'#fff');ln(s*.07,'#c8102e');c.fillStyle='#fff';c.fillRect(s*.36,0,s*.28,s);c.fillRect(0,s*.36,s,s*.28);c.fillStyle='#c8102e';c.fillRect(s*.41,0,s*.18,s);c.fillRect(0,s*.41,s,s*.18)},
    IN:(c,s)=>{hz(c,s,['#ff9933','#fff','#138808']);c.strokeStyle='#000080';c.lineWidth=s*.03;c.beginPath();c.arc(s/2,s/2,s*.12,0,PI2);c.stroke();disc(c,s/2,s/2,s*.03,'#000080')},
    BD:(c,s)=>{c.fillStyle='#006a4e';c.fillRect(0,0,s,s);disc(c,s*.45,s*.5,s*.27,'#f42a41')},
    TR:(c,s)=>{c.fillStyle='#e30a17';c.fillRect(0,0,s,s);disc(c,s*.42,s*.5,s*.25,'#fff');disc(c,s*.48,s*.5,s*.2,'#e30a17');star(c,s*.7,s*.5,s*.1,'#fff')},
    SA:(c,s)=>{c.fillStyle='#006c35';c.fillRect(0,0,s,s);c.strokeStyle='#fff';c.lineCap='round';c.lineWidth=s*.05;c.beginPath();c.moveTo(s*.22,s*.4);c.bezierCurveTo(s*.35,s*.28,s*.45,s*.48,s*.55,s*.36);c.bezierCurveTo(s*.62,s*.28,s*.7,s*.44,s*.78,s*.36);c.stroke();c.lineWidth=s*.035;c.beginPath();c.moveTo(s*.24,s*.62);c.lineTo(s*.76,s*.62);c.moveTo(s*.7,s*.56);c.lineTo(s*.7,s*.68);c.stroke()},
    AE:(c,s)=>{hz(c,s,['#00732f','#fff','#000']);c.fillStyle='#ff0000';c.fillRect(0,0,s*.28,s)},
    EG:(c,s)=>{hz(c,s,['#ce1126','#fff','#000']);disc(c,s/2,s/2,s*.08,'#c09300')},
    NG:(c,s)=>vt(c,s,['#008751','#fff','#008751']),
    ID:(c,s)=>hz(c,s,['#ce1126','#fff']),
    CN:(c,s)=>{c.fillStyle='#de2910';c.fillRect(0,0,s,s);star(c,s*.3,s*.32,s*.15,'#ffde00');star(c,s*.55,s*.16,s*.05,'#ffde00');star(c,s*.63,s*.28,s*.05,'#ffde00');star(c,s*.63,s*.43,s*.05,'#ffde00');star(c,s*.55,s*.55,s*.05,'#ffde00')},
    JP:(c,s)=>{c.fillStyle='#fff';c.fillRect(0,0,s,s);disc(c,s/2,s/2,s*.27,'#bc002d')},
    BR:(c,s)=>{c.fillStyle='#009c3b';c.fillRect(0,0,s,s);c.fillStyle='#ffdf00';c.beginPath();c.moveTo(s*.06,s*.5);c.lineTo(s*.5,s*.14);c.lineTo(s*.94,s*.5);c.lineTo(s*.5,s*.86);c.closePath();c.fill();disc(c,s/2,s/2,s*.2,'#002776');c.strokeStyle='#fff';c.lineWidth=s*.03;c.beginPath();c.arc(s*.5,s*.75,s*.3,-2.2,-.95);c.stroke()},
    AR:(c,s)=>{hz(c,s,['#74acdf','#fff','#74acdf']);disc(c,s/2,s/2,s*.09,'#f6b40e')},
    MX:(c,s)=>{vt(c,s,['#006847','#fff','#ce1126']);disc(c,s/2,s/2,s*.09,'#8c5a2b')},
    CA:(c,s)=>{vt(c,s,['#d52b1e','#fff','#d52b1e'],[1,2,1]);star(c,s/2,s*.48,s*.19,'#d52b1e',7);c.fillStyle='#d52b1e';c.fillRect(s*.485,s*.55,s*.03,s*.17)},
    DE:(c,s)=>hz(c,s,['#000','#dd0000','#ffce00']),
    FR:(c,s)=>vt(c,s,['#0055a4','#fff','#ef4135']),
    IT:(c,s)=>vt(c,s,['#009246','#fff','#ce2b37']),
    ES:(c,s)=>hz(c,s,['#aa151b','#f1bf00','#aa151b'],[1,2,1]),
  };

  /* Everyone else, in a tiny drawing language (all numbers are fractions of the badge size):
     h c[:w] ...   horizontal stripes          v c[:w] ...   vertical stripes
     f c           fill                         st n c1 c2    n alternating horizontal stripes
     r x y w h c   rectangle                    d x y r c     disc            u x y r c   ring
     e x y rx ry c ellipse                      s x y r c [n] star (n points)
     t c depth     triangle from the hoist      p c x y x y … polygon
     n c w         Nordic cross                 + c w         centred cross   x c w   saltire
     w c1 c2       top/bottom vs left/right quarters (Jamaica, Burundi)
     ds c w        band bottom-left to top-right    db c w   band top-left to bottom-right
     dg c          top-left triangle            m x y r c dx [dy]  crescent (inner circle moved by dx,dy)
     hd x y r c1 c2  disc, top half c1 / bottom c2   ck x y w h n c1 c2   chequers
     zz x c n d    serrated hoist (Qatar, Bahrain)   uj x y w h   small Union Jack
     ry x y n c    sun rays from a point                                                         */
  const SPEC = {
    // ---------- Africa ----------
    DZ:'v #006233 #fff; m .5 .5 .2 #d21034 .06; s .58 .5 .08 #d21034',
    AO:'h #cc092f #000; s .5 .5 .12 #ffcb00',
    BJ:'h #fcd116 #e8112d; r 0 0 .4 1 #008751',
    BW:'h #6da9d2:9 #fff:1 #000:4 #fff:1 #6da9d2:9',
    BF:'h #ef2b2d #009e49; s .5 .5 .14 #fcd116',
    BI:'w #ce1126 #1eb53a; x #fff .13; d .5 .5 .24 #fff; s .5 .41 .06 #ce1126 6; s .42 .56 .06 #ce1126 6; s .58 .56 .06 #ce1126 6',
    CV:'h #003893:6 #fff:1 #cf2027:1 #fff:1 #003893:3; u .38 .62 .15 #f7d116',
    CM:'v #007a5e #ce1126 #fcd116; s .5 .5 .1 #fcd116',
    CF:'h #003082 #fff #289728 #ffce00; r .42 0 .16 1 #d21034; s .18 .12 .07 #ffce00',
    TD:'v #002664 #fecb00 #c60c30',
    KM:'h #ffc61e #fff #ce1126 #3a75c4; t #3d8e33 .5; m .17 .5 .12 #fff .05',
    CG:'f #dc241f; dg #009543; ds #fbde4a .24',
    CD:'f #007fff; ds #f7d618 .3; ds #ce1021 .19; s .2 .2 .1 #f7d618',
    CI:'v #f77f00 #fff #009e60',
    DJ:'h #6ab2e7 #12ad2b; t #fff .5; s .17 .5 .08 #d7141a',
    GQ:'h #3e9a00 #fff #e32118; t #0073ce .3; d .5 .5 .06 #9b9b9b',
    ER:'h #12ad2b #4189dd; t #ea0437 1; u .27 .5 .12 #ffc726',
    SZ:'h #3e5eb9:3 #ffd900:1 #b10c0c:6 #ffd900:1 #3e5eb9:3; hd .5 .5 .15 #fff #000',
    ET:'h #078930 #fcdd09 #da121a; d .5 .5 .2 #0f47af; s .5 .5 .13 #fcdd09',
    GA:'h #009e60 #fcd116 #3a75c4',
    GM:'h #ce1126:6 #fff:1 #0c1c8c:4 #fff:1 #3a7728:6',
    GH:'h #ce1126 #fcd116 #006b3f; s .5 .5 .13 #000',
    GN:'v #ce1126 #fcd116 #009460',
    GW:'h #fcd116 #009e49; r 0 0 .38 1 #ce1126; s .19 .5 .1 #000',
    KE:'h #000:6 #fff:1 #bb0000:6 #fff:1 #006600:6; e .5 .5 .12 .28 #fff; e .5 .5 .1 .26 #bb0000; e .5 .5 .04 .26 #000',
    LS:'h #00209f #fff #009543; d .5 .5 .09 #000',
    LR:'st 11 #bf0a30 #fff; r 0 0 .45 .45 #002868; s .225 .225 .13 #fff',
    LY:'h #e70013:1 #000:2 #239e46:1; m .48 .5 .14 #fff .05; s .58 .5 .06 #fff',
    MG:'h #fc3d32 #007e3a; r 0 0 .33 1 #fff',
    MW:'h #000 #ce1126 #339e35; hd .5 .33 .13 #ce1126 #000',
    ML:'v #14b53a #fcd116 #ce1126',
    MR:'h #d01c1f:1 #00a95c:5 #d01c1f:1; m .5 .54 .2 #ffd700 0 -.08; s .5 .36 .07 #ffd700',
    MU:'h #ea2839 #1a206d #ffd500 #00a551',
    MA:'f #c1272d; s .5 .5 .22 #006233',
    MZ:'h #007168:5 #fff:1 #000:5 #fff:1 #fce100:5; t #d21034 .45; s .15 .5 .1 #fce100',
    NA:'f #009543; dg #003580; ds #fff .32; ds #d21034 .22; s .2 .2 .1 #ffce00 12',
    NE:'h #e05206 #fff #0db02b; d .5 .5 .1 #e05206',
    RW:'h #00a1de:2 #fad201:1 #20603d:1; d .78 .25 .09 #e5be01; ry .78 .25 14 #e5be01',
    ST:'h #12ad2b:2 #ffce00:3 #12ad2b:2; t #d21034 .3; s .52 .5 .08 #000; s .74 .5 .08 #000',
    SN:'v #00853f #fdef42 #e31b23; s .5 .5 .12 #00853f',
    SC:'f #fff; p #003f87 0 1 0 0 .33 0; p #fcd856 0 1 .33 0 .67 0; p #d62828 0 1 .67 0 1 0 1 .33; p #007a3d 0 1 1 .67 1 1',
    SL:'h #1eb53a #fff #0072c6',
    SO:'f #4189dd; s .5 .5 .2 #fff',
    ZA:'h #de3831 #002395; r 0 .35 1 .3 #fff; r 0 .41 1 .18 #007a4d; t #ffb612 .44; t #000 .37',
    SS:'h #000:3 #fff:1 #da121a:3 #fff:1 #078930:3; t #0f47af .42; s .13 .5 .08 #fcdd09',
    SD:'h #d21034 #fff #000; t #007229 .4',
    TZ:'f #00a3dd; dg #1eb53a; ds #fcd116 .34; ds #000 .24',
    TG:'h #006a4e #ffce00 #006a4e #ffce00 #006a4e; r 0 0 .45 .6 #d21034; s .22 .3 .12 #fff',
    TN:'f #e70013; d .5 .5 .22 #fff; m .5 .5 .16 #e70013 .05; s .56 .5 .08 #e70013',
    UG:'h #000 #fcdc04 #d90000 #000 #fcdc04 #d90000; d .5 .5 .17 #fff',
    ZM:'f #198a00; r .6 .5 .134 .5 #de2010; r .734 .5 .133 .5 #000; r .867 .5 .133 .5 #ef7d00; e .78 .27 .09 .05 #ef7d00',
    ZW:'h #319208 #ffd200 #de2010 #000 #de2010 #ffd200 #319208; t #fff .45; s .14 .5 .09 #de2010',
    // ---------- Americas ----------
    AG:'f #ce1126; p #000 0 0 1 0 .5 1; d .5 .3 .13 #fcd116; r 0 0 1 .3 #000; p #0072c6 .2 .4 .8 .4 .5 1; p #fff .32 .64 .68 .64 .5 1',
    BS:'h #00abc9 #fae042 #00abc9; t #000 .45',
    BB:'v #00267f #ffc726 #00267f; r .48 .3 .04 .45 #000; r .38 .3 .24 .05 #000',
    BZ:'h #ce1126:1 #003f87:8 #ce1126:1; d .5 .5 .26 #fff; u .5 .5 .22 #3c7a2f',
    BO:'h #d52b1e #f9e300 #007934',
    CL:'h #fff #d52b1e; r 0 0 .4 .5 #0039a6; s .2 .25 .1 #fff',
    CO:'h #fcd116:2 #003893:1 #ce1126:1',
    CR:'h #002b7f:1 #fff:1 #ce1126:2 #fff:1 #002b7f:1',
    CU:'st 5 #002a8f #fff; t #cf142b .5; s .17 .5 .1 #fff',
    DM:'f #006b3f; + #fcd116 .2; + #000 .13; + #fff .06; d .5 .5 .17 #d41c30; d .5 .5 .07 #006b3f',
    DO:'f #fff; r 0 0 .44 .44 #002d62; r .56 0 .44 .44 #ce1126; r 0 .56 .44 .44 #ce1126; r .56 .56 .44 .44 #002d62; d .5 .5 .05 #006300',
    EC:'h #ffdd00:2 #034ea2:1 #ed1c24:1; e .5 .5 .08 .1 #8b5a2b',
    SV:'h #0047ab #fff #0047ab; d .5 .5 .08 #ffcc00; u .5 .5 .1 #3e7b3e',
    GD:'f #ce1126; r .1 .1 .8 .8 #007a5e; p #fcd116 .1 .1 .9 .1 .5 .5; p #fcd116 .1 .9 .9 .9 .5 .5; d .5 .5 .1 #ce1126; s .5 .5 .06 #fcd116',
    GT:'v #4997d0 #fff #4997d0; u .5 .5 .1 #6c9a3b',
    GY:'f #009e49; p #fff 0 0 1 .5 0 1; p #fcd116 0 .05 .9 .5 0 .95; p #000 0 0 .5 .5 0 1; p #ce1126 0 .07 .43 .5 0 .93',
    HT:'h #00209f #d21034; r .36 .36 .28 .28 #fff; d .5 .52 .06 #016a16',
    HN:'h #0073cf #fff #0073cf; s .5 .5 .06 #0073cf; s .36 .44 .05 #0073cf; s .64 .44 .05 #0073cf; s .36 .56 .05 #0073cf; s .64 .56 .05 #0073cf',
    JM:'w #009b3a #000; x #fed100 .14',
    KN:'f #ce1126; dg #009e49; ds #fcd116 .32; ds #000 .22; s .38 .62 .06 #fff; s .62 .38 .06 #fff',
    LC:'f #66ccff; p #fff .5 .1 .78 .9 .22 .9; p #000 .5 .2 .7 .9 .3 .9; p #fcd116 .5 .55 .74 .9 .26 .9',
    VC:'v #002674:1 #fcd022:2 #009e60:1; d .42 .45 .07 #009e60; d .58 .45 .07 #009e60; d .5 .6 .07 #009e60',
    NI:'h #0067c6 #fff #0067c6; p #2b7a3f .44 .56 .56 .56 .5 .44',
    PA:'f #fff; r .5 0 .5 .5 #d21034; r 0 .5 .5 .5 #005293; s .25 .25 .1 #005293; s .75 .75 .1 #d21034',
    PY:'h #d52b1e #fff #0038a8; u .5 .5 .1 #2c6e2c; s .5 .5 .05 #fcd116',
    PE:'v #d91023 #fff #d91023',
    SR:'h #377e3f:2 #fff:1 #b40a2d:4 #fff:1 #377e3f:2; s .5 .5 .14 #ecc81d',
    TT:'f #ce1126; db #fff .32; db #000 .23',
    UY:'st 9 #fff #0038a8; r 0 0 .45 .55 #fff; d .22 .27 .1 #fcd116; ry .22 .27 16 #fcd116',
    VE:'h #ffcc00 #00247d #cf142b; s .3 .55 .035 #fff; s .38 .46 .035 #fff; s .46 .42 .035 #fff; s .54 .42 .035 #fff; s .62 .46 .035 #fff; s .7 .55 .035 #fff',
    PR:'st 5 #ed0000 #fff; t #0050f0 .5; s .17 .5 .1 #fff',
    // ---------- Asia & Middle East ----------
    AF:'v #000 #d32011 #007a36; u .5 .5 .13 #fff; d .5 .5 .05 #fff',
    AM:'h #d90012 #0033a0 #f2a800',
    AZ:'h #00b5e2 #ef3340 #509e2f; m .47 .5 .13 #fff .045; s .58 .5 .06 #fff 8',
    BH:'f #ce1126; zz .3 #fff 5 .12',
    BT:'f #ff4e12; dg #ffd520; e .5 .5 .2 .1 #fff',
    BN:'f #f7e017; db #fff .22; db #000 .13; d .5 .5 .13 #cf1126; m .5 .54 .09 #f7e017 0 -.04',
    KH:'h #032ea1:1 #e00025:2 #032ea1:1; r .32 .4 .36 .2 #fff; r .45 .32 .1 .1 #fff',
    CY:'f #fff; e .5 .45 .24 .12 #d57800; e .5 .66 .14 .04 #4e5b31',
    GE:'f #fff; + #ff0000 .18; + #ff0000 .05; r .17 .12 .06 .18 #ff0000; r .11 .18 .18 .06 #ff0000; r .77 .12 .06 .18 #ff0000; r .71 .18 .18 .06 #ff0000; r .17 .7 .06 .18 #ff0000; r .11 .76 .18 .06 #ff0000; r .77 .7 .06 .18 #ff0000; r .71 .76 .18 .06 #ff0000',
    HK:'f #de2910; s .5 .5 .24 #fff 5; d .5 .5 .05 #de2910',
    IR:'h #239f40 #fff #da0000; d .5 .5 .09 #da0000; d .5 .5 .05 #fff; r .48 .42 .04 .16 #da0000',
    IQ:'h #ce1126 #fff #000; r .3 .45 .4 .08 #007a3d; s .5 .42 .05 #007a3d',
    IL:'f #fff; r 0 .12 1 .12 #0038b8; r 0 .76 1 .12 #0038b8; sd .5 .5 .17 #0038b8',
    JO:'h #000 #fff #007a3d; t #ce1126 .5; s .17 .5 .07 #fff 7',
    KZ:'f #00afca; d .5 .44 .14 #fec50c; ry .5 .44 24 #fec50c; e .5 .64 .18 .04 #fec50c; r .06 .08 .05 .84 #fec50c',
    KW:'h #007a3d #fff #ce1126; p #000 0 0 .3 .33 .3 .67 0 1',
    KG:'f #e8112d; s .5 .5 .26 #ffef00 20; d .5 .5 .14 #ffef00; u .5 .5 .1 #e8112d',
    LA:'h #ce1126:1 #002868:2 #ce1126:1; d .5 .5 .15 #fff',
    LB:'h #ed1c24:1 #fff:2 #ed1c24:1; p #00a651 .5 .3 .68 .64 .32 .64; r .48 .62 .04 .08 #00a651',
    MO:'f #00785e; e .5 .64 .17 .05 #fff; d .5 .5 .13 #fff; r .37 .5 .26 .14 #00785e; s .5 .28 .06 #fcd116',
    MY:'st 14 #cc0001 #fff; r 0 0 .5 .57 #010066; m .2 .28 .15 #fc0 .045; s .34 .28 .09 #fc0 14',
    MV:'f #d21034; r .2 .25 .6 .5 #007e3a; m .52 .5 .14 #fff .055',
    MN:'v #c4272f #015197 #c4272f; d .17 .56 .06 #f9cf02; d .17 .38 .04 #f9cf02; r .1 .66 .14 .06 #f9cf02',
    MM:'h #fecb00 #34b233 #ea2839; s .5 .52 .26 #fff',
    NP:'f #fff; p #003893 .04 0 .94 .48 .36 .48 .94 1 .04 1; p #dc143c .1 .08 .8 .44 .26 .44 .82 .95 .1 .95; m .3 .3 .09 #fff 0 -.05; d .3 .75 .09 #fff',
    KP:'h #024fa2:3 #fff:1 #ed1c27:11 #fff:1 #024fa2:3; d .35 .5 .15 #fff; s .35 .5 .13 #ed1c27',
    KR:'f #fff; hd .5 .5 .2 #cd2e3a #0047a0; r .13 .14 .14 .03 #000; r .13 .19 .14 .03 #000; r .13 .24 .14 .03 #000; r .73 .76 .14 .03 #000; r .73 .81 .14 .03 #000; r .73 .86 .14 .03 #000; r .73 .14 .14 .03 #000; r .13 .81 .14 .03 #000',
    OM:'h #fff #db161b #008000; r 0 0 .3 1 #db161b; d .15 .15 .07 #fff',
    PS:'h #000 #fff #009736; t #ee2a35 .45',
    PH:'h #0038a8 #ce1126; t #fff .5; d .17 .5 .07 #fcd116; ry .17 .5 8 #fcd116; s .05 .14 .03 #fcd116; s .05 .86 .03 #fcd116; s .4 .5 .03 #fcd116',
    QA:'f #8a1538; zz .32 #fff 9 .09',
    SG:'h #ef3340 #fff; m .2 .25 .14 #fff .05; s .32 .16 .035 #fff; s .4 .22 .035 #fff; s .38 .32 .035 #fff; s .27 .32 .035 #fff; s .25 .22 .035 #fff',
    LK:'f #ffbe29; r .05 .05 .12 .9 #00534e; r .17 .05 .12 .9 #eb7400; r .33 .05 .62 .9 #8d153a; e .64 .5 .14 .12 #ffbe29',
    SY:'h #ce1126 #fff #000; s .35 .5 .08 #007a3d; s .65 .5 .08 #007a3d',
    TW:'f #fe0000; r 0 0 .5 .5 #000095; s .25 .25 .15 #fff 12; d .25 .25 .07 #fff',
    TJ:'h #cc0000:2 #fff:3 #006600:2; e .5 .52 .07 .04 #f8c300; s .5 .4 .03 #f8c300; s .42 .42 .03 #f8c300; s .58 .42 .03 #f8c300',
    TH:'h #a51931:1 #f4f5f8:1 #2d2a4a:2 #f4f5f8:1 #a51931:1',
    TL:'f #dc241f; t #ffc726 .5; t #000 .33; s .12 .5 .07 #fff',
    TM:'f #00843d; r .14 0 .18 1 #d22630; m .62 .3 .12 #fff .045; s .76 .24 .03 #fff; s .76 .36 .03 #fff',
    UZ:'h #0099b5:5 #ce1126:.4 #fff:5 #ce1126:.4 #1eb53a:5; m .2 .16 .1 #fff .035; s .36 .1 .025 #fff; s .44 .1 .025 #fff; s .52 .1 .025 #fff',
    VN:'f #da251d; s .5 .5 .26 #ffff00',
    YE:'h #ce1126 #fff #000',
    // ---------- Europe ----------
    AL:'f #e41e20; e .5 .5 .2 .26 #000; s .5 .3 .06 #000',
    AD:'v #10069f #fedf00 #d50032; e .5 .5 .09 .12 #c7b37f',
    AT:'h #ed2939 #fff #ed2939',
    BY:'h #c8313e:2 #4aa657:1; r 0 0 .14 1 #fff; ck .03 0 .08 1 10 #c8313e #fff',
    BE:'v #000 #fae042 #ed2939',
    BA:'f #002395; p #fecb00 .28 0 .78 0 .78 .78; s .22 .1 .04 #fff; s .3 .26 .04 #fff; s .38 .42 .04 #fff; s .46 .58 .04 #fff; s .54 .74 .04 #fff; s .62 .9 .04 #fff',
    BG:'h #fff #00966e #d62612',
    HR:'h #ff0000 #fff #171796; ck .36 .28 .28 .34 5 #ff0000 #fff',
    CZ:'h #fff #d7141a; t #11457e .5',
    DK:'f #c8102e; n #fff .14',
    EE:'h #0072ce #000 #fff',
    FI:'f #fff; n #003580 .18',
    GR:'st 9 #0d5eaf #fff; r 0 0 .44 .56 #0d5eaf; r .17 0 .1 .56 #fff; r 0 .23 .44 .1 #fff',
    HU:'h #ce2939 #fff #477050',
    IS:'f #02529c; n #fff .22; n #dc1e35 .11',
    IE:'v #169b62 #fff #ff883e',
    XK:'f #244aa5; p #d0a650 .32 .4 .46 .3 .66 .38 .7 .62 .5 .7 .36 .62; s .3 .22 .04 #fff; s .4 .17 .04 #fff; s .5 .15 .04 #fff; s .6 .17 .04 #fff; s .7 .22 .04 #fff; s .2 .3 .04 #fff',
    LV:'h #9e3039:2 #fff:1 #9e3039:2',
    LI:'h #002b7f #ce1126; p #ffd83d .17 .28 .33 .28 .35 .18 .25 .1 .15 .18',
    LT:'h #fdb913 #006a44 #c1272d',
    LU:'h #ed2939 #fff #00a1de',
    MT:'v #fff #cf142b; + #c0c0c0 0; r .1 .06 .14 .04 #a0a0a0; r .15 .01 .04 .14 #a0a0a0',
    MD:'v #0046ae #ffd200 #cc092f; e .5 .5 .09 .13 #b07e44',
    MC:'h #ce1126 #fff',
    ME:'f #d4af3a; r .05 .05 .9 .9 #c40308; e .5 .5 .17 .2 #d4af3a',
    NL:'h #ae1c28 #fff #21468b',
    MK:'f #d20000; ry .5 .5 8 #ffe600; d .5 .5 .14 #ffe600; u .5 .5 .14 #d20000',
    NO:'f #ba0c2f; n #fff .24; n #00205b .12',
    PL:'h #fff #dc143c',
    PT:'v #046a38:2 #da291c:3; d .4 .5 .16 #ffe900; d .4 .5 .11 #da291c; e .4 .5 .065 .08 #fff',
    RO:'v #002b7f #fcd116 #ce1126',
    RU:'h #fff #0039a6 #d52b1e',
    SM:'h #fff #5eb6e4; e .5 .5 .1 .13 #d4af3a; e .5 .5 .07 .1 #5eb6e4',
    RS:'h #c6363c #0c4076 #fff; e .35 .46 .1 .14 #c6363c; e .35 .46 .07 .1 #fff; + #c6363c 0',
    SK:'h #fff #0b4ea2 #ee1c25; e .36 .52 .15 .2 #fff; e .36 .5 .13 .18 #ee1c25; r .34 .34 .04 .28 #fff; r .27 .4 .18 .04 #fff; r .29 .48 .14 .04 #fff; hd .36 .66 .07 #0b4ea2 #0b4ea2',
    SI:'h #fff #005da4 #ed1c24; e .3 .38 .1 .13 #005da4; e .3 .38 .07 .1 #fff; p #005da4 .23 .44 .3 .34 .37 .44',
    SE:'f #006aa7; n #fecc02 .18',
    CH:'f #da291c; r .42 .2 .16 .6 #fff; r .2 .42 .6 .16 #fff',
    UA:'h #0057b7 #ffd700',
    VA:'v #ffe000 #fff; u .75 .52 .1 #c0a000; r .74 .3 .02 .2 #b0b0b0',
    CY_:'',
    ENG:'f #fff; + #ce1124 .18',
    SCT:'f #005eb8; x #fff .18',
    WLS:'h #fff #00b140; e .5 .52 .24 .18 #c8102e; d .66 .38 .07 #c8102e',
    // ---------- Oceania ----------
    AU:'f #012169; uj 0 0 .5 .5; s .25 .76 .11 #fff 7; s .75 .2 .05 #fff 7; s .62 .45 .05 #fff 7; s .87 .4 .05 #fff 7; s .75 .8 .05 #fff 7',
    NZ:'f #012169; uj 0 0 .5 .5; s .75 .22 .065 #fff; s .75 .22 .045 #cc142b; s .62 .45 .065 #fff; s .62 .45 .045 #cc142b; s .87 .42 .065 #fff; s .87 .42 .045 #cc142b; s .75 .78 .065 #fff; s .75 .78 .045 #cc142b',
    FJ:'f #68bfe5; uj 0 0 .5 .5; e .72 .55 .13 .17 #fff; r .6 .4 .24 .07 #ce1126',
    PG:'f #000; p #ce1126 0 0 1 0 1 1; e .72 .3 .12 .07 #fcd116; s .22 .6 .05 #fff; s .32 .72 .05 #fff; s .2 .82 .05 #fff; s .12 .72 .05 #fff',
    SB:'f #0051ba; p #215b33 0 1 1 1 1 0; ds #fcd116 .08; s .12 .12 .04 #fff; s .3 .12 .04 #fff; s .12 .3 .04 #fff; s .3 .3 .04 #fff; s .21 .21 .04 #fff',
    VU:'h #d21034 #009543; p #000 0 0 .55 .5 0 1; p #fdce12 0 .04 .48 .5 0 .96; p #000 0 .1 .4 .5 0 .9; u .16 .5 .09 #fdce12',
    WS:'f #ce1126; r 0 0 .5 .5 #002b7f; s .25 .12 .06 #fff; s .12 .25 .06 #fff; s .38 .22 .06 #fff; s .25 .38 .06 #fff; s .3 .28 .035 #fff',
    TO:'f #c10000; r 0 0 .5 .5 #fff; r .2 .08 .1 .34 #c10000; r .08 .2 .34 .1 #c10000',
    KI:'h #ce1126:5 #003f87:1 #fff:1 #003f87:1 #fff:1 #003f87:1; hd .5 .55 .18 #fcd116 #003f87; ry .5 .55 12 #fcd116; d .5 .55 .12 #fcd116',
    MH:'f #003893; ds #fff .12; ds #dd7500 .06; s .22 .22 .12 #fff 24',
    FM:'f #75b2dd; s .5 .25 .08 #fff; s .25 .5 .08 #fff; s .75 .5 .08 #fff; s .5 .75 .08 #fff',
    PW:'f #4aadd6; d .42 .5 .24 #ffde00',
    NR:'f #002b7f; r 0 .45 1 .1 #ffc61e; s .3 .74 .1 #fff 12',
    TV:'f #5b97b1; uj 0 0 .5 .5; s .65 .62 .045 #ffce00; s .75 .45 .045 #ffce00; s .88 .3 .045 #ffce00; s .8 .78 .045 #ffce00; s .9 .62 .045 #ffce00; s .58 .85 .045 #ffce00',
  };
  delete SPEC.CY_;

  const NAMES = {
    PK:'Pakistan',US:'United States',GB:'United Kingdom',IN:'India',BD:'Bangladesh',TR:'Türkiye',SA:'Saudi Arabia',AE:'United Arab Emirates',EG:'Egypt',NG:'Nigeria',ID:'Indonesia',CN:'China',JP:'Japan',BR:'Brazil',AR:'Argentina',MX:'Mexico',CA:'Canada',DE:'Germany',FR:'France',IT:'Italy',ES:'Spain',
    DZ:'Algeria',AO:'Angola',BJ:'Benin',BW:'Botswana',BF:'Burkina Faso',BI:'Burundi',CV:'Cape Verde',CM:'Cameroon',CF:'Central African Republic',TD:'Chad',KM:'Comoros',CG:'Congo',CD:'DR Congo',CI:"Côte d'Ivoire",DJ:'Djibouti',GQ:'Equatorial Guinea',ER:'Eritrea',SZ:'Eswatini',ET:'Ethiopia',GA:'Gabon',GM:'Gambia',GH:'Ghana',GN:'Guinea',GW:'Guinea-Bissau',KE:'Kenya',LS:'Lesotho',LR:'Liberia',LY:'Libya',MG:'Madagascar',MW:'Malawi',ML:'Mali',MR:'Mauritania',MU:'Mauritius',MA:'Morocco',MZ:'Mozambique',NA:'Namibia',NE:'Niger',RW:'Rwanda',ST:'São Tomé and Príncipe',SN:'Senegal',SC:'Seychelles',SL:'Sierra Leone',SO:'Somalia',ZA:'South Africa',SS:'South Sudan',SD:'Sudan',TZ:'Tanzania',TG:'Togo',TN:'Tunisia',UG:'Uganda',ZM:'Zambia',ZW:'Zimbabwe',
    AG:'Antigua and Barbuda',BS:'Bahamas',BB:'Barbados',BZ:'Belize',BO:'Bolivia',CL:'Chile',CO:'Colombia',CR:'Costa Rica',CU:'Cuba',DM:'Dominica',DO:'Dominican Republic',EC:'Ecuador',SV:'El Salvador',GD:'Grenada',GT:'Guatemala',GY:'Guyana',HT:'Haiti',HN:'Honduras',JM:'Jamaica',KN:'Saint Kitts and Nevis',LC:'Saint Lucia',VC:'Saint Vincent and the Grenadines',NI:'Nicaragua',PA:'Panama',PY:'Paraguay',PE:'Peru',SR:'Suriname',TT:'Trinidad and Tobago',UY:'Uruguay',VE:'Venezuela',PR:'Puerto Rico',
    AF:'Afghanistan',AM:'Armenia',AZ:'Azerbaijan',BH:'Bahrain',BT:'Bhutan',BN:'Brunei',KH:'Cambodia',CY:'Cyprus',GE:'Georgia',HK:'Hong Kong',IR:'Iran',IQ:'Iraq',IL:'Israel',JO:'Jordan',KZ:'Kazakhstan',KW:'Kuwait',KG:'Kyrgyzstan',LA:'Laos',LB:'Lebanon',MO:'Macau',MY:'Malaysia',MV:'Maldives',MN:'Mongolia',MM:'Myanmar',NP:'Nepal',KP:'North Korea',KR:'South Korea',OM:'Oman',PS:'Palestine',PH:'Philippines',QA:'Qatar',SG:'Singapore',LK:'Sri Lanka',SY:'Syria',TW:'Taiwan',TJ:'Tajikistan',TH:'Thailand',TL:'Timor-Leste',TM:'Turkmenistan',UZ:'Uzbekistan',VN:'Vietnam',YE:'Yemen',
    AL:'Albania',AD:'Andorra',AT:'Austria',BY:'Belarus',BE:'Belgium',BA:'Bosnia and Herzegovina',BG:'Bulgaria',HR:'Croatia',CZ:'Czechia',DK:'Denmark',EE:'Estonia',FI:'Finland',GR:'Greece',HU:'Hungary',IS:'Iceland',IE:'Ireland',XK:'Kosovo',LV:'Latvia',LI:'Liechtenstein',LT:'Lithuania',LU:'Luxembourg',MT:'Malta',MD:'Moldova',MC:'Monaco',ME:'Montenegro',NL:'Netherlands',MK:'North Macedonia',NO:'Norway',PL:'Poland',PT:'Portugal',RO:'Romania',RU:'Russia',SM:'San Marino',RS:'Serbia',SK:'Slovakia',SI:'Slovenia',SE:'Sweden',CH:'Switzerland',UA:'Ukraine',VA:'Vatican City',ENG:'England',SCT:'Scotland',WLS:'Wales',
    AU:'Australia',NZ:'New Zealand',FJ:'Fiji',PG:'Papua New Guinea',SB:'Solomon Islands',VU:'Vanuatu',WS:'Samoa',TO:'Tonga',KI:'Kiribati',MH:'Marshall Islands',FM:'Micronesia',PW:'Palau',NR:'Nauru',TV:'Tuvalu',
  };
  // extra words people might type in the search box
  const ALSO = {US:'usa america',GB:'uk britain england',AE:'uae emirates dubai',TR:'turkey',KR:'korea',KP:'korea dprk',CI:'ivory coast',CD:'congo drc zaire',CZ:'czech republic',NL:'holland',MM:'burma',SZ:'swaziland',CV:'cabo verde',TL:'east timor',VA:'holy see',MK:'macedonia',BA:'bosnia',RU:'russian federation',PS:'gaza west bank',SA:'ksa',CN:'prc'};

  function draw(c, s, spec){
    const n = v => parseFloat(v) * s;
    for(const raw of spec.split(';')){
      const a = raw.trim().split(/\s+/); const op = a.shift();
      if(!op) continue;
      const stripes = list => { const cols = [], ws = []; for(const t of list){ const [col, w] = t.split(':'); cols.push(col); ws.push(w ? parseFloat(w) : 1); } return [cols, ws]; };
      if(op === 'h' || op === 'v'){ const [cols, ws] = stripes(a); (op === 'h' ? hz : vt)(c, s, cols, ws); }
      else if(op === 'f'){ c.fillStyle = a[0]; c.fillRect(0, 0, s, s); }
      else if(op === 'st'){ const k = +a[0]; for(let i = 0; i < k; i++){ c.fillStyle = i % 2 ? a[2] : a[1]; c.fillRect(0, i*s/k, s, s/k + 1); } }
      else if(op === 'r'){ c.fillStyle = a[4]; c.fillRect(n(a[0]), n(a[1]), n(a[2]), n(a[3])); }
      else if(op === 'd') disc(c, n(a[0]), n(a[1]), n(a[2]), a[3]);
      else if(op === 'u'){ c.strokeStyle = a[3]; c.lineWidth = s*.035; c.beginPath(); c.arc(n(a[0]), n(a[1]), n(a[2]), 0, PI2); c.stroke(); }
      else if(op === 'e'){ c.fillStyle = a[4]; c.beginPath(); c.ellipse(n(a[0]), n(a[1]), n(a[2]), n(a[3]), 0, 0, PI2); c.fill(); }
      else if(op === 's') star(c, n(a[0]), n(a[1]), n(a[2]), a[3], a[4] ? +a[4] : 5);
      else if(op === 't'){ c.fillStyle = a[0]; c.beginPath(); c.moveTo(0, 0); c.lineTo(n(a[1]), s/2); c.lineTo(0, s); c.closePath(); c.fill(); }
      else if(op === 'p'){ c.fillStyle = a[0]; c.beginPath(); for(let i = 1; i + 1 < a.length; i += 2) c.lineTo(n(a[i]), n(a[i+1])); c.closePath(); c.fill(); }
      else if(op === 'n'){ const w = n(a[1]); c.fillStyle = a[0]; c.fillRect(s*.36 - w/2, 0, w, s); c.fillRect(0, s/2 - w/2, s, w); }
      else if(op === '+'){ const w = n(a[1]); if(!w) continue; c.fillStyle = a[0]; c.fillRect(s/2 - w/2, 0, w, s); c.fillRect(0, s/2 - w/2, s, w); }
      else if(op === 'x'){ c.strokeStyle = a[0]; c.lineWidth = n(a[1]); c.beginPath(); c.moveTo(0, 0); c.lineTo(s, s); c.moveTo(s, 0); c.lineTo(0, s); c.stroke(); }
      else if(op === 'w'){ c.fillStyle = a[1]; c.fillRect(0, 0, s, s); c.fillStyle = a[0]; c.beginPath(); c.moveTo(0, 0); c.lineTo(s, 0); c.lineTo(s/2, s/2); c.closePath(); c.moveTo(0, s); c.lineTo(s, s); c.lineTo(s/2, s/2); c.closePath(); c.fill(); }
      else if(op === 'ds' || op === 'db'){ c.strokeStyle = a[0]; c.lineWidth = n(a[1]); c.beginPath(); if(op === 'ds'){ c.moveTo(-s*.1, s*1.1); c.lineTo(s*1.1, -s*.1); } else { c.moveTo(-s*.1, -s*.1); c.lineTo(s*1.1, s*1.1); } c.stroke(); }
      else if(op === 'dg'){ c.fillStyle = a[0]; c.beginPath(); c.moveTo(0, 0); c.lineTo(s, 0); c.lineTo(0, s); c.closePath(); c.fill(); }
      else if(op === 'm'){ // crescent: the outer disc minus a shifted inner one
        const x = n(a[0]), y = n(a[1]), r = n(a[2]), dx = n(a[4] || 0), dy = n(a[5] || 0);
        c.save(); c.beginPath(); c.arc(x, y, r, 0, PI2); c.clip();
        c.fillStyle = a[3]; c.beginPath(); c.rect(x - r - 2, y - r - 2, r*2 + 4, r*2 + 4); c.arc(x + dx, y + dy, r*.82, 0, PI2, true); c.fill('evenodd'); c.restore();
      }
      else if(op === 'hd'){ const x = n(a[0]), y = n(a[1]), r = n(a[2]); c.fillStyle = a[3]; c.beginPath(); c.arc(x, y, r, Math.PI, PI2); c.fill(); c.fillStyle = a[4]; c.beginPath(); c.arc(x, y, r, 0, Math.PI); c.fill(); }
      else if(op === 'ck'){ const x = n(a[0]), y = n(a[1]), w = n(a[2]), h = n(a[3]), k = +a[4]; const cw = w / Math.max(1, Math.round(k * w / h)), ch = h / k;
        for(let i = 0; i * cw < w - .5; i++) for(let j = 0; j < k; j++){ c.fillStyle = (i + j) % 2 ? a[6] : a[5]; c.fillRect(x + i*cw, y + j*ch, cw + .5, ch + .5); } }
      else if(op === 'zz'){ const x = n(a[0]), k = +a[2], d = n(a[3]); c.fillStyle = a[1]; c.beginPath(); c.moveTo(0, 0); c.lineTo(x, 0);
        for(let i = 0; i < k; i++){ c.lineTo(x + d, s*(i + .5)/k); c.lineTo(x, s*(i + 1)/k); } c.lineTo(0, s); c.closePath(); c.fill(); }
      else if(op === 'uj'){ c.save(); c.beginPath(); c.rect(n(a[0]), n(a[1]), n(a[2]), n(a[3])); c.clip(); c.translate(n(a[0]), n(a[1])); c.scale(parseFloat(a[2]), parseFloat(a[3])); DRAWN.GB(c, s); c.restore(); }
      else if(op === 'ry'){ const x = n(a[0]), y = n(a[1]), k = +a[2]; c.fillStyle = a[3];
        for(let i = 0; i < k; i++){ const t = i * PI2 / k, w = Math.PI / k * .5; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(t - w)*s*1.5, y + Math.sin(t - w)*s*1.5); c.lineTo(x + Math.cos(t + w)*s*1.5, y + Math.sin(t + w)*s*1.5); c.closePath(); c.fill(); } }
      else if(op === 'sd'){ const x = n(a[0]), y = n(a[1]), r = n(a[2]); c.strokeStyle = a[3]; c.lineWidth = s*.03;
        for(const f of [1, -1]){ c.beginPath(); for(let i = 0; i < 3; i++){ const t = -Math.PI/2*f + i*PI2/3; c.lineTo(x + Math.cos(t)*r, y + Math.sin(t)*r); } c.closePath(); c.stroke(); } }
    }
  }

  const cache = {};
  const list = Object.keys(NAMES).filter(k => DRAWN[k] || SPEC[k]).map(k => [k, NAMES[k]]).sort((a, b) => a[1].localeCompare(b[1]));
  // country names in the reader's language come from the device
  const local = {}, said = code => { const l = window.I18n ? I18n.get() : "en"; if(l === "en") return NAMES[code]; const m = local[l] = local[l] || {};
    if(!m[code]){ try{ m[code] = new Intl.DisplayNames([l === "zh" ? "zh-CN" : l], {type:"region", fallback:"none"}).of(code); }catch(e){} m[code] = m[code] || NAMES[code]; } return m[code]; };
  const Flags = {
    list,
    has: code => !!(DRAWN[code] || SPEC[code]),
    name: code => said(code) || code,
    search(q){
      const t = String(q || "").trim().toLowerCase();
      if(!t) return list.map(([k]) => [k, said(k)]);
      return list.map(([k, nm]) => [k, said(k), nm]).filter(([k, own, nm]) => own.toLowerCase().includes(t) || nm.toLowerCase().includes(t) || k.toLowerCase() === t || (ALSO[k] || "").includes(t));
    },
    canvas(code, size){
      size = size || 96;
      if(!Flags.has(code)) code = "PK";
      const key = code + "@" + size;
      if(cache[key]) return cache[key];
      const c = document.createElement("canvas"); c.width = c.height = size;
      const x = c.getContext("2d");
      if(DRAWN[code]) DRAWN[code](x, size); else draw(x, size, SPEC[code]);
      return cache[key] = c;
    },
    random(){ return list[Math.floor(Math.random() * list.length)][0]; },
  };
  window.Flags = Flags;
})();
