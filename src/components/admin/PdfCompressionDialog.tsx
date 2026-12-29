import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

export function PdfCompressionDialog({ open, replacement, onCancel, onConfirm }: {
  replacement?: { label: string; filename: string; compress: boolean };
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const compress = replacement?.compress ?? true;
  const action = replacement ? (compress ? 'Réduire et remplacer' : 'Remplacer') : 'Réduire et envoyer';
  return (
    <AlertDialog open={open} onOpenChange={(value) => { if (!value) onCancel(); }}>
      <AlertDialogContent className="max-h-[95dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{replacement ? 'Remplacer le document ?' : 'Réduire le document ?'}</AlertDialogTitle>
          <AlertDialogDescription className="text-base [overflow-wrap:anywhere]">
            {replacement && (
              <span className="block">
                Le fichier <strong>{replacement.filename}</strong> remplacera le document en ligne « {replacement.label} ».
              </span>
            )}
            {compress && 'Ce document est trop volumineux pour être envoyé. Le site va essayer de le réduire.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-[48px] text-lg">Annuler</AlertDialogCancel>
          <AlertDialogAction className="min-h-[48px] text-lg" onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
