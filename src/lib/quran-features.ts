/**
 * Quran Features Service
 * Manages bookmarks, notes, and recitation progress for Quran
 */

import { safeSetLocalStorageItem } from './cache-manager';

export interface QuranBookmark {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  ayahText: string;
  createdAt: string;
  note?: string;
}

export interface QuranNote {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  ayahText: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface RecitationProgress {
  id: string;
  surahNumber: number;
  surahName: string;
  totalAyahs: number;
  completedAyahs: number;
  lastReadAyah: number;
  pagesRead: number;
  totalPages: number;
  startDate?: string;
  lastReadDate: string;
  isCompleted: boolean;
}

export interface QuranStreak {
  currentStreak: number;
  longestStreak: number;
  lastReadDate: string;
  totalDaysRead: number;
}

export interface QuranAchievement {
  id: string;
  type: 'first_surah' | 'streak_7' | 'streak_30' | 'surahs_25' | 'surahs_50' | 'surahs_75' | 'quran_complete';
  title: string;
  description: string;
  unlockedAt: string;
  icon: string;
}

class QuranFeaturesService {
  private static instance: QuranFeaturesService;
  private readonly BOOKMARKS_KEY = 'quran-bookmarks';
  private readonly NOTES_KEY = 'quran-notes';
  private readonly PROGRESS_KEY = 'quran-recitation-progress';
  private readonly WIDGET_PROGRESS_KEY = 'quran-reading-progress';
  private readonly STREAK_KEY = 'quran-reading-streak';
  private readonly ACHIEVEMENTS_KEY = 'quran-achievements';
  private readonly READ_PAGES_KEY = 'noor_quran_read_pages';

  static getInstance(): QuranFeaturesService {
    if (!QuranFeaturesService.instance) {
      QuranFeaturesService.instance = new QuranFeaturesService();
    }
    return QuranFeaturesService.instance;
  }

  // Bookmark Methods
  async addBookmark(surahNumber: number, ayahNumber: number, surahName: string, ayahText: string, note?: string): Promise<QuranBookmark> {
    const bookmarks = await this.getBookmarks();
    const bookmark: QuranBookmark = {
      id: this.generateId(),
      surahNumber,
      ayahNumber,
      surahName,
      ayahText,
      createdAt: new Date().toISOString(),
      note
    };

    bookmarks.push(bookmark);
    this.saveBookmarks(bookmarks);
    return bookmark;
  }

  async getBookmarks(): Promise<QuranBookmark[]> {
    try {
      const stored = localStorage.getItem(this.BOOKMARKS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error loading bookmarks:', error);
      return [];
    }
  }

  async removeBookmark(bookmarkId: string): Promise<void> {
    const bookmarks = await this.getBookmarks();
    const filtered = bookmarks.filter(b => b.id !== bookmarkId);
    this.saveBookmarks(filtered);
  }

  async updateBookmark(bookmarkId: string, note: string): Promise<void> {
    const bookmarks = await this.getBookmarks();
    const bookmark = bookmarks.find(b => b.id === bookmarkId);
    if (bookmark) {
      bookmark.note = note;
      this.saveBookmarks(bookmarks);
    }
  }

  private saveBookmarks(bookmarks: QuranBookmark[]): void {
    safeSetLocalStorageItem(this.BOOKMARKS_KEY, JSON.stringify(bookmarks));
  }

  // Notes Methods
  async addNote(surahNumber: number, ayahNumber: number, surahName: string, ayahText: string, note: string): Promise<QuranNote> {
    const notes = await this.getNotes();
    const quranNote: QuranNote = {
      id: this.generateId(),
      surahNumber,
      ayahNumber,
      surahName,
      ayahText,
      note,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    notes.push(quranNote);
    this.saveNotes(notes);
    return quranNote;
  }

  async getNotes(): Promise<QuranNote[]> {
    try {
      const stored = localStorage.getItem(this.NOTES_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error loading notes:', error);
      return [];
    }
  }

  async getNotesForAyah(surahNumber: number, ayahNumber: number): Promise<QuranNote[]> {
    const notes = await this.getNotes();
    return notes.filter(n => n.surahNumber === surahNumber && n.ayahNumber === ayahNumber);
  }

  async updateNote(noteId: string, note: string): Promise<void> {
    const notes = await this.getNotes();
    const quranNote = notes.find(n => n.id === noteId);
    if (quranNote) {
      quranNote.note = note;
      quranNote.updatedAt = new Date().toISOString();
      this.saveNotes(notes);
    }
  }

  async deleteNote(noteId: string): Promise<void> {
    const notes = await this.getNotes();
    const filtered = notes.filter(n => n.id !== noteId);
    this.saveNotes(filtered);
  }

  private saveNotes(notes: QuranNote[]): void {
    safeSetLocalStorageItem(this.NOTES_KEY, JSON.stringify(notes));
  }

  // Recitation Progress & Unique Page Tracking Methods
  getReadPages(): number[] {
    try {
      const stored = localStorage.getItem(this.READ_PAGES_KEY);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(
            parsed.filter(
              (p): p is number => typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= 604
            )
          )
        ).sort((a, b) => a - b);
      }
    } catch {
      // Safe storage read fallback
    }
    return [];
  }

  markPageRead(pageNumber: number): number[] {
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 604) {
      return this.getReadPages();
    }
    const current = this.getReadPages();
    if (!current.includes(pageNumber)) {
      current.push(pageNumber);
      current.sort((a, b) => a - b);
      try {
        safeSetLocalStorageItem(this.READ_PAGES_KEY, JSON.stringify(current));
      } catch {
        // Storage quota fallback
      }
      this.getRecitationProgress().then((progress) => this.syncWidgetProgress(progress));
      window.dispatchEvent(new CustomEvent('noorconnect:quran-progress-changed'));
    }
    return current;
  }

