import { formatPrice } from "@/config/association";
import { AssociationContext } from "@/contexts/AssociationContext";
import { REVUE_COVER_FILENAME } from '@/config/documents';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, BookOpen, Users, Loader2 } from "lucide-react";
import { useDocumentUrl } from "@/hooks/useDocumentUrl";
import { Suspense, lazy, useContext, useEffect, useMemo, useState } from "react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Skeleton } from "@/components/ui/skeleton";

const PdfCover = lazy(() =>
  import("@/components/PdfCover").then((module) => ({ default: module.PdfCover }))
);

const REVUE_COVER_BASE_URL = `/api/media/documents/${REVUE_COVER_FILENAME}`;

function extractVersionToken(url: string): string | null {
  const query = url.split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  const versionToken = params.get('v');
  return versionToken && versionToken.length > 0 ? versionToken : null;
}

const Revue = () => {
  const association = useContext(AssociationContext);
  // Get R2-aware URL for document
  const {
    url: extraitUrl,
    isLoading: isExtraitLoading,
    isAvailable: extraitAvailable,
    originalFilename,
  } = useDocumentUrl('extraitRevue');

  // Derive title from original filename or use fallback
  const revueTitle = originalFilename
    ? originalFilename.replace(/\.pdf$/i, '')
    : "Extrait de la Revue";
  const coverUrl = useMemo(() => {
    const versionToken = extractVersionToken(extraitUrl);
    if (!versionToken) return REVUE_COVER_BASE_URL;
    return `${REVUE_COVER_BASE_URL}?v=${encodeURIComponent(versionToken)}`;
  }, [extraitUrl]);
  const [shouldUsePdfFallback, setShouldUsePdfFallback] = useState(false);
  const [isCoverLoading, setIsCoverLoading] = useState(true);

  useEffect(() => {
    setShouldUsePdfFallback(false);
    setIsCoverLoading(true);
  }, [coverUrl]);

  const contributors = [
    "Fernand GREGH, de l'Académie Française",
    "Pierre BENOIT",
    "Charles Le QUINTREC",
    "Maurice FOMBEUR",
    "Marcel BEALU",
    "Pierre BEARN",
    "André SALMON",
    "Sylvain France",
    "Hervé",
    "Pierre SEGHERS",
    "Paul FORT",
    "BAZIN de l’Académie française",
    "Jean ROUSSELOT",
    "Paul GILSON",
    "Patrice DE LA TOUR DU PIN",
    "Luc BERIMON",
    "François DIDELOT",
    "Michel BUTOR",
    "Philéas LEBESQUE",
    "Philippe CHABANEX",
    "Yves TARLET",
    "Yanette DELETANG-TARDIF",
    "Armand LANOUX",
    "André ASSELIN",
    "Wilfrid LUCAS",
    "Jean BRETON",
    "R. de OBALDIA",
    "Pierre GROSCLAUDE",
    "Mireio DORYAN",
    "Hélène VESTIER",
    "Gaston BOURGEOIS",
    "Daniel ROPS de l’Académie Française",
    "M-Th POILLERA",
    "Georges DELAMARE",
    "Marc CHESNEAU",
    "Andrée BOURCOIS-MACE",
    "Pierre DEBOISDEFFRE",
    "René DORIN",
    "Pierre AUTIZE",
    "GUILLOT DEN SAI",
    "André BERRY",
    "Françoise DORIN",
    "Andrée RODENBACH",
    "Armand GOT",
    "Katia GRANOFF",
    "André MAUROIS de l’Académie Française",
    "Jules ROMAIN de l’Académie Française",
    "Daniel GELIN",
    "Paul GERALDY",
    "Paul GUTH",
    "J-P ROSNAY",
    "Renée DAUMIERE",
    "André BLANCHARD",
    "Michel de SAINT-PIERRE",
    "Marc ALYN",
    "Henri de LESCOET",
    "Léopold S. SENGHOR",
    "Roger DENUX",
    "Marcel FARGES",
    "Lamine DIAKATE",
    "Roland LECORDIER",
    "Pierre Marc ORLAN de l’Académie Goncourt",
    "Maurice TOESCA",
    "Bernard ANDRE",
    "Maurice d’HARTOIS",
    "Bogomir DALMA",
    "Jean DAWEL",
    "Jean GIONO",
    "Louis AMADE",
    "Georges RIGUET",
    "René VIOLAINES",
    "Pierre LYAUTE",
    "J-L BECHU",
    "Maurice GAUCHEZ",
    "Tristan MAYA",
    "Noël H. VILLARD",
    "Georges GUERIN",
    "MARJAN",
    "André HENRY",
    "Maurice CARËME",
    "Roger FERDINAND",
    "Alain DEBROISE",
    "Géo LIBRECHT",
    "Jean CASSOU",
    "Claude VAILLANT",
    "Odette CASADESUS",
    "Roger BERNIER",
    "Maurice COURANT",
    "Jacques LAPAGE",
    "Marcel PAGNOL de l’Académie française",
    "Ch. BORY",
    "René HERVAL",
    "Louis-Thomas JURDAN",
    "Anthony LHERITIER",
    "Maurice GENEVOIX, Secrétaire perpétuel de l’Académie Française",
    "René FAUCHOIS",
    "Jacqueline DELPY",
    "Jean L’Anselme",
    "Louis ARAGON",
    "Henry MEILLANT",
    "Jean-Michel RENAITOUR",
    "Marie NOEL",
    "Laure Maupas",
    "Jean SALVAYRE",
    "M-A ASTURIAS",
    "Claude LUEZIOR",
    "Henry BORDEAUX de l’Académie Française",
    "Jean ROSTAND de l’Académie Française",
    "Jean-Claude GEORGE",
    "Tristan KLINGSOR",
    "Jean GUIREC",
    "Patrick POIVRE D’ARVOR"
  ].sort();

  return (
    <>
    <PageBreadcrumb currentPage="Notre Revue" />
    <div className="min-h-screen py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Page Header */}
        <header className="text-center mb-12">
          <h1 className="font-serif-title text-4xl md:text-5xl font-bold text-primary mb-4">
            Notre Revue
          </h1>
          <div className="w-24 h-1 bg-accent mx-auto mb-6"></div>
        </header>

        {/* Current Issue */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-12">
          {/* Magazine Cover */}
          <Card className="overflow-hidden">
            <CardContent className="p-4">
              {isExtraitLoading ? (
                <div className="relative">
                  <Skeleton className="w-full aspect-[3/4] rounded-lg shadow-xl" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <p className="flex items-center gap-2 rounded-md bg-background/85 px-3 py-2 text-sm text-foreground shadow-sm backdrop-blur-sm">
                      <Loader2 className="h-4 w-4 animate-spin text-accent" />
                      Chargement de l'extrait...
                    </p>
                  </div>
                </div>
              ) : extraitAvailable ? (
                shouldUsePdfFallback ? (
                  <Suspense fallback={<Skeleton className="w-full aspect-[3/4] rounded-lg shadow-xl" />}>
                    <PdfCover
                      url={extraitUrl}
                      alt={revueTitle}
                      className="w-full"
                    />
                  </Suspense>
                ) : (
                  <div className="relative aspect-[3/4]">
                    <img
                      src={coverUrl}
                      alt={revueTitle}
                      loading="eager"
                      decoding="async"
                      className={`w-full h-full object-cover rounded-lg shadow-xl transition-opacity duration-200 ${
                        isCoverLoading ? 'opacity-0' : 'opacity-100'
                      }`}
                      onLoad={() => setIsCoverLoading(false)}
                      onError={() => {
                        setIsCoverLoading(false);
                        setShouldUsePdfFallback(true);
                      }}
                    />
                    {isCoverLoading && (
                      <div className="absolute inset-0">
                        <Skeleton className="w-full h-full rounded-lg shadow-xl" />
                      </div>
                    )}
                  </div>
                )
              ) : (
                <div className="aspect-[3/4] bg-gradient-to-br from-primary via-secondary to-accent relative flex items-center justify-center rounded-lg shadow-xl">
                  <div className="text-center text-primary-foreground p-8">
                    <h3 className="font-serif-title text-3xl font-bold mb-4">
                      SPAF REVUE
                    </h3>
                    <p className="font-sans text-lg mb-2">Bientôt disponible</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Magazine Details */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center space-x-2 mb-2">
                  <BookOpen className="h-5 w-5 text-accent" />
                  <Badge variant="secondary">Numéro actuel</Badge>
                </div>
                <CardTitle className="font-serif-title text-2xl text-primary">
                  {revueTitle}
                </CardTitle>
                <CardDescription className="font-sans">
                  Revue internationale de culture française
                </CardDescription>
              </CardHeader>
              <CardContent className="font-sans space-y-4">
                <div className="flex space-x-3">
                  <Button
                    variant="default"
                    className="flex items-center space-x-2"
                    disabled={!extraitAvailable || isExtraitLoading}
                    onClick={() => {
                      if (extraitAvailable) {
                        window.open(extraitUrl, '_blank');
                      }
                    }}
                  >
                    <Download className="h-4 w-4" />
                    <span>
                      {isExtraitLoading
                        ? "Chargement..."
                        : extraitAvailable
                        ? "Télécharger l'extrait"
                        : "Bientôt disponible"}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Subscription Info */}
            <Card className="bg-muted/30">
              <CardHeader>
                <CardTitle className="font-serif-title text-xl text-primary">
                  S'abonner à la revue
                </CardTitle>
              </CardHeader>
              <CardContent className="font-sans space-y-3">
                <p className="text-foreground">
                  Recevez trois fois par an votre revue directement chez vous.
                </p>
                <div className="space-y-2">
                  <p className="text-sm">
                    <strong>Abonnement annuel :</strong> {formatPrice(association.subscription)}€ (3 revues)
                  </p>
                  <p className="text-sm">
                    <strong>Abonnement et adhésion :</strong> {formatPrice(association.combined)}€ (3 revues)
                  </p>
                  <p className="text-sm">
                    <strong> Le numéro <span className="text-muted-foreground">( + {formatPrice(association.postage)}€ frais d'envoi )</span> :</strong> {formatPrice(association.issue)}€
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* History & Mission */}
        <Card className="mb-12 bg-gradient-to-r from-primary/5 to-accent/5 border-primary/20">
          <CardHeader>
            <CardTitle className="font-serif-title text-2xl text-primary">
              Notre Histoire
            </CardTitle>
          </CardHeader>
          <CardContent className="font-sans text-foreground space-y-4">
            <p className="leading-relaxed">
              Notre revue Art et Poésie a vu le jour en 1958 avec la création de l'association.
              Le président en est le directeur littéraire de par nos statuts et la responsabilité qu'incombe
              sa rédaction, son financement et sa diffusion.
            </p>
            <p className="leading-relaxed">
              Un rédacteur-en-chef est en fonction ainsi qu'un comité de rédaction.
              La revue permet aux membres, poètes et artistes de faire connaître leurs œuvres gracieusement.
            </p>
            <p className="leading-relaxed">
              Pour contribuer au financement de la revue, tout membre peut faire paraître sa photo en couleurs,
              un poème ou une œuvre aux tarifs suivants : {publicationPrice(association.fullPage)} la page, {publicationPrice(association.halfPage)} la ½ page,
              {publicationPrice(association.quarterPage)} le ¼ de page. La recension ou l'annonce de parution d'un ouvrage est fixée à {publicationPrice(association.review)}.
            </p>
          </CardContent>
        </Card>

        {/* Notable Contributors */}
        <Card>
          <CardHeader>
            <div className="flex items-center space-x-2 mb-2">
              <Users className="h-5 w-5 text-accent" />
              <Badge variant="outline" className="border-accent text-accent">
                Contributeurs
              </Badge>
            </div>
            <CardTitle className="font-serif-title text-2xl text-primary">
              Nos Contributeurs
            </CardTitle>
            <CardDescription className="font-sans">
              Quelques-unes des plumes qui ont enrichi nos pages au fil des années
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 text-sm">
              {contributors.map((name, index) => (
                <div key={index} className="font-sans text-foreground py-1">
                  {name}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
    </>
  );
};

export default Revue;

function publicationPrice(price: number) {
  const words: Record<number, string> = { 10: 'dix', 15: 'quinze', 20: 'vingt' };
  return words[price] ? words[price] + ' euros' : formatPrice(price) + ' €';
}
