/**
 * Admin Documents Page
 *
 * Document management: list all 8 documents from config, show status badges,
 * upload/delete with confirmation dialogs and toast feedback.
 * File sizes in French format (1,2 Mo), large touch targets for elderly user.
 */

import { useEffect, useState, useRef } from 'react';
import { Upload, Trash2, FileText, Eye } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
import { DOCUMENTS } from '@/config/documents';
import { CONGRESS_LOCATION_MAX, isCongressUpcoming, parseCongress, type Congress } from '@/config/congress';
import { apiListDocuments, apiUploadDocument, apiDeleteDocument, apiUpdateCongress, DocumentFile } from '@/lib/admin-api';
import { generateRevueCoverFromPdf } from '@/lib/revueCoverGenerator';
import { compressPdf, PDF_UPLOAD_LIMIT_BYTES } from '@/lib/pdf-compression';
import { PdfCompressionDialog } from '@/components/admin/PdfCompressionDialog';

type DocumentStatus = {
  key: string;
  label: string;
  available: boolean;
  filename: string; // e.g., bulletin_adhesion.pdf
  size?: number;
  lastModified?: string;
  originalFilename?: string;
  congress?: Congress | null;
  etag?: string;
};

const REVUE_DOCUMENT_KEY = 'extraitRevue';
const CONGRESS_DOCUMENT_KEY = 'inscriptionCongres';
const emptyCongress = { date: '', location: '' };

function DocumentStatusBadge({ doc }: { doc: DocumentStatus }) {
  let hiddenReason = '';
  if (!doc.available) hiddenReason = 'Non disponible';
  else if (doc.key === CONGRESS_DOCUMENT_KEY) {
    if (!doc.congress) hiddenReason = 'À compléter';
    else if (!isCongressUpcoming(doc.congress)) hiddenReason = 'Congrès passé';
  }
  return (
    <Badge variant={hiddenReason ? 'secondary' : 'default'} className="text-sm">
      {hiddenReason || 'En ligne'}
    </Badge>
  );
}

