import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { parseAssociation, type Association } from '@/config/association';
import { apiGetAssociation, apiSaveAssociation } from '@/lib/admin-api';

const groups: [string, Partial<Record<keyof Association, string>>][] = [
  ['Coordonnées du président', {
    firstName: 'Prénom', lastName: 'Nom', email: 'Adresse e-mail publique',
    address: 'Adresse postale', postalCode: 'Code postal', city: 'Ville',
  }],
  ['L’association', { members: 'Nombre de membres (affiché avec un +)', regions: 'Nombre de régions' }],
  ['Adhésion et revue', {
    membership: 'Adhésion', subscription: 'Abonnement annuel', combined: 'Abonnement et adhésion',
    benefactor: 'Membre bienfaiteur', couple: 'Couple', issue: 'Prix du numéro', postage: 'Frais d’envoi',
  }],
  ['Publication dans la revue', {
    fullPage: 'Page entière', halfPage: 'Demi-page', quarterPage: 'Quart de page', review: 'Recension ou annonce',
  }],
];

export default function AdminAssociation() {
  const [settings, setSettings] = useState<Association | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    apiGetAssociation().then(response => {
      if (!active) return;
      const data = parseAssociation(response.data);
      if (data) setSettings(data);
      else setError('Impossible de charger les informations.');
    });
    return () => { active = false; };
  }, [attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || saving) return;
    const values = new FormData(event.currentTarget);
    const data = parseAssociation(Object.fromEntries(Object.entries(settings).map(([key, value]) => {
      const field = values.get(key);
      return [key, typeof value === 'number' && field ? Number(field) : field];
    })));
    setSaved(false);
    if (!data) return setError('Vérifiez les champs, notamment l’adresse e-mail et le code postal.');
    setSaving(true);
    setError('');
    const result = await apiSaveAssociation(data);
    setSaving(false);
    if (result.ok && parseAssociation(result.data)) setSaved(true);
    else setError('Enregistrement impossible. Vos modifications sont conservées dans ce formulaire. Réessayez.');
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-4xl font-serif-title font-bold text-primary">Informations générales</h1>
      {!settings ? error ? (
        <div>
          <p role="alert">{error}</p>
          <Button onClick={() => { setError(''); setAttempt(attempt + 1); }}>Réessayer</Button>
        </div>
      ) : <p role="status">Chargement…</p> : (
        <form onSubmit={save} onChange={() => { setSaved(false); setError(''); }} className="space-y-6">
          <fieldset disabled={saving} className="space-y-6">
            {groups.map(([title, fields]) => (
              <Card key={title}>
                <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
                <CardContent className="grid gap-4 sm:grid-cols-2">
                  {(Object.keys(fields) as (keyof Association)[]).map(key => {
                    const numeric = typeof settings[key] === 'number';
                    const price = numeric && key !== 'members' && key !== 'regions';
                    return (
                      <div key={key}>
                        <label htmlFor={key} className="text-lg">{fields[key]}{price && ' (€)'}</label>
                        <Input id={key} name={key} required defaultValue={settings[key]} className="min-h-[44px] mt-1"
                          type={numeric ? 'number' : key === 'email' ? 'email' : 'text'}
                          {...(numeric ? { min: key === 'postage' ? 0 : price ? 0.01 : 1, step: price ? 0.01 : 1, max: 999999 }
                            : { maxLength: 160, pattern: key === 'postalCode' ? '[0-9]{5}' : undefined })} />
                        {key === 'email' && <p className="text-sm text-muted-foreground mt-1">Le destinataire du formulaire de contact reste inchangé.</p>}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ))}
          </fieldset>
          {error && <p role="alert" className="text-destructive">{error}</p>}
          {saved && <p role="status">Informations enregistrées. La mise à jour du site peut prendre quelques instants.</p>}
          <Button type="submit" size="lg" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</Button>
        </form>
      )}
    </div>
  );
}
