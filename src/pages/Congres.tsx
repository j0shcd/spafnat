import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Download, Calendar, MapPin, ChevronLeft, ChevronRight, Image as ImageIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENTS } from "@/config/documents";
import { useDocumentUrl } from "@/hooks/useDocumentUrl";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import {
  fetchGalleryYear,
  getCachedGalleryYear,
  prefetchGalleryImage,
  prefetchGalleryImages,
  prefetchGalleryYear,
  type GalleryPhoto,
} from "@/lib/galleryPrefetch";

// End of the event day in Villers-sur-Mer (Paris summer time).
const congressEnd = new Date('2026-09-26T23:59:59.999+02:00');
const congressDate = congressEnd.toLocaleDateString('fr-FR', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris',
}).replace(/ [a-zéû]/, initial => initial.toUpperCase());

function getInitialPhotoBatchSize(): number {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 8;
  if (window.matchMedia('(min-width: 1024px)').matches) return 8; // 4 columns x 2 rows
  if (window.matchMedia('(min-width: 768px)').matches) return 6; // 3 columns x 2 rows
  return 4; // 2 columns x 2 rows
}

const Congres = () => {
  const [archived, setArchived] = useState(() => Date.now() > congressEnd.getTime());
  useEffect(() => {
    if (archived) return;
    let timer: number;
    const checkDate = () => {
      window.clearTimeout(timer);
      const remaining = congressEnd.getTime() + 1 - Date.now();
      if (remaining <= 0) setArchived(true);
      else timer = window.setTimeout(checkDate, Math.min(remaining, 86_400_000));
    };
    checkDate();
    window.addEventListener('focus', checkDate);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', checkDate);
    };
  }, [archived]);

  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<number | null>(null);
  const [photos, setPhotos] = useState<GalleryPhoto[]>([]);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);
  const [isLoadingYears, setIsLoadingYears] = useState(true);
  const [yearsFailed, setYearsFailed] = useState(false);
  const [photosFailed, setPhotosFailed] = useState(false);
  const [yearsAttempt, retryYears] = useState(0);
  const [photosAttempt, retryPhotos] = useState(0);
  const [requestedPhotoCount, setRequestedPhotoCount] = useState(0);
  const initialPhotoBatchSize = useMemo(() => getInitialPhotoBatchSize(), []);

  // Get R2-aware URL for inscription document
  const { url: inscriptionUrl, isAvailable: inscriptionAvailable } = useDocumentUrl('inscriptionCongres');

  // Fetch available years on mount
  useEffect(() => {
    let active = true;
    setIsLoadingYears(true);
    setYearsFailed(false);
    const fetchYears = async () => {
      try {
        const response = await fetch('/api/gallery/years');
        const data = response.ok ? await response.json() : null;
        if (!active) return;
        if (!Array.isArray(data?.years) || !data.years.every(Number.isInteger)) {
          setYearsFailed(true);
          return;
        }
        setAvailableYears(data.years);
        setSelectedYear(data.years[0] ?? null);
      } catch {
        if (active) setYearsFailed(true);
      } finally {
        if (active) setIsLoadingYears(false);
      }
    };

    void fetchYears();
    return () => { active = false; };
  }, [yearsAttempt]);

  // Fetch photos when selectedYear changes
  useEffect(() => {
    if (selectedYear === null) return;
    let isMounted = true;
    const targetYear = selectedYear;
    setPhotosFailed(false);

    const cached = getCachedGalleryYear(targetYear);
    if (cached) {
      setPhotos(cached.photos || []);
      setIsLoadingPhotos(false);
      prefetchGalleryImages(cached.photos.map((photo) => photo.url), initialPhotoBatchSize + 2, 2);
    } else {
      setIsLoadingPhotos(true);
      setPhotos([]);
    }

    const fetchPhotos = async () => {
      const data = await fetchGalleryYear(targetYear);
      if (!isMounted) return;

      if (data) {
        setPhotos(data.photos || []);
        prefetchGalleryImages(data.photos.map((photo) => photo.url), initialPhotoBatchSize + 2, 2);
      } else {
        setPhotosFailed(true);
        setPhotos([]);
      }
      setIsLoadingPhotos(false);
    };

    fetchPhotos();

    return () => {
      isMounted = false;
    };
  }, [selectedYear, initialPhotoBatchSize, photosAttempt]);

  const currentYearPhotos = photos;

  useEffect(() => {
    const initialCount = Math.min(initialPhotoBatchSize, currentYearPhotos.length);
    setRequestedPhotoCount(initialCount);
  }, [currentYearPhotos.length, selectedYear, initialPhotoBatchSize]);

  useEffect(() => {
    if (selectedYear === null || availableYears.length === 0) return;
    const currentIndex = availableYears.findIndex((year) => year === selectedYear);
    if (currentIndex === -1) return;

    const nearbyYears = availableYears.slice(currentIndex + 1, currentIndex + 3);
    nearbyYears.forEach((year) => {
      prefetchGalleryYear(year);
    });
  }, [availableYears, selectedYear]);

  const handleThumbnailSettled = useCallback(() => {
    setRequestedPhotoCount((previousCount) => (
      previousCount < currentYearPhotos.length ? previousCount + 1 : previousCount
    ));
  }, [currentYearPhotos.length]);

  const handlePrevPhoto = () => {
    if (selectedPhoto !== null && selectedPhoto > 0) {
      setSelectedPhoto(selectedPhoto - 1);
    }
  };

  const handleNextPhoto = () => {
    if (selectedPhoto !== null && selectedPhoto < currentYearPhotos.length - 1) {
      setSelectedPhoto(selectedPhoto + 1);
    }
  };

  const galleryError = (
    <div role="alert" className="space-y-3 text-center">
      <p>Impossible de charger les photos.</p>
      <Button variant="outline" onClick={() => {
        if (yearsFailed) retryYears(n => n + 1);
        else retryPhotos(n => n + 1);
      }}>Réessayer</Button>
    </div>
  );

  return (
    <>
    <PageBreadcrumb currentPage="Congrès National" />
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-6xl mx-auto">
        {/* Page Header */}
        <header className="text-center mb-12">
          <h1 className="font-serif-title text-4xl md:text-5xl font-bold text-primary mb-4">
            Congrès National
          </h1>
          <div className="w-24 h-1 bg-accent mx-auto mb-6"></div>
          <p className="font-sans text-lg text-muted-foreground max-w-3xl mx-auto">
            L'événement annuel qui rassemble les poètes et artistes de France
          </p>
        </header>

        {/* Congress event */}
        <Card className="mb-12 bg-gradient-to-r from-accent/10 to-artistic-yellow/10 border-accent/30">
          <CardHeader>
            {!archived && (
              <div className="flex items-center space-x-2 mb-2">
                <Calendar className="h-5 w-5 text-accent" />
                <Badge variant="secondary" className="bg-accent text-accent-foreground">
                  Prochain événement
                </Badge>
              </div>
            )}
            <CardTitle className="font-serif-title text-3xl text-primary">
              {archived ? "Prochain congrès national" : `Congrès National ${congressEnd.getUTCFullYear()}`}
            </CardTitle>
            <CardDescription className="font-sans text-lg">
              {archived
                ? "Les informations concernant le prochain congrès national de la SPAF seront publiées ici dès qu’elles seront disponibles."
                : "L'événement phare de l'année artistique française"}
            </CardDescription>
          </CardHeader>
          {!archived && (
            <CardContent className="font-sans space-y-4">
              <div className="flex items-center space-x-2 text-foreground">
                <MapPin className="h-4 w-4 text-accent" />
                <span className="font-medium">Villers-sur-Mer</span>
              </div>
              <div className="flex items-center space-x-2 text-foreground">
                <Calendar className="h-4 w-4 text-accent" />
                <span className="font-medium">{congressDate}</span>
              </div>

              <Button
                variant="default"
                className="bg-accent hover:bg-accent/90 text-accent-foreground flex items-center space-x-2"
                disabled={!inscriptionAvailable}
                onClick={() => {
                  if (inscriptionAvailable && Date.now() <= congressEnd.getTime()) {
                    window.open(inscriptionUrl, '_blank');
                  }
                }}
              >
                <Download className="h-4 w-4" />
                <span>
                  {inscriptionAvailable
                    ? DOCUMENTS.inscriptionCongres.label
                    : "Inscription - Bientôt disponible"}
                </span>
              </Button>
            </CardContent>
          )}
        </Card>

        {/* Photo Gallery Section */}
        <Card>
          <CardHeader>
            <CardTitle className="font-serif-title text-3xl text-primary">
              Galerie des Congrès
            </CardTitle>
            <CardDescription className="font-sans">
              Revivez les moments forts de nos événements nationaux
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingYears ? (
              // Skeleton loading for years
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-square rounded-lg" />
                ))}
              </div>
            ) : yearsFailed ? galleryError : availableYears.length === 0 ? (
              // No years with photos
              <div className="py-16 text-center bg-muted/30 rounded-lg border-2 border-dashed border-muted-foreground/20">
                <ImageIcon className="h-16 w-16 text-muted-foreground/40 mx-auto mb-4" />
                <h4 className="font-serif-title text-xl text-muted-foreground mb-2">
                  Photos à venir
                </h4>
                <p className="font-sans text-sm text-muted-foreground">
                  Les photos des congrès seront bientôt disponibles
                </p>
              </div>
            ) : (
              <>
                {/* Year Selector */}
                <div className="mb-6">
                  <h3 className="font-sans font-semibold text-foreground mb-3">Sélectionner une année</h3>
                  <div className="flex flex-wrap justify-center gap-2">
                    {availableYears.map((year) => (
                      <button
                        key={year}
                        onClick={() => {
                          setSelectedYear(year);
                          setSelectedPhoto(null);
                        }}
                        onMouseEnter={() => prefetchGalleryYear(year)}
                        onFocus={() => prefetchGalleryYear(year)}
                        onTouchStart={() => prefetchGalleryYear(year)}
                        className={`
                          px-4 py-2 rounded-lg font-sans font-medium transition-all
                          ${selectedYear === year
                            ? 'bg-accent text-accent-foreground shadow-md scale-105'
                            : 'bg-muted text-muted-foreground hover:bg-muted/80'
                          }
                        `}
                      >
                        {year}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Photo Grid */}
                <div className="mt-6">
                  {isLoadingPhotos ? (
                    // Skeleton loading for photos
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <Skeleton key={i} className="aspect-square rounded-lg" />
                      ))}
                    </div>
                  ) : photosFailed ? galleryError : currentYearPhotos.length === 0 ? (
                    <p className="text-center">Aucune photo pour l’année {selectedYear}</p>
                  ) : (
                // Photo grid (when photos are available)
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {currentYearPhotos.map((photo, index) => (
                    <Dialog key={photo.key}>
                      <DialogTrigger asChild>
                        <button
                          onClick={() => setSelectedPhoto(index)}
                          className="relative group aspect-square rounded-lg overflow-hidden bg-muted cursor-pointer"
                          onMouseEnter={() => prefetchGalleryImage(photo.url)}
                          onFocus={() => prefetchGalleryImage(photo.url)}
                          onTouchStart={() => prefetchGalleryImage(photo.url)}
                        >
                          {index < requestedPhotoCount ? (
                            <img
                              src={photo.url}
                              alt={`Congrès ${selectedYear} - Photo ${index + 1}`}
                              loading={index < initialPhotoBatchSize ? "eager" : "lazy"}
                              decoding="async"
                              className="w-full h-full object-cover transition-all duration-500 opacity-0 group-hover:scale-110"
                              onLoad={(e) => {
                                e.currentTarget.classList.remove('opacity-0');
                                handleThumbnailSettled();
                              }}
                              onError={handleThumbnailSettled}
                            />
                          ) : (
                            <div className="w-full h-full animate-pulse bg-muted/60" />
                          )}
                          {/* Download icon overlay */}
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                            <Download className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                          </div>
                        </button>
                      </DialogTrigger>
                      <DialogContent className="max-w-4xl max-h-[95dvh] overflow-y-auto p-6 max-sm:px-2">
                        <DialogTitle className="sr-only">Congrès {selectedYear} - Photo {(selectedPhoto ?? 0) + 1}</DialogTitle>
                        <div className="flex flex-col items-center">
                          {/* Main image - fixed height container to prevent layout shifts */}
                          <div className="w-full h-[70vh] flex items-center justify-center mb-4">
                            <img
                              src={currentYearPhotos[selectedPhoto || 0]?.url}
                              alt={`Congrès ${selectedYear} - Photo ${(selectedPhoto || 0) + 1}`}
                              loading="eager"
                              decoding="async"
                              className="w-full h-full object-contain rounded-lg"
                            />
                          </div>

                          {/* Navigation and download controls - fixed position */}
                          <div className="flex items-center justify-between w-full gap-4 max-sm:gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={handlePrevPhoto}
                              disabled={selectedPhoto === 0}
                              className="min-w-[100px]"
                            >
                              <ChevronLeft className="h-4 w-4 mr-1" />
                              Précédent
                            </Button>

                            <span className="font-sans text-sm text-muted-foreground whitespace-nowrap">
                              {(selectedPhoto || 0) + 1} / {currentYearPhotos.length}
                            </span>

                            <Button
                              variant="outline"
                              size="sm"
                              onClick={handleNextPhoto}
                              disabled={selectedPhoto === currentYearPhotos.length - 1}
                              className="min-w-[100px]"
                            >
                              Suivant
                              <ChevronRight className="h-4 w-4 ml-1" />
                            </Button>
                          </div>

                          {/* Download button */}
                          <Button
                            variant="default"
                            className="w-full mt-2"
                            onClick={() => {
                              const currentPhoto = currentYearPhotos[selectedPhoto || 0];
                              const link = document.createElement('a');
                              link.href = currentPhoto.url;
                              link.download = currentPhoto.filename;
                              link.click();
                            }}
                          >
                            <Download className="h-4 w-4 mr-2" />
                            Télécharger la photo
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  ))}
                </div>
              )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
    </>
  );
};

export default Congres;