export default function AdminDocuments() {
  const [documents, setDocuments] = useState<DocumentStatus[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<DocumentStatus | null>(null);
  const [pendingUpload, setPendingUpload] = useState<{ doc: DocumentStatus; file: File } | null>(null);
  const [editingCongress, setEditingCongress] = useState<DocumentStatus | null>(null);
  const [draft, setDraft] = useState<Congress>(emptyCongress);
  const congress = parseCongress(draft);
  const uploadController = useRef<AbortController | null>(null);
  const fileInputRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});

  const loadDocuments = async () => {
    setIsLoading(true);
    const response = await apiListDocuments();
    setIsLoading(false);

    if (!response.ok || !Array.isArray(response.data)) {
      setDocuments([]);
      toast({
        title: 'Erreur',
        description: response.error || 'Impossible de charger les documents',
        variant: 'destructive',
      });
      return;
    }

    // Map config documents to R2 files
    const r2Files = response.data;
    const statusList: DocumentStatus[] = Object.entries(DOCUMENTS).map(([key, doc]) => {
      // Extract filename from path (e.g., /documents/bulletin_adhesion_2026.pdf -> bulletin_adhesion_2026.pdf)
      const filename = doc.path.split('/').pop() || '';
      const r2Key = `documents/${filename}`;
      const r2File = r2Files.find((f: DocumentFile) => f.key === r2Key);

      return {
        key,
        label: doc.label,
        filename, // Store filename for upload/delete
        available: !!r2File,
        size: r2File?.size,
        lastModified: r2File?.lastModified,
        originalFilename: r2File?.originalFilename || undefined,
        congress: r2File?.congress,
        etag: r2File?.etag,
      };
    });

    setDocuments(statusList);
    return statusList;
  };

  useEffect(() => {
    loadDocuments();
    return () => uploadController.current?.abort();
  }, []);

  const handleUpload = async (doc: DocumentStatus, file: File) => {
    if (uploadController.current || pendingUpload) return;
    if (!file.type.includes('pdf')) {
      toast({
        title: 'Erreur',
        description: 'Seuls les fichiers PDF sont acceptés',
        variant: 'destructive',
      });
      return;
    }

    // A different tab may have published a file since this list was opened.
    let target = doc;
    if (!doc.available) {
      const controller = new AbortController();
      uploadController.current = controller;
      const current = await loadDocuments();
      uploadController.current = null;
      const refreshed = current?.find(item => item.key === doc.key);
      if (!refreshed || controller.signal.aborted) return;
      target = refreshed;
    }

    if (target.key === CONGRESS_DOCUMENT_KEY || target.available || file.size > PDF_UPLOAD_LIMIT_BYTES) {
      if (target.key === CONGRESS_DOCUMENT_KEY) {
        setDraft(target.congress && isCongressUpcoming(target.congress) ? target.congress : emptyCongress);
      }
      setPendingUpload({ doc: target, file });
      return;
    }

    await uploadDocument(doc.key, doc.filename, file);
  };

  const uploadDocument = async (key: string, filename: string, file: File) => {
    if (key === CONGRESS_DOCUMENT_KEY && !congress) return;
    const controller = new AbortController();
    uploadController.current = controller;
    setUploadingKey(key);

    try {
      const prepared = await compressPdf(file, controller.signal);
      let generatedCoverFile: File | undefined;
      if (key === REVUE_DOCUMENT_KEY) {
        try {
          generatedCoverFile = await generateRevueCoverFromPdf(prepared, controller.signal);
        } catch {
          if (controller.signal.aborted) return;
          toast({
            title: 'Aperçu non généré',
            description: "Le PDF sera téléversé, mais l'image de couverture n'a pas pu être créée automatiquement.",
          });
        }
      }

      if (controller.signal.aborted) return;
      const response = await apiUploadDocument(prepared, filename, {
        coverFile: generatedCoverFile,
        ...(key === CONGRESS_DOCUMENT_KEY && congress ? { congress } : {}),
      });
      if (response.ok) {
        toast({ title: 'Succès', description: 'Document téléversé avec succès' });
        void loadDocuments();
      } else {
        toast({ title: 'Erreur', description: response.error || 'Échec du téléversement', variant: 'destructive' });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        toast({ title: 'Erreur', description: error instanceof Error ? error.message : 'Impossible de préparer le document', variant: 'destructive' });
      }
    } finally {
      uploadController.current = null;
      setUploadingKey(null);
    }
  };

  const saveCongress = async () => {
    if (!editingCongress?.etag || !congress) return;
    setIsLoading(true);
    setEditingCongress(null);
    const response = await apiUpdateCongress(congress, editingCongress.etag);
    if (response.ok) {
      toast({ title: 'Date et lieu du congrès enregistrés' });
    } else {
      toast({ title: 'Erreur', description: response.error || 'Impossible de modifier le congrès', variant: 'destructive' });
    }
    await loadDocuments();
  };

  const handleDelete = async () => {
    if (!selectedDoc) return;

    const response = await apiDeleteDocument(selectedDoc.filename);
    setDeleteDialogOpen(false);
    setSelectedDoc(null);

    if (response.ok) {
      toast({
        title: 'Succès',
        description: 'Document supprimé avec succès',
      });
      loadDocuments();
    } else {
      toast({
        title: 'Erreur',
        description: response.error || 'Échec de la suppression',
        variant: 'destructive',
      });
    }
  };

  const formatFileSize = (bytes: number): string => {
    const mb = bytes / (1024 * 1024);
    return `${mb.toFixed(1).replace('.', ',')} Mo`;
  };

  if (isLoading) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <h1 className="text-4xl font-serif-title font-bold text-primary mb-6">
          Gestion des documents
        </h1>
        <p className="text-muted-foreground">Chargement...</p>
      </div>
    );
  }

  const congressFields = (
    <div className="space-y-4">
      <label className="block">
        Date du congrès
        <Input type="date" required className="mt-1 min-h-[44px]" value={draft.date}
          onChange={event => setDraft({ ...draft, date: event.target.value })} />
      </label>
      <label className="block">
        Lieu du congrès
        <Input required maxLength={CONGRESS_LOCATION_MAX} className="mt-1 min-h-[44px]" value={draft.location}
          onChange={event => setDraft({ ...draft, location: event.target.value })} />
      </label>
      {congress && !isCongressUpcoming(congress) && (
        <p role="alert" className="text-destructive">Cette date est passée. L’annonce et le lien d’inscription ne seront pas affichés sur le site.</p>
      )}
      {draft.date && draft.location && !congress && (
        <p role="alert" className="text-destructive">Vérifiez la date et le lieu du congrès. Évitez les caractères spéciaux comme « &lt; » ou « &gt; ».</p>
      )}
    </div>
  );
  const uploadingCongress = pendingUpload?.doc.key === CONGRESS_DOCUMENT_KEY;

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-4xl font-serif-title font-bold text-primary mb-2">
          Gestion des documents
        </h1>
        <p className="text-lg text-muted-foreground">
          Téléversez et supprimez les documents PDF du site
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {documents.map((doc) => (
          <Card key={doc.key}>
            <CardHeader>
              <div className="flex items-start justify-between mb-2">
                <FileText className="h-5 w-5 text-muted-foreground" />
                <DocumentStatusBadge doc={doc} />
              </div>
              <CardTitle className="text-xl font-serif-title">
                {doc.label}
              </CardTitle>
              {doc.available && (
                <div className="space-y-1">
                  {doc.size && (
                    <CardDescription className="text-sm">
                      Taille : {formatFileSize(doc.size)}
                    </CardDescription>
                  )}
                  {doc.originalFilename && (
                    <CardDescription className="text-sm font-medium">
                      Fichier : {doc.originalFilename}
                    </CardDescription>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              {doc.key === CONGRESS_DOCUMENT_KEY && doc.available && (
                <>
                  {doc.congress && (
                    <p className="[overflow-wrap:anywhere]">
                      {new Date(doc.congress.date).toLocaleDateString('fr-FR', { dateStyle: 'long', timeZone: 'UTC' })}
                      {' à '}{doc.congress.location}
                    </p>
                  )}
                  <Button variant="outline" className="w-full min-h-[44px]"
                    disabled={uploadingKey !== null || !doc.etag}
                    onClick={() => {
                      setDraft(doc.congress ?? emptyCongress);
                      setEditingCongress(doc);
                    }}>
                    {doc.congress ? 'Modifier' : 'Ajouter'} la date et le lieu
                  </Button>
                </>
              )}
              {/* Upload button */}
              <input
                type="file"
                accept=".pdf"
                aria-label={`Document : ${doc.label}`}
                disabled={uploadingKey !== null || !!pendingUpload}
                ref={(el) => { fileInputRefs.current[doc.key] = el; }}
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleUpload(doc, file);
                  }
                  // Reset input
                  e.target.value = '';
                }}
              />
              <Button
                variant="outline"
                className="w-full min-h-[44px]"
                disabled={uploadingKey !== null || !!pendingUpload}
                onClick={() => fileInputRefs.current[doc.key]?.click()}
              >
                <Upload className="h-4 w-4 mr-2" />
                {uploadingKey === doc.key ? 'Téléversement...' : doc.available ? 'Remplacer' : 'Téléverser'}
              </Button>

              {/* View and Delete buttons (only if document exists) */}
              {doc.available && (
                <>
                  <Button
                    variant="secondary"
                    className="w-full min-h-[44px]"
                    onClick={() => window.open(`/api/media/documents/${doc.filename}`, '_blank')}
                  >
                    <Eye className="h-4 w-4 mr-2" />
                    Voir
                  </Button>
                  <Button
                    variant="destructive"
                    className="w-full min-h-[44px]"
                    onClick={() => {
                      setSelectedDoc(doc);
                      setDeleteDialogOpen(true);
                    }}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Supprimer
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {pendingUpload && (
        <PdfCompressionDialog
          open
          compress={pendingUpload.file.size > PDF_UPLOAD_LIMIT_BYTES}
          disabled={uploadingCongress && !congress}
          replacement={pendingUpload.doc.available ? {
            label: pendingUpload.doc.label,
            filename: pendingUpload.file.name,
          } : undefined}
          onCancel={() => setPendingUpload(null)}
          onConfirm={() => {
            const { doc, file } = pendingUpload;
            setPendingUpload(null);
            void uploadDocument(doc.key, doc.filename, file);
          }}
        >
          {uploadingCongress && congressFields}
        </PdfCompressionDialog>
      )}

      <AlertDialog open={!!editingCongress} onOpenChange={open => { if (!open) setEditingCongress(null); }}>
        <AlertDialogContent className="max-h-[95dvh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Date et lieu du congrès</AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              L’annonce reste visible jusqu’à la fin du jour indiqué. Le PDF restera inchangé.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {congressFields}
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction disabled={!congress} onClick={saveCongress}>Enregistrer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirmation dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la suppression</AlertDialogTitle>
            <AlertDialogDescription>
              Êtes-vous sûr de vouloir supprimer <strong>{selectedDoc?.label}</strong> ?
              Cette action est irréversible.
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
    </div>
  );
}
