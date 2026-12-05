import scaleAssets from '@/data/spatial-scale.json';

export type SpatialScaleType = 'pre_scale' | 'post_scale';

export type SpatialSectionKind =
  | 'group_match'
  | 'visual_options'
  | 'paper_fold'
  | 'map_directions';

export interface SpatialScaleItem {
  id: string; // 'sp-1' .. 'sp-45'
  number: number; // 1 .. 45
  promptText?: string;
  promptImage?: string;
  options?: string[];
  optionImages?: string[];
}

export interface SpatialScaleSection {
  id: string;
  order: number;
  title: string;
  instruction: string;
  kind: SpatialSectionKind;
  sharedImages?: { label: string; url: string }[];
  items: SpatialScaleItem[];
}

export const SPATIAL_SCALE_TOTAL_ITEMS = 45;

export const SPATIAL_SCALE_INSTRUCTIONS = {
  title: 'مقياس الذكاء البصري المكاني (لنيوتن وبريستول)',
  salutation: 'عزيزي الطالب / عزيزتي الطالبة:',
  goal: 'يهدف مقياس الذكاء البصري المكاني إلى قياس مجموعة من القدرات البصرية والمكانية المرتبطة بالتعامل مع الأشكال والرسوم والمجسمات والعلاقات المكانية، وتشمل مطابقة الأشكال، والجمع بين الأشكال وتكوينها، ومعاينة المكعبات ثلاثية الأبعاد، والتعرف إلى الأشكال بعد تدويرها، ومعالجة الأشكال ثنائية الأبعاد، وقراءة الخرائط والمخططات.',
  breakdown: [
    'أولًا: مطابقة الأشكال ثنائية الأبعاد (25 مفردة)',
    'ثانيًا: مطابقة المجموعات المستدارة (5 مفردات)',
    'ثالثًا: الجمع بين الأشكال (5 مفردات)',
    'رابعًا: معاينة المكعب ثلاثي الأبعاد (4 مفردات)',
    'خامسًا: معالجة الأشكال ثنائية الأبعاد (3 مفردات)',
    'سادسًا: الخرائط والمخططات (3 مفردات)',
  ],
  rules: [
    'اقرأ التعليمات الخاصة بكل مجموعة من الأسئلة بعناية قبل البدء في الإجابة.',
    'تأمل الأشكال والرسوم المعروضة جيدًا قبل اختيار الإجابة (يمكنك الضغط على أي صورة لتكبيرها).',
    'اختر إجابة واحدة فقط لكل مفردة.',
    'لا تترك أي مفردة دون إجابة (إجمالي المفردات: 45 مفردة).',
    'اعتمد على إدراكك البصري والمكاني دون استخدام أي أدوات إضافية أثناء الإجابة.',
  ],
};

// مفتاح الإجابات محفوظ في ملف خاص بالخادم فقط (src/lib/spatial-scale.server.ts) لمنع تسربه للمتصفح

const visualItemsMap = scaleAssets.visualItems as Record<
  string,
  { promptImage: string; optionImages: string[] }
>;
const paperFoldMap = scaleAssets.paperFoldImages as Record<string, string>;

