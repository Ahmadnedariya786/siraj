import { memo, useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Search, BookOpen, Users, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getCollectionByName, HadithCollection, HadithBook } from "@/data/hadith-collections";
import { getHadithCollectionMetadata } from "@/lib/hadith";
import { useContentLanguage, translateIslamicText, getCachedIslamicTextSync, type ContentLang } from "@/lib/content-translator";
import { ContentLanguageBar } from "@/components/ContentLanguageBar";
import { useFadeThroughSwitch } from "@/hooks/useFadeThroughSwitch";
import {
  AaReaderControlsButton,
  MixedBidiTitle,
} from "@/components/BookReaderControls";
import {
  formatCollectionHadithCount,
  formatCompilerLifespan,
  sanitizeHadithBookNumber,
  sanitizeHadithBookTitle,
} from "@/lib/hadith-utils";

export function HadithBookView() {
  const { collection } = useParams<{ collection: string }>();
  const navigate = useNavigate();
  const { contentLang, isRtl } = useContentLanguage();
  const [searchTerm, setSearchTerm] = useState("");
  const [remoteCollectionData, setRemoteCollectionData] = useState<HadithCollection | null>(null);
  const [metadataLoading, setMetadataLoading] = useState(true);
  const [translatedCollectionDesc, setTranslatedCollectionDesc] = useState<{ lang: ContentLang; text: string }>({
    lang: 'en',
    text: '',
  });
  const { phaseClassName: collectionEnterClass, motionAllowed } = useFadeThroughSwitch();

  const staticCollectionData = useMemo(() => {
    return collection ? getCollectionByName(collection) : null;
  }, [collection]);

  useEffect(() => {
    const desc = remoteCollectionData?.description || staticCollectionData?.description || "";
    if (!desc || contentLang === 'en') {
      setTranslatedCollectionDesc({ lang: 'en', text: desc });
      return;
    }
    const syncCached = getCachedIslamicTextSync(desc, contentLang);
    if (syncCached) {
      setTranslatedCollectionDesc({ lang: contentLang, text: syncCached });
      return;
    }
    let isMounted = true;
    translateIslamicText(desc, contentLang).then((res) => {
      if (isMounted) setTranslatedCollectionDesc({ lang: contentLang, text: res });
    });
    return () => { isMounted = false; };
  }, [contentLang, staticCollectionData?.description, remoteCollectionData?.description]);

  useEffect(() => {
    let isMounted = true;

    async function loadCollectionMetadata() {
      if (!collection) {
        setRemoteCollectionData(null);
        return;
      }

      setMetadataLoading(true);
      try {
        const metadata = await getHadithCollectionMetadata(collection);
        if (isMounted) {
          setRemoteCollectionData(metadata);
        }
      } catch (error) {
        console.warn('Failed to load metadata for %s:', collection, error);
        if (isMounted) {
          setRemoteCollectionData(null);
        }
      } finally {
        if (isMounted) {
          setMetadataLoading(false);
        }
      }
    }

    loadCollectionMetadata();

    return () => {
      isMounted = false;
    };
  }, [collection]);

  const collectionData = remoteCollectionData ?? staticCollectionData;

  const filteredBooks = useMemo(() => {
    if (!collectionData?.books?.length) return [];
    
    if (!searchTerm) return collectionData.books;
    
    const term = searchTerm.toLowerCase();
    return collectionData.books.filter(book =>
      book.name.toLowerCase().includes(term) ||
      book.arabicName.toLowerCase().includes(term) ||
      book.description?.toLowerCase().includes(term)
    );
  }, [collectionData, searchTerm]);

  interface BookCardProps {
  book: HadithBook;
  bookIndex: number;
  collection: string;
  navigate: ReturnType<typeof useNavigate>;
}

const BookCard = memo(function BookCard({ book, bookIndex, collection, navigate }: BookCardProps) {
  const { contentLang, isRtl } = useContentLanguage();
  const cleanBookNumber = sanitizeHadithBookNumber(book.number, bookIndex);
  const rawDisplayName = sanitizeHadithBookTitle(book.number, book.name, bookIndex);
  const rawArabicName = (book.arabicName || "").trim();
  const displayArabicName =
    rawArabicName && rawArabicName !== "باب" && !/\(\s*more\s*\)/i.test(rawArabicName)
      ? rawArabicName
      : /^\d+$/.test(cleanBookNumber)
      ? `الباب ${cleanBookNumber}`
      : "";

  const [translatedState, setTranslatedState] = useState<{
    lang: ContentLang;
    name: string;
    desc: string;
  }>(() => ({
    lang: 'en',
    name: rawDisplayName,
    desc: book.description || '',
  }));

  useEffect(() => {
    if (contentLang === 'en') {
      setTranslatedState({ lang: 'en', name: rawDisplayName, desc: book.description || '' });
      return;
    }
    const cachedName = getCachedIslamicTextSync(rawDisplayName, contentLang);
    const cachedDesc = book.description
      ? getCachedIslamicTextSync(book.description, contentLang)
      : '';
    if (cachedName && cachedDesc !== null) {
      setTranslatedState({ lang: contentLang, name: cachedName, desc: cachedDesc });
      return;
    }
    let isMounted = true;
    Promise.all([
      cachedName ? Promise.resolve(cachedName) : translateIslamicText(rawDisplayName, contentLang),
      book.description
        ? cachedDesc !== null
          ? Promise.resolve(cachedDesc)
          : translateIslamicText(book.description, contentLang)
        : Promise.resolve(''),
    ]).then(([tName, tDesc]) => {
      if (isMounted) {
        setTranslatedState({ lang: contentLang, name: tName, desc: tDesc });
      }
    });
    return () => {
      isMounted = false;
    };
  }, [rawDisplayName, book.description, contentLang]);

  const translatedName =
    contentLang === 'en'
      ? rawDisplayName
      : getCachedIslamicTextSync(rawDisplayName, contentLang) ??
        (translatedState.lang === contentLang ? translatedState.name : rawDisplayName);
  const translatedDesc =
    contentLang === 'en'
      ? book.description || ''
      : (book.description ? getCachedIslamicTextSync(book.description, contentLang) : '') ??
        (translatedState.lang === contentLang ? translatedState.desc : book.description || '');

  return (
    <Card
      className="group cursor-pointer border-border/50 hover:border-primary/30"
      onClick={() => navigate(`/hadith/collections/${collection}/${cleanBookNumber}`)}
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="p-2 rounded-lg bg-gradient-to-br from-primary/20 to-primary/10 shrink-0">
              <BookOpen className="w-4 h-4 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <h3
                className={`font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] line-clamp-2 ${contentLang === 'ur' ? 'font-urdu text-right' : isRtl ? 'font-arabic text-right' : 'text-left'}`}
                dir="auto"
                style={{ unicodeBidi: 'plaintext' }}
              >
                <MixedBidiTitle latin={translatedName} />
              </h3>
              {displayArabicName && (
                <p
                  className="text-sm text-[var(--text-secondary)] font-arabic text-right"
                  dir="rtl"
                  style={{ unicodeBidi: 'isolate' }}
                >
                  <bdi dir="rtl">{displayArabicName}</bdi>
                </p>
              )}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--accent-text)] shrink-0" />
        </div>

        {book.hadithCount && (
          <div className="flex items-center gap-2">
            <Users className="w-3 h-3 text-[var(--text-secondary)]" />
            <span className="text-xs text-[var(--text-secondary)]">
              {book.hadithCount} {contentLang === 'ur' ? 'احادیث' : 'hadith'}
            </span>
          </div>
        )}

        {book.description && (
          <p
            className={`text-xs text-[var(--text-secondary)] line-clamp-2 ${contentLang === 'ur' ? 'font-urdu text-right' : isRtl ? 'font-arabic text-right' : 'text-left'}`}
            dir="auto"
            style={{ unicodeBidi: 'plaintext' }}
          >
            {translatedDesc || book.description}
          </p>
        )}
      </CardContent>
    </Card>
  );
});

  // Show loading while fetching remote metadata
  if (metadataLoading && !remoteCollectionData) {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-muted-foreground">
          <Loader2 className="w-8 h-8 animate-spin" />
          <span className="text-lg">Loading collection...</span>
        </div>
      </div>
    );
  }

  if (!collectionData) {
    return (
      <div className="min-h-screen bg-transparent relative z-10 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-foreground mb-2">
            Collection Not Found
          </h2>
          <p className="text-muted-foreground">
            The requested Hadith collection could not be found.
          </p>
          <Button
            onClick={() => navigate("/hadith/collections")}
            className="mt-4"
          >
            Browse Collections
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-transparent relative z-10 safe-top ${collectionEnterClass} ${motionAllowed ? 'animate-route-scrim-in' : ''}`}>
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Header with Row 1 (Back + Title + Aa + Authenticity) and Row 2 (Full-Width Language Bar) */}
        <div className="space-y-3 mb-6">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate("/hadith/collections")}
                className="rounded-xl shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div className="flex-1 min-w-0">
                <h1
                  dir="auto"
                  style={{ unicodeBidi: 'plaintext', fontSize: '22px' }}
                  className="font-bold text-[var(--text-primary)] line-clamp-2 leading-tight"
                >
                  {collectionData.title}
                </h1>
                <p className="text-[var(--text-secondary)] font-arabic truncate" dir="rtl">
                  {collectionData.arabicTitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
              <AaReaderControlsButton />
              <Badge variant="secondary" className="text-xs shrink-0 max-w-[110px] truncate">
                {collectionData.authenticity}
              </Badge>
            </div>
          </div>
          <ContentLanguageBar fullWidth />
        </div>

        {/* Collection Info */}
        <Card className="border-border/50">
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h3 className="font-semibold text-[var(--text-primary)] mb-2">
                  {contentLang === 'ur' ? 'مؤلف' : 'Compiler'}
                </h3>
                <p className="text-sm text-[var(--text-secondary)]">{collectionData.author}</p>
                {formatCompilerLifespan(collectionData.compilerPeriod, collectionData.death) && (
                  <p className="text-xs font-mono text-[var(--text-secondary)]">
                    {formatCompilerLifespan(collectionData.compilerPeriod, collectionData.death)}
                  </p>
                )}
              </div>
              <div>
                <h3 className="font-semibold text-[var(--text-primary)] mb-2">
                  {contentLang === 'ur' ? 'اعداد و شمار' : 'Statistics'}
                </h3>
                <div className="space-y-1">
                  <p className="text-sm">
                    <span className="font-medium">{collectionData.totalBooks}</span> {contentLang === 'ur' ? 'کتب' : 'Books'}
                  </p>
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {formatCollectionHadithCount(collectionData.totalHadith, collectionData.totalNarrations)}
                  </p>
                </div>
              </div>
              <div>
                <h3 className="font-semibold text-[var(--text-primary)] mb-2">
                  {contentLang === 'ur' ? 'تعارف و تفصیل' : 'Description'}
                </h3>
                <p
                  className={`text-sm text-[var(--text-secondary)] leading-relaxed ${contentLang === 'ur' ? 'font-urdu text-right' : isRtl ? 'font-arabic text-right' : 'text-left'}`}
                  dir="auto"
                  style={{ unicodeBidi: 'plaintext' }}
                >
                  {contentLang === 'en'
                    ? collectionData.description
                    : getCachedIslamicTextSync(collectionData.description || '', contentLang) ??
                      (translatedCollectionDesc.lang === contentLang
                        ? translatedCollectionDesc.text
                        : collectionData.description)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Search Bar */}
        <div className="relative max-w-md mx-auto mb-6">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder={contentLang === 'ur' ? 'کتاب یا باب تلاش کریں...' : 'Search books...'}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 rounded-xl border-border/50 focus:border-primary/50"
          />
        </div>

        {/* Chapters/Sections Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBooks.map((book, idx) => (
            <BookCard
              key={`${book.number}-${idx}`}
              book={book}
              bookIndex={idx}
              collection={collection!}
              navigate={navigate}
            />
          ))}
        </div>

        {/* No Results - Only show after loading completes */}
        {!metadataLoading && filteredBooks.length === 0 && !searchTerm && collectionData.books.length === 0 && (
          <div className="text-center py-12">
            <div className="max-w-md mx-auto">
              <BookOpen className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                Books Not Imported Yet
              </h3>
              <p className="text-muted-foreground">
                This collection is configured, but its books are not available locally yet.
              </p>
            </div>
          </div>
        )}

        {!metadataLoading && filteredBooks.length === 0 && (searchTerm || collectionData.books.length > 0) && (
          <div className="text-center py-12">
            <div className="max-w-md mx-auto">
              <BookOpen className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold text-foreground mb-2">
                No Chapters Found
              </h3>
              <p className="text-muted-foreground">
                Try adjusting your search terms to find what you're looking for.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
