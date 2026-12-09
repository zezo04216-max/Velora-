import React from 'react';

const TIPS: { title: string; points: string[] }[] = [
  {
    title: 'إزاي تختار القاعة',
    points: [
      'مش هتعاين القاعة لوحدك، فني متخصص من فيلورا هينزل معاك ويعاينلك كل حاجة.',
      'اسأل عن السعة الحقيقية للطاولات، مش العدد المكتوب بس.',
      'اتأكد من الصوت والتكييف والمواقف قبل ما تدفع أي عربون.',
      'اكتب كل اللي اتفقتوا عليه في ورقة واحدة واطلب نسخة منها.',
      'ولو عايز حد يعاين معاك: هيتم نزولك مع فريق متخصص من فيلورا (تفاصيل تحت).',
    ],
  },
  {
    title: 'أسئلة اسألها للمصور',
    points: [
      'ممكن أشوف ألبوم كامل من فرح كامل، مش أحسن الصور بس؟',
      'هتسلمني الصور والفيديو امتى بالظبط؟',
      'لو تعبت أو اتأخرت، مين بيحل مكانك؟',
      'الصور الخام والتعديل داخلين في السعر ولا بيتحسبوا لوحدهم؟',
    ],
  },
  {
    title: 'أغلاط الكوشة الشائعة',
    points: [
      'اختيار تصميم من صورة بس من غير ما تسأل هيتنفذ إزاي في قاعتك.',
      'تجاهل إضاءة القاعة، وهي اللي بتغيّر شكل الألوان.',
      'الزحمة: كوشة كبيرة على مسرح صغير بتضيّق الحركة.',
      'عدم الاتفاق على موعد التركيب قبل الفرح بوقت كافي.',
    ],
  },
  {
    title: 'قبل ما تدفع لأي حد',
    points: [
      'اتفق مكتوب على الخدمات والتاريخ والمبلغ المتبقي.',
      'احتفظ بإيصال أي دفعة وصورة من الاتفاق.',
      'اسأل عن سياسة الإلغاء قبل العربون، مش بعده.',
    ],
  },
];

const WeddingTipsCorner: React.FC = () => (
  <section className="max-w-3xl mx-auto px-4 sm:px-6 space-y-3" aria-label="نصايح قبل الاتفاق">
    <div className="text-center space-y-1">
      <h2 className="font-display text-xl sm:text-2xl font-bold text-[#24172E]">نصايح قبل الاتفاق</h2>
      <p className="text-xs text-[#5E4D6B]">قبل ما تتفق على أي حاجة، دي نصايح قصيرة تفيدك</p>
    </div>
    <div className="space-y-2">
      {TIPS.map((t) => (
        <details key={t.title} className="velora-card rounded-2xl px-4 py-3 group">
          <summary className="cursor-pointer list-none flex items-center justify-between text-sm font-bold text-[#24172E]">
            <span>{t.title}</span>
            <span className="text-[#C5A25D] text-base group-open:rotate-45 transition-transform" aria-hidden="true">+</span>
          </summary>
          <ul className="mt-2 space-y-1.5 text-xs text-[#5E4D6B] leading-relaxed list-disc pr-4">
            {t.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </details>
      ))}
    </div>
    <div className="velora-card rounded-2xl px-4 py-3 text-center space-y-1.5">
      <p className="text-sm font-bold text-[#24172E]">هيتم نزولك مع فريق متخصص من فيلورا</p>
      <p className="text-xs text-[#5E4D6B] leading-relaxed">
        معاينة القاعة مش لوحدك: واحد من فريقنا معاك يفحص الصوت والتكييف والسعة والمداخل قبل ما تدفع.
      </p>
      <a
        href="https://wa.me/201037850251"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block text-xs font-semibold text-[#C5A25D] underline"
      >
        اسأل عن المعاينة على واتساب
      </a>
    </div>
  </section>
);

export default WeddingTipsCorner;