export function getSpatialScaleSections(): SpatialScaleSection[] {
  const sec1Items: SpatialScaleItem[] = Array.from({ length: 25 }, (_, i) => {
    const num = i + 1;
    return {
      id: `sp-${num}`,
      number: num,
      promptText: `الشكل (${num}) في المجموعة الأولى يماثله في المجموعة الثانية الشكل رقم:`,
    };
  });

  const makeVisualItems = (start: number, end: number): SpatialScaleItem[] => {
    const list: SpatialScaleItem[] = [];
    for (let num = start; num <= end; num++) {
      const assets = visualItemsMap[String(num)];
      list.push({
        id: `sp-${num}`,
        number: num,
        promptImage: assets.promptImage,
        optionImages: assets.optionImages,
      });
    }
    return list;
  };

  return [
    {
      id: 'section-1',
      order: 1,
      title: 'أولًا: مطابقة الأشكال ثنائية الأبعاد (1 - 25)',
      instruction:
        'الأشكال في المجموعة (1) والمجموعة (2) متطابقة، على الرغم من إمكانية تدوير بعضها. أي شكل في المجموعة (2) يتوافق مع كل شكل (من 1 إلى 25) في المجموعة (1)؟',
      kind: 'group_match',
      sharedImages: [
        { label: 'مجموعة 1', url: scaleAssets.sec1Group1 },
        { label: 'مجموعة 2', url: scaleAssets.sec1Group2 },
      ],
      items: sec1Items,
    },
    {
      id: 'section-2',
      order: 2,
      title: 'ثانيًا: مطابقة المجموعات المستدارة (26 - 30)',
      instruction:
        'في الأشكال الموضحة أدناه يتطابق أحد الأشكال (أ - د) مع الشكل الأول ولكن تم تدويره. اختر الحرف المطابق:',
      kind: 'visual_options',
      items: makeVisualItems(26, 30),
    },
    {
      id: 'section-3',
      order: 3,
      title: 'ثالثًا: الجمع بين الأشكال (31 - 35)',
      instruction: 'ما هي مجموعة الأشكال (أ - د) التي يمكن تجميعها لعمل الشكل الموضح؟',
      kind: 'visual_options',
      items: makeVisualItems(31, 35),
    },
    {
      id: 'section-4',
      order: 4,
      title: 'رابعًا: معاينة المكعب ثلاثي الأبعاد (36 - 39)',
      instruction: 'ما هو النمط (أ - د) الذي يمكن طيّه لإظهار المكعب الموضح؟',
      kind: 'visual_options',
      items: makeVisualItems(36, 39),
    },
    {
      id: 'section-5',
      order: 5,
      title: 'خامسًا: معالجة الأشكال ثنائية الأبعاد (40 - 42)',
      instruction:
        'تظهر الرسومات ورقة تم طيّها، وتشير الخطوط المتقطعة إلى الورقة بأكملها، وكل رسم يمثل طية واحدة، والمربع الأسود يظهر مكان الثقب. أين تظهر الثقوب عندما تنفتح الورقة؟',
      kind: 'paper_fold',
      items: [
        {
          id: 'sp-40',
          number: 40,
          promptImage: paperFoldMap['40'],
          options: ['2ج، 5ج', '2د، 5د', '3د، 3د', '2ج، 2د'],
        },
        {
          id: 'sp-41',
          number: 41,
          promptImage: paperFoldMap['41'],
          options: [
            '1ب، 1ج، 5ب، 5ج',
            '2ب، 2ج، 5ب، 5ج',
            '1ب، 2ج، 6ب، 6ج',
            '1ب، 1ج، 6ب، 6ج',
          ],
        },
        {
          id: 'sp-42',
          number: 42,
          promptImage: paperFoldMap['42'],
          options: ['3أ، 2أ، 6د', '3أ، 5أ، 6د', '3أ، 5أ، 3د', '3أ، 2أ'],
        },
      ],
    },
    {
      id: 'section-6',
      order: 6,
      title: 'سادسًا: الخرائط والمخططات (43 - 45)',
      instruction: 'باستخدام الخريطة التالية، أجب عن الأسئلة الثلاثة التالية بدقة:',
      kind: 'map_directions',
      sharedImages: [{ label: 'خريطة المخطط والمسارات', url: scaleAssets.sec6Map }],
      items: [
        {
          id: 'sp-43',
          number: 43,
          promptText: 'يقف الضابط بيريز في شارع توش مع مجلس المدينة إلى اليمين. ما الاتجاه المقابل له؟',
          options: ['شمال', 'جنوب', 'شرق', 'غرب'],
        },
        {
          id: 'sp-44',
          number: 44,
          promptText:
            'استدار الضابط ومشى يمينًا إلى تقاطع شارع ويست، ثم استدار يسارًا من التقاطع المقابل له، فأين موقع "و" بالنسبة لمكانه الحالي؟',
          options: ['شمال', 'جنوب', 'شرق', 'غرب'],
        },
        {
          id: 'sp-45',
          number: 45,
          promptText:
            'يبدأ الضابط مارتينيز من الموقع "م" ويمضي على النحو التالي: يسارًا باتجاه شارع فالنسيا - متجهًا شرقًا، ثانيًا يسارًا - متجهًا شمالًا، ثانيًا يمينًا متجهًا شرقًا، ثانيًا يسارًا متجهًا شمالًا. يتقدم الشمال لمسافة كتلتين. ما هو موقعه؟',
          options: ['ن', 'و', 'ر', 'ص'],
        },
      ],
    },
  ];
}