  getPagesReadCountSync(): number {
    const uniqueCount = this.getReadPages().length;
    if (uniqueCount > 0) return Math.min(604, uniqueCount);
    try {
      const wpRaw = localStorage.getItem(this.WIDGET_PROGRESS_KEY);
      if (wpRaw) {
        const wp = JSON.parse(wpRaw);
        const total = Number(wp?.totalPagesRead);
        if (Number.isFinite(total) && total > 0) {
          return Math.min(604, Math.trunc(total));
        }
      }
    } catch {
      // Safe read fallback
    }
    return 0;
  }

  adjustPagesReadCount(delta: number): number {
    if (!Number.isFinite(delta) || delta === 0) {
      return this.getPagesReadCountSync();
    }
    const pages = this.getReadPages();
    // If readPages was empty while widget progress recorded pages, seed cleanly first
    if (pages.length === 0) {
      const baseline = this.getPagesReadCountSync();
      for (let i = 1; i <= baseline && i <= 604; i++) {
        pages.push(i);
      }
    }

    if (delta > 0) {
      let remaining = Math.trunc(delta);
      let candidate = pages.length > 0 ? Math.min(604, pages[pages.length - 1] + 1) : 1;
      const pageSet = new Set(pages);
      while (remaining > 0 && pageSet.size < 604) {
        if (!pageSet.has(candidate)) {
          pageSet.add(candidate);
          remaining--;
        }
        candidate = candidate >= 604 ? 1 : candidate + 1;
      }
      const nextPages = Array.from(pageSet).sort((a, b) => a - b);
      safeSetLocalStorageItem(this.READ_PAGES_KEY, JSON.stringify(nextPages));
      this.syncGlobalProgressAfterCountChange(nextPages.length);
      return nextPages.length;
    } else {
      const removeCount = Math.min(pages.length, Math.abs(Math.trunc(delta)));
      const nextPages = pages.slice(0, pages.length - removeCount);
      safeSetLocalStorageItem(this.READ_PAGES_KEY, JSON.stringify(nextPages));
      this.syncGlobalProgressAfterCountChange(nextPages.length);
      return nextPages.length;
    }
  }

  private syncGlobalProgressAfterCountChange(pagesCount: number): void {
    const safePages = Math.max(0, Math.min(604, pagesCount));
    const percent = Math.round((safePages / 604) * 100);
    try {
      const wpRaw = localStorage.getItem(this.WIDGET_PROGRESS_KEY);
      const existing = wpRaw ? JSON.parse(wpRaw) : {};
      const nextWidget = {
        currentSurah: existing?.currentSurah || 1,
        currentAyah: existing?.currentAyah || 1,
        currentJuz: Math.max(1, Math.min(30, Math.ceil(safePages / 20) || 1)),
        totalPagesRead: safePages,
        totalPercent: safePages < 604 && percent >= 100 ? 99 : percent,
        dailyStreak: existing?.dailyStreak || 0,
        lastReadTimestamp: Date.now(),
        lastReadLabel: safePages > 0 ? (existing?.lastReadLabel || `Page ${safePages}`) : '',
        goalPercent: existing?.goalPercent ?? percent,
        completedKhatmahs: existing?.completedKhatmahs || 0,
        lastUpdated: Date.now(),
      };
      safeSetLocalStorageItem(this.WIDGET_PROGRESS_KEY, JSON.stringify(nextWidget));

      const khatmahRaw = localStorage.getItem('noor-khatmah-plan');
      if (khatmahRaw) {
        const kp = JSON.parse(khatmahRaw);
        if (kp && typeof kp === 'object') {
          kp.currentPage = safePages;
          kp.lastUpdated = Date.now();
          safeSetLocalStorageItem('noor-khatmah-plan', JSON.stringify(kp));
        }
      }
    } catch {
      // Safe storage fallback
    }
    this.getRecitationProgress().then((progress) => this.syncWidgetProgress(progress));
    window.dispatchEvent(new CustomEvent('noorconnect:quran-progress-changed'));
    window.dispatchEvent(new CustomEvent('widget-refresh'));
  }

