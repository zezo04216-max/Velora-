export type ArForms = { one: string; two: string; few: string; many: string };

/** Arabic count agreement: 1 / 2 / 3-10 / 11+ */
export const arCount = (n: number, noun: ArForms, adj?: ArForms): string => {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  if (v === 1) return `${noun.one}${adj ? ` ${adj.one}` : ''}`;
  if (v === 2) return `${noun.two}${adj ? ` ${adj.two}` : ''}`;
  if (v >= 3 && v <= 10) return `${v} ${noun.few}${adj ? ` ${adj.few}` : ''}`;
  return `${v} ${noun.many}${adj ? ` ${adj.many}` : ''}`;
};

export const AR_VENUE: ArForms = { one: 'قاعة واحدة', two: 'قاعتان', few: 'قاعات', many: 'قاعة' };
export const AR_PHOTOGRAPHER: ArForms = { one: 'مصور واحد', two: 'مصوران', few: 'مصورين', many: 'مصورًا' };
export const AR_SERVICE: ArForms = { one: 'خدمة واحدة', two: 'خدمتان', few: 'خدمات', many: 'خدمة' };
export const AR_MATCHING_F: ArForms = { one: 'مطابقة', two: 'مطابقتان', few: 'مطابقة', many: 'مطابقة' };
export const AR_MATCHING_M: ArForms = { one: 'مطابق', two: 'مطابقان', few: 'مطابقين', many: 'مطابقًا' };
