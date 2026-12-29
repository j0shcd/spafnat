/**
 * Admin Photos Page
 *
 * Photo management: year selector, responsive grid, upload (multi-file with progress),
 * delete with confirmation dialog showing thumbnail preview.
 * Large touch targets for elderly user.
 */

import { useEffect, useLayoutEffect, useState, useRef } from 'react';
import { Upload, Trash2, CheckSquare, Square } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from '@/hooks/use-toast';
import { apiListPhotos, apiUploadPhoto, apiDeletePhoto, PhotoFile } from '@/lib/admin-api';
import { HelpTip } from '@/components/admin/HelpTip';
import { compressPhoto, PHOTO_UPLOAD_LIMIT_BYTES } from '@/lib/photo-compression';

type UploadIssue = {
  file: File;
  year: string;
  reason: 'preparation' | 'paused' | 'unconfirmed';
};

export default function AdminPhotos() {
  const currentYear = new Date().getFullYear();
  const startYear = 2010;
  const years = Array.from(
    { length: currentYear - startYear + 1 },
    (_, i) => (currentYear - i).toString()
  );

  const [selectedYear, setSelectedYear] = useState(currentYear.toString());
  const [photos, setPhotos] = useState<PhotoFile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [issues, setIssues] = useState<UploadIssue[]>([]);
  const yearIssues = issues.filter(issue => issue.year === selectedYear);
  const retryable = yearIssues.filter(issue => issue.reason !== 'unconfirmed');
  const [uploadProgress, setUploadProgress] = useState('');
  const [deleteProgress, setDeleteProgress] = useState('');
  const [pendingUpload, setPendingUpload] = useState<{ files: File[]; year: string } | null>(null);
  const busy = isUploading || !!deleteProgress || !!pendingUpload;
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<PhotoFile | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedPhotos, setSelectedPhotos] = useState<Set<string>>(new Set());
  const [batchDeleteDialogOpen, setBatchDeleteDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedYearRef = useRef(selectedYear);
  useLayoutEffect(() => { selectedYearRef.current = selectedYear; }, [selectedYear]);
  const photoRequestId = useRef(0);

  const loadPhotos = async (year: string) => {
    if (year !== selectedYearRef.current) return;
    const requestId = ++photoRequestId.current;
    setIsLoading(true);
    setLoadFailed(false);
    setPhotos([]);
    const response = await apiListPhotos(year);
    if (requestId !== photoRequestId.current || year !== selectedYearRef.current) return;
    setIsLoading(false);

    if (!response.ok || !Array.isArray(response.data)) {
      setLoadFailed(true);
      return;
    }

    setPhotos(response.data);
  };

  useEffect(() => {
    loadPhotos(selectedYear);
    setSelectionMode(false);
    setSelectedPhotos(new Set());
  }, [selectedYear]);

  const handleUpload = (files: FileList) => {
    if (isUploading || pendingUpload) return;
    const fileArray = Array.from(files);
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const invalidFiles = fileArray.filter((f) => !validTypes.includes(f.type));

    if (invalidFiles.length > 0) {
      toast({
        title: 'Erreur',
        description: 'Seuls les fichiers JPEG, PNG et WebP sont acceptés',
        variant: 'destructive',
      });
      return;
    }

    if (fileArray.some((file) => file.size > PHOTO_UPLOAD_LIMIT_BYTES)) {
      setPendingUpload({ files: fileArray, year: selectedYear });
      return;
    }

    void uploadPhotos(fileArray, selectedYear);
  };

  const uploadPhotos = async (files: File[], year: string, replacing: UploadIssue[] = []) => {
    setIsUploading(true);
    let successCount = 0;
    const failures: UploadIssue[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        let sending = false;
        try {
          setUploadProgress(`Préparation de ${i + 1}/${files.length} photos...`);
          const prepared = await compressPhoto(file);
          setUploadProgress(`Envoi de la photo ${i + 1} sur ${files.length}…`);
          sending = true;
          const response = await apiUploadPhoto(prepared, year);

          if (response.ok) {
            successCount++;
          } else {
            failures.push({ file, year, reason: response.writeNotStarted ? 'paused' : 'unconfirmed' });
          }
        } catch {
          failures.push({ file, year, reason: sending ? 'unconfirmed' : 'preparation' });
        }
      }
    } finally {
      setIsUploading(false);
      setUploadProgress('');
    }

    // A later rejection cannot prove that an earlier unconfirmed write failed.
    if (replacing.length === 1 && replacing[0].reason === 'unconfirmed' && failures.length) {
      failures[0] = replacing[0];
    }
    setIssues(current => [...current.filter(issue => !replacing.includes(issue)), ...failures]);
    const failedNames = failures.map(issue => issue.file.name);
    if (failedNames.length === 0) {
      toast({
        title: 'Succès',
        description: `${successCount} photo(s) téléversée(s) avec succès`,
      });
    } else {
      toast({
        title: 'Téléversement partiel',
        description: `${successCount} réussie(s), ${failedNames.length} échouée(s) : ${failedNames.slice(0, 3).join(', ')}${failedNames.length > 3 ? '…' : ''}`,
        variant: 'destructive',
      });
    }

    void loadPhotos(year);
  };

  const retry = (items: UploadIssue[]) => {
    if (busy || !items.length) return;
    void uploadPhotos(items.map(item => item.file), items[0].year, items);
  };

  const handleDelete = async () => {
    if (!selectedPhoto) return;

    setDeleteProgress('Suppression de la photo…');
    const response = await apiDeletePhoto(selectedPhoto.key);
    setDeleteProgress('');
    setDeleteDialogOpen(false);
    setSelectedPhoto(null);

    if (response.ok) {
      toast({
        title: 'Succès',
        description: 'Photo supprimée avec succès',
      });
      loadPhotos(selectedYear);
    } else {
      toast({
        title: 'Erreur',
        description: response.error || 'Échec de la suppression',
        variant: 'destructive',
      });
    }
  };

  const handleBatchDelete = async () => {
    const keysToDelete = Array.from(selectedPhotos);
    setBatchDeleteDialogOpen(false);

    let successCount = 0;
    let errorCount = 0;

    for (const [index, key] of keysToDelete.entries()) {
      setDeleteProgress(`Suppression de la photo ${index + 1} sur ${keysToDelete.length}…`);
      const response = await apiDeletePhoto(key);
      if (response.ok) {
        successCount++;
      } else {
        errorCount++;
      }
    }

    setDeleteProgress('');
    setSelectedPhotos(new Set());
    setSelectionMode(false);

    if (errorCount === 0) {
      toast({
        title: 'Succès',
        description: `${successCount} photo(s) supprimée(s) avec succès`,
      });
    } else {
      toast({
        title: 'Suppression partielle',
        description: `${successCount} réussie(s), ${errorCount} échouée(s)`,
        variant: 'destructive',
      });
    }

    loadPhotos(selectedYear);
  };

  const togglePhotoSelection = (key: string) => {
    const newSelection = new Set(selectedPhotos);
    if (newSelection.has(key)) {
      newSelection.delete(key);
    } else {
      newSelection.add(key);
    }
    setSelectedPhotos(newSelection);
  };

  const toggleSelectionMode = () => {
    setSelectionMode(!selectionMode);
    setSelectedPhotos(new Set());
  };

  const formatFileSize = (bytes: number): string => {
    const mb = bytes / (1024 * 1024);
    if (mb < 1) {
      const kb = bytes / 1024;
      return `${kb.toFixed(0)} Ko`;
    }
    return `${mb.toFixed(1).replace('.', ',')} Mo`;
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-4xl font-serif-title font-bold text-primary mb-2">
          Gestion des photos
        </h1>
        <p className="text-lg text-muted-foreground">
          Téléversez et supprimez les photos de congrès
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-4 mb-8">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-1.5 mb-2">
              <label className="text-sm font-medium">Année du congrès</label>
              <HelpTip text="Sélectionnez l'année du congrès avant d'ajouter des photos." />
            </div>
            <Select value={selectedYear} onValueChange={setSelectedYear} disabled={busy}>
              <SelectTrigger className="w-full sm:w-48 h-12 text-lg">
                <SelectValue placeholder="Sélectionner l'année" />
              </SelectTrigger>
              <SelectContent>
                {years.map((year) => (
                  <SelectItem key={year} value={year} className="text-lg">
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={busy}
              ref={fileInputRef}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleUpload(e.target.files);
                }
                // Reset input
                e.target.value = '';
              }}
            />
            <div className="flex min-w-0 items-center gap-1.5">
              <Button
                size="lg"
                className="h-auto min-h-[48px] whitespace-normal text-lg"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-5 w-5 mr-2" />
                Téléverser des photos
              </Button>
              <HelpTip text="Vous pouvez sélectionner plusieurs photos à la fois." />
            </div>
            {photos.length > 0 && (
              <Button
                size="lg"
                variant={selectionMode ? 'default' : 'outline'}
                className="min-h-[48px] text-lg"
                disabled={busy} onClick={toggleSelectionMode}
              >
                {selectionMode ? <CheckSquare className="h-5 w-5 mr-2" /> : <Square className="h-5 w-5 mr-2" />}
                Sélectionner
              </Button>
            )}
          </div>
        </div>

        {/* Batch delete button (shown when photos are selected) */}
        {selectionMode && selectedPhotos.size > 0 && (
          <div className="flex justify-end">
            <Button
              size="lg"
              variant="destructive"
              className="min-h-[48px] text-lg"
              disabled={busy} onClick={() => setBatchDeleteDialogOpen(true)}
            >
              <Trash2 className="h-5 w-5 mr-2" />
              Supprimer la sélection ({selectedPhotos.size})
            </Button>
          </div>
        )}
      </div>

      <p role="status">
        {(deleteProgress || uploadProgress) && `${deleteProgress || uploadProgress} Gardez cette page ouverte.`}
      </p>

      {yearIssues.length > 0 && (
        <Card className="my-4 min-w-0 space-y-3 p-4">
          <h2 className="font-semibold" role="alert">Envois à vérifier pour {selectedYear} ({yearIssues.length})</h2>
          {yearIssues.some(issue => issue.reason === 'unconfirmed') && (
            <p>Pour les envois non confirmés, vérifiez la galerie avant de renvoyer une photo afin d’éviter un doublon.</p>
          )}
          <ul className="max-h-72 space-y-3 overflow-y-auto">
            {yearIssues.map((issue, index) => (
              <li key={index} className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p>{issue.file.name}</p>
                  <p className="text-sm">
                    {issue.reason === 'preparation' ? 'Préparation impossible' :
                      issue.reason === 'paused' ? 'Envoi suspendu' : 'Envoi non confirmé'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {issue.reason === 'unconfirmed' && (
                    <Button variant="outline" disabled={busy || isLoading || loadFailed}
                      aria-label={`Renvoyer ${issue.file.name}`} onClick={() => retry([issue])}>Renvoyer</Button>
                  )}
                  <Button variant="ghost" disabled={busy} aria-label={`Ignorer ${issue.file.name}`}
                    onClick={() => setIssues(current => current.filter(item => item !== issue))}>Ignorer</Button>
                </div>
              </li>
            ))}
          </ul>
          {retryable.length > 0 && (
            <Button className="h-auto max-w-full whitespace-normal" disabled={busy} onClick={() => retry(retryable)}>
              Réessayer les envois en échec ({retryable.length})
            </Button>
          )}
        </Card>
      )}

      {/* Photos grid */}
      {isLoading ? (
        <p className="text-muted-foreground">Chargement...</p>
      ) : loadFailed ? (
        <div role="alert" className="space-y-3">
          <p>Impossible de charger les photos.</p>
          <Button variant="outline" disabled={busy} onClick={() => void loadPhotos(selectedYear)}>Réessayer</Button>
        </div>
      ) : photos.length === 0 ? (
        <Card className="p-12 text-center">
          <p className="text-lg text-muted-foreground">
            Aucune photo pour l'année {selectedYear}
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {photos.map((photo) => {
            const isSelected = selectedPhotos.has(photo.key);
            return (
              <Card
                key={photo.key}
                className={`overflow-hidden group ${selectionMode ? 'cursor-pointer' : ''} ${
                  isSelected ? 'ring-2 ring-primary' : ''
                }`}
                onClick={() => {
                  if (selectionMode && !busy) {
                    togglePhotoSelection(photo.key);
                  }
                }}
              >
                <CardContent className="p-0 relative">
                  <div className="relative">
                    <img
                      src={photo.url}
                      alt={photo.key}
                      loading="lazy"
                      className="w-full aspect-square object-cover"
                    />
                    {/* Checkbox overlay in selection mode */}
                    {selectionMode && (
                      <div className="absolute top-2 right-2 bg-background rounded-md p-1 shadow-md">
                        <Checkbox aria-label={photo.key.split('/').pop()} disabled={busy} checked={isSelected} onCheckedChange={() => togglePhotoSelection(photo.key)} />
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-xs text-muted-foreground truncate mb-2">
                      {photo.key.split('/').pop()}
                    </p>
                    <p className="text-xs text-muted-foreground mb-3">
                      {formatFileSize(photo.size)}
                    </p>
                    {!selectionMode && (
                      <Button
                        variant="destructive"
                        size="sm"
                        className="w-full" disabled={busy}
                        aria-label={`Supprimer ${photo.key.split('/').pop()}`}
                        onClick={() => {
                          setSelectedPhoto(photo);
                          setDeleteDialogOpen(true);
                        }}
                      >
                        <Trash2 className="h-3 w-3 mr-2" />
                        Supprimer
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <AlertDialog open={!!pendingUpload} onOpenChange={(open) => { if (!open) setPendingUpload(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Réduire les grandes photos ?</AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              Les photos trop volumineuses seront réduites automatiquement pour pouvoir être envoyées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[48px] text-lg">Annuler</AlertDialogCancel>
            <AlertDialogAction className="min-h-[48px] text-lg" onClick={() => {
              if (!pendingUpload) return;
              const { files, year } = pendingUpload;
              setPendingUpload(null);
              void uploadPhotos(files, year);
            }}>
              Réduire et envoyer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation dialog (single photo) */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p className="mb-4">
                  Êtes-vous sûr de vouloir supprimer cette photo ? Cette action est irréversible.
                </p>
                {selectedPhoto && (
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={selectedPhoto.url}
                      alt="Aperçu"
                      className="max-w-xs max-h-[40vh] object-contain rounded-md border"
                    />
                    <p className="text-sm text-muted-foreground">
                      {selectedPhoto.key.split('/').pop()}
                    </p>
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Batch delete confirmation dialog */}
      <AlertDialog open={batchDeleteDialogOpen} onOpenChange={setBatchDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir supprimer <strong>{selectedPhotos.size}</strong> photo(s) ?
              Cette action est irréversible.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Supprimer {selectedPhotos.size} photo(s)
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
