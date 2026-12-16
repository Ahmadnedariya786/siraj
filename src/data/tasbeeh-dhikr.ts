export interface TasbeehDhikrOption {
  value: string;
  label: string;
  transliteration: string;
  translation: string;
  target?: number;
}

export const SALAWAT_DHIKR_ID = "salawat" as const;
export const JUMUAH_DUROOD_GOAL = 80 as const;

/**
 * Shared Dhikr 6 preset (Durood / Salawat) consumed by both Digital Tasbeeh
 * and the Home Jumu'ah Sunnah checklist card so Arabic/transliteration text
 * stays single-sourced without bundling the full Tasbeeh page into Home P0.
 */
export const SALAWAT_DHIKR_PRESET: TasbeehDhikrOption = {
  value: SALAWAT_DHIKR_ID,
  label: "اللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ النَّبِيِّ الْأُمِّيِّ وَعَلَىٰ آلِهِ وَسَلِّمْ تَسْلِيمًا",
  transliteration: "ALLAHUMMA SALLI 'ALA MUHAMMADIN NABIYYIL UMMIYYI WA 'ALA ALIHI WA SALLIM TASLEEMA",
  translation: "O Allah, send blessings and peace upon Muhammad, the Unlettered Prophet, and upon his family",
  target: JUMUAH_DUROOD_GOAL,
};