  async updateRecitationProgress(
    surahNumber: number,
    surahName: string,
    totalAyahs: number,
    completedAyahs: number,
    lastReadAyah: number,
    pagesRead: number = 0,
    totalPages: number = 0
  ): Promise<RecitationProgress> {
    const progress = await this.getRecitationProgress();
    const existingIndex = progress.findIndex(p => p.surahNumber === surahNumber);

    // Sanitize values for a single surah so they never corrupt global counts
    const sanitizedSurahPages = Math.min(Math.max(1, totalPages || 10), Math.max(0, pagesRead));
    const sanitizedCompletedAyahs = Math.min(totalAyahs, Math.max(0, completedAyahs));

    const progressEntry: RecitationProgress = {
      id: this.generateId(),
      surahNumber,
      surahName,
      totalAyahs,
      completedAyahs: sanitizedCompletedAyahs,
      lastReadAyah,
      pagesRead: sanitizedSurahPages,
      totalPages,
      lastReadDate: new Date().toISOString(),
      isCompleted: sanitizedCompletedAyahs >= totalAyahs,
      startDate: existingIndex >= 0 ? progress[existingIndex].startDate : new Date().toISOString()
    };

    if (existingIndex >= 0) {
      progress[existingIndex] = progressEntry;
    } else {
      progress.push(progressEntry);
    }

    this.saveRecitationProgress(progress);
    return progressEntry;
  }

