import type { ReactNode } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export function PdfCompressionDialog({ open, replacement, compress = true, children, disabled, onCancel, onConfirm }: {
  replacement?: { label: string; filename: string };
  compress?: boolean;
  children?: ReactNode;
  disabled?: boolean;
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const action = replacement ? (compress ? 'Réduire et remplacer' : 'Remplacer') : (compress ? 'Réduire et envoyer' : 'Publier');
  return (
    <AlertDialog open={open} onOpenChange={(value) => { if (!value) onCancel(); }}>
      <AlertDialogContent className="max-h-[95dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{replacement ? 'Remplacer le document ?' : compress ? 'Réduire le document ?' : 'Publier le document ?'}</AlertDialogTitle>
          <AlertDialogDescription className="text-base [overflow-wrap:anywhere]">
            {replacement && (
              <span className="block">
                Le fichier <strong>{replacement.filename}</strong> remplacera le document en ligne « {replacement.label} ».
              </span>
            )}
            {compress && 'Ce document est trop volumineux pour être envoyé. Le site va essayer de le réduire.'}
            {!compress && !replacement && 'L’annonce et le lien d’inscription restent visibles jusqu’à la fin du jour indiqué.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-[48px] text-lg">Annuler</AlertDialogCancel>
          <AlertDialogAction className="min-h-[48px] text-lg" disabled={disabled} onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
