/* 细胞生物学实验 · 实验复习题库（依据 ima「细胞生物学实验」知识库整理） */
(function () {
  'use strict';

  var MITOSIS = [
    { k: '间期', tag: '准备', cls: 'cl-p0',
      d: '细胞核内染色质分布均匀，核形态明显，核内可看到 1–3 个透明发亮的核仁；完成 DNA 复制与有关蛋白质合成，为分裂做准备。',
      see: '核大而圆、染色浅而均匀，可见亮核仁；看不到明显染色体。' },
    { k: '前期', tag: '凝缩', cls: 'cl-p1',
      d: '细胞核膨大，核中染色质浓缩成染色丝，并逐渐缩短变粗，形成具有一定形态的染色体；晚前期核仁、核膜逐渐消失，纺锤体开始形成。',
      see: '核内出现深紫红色粗线状、颗粒状或短杆状染色体，核膜尚完整或正消失，染色体散乱分布。' },
    { k: '中期', tag: '排板', cls: 'cl-p2',
      d: '染色体更加缩短变粗，排列在细胞中央形成赤道板；这时染色体已纵裂成两条染色单体，但着丝粒未分裂，纺锤丝与着丝粒相连。',
      see: '染色体最粗短、着色最深，整齐排成一条横线（赤道板），呈“一”字或星状。' },
    { k: '后期', tag: '分家', cls: 'cl-p3',
      d: '着丝粒纵裂，形成的两组染色单体（子染色体）分别向细胞两极移动，两极各得到一套与母细胞相同的染色体。',
      see: '可见两组分开的 V 形/J 形染色体，分别朝两极移动，中间有明显间隙。' },
    { k: '末期', tag: '重建', cls: 'cl-p4',
      d: '移到两极的染色体解螺旋、伸长变细成为染色丝，最后形成染色质；核仁、核膜重新出现，纺锤体消失。在两个新核之间凝聚成细胞板，进而形成细胞壁，形成两个子细胞。',
      see: '两端各有一个新核，中央出现细胞板/新细胞壁，即将分成两个子细胞。' }
  ];

  var MEIOSIS_OVERVIEW = [
    ['总特点', '染色体只复制一次，而细胞连续分裂两次；一个二倍体性母细胞形成四个单倍体性细胞（n）。高等植物花粉母细胞经减数分裂产生四个小孢子，小孢子进一步发育为花粉粒。'],
    ['过程顺序', '间期（前间期）→ 减数第一次分裂（前期 I：细线期、偶线期、粗线期、双线期、终变期；中期 I；后期 I；末期 I）→ 中间期 → 减数第二次分裂（前期 II、中期 II、后期 II、末期 II）→ 四分染色体（四分体）→ 幼期单核花粉粒。'],
    ['第一次分裂的关键', '同源染色体联会、交叉互换并分离；着丝粒不分裂，染色体数目减半（2n → n）。'],
    ['第二次分裂的关键', '类似有丝分裂，着丝粒分裂、姐妹染色单体分开；无 DNA 复制，最终形成 4 个单倍体细胞。']
  ];

  var MEIOSIS = [
    { k: '间期（前间期）', sub: '减 I 前', d: '染色体复制（DNA 复制一次），核大、染色质呈细丝状，核仁明显；为两次连续分裂做物质准备。' },
    { k: '前期 I · 细线期', sub: '减 I 前', d: '染色体开始凝缩，呈细长线状，相互缠绕如线团，尚看不出染色单体。' },
    { k: '前期 I · 偶线期', sub: '减 I 前', d: '同源染色体两两配对（联会），形成二价体；联会复合体形成。' },
    { k: '前期 I · 粗线期', sub: '减 I 前', d: '染色体明显缩短变粗，每条染色体含两条姐妹染色单体；非姐妹染色单体间发生交叉互换，是基因重组的关键时期。' },
    { k: '前期 I · 双线期', sub: '减 I 前', d: '同源染色体开始分开，但在交叉处仍相连，呈 X、8、O、V 等形状；交叉逐渐向端部移动（端化）。' },
    { k: '前期 I · 终变期', sub: '减 I 前', d: '染色体最粗短、染色最深，交叉移至端部，核仁、核膜逐渐消失；是观察计数染色体数目的最佳时期。' },
    { k: '中期 I', sub: '减 I', d: '二价体（四分体）排列在赤道板两侧，同源染色体成对存在；着丝粒不分裂，与有丝分裂中期单条染色体排板不同。' },
    { k: '后期 I', sub: '减 I', d: '同源染色体彼此分离，分别移向细胞两极；着丝粒不分裂，每条染色体仍由两条姐妹染色单体组成，故每极染色体数减半。' },
    { k: '末期 I', sub: '减 I', d: '染色体到达两极后部分解螺旋，核膜、核仁重现，形成两个子核/两个子细胞（部分植物末期 I 不明显）。' },
    { k: '中间期', sub: '过渡', d: '两次分裂之间的短暂间期，不进行 DNA 复制，直接进入第二次分裂。' },
    { k: '前期 II', sub: '减 II', d: '染色体重新凝缩，核膜、核仁消失，在两个细胞中分别形成纺锤体。' },
    { k: '中期 II', sub: '减 II', d: '每条染色体（含两条姐妹染色单体）的着丝粒排列在赤道板上，形态类似有丝分裂中期，但细胞内染色体数为 n。' },
    { k: '后期 II', sub: '减 II', d: '着丝粒分裂，姐妹染色单体分开成为两条子染色体，分别向两极移动。' },
    { k: '末期 II / 四分染色体时期', sub: '减 II', d: '染色体解螺旋，核膜、核仁重现，形成 4 个单倍体细胞，即四分体（四分染色体时期），随后发育为幼期单核花粉粒。' }
  ];

  var PHOTO_QUIZ = [
    {
      id: 'q-photo-1',
      title: '看图识期 ① · 课堂实拍照片（洋葱/大蒜根尖压片）',
      img: 'assets/img/cell-prophase.jpg',
      caption: '实拍显微视野：改良苯酚品红染色，染色体呈紫红色、细胞质不着色（照片由手机翻拍显微镜视野）',
      q: '视野中多数细胞呈长方形砖块状排列，核膜尚完整，核内染色质已浓缩成深紫红色粗线状、颗粒状染色体，散在核中，未见染色体排成赤道板或分成两组向两极移动。这些细胞主要处于什么时期？',
      opts: ['有丝分裂间期', '有丝分裂前期', '有丝分裂中期', '有丝分裂后期', '减数第一次分裂后期'],
      ans: 1,
      explain: '答案：有丝分裂前期（视野中另有少量间期细胞）。<br><b>判断依据：</b>① 细胞呈长方形、成行排列，有细胞壁，是洋葱/大蒜根尖分生区体细胞，而非圆形的花粉母细胞；② 核内染色质已浓缩成粗线状/颗粒状染色体，说明已越过间期；③ 染色体散乱分布、核膜仍可见，尚未排列到赤道板（排除中期），也没有分成两组向两极移动（排除后期）。这正符合课件中“前期：染色质浓缩成染色丝并逐渐缩短变粗，晚前期核仁、核膜逐渐消失”的特征。'
    },
    {
      id: 'q-photo-2',
      title: '看图识期 ② · 照片特征判断（文字描述题）',
      q: '某张根尖压片照片中，可见一列细胞的染色体最粗短、着色最深，整齐排列在细胞中央的一条横线上，每条染色体已纵裂为两条染色单体但着丝粒未分裂。这是哪个时期？',
      opts: ['有丝分裂前期', '有丝分裂中期', '有丝分裂后期', '有丝分裂末期'],
      ans: 1,
      explain: '答案：有丝分裂中期。<br><b>判断依据：</b>染色体缩短变粗至最清晰、排列在赤道板中央、着丝粒未分裂，是中期三大标志；也是观察计数染色体形态数目的最佳时期。'
    },
    {
      id: 'q-photo-3',
      title: '看图识期 ③ · 花粉母细胞减数分裂',
      q: '一张小麦花药压片照片中，细胞近圆形、壁厚，可见同源染色体成对（二价体）排列在赤道板两侧，而不是单条染色体排成一列。这是哪个时期？',
      opts: ['有丝分裂中期', '减数第一次分裂中期（中期 I）', '减数第二次分裂中期（中期 II）', '减数第一次分裂后期（后期 I）'],
      ans: 1,
      explain: '答案：减数第一次分裂中期（中期 I）。<br><b>判断依据：</b>近圆形花粉母细胞 + 同源染色体成对形成二价体（四分体）排列于赤道板两侧 + 着丝粒不分裂，这是中期 I 区别于有丝分裂中期与中期 II 的关键。'
    },
    {
      id: 'q-photo-4',
      title: '看图识期 ④ · 两组染色体分离',
      q: '根尖照片中可见两组 V 形子染色体已分开并分别移向细胞两极，每一极的染色体形态数目与母细胞相同。这是有丝分裂的哪个时期？若改为同源染色体分离而着丝粒未分裂，又是什么时期？',
      opts: ['前期 / 中期 I', '后期 / 后期 I', '末期 / 末期 I', '中期 / 后期 II'],
      ans: 1,
      explain: '答案：有丝分裂后期 / 减数第一次分裂后期（后期 I）。<br><b>区分要点：</b>着丝粒是否分裂。有丝分裂后期着丝粒纵裂，分开的是姐妹染色单体，两极各得 2n；减数第一次分裂后期着丝粒不分裂，分开的是同源染色体，每条染色体仍含两条染色单体，两极各得 n。'
    },
    {
      id: 'q-photo-5',
      title: '看图识期 ⑤ · 多细胞视野中标号判断（X / Y / Z）',
      img: 'assets/img/cell-quiz/mitosis-xyz.jpg',
      caption: '洋葱根尖细胞有丝分裂显微照片（含 X、Y、Z 三个标注细胞）',
      q: '图中 X、Y、Z 三个箭头所指的细胞分别处于有丝分裂的哪个时期？',
      opts: ['X 前期、Y 中期、Z 后期', 'X 中期、Y 前期、Z 后期', 'X 间期、Y 中期、Z 末期', 'X 前期、Y 后期、Z 中期'],
      ans: 0,
      explain: '答案：X 前期、Y 中期、Z 后期。<br><b>依据：</b>X 细胞核内染色体已凝缩成粗线状但散乱分布、核膜尚可见 → 前期；Y 染色体更短粗、整齐排列在赤道板上 → 中期；Z 两组子染色体已分开并移向细胞两极 → 后期。'
    },
    {
      id: 'q-photo-6',
      title: '看图识期 ⑥ · 单细胞彩照：核内染色体凝缩',
      img: 'assets/img/cell-quiz/mitosis-prophase.jpg',
      caption: '改良苯酚品红染色的洋葱根尖单细胞（染色体紫红色）',
      q: '这张照片中细胞核轮廓完整，核内染色质已浓缩成一团紫红色颗粒与短线状染色体，尚未排列到赤道板。它是哪个时期？',
      opts: ['间期', '前期', '中期', '末期'],
      ans: 1,
      explain: '答案：有丝分裂前期。<br><b>依据：</b>核膜仍完整、染色体已明显缩短变粗且散乱分布于核内，符合“前期：染色质浓缩成染色丝并逐渐缩短变粗形成染色体，晚前期核仁核膜逐渐消失”的特征；间期染色质均匀、看不到清晰染色体，中期则应排成赤道板。'
    },
    {
      id: 'q-photo-7',
      title: '看图识期 ⑦ · 单细胞彩照：中央排板',
      img: 'assets/img/cell-quiz/mitosis-metaphase.jpg',
      caption: '改良苯酚品红染色的洋葱根尖单细胞（染色体排列于赤道板）',
      q: '照片中染色体高度缩短变粗，粗短的染色体整齐聚集在细胞中央赤道板上，每条染色体由两条染色单体组成而着丝粒未分裂。这是哪个时期？',
      opts: ['前期', '中期', '后期', '末期'],
      ans: 1,
      explain: '答案：有丝分裂中期。<br><b>依据：</b>染色体最粗短、着色最深，着丝粒集中在赤道板平面上，是中期最典型的“排板”特征，也是观察计数染色体形态与数目的最佳时期。'
    },
    {
      id: 'q-photo-8',
      title: '看图识期 ⑧ · 单细胞彩照：两组染色体分离',
      img: 'assets/img/cell-quiz/mitosis-anaphase.jpg',
      caption: '改良苯酚品红染色的洋葱根尖单细胞（两组子染色体移向两极）',
      q: '照片中着丝粒已经纵裂，两组 V 形子染色体分别向细胞上下两极移动，中间留出明显空隙。这是哪个时期？',
      opts: ['前期', '中期', '后期', '末期'],
      ans: 2,
      explain: '答案：有丝分裂后期。<br><b>依据：</b>着丝粒纵裂、姐妹染色单体分开成为两组子染色体并分别移向两极，即“后期：着丝粒纵裂，形成的两组染色单体分别向细胞两极移动”。'
    },
    {
      id: 'q-photo-9',
      title: '看图识期 ⑨ · 单细胞彩照：两极成核',
      img: 'assets/img/cell-quiz/mitosis-telophase.jpg',
      caption: '改良苯酚品红染色的洋葱根尖细胞（两极形成新核与新细胞壁）',
      q: '照片中染色体已到达两极并解螺旋、聚成致密团块，核膜核仁重新出现，细胞板已把母细胞分隔成两个子细胞。这是哪个时期？',
      opts: ['中期', '后期', '末期', '间期'],
      ans: 2,
      explain: '答案：有丝分裂末期。<br><b>依据：</b>两组染色体到达两极后解螺旋，核仁核膜重现、纺锤体消失，两新核之间凝聚成细胞板进而形成细胞壁，产生两个子细胞，正是末期特征。'
    },
    {
      id: 'q-photo-10',
      title: '看图识期 ⑩ · 花粉母细胞减数分裂六图连判（A–F）',
      img: 'assets/img/cell-quiz/meiosis-af.png',
      caption: '水稻花粉母细胞减数分裂不同时期显微照片 A–F（公开教学图，供与小麦花粉母细胞对照练习）',
      q: 'A–F 为花粉母细胞减数分裂的六张显微照片，其中 A 为减Ⅰ前期、C 为减Ⅰ中期、E 为减Ⅰ后期、D 为减Ⅱ中期、B 为减Ⅱ后期、F 为减Ⅱ末期。下列判断正确的是？',
      opts: ['A 前期Ⅰ、C 中期Ⅰ、F 末期Ⅱ（四分染色体时期）', 'A 中期Ⅰ、C 后期Ⅰ、F 末期Ⅰ', 'A 前期Ⅱ、C 中期Ⅱ、F 后期Ⅱ', 'A 后期Ⅰ、C 中期Ⅱ、F 前期Ⅱ'],
      ans: 0,
      explain: '答案：A。<br><b>逐图对照：</b>A 减Ⅰ前期（同源染色体联会、粗线状染色体散布于圆形花粉母细胞内）；C 减Ⅰ中期（各对同源染色体即二价体排列在赤道板两侧）；E 减Ⅰ后期（同源染色体分离移向两极、着丝粒不分裂）；D 减Ⅱ中期（两个子细胞各有一条染色体列于赤道板）；B 减Ⅱ后期（着丝粒分裂、姐妹染色单体分开）；F 减Ⅱ末期（形成 4 个单倍体细胞，即四分染色体时期）。<br><b>时间顺序：</b>A → C → E → D → B → F。'
    }
  ];

  var QA = [
    ['默写：有丝分裂分为哪几个时期？请依次简述各时期的主要特点。',
      '依次为间期、前期、中期、后期、末期。<br>① <b>间期：</b>染色质分布均匀，核形态明显，可见 1–3 个透明发亮的核仁，完成 DNA 复制。<br>② <b>前期：</b>细胞核膨大，染色质浓缩成染色丝并逐渐缩短变粗形成染色体；晚前期核仁、核膜逐渐消失。<br>③ <b>中期：</b>染色体更缩短变粗，排列在细胞中央形成赤道板；已纵裂为两条染色单体但着丝粒未分裂。<br>④ <b>后期：</b>着丝粒纵裂，两组染色单体分别向细胞两极移动。<br>⑤ <b>末期：</b>染色体解螺旋伸长变细成染色丝、最后成染色质，核仁核膜重现、纺锤体消失，两新核之间凝聚成细胞板并形成细胞壁，产生两个子细胞。'],
    ['默写：减数分裂的过程包括哪些时期？其上有哪些主要特点？',
      '间期（前间期）→ 减数第一次分裂（前期 I：细线期、偶线期、粗线期、双线期、终变期；中期 I；后期 I；末期 I）→ 中间期 → 减数第二次分裂（前期 II、中期 II、后期 II、末期 II）→ 四分染色体时期 → 幼期单核花粉粒。<br>总特点：<b>染色体只复制一次，细胞连续分裂两次</b>，一个二倍体性母细胞形成四个单倍体性细胞（n）。前期 I 有同源染色体联会与交叉互换；后期 I 同源染色体分离而着丝粒不分裂，染色体数减半；减 II 着丝粒分裂、姐妹染色单体分开，与有丝分裂相似但无 DNA 复制。'],
    ['减数分裂前期 I 的五个亚期各有什么特征？',
      '① <b>细线期：</b>染色体呈细长线状，开始凝缩；② <b>偶线期：</b>同源染色体联会，形成二价体；③ <b>粗线期：</b>染色体缩短变粗，非姐妹染色单体发生交叉互换；④ <b>双线期：</b>同源染色体开始分离，交叉处仍相连，呈 X、8、O 等形状，交叉端化；⑤ <b>终变期：</b>染色体最粗短、染色最深，交叉移向端部，核仁核膜消失，是计数染色体的最佳时期。'],
    ['比较有丝分裂与减数分裂的主要异同（至少答出四点）。',
      '相同点：都由前期、中期、后期、末期组成，都出现染色体和纺锤体，保证遗传物质分配。<br>不同点：① 分裂次数与子细胞数：有丝分裂 1 次、2 个子细胞；减数分裂连续 2 次、4 个子细胞。② 子细胞染色体数：有丝分裂不变（2n→2n）；减数分裂减半（2n→n）。③ 同源染色体行为：减数分裂前期 I 有联会、交叉互换，减 I 后期同源染色体分离；有丝分裂无联会与互换。④ 着丝粒分裂：有丝分裂后期与减 II 后期分裂；减 I 后期不分裂。⑤ 发生部位与意义：有丝分裂在体细胞增殖；减数分裂在性细胞/孢子形成中，产生遗传多样性。'],
    ['拿到一张显微照片，如何快速判断它是哪个分裂时期？',
      '三步法：① <b>先看材料</b>：细胞长方形、成行排列、有细胞壁 → 根尖体细胞有丝分裂；细胞近圆形、壁厚、可四个相连 → 花粉母细胞减数分裂。② <b>再看染色体形态与位置</b>：均匀染色质+亮核仁 → 间期；粗线/颗粒散在核内 → 前期；中央排成一线 → 中期；两组向两极移动 → 后期；两个新核+细胞板 → 末期。③ <b>最后看配对与着丝粒</b>：二价体成对排板 → 中期 I；同源染色体分离而着丝粒未分裂 → 后期 I；着丝粒分裂、姐妹染色单体分开 → 有丝后期或后期 II。'],
    ['洋葱/大蒜根尖细胞有丝分裂临时装片的关键步骤与注意事项有哪些？',
      '切取乳白色分生区，用镊子轻轻捣碎，滴一滴<b>改良苯酚品红染色液</b>染色 5–10 min，盖盖玻片；盖玻片上铺吸水纸，固定盖玻片后用拇指<b>垂直压片</b>，再用镊子轻轻敲击，使材料压成均匀薄层，<b>不能研转</b>。先低倍镜找分裂期细胞，再高倍镜观察。染色体和染色质被染成紫红色，细胞质不着色。'],
    ['小麦花药减数分裂临时装片如何取材与制片？',
      '取材：小麦孕穗期以后，选旗叶抽出 2–4 cm 的主穗，剪下幼穗取出，投入<b>卡诺氏固定液</b>固定 4–24 h，用 70% 酒精冲洗 2 次后转 70% 酒精保存。制片：取适当大小的花一朵，放 1 mol/L HCl 中 60℃ 水解 8 min，蒸馏水水洗 3 次，取出花药置于载玻片上释放花粉，滴苯酚品红染色液染色 10 min，盖片观察。注意尽量使花药破碎，否则花粉释放不出来。'],
    ['什么是无丝分裂？在实验中如何观察草履虫无丝分裂？',
      '无丝分裂是低等生物增殖的主要方式，分裂过程<b>不经过染色体组装、纺锤体形成</b>等一系列变化：细胞核伸长、中部凹陷，最后分开成两个核，两核中间分开形成两个细胞。观察草履虫时，胞体被染成粉红色、细胞核紫红色；分裂时大核沿胞体两端伸长，中间向内凹陷呈<b>哑铃形</b>，然后断开成 2 个核，同时胞体延伸出现分裂沟，最后分裂成两个子细胞。蛙的红细胞也进行无丝分裂。'],
    ['实验中为什么用改良苯酚品红染色？观察到的颜色是怎样的？',
      '染色质和染色体的主要成分是 DNA 和蛋白质，易被碱性染料（改良苯酚品红）染成<b>紫红色</b>，而细胞质基本不着色，从而在显微镜下清楚显示染色体的形态、数目与位置，便于判断分裂时期；草履虫胞体被染成粉红色，细胞核染成紫红色。'],
    ['课程作业要求画什么？答题时应怎样组织？',
      '① 观察描绘草履虫无丝分裂的现象；② 绘出洋葱/大蒜根尖细胞有丝分裂各时期细胞；③ 绘图示小麦花粉母细胞减数分裂各时期（至少 5 个时期）并简述其典型特征。答题建议按“时期名称 → 染色体形态/位置 → 核膜核仁/纺锤体/细胞板变化 → 结果”四点写全，识图题先写判断结论再列 2–3 条图像依据。']
  ];

  var QUICK = [
    ['有丝分裂', '间期', '染色质均匀、核仁 1–3 个明显', 'DNA 复制'],
    ['有丝分裂', '前期', '染色质浓缩成粗线状染色体，核膜核仁渐消失', '核膨大、染色体散乱'],
    ['有丝分裂', '中期', '染色体最粗短，排列在赤道板，着丝粒未分裂', '数染色体最佳期'],
    ['有丝分裂', '后期', '着丝粒纵裂，两组子染色体移向两极', '两极各 2n'],
    ['有丝分裂', '末期', '染色体解螺旋，核膜核仁重现，细胞板→细胞壁', '形成 2 个子细胞'],
    ['减数分裂', '前期 I', '细线→偶线（联会）→粗线（互换）→双线→终变', '同源染色体联会互换'],
    ['减数分裂', '中期 I', '二价体排列在赤道板两侧', '成对排板'],
    ['减数分裂', '后期 I', '同源染色体分离，着丝粒不分裂', '染色体数减半'],
    ['减数分裂', '中期 II', '单条染色体（含两单体）排列在赤道板', '类似有丝中期但为 n'],
    ['减数分裂', '后期 II / 末期 II', '着丝粒分裂，姐妹染色单体分开，形成 4 个单倍体细胞', '四分染色体时期']
  ];

  var tabsEl = document.getElementById('cl-tabs');
  var panelsEl = document.getElementById('cl-panels');
  if (!tabsEl || !panelsEl) return;

  var tabs = [
    { k: 'mitosis', label: '有丝分裂各时期' },
    { k: 'meiosis', label: '减数分裂各时期' },
    { k: 'photo', label: '显微照片识图' },
    { k: 'qa', label: '问答题库（默写）' },
    { k: 'exam', label: '随机抽考' }
  ];

  tabs.forEach(function (t, i) {
    var b = document.createElement('button');
    b.className = 'lb-tab cl-tab' + (i === 0 ? ' is-on' : '');
    b.textContent = t.label;
    b.dataset.key = t.k;
    b.onclick = function () { showCell(t.k); };
    tabsEl.appendChild(b);
  });

  function panel(id) {
    var p = document.createElement('div');
    p.className = 'cl-panel' + (id === 'mitosis' ? ' is-on' : '');
    p.id = 'cl-panel-' + id;
    panelsEl.appendChild(p);
    return p;
  }

  function qaHTML(list) {
    return list.map(function (q, i) {
      return '<details class="lb-qa cl-ans"><summary><span class="qn">Q' + (i + 1) + '</span>' + q[0] + '</summary><div class="ans">' + q[1] + '</div></details>';
    }).join('');
  }

  /* 有丝分裂 */
  var pM = panel('mitosis');
  pM.innerHTML =
    '<div class="lb-card">' +
      '<h2 style="font:600 21px/1.5 var(--serif);color:var(--ink);letter-spacing:.06em;margin:0 0 4px">有丝分裂各时期及特点</h2>' +
      '<p class="tk-foot" style="margin:0 0 14px">材料：洋葱/大蒜根尖分生区 · 改良苯酚品红染色 · 压片观察</p>' +
      '<div class="lb-lead">考点一句话：间期复制 → 前期浓缩 → 中期排赤道板 → 后期着丝粒分裂分两极 → 末期解螺旋、细胞板成两子细胞。</div>' +
      '<div class="cl-steps">' + MITOSIS.map(function (m, i) {
        return '<div class="cl-phase cl-ans ' + m.cls + '">' +
          '<div class="cl-phase-h"><b>' + (i + 1) + '. ' + m.k + '</b><span>' + m.tag + '</span></div>' +
          '<p><b>特点：</b>' + m.d + '</p>' +
          '<p class="cl-see"><b>照片怎么认：</b>' + m.see + '</p></div>';
      }).join('') + '</div>' +
      '<div class="lb-tip"><h3>课件图 6-1 分期对照（洋葱根尖细胞有丝分裂过程，辛华，2001）</h3>' +
        '<p>(1) 间期；(2)(3)(4) 前期；(5)(6) 中期；(7)(8)(9) 后期；(10)(11) 末期。</p>' +
        '<p><b>口诀：</b>间期均匀亮核仁、前期浓缩散核中、中期排板最清晰、后期着丝分两极、末期两核细胞板。</p></div>' +
      '<h3 class="lb-h3">本模块高频问答（点开看答案）</h3>' +
      qaHTML([QA[0], QA[5], QA[8], QA[9]]) +
    '</div>';

  /* 减数分裂 */
  var pMe = panel('meiosis');
  pMe.innerHTML =
    '<div class="lb-card">' +
      '<h2 style="font:600 21px/1.5 var(--serif);color:var(--ink);letter-spacing:.06em;margin:0 0 4px">减数分裂各时期及特点</h2>' +
      '<p class="tk-foot" style="margin:0 0 14px">材料：小麦花药花粉母细胞 · 卡诺固定 + 盐酸水解 + 苯酚品红染色</p>' +
      '<div class="lb-lead">考点一句话：染色体只复制一次，细胞连续分裂两次；1 个二倍体性母细胞 → 4 个单倍体性细胞（n）。</div>' +
      '<div class="lb-tablewrap"><table class="lb-table"><thead><tr><th>要点</th><th>内容</th></tr></thead><tbody>' +
        MEIOSIS_OVERVIEW.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<h3 class="lb-h3">逐期特点（按实验观察顺序）</h3>' +
      '<div class="cl-steps">' + MEIOSIS.map(function (m, i) {
        return '<div class="cl-phase cl-ans ' + (i < 10 ? 'cl-p1' : 'cl-p2') + '">' +
          '<div class="cl-phase-h"><b>' + (i + 1) + '. ' + m.k + '</b><span>' + m.sub + '</span></div>' +
          '<p>' + m.d + '</p></div>';
      }).join('') + '</div>' +
      '<div class="lb-tip"><h3>有丝分裂 vs 减数分裂：识图速判</h3>' +
        '<p><b>看细胞形状：</b>长方形、有细胞壁、成行排列 → 根尖有丝分裂；近圆形、壁厚、常四个连在一起 → 花粉母细胞减数分裂。</p>' +
        '<p><b>看是否成对：</b>染色体成对（二价体/四分体）→ 减 I；单条染色体排板 → 有丝分裂或减 II。</p>' +
        '<p><b>看着丝粒：</b>减 I 后期着丝粒不分裂、同源染色体分离；有丝后期与减 II 后期着丝粒分裂、姐妹染色单体分开。</p></div>' +
      '<h3 class="lb-h3">本模块高频问答（点开看答案）</h3>' +
      qaHTML([QA[1], QA[2], QA[3], QA[6], QA[9]]) +
    '</div>';

  /* 显微照片识图 */
  var pP = panel('photo');
  pP.innerHTML =
    '<div class="lb-card">' +
      '<h2 style="font:600 21px/1.5 var(--serif);color:var(--ink);letter-spacing:.06em;margin:0 0 4px">显微照片识图训练</h2>' +
      '<p class="tk-foot" style="margin:0 0 14px">考试会给显微照片问“这是哪个时期的细胞”，先选答案，再展开判断依据</p>' +
      '<div class="lb-lead">答题模板：先报<b>时期名称</b>，再写<b>2–3 条图像依据</b>（细胞形状、染色体形态与位置、核膜核仁/着丝粒状态）。</div>' +
      '<div class="cl-quiz-list">' + PHOTO_QUIZ.map(function (q, idx) {
        return '<div class="cl-quiz" data-ans="' + q.ans + '">' +
          '<div class="cl-quiz-head"><b>' + q.title + '</b><span>识图 ' + (idx + 1) + '/' + PHOTO_QUIZ.length + '</span></div>' +
          (q.img ? '<figure class="cl-figure"><img src="' + q.img + '" alt="根尖细胞有丝分裂显微照片"><figcaption>' + q.caption + '</figcaption></figure>' : '') +
          '<p class="cl-quiz-q">' + q.q + '</p>' +
          '<div class="cl-opts">' + q.opts.map(function (o, j) {
            return '<button type="button" class="cl-opt" data-i="' + j + '">' + String.fromCharCode(65 + j) + '. ' + o + '</button>';
          }).join('') + '</div>' +
          '<div class="cl-explain cl-ans" hidden>' + q.explain + '</div>' +
          '<details class="lb-qa cl-ans" style="margin-top:8px"><summary><span class="qn">解析</span>直接查看判断依据</summary><div class="ans">' + q.explain + '</div></details>' +
        '</div>';
      }).join('') + '</div>' +
      '<h3 class="lb-h3">各时期照片特征速查表</h3>' +
      '<figure class="cl-figure"><img src="assets/img/cell-quiz/mitosis-overview.jpg" alt="洋葱根尖细胞有丝分裂各时期标注示意图"><figcaption>洋葱根尖细胞有丝分裂各时期显微视野标注示意（网络公开教学图，供对照速查；考试审题时请以未标注照片为准）</figcaption></figure>' +
      '<div class="lb-tablewrap"><table class="lb-table"><thead><tr><th>分裂类型</th><th>时期</th><th>照片中应看到的特征</th><th>速记</th></tr></thead><tbody>' +
        QUICK.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<h3 class="lb-h3">识图问答（点开看答案）</h3>' +
      qaHTML([QA[4], QA[5], QA[6]]) +
      '<p class="tk-foot" style="margin-top:16px">图片来源说明：第 1 题为课堂实拍照片；其余补充显微照片取自公开教学与科研文献插图，已裁切用于识图复习，仅作学习用途。</p>' +
    '</div>';

  /* 问答题库 */
  var pQ = panel('qa');
  pQ.innerHTML =
    '<div class="lb-card">' +
      '<h2 style="font:600 21px/1.5 var(--serif);color:var(--ink);letter-spacing:.06em;margin:0 0 4px">细胞生物学实验 · 问答题库</h2>' +
      '<p class="tk-foot" style="margin:0 0 14px">覆盖默写分裂时期与特点、照片识图、取材制片与实验作业，共 ' + QA.length + ' 题</p>' +
      qaHTML(QA) +
    '</div>';

  /* 随机抽考 */
  var pE = panel('exam');
  pE.innerHTML =
    '<div class="lb-card">' +
      '<h2 style="font:600 21px/1.5 var(--serif);color:var(--ink);letter-spacing:.06em;margin:0 0 4px">随机抽考模拟</h2>' +
      '<p class="tk-foot" style="margin:0 0 14px">随机抽取 2 道默写题 + 1 道显微照片识图题，先作答再展开对照答案。</p>' +
      '<button class="lb-btn lb-btn-main" id="cl-draw" type="button">重新抽题</button>' +
      '<div id="cl-exam-area"></div>' +
    '</div>';

  function drawCell() {
    var pool = QA.slice();
    var picked = [];
    while (picked.length < 2 && pool.length) {
      picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
    var photo = PHOTO_QUIZ[Math.floor(Math.random() * PHOTO_QUIZ.length)];
    document.getElementById('cl-exam-area').innerHTML =
      picked.map(function (q, i) {
        return '<div class="lb-paper" style="margin-top:14px"><h4>默写第 ' + (i + 1) + ' 题</h4><p>' + q[0] + '</p>' +
          '<p><span class="lb-blank"></span><span class="lb-blank"></span></p>' +
          '<details class="lb-qa cl-ans" style="margin-top:8px"><summary><span class="qn">对答案</span>展开参考答案</summary><div class="ans">' + q[1] + '</div></details></div>';
      }).join('') +
      '<div class="lb-paper" style="margin-top:14px"><h4>识图第 3 题</h4>' +
        (photo.img ? '<figure class="cl-figure"><img src="' + photo.img + '" alt="分裂期显微照片"></figure>' : '') +
        '<p>' + photo.q + '</p>' +
        '<details class="lb-qa cl-ans" style="margin-top:8px"><summary><span class="qn">对答案</span>展开时期与判断依据</summary><div class="ans">' + photo.explain + '</div></details></div>';
    showCell('exam');
  }
  document.getElementById('cl-draw').onclick = drawCell;
  drawCell();

  /* 识图选择题交互 */
  panelsEl.addEventListener('click', function (ev) {
    var btn = ev.target.closest('.cl-opt');
    if (!btn) return;
    var box = btn.closest('.cl-quiz');
    var ans = Number(box.dataset.ans);
    var sel = Number(btn.dataset.i);
    box.querySelectorAll('.cl-opt').forEach(function (b, i) {
      b.classList.remove('is-right', 'is-wrong');
      if (i === ans) b.classList.add('is-right');
      else if (i === sel) b.classList.add('is-wrong');
    });
    var ex = box.querySelector('.cl-explain');
    if (ex) ex.hidden = false;
  });

  function showCell(key) {
    document.querySelectorAll('.cl-panel').forEach(function (p) { p.classList.remove('is-on'); });
    var target = document.getElementById('cl-panel-' + key);
    if (target) target.classList.add('is-on');
    document.querySelectorAll('.cl-tab').forEach(function (t) { t.classList.toggle('is-on', t.dataset.key === key); });
    var bar = document.getElementById('cl-bar');
    if (bar) bar.style.display = (key === 'qa' || key === 'exam') ? 'none' : 'flex';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* 课程切换：水产饲料实验 / 细胞生物学实验 */
  var courses = document.querySelectorAll('.cl-course');
  courses.forEach(function (b) {
    b.onclick = function () {
      var k = b.dataset.course;
      courses.forEach(function (x) { x.classList.toggle('is-on', x === b); });
      document.getElementById('lb-feed-root').hidden = (k !== 'feed');
      document.getElementById('lb-cell-root').hidden = (k !== 'cell');
      document.body.dataset.lbCourse = k;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });

  var clHide = document.getElementById('cl-hide');
  if (clHide) {
    clHide.onclick = function () {
      var on = document.body.classList.toggle('hidden-answer');
      this.textContent = on ? '显示答案' : '背诵模式（遮住答案）';
    };
  }
  var clPrint = document.getElementById('cl-print');
  if (clPrint) clPrint.onclick = function () { window.print(); };
})();