  async getRecitationProgress(): Promise<RecitationProgress[]> {
    try {
      const stored = localStorage.getItem(this.PROGRESS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error loading recitation progress:', error);
      return [];
    }
  }

  async getProgressForSurah(surahNumber: number): Promise<RecitationProgress | null> {
    const progress = await this.getRecitationProgress();
    return progress.find(p => p.surahNumber === surahNumber) || null;
  }

  async getOverallProgress(): Promise<{
    totalSurahs: number;
    completedSurahs: number;
    totalAyahs: number;
    completedAyahs: number;
    totalPages: number;
    pagesRead: number;
    percentage: number;
  }> {
    const progress = await this.getRecitationProgress();
    const totalSurahs = 114;
    const totalAyahs = 6236;
    const totalPages = 604;

    // Self-healing: Repair any corrupted entries where pagesRead > 604 or completedAyahs > totalAyahs
    let needsRepair = false;
    progress.forEach((p) => {
      if (p.pagesRead > 604 || p.completedAyahs > (p.totalAyahs || 286)) {
        p.pagesRead = Math.min(604, Math.max(0, p.pagesRead || 0));
        p.completedAyahs = Math.min(p.totalAyahs || 286, Math.max(0, p.completedAyahs || 0));
        needsRepair = true;
      }
    });
    if (needsRepair) {
      this.saveRecitationProgress(progress);
    }

    const completedSurahs = progress.filter(p => p.isCompleted && p.completedAyahs >= p.totalAyahs).length;
    const completedAyahs = Math.min(totalAyahs, progress.reduce((sum, p) => sum + Math.min(p.totalAyahs || 286, p.completedAyahs || 0), 0));

    // Deduplicated unique read pages strictly clamped 0 <= pagesRead <= 604
    const readPages = this.getReadPages();
    let pagesRead = readPages.length;

    // If readPages was not initialized, seed from lastRead page
    if (pagesRead === 0) {
      try {
        const lastReadRaw = localStorage.getItem('quran-last-read');
        if (lastReadRaw) {
          const lr = JSON.parse(lastReadRaw);
          const p = parseInt(lr.page, 10);
          if (p >= 1 && p <= 604) {
            this.markPageRead(p);
            pagesRead = 1;
          }
        }
      } catch {
        // Safe read fallback
      }
    }

    pagesRead = Math.min(totalPages, Math.max(0, pagesRead));

    // Percentage: only show 100% when all 604 pages or 6236 ayahs are completed!
    let percentage = Math.round((pagesRead / totalPages) * 100);
    if (pagesRead < 604 && completedAyahs < totalAyahs && percentage >= 100) {
      percentage = 99;
    }

    return {
      totalSurahs,
      completedSurahs,
      totalAyahs,
      completedAyahs,
      totalPages,
      pagesRead,
      percentage
    };
  }

  private saveRecitationProgress(progress: RecitationProgress[]): void {
    safeSetLocalStorageItem(this.PROGRESS_KEY, JSON.stringify(progress));
    this.syncWidgetProgress(progress);
  }

  private syncWidgetProgress(progress: RecitationProgress[]): void {
    try {
      const overall = this.calculateOverallProgress(progress);
      const streak = this.getReadingStreakSync();
      
      // Find the most recently read surah
      const lastReadEntry = progress
        .filter(p => p.pagesRead > 0)
        .sort((a, b) => new Date(b.lastReadDate).getTime() - new Date(a.lastReadDate).getTime())[0];
      
      const widgetPayload = {
        currentSurah: lastReadEntry?.surahNumber || 1,
        currentAyah: lastReadEntry?.lastReadAyah || 1,
        currentJuz: Math.max(1, Math.min(30, Math.ceil(overall.pagesRead / 20) || 1)),
        totalPagesRead: Math.min(604, overall.pagesRead),
        totalPercent: overall.percentage,
        dailyStreak: streak?.currentStreak || 0,
        lastReadTimestamp: lastReadEntry ? new Date(lastReadEntry.lastReadDate).getTime() : Date.now(),
        lastReadLabel: lastReadEntry ? `${lastReadEntry.surahName} ${lastReadEntry.surahNumber}:${lastReadEntry.lastReadAyah}` : '',
        goalPercent: 100,
        lastUpdated: Date.now()
      };
      safeSetLocalStorageItem(this.WIDGET_PROGRESS_KEY, JSON.stringify(widgetPayload));
    } catch (error) {
      console.error('Error syncing widget progress:', error);
    }
  }

  private calculateOverallProgress(progress: RecitationProgress[]): {
    completedSurahs: number;
    completedAyahs: number;
    pagesRead: number;
    percentage: number;
  } {
    const totalAyahs = 6236;
    const totalPages = 604;
    const completedSurahs = progress.filter(p => p.isCompleted && p.completedAyahs >= p.totalAyahs).length;
    const completedAyahs = Math.min(totalAyahs, progress.reduce((sum, p) => sum + Math.min(p.totalAyahs || 286, p.completedAyahs || 0), 0));
    const readPages = this.getReadPages();
    const pagesRead = Math.min(totalPages, Math.max(0, readPages.length));
    let percentage = Math.round((pagesRead / totalPages) * 100);
    if (pagesRead < 604 && completedAyahs < totalAyahs && percentage >= 100) {
      percentage = 99;
    }

    return { completedSurahs, completedAyahs, pagesRead, percentage };
  }

  // Streak Tracking Methods
  async updateReadingStreak(): Promise<QuranStreak> {
    const streak = await this.getReadingStreak();
    const today = new Date().toDateString();
    const lastReadDate = streak?.lastReadDate;
    
    let currentStreak = streak?.currentStreak || 0;
    let longestStreak = streak?.longestStreak || 0;
    let totalDaysRead = streak?.totalDaysRead || 0;
    
    if (lastReadDate === today) {
      // Already read today, no change
      return streak || { currentStreak: 0, longestStreak: 0, lastReadDate: today, totalDaysRead: 0 };
    }
    
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toDateString();
    if (lastReadDate === yesterday) {
      currentStreak += 1;
      totalDaysRead += 1;
    } else {
      // Streak broken
      currentStreak = 1;
      totalDaysRead += 1;
    }
    
    if (currentStreak > longestStreak) {
      longestStreak = currentStreak;
    }
    
    const updatedStreak: QuranStreak = {
      currentStreak,
      longestStreak,
      lastReadDate: today,
      totalDaysRead
    };
    
    this.saveReadingStreak(updatedStreak);
    return updatedStreak;
  }
  
  async getReadingStreak(): Promise<QuranStreak | null> {
    try {
      const stored = localStorage.getItem(this.STREAK_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.error('Error loading reading streak:', error);
      return null;
    }
  }

  private getReadingStreakSync(): QuranStreak | null {
    try {
      const stored = localStorage.getItem(this.STREAK_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.error('Error loading reading streak:', error);
      return null;
    }
  }
  
  private saveReadingStreak(streak: QuranStreak): void {
    safeSetLocalStorageItem(this.STREAK_KEY, JSON.stringify(streak));
  }

  // Achievement Methods
  async checkAndUnlockAchievements(): Promise<QuranAchievement[]> {
    const achievements = await this.getAchievements();
    const overallProgress = await this.getOverallProgress();
    const streak = await this.getReadingStreak();
    const newAchievements: QuranAchievement[] = [];
    
    // Define all possible achievements
    const achievementDefinitions = [
      {
        type: 'first_surah' as const,
        title: 'First Steps',
        description: 'Read your first surah',
        icon: '🌱',
        condition: () => overallProgress.completedSurahs >= 1
      },
      {
        type: 'streak_7' as const,
        title: 'Week Warrior',
        description: 'Read Quran for 7 consecutive days',
        icon: '🔥',
        condition: () => streak?.currentStreak >= 7
      },
      {
        type: 'streak_30' as const,
        title: 'Month Master',
        description: 'Read Quran for 30 consecutive days',
        icon: '⭐',
        condition: () => streak?.currentStreak >= 30
      },
      {
        type: 'surahs_25' as const,
        title: 'Quarter Complete',
        description: 'Complete 25 surahs',
        icon: '📚',
        condition: () => overallProgress.completedSurahs >= 25
      },
      {
        type: 'surahs_50' as const,
        title: 'Half Way There',
        description: 'Complete 50 surahs',
        icon: '🎯',
        condition: () => overallProgress.completedSurahs >= 50
      },
      {
        type: 'surahs_75' as const,
        title: 'Advanced Reader',
        description: 'Complete 75 surahs',
        icon: '🏆',
        condition: () => overallProgress.completedSurahs >= 75
      },
      {
        type: 'quran_complete' as const,
        title: 'Quran Master',
        description: 'Complete the entire Quran',
        icon: '🎉',
        condition: () => overallProgress.completedSurahs >= 114
      }
    ];
    
    for (const def of achievementDefinitions) {
      const existingAchievement = achievements.find(a => a.type === def.type);
      if (!existingAchievement && def.condition()) {
        const newAchievement: QuranAchievement = {
          id: this.generateId(),
          type: def.type,
          title: def.title,
          description: def.description,
          unlockedAt: new Date().toISOString(),
          icon: def.icon
        };
        achievements.push(newAchievement);
        newAchievements.push(newAchievement);
      }
    }
    
    if (newAchievements.length > 0) {
      this.saveAchievements(achievements);
    }
    
    return newAchievements;
  }
  
  async getAchievements(): Promise<QuranAchievement[]> {
    try {
      const stored = localStorage.getItem(this.ACHIEVEMENTS_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error loading achievements:', error);
      return [];
    }
  }
  
  private saveAchievements(achievements: QuranAchievement[]): void {
    safeSetLocalStorageItem(this.ACHIEVEMENTS_KEY, JSON.stringify(achievements));
  }

  // Utility Methods
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  // Export/Import functionality
  async exportData(): Promise<{
    bookmarks: QuranBookmark[];
    notes: QuranNote[];
    progress: RecitationProgress[];
    streak: QuranStreak | null;
    achievements: QuranAchievement[];
  }> {
    const [bookmarks, notes, progress, streak, achievements] = await Promise.all([
      this.getBookmarks(),
      this.getNotes(),
      this.getRecitationProgress(),
      this.getReadingStreak(),
      this.getAchievements()
    ]);

    return { bookmarks, notes, progress, streak, achievements };
  }

  async importData(data: {
    bookmarks?: QuranBookmark[];
    notes?: QuranNote[];
    progress?: RecitationProgress[];
    streak?: QuranStreak;
    achievements?: QuranAchievement[];
  }): Promise<void> {
    try {
      if (data.bookmarks) {
        this.saveBookmarks(data.bookmarks);
      }
      if (data.notes) {
        this.saveNotes(data.notes);
      }
      if (data.progress) {
        this.saveRecitationProgress(data.progress);
      }
      if (data.streak) {
        this.saveReadingStreak(data.streak);
      }
      if (data.achievements) {
        this.saveAchievements(data.achievements);
      }
    } catch (error) {
      console.error('Error importing data:', error);
      throw error;
    }
  }

  // Clear all data
  async clearAllData(): Promise<void> {
    localStorage.removeItem(this.BOOKMARKS_KEY);
    localStorage.removeItem(this.NOTES_KEY);
    localStorage.removeItem(this.PROGRESS_KEY);
    localStorage.removeItem(this.WIDGET_PROGRESS_KEY);
    localStorage.removeItem(this.STREAK_KEY);
    localStorage.removeItem(this.ACHIEVEMENTS_KEY);
  }
}

export const quranFeaturesService = QuranFeaturesService.getInstance();
