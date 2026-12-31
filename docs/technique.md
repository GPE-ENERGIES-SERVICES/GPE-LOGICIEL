# Documentation technique

## Architecture

Une application web, un serveur applicatif, une base PostgreSQL, un dossier de stockage des
fichiers et, plus tard, un appel à un service d'IA externe (préparé, désactivé : aucun
fournisseur n'est intégré ni configuré, aucun document n'est envoyé à une IA). Pas de
microservices ni de file de messages :
les traitements longs (collecte, lecture des documents, analyse) tournent en tâche de fond
dans le backend, avec un état visible dans l'interface.

```text
Navigateur ──> frontend (Next.js) ──/api──> backend (Spring Boot) ──> PostgreSQL
                                              │
                                              ├──> API open data du BOAMP
                                              ├──> stockage des fichiers (/data/storage)
                                              └──> fournisseur d'IA (ExtractionClient)
```

| Package du backend | Rôle |
|--------------------|------|
| `collect`  | Collecte planifiée par source (connecteurs, BOAMP aujourd'hui), avis bruts, journal, normalisation |
| `tender`   | Appels d'offres, lots, historique des avis, suivi, clôture automatique |
| `filter`   | Critères de l'entreprise, filtrage par règles et raison enregistrée |
| `document` | Dépôt du DCE, décompression sécurisée, classement, texte page par page |
| `analysis` | Grille d'extraction, appel à l'IA, vérification des citations, synthèse, validation |
| `user`     | Comptes, rôles (utilisateur, administrateur), session |

Chaîne de traçabilité : information extraite → extrait cité → page → document → dossier →
appel d'offres. Une analyse n'écrase jamais la précédente ; les décisions des utilisateurs
conservent la valeur de l'IA et leur auteur.

### Déroulement d'une analyse

Le même chemin pour tout dossier, quelle que soit son origine (dépôt manuel, récupération
automatique) : seule compte la pièce, son empreinte et son texte. L'origine reste dans
`dossier.origin` sans changer l'analyse.

1. La lecture d'un dossier se termine (`DocumentProcessor`) et publie `DossierReadEvent`. Le
   texte est extrait ici et nulle part ailleurs : l'IA ne lit jamais les fichiers.
2. Si l'analyse est autorisée (`AnalysisGate`, voir « Analyse par IA ») et que l'appel d'offres
   est retenu par le filtre (RM8), ou sur demande d'un utilisateur, `AnalysisService` choisit
   les pièces : RC, avis, acte d'engagement, CCAP, CCTP puis autres pièces, dans la limite de
   `analysis.max-characters` et de `analysis.max-documents-per-tender`. Une pièce qui ne tient
   pas est laissée de côté entière (jamais coupée) et signalée « non analysée ».
3. L'empreinte des pièces (SHA-256 et type), du fournisseur, du modèle et de la version de la
   grille et des instructions est calculée. Si une analyse terminée a la même empreinte, elle
   est réutilisée (règle RM9) ; le bouton « Relancer l'analyse » force une nouvelle analyse. Une
   nouvelle version d'un document, de la grille ou des instructions donne une autre empreinte.
4. L'analyse est mise en file (`PENDING`) ; la requête HTTP rend la main aussitôt.
   `AnalysisWorker` la prend sur ses propres threads, redemande `AnalysisGate`, puis
   `ExtractionPrompt` construit les instructions (à partir de `ExtractionGrid`), le schéma JSON
   attendu et le texte des pages, chaque page portant l'identifiant du document et son numéro.
5. `AnswerReader` lit la réponse JSON sans lui faire confiance : clés inconnues ignorées,
   sources hors des documents envoyés supprimées, champs sans réponse gardés « à vérifier ».
6. `AnswerChecker` et `CitationVerifier` retrouvent chaque extrait dans la page citée (ou
   la suivante, ou ailleurs dans le document, auquel cas la page est corrigée) et vérifient
   que les dates et montants figurent dans l'extrait. Seules ces informations passent
   « vérifiée ». Une date limite différente de celle de l'avis passe « contradictoire » (RM11).
7. Les informations, les tokens consommés et le statut sont enregistrés. Un échec est
   enregistré avec son message et visible dans la fiche et dans le journal des analyses.

## Installation

Prérequis : Docker et Docker Compose sur le serveur.

```bash
git clone <dépôt> gpe-logiciel && cd gpe-logiciel
cp .env.example .env      # puis renseigner les valeurs (voir ci-dessous)
docker compose up -d --build
```

L'interface écoute sur le port `APP_PORT`. La servir derrière un reverse proxy HTTPS
(nginx, Caddy, Traefik) limité au réseau de l'entreprise si possible, et passer
`SESSION_COOKIE_SECURE=true`. Le backend n'est pas exposé et la base n'écoute que sur la
machine locale.

Mise à jour :

```bash
git pull
docker compose up -d --build
```

Les migrations de la base (Flyway, `backend/src/main/resources/db/migration`) s'appliquent au
démarrage du backend.

## Configuration

Toutes les valeurs sont lues dans `.env`, jamais commité.

| Variable | Rôle |
|----------|------|
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Base de données |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` | Premier administrateur, créé si aucun compte n'existe |
| `SESSION_COOKIE_SECURE` | `true` derrière HTTPS |
| `APP_PORT` | Port de l'interface |
| `APP_BIND` | Qui peut l'ouvrir : `127.0.0.1` (cette machine, par défaut) ou `0.0.0.0` (le réseau, derrière HTTPS seulement) |
| `ANALYSIS_ENABLED`, `ANALYSIS_PROVIDER`, `ANALYSIS_EXTERNAL_TRANSMISSION` | Analyse par IA : `false`, `none`, `false` par défaut, rien n'est envoyé (voir « Analyse par IA ») |
| `ANALYSIS_API_KEY` | Clé du fournisseur d'IA, lue par son seul client ; vide (aucun fournisseur intégré) |
| `ANALYSIS_MONTHLY_BUDGET` | Plafond mensuel en dollars (vide = aucun) |
| `ANALYSIS_INPUT_PRICE`, `ANALYSIS_OUTPUT_PRICE` | Prix public du modèle en dollars par million de tokens, pour afficher le coût des analyses (0 = non affiché) |
| `BACKUP_DIR`, `BACKUP_TIME`, `BACKUP_KEEP_DAYS` | Sauvegarde quotidienne |

Autres réglages dans `backend/src/main/resources/application.properties` : horaires de
collecte (`collect.cron`), sources mises de côté (`collect.disabled-sources`), limites de taille des dépôts (`documents.*`), taille maximale du
texte envoyé à l'IA (`analysis.max-characters`).

Les critères de filtrage se règlent dans l'interface (Paramètres, administrateur).

## Analyse par IA : socle préparé, désactivé

**État actuel : aucun fournisseur d'IA n'est intégré à l'application ni configuré. Aucun
document n'est envoyé à une IA, aucune dépense n'est possible.** L'interface l'indique
(« préparée mais désactivée ») et les documents restent consultables normalement. Tout le reste
de la chaîne (extraction, file, contrôles, fiche, validation) est prêt et testé avec un
fournisseur simulé.

### Composants (`backend/.../analysis`)

| Classe | Rôle |
|--------|------|
| `ExtractionClient` | Contrat d'un fournisseur : `provider()`, `model()`, `complete(ExtractionRequest)`. Seul endroit où un SDK ou une API de fournisseur peut apparaître |
| `ExtractionRequest` | Ce qui est envoyé : type d'analyse, version, instructions, texte page par page, schéma JSON attendu, longueur maximale de la réponse, température 0, délai maximal |
| `ProviderException`, `FailureKind` | Erreurs typées : `NOT_CONFIGURED`, `AUTHENTICATION`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `BUDGET_REACHED`, `TIMEOUT`, `TEMPORARY`, `INVALID_RESPONSE`, `UNUSABLE_DOCUMENT`, `REFUSED`, `CONTEXT_TOO_LARGE`, `INTERRUPTED`, `UNEXPECTED` ; seules `RATE_LIMITED`, `TIMEOUT` et `TEMPORARY` sont retentées |
| `AnalysisGate` | Seul point qui décide qu'un document peut partir, à la demande et juste avant chaque appel |
| `AnalysisService` | Choix des pièces, empreinte, mise en file, annulation ; aucun appel |
| `AnalysisWorker` | File persistante : prise d'une analyse, appel, lecture, vérification, enregistrement, reprises |
| `ExtractionPrompt`, `ExtractionGrid` | Instructions et grille versionnées (`grid-6/prompt-6`), schéma JSON de la réponse (grille et aide à la décision), bloc `<entreprise>` tiré des critères de veille |
| `PdfHighlighter` (`document`) | Copie du PDF où la citation est surlignée (`/api/documents/{id}/pdf?page=&quote=`) ; le fichier stocké ne change pas |
| `AnswerReader`, `AnswerChecker`, `CitationVerifier` | Lecture stricte de la réponse et vérification des citations, sans IA |
| `Decision`, `DecisionReader` | Aide à la décision lue dans la même réponse : verdict, arguments, obstacles, vérifications, limites. Chaque extrait est recherché dans le document ; un extrait non retrouvé est écarté et un obstacle sans extrait retrouvé, ou déduit, n'est jamais « confirmé ». Stockée en JSON (colonne `analysis.decision`, V26) ; nulle pour les analyses antérieures, jamais recalculée à l'affichage |
| `SpreadsheetExtractor`, `SpreadsheetText` (document) | Lecture des tableurs XLS/XLSX (Apache POI), ODS (StAX, sans DTD ni entité externe) et CSV (séparateur et encodage détectés) : cellule par cellule, avec coordonnées, type, formule et valeur enregistrée (jamais recalculée, « valeur non enregistrée » sinon). Limites : 20 Mo, 200 Mo décompressés, 50 feuilles, 20 000 lignes, 200 colonnes, 300 000 cellules ; au-delà la feuille est coupée et le signale. Pages de méthode `SHEET` : une ligne par rangée (« L12 | B12 "…" | F12 1860 [formule D12*E12] ») |
| `DocumentTriage`, `AiChoice` (document) | Décide pour chaque document de chaque DCE s'il part à l'IA et pourquoi, par des règles générales : un fichier identique (même empreinte) une seule fois ; le choix d'un utilisateur prime (`PUT /api/documents/{id}/ai-choice`, colonne `document.ai_choice`, V29) ; DPGF, BPU et DQE vers l'analyse financière ; plans et dessins jamais (type PLAN, mots du nom : détail, coupe, façade, carnet, calepinage…, ou moins de 300 caractères par page) ; pièces essentielles d'abord (RC, avis, AE, CCAP, CCTP), puis documents utiles d'après leur nom (diagnostic, rapport, étude, PGC, planning…) ; documentation générique et pages lues seulement par OCR s'il reste de la place. La sélection remplit ensuite le volume de texte permis (`analysis.max-characters`, qui fait le coût). Les mêmes règles décident quelles pages scannées valent une lecture par OCR. Un document scanné ajouté à la main est relu par OCR sans lancer d'analyse |
| `OcrEngine`, `OcrProperties` (document) | Pages sans texte lues par Tesseract (Apache 2.0, langue `fra`), installé dans l'image du backend et appelé en ligne de commande comme LibreOffice : la page est rendue en image par PDFBox (300 dpi), Tesseract rend chaque mot avec sa position et sa confiance (sortie TSV), les traits verticaux des tableaux lus comme « | » sont retirés. Pages stockées avec la méthode `OCR` et leurs mots (colonne `document_page.words`, V28) ; état du document « N page(s) lue(s) par OCR, confiance moyenne X % : texte à vérifier ». Jamais sur les plans (type PLAN, pages plus grandes qu'un A3) ; 40 pages au plus par document ; sans Tesseract, les pages restent non lues comme avant. Rien n'est envoyé à l'extérieur |
| `PdfTableExtractor`, `PdfTable`, `PdfTableText` (document) | Tableaux des PDF numériques reconstruits avec PDFBox à partir de la position des mots : lignes regroupées par hauteur, en-tête sur une ou plusieurs lignes, bords des colonnes placés dans l'espace vide entre les valeurs, chaque mot dans sa colonne ; ambiguïté signalée (valeur à cheval sur deux colonnes, deux valeurs dans une colonne de valeurs, valeur mal alignée) au lieu d'être devinée ; tableau suivi sur les pages suivantes avec ou sans en-tête répété. Les pages lues par OCR donnent leurs mots stockés : un tableau qui en contient n'est jamais « fiable » (avertissement en tête) et un nombre lu avec une confiance inférieure à 80 % rend sa cellule ambiguë. Les titres et libellés de sous-totaux qui débordent restent un seul texte ; les désignations sur plusieurs lignes sont regroupées avec la ligne qui porte l'unité et la quantité. Convertis en feuilles pour les mêmes contrôles que les tableurs, et transmis à l'IA dans `<tableaux_pdf>` avec page et position de chaque ligne. Aucun stockage : recalculé au lancement de l'analyse financière. Le texte des pages (`PdfTextExtractor`) n'est pas modifié |
| `PriceScheduleChecker`, `PriceSchedules`, `PriceCheck` | Contrôles des pièces de prix sans IA : en-tête reconnu (désignation, unité, quantité, prix unitaire, montant ; noms variables), quantité × prix unitaire contre montant, totaux et sous-totaux contre la somme des lignes, HT + TVA contre TTC, prix en toutes lettres, cadres vierges, formules sans valeur, cellules en erreur |
| `FinancialPrompt`, `FinancialReader`, `FinancialResult` | Analyse financière (`AnalysisKind.FINANCIAL`, V27), lancée par un utilisateur seulement (`POST /api/dossiers/{id}/financial-analyses`, lecture `GET /api/tenders/{id}/financial-analysis`) : DPGF, BPU et DQE seuls, avec les contrôles du code ; chaque point cité est recherché dans la rangée (tableur) ou la page (PDF) indiquée. Même file, même garde (budget, autorisation) et même client que la fiche de synthèse ; une analyse non terminée au plus par marché et par type |
| `SecretRedactor` | Masque clés et en-têtes dans les messages d'erreur avant enregistrement et journal |

Aucun SDK de fournisseur n'est une dépendance du projet ; `ProviderIsolationTests` vérifie
qu'aucun n'est importé, que seul le package `analysis` connaît le contrat, et qu'aucune
implémentation réelle n'est livrée (donc qu'aucun test ne peut appeler une IA).

### Conditions avant tout envoi (`AnalysisGate`)

Vérifiées dans l'ordre ; la première qui manque garde l'analyse éteinte, avec la raison
affichée à l'administrateur (Paramètres) et dans la fiche :

| État | Cause |
|------|-------|
| `DISABLED` | `analysis.enabled=false` (défaut) |
| `MISCONFIGURED` | fournisseur non choisi, inconnu ou en double, plafond sans prix du modèle |
| `NOT_CONFIGURED` | le fournisseur choisi n'a pas de clé ou de modèle (`model()` renvoie `null`) |
| `TRANSMISSION_NOT_ALLOWED` | `analysis.external-transmission-allowed=false` (défaut) : une clé seule n'autorise jamais l'envoi |
| `BUDGET_REACHED` | plafond mensuel atteint (estimation locale) |
| `READY` | une analyse peut être lancée |

Les valeurs hors limites (zéro, négatives, `lease` ≤ `request-timeout`) empêchent le
démarrage ; une combinaison incohérente laisse démarrer l'application, IA éteinte, avec un
avertissement au démarrage (`AI analysis: MISCONFIGURED, kept off: …`).

### File (`analysis`, V24)

Chaque ligne d'`analysis` est à la fois la demande et son historique (jamais remplacée).

| Statut | Sens |
|--------|------|
| `PENDING` | en file |
| `PROCESSING` | envoyée au fournisseur (verrou `locked_by`, `locked_at`) |
| `DONE` | réponse lue, vérifiée, enregistrée ; les pièces non lues sont listées « non analysées » (résultat partiel) |
| `RETRY_WAITING` | erreur temporaire, nouvelle tentative après `next_attempt_at` |
| `FAILED` | échec définitif, avec `error_kind` et message |
| `CANCELLED` | annulée par un utilisateur avant l'envoi |

L'état des pièces reste celui des documents : `PENDING` (à lire), `READ`, `SCANNED` (pages sans
texte : OCR nécessaire, non fait), `NOT_ANALYZED` (format non pris en charge, raison donnée),
`FAILED` (illisible, protégé, conversion impossible).

- **Idempotence** : une seule analyse non terminée par appel d'offres (index unique partiel
  `uk_analysis_unfinished_tender`) ; même empreinte terminée → réutilisée.
- **Verrouillage** : `SELECT … FOR UPDATE SKIP LOCKED`, demandes d'un utilisateur avant les
  demandes automatiques, puis les plus anciennes.
- **Concurrence** : `analysis.max-concurrent-requests` (1) threads `analysis-*`, distincts des
  collectes, de la récupération des DCE et des requêtes web.
- **Reprises** : `retry-delay` (2 min) doublé à chaque tentative, au plus `max-retry-delay`
  (1 h), ±25 % au hasard ; au plus `max-attempts` (3). Une clé refusée, une configuration
  absente ou un plafond atteint ne sont jamais retentés.
- **Délais** : `request-timeout` (5 min) est transmis au fournisseur ; une analyse restée
  `PROCESSING` au-delà de `lease` (15 min) est remise en file, ou close après `max-attempts`.
- **Démarrage** : rien n'est analysé. Les analyses interrompues par un arrêt sont remises en
  file ; si l'IA n'est pas autorisée, les analyses en attente sont closes (`NOT_CONFIGURED`)
  au lieu d'attendre indéfiniment. Aucune analyse historique n'est lancée en masse.
- **Annulation** : `POST /api/analyses/{id}/cancel`, seulement avant l'envoi.

### Résultats

Grille `grid-2` (33 informations, sections de la fiche) : identification (objet, acheteur,
référence, type de marché, procédure, lots, lieu, date limite, visite, date limite des
questions), données financières (montant estimé, minimum, maximum, durée, reconductions,
tranches et options, variantes), exigences administratives (pièces de candidature et de
l'offre, qualifications, capacité financière, références, assurances, garanties,
sous-traitance, groupement), exigences techniques (prestations, normes), points d'attention et
clauses environnementales et sociales. Ajouter une information ne demande aucune migration.

Chaque information garde la valeur proposée, l'extrait exact, le document, la page et un état :
`VERIFIED` (extrait retrouvé dans la page et valeur lisible dedans), `UNVERIFIED`,
`NOT_INDICATED` (absente : ni valeur ni extrait), `AMBIGUOUS`, `CONTRADICTORY`. Les textes
libres et les choix sont des interprétations : seul leur extrait est vérifié. Une même
information unique donnée deux fois avec deux valeurs, ou une date limite différente de celle
de l'avis, passe `CONTRADICTORY` ; la valeur de l'avis n'est jamais écrasée, les deux sont
montrées. Le modèle n'agit sur rien : il ne crée, ne modifie ni ne supprime aucune
consultation, veille, dossier ou lien. Une décision humaine (validée, corrigée, rejetée)
conserve la valeur de l'IA, son auteur et sa date (RM10). Aucun score de confiance n'est
utilisé : seules comptent la preuve textuelle et les règles de cohérence.

Une analyse porte sur toutes les pièces retenues d'un dossier en un seul appel : c'est la
synthèse de la consultation, chaque information renvoyant à la pièce qui la justifie. Deux
consultations ne partagent jamais une analyse, même pour des fichiers identiques.

### Configuration

| Propriété (variable) | Défaut | Rôle |
|----------------------|--------|------|
| `analysis.enabled` (`ANALYSIS_ENABLED`) | `false` | Interrupteur général |
| `analysis.provider` (`ANALYSIS_PROVIDER`) | `none` | Identifiant du fournisseur (`ExtractionClient.provider()`) |
| `analysis.external-transmission-allowed` (`ANALYSIS_EXTERNAL_TRANSMISSION`) | `false` | Autorise l'envoi des documents à un fournisseur externe |
| `analysis.monthly-budget` (`ANALYSIS_MONTHLY_BUDGET`) | vide | Plafond en dollars des analyses créées dans le mois civil (Paris) |
| `analysis.input-price-per-million`, `analysis.output-price-per-million` (`ANALYSIS_INPUT_PRICE`, `ANALYSIS_OUTPUT_PRICE`) | `0` | Prix du modèle, pour le coût et le plafond |
| `analysis.max-characters` | 400 000 | Texte envoyé au plus par analyse |
| `analysis.max-documents-per-tender` | 10 | Pièces envoyées au plus par analyse |
| `analysis.max-output-tokens` | 8 000 | Longueur maximale de la réponse |
| `analysis.request-timeout` | 5 min | Attente maximale d'une réponse |
| `analysis.max-concurrent-requests` | 1 | Appels simultanés |
| `analysis.max-attempts`, `retry-delay`, `max-retry-delay` | 3, 2 min, 1 h | Reprises |
| `analysis.lease`, `analysis.poll-interval` | 15 min, 30 s | Libération d'une analyse bloquée, examen de la file |

**Coûts.** Le coût est une estimation de GPE : tokens renvoyés par le fournisseur × prix
configurés. Ce n'est pas la facture. Avant un appel, GPE estime la demande (1 token pour 3
caractères, plus la réponse maximale) et refuse si elle dépasse ce qui reste du plafond ; le
plafond peut être dépassé d'au plus un appel en cours. Les analyses échouées comptent (elles
sont payées). GPE ne peut pas imposer un plafond de facturation au fournisseur : en fixer un
chez lui. Le dépassement n'entraîne jamais un changement automatique de fournisseur.

**Secrets.** La clé n'est lue que par le client du fournisseur, dans l'environnement du
serveur (`ANALYSIS_API_KEY` transmise par `docker-compose.yml`, vide par défaut). Elle n'est
ni dans le code, ni dans `application.properties`, ni dans PostgreSQL, ni envoyée à
l'interface ; `GET /api/analyses/configuration` n'en contient aucune trace. Les messages
d'erreur du fournisseur sont nettoyés (`SecretRedactor`) et coupés à 500 caractères ; le texte
des documents n'est jamais journalisé.

### API

| Méthode et chemin | Droits | Rôle |
|-------------------|--------|------|
| `GET /api/analyses/configuration` | administrateur | État, raisons, limites, file, consommation du mois ; aucun secret |
| `GET /api/analyses`, `GET /api/analyses/quality` | administrateur | Journal (statut, tentatives, erreur, tokens, coût) et qualité |
| `GET /api/tenders/{id}/analysis` | connecté | Fiche : disponibilité et raison, dernière analyse, historique |
| `GET /api/analyses/{id}` | connecté | Où en est une analyse, sans réponses ni texte |
| `POST /api/dossiers/{id}/analyses?force=` | connecté | Met en file l'analyse d'un dossier de GPE (relance avec `force=true`) |
| `POST /api/analyses/{id}/cancel` | connecté | Annule une analyse pas encore envoyée |
| `PUT /api/extracted-fields/{id}/decision`, `POST /api/analyses/{id}/validation` | connecté | Validation humaine |

Aucune route n'accepte une adresse ou un texte libre à envoyer : une analyse porte toujours
sur un dossier existant de GPE. Les droits sont vérifiés côté serveur à chaque requête
(session, CSRF, rôle). GPE n'a qu'une équipe (l'entreprise) : tous les comptes voient toutes
les consultations ; il n'y a donc pas de cloisonnement par équipe à préserver aujourd'hui.

### Activer un fournisseur plus tard

1. **Choisir le fournisseur** (décision de l'entreprise) et vérifier ses conditions : lieu de
   traitement (France, UE), durée de conservation des requêtes, non-réutilisation des données
   pour l'entraînement (engagement contractuel), sous-traitants, possibilité d'un plafond de
   dépense, accord de traitement des données ; vérifier que les DCE (documents publics, mais
   parfois des annexes nominatives) peuvent lui être confiés.
2. **Écrire son client** dans `analysis` :

   ```java
   @Component
   class MonFournisseurClient implements ExtractionClient {

   	private final String apiKey;

   	MonFournisseurClient(@Value("${ANALYSIS_API_KEY:}") String apiKey) {
   		this.apiKey = apiKey;
   	}

   	@Override
   	public String provider() {
   		return "mon-fournisseur";        // valeur de ANALYSIS_PROVIDER
   	}

   	@Override
   	public String model() {
   		return apiKey.isBlank() ? null : "nom-du-modèle";   // null : pas de clé, IA éteinte
   	}

   	@Override
   	public ModelAnswer complete(ExtractionRequest request) {
   		// instructions() en consignes système, documents() en message utilisateur,
   		// outputSchema() si le fournisseur sait imposer un format, maxOutputTokens(),
   		// temperature(), timeout() comme délai du client HTTP. Renvoyer le texte et les
   		// tokens consommés. Traduire les erreurs : 401/403 → AUTHENTICATION, 429 →
   		// RATE_LIMITED, quota épuisé → QUOTA_EXCEEDED, délai → TIMEOUT, 5xx et réseau →
   		// TEMPORARY, contenu refusé → REFUSED, contexte trop long → CONTEXT_TOO_LARGE.
   		// Ne jamais mettre la clé, les en-têtes ni le texte dans le message.
   	}

   }
   ```

   Ajouter des tests avec un serveur HTTP local simulé (comme `SyntheticDceServer`), jamais
   l'API réelle, et retirer ou adapter `ProviderIsolationTests.noRealProviderIsShipped`.
3. **Renseigner `.env`** sur le serveur : `ANALYSIS_API_KEY`, `ANALYSIS_PROVIDER`,
   `ANALYSIS_INPUT_PRICE`, `ANALYSIS_OUTPUT_PRICE`, `ANALYSIS_MONTHLY_BUDGET` ; fixer aussi un
   plafond chez le fournisseur.
4. **Autoriser** : `ANALYSIS_EXTERNAL_TRANSMISSION=true` puis `ANALYSIS_ENABLED=true`,
   `docker compose up -d backend`. Le journal affiche `AI analysis: READY`, Paramètres →
   Analyses par IA indique « Disponible ».
5. **Essayer sur un dossier** (bouton « Lancer l'analyse »), vérifier la fiche, le coût et le
   journal avant de laisser l'analyse automatique (RM8) traiter les appels d'offres retenus.
   Revenir en arrière : `ANALYSIS_ENABLED=false` et redémarrer.

### Limites actuelles

- Aucun fournisseur réel : rien n'est analysé tant que l'étape 2 n'est pas faite.
- Pas d'OCR : les pages scannées sont signalées (`SCANNED`, « OCR nécessaire ») et non lues.
- Tableurs (DPGF, BPU, DQE, XLSX), plans, images, 7z et RAR conservés mais non lus ; Word
  converti par LibreOffice ; TXT et HTML lus par sections (jsoup, sans aucun chargement de
  ressource distante).
- Une analyse partagée entre deux consultations au même contenu n'est pas réutilisée :
  chacune est analysée (et payée) séparément.
- Le plafond mensuel est une estimation locale ; le mois est celui de la création de l'analyse.
- Aucune détection automatique de données personnelles dans les DCE : à vérifier avant
  activation (étape 1).
- La version de la bibliothèque d'extraction n'est pas enregistrée par page, seule la méthode
  (`NATIVE`, `OCR`, `TEXT`, `HTML`).

## Chiffrage

Paquets `estimate` (chiffrages, paramètres GPE, assistance IA) et `supplier` (fournisseurs et
tarifs). Principe : **l'IA propose, le moteur calcule, l'humain valide**.

| Élément | Rôle |
|---|---|
| `EstimateCalculator` | Calcul pur et déterministe (sans Spring ni base) : coûts, PU, montants, totaux, TVA, options. `BigDecimal`, arrondi `HALF_UP` au centime pour les PU et montants, 4 décimales pour les coûts |
| `EstimateService` | Toute modification verrouille le chiffrage (`PESSIMISTIC_WRITE`), l'applique puis recalcule tout. Seul un `DRAFT` change. Validation, nouvelle version par copie, journal |
| `EstimateImportService` | Lignes d'un DPGF/BPU/DQE du DCE du marché, lues par `PriceScheduleChecker.lines` (même détection d'en-têtes que les contrôles). Prix du fichier jamais repris. Lignes de PDF ou incomplètes : `to_check` |
| `EstimateExportService` | Export XLSX (Apache POI) au format de la table de chiffrage GPE : « Calcul P.V. » (blocs fournitures, avec location, forfait et divers ; sous-traitance, avec prestations ; main-d'œuvre, avec déplacements ; puis frais d'agence, généraux, de service et marge nette par prix), « Fiche budget » (marges de l'affaire), « Sous-détail ». Taux de frais : `pricing_settings`, ceux en vigueur à l'export. Valeurs, pas de formules |
| `PricingService` | `pricing_settings` (ligne unique : TVA, coefficients par type) et `pricing_rate` (taux : profil horaire, km, location) |
| `SupplierCatalog` | Seul contrat que connaît le chiffrage. Implémentation : `ImportedSupplierCatalog`, offres tenues par GPE, issues des fichiers des fournisseurs (`OfferFileReader`, colonnes reconnues par leurs en-têtes) |
| `SupplierConnector`, `SupplierPricingService` | Service d'un fournisseur : prix et stocks de références connues. Un prix lu met à jour l'offre et son historique ; le chiffrage ne contacte jamais de fournisseur (voir « Connexion à Rexel ») |
| `EstimateAssistant` | Propositions de l'IA (`estimate_suggestion`), via `analysis.AiAssistant` |

**Modèle.** `estimate` (une version : marché, numéro de lot, TVA, coefficients dans
`estimate_coefficient`, totaux calculés) → `estimate_item` (poste, origine dans le bordereau) →
`estimate_component` (coût d'**une unité** du poste). `estimate_event` : journal. Le lot est
désigné par son **numéro**, pas par son id : une rectification réécrit les lots du marché.

**Historisation.** Un coût issu d'un taux (`rate_code`) ou d'une offre (`offer_id`) est **copié**
dans la composante ; les références ne servent qu'à la traçabilité. Une version validée est figée
(statut contrôlé par le service) ; la modifier = « nouvelle version » (copie, sans relecture des
taux ni des tarifs). Valider une version passe la précédente validée en `SUPERSEDED`. La validation
est refusée tant qu'un poste est sans montant, qu'un coût manque ou qu'une ligne reste à vérifier.

**Règle à arbitrer par GPE.** Le coefficient de vente par type est saisi directement (prix = coût ×
K). La décomposition de K (frais généraux, marge, taux de marque) n'est pas codée tant qu'elle n'est
pas décidée. La TVA est unique par chiffrage.

**Tarifs fournisseurs.** Import `POST /api/suppliers/{id}/offers` (ADMIN), CSV/XLSX/XLS/ODS :
en-tête avec référence (ou réf. fabricant), désignation et prix (net, ou tarif et remise ; une
remise > 1 est lue en pourcentage). Une ligne sans référence, désignation ou prix est écartée et
comptée. Un import remplace le prix des références du fichier (`ON CONFLICT`), lots de 500. Limites
de lecture de `SpreadsheetExtractor` (lignes et cellules par feuille) : un tarif plus grand est lu en
partie et l'import le signale ; le découper. Recherche : préfixe de référence, EAN exact, ou tous les
mots dans la désignation (`ILIKE`, sans index plein texte : suffisant pour quelques centaines de
milliers de lignes ; `pg_trgm` à envisager au-delà).

**Assistance IA.** Désactivée tant que l'analyse par IA l'est (`AnalysisGate`). `AiAssistant`
(paquet `analysis`, seul autorisé à utiliser `ExtractionClient`) applique le même garde-fou, compte
ses tokens dans `ai_call`, inclus dans le plafond mensuel (`AnalysisRepository.sumTokensSince`).
Deux usages : fournitures d'un poste (le code cherche les candidats dans les tarifs, l'IA choisit
parmi eux, sans voir de prix ; un `offer_id` non transmis est écarté) et relecture d'un brouillon
(points à vérifier). Accepter une fourniture ajoute une composante au prix du catalogue.

**Coûts des devis.** `EsaboraQuote` reconnaît un export Esabora à ses titres de colonnes ; ni le client ni
l'adresse ne sont gardés dans les lignes, mais le fichier d'origine l'est. `CostReferences` calcule sans IA le coût d'une
ligne : `WorkFamily` range l'ouvrage par ce que sa désignation nomme en premier, puis médiane par unité
ou par forfait (ramené au kWc pour les familles concernées) sur les chantiers de taille proche, deux au
minimum. La structure d'une ombrière n'est comparée qu'à des ombrières. Une ligne de
câblage qui en réunit plusieurs additionne ses familles (`WorkFamily.wiring`), sauf celles qu'une autre ligne paie ; « Pose de la
centrale » prend les heures de tout ce qui est fourni ailleurs (`isLaying`). Les devis sans centrale
photovoltaïque donnent les temps de pose par ouvrage (`WorkTimes`) ; un devis de pose seule ne donne jamais un prix de matériel. Les coûts ne sont jamais
transmis à l'IA, ni les lignes du guide portant un montant, un taux ou une marge.

**Niveaux de prix.** `PriceStance` : coefficients des paramètres × (1 + taux du niveau), marge minimale
dans `pricing_settings`.

**Droits.** Chiffrages : utilisateur ayant le droit `COSTS` (`app_user.sees_costs`, toujours vrai pour un
ADMIN) ; sans lui, lecture seule des prix de vente, les coûts étant retirés des réponses par
`CostVisibility`. Les paramètres, taux, fournisseurs et offres sont aussi fermés sans ce droit ; leur
modification reste réservée aux ADMIN.

**Migrations** V31 à V36, V43 et V78 (rollback en tête de chaque fichier).

### Connexion à Rexel

**État : désactivée par défaut.** Rien n'est envoyé tant que
`REXEL_ENABLED`, `REXEL_ENVIRONMENT`, `REXEL_CLIENT_ID`, `REXEL_CLIENT_SECRET`,
`REXEL_SUBSCRIPTION_KEY` et `REXEL_CUSTOMER_ID` ne sont pas tous renseignés. Lecture seule : aucun
appel aux commandes n'existe dans l'application.

| Élément | Rôle |
|---|---|
| `RexelEnvironment` | `TEST` ou `PRODUCTION` : fixe l'hôte, la `resource` du jeton et la source écrite avec chaque prix |
| `RexelTokenService` | Jeton OAuth2 en mémoire, redemandé 60 s avant sa fin selon `expires_in`. `/oauth2/v2.0/token` : `scope` ; autre URL : `resource` |
| `RexelHttpClient` | Jeton et `Ocp-Apim-Subscription-Key`, une reprise sur 5xx ou réseau, nouveau jeton une fois sur 401, 4xx et 429 jamais repris, lots dédoublonnés (`REXEL_BATCH_SIZE`), aucun corps journalisé |
| `RexelPriceService`, `RexelStockService` | ProductPrice et Stocks. Prix net absent, nul ou illisible : ligne écartée, jamais 0 € |
| `SupplierPricingService` | Appels hors transaction ; fraîcheur d'un prix (`supplier.price-max-age`, même quantité, sans lieu précisé) ; stocks en mémoire (`supplier.availability-max-age`) |

Un `supplierCode` de Rexel est le **fabricant** (`supplier_offer.manufacturer_code`) ; le
`supplier` de GPE est le distributeur. La documentation de Rexel ne décrit **aucune recherche
catalogue** : une désignation est cherchée dans `supplier_offer`, alimenté par un fichier avec une
colonne trigramme ou par `POST /api/supplier-offers/lookup` (trigramme et référence saisis, offre créée
seulement si Rexel donne un prix).

Routes (utilisateur connecté, CSRF) : `GET /api/supplier-connectors` ;
`POST /api/supplier-offers/refresh`, `/availability`, `/lookup` ; `GET /api/supplier-offers/{id}/prices`.

Historique : `supplier_offer_price`, une ligne quand le prix ou les conditions changent, à l'import
comme à la lecture. Le prix le plus récent l'emporte, qu'il vienne d'un fichier ou de Rexel.

**Constaté en TEST (04/11/2026), différent ou absent de la documentation :**

- POST sur `apidev.rexel.fr` ; le jeton s'obtient en v1 comme en v2 (même émetteur, même audience, 3599 s) ;
- sans `idCodOrigin` ni `idNumVersion`, dits facultatifs, la passerelle répond 500 ;
- **l'ordre des champs compte** : Rexel convertit le JSON en XML et répond 500 si un champ sort de sa séquence
  (ordre du tableau de la documentation, verrouillé par un test) ;
- la réponse écrit `SCH.` pour `SCH` demandé ; `rexelRef` valait trigramme + référence sur le produit essayé ;
- pas de `referenceRebate` : la remise est calculée entre les deux prix, le libellé vaut par exemple `GP 39,73` ;
- `totalPrice` et `totalLineAmount` ne sont **pas** à utiliser (net × 1,2 sur le produit essayé) ;
- une référence inconnue est omise, avec un avertissement `FuncErrors` et un HTTP 200 : le reste du lot passe ;
- le prix net n'a pas changé entre les quantités 1 et 10 sur le produit essayé.

**Encore à vérifier :** D3E incluse ou non dans le net
(`eco_tax` reste hors coût), limite de lot.

**Prix au mètre et trigrammes (production, 04/11/2026, 6 câbles) :** `clientNetPrice` est le prix de
l'unité principale de `products/v2/units` (`METRE`, conversion 1), même pour une couronne de 100 m :
`pack_quantity` vaut alors 1. Les lignes de commande (`orderDetailsById`, et non `ordersDetailsById` comme
écrit dans la documentation, code `agence-000numéro`) donnent `referenceCommerciale` = trigramme + `supplierComRef`
(`FILR2V5G10TGL` : `FIL` + `R2V5G10TGL`) ; `rexelRef` ne suit pas toujours cette forme (`FIL031700`).

**Remplir le catalogue.** `POST /api/suppliers/connectors/REXEL/catalogue` (ADMIN, en tâche de fond, état par
`GET` sur la même route) lit les commandes passées (`RexelOrderService`), déduit trigramme et référence de
`referenceCommerciale`, demande leur prix et ne garde que les produits tarifés. Relancé, il met à jour les
mêmes offres. Seuls les produits déjà achetés y sont : les autres se saisissent par `lookup`.

**Actualiser un brouillon.** `POST /api/estimates/{id}/supplier-prices/check` demande les prix et stocks des
offres du brouillon, pour la quantité à acheter sur tout le chiffrage (quantité du poste × quantité
par unité × (1 + perte), additionnée par offre, divisée par le conditionnement, arrondie au supérieur), sans
modifier ses coûts. `POST .../copy` recopie les prix lus chez le fournisseur et l'écrit au journal ; un prix
seulement importé n'est pas recopié.

**TEST et production (04/11/2026, 3 articles) :** la production redonne les prix du compte, dérogations
comprises (`conditionLabel` vaut alors `DEROG`). Le TEST s'en écarte (de −1,6 % à +18,9 %) : ne jamais
chiffrer avec des prix de TEST.

**Basculer en production :** un déploiement ne porte qu'un environnement. Remplacer dans `.env` la
clé, le compte et le secret par ceux de production, `REXEL_ENVIRONMENT=PRODUCTION`, puis
`docker compose up -d backend`. Les paramètres affichent l'environnement actif.

## Entreprise (référentiel GPE)

Paquet `company` : la source de référence des informations de GPE, lue par les autres modules,
jamais recopiée par eux. Lecture : tout utilisateur connecté (`GET /api/company/**`) ; écriture :
ADMIN. Aucun module ni aucune IA ne modifie ces données.

| Rubrique | Table | API (`/api/company/…`) |
|---|---|---|
| Identité (ligne unique), logo | `company_profile` | `GET/PUT profile`, `POST profile/logo` |
| Interlocuteurs | `company_contact` | `contacts` |
| Activités et compétences | `company_activity` (type de travaux des veilles, préfixes CPV) | `activities` |
| Personnel, habilitations | `employee`, `employee_credential` | `employees`, `credentials` |
| Matériel (prochain contrôle suivi comme échéance) | `equipment` | `equipment` |
| Certifications et qualifications | `company_certification` | `certifications` |
| Références | `company_reference` | `references` |
| Documents officiels | `company_document` | `documents` |
| Autres paramètres économiques (non utilisés par un calcul) | `company_economic_parameter` | `economic-parameters` |
| Fichiers de tout ce qui précède | `company_file` (`owner_type`, `owner_id`) | `{liste}/{id}/files`, `files/{id}` |
| Échéances et volumes | — | `GET overview` |

Chaque liste : `GET`, `POST`, `PUT /{id}`, `DELETE /{id}` (`RecordController`). La réponse est la ligne
telle que stockée, avec `validity` (`NONE`, `VALID`, `EXPIRING`, `EXPIRED`) quand elle a une échéance,
et `files` (le dernier en premier) quand elle a des fichiers. Seuil « expire bientôt » :
`company.expiry-warning-days` (60 jours). Fichiers : contrôlés par leur contenu (`FileTypeValidator`),
PDF, images et documents bureautiques seulement, sans archive, 50 Mo au plus (`company.max-file-size`),
stockés sous `storage/company/`, effacés du disque avec leur ligne. Un document garde ses anciens
fichiers comme historique ; le fichier en vigueur est le dernier déposé.

**Pour les autres modules** : `CompanyDirectory` (identité, activités, certifications et documents
valides à une date, échéances). Les coûts horaires et coefficients utilisés par les chiffrages restent
`pricing_settings` et `pricing_rate` (V32) : ils sont la partie économique de l'entreprise, affichée
dans Entreprise › Économie, pas une copie. Migration V37.

### Guides corrigés par GPE

`PUT /api/memoir-library/guide/{domaine}` remplace le guide de rédaction d'un domaine par la version corrigée
(`memoir_guide.corrected_at`, `corrected_by`, migration V75). Quand de nouveaux mémoires sont lus, un guide corrigé est
joint aux fiches avec la consigne d'en garder le texte ; `MemoirGuides.VERSION` ne change pas, rien n'est relu.

### Dates lues, mails et rappels

- `company/ExpiryReader` : règles sans IA sur les 3 premières pages ; sans texte, OCR de 2 pages. Appelé à chaque dépôt
  (`RecordController.upload`) et une fois au démarrage pour les fichiers déjà présents (`ExpiryBackfill`,
  `dates_read`). Les champs communs sont dans `DatedRecord` ; `dates_source` garde la phrase lue. Migration V74.
- `mail/Mailer` : seul point d'envoi de mail du logiciel, réutilisable par toute fonction
  (`mailer.send(destinataire, objet, texte)`, liens avec `MailProperties.link`). Lève `MailFailedException`, dont le motif
  en français peut être affiché. Le mot de passe n'est jamais envoyé sans chiffrement. Variables `MAIL_HOST`,
  `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM`, `MAIL_APP_URL` ; sans `MAIL_HOST`, rien ne part.
- Accès aux comptes (migration V77) : `user/LoginAttempts` compte les essais par adresse, existante ou non, avant de
  vérifier le mot de passe (3 essais, puis 15 minutes) ; `user/AccountCodes` garde le hachage des codes et des liens
  envoyés, utilisables une fois ; `user/AccountAccessService` envoie le lien « mot de passe oublié » (30 minutes) et le
  code de la double vérification (10 minutes, 3 essais, `app_user.second_factor`). Sans `MAIL_HOST`, les deux sont
  refusés avec la raison. Seul administrateur bloqué par une panne de mail :
  `UPDATE app_user SET second_factor = false WHERE email = '…';`. Un envoi par SMS demanderait un prestataire et un
  numéro par compte : seul `AccountAccessService.sendCode` changerait.
- `notification/NotificationService` : rappels de chaque utilisateur (`notification_setting`), toutes les 15 min de 8 h à
  20 h, un mail par jour au plus et par sujet. `notification_sent` retient ce qui a été annoncé, seulement une fois le
  mail parti : un échec est retenté au passage suivant.

## Mémoire technique

Paquet `memoir` (accès JDBC, `MemoirStore`). Tout utilisateur connecté crée et rédige des mémoires,
comme les chiffrages. Migration V38.

| Table | Rôle |
|---|---|
| `memoir` | Le mémoire : appel d'offres (facultatif), numéro de lot, titre, état (`DRAFT`, `OUTLINE_TO_VALIDATE`, `READY_TO_WRITE`, `WRITING`, `TO_REVIEW`, `DONE`), validation du sommaire |
| `memoir_requirement` | Exigences du DCE (catégorie, texte, pondération, document, page, citation vérifiée, origine `AI`/`USER`) |
| `memoir_section` | Arbre du sommaire (`parent_id`, `position`), contenu HTML nettoyé, `proposed` (partie proposée par l'IA), `proposal` (contenu en attente de l'utilisateur) |
| `memoir_section_requirement` | Couverture des exigences par les parties |
| `memoir_section_revision` | Contenu remplacé : rien n'est perdu |
| `memoir_file` | Images insérées (PNG, JPEG) |
| `memoir_job` | Travail de l'IA (analyse, rédaction) : progression, arrêt demandé, message, sections demandées (pour la reprise, `POST /api/memoirs/{id}/job/resumption`) ; un seul en cours par mémoire |
| `memoir_library` | Anciens mémoires (PDF, Word), texte lu à l'import (PDFBox, POI), « utilisable par l'IA » |

**Règles.** Le contenu est du HTML restreint, nettoyé côté serveur (`MemoirHtml`, jsoup) : titres,
paragraphes, listes, emphase, tableaux, figures avec image du mémoire ou emplacement réservé ;
scripts, attributs, liens et images externes supprimés. Un texte de l'IA ou de l'Entreprise ne
remplace jamais un contenu : il le remplit s'il est vide (mise à jour conditionnelle en une
requête), sinon il attend en proposition (`Remplacer`, `Ajouter à la suite`, `Ignorer`). Tout
contenu remplacé est gardé en révision et peut être proposé à nouveau. Modifier le sommaire après sa
validation le remet « à valider ».

**Avis complet.** `GET /api/tenders/{id}/notice` relit l'avis d'origine à chaque affichage (rien n'est recopié en base) :
BOAMP et APProch depuis `raw_notice`, TED depuis son XML public. `NoticeDetailsReader` lit les quatre schémas (eForms,
FNSimple, MAPA, DSP) et laisse de côté ce qui renvoie seulement au règlement de consultation.

**Pannes.** `IncidentJournal` écoute les erreurs du journal du serveur (hors collecte, qui se rattrape seule, et hors
erreurs de bibliothèques que le logiciel traite) et reçoit les pages plantées (`POST /api/incidents`, envoyé par
`PageError`). Une même panne est comptée dans `incident` tant qu'elle n'est pas réglée ; un seul mail aux
administrateurs, sans le détail technique. Gardées 90 jours.

**Suivi des travaux de l'IA.** `GET /api/ai-works` réunit les `AiWork.Source` (lecture du DCE, analyses et appels directs, mémoires,
guide) de la personne ; `AiWorksPanel` l'affiche sur toutes les pages et n'interroge le serveur que si un travail tourne.
Un appel direct est suivi quand la page l'envoie par `useAiRun` (en-tête `X-Page`, gardé dans `ai_call.page`).

**IA.** Par `analysis.AiAssistant` (même garde-fou, même plafond mensuel, tokens dans `ai_call`) :
analyse du DCE (une requête : exigences avec citation vérifiée sur la page, sommaire par niveaux,
manques signalés), rédaction des sections vides du sommaire validé (une requête par section, avec
les exigences liées, l'instantané `CompanyDirectory.snapshot` et des extraits des anciens mémoires
choisis), et actions sur une section (rédiger, réécrire, développer, raccourcir, améliorer, corriger,
préciser, adapter à une exigence). Les travaux longs tournent en arrière-plan sur un seul fil
(`MemoirJobs`, `memoir.async`), l'interface lit leur progression toutes les 2 s et peut les arrêter
entre deux sections ; au redémarrage, un travail resté en cours est marqué interrompu. La
progression est **par section** : le client d'IA actuel rend sa réponse en une fois, l'affichage mot
à mot demanderait d'ajouter le flux (streaming) à `ExtractionClient`.

**Sans IA**, tout fonctionne à la main : sommaire type, exigences saisies, rédaction, blocs écrits
depuis l'Entreprise (présentation, moyens humains, matériels, certifications, références).

Paramètres : `memoir.max-dce-characters` (150 000), `memoir.library-excerpts` (3),
`memoir.excerpt-length` (6 000), `memoir.max-file-size` (50 Mo).

## Ajouter ou modifier une information de la grille

1. Ajouter ou modifier l'entrée dans `analysis.ExtractionGrid.FIELDS` : clé (50 caractères
   max), libellé, section de la fiche, forme de la valeur, question posée au modèle.
2. Changer `ExtractionGrid.VERSION` : les analyses restent comparables par version.
3. Aucune migration : chaque information est une ligne de `extracted_field`.
4. Une information détaillée dans les onglets RC / CCAP ou CCTP (`specialAnalysisApi.ts`) va aussi dans
   `DETAILED_ELSEWHERE` (`AnalysisSection.tsx`), pour ne pas être affichée deux fois.
5. Mesurer l'effet sur les dossiers de référence (journal et qualité dans les paramètres).

Les points d'attention calculés par le code (délai court, date limite contradictoire) sont dans `frontend/src/lib/analysis.ts`.

## Ajouter une source d'avis

Sources : le BOAMP (`collect/boamp`) et TED (`collect/ted`). Une source se compose de deux beans Spring portant le
même nom de source (par exemple `TED`), sur le modèle de `collect/boamp` :

1. un `SourceConnector` (`BoampConnector`) : son nom, son mode d'accès (`SourceAccess`) et la
   lecture des avis publiés un jour donné, rendus en `SourceRecord` (identifiant dans la source,
   date, contenu en JSON ; une page HTML ou un fichier est rendu en JSON par le connecteur) ;
2. un `SourceParser` (`BoampNoticeParser`) : la lecture d'un avis stocké en `SourceNotice`
   (type d'avis, avis liés de la même source, `TenderDetails`). Une information absente reste
   `null` ou vide.

Une source d'**annonces** (projets d'achat avant tout appel d'offres, comme APProch) suit le même
modèle : son parseur donne `ProcedureType.PURCHASE_PROJECT` et la date de publication prévue
(`TenderDetails.forecastPublication`). Ses consultations vont alors dans la rubrique « AO à venir »
(onglet `UPCOMING`), jamais dans les autres listes, et la quittent le lendemain de leur date
prévue. Les critères de l'entreprise ne s'y appliquent pas : on filtre depuis la page.

Rien d'autre à modifier : `CollectService`, `NormalizationService` et `CollectScheduler`
trouvent les connecteurs et les parseurs par injection. Chaque source a son verrou, son point
de départ, son journal (`collect_run.source`) et son bilan ; l'échec d'une source n'arrête pas les
autres. `collect.disabled-sources=TED` met une source de côté (par défaut : `APPROCH`, voir plus bas).

Modes d'accès : `AUTOMATED` (API ou open data publics) et `AUTHENTICATED` (compte ou clé de
l'entreprise, fournis par l'environnement) sont collectés ; `MANUAL` (export déposé par une
personne) et `NOT_AUTOMATABLE` (CAPTCHA, protection anti-robot) ne sont jamais interrogés. Aucune
protection n'est contournée ; une source qui refuse l'accès fait échouer son run, retenté au
créneau suivant.

Identité : `source + external_id`, pour les avis bruts comme pour les consultations ; un avis
ne modifie qu'une consultation de sa source. Chaque avis de l'historique (`tender_notice`) garde
sa source (V17).

Identifiant de procédure : un parseur donne dans `SourceNotice.procedureId` l'identifiant eForms
de la procédure (BOAMP `contractfolderid`, TED `procedure-identifier`), identique pour tous les
avis d'une consultation quelle que soit la source. Il est conservé en minuscules dans
`tender.procedure_id` (V16) ; le premier connu n'est jamais remplacé (un désaccord est écrit dans
les journaux). V16 l'a renseigné pour les consultations BOAMP déjà collectées dont les avis
donnent un seul identifiant (4 230 sur 7 378 au 12/10/2026, les autres avis n'étant pas au format
eForms).

`scripts/report-shared-procedures.sql` (lecture seule) liste les consultations d'une même source
qui partagent un identifiant de procédure, avec les données de GPE qui y sont attachées. Au
12/10/2026 : 70 procédures (143 consultations BOAMP), aucune donnée de GPE. Cause : des avis de
modification eForms (`ChangedNoticeIdentifier`) que le BOAMP publie avec `etat = INITIAL` et que
`BoampNoticeParser` lit donc comme des avis initiaux. Ni correction du parseur ni fusion sans
validation.

### Reprise, rattrapage et surveillance des collectes

**Reprise** : une collecte sans date choisie part du dernier jour demandé par la dernière
collecte réussie de la source, moins un jour (`collect_run.until_date`, V20 ; pour les collectes
plus anciennes, le jour de leur début, heure de Paris), jamais plus de 366 jours en arrière. Elle
demande au plus `collect.catch-up.max-days-per-run` jours de publication (14) ; la suivante
continue. Une collecte depuis une date choisie (import initial) n'est pas limitée. Une collecte en
échec ne déplace pas le point de départ : la suivante redemande les mêmes jours, les avis déjà
stockés étant ignorés (`raw_notice` unique par source et identifiant) et les données de l'équipe
jamais modifiées.

**Rattrapage** (`CollectCatchUp`) : une source active « a manqué le dernier créneau » quand aucune
collecte n'a réussi depuis le dernier horaire de `collect.cron` (sur 8 jours). Ce contrôle a lieu
dès le démarrage (`collect.catch-up.delay`, 0 s), puis toutes les 5 minutes
(`collect.catch-up.cron`, utile après une mise en veille), sauf pendant une collecte. Les sources concernées sont collectées l'une après l'autre (`CATCH_UP` dans le journal),
en tâche de fond sur le pool de l'application, jamais sur le fil du planificateur (qui garde la
clôture horaire des consultations). Tant que la dernière collecte n'atteint pas aujourd'hui, une
nouvelle est lancée après `collect.catch-up.pause` (1 min), dans la limite de
`collect.catch-up.max-runs` (5) ; au-delà, les créneaux suivants continuent. Un échec arrête le
rattrapage de la source, retenté une heure plus tard ; une source déjà en cours de collecte est
passée ; un seul rattrapage à la fois. Une collecte interrompue par un redémarrage est
reprise aussitôt. Les horaires normaux ne changent pas.
`collect.catch-up.enabled=false` désactive le tout.

Charge : 14 jours au plus par collecte (BOAMP : environ 400 avis par jour ouvré, soit une
soixantaine de pages de 100 ; TED : une requête par 200 avis, l'API refusant plus de 10 000 champs par page), une requête à la fois, une
nouvelle tentative unique après une erreur serveur ou un délai dépassé (`HttpRetry`).

**État et alerte** (`GET /api/collect-runs/sources`, non affichée dans l'interface depuis le
28/12/2026 : ni bandeau, ni texte d'erreur ; un échec reste marqué dans Supervision → Collecte) : dernière tentative, dernière réussite et publications couvertes
(`sinceDate`–`untilDate` de la dernière réussite), prochaine collecte planifiée, dernière erreur,
heures ouvrées depuis la dernière réussite. **Heures ouvrées** (`WorkingHours`) : toutes les heures
du lundi au vendredi (heure de Paris, changements d'heure compris), aucune le samedi ni le
dimanche ; les jours fériés comptent comme ouvrés. Une source active est **en retard** au-delà de
`collect.catch-up.alert-working-hours` (24) heures ouvrées sans réussite, ou si elle n'a jamais
été collectée : exemple, une dernière réussite le vendredi à 13 h donne 18 heures le lundi à 7 h,
24 à 13 h, et l'alerte juste après si cette collecte manque aussi. Le rattrapage écrit l'alerte dans les journaux du serveur (`no successful collection
for … working hours`).

Constat du 21/10/2026 (base réelle, lecture seule) : dernière réussite BOAMP et TED le 12/10 à
16 h 24, publications du 11/10 au 12/10 ; backend arrêté puis redémarré le 21/10 à 13 h 31, après
le créneau de 13 h ; 14 créneaux manqués, aucune alerte. Avec l'ancien code, la reprise était
automatique mais seulement au créneau suivant (22/10 à 7 h, jours du 11/10 au 22/10, démontré par
`ResumeAfterOutageTests`). Avec ce code, elle a lieu dès le démarrage.

Retour arrière de V20 : `ALTER TABLE collect_run DROP COLUMN until_date;` (l'ancien code ignore la
colonne).

### TED

TED (Tenders Electronic Daily, Office des publications de l'UE) est lu par l'API Search v3
(`POST https://api.ted.europa.eu/v3/notices/search`, `ted.base-url`), ouverte sans compte ni clé
pour les avis publiés ; la politique d'usage de TED (700 requêtes par minute) est très
au-dessus d'une collecte (une requête par 250 avis, environ 80 à 300 avis français par jour
ouvré). `TedClient` demande les avis des acheteurs français (`buyer-country=FRA`) jour de
publication par jour, avec les seuls champs lus par `TedNoticeParser` (`TedClient.FIELDS`) ;
les liens vers l'avis ne sont gardés qu'en français et en XML multilingue (un avis stocké pèse
environ 2 Ko au lieu de 6).

Lecture (`TedNoticeParser`) :

- type : `cn-standard`, `cn-social`, `cn-desg` = appel d'offres ; avec
  `change-notice-version-identifier` = rectificatif complet (eForms répète tout l'avis), ou
  annulation si `change-reason-code = cancel` ; `can-*` = attribution ; le reste (`pin-*`,
  `veat`, `can-modif`…) est ignoré ;
- rattachement : l'avis modifié est cité tantôt par son numéro de publication, tantôt par son
  identifiant eForms (`uuid-01`) ; TED est donc la seule source dont les avis se rattachent
  aussi par identifiant de procédure (`SourceParser.linksNoticesByProcedure`), dans la même
  source et seulement s'il n'y a qu'une consultation candidate ;
- départements : codes postaux du lieu d'exécution, sinon ses régions NUTS 3
  (`NutsDepartments`, table NUTS 2024 d'Eurostat rapprochée du COG de l'INSEE : 101 régions,
  101 départements), sinon code postal de l'acheteur ;
- date limite : la plus proche des lots pour les offres, sinon (procédure restreinte ou
  négociée) pour les candidatures ;
- plateforme : `document-url-lot`, sinon `submission-url-lot`, sinon le profil d'acheteur.

Vérification réelle du 12/10/2026 (base jetable) : 5 jours, 1 198 avis, 0 erreur,
754 consultations, toutes avec titre, département et identifiant de procédure, 2 sans date
limite (absente de l'avis). Limite : une attribution dont l'appel d'offres n'a pas été collecté
reste en attente (424 sur ces 5 jours, consultations plus anciennes) et ne sera appliquée que
si cet appel d'offres est importé et cité par son numéro de publication.

### APProch (projets d'achats, désactivé par défaut)

APProch (`projets-achats.marches-publics.gouv.fr`, Direction des achats de l'État) publie les
**projets d'achats** des acheteurs publics avant tout appel d'offres. Ce ne sont pas des avis :
APProch précise lui-même qu'une publication « ne constitue pas un avis de pré-information ». Les
projets sont en open data (Licence Ouverte 2.0) sur `data.economie.gouv.fr`, jeu
`projets-dachats-publics` (`approch.base-url`, API Opendatasoft comme le BOAMP), sans compte ni clé.

- **Désactivé par défaut** : `collect.disabled-sources=APPROCH` dans `application.properties`.
  L'activer (`collect.disabled-sources=` ou la liste des autres sources à exclure) fait entrer les
  projets dans les consultations au prochain créneau.
- **Lecture** (`ApprochClient`) : le jeu ne liste que les projets ouverts du jour, sans date de
  publication, et dépasse la limite de 10 000 résultats de la lecture par pages : tout est lu en une
  requête d'export (`/exports/json`, environ 8,6 Mo, 4 s), une seule fois par collecte (dernier jour
  de la période, `ApprochConnector`).
- **Acheteur** : le jeu ne donne que le SIREN. Le nom vient de l'API publique Recherche
  d'entreprises (`approch.companies-url`), demandé une fois par SIREN (77 au 21/10/2026) pendant la
  vie de l'application, à 200 ms d'intervalle (limite de l'API : 7 requêtes par seconde). Un échec
  fait échouer la collecte (retentée au créneau suivant) ; un SIREN inconnu donne « Entité
  acheteuse SIREN … ».
- **Versions** : l'identifiant d'un avis brut est le code du projet suivi d'une empreinte (SHA-256,
  12 caractères) des champs lus et du nom de l'acheteur. Un projet inchangé est ignoré ; un projet
  modifié est stocké comme nouvelle version et met à jour sa consultation comme un rectificatif
  complet, si aucune version plus récente n'a été appliquée (`SourceParser.republishesChangedNotices`,
  APProch seulement). L'historique montre « Rectificatif » pour chaque nouvelle version.
- **Date limite repoussée en toutes lettres** : un rectificatif BOAMP sans date structurée (« au lieu
  de…, lire… », « reportée au… ») est lu par `DeadlineInWords` ; `DeadlinesInWordsBackfill` l'applique
  au démarrage aux rectificatifs déjà stockés, et rouvre une consultation close trop tôt.
- **Consultation** (`ApprochNoticeParser`) : type de procédure `PURCHASE_PROJECT` (« Projet d'achat
  (prévisionnel) ») ; aucune date limite ni montant (le jeu donne une tranche) ; la date de
  publication est le jour de première lecture ; publication prévisionnelle, date cible de remise des
  offres, procédure envisagée, tranche de montant et durée sont écrites après la description ; lien
  vers la fiche `…/project/{code}` ; le lien vers la consultation publiée (PLACE le plus souvent),
  quand l'acheteur l'a donné, est gardé comme lien DCE. Aucun identifiant de procédure : jamais de
  rattachement ni de proposition de rapprochement avec le BOAMP ou TED. Un projet dont le statut
  n'est plus « Ouvert », ou dont la publication prévue est passée le jour de sa lecture (lancé, donc
  reçu par le BOAMP ou TED, ou abandonné : 63 % des projets ouverts le 22/12/2026), est ignoré.
  La date prévue est gardée (`tender.forecast_publication`, V64) : un projet quitte « AO à
  venir » une fois passée. Comme « Tous les AO », la rubrique n'affiche que les projets retenus par
  les critères de l'entreprise (Paramètres > Collecte) : 180 sur 3 745 le 22/12/2026.
- **Activé le 22/12/2026** (`COLLECT_DISABLED_SOURCES=AWS`). Mention exigée par la Licence
  Ouverte 2.0 (producteur et date de mise à jour) : en tête de « AO à venir » et sur la fiche.

Vérification réelle du 21/10/2026 (base jetable Testcontainers, deux collectes successives) :
10 744 projets reçus, 10 744 consultations, 0 erreur, 0 rejet ; deuxième collecte : 0 nouvel avis,
0 doublon ; 309 liens vers une consultation publiée ; 8 projets sans SIREN ; 929 sans département ;
3 713 (35 %) listent 90 départements ou plus (projets nationaux, saisis tels quels par l'acheteur) ;
1 274 sans CPV. Première collecte : 5 min (normalisation et filtrage de 10 744 consultations) ;
suivantes : 14 s. Avec les critères actuels de l'entreprise, environ 700 à 850 projets seraient
retenus.

Limites : un projet retiré du jeu (publié ou abandonné) n'est pas clos automatiquement (rien n'est
supprimé, pas de date limite) ; la tranche de montant ne remplit pas le montant estimé ; les
départements « France entière » font passer le critère géographique.

### AWS / marches-publics.info (prêt, désactivé en attendant le contrôle des conditions)

marches-publics.info (AW Solutions, profil d'acheteur) n'a ni API, ni flux, ni export public. Ses
CGU (article 2.2) appellent « téléchargement massif » le fait de visualiser plus de 100 avis par
heure ou 500 par jour, et ses mentions légales interdisent le téléchargement massif « de
l'ensemble des avis […] notamment par un prestataire de veille ». L'entreprise indique avoir
obtenu le 21/10/2026 une confirmation écrite d'AW Solutions pour la collecte prévue ; son texte
n'est pas encore versé au projet. **La source reste désactivée** (`collect.disabled-sources`)
tant que ses conditions n'ont pas été comparées au fonctionnement décrit ici ; toute condition
plus stricte (volume, horaires, nature des avis, identification) se règle par la configuration
ci-dessous ou doit être ajoutée au code avant activation.

- **Lecture** (`collect/awsolutions/AwsClient`) : recherche publique `POST /Annonces/lister`
  (avis en cours, nature `aw-solutions.natures`, par défaut `T` = travaux, parus « aujourd'hui »
  ou « hier » : la recherche ne sait pas sélectionner un autre jour), pages suivantes
  `?pager_t=N` avec le cookie de session, puis la page de chaque avis non encore stocké. User-Agent
  `GPE-LOGICIEL (veille interne)`. Aucun DCE n'est téléchargé.
- **Limites** (`AwsProperties`) : pause avant chaque page (40 s, donc 90 pages par heure au plus à
  elle seule) ; arrêt au-delà de 90 pages lues dans l'heure ou 450 sur 24 heures (liste ou avis,
  chacune compte) ; les avis restants sont lus à la collecte suivante tant qu'ils sont du jour ou de
  la veille, et le journal l'indique (`marches-publics.info: … pages read …`). Les compteurs sont en
  mémoire : un redémarrage les remet à zéro, mais la pause garantit toujours le plafond horaire.
  Volume mesuré : 54 avis de travaux parus le 20/10/2026. Une collecte lit la veille et le jour
  (environ 12 pages de liste) plus les avis nouveaux : 30 à 45 minutes à 40 s par page, pendant
  lesquelles le planificateur (un seul fil) n'exécute pas d'autre tâche ; la clôture horaire des
  consultations échues est seulement retardée.
- **Erreurs** : une erreur serveur ou un délai dépassé est retenté une fois après
  `collect.retry-delay` ; s'il persiste, la collecte AWS échoue seule (journal `collect_run`,
  message d'erreur), les autres sources ne sont pas touchées, et la collecte suivante relit les
  mêmes jours. Un refus (4xx, blocage d'adresse) n'est pas retenté.
- **Identifiants** : avis brut = nom de la page (`MPI-pub-…`, `LDM-pub-…`, `NR-pub-…`) suivi de la
  date limite affichée dans la liste : un report de date fait relire l'avis. Consultation =
  numéro de consultation de la plateforme (`IDM-…`, présent dans le lien du DCE), commun à tous ses
  avis ; une nouvelle version met la consultation à jour comme un rectificatif complet
  (`republishesChangedNotices`) sans toucher au statut de suivi, au commentaire ni aux suivis de
  l'équipe. Conservés pour la récupération future des documents : `IDM` (identifiant de la
  consultation et `consultationId` de l'avis brut), adresse de l'avis (`notice_url`) et lien DCE
  (`…fuseaction=dematEnt.login&type=DCE&IDM=…`, dans `dce_link`).
- **Lecture des pages** (`AwsPages`, jsoup) : liste (date de parution, date limite, acheteur et
  code postal, référence, objet, lots, liens) et page de l'avis (titre, acheteur, SIRET, chaque ligne
  « libellé / valeur » des tableaux). `AwsNoticeParser` : département par la région NUTS du lieu
  d'exécution principal, sinon les codes postaux du lieu, sinon celui de l'acheteur ; procédure par
  le champ « Mode » ; CPV principal et complémentaires ; date limite des offres, sinon des
  candidatures, sinon de la liste (heure de Paris). Une page titrée « annulation » ou « sans suite »
  annule la consultation AWS (titres non observés à ce jour : règle à vérifier).
- **Rapprochement** : le site ne donne pas d'identifiant de procédure eForms. Une consultation AWS
  et une consultation d'une autre source ayant exactement la même référence d'acheteur **et** la
  même date limite sont **proposées** comme pouvant être la même (`tender_match`, règle
  `SAME_REFERENCE`), quel que soit l'ordre d'arrivée (`SourceParser.proposesMatchesByReference`).
  Aucune fusion, aucune modification de la consultation BOAMP ou TED ; la règle ne joue jamais
  entre BOAMP et TED (vérifié par test). L'historique des publications (`NoticeHistory`) affiche
  chaque proposition avec sa règle : « même identifiant de procédure eForms » ou « même référence
  d'acheteur et même date limite (pas d'identifiant de procédure commun) », sous le titre
  « proposée comme pouvant être la même, à vérifier (rien n'est fusionné automatiquement) ».
  Estimation du 21/10/2026 : 4 ou 5 des 17 avis de travaux relevés sont aussi au BOAMP.

Configuration (docker-compose, variables du fichier `.env`, prises au redémarrage du backend) :

| Variable `.env` | Propriété | Défaut | Rôle |
|---|---|---|---|
| `COLLECT_DISABLED_SOURCES` | `collect.disabled-sources` | `APPROCH,AWS` | Retirer `AWS` active la source ; le remettre la désactive |
| `AW_SOLUTIONS_NATURES` | `aw-solutions.natures` | `T` | Natures cherchées : `T`, `S`, `F` |
| `AW_SOLUTIONS_PAUSE` | `aw-solutions.pause` | `40s` | Pause avant chaque page |
| `AW_SOLUTIONS_MAX_PAGES_PER_HOUR` | `aw-solutions.max-pages-per-hour` | `90` | Arrêt dans l'heure |
| `AW_SOLUTIONS_MAX_PAGES_PER_DAY` | `aw-solutions.max-pages-per-day` | `450` | Arrêt sur 24 heures |

Dans le conteneur, les noms Spring sont `AWSOLUTIONS_MAXPAGESPERHOUR` et
`AWSOLUTIONS_MAXPAGESPERDAY` (sans tirets) : `AwsPropertiesTests` vérifie la liaison.

Première collecte contrôlée, après contrôle des conditions de la confirmation écrite :

1. Verser la confirmation au projet et ajuster la configuration à ses conditions.
2. Essai sur une base jetable (jamais la base réelle) : PostgreSQL de test, backend lancé avec
   `COLLECT_DISABLED_SOURCES=BOAMP,TED,APPROCH`, collecte d'AWS seule par
   `POST /api/collect-runs?source=AWS` (administrateur), suivi dans le journal ; vérifier le nombre
   de pages lues dans les journaux, les consultations créées, puis une deuxième collecte (0 avis
   nouveau attendu).
3. Mise en service : sauvegarde vérifiée de la base, reconstruction du backend depuis le code
   commité, `COLLECT_DISABLED_SOURCES=APPROCH` dans `.env`, redémarrage du backend, première
   collecte manuelle d'AWS en dehors des créneaux de 7 h et 13 h, contrôle du journal et des
   rapprochements proposés. Désactivation : remettre `APPROCH,AWS` et redémarrer le backend.

Tests : 32 tests AWS, plus un test BOAMP–TED (lecture des vraies pages relevées à la main le 21/10/2026 ; client contre un
serveur simulé : session et pagination, avis déjà stockés non relus, limites horaire et
journalière, pause effective, erreur passagère et persistante ; collecte complète sur PostgreSQL
jetable avec le BOAMP : idempotence, date limite modifiée, données de l'équipe intactes sur les
consultations AWS et BOAMP, propositions dans les deux sens, échec isolé puis reprise ; désactivation
par défaut ; liaison des variables d'environnement). **Aucune collecte automatisée réelle n'a encore
été faite.**

### Données essentielles (marchés signés, « Marchés attribués »)

Les marchés signés par les acheteurs publics viennent des **données essentielles de la commande
publique** (DECP, arrêté du 22/12/2022), jeu `decp-2022-marches-valides` de `data.economie.gouv.fr`
(Licence Ouverte 2.0, sans compte ni clé, `decp.base-url`). Ce ne sont pas des avis : ils ne créent
pas de consultation et sont gardés à part (`public_contract`, V67), sans passer par
`SourceConnector`/`SourceParser`, qui produisent des consultations.

- **Lecture** (`contract/DecpCollector`) : une fois par jour à 6 h, ou dès que le logiciel tourne à nouveau
  si ce matin-là a été manqué (vérifié 2 min après le démarrage puis toutes les 10 min), sur son propre fil ;
  un échec est repris une heure après. Une requête d'export, limitée aux codes CPV des domaines
  (`DomainRules.cpvPrefixes`) et aux 12 derniers mois (`decp.months`), puis les mêmes règles de domaine
  que les consultations (`DomainRules.of(texte, cpv)`). Ce qui est lu suit les **critères de
  l'entreprise** (Paramètres > Collecte) : ses domaines (tous si aucun) et ses départements (un marché
  de département inconnu est gardé). Environ 5 300 marchés par an pour les trois domaines (22/12/2026).
  Un marché relu (même acheteur, identifiant et date de notification) est mis à jour.
- **Noms** (`contract/CompanyNames`) : le jeu ne donne que les SIRET ; le nom vient de l'API Recherche
  d'entreprises (`approch.companies-url`), demandé une fois par SIREN et gardé dans `company_name`
  (200 ms entre deux demandes). Les marchés sont enregistrés d'abord, les noms manquants ensuite, au fil de
  l'eau : le premier chargement prend une vingtaine de minutes. Après 5 échecs de suite, la recherche
  s'arrête et reprend 10 min plus tard. Un SIREN inconnu de l'annuaire est redemandé après 30 jours.
- **Affichage** (`tender/PublicContractAwards`) : dans `GET /api/awards`, avec les résultats
  enregistrés sur les consultations, `source = DECP`, sans consultation (`tenderId` nul, `id`
  négatif). « Gagné par GPE » : SIRET du titulaire commençant par le SIREN de l'entreprise. Mention
  de la licence (producteur, date de mise à jour `contractsUpdatedAt`) en tête de la page.
- **Doublons** : les avis d'attribution ne donnent presque jamais le SIRET du titulaire. Un marché
  DECP est masqué quand un résultat de consultation a le même titulaire (nom sans forme juridique),
  le même montant au centime et une date à moins de 120 jours (`AwardService.alreadyShown`). Sans
  nom de titulaire (annuaire indisponible) ou sans montant, les deux lignes restent.

### Résultats lus dans les avis d'attribution

Chaque avis d'attribution BOAMP ou TED rattaché à une consultation donne ses titulaires
(`SourceNotice.awards`, enregistrés par `AwardService.recordFromNotice`, source `NOTICE`), un par
lot :

- **BOAMP eForms** : `efac:LotResult` « selec-w » → offre → soumissionnaire → organisation (nom,
  identifiant), montant `PayableAmount`, date `AwardDate`.
- **BOAMP MAPA** : `resultat/attribue/titulaire`, `montant`, `dateAttribution`.
- **BOAMP FNSimple** : texte libre ; le formulaire du BOAMP (titulaire sur la ligne avant
  « Montant ») ou une phrase (« attribué à X », « Titulaire : X »). Une autre tournure ne donne
  rien : le résultat se saisit alors à la main.
- **TED** : champs `winner-name`, `tender-lot-identifier`, `tender-value`, `winner-identifier`.

« Gagné » : identifiant commençant par le SIREN de l'entreprise, ou nom contenant sa raison
sociale. Un résultat confirmé à la main n'est jamais remplacé. Gagné, la consultation passe
« Attribué » ; perdu après une réponse envoyée, « Refusé ». Les avis collectés avant cette lecture
ont été relus une fois depuis la base au démarrage (`NoticeAwardsBackfill`).
- **Désactivation** : `decp.enabled=false`.

### Rapprochement entre sources

80 % des procédures françaises de TED sont aussi au BOAMP, avec le même identifiant de procédure
eForms (mesure du 12/10/2026 sur 1 460 procédures). Seul cet identifiant exact sert au
rapprochement : jamais une ressemblance de titre, d'acheteur ou de date.

- **TED après le BOAMP** (cas courant ; le BOAMP est collecté avant TED, `@Order`) : un avis TED
  sans consultation TED, dont la procédure est celle d'une seule consultation d'une autre source,
  n'en crée pas : il est ajouté à l'historique de cette consultation avec sa source
  (`SourceParser.defersToOtherSources`, TED seulement). Il ne la modifie jamais : ni champs, ni
  statut, ni identifiant de procédure ; le résultat « attribué » et le filtre des marchés
  attribués ne lisent que les avis de la source de la consultation, et un rectificatif BOAMP
  reste « le plus récent » face aux avis TED. Le bilan TED le compte en « mises à jour ».
- **Ambiguïté** : si la procédure est celle de plusieurs consultations d'autres sources, l'avis
  TED est mis de côté (« Procedure of several tenders of other sources »), sans consultation ni
  fusion.
- **TED avant le BOAMP** : la consultation TED existe déjà ; le BOAMP crée la sienne comme avant,
  et un rapprochement est proposé (`tender_match`, `SAME_PROCEDURE`, `PROPOSED`), visible sur
  les deux fiches (`matches`). Aucune fusion : la décision (et la reprise des données de GPE
  d'une fiche à l'autre) reste à faire par une personne.
- **Consultation absente du BOAMP** : TED crée sa consultation, filtrée par les critères de
  l'entreprise comme les autres.

`scripts/report-cross-source.sql` (lecture seule) liste les rapprochements proposés et les avis
TED mis de côté, avec les données de GPE de chaque côté. L'écran de validation des
rapprochements (confirmer, rejeter, fusionner de façon réversible) n'est pas encore fait.

### Doublons : décision humaine, fusion réversible

Écran : Paramètres → « Doublons à vérifier » (administrateurs), API `/api/duplicates` (V19,
`duplicate/DuplicateService`).

- **Groupes** : consultations non fusionnées qui partagent exactement un identifiant de
  procédure eForms. Chaque groupe explique pourquoi (citation d'un avis par un rectificatif, relu
  avec les règles actuelles) ; il est « certain » s'il compte deux consultations d'une même source
  dont l'une a été créée par un rectificatif citant l'autre, sinon « à vérifier ». La consultation
  proposée à la conservation : celle qui porte des données de l'équipe, sinon celle qui est citée.
- **Fusionner** : les avis et liens DCE du doublon passent sur la consultation conservée et sont
  appliqués selon les règles de la collecte (le dernier rectificatif de la source donne la date
  limite ; une consultation close seulement par échéance est rouverte si la date est à venir) ;
  les avis de la source sont réétiquetés comme relus aujourd'hui (rectificatif et non avis
  initial). Le doublon n'est pas supprimé : `tender.merged_into_id` le masque des listes et sa
  fiche renvoie vers la consultation conservée. Le statut, le commentaire et les suivis de l'équipe
  ne changent jamais. Refusée si les identifiants de procédure diffèrent ou si seul le doublon
  porte des données de l'équipe ; si les deux en portent, confirmation explicite obligatoire.
- **Ce ne sont pas des doublons** : la paire n'est plus proposée.
- **Trace et annulation** : chaque décision est gardée (`duplicate_decision` : motif, auteur,
  date). Une fusion garde l'état complet de la consultation conservée avant elle, les avis et liens
  déplacés et les étiquettes changées : l'annulation rend exactement l'état précédent. Elle est
  refusée si la consultation conservée a reçu un nouvel avis depuis (à vérifier à la main).
- **Lot** : `GET /api/duplicates/batch` donne l'aperçu des fusions des groupes certains sans
  donnée de l'équipe sur le doublon, avec un jeton ; `POST` avec ce jeton ne fait que ces
  fusions-là (refusé si les doublons ont changé depuis l'aperçu).

Essai sur une copie des données réelles (12/10/2026) : 96 groupes, 89 certains, 7 à vérifier ;
lot de 89 fusions puis 89 annulations : base identique à l'état initial (empreinte des
consultations, avis et liens). Cas 5155 / 7826 : après fusion, 5155 « Réponse envoyée »
conservée, date limite 16/10, deux rectificatifs dans l'historique, 7826 masquée ; annulation :
état identique.

Retour arrière de V19 : annuler toutes les fusions depuis l'écran, puis
`DROP TABLE duplicate_decision; ALTER TABLE tender DROP COLUMN merged_into_id;`. Sans cela, l'ancien
code fonctionne aussi sur un schéma en V19 (colonnes ajoutées seulement), mais montrerait de
nouveau les doublons fusionnés.

## Appels d'offres ajoutés à la main

`POST /api/tenders` crée un `tender` de source `MANUAL` (`Tender.manual`), sans notice ni lot, en
`TO_STUDY`, `retained` nul : pas d'analyse automatique. Il est exclu du filtre (`findToFilter`,
`FilterService.apply`) et de l'éligibilité (`findOutOfDate`, `countOutOfDate`) : aucune veille ni
récupération. Tout nouveau traitement de masse sur `tender` doit se poser la même question. La migration
V40 convertit les `dce_review` de V39 en appels d'offres `MANUAL` (`external_id` `review-{id}`) ; leurs
fichiers restent sous `reviews/{id}/`, les chemins étant stockés.

## Couleurs et icônes de l'interface

La couleur porte un sens, jamais un décor : indigo pour agir, vert pour ce qui est fait ou fiable, orange pour ce
qui demande un regard, rouge pour un danger ou une destruction (classe `danger`), gris pour le secondaire. Elle
accompagne toujours un texte ou une icône. Le texte courant reste de la couleur du texte. Aucun emoji ni symbole
texte : les marques viennent de `Icon`. Ni dégradé ni barre colorée au bord d'un bloc.

## Dossier de réponse

Paquet `response`, table `response_piece` (V41) : une pièce par `(tender_id, label_key)`, lue dans les
champs `application_documents` et `offer_documents` de la dernière analyse `DCE_SUMMARY` terminée, ou
ajoutée à la main. `PieceMatcher` propose d'après le libellé la catégorie de document de l'entreprise.
L'état (`MISSING`, `EXPIRED`, `TO_CHECK`, `READY`, `NOT_NEEDED`) est calculé à la lecture, sauf la
vérification, enregistrée et effacée quand ce qui est joint change. Le fichier déposé prime sur le document
de l'entreprise. Fichiers sous `responses/{tenderId}/{pieceId}/`, contrôlés par `FileTypeValidator`.
`EstimateExportService` n'est jamais appelé ici : son export contient les déboursés et les coefficients.

## Remplissage des formulaires du DCE

`FormDocument` (POI) trouve les emplacements d'un .docx : pointillés, ligne vide après un libellé, cellule vide, case
(champ Word ou caractère ¨ ou ☐). Un .doc passe d'abord par `OfficeConverter.toDocx`. Les emplacements après « sur
l'honneur », « signature », « acceptation de l'offre » sont verrouillés : ni envoyés à l'IA ni écrits. `FormService` envoie
les emplacements et les noms des valeurs connues ; l'IA répond CLE, TEXTE, COCHER, NE_PAS_COCHER, MANQUANT ou IGNORER. Pour
CLE le logiciel écrit la valeur : l'IA ne voit ni l'IBAN ni le SIRET (`CompanyProfile.formValues`, hors `snapshot`). Les
montants viennent du chiffrage validé du lot. Tables `response_form` et `response_form_field` (V42) ; source MANUAL jamais
écrasée. Relecture (V50) : `response_form.status` IN_PROGRESS (à la main), TO_VALIDATE (après l'IA), VALIDATED
(Word écrit, joint et pièce cochée ; champs, remplissage et aperçu refusés jusqu'à REOPEN) ou REJECTED (motif dans
`review_comment`, envoyé à l'IA comme `remarque_du_relecteur` ; une correction à la main repasse IN_PROGRESS).
`GET /api/administrative-forms[?tenderId=]` liste les pièces remplissables avec leur état (TODO sans formulaire),
`POST /api/response-pieces/{id}/form/review` porte VALIDATE, REJECT ou REOPEN. Limite : un emplacement mal repéré ou mal verrouillé reste possible sur un formulaire de mise en page inhabituelle,
d'où la relecture du Word généré.

## DCE : liens, fichiers et récupération future

Un lien vers une plateforme n'est pas un fichier : les deux sont séparés.

- **Liens** (`dce_link`, V18, `document/DceLink`) : chaque adresse où obtenir le DCE d'une
  consultation, telle qu'un avis la donne (profil d'acheteur, page du DCE, page de dépôt), avec
  la source de cet avis, la plateforme (hôte sans `www.`), le statut de récupération, les dates
  de première et dernière vue et de dernière tentative. Une adresse n'est gardée qu'une fois par
  consultation ; seules les adresses http(s) sont retenues. Enregistrées à la normalisation par
  `DceLinkService` pour chaque avis appliqué, y compris un avis TED ajouté à l'historique d'une
  consultation BOAMP (souvent l'adresse exacte du DCE, plus précise que le profil d'acheteur du
  BOAMP), sans modifier la consultation. V18 a repris l'adresse connue des consultations déjà
  collectées (6 100 au 12/10/2026).
- **Statuts** (`DceLinkStatus`, V23) : `AVAILABLE` (lien connu, rien de décidé : DCE à télécharger
  à la main), `NOT_ELIGIBLE`, `ELIGIBLE_PENDING`, `IN_PROGRESS`, `FETCHED`, `TEMPORARY_ERROR`,
  `PERMANENT_ERROR`, `LINK_UNAVAILABLE`, `ACCESS_REQUIRED` (compte, identification ou CAPTCHA :
  action manuelle), `AUTOMATED_ACCESS_NOT_AUTHORIZED` (consultation éligible, plateforme non
  autorisée), `STORAGE_LIMIT_REACHED`. V23 a converti `TO_FETCH` en `ELIGIBLE_PENDING` et `FAILED`
  en `PERMANENT_ERROR` (aucun lien ne les portait). L'éligibilité de la consultation est tenue à
  part (`tender_eligibility`) : le statut d'un lien dit ce qui a été fait, ou non, de ce lien.
- **Fichiers** : un DCE obtenu est une version de dossier (`dossier`, `document`), stockée dans
  `STORAGE_DIR` ; la base ne garde que les métadonnées (nom, type de pièce, taille, SHA-256,
  chemin, état de lecture, nombre de pages, texte page par page). `dossier.origin` (V18) dit
  comment il a été obtenu : `UPLOAD` (déposé par un utilisateur) ou `RETRIEVED` (récupéré
  depuis `dossier.dce_link_id`). Chaque nouveau dépôt est une nouvelle version ; les
  précédentes restent.
- **API** : `GET /api/tenders/{id}/dce-links` (liens, quelle que soit la source de la
  consultation) et `GET /api/tenders/{id}/dossiers` (fichiers). Un bouton de téléchargement ne
  doit exister que pour un document de dossier, jamais pour un lien.
- **Fiche consultation** : la section « Documents (DCE) » montre d'abord « Accès au DCE »
  (`components/DceLinks` : plateforme, avis qui l'indique, état, lien « Ouvrir la plateforme »),
  puis les dossiers déposés ou récupérés. L'historique des publications
  (`components/NoticeHistory`) indique la source de chaque avis et les consultations d'autres
  sources proposées comme identiques ; le badge « Modifiée par un rectificatif » ne compare que
  les avis de la source de la consultation.
- **Récupération automatique** : voir la section suivante. Aucune plateforme n'est autorisée et
  aucun connecteur réel n'existe : rien n'est téléchargé automatiquement.

## Veilles, éligibilité et récupération contrôlée des DCE

Six étapes séparées : collecte des avis (inchangée) ; conservation des liens (`dce_link`) ;
éligibilité de la consultation ; autorisation de la plateforme ; récupération éventuelle ; stockage
et lecture du dossier.

### Veilles (`alert`, V21, `/api/alerts`)

Une veille est une recherche enregistrée **personnelle** : son propriétaire est l'utilisateur
connecté (jamais un identifiant envoyé par l'interface) ; un autre utilisateur, administrateur
compris, reçoit 404 sur ses veilles. GPE n'a pas d'équipes : l'éligibilité des DCE est commune à
l'entreprise (voir plus bas). Critères (type `Alert` du frontend) : mots-clés, région, départements,
types de marché, types de travaux, préfixes CPV, montants minimum et maximum, active. Validation
serveur : nom de 1 à 100 caractères, au moins un critère, départements `01`–`95`, `2A`, `2B`,
`971`–`976`, région connue (`tender/Regions`), types de travaux de `ACTIVITY_LABELS`, CPV de 2 à 8
chiffres, montants positifs et minimum ≤ maximum. `GET` (avec `matchCount`, `newCount`,
`upcomingCount` pour les projets d'achat, comptés à part, `indeterminateCount`, `evaluating`), `POST`, `PUT` (critères et activation), `DELETE` (204),
`POST /{id}/viewed`. La liste des consultations accepte `alert=<id>` : les consultations qui
correspondent à une veille **de l'utilisateur**, selon la dernière évaluation. Supprimer une veille
ne supprime ni consultation, ni lien, ni fichier. Chaque changement incrémente `alert_revision`.

Sémantique (celle du contrat d'API) : tous les critères renseignés doivent être vrais ; dans un
critère, une valeur suffit (un mot-clé, un département…). Mots-clés cherchés comme pour les
critères de l'entreprise (`TextMatcher`, sans accents ni casse, début de mot), **sans les synonymes
métier** prévus par le contrat (non implémentés). La région et les départements se cumulent.

### Éligibilité (`tender_eligibility`, V22, `eligibility/EligibilityService`)

Une consultation est **éligible** si elle est ouverte (statut `ACTIVE`) et correspond à au moins
une veille **active** dont le propriétaire a un **compte actif** (`app_user.enabled`), de
n'importe quel utilisateur : GPE n'a qu'une équipe, l'entreprise (le statut des consultations est
partagé, les veilles sont personnelles), et les DCE sont gardés une fois pour toute l'entreprise.
Désactiver un compte ne change pas le champ `active` de ses veilles et ne supprime rien : elles
cessent seulement de compter, et comptent de nouveau à sa réactivation. Les critères de l'entreprise
(`tender.retained`) ne sont ni une condition ni modifiés. Évaluation par veille
(`filter/AlertMatcher`, qui réutilise `TenderFilter` sans en changer le comportement historique) :
un critère faux → ne correspond pas ; sinon une information absente de la consultation
(département, type de marché, CPV, montant) ou un critère non évaluable (**types de travaux** :
les consultations ne les portent pas encore) → indéterminé ; sinon → correspond. Résultat de la
consultation : `ELIGIBLE` si une veille correspond ; sinon `INDETERMINATE` si une veille est
indéterminée ; sinon `NOT_ELIGIBLE` (aucune veille active, aucune correspondance, consultation
close). Une seule ligne par consultation : plusieurs veilles donnent une seule éligibilité et une
seule récupération par lien. Le motif enregistré ne nomme pas les veilles (privées) ; la fiche
nomme seulement celles de l'utilisateur connecté.

Réévaluation : une éligibilité est périmée si la consultation a changé depuis (`tender.updated_at`)
ou si une veille a changé (`alert_revision`), ou si un nouveau lien est apparu. Les consultations
périmées sont évaluées par lots de `dce.eligibility.batch-size` (200), dans l'ordre des
identifiants, une transaction par lot, en tâche de fond, une évaluation à la fois : après chaque
collecte, après chaque changement de veille, et toutes les `dce.eligibility.sweep-interval` (10 min),
ce qui reprend aussi une évaluation arrêtée par un redémarrage. Réévaluer ne change rien
(idempotent). Charge : environ 9 000 consultations × nombre de veilles actives, en mémoire et sans
réseau ; aucune plateforme n'est contactée. Effet sur les liens (`DceQueueService`) : non éligible →
`NOT_ELIGIBLE` ; indéterminé → `AVAILABLE` avec le motif ; éligible → `ELIGIBLE_PENDING` si la
plateforme est autorisée, sinon `AUTOMATED_ACCESS_NOT_AUTHORIZED`. Un lien `IN_PROGRESS`,
`FETCHED`, `PERMANENT_ERROR`, `LINK_UNAVAILABLE` ou `ACCESS_REQUIRED` n'est jamais changé par une
évaluation : les fichiers récupérés restent quoi qu'il arrive aux veilles. Chaque **changement de
statut** est tracé (`dce_link_event`) ; une réévaluation qui garde le statut et n'en change que le
libellé met le libellé à jour sans nouvelle entrée, et une réévaluation sans changement n'écrit
rien dans l'historique. Premier calcul en production : environ une entrée par lien (7 400 liens
`AVAILABLE` → `NOT_ELIGIBLE` sans veille), puis seulement les changements.

Changement de compte (`UserService.update` publie `UserStatusChangedEvent`, traité après la
validation) : à la désactivation, seules les consultations dont l'éligibilité cite une veille active
du compte (correspondance ou indétermination) sont marquées périmées ; à la réactivation, les
consultations ouvertes (seules à pouvoir devenir éligibles) ; rien pour un compte sans veille active.
L'évaluation suit en tâche de fond, sans réseau.

### Autorisation des plateformes (`DcePlatformPolicy`)

`dce.retrieval.allowed-platforms` : plateformes (hôte sans `www.`, exactement comme
`dce_link.platform`, un sous-domaine se déclare à part) autorisées après accord écrit. **Vide par
défaut.** Une plateforme n'est utilisée que si elle est listée **et** qu'un `DceRetriever` la prend
en charge ; aucun connecteur réel n'existe, aucun repli : une adresse qui ressemble à un fichier
n'est pas une autorisation. Vérifié côté serveur à la mise en file et à nouveau juste avant chaque
récupération. `marches-publics.info`, `aws-achat.info`, `dl.aws-achat.info` (refus d'AW Solutions)
et `projets-achats.marches-publics.gouv.fr` (APProch, sans DCE) ne peuvent pas être listées : le
démarrage échoue.

Un connecteur HTTP utilise `SafeHttpFetcher` (Apache HttpClient 5, utilisé par lui seul : les
collecteurs gardent le client HTTP du JDK, `spring.http.clients.imperative.factory=jdk`) :

- avant chaque requête et chaque redirection (jamais suivie automatiquement, au plus
  `max-redirects`) : http(s) seulement, pas d'informations d'utilisateur, ports 80 et 443
  seulement, aucune adresse numérique ambiguë (`2130706433`, `0177.0.0.1`, `0x7f.1`, `127.1`…),
  et une adresse littérale IPv4 ou IPv6 vérifiée aussitôt ;
- **une seule résolution par connexion**, faite par le résolveur validant donné à HttpClient, qui
  se connecte exactement aux adresses qu'il a renvoyées : pas de seconde résolution indépendante
  entre le contrôle et la connexion (DNS rebinding) ; une adresse interdite dans la réponse refuse
  toute la réponse ; chaque nouvelle connexion (redirection, nouvelle requête) est revalidée ;
- adresses refusées : la machine, les réseaux privés et partagés (10/8, 172.16/12, 192.168/16,
  100.64/10), link-local (169.254/16, fe80::/10), multicast, documentation, tests de performance,
  réservées (0/8, 240/4…), IPv6 uniques locales (fc00::/7) et site-local, `::`, et toute adresse
  IPv4 portée par une IPv6 (`::ffff:`, compatible, NAT64 `64:ff9b::/96`, 6to4 `2002::/16`) selon
  l'IPv4 portée ; Teredo refusé ; en IPv6, seul l'unicast global (2000::/3) est accepté ;
- jamais de proxy, même configuré pour le système ; pas de cookies, pas de nouvelle tentative
  automatique ; délais de connexion et de lecture.

Limites restantes : la sécurité dépend de la résolution du système au moment de la connexion
(un serveur DNS qui ment de façon cohérente vers une adresse publique n'est pas détecté, ce qui
ne mène pas au réseau interne) ; une adresse publique d'un autre client du même hébergeur reste
joignable ; HTTPS vérifie le certificat du nom demandé (comportement de HttpClient) ; les
connecteurs futurs doivent utiliser ce client et aucun autre. Vérifié par des tests avec un DNS
simulé et un serveur local uniquement, aucun scénario réseau réel.

### File de récupération (`DceRetrievalWorker`)

Désactivée par défaut (`dce.retrieval.worker-enabled=false`). Regarde la file toutes les
`poll-interval` ; prend un lien `ELIGIBLE_PENDING` ou `TEMPORARY_ERROR` dont l'heure est venue
(verrou de ligne `FOR UPDATE SKIP LOCKED` puis `IN_PROGRESS` : jamais deux travailleurs sur le même
lien ; jamais une adresse déjà en cours pour une autre consultation), les consultations publiées le
plus récemment d'abord, au plus `concurrency` à la fois, sur ses propres fils (`dce-retrieval-*`),
jamais ceux des collectes. Juste avant : éligibilité et plateforme vérifiées de nouveau, espace
réservé dans le quota. Fichiers copiés dans `STORAGE_DIR/dce-tmp` en arrêtant le transfert au-delà
de `max-file-size` (500 Mo, total d'une récupération), validés par leur contenu, puis gardés comme
nouvelle version du dossier (`dossier.origin = RETRIEVED`, `dce_link_id`), lue comme un dépôt
(archives extraites avec les mêmes limites : 2 000 entrées, 2 Go décompressés, profondeur 3, chemins
hors du dossier refusés). Pas de nouvelle version si les documents sont exactement ceux de la
dernière (mêmes SHA-256, quel que soit le lien) ; un rectificatif qui change les documents en fait
une. Le dossier temporaire est toujours supprimé et la réservation libérée.

Erreurs : `AccessRequiredException` → `ACCESS_REQUIRED` ; `LinkUnavailableException` (404, 410) →
`LINK_UNAVAILABLE` ; fichier refusé, adresse refusée → `PERMANENT_ERROR` ; quota → `STORAGE_LIMIT_REACHED`
— aucun n'est retenté automatiquement. Erreur passagère → `TEMPORARY_ERROR`, nouvelle tentative
après `retry-delay` (10 min) doublé à chaque fois jusqu'à `max-retry-delay` (6 h), au plus
`max-attempts` (5) tentatives, puis `PERMANENT_ERROR`. Au démarrage : les liens laissés
`IN_PROGRESS` par un arrêt repassent en attente (la tentative compte), les réservations sans
récupération en cours sont libérées, `dce-tmp` est vidé ; **aucune récupération n'est lancée au
démarrage**. Un lien pris depuis plus de `lease` (30 min) est libéré de même. Nouvelle tentative
manuelle (`POST /api/dce-links/{id}/retry`, administrateurs) : seulement après une erreur, un lien
indisponible ou le quota, pour une consultation éligible et une plateforme autorisée.

### Quota de 3 Go (`DceStorageQuota`)

`dce.retrieval.quota=3000000000B` : 3 000 000 000 octets pour **les seuls DCE récupérés** (fichiers
reçus, archives et fichiers extraits : `dossier.stored_bytes`, V23) et les récupérations en cours
(`dce_storage_reservation`). Ce n'est ni une limite du disque ni des dossiers déposés à la main. Une
récupération réserve `max-file-size` avant de commencer ; la vérification et la réservation se font
sous un verrou consultatif PostgreSQL, donc plusieurs travailleurs, même dans plusieurs processus,
ne dépassent jamais ensemble le quota. Après extraction, l'espace réellement écrit est vérifié de
nouveau ; s'il dépasse, rien n'est gardé et le lien attend (`STORAGE_LIMIT_REACHED`) une place
libérée à la main ou un quota plus grand. Rien de déjà gardé n'est supprimé pour faire de la place.

### Type réel des fichiers (`FileTypeValidator`)

Par la signature binaire, jamais par le nom ni par le `Content-Type` : PDF (terminé par `%%EOF`),
ZIP et formats Office ouverts, OLE (Office 97), RTF, 7z, RAR, PNG, JPEG, TIFF, DWG. Refusés : page
web (connexion, formulaire de retrait), fichier vide, format inconnu, PDF tronqué, ZIP illisible,
ZIP au-delà des limites de l'extraction ou contenant un chemin interdit, extension contraire au
contenu (un nom sans extension connue prend celle du contenu). Le SHA-256 est calculé sur le contenu
validé.

### Interface

Fiche consultation (`DceLinks`) : éligibilité et motif, veilles de l'utilisateur concernées, pour
chaque lien la plateforme (autorisée ou non), le statut et son motif, la dernière tentative, le
nombre de fichiers récupérés, l'action manuelle à faire, l'historique ; toujours « Ouvrir la
plateforme », jamais de bouton de téléchargement automatique. Paramètres → Récupération des DCE
(`DcePanel`, `/api/dce/summary`, `/api/dce/events`, administrateurs) : consultations éligibles,
non éligibles, indéterminées ; DCE en attente, récupérés, action humaine, accès non autorisé,
erreurs ; espace utilisé, réservé et quota ; derniers changements d'état avec « Relancer ». Mes
veilles : branché sur le backend (`alerts` retiré de `NOT_IN_BACKEND`), avec les consultations
indéterminées et le recalcul en cours.

### Configuration

| Propriété | Défaut | Rôle |
|---|---|---|
| `dce.eligibility.batch-size` | 200 | Consultations par transaction |
| `dce.eligibility.sweep-interval` | 10m | Recherche des éligibilités périmées |
| `dce.eligibility.auto-evaluation` | true | Évaluations automatiques (désactivées dans les tests seulement) |
| `dce.retrieval.allowed-platforms` | (vide) | Plateformes autorisées après accord écrit |
| `dce.retrieval.worker-enabled` | false | Travailleur de la file |
| `dce.retrieval.concurrency` | 2 | Récupérations simultanées |
| `dce.retrieval.poll-interval` | 30s | Regard sur la file |
| `dce.retrieval.max-attempts` | 5 | Tentatives avant échec définitif |
| `dce.retrieval.retry-delay` / `max-retry-delay` | 10m / 6h | Attente entre tentatives |
| `dce.retrieval.lease` | 30m | Libération d'un lien abandonné |
| `dce.retrieval.max-file-size` | 500MB | Taille maximale d'une récupération |
| `dce.retrieval.quota` | 3000000000B | Quota des DCE récupérés, en octets |
| `dce.retrieval.connect-timeout` / `read-timeout` / `max-redirects` | 10s / 60s / 5 | Connecteurs HTTP |

Migrations : V21 (`alert`, `alert_revision`), V22 (`tender_eligibility`), V23 (statuts sur 40
caractères et conversion, colonnes de file de `dce_link`, `dce_link_event`, `dossier.stored_bytes`,
`dce_storage_reservation`), toutes additives sauf la conversion des deux anciens statuts ; retour
arrière écrit en tête de chaque fichier. Testées sur base jetable (Testcontainers) et, pour V23, sur
un schéma isolé à partir de V22 avec liens, dossiers et documents (`DceMigrationTests`).

Mise en service (avec accord) : sauvegarde vérifiée ; reconstruction du backend (V20 à V23
appliquées au démarrage) ; au premier passage, l'éligibilité de toutes les consultations est
calculée (environ 9 000, sans réseau) : sans veille, toutes sont `NOT_ELIGIBLE` et chaque lien
reçoit un événement. Aucun téléchargement tant que `allowed-platforms` est vide. Ajouter une
plateforme exige : accord écrit précisant le périmètre, un `DceRetriever` dédié et testé, son ajout
à la liste, puis `worker-enabled=true`.

## Sécurité

- **Avant toute mise en réseau** : mots de passe propres à l'installation dans `.env` (le premier administrateur n'est pas
  créé avec celui de l'exemple), HTTPS par un reverse proxy, `SESSION_COOKIE_SECURE=true`, puis `APP_BIND`.
- Navigateur : en-têtes de `frontend/next.config.ts` (rien d'extérieur n'est chargé, aucune mise en cadre) ; le
  redimensionnement d'images de Next.js, ouvert sans compte, est coupé.
- Programmes qui lisent les fichiers reçus (LibreOffice, Tesseract, libheif) : `document/ExternalProgram` leur retire
  l'environnement du serveur, donc les clés et les mots de passe. Conteneurs sans privilèges (`cap_drop`).
- Mises à jour : `npm audit` dans `frontend`, et la version de Spring Boot dans `backend/pom.xml`, chaque mois.

## Sauvegarde et restauration

Le service `backup` (image PostgreSQL) sauvegarde une fois par jour, à `BACKUP_TIME` (heure de
Paris) ou, si l'ordinateur était éteint ou en veille à cette heure, dès qu'il fonctionne de
nouveau (vérification toutes les 10 minutes, `BACKUP_CHECK_EVERY`) :

- la base : `database_AAAA-MM-JJ_HHMM.dump` (format `pg_dump` personnalisé) ;
- les fichiers déposés : `files_AAAA-MM-JJ_HHMM.tar.gz`.

Une machine qui reste éteinte ne fait aucune sauvegarde : vérifier régulièrement la date de la
dernière (`ls backups`). Les sauvegardes quotidiennes de la base de plus de `BACKUP_KEEP_DAYS`
jours sont supprimées, et seules les 3 dernières copies des fichiers déposés sont gardées ; une sauvegarde nommée autrement (par exemple `database_avant-ted_…`, faite avant un
déploiement) n'est jamais supprimée automatiquement. `BACKUP_DIR` doit être
un dossier copié hors du serveur (partage réseau, dossier synchronisé, copie nocturne) : une
sauvegarde restée sur le serveur ne protège pas d'une panne de disque.

Sauvegarde immédiate :

```bash
docker compose exec backup sh /scripts/backup.sh
```

Restauration :

```bash
docker compose stop backend
docker compose exec backup sh /scripts/restore.sh 2026-10-03_0200
docker compose start backend
```

La restauration remplace la base et les fichiers par ceux de la sauvegarde. La tester au
moins une fois avant la mise en service (critère de recette).

Suivi : `docker compose logs backup` affiche chaque sauvegarde et les échecs
(`BACKUP FAILED`).

## Cycle de vie des données

```
Source (BOAMP : API open data, un jour de parution à la fois)   SourceConnector (BoampConnector → BoampClient)
  → avis bruts, JSON intact                             raw_notice, unique (source, external_id)
  → format commun                                       SourceParser (BoampNoticeParser) → SourceNotice
  → création ou rattachement à la consultation          collect/NormalizationService, par source
  → consultations, lots, historique des avis            tender (unique source, external_id), lot, tender_notice
  → critères de l'entreprise, clôture des échéances     filter/FilterService, tender/TenderLifecycleService
```

Orchestration : `collect/CollectService`, déclenché par `CollectScheduler` (`collect.cron`, 7 h et
13 h les jours ouvrés : chaque source active l'une après l'autre), par le bouton des paramètres
(toutes les sources actives) ou par `POST /api/collect-runs?source=BOAMP&since=AAAA-MM-JJ`
(administrateur, `scripts/import-boamp.sh`). Une seule collecte à la fois par source. Une source
jamais collectée commence `collect.initial-days` jours en arrière (7).

- **Doublons** : un avis BOAMP (`idweb`) n'est stocké qu'une fois (`INSERT … ON CONFLICT DO
  NOTHING`), une consultation qu'une fois par (source, identifiant de l'avis initial), un avis
  n'est rattaché qu'une fois. Les contraintes d'unicité sont dans PostgreSQL ; réimporter une
  période ne crée rien.
- **Mises à jour** : le BOAMP ne modifie pas un avis publié, il publie un nouvel avis lié à
  l'initial. Un rectificatif change la date limite, un rectificatif complet les informations
  qu'il donne (une information absente n'efface jamais la précédente) ; l'avis le plus récent
  prévaut, les dates annoncées restent dans l'historique des publications. Une attribution
  clôt la consultation, une annulation l'annule.
- **Données de GPE** : l'import n'écrit que les informations publiées. Le statut de l'équipe, son
  commentaire, les suivis (`tender_follow`), les DCE déposés et les analyses ne sont jamais
  modifiés par un import. Une nouvelle consultation commence au statut « Nouveau ».
- **Rien n'est supprimé** : une consultation passe à `CLOSED` (date limite dépassée ou
  attribution) ou `CANCELLED` et reste consultable dans les Archives.
- **Avis en attente** : un rectificatif ou une attribution dont l'avis initial n'a pas été
  collecté est mis de côté (« Initial notice not collected ») et appliqué dès que cet avis
  initial est importé, par exemple par un chargement initial plus ancien. Les avis liés lus par
  le parseur sont conservés dans `raw_notice.linked_ids` : la reprise ne relit pas le format de
  la source. Un avis relu (reprise, rejeu) reste rattaché à sa consultation.
- **Rectificatif avant l'avis initial** : un rectificatif complet peut être reçu avant son avis
  initial ; il crée alors la consultation. L'identifiant de l'avis initial, cité par le
  rectificatif (`linked_ids`, même source), permet ensuite de rattacher l'avis initial à cette
  consultation sans créer de doublon : il ne fait que compléter les informations absentes et
  donne la date de publication. Les doublons créés avant ce correctif ont été fusionnés par la
  migration V14 (13 paires), qui refuse et signale toute paire non conforme.
- **Limite connue** : une chaîne de rectificatifs complets reçus dans le désordre (un rectificatif
  qui en cite un autre, plus ancien, reçu après lui) donne encore deux consultations ; 3 cas
  laissés en l'état par V14, sans statut, suivi ni DCE.
- **Erreurs** : un avis sans identifiant est écarté sans arrêter la collecte ; un avis illisible
  est noté en erreur et retenté à la collecte suivante. Si une source ne répond pas (délais
  `spring.http.clients.*`) ou renvoie une erreur serveur (5xx), la requête est refaite une seule
  fois après `collect.retry-delay` (10 s, `collect/HttpRetry`) ; un refus (4xx) n'est pas répété.
  Si l'échec persiste, la collecte de cette source échoue sans avancer son point de départ : la
  suivante reprend les mêmes jours. Aucune boucle de reprise.
- **Bilan** : chaque collecte enregistre dans `collect_run` (V15) ses avis reçus, nouveaux,
  déjà connus (doublons ignorés), écartés sans identifiant, les consultations créées et mises à
  jour, les avis ignorés et en erreur, son début et sa fin (normalisation comprise). La
  normalisation reprend aussi les avis de la source laissés en attente par les collectes
  précédentes. Les collectes antérieures à V15 ont ces compteurs à 0 (leur bilan est dans les
  journaux). La même ligne est écrite dans les journaux : `BOAMP import finished in … s: …`.
  `GET /api/collect-runs/sources` donne pour chaque source son mode d'accès, si elle est
  collectée, sa dernière collecte et sa dernière collecte réussie.

## Journaux

- Collectes : Paramètres → Journal de collecte (état de chaque source : dernière tentative,
  dernière réussite, publications couvertes, prochaine collecte, dernière erreur, retard en heures
  ouvrées ; puis chaque collecte avec son bilan) et bandeau d'alerte de retard sur toutes les pages ;
  détail : `docker compose logs backend | grep -E "import|catch"`.
- Analyses : Paramètres → Analyses par IA (statut, modèle, tokens, coût, erreurs) et qualité
  par information à partir des décisions des utilisateurs.
- Journal technique : `docker compose logs backend`.

## Tests

```bash
cd backend && ./mvnw test        # Docker doit tourner (Testcontainers)
cd frontend && npm run lint && npx tsc --noEmit
```

Les règles où une erreur serait silencieuse sont couvertes par des tests automatisés :
filtrage, normalisation, rattachement des rectificatifs, lecture des documents, vérification
des citations, lecture de la réponse de l'IA.

Sans JDK ni Node sur la machine, les mêmes commandes tournent dans des conteneurs :

```bash
docker run --rm -v "$PWD/backend:/app" -v "$HOME/.m2:/root/.m2" \
  -v /var/run/docker.sock:/var/run/docker.sock -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  -w /app eclipse-temurin:21-jdk ./mvnw -B test
```

Analyse par IA, sans clé ni appel réel (fournisseur simulé par Mockito) :

| Classe de test | Ce qui est vérifié |
|----------------|--------------------|
| `AnalysisWithoutProviderTests` | Démarrage sans clé ni fournisseur, état `DISABLED` affiché, demande refusée, aucune ligne créée, demande en attente close au démarrage, configuration sans secret |
| `AnalysisTransmissionTests` | Clé et IA activée mais envoi non autorisé : rien n'est envoyé, même pour un dossier retenu lu |
| `AnalysisGateTests` | Ordre des conditions, choix du fournisseur, plafond mensuel, validation des réglages, délai de reprise avec jitter |
| `AnalysisApiTests` | Analyse d'un dossier retenu, réutilisation d'une même empreinte, réponse illisible, validation humaine, journal et coût |
| `AnalysisQueueTests` | Reprise des erreurs temporaires, clé refusée jamais retentée ni affichée (réponses et journaux), un appel à la fois, reprise après arrêt sans appel au démarrage, annulation, nouvelle analyse après changement de grille, séparation des consultations, nombre de pièces, droits sur chaque route |
| `AnswerReaderTests`, `AnswerCheckerTests`, `CitationVerifierTests`, `ExtractionGridTests` | Réponse mal formée, champs inconnus, absence sans invention, contradictions, preuves et pages, schéma JSON |
| `ProviderIsolationTests`, `SecretRedactorTests` | Aucun SDK ni fournisseur réel, contrat confiné au package, masquage des clés |
| `TextFileExtractorTests`, `DocumentApiTests` | TXT, HTML sans chargement distant, PDF illisible, format inconnu, PDF scanné (OCR) |

## La boîte de questions

`lib/ask.ts` comprend la phrase par règles, sans IA : chaque règle retire du texte ce qu'elle
reconnaît (dates, montants, domaines, lieux) et ce qui reste est cherché mot à mot.
`services/askApi.ts` interroge ensuite les API des listes existantes. Une phrase mal comprise se
corrige en ajoutant son cas à `lib/ask.test.ts` (`npm test`), puis la règle.
