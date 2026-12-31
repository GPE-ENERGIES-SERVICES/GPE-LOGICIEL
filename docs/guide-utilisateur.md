# Guide utilisateur

L'outil repère les appels d'offres publics qui correspondent à l'entreprise, lit leurs
documents et présente une fiche de synthèse dont chaque information renvoie à sa source. Il
aide à décider ; la décision reste humaine.

## Parcours

Le menu de gauche donne accès au Tableau de bord, puis à deux sections : **Appels d'offres** (Tous
les appels d'offres, Mes suivis, Mes veilles, Marchés attribués, Archives) et **Chiffrage**
(Chiffrages, Tarifs fournisseurs) et **Mémoire technique** (Mémoires, Bibliothèque), puis
**Entreprise**. Pour les administrateurs s'ajoutent
**Supervision** (doublons à vérifier, en premier, avec leur nombre dans le menu ; journal de collecte ;
récupération des DCE ; journal et qualité des analyses IA) et **Paramètres** (comptes utilisateurs,
critères de filtrage, configuration de l'IA).

**Entreprise** rassemble les informations de GPE, consultables et modifiables par tous : identité et interlocuteurs, activités et compétences, personnel et habilitations,
matériel, certifications, références, documents administratifs et économie (coûts horaires, TVA et
coefficients des chiffrages, autres paramètres). La vue d'ensemble liste ce qui a expiré ou expire
dans les 60 jours (documents, certifications, habilitations, contrôles du matériel). Un document se
remplace en déposant le nouveau fichier puis en mettant à jour ses dates ; l'ancien reste en
historique.

Les dates des documents, certifications et habilitations se remplissent seules : déposez le fichier, le logiciel y lit
la date et la fin de validité (un scan ou une photo passe par la reconnaissance de texte, sans IA). « lu dans le
fichier » montre au survol la phrase d'origine. Quand le document ne dit pas quand il finit, le Kbis compte 3 mois et
l'attestation de vigilance URSSAF 6 mois : « durée habituelle, à vérifier ». Une fin saisie à la main sur un premier
fichier est gardée ; un fichier de remplacement met les dates à jour. Le chiffre à côté d'**Entreprise** dans le menu
compte ce qui a expiré ou expire bientôt.

**Paramètres › Notifications** : chacun choisit d'être prévenu avant l'échéance (15, 30, 60 ou 90 jours avant, puis
7 jours avant, puis à l'expiration) et l'adresse d'envoi. Pour les veilles, les jours d'envoi se cochent sur chaque veille.
Dans les mots-clés d'une veille, les guillemets cherchent le mot exact : « "PV" » ne trouve pas « PVC ». Rien ne part quand il n'y a rien de nouveau. « Envoyer un mail d'essai » vérifie que tout marche.

1. **Tableau de bord** : vos appels d'offres à rendre (« À analyser » ou « En préparation ») avec ce
   qu'il reste à faire, les nouveautés de vos veilles (un clic ouvre leurs résultats) et votre travail
   en cours.
   Dans le menu, un clic sur le titre d'une partie (Appels d'offres, Chiffrage…) la déplie ou la replie.
2. **Appels d'offres** : les consultations en cours. Les onglets :
   - **Nouveaux** : retenues par le filtre, sans décision ;
   - **À traiter** : à analyser ou en préparation ;
   - **Tous** : toutes les consultations en cours, sauf celles hors critères sans décision ;
   - **Écartés** : écartées par un utilisateur ;
   - **Hors critères** : écartées par le filtre, à consulter pour vérifier que le filtre ne fait
     pas disparaître de bons marchés.

   Les consultations suivies et les consultations passées ont leurs propres rubriques (Mes suivis,
   Archives).

   Chaque ligne donne l'essentiel : étoile de suivi, acheteur, lieu, code postal et distance,
   travaux, type de marché, lots, procédure, montant, dates, jours restants, pertinence et statut
   (modifiable sur place).
   Les jours restants sont en rouge à moins de 3 jours, en orange à moins de 7 jours, et
   « Date limite dépassée » ensuite ; la même règle s'applique sur la fiche et le tableau de bord. Survoler « Retenu » ou « Hors critères »
   affiche la raison donnée par le filtre.

   La **recherche** porte sur l'objet, la référence, l'acheteur, la description, la ville, le code
   postal, le type de marché, le type de travaux et les codes CPV, sans tenir compte des
   majuscules ni des accents ; tous les mots saisis doivent être trouvés, en début de mot. Les
   synonymes du métier sont pris en compte : « panneaux solaires » trouve les consultations
   photovoltaïques, « bornes de recharge » celles d'IRVE, « CVC » le chauffage et la
   climatisation. Les compteurs des onglets suivent la recherche : un résultat rangé dans un autre
   onglet reste visible.

   Les **filtres**, sous la recherche, se combinent entre eux et avec la recherche : type de
   travaux, type de marché, région, départements, ville ou code postal, distance du siège,
   procédure, statut, date limite, publication, montant minimum et maximum, lots. Une liste
   s'applique dès qu'on la change ; un champ saisi s'applique avec Entrée ou « Appliquer ». Le
   nombre de filtres actifs est affiché, « Effacer les filtres » les retire tous. Un montant non
   indiqué ne masque pas une consultation.

   Le **tri** se choisit au-dessus du tableau : date limite (la plus proche par défaut ; les
   dates dépassées passent alors après les appels d'offres encore ouverts), publication,
   pertinence, montant ou distance. On peut afficher 20, 50 ou 100 lignes par page.

   Dès qu'une recherche ou un filtre est actif, « Enregistrer comme veille » ouvre une nouvelle
   veille pré-remplie avec ces critères.
3. **Mes veilles** : une veille est une recherche enregistrée (mots-clés, région, départements,
   type de marché, types de travaux, codes CPV, montant). Ses critères se combinent ; parmi les
   mots-clés, un seul suffit, synonymes compris. Chaque veille indique le nombre de consultations
   en cours qui lui correspondent et le nombre de celles publiées depuis votre dernière visite.
   Les AO à venir (projets pas encore publiés) sont comptés à part et ne partent pas par mail.
   « Voir les résultats » ouvre la liste des appels d'offres avec les critères de la veille, les
   plus récents d'abord, et remet le compteur des nouvelles consultations à zéro. Une veille peut
   être modifiée, désactivée ou supprimée.
4. **Mes suivis** : les consultations que vous suivez avec l'étoile ☆, en cours ou passées (une
   consultation close porte la mention « Clos »). Les onglets les rangent par statut, avec leur
   nombre ; on peut y chercher, trier et changer le statut. Retirer l'étoile retire la
   consultation de cette rubrique.
5. **Archives** : toutes les consultations passées (closes, attribuées, sans suite ou annulées),
   les plus récentes d'abord. Pour chacune : publication, montant estimé, résultat, attributaire
   et montant attribué lorsqu'ils sont connus, et la mention « Réponse envoyée » si l'équipe avait
   répondu. Recherche et filtres : année de publication, résultat, type de travaux, type de
   marché, région, départements, ville ou code postal, acheteur, montant.
6. **Marchés attribués** : les résultats des avis d'attribution, une ligne par lot : marché,
   acheteur, lieu, travaux, attributaire, montant attribué, date d'attribution et nombre d'offres
   reçues. Au-dessus du tableau : le nombre d'attributions, d'attributaires différents et le
   montant total attribué. Un clic sur un attributaire affiche tous ses marchés. Filtres : année,
   type de travaux, type de marché, région, départements, ville ou code postal, acheteur,
   attributaire, montant.
7. **Fiche** : ouvrir une consultation. L'en-tête résume l'essentiel (acheteur, référence, lieu,
   type de marché, travaux, procédure, publication, date limite et jours restants, statut) ; les
   sections suivent : informations principales, objet, lots (avec leur total et, pour une
   consultation attribuée, l'attributaire de chaque lot), critères d'attribution et leur
   pondération, informations importantes (visite et sa date, documents demandés, qualifications,
   certifications, conditions particulières), documents du DCE, plateforme de dépôt, suivi,
   analyse du DCE et historique des publications dans l'ordre chronologique (un rectificatif qui
   change la date limite est signalé). Avant même le DCE, elle montre tout ce que dit l'avis publié : visite du site,
   contenu de chaque lot, critères et pondération lot par lot, durée, conditions, pièces demandées et contacts.
   Une information absente de l'avis n'est pas affichée ou est
   signalée comme non indiquée. « Retour aux résultats » ramène à la page d'où la fiche a été
   ouverte, avec sa recherche, ses filtres, son tri et sa page.
8. **Dépôt du DCE** : télécharger le dossier sur la plateforme de l'acheteur, puis le déposer
   dans la section « Documents (DCE) » (archive ZIP ou fichiers). Chaque dépôt crée une
   nouvelle version. Chaque pièce (RC, CCAP, CCTP, AE, DPGF, BPU, DQE, plans…) peut être ouverte
   ou téléchargée. Vérifier son type et le corriger si besoin : l'analyse se fonde sur le
   règlement de consultation. Dans la liste, « DCE : n documents » signale un dossier déjà déposé.
   Une fois le dossier lu, « Rechercher dans les documents » trouve les pages qui contiennent les
   mots cherchés (synonymes du métier compris) : document, page et extrait, avec un lien qui ouvre
   le document à la bonne page. Seul le texte lu dans les PDF et les documents Word est couvert.
9. **Analyse** : **pas encore disponible** : l'analyse par IA est préparée mais désactivée
   tant que l'entreprise n'a pas choisi et configuré un fournisseur ; la fiche l'indique et les
   documents restent consultables. Une fois activée, pour un appel d'offres retenu, l'analyse
   démarre seule à la fin de la lecture et prend quelques minutes. Pour un appel d'offres écarté
   par le filtre, utiliser « Lancer l'analyse ». Une analyse en attente peut être annulée.
10. **Vérification** : sur la fiche de synthèse, cliquer sur le ✓ ou l'étiquette à côté d'une valeur
   affiche sa source, l'extrait cité et les boutons Valider, Corriger et Rejeter. Vérifier les
   informations importantes, puis « Valider la fiche ».
11. **Statut et suivi** : le statut est partagé par toute l'équipe : Nouveau, À analyser, En
   préparation, Réponse envoyée ou Écarté. Il se change directement dans la liste, ou dans la
   section « Suivi » de la fiche avec un commentaire. L'étoile ☆ sert à suivre un appel d'offres :
   ce suivi est personnel et retrouvé dans l'onglet « Mes suivis ».

## La boîte de questions

Le bouton « Poser une question », en bas à droite de chaque page, répond à une phrase écrite
normalement : « AO photovoltaïques dans le 13 avant fin janvier », « prix prise RJ45 »,
« chiffrage Istres », « où je change mon mot de passe ? ». Elle fonctionne par mots-clés, sans IA
et sans rien dépenser.

- Au-dessus des résultats, « J'ai compris » rappelle les critères retenus : lieu, domaine, date,
  montant, et les mots cherchés tels quels. À vérifier si le résultat surprend.
- « et dans le 83 ? » complète la question précédente.
- Pour le travail en cours : « qu'est-ce qu'on doit rendre cette semaine ? », « quels AO finissent
  bientôt et on n'a rien décidé ? », « qu'est-ce qu'il manque pour Eyragues ? », « quels chiffrages
  ne sont pas finis ? », « quels AO en préparation n'ont pas de chiffrage ? ».
- Pour la mémoire de l'entreprise : « on a déjà eu affaire à Miramas ? », « à combien on a déjà vendu
  une prise RJ45 ? », « nos attestations sont à jour ? ».
- Les résultats sont ceux des listes du logiciel ; « Voir toute la liste » les ouvre avec les mêmes
  filtres. Si rien ne correspond aux critères de l'entreprise, elle dit ce qui existe en dehors.
- Elle ne lit pas le contenu des DCE et ne raisonne pas : elle retrouve.

Elle se masque dans Paramètres › Préférences, pour ce navigateur seulement.

## Suivre un travail de l'IA

Chaque fois que vous lancez l'IA, elle attend 3 secondes : « Annuler » l'arrête avant tout envoi, sans aucun coût.

Un travail lancé continue sur le serveur quand on change de page. En bas à gauche de l'écran, une barre montre où il en
est, puis « terminé » avec un lien vers le résultat. Rien ne s'affiche sur la page qui montre déjà ce travail.

La lecture d'un DCE déposé s'y affiche aussi. L'analyse, payante, ne part que si on clique sur « Lancer l'analyse ».

**Paramètres › Notifications** : l'ordinateur prévient aussi quand un travail se termine pendant qu'on est sur une autre
fenêtre, tant que le logiciel reste ouvert dans le navigateur (autorisation demandée une fois ; hors de `localhost`, il
faut une adresse en https).

Si la connexion coupe, le travail continue et l'avancement revient avec elle. S'il s'est vraiment arrêté (l'IA ne répond
plus, le serveur redémarre), la barre dit pourquoi et propose « Reprendre » :

- mémoire : seules les parties qui manquent sont écrites, les autres sont gardées ;
- guide de rédaction : les mémoires déjà lus ne sont pas relus ;
- analyse du DCE, pré-chiffrage, relecture : la demande est renvoyée en entier, car l'IA y répond en une seule fois.

Le même travail ne peut pas être lancé deux fois en même temps.

## Quand quelque chose ne marche pas

Une page qui plante laisse la place à un message clair, le menu reste utilisable, et les administrateurs sont prévenus :
un chiffre sur « Paramètres », la liste dans Supervision › Pannes, et un mail si une boîte d'envoi est configurée. Les
pannes du serveur y sont aussi. « Réglé » les retire ; elles reviennent si elles se reproduisent.

## Les paramètres

- **Mon compte** : changer son mot de passe (l'actuel est vérifié d'abord), activer la double
  vérification (un code envoyé par mail, à taper après le mot de passe), déconnecter les autres
  ordinateurs.
- **À la connexion** : après trois mots de passe faux, l'adresse est bloquée 15 minutes. « Mot de passe
  oublié ? » envoie un lien valable 30 minutes pour en choisir un nouveau. Un administrateur peut aussi
  donner un mot de passe provisoire : cela débloque le compte et coupe sa double vérification.
- **Préférences** : thème, menu, boîte de questions, page affichée après la connexion.
- **Utilisateurs et droits** (administrateurs) : la liste des comptes ; chacun se modifie dans sa
  fenêtre (nom, rôle, plafond IA, mot de passe provisoire, désactivation). Un compte désactivé est
  déconnecté partout tout de suite.
- **Collecte** (administrateurs) : couper ou activer une source, changer les critères après avoir vu
  combien d'appels d'offres arriveraient ou partiraient.
- **Intelligence artificielle** (administrateurs) : pause, plafond du mois, test gratuit de la clé.

## Ajouter un appel d'offres absent de la veille

Si vous ne trouvez pas un appel d'offres, le menu « Nouvel AO » le crée avec son nom, et
si vous les connaissez son acheteur et sa date limite. Il s'ouvre sur la même page que les autres : DCE à
déposer, fiche IA, analyse financière, chiffrage et mémoire. Il est classé « À analyser » et marqué
« Ajouté manuellement ». Il ne passe ni par les filtres ni par les veilles. Sans avis publié, la date limite lue dans le DCE n'est comparée à aucune autre.

## Le dossier de réponse

C'est la dernière étape d'un appel d'offres, dans l'onglet « Dossier de réponse » de sa page ; le menu
« Dossiers de réponse » liste ceux en préparation. Il rappelle où en sont la fiche IA, le chiffrage et le
mémoire, sans bloquer : vous avancez dans l'ordre que vous voulez.

« Préparer le dossier » reprend les pièces de candidature et d'offre lues par la fiche IA (une valeur
rejetée est ignorée, une valeur corrigée est reprise corrigée) et propose pour chacune le document de
l'entreprise qui correspond (Kbis, assurance, attestations, certificat, bilan, charte de sécurité, moyens humains et matériels, réalisations). C'est une proposition :
vous pouvez renommer la pièce, choisir un autre document, déposer votre fichier, qui passe alors avant le
document proposé, ou la marquer « non concernée ». Relancer la préparation ajoute seulement les pièces
nouvelles et ne change jamais ce que vous avez modifié.

Une pièce est **prête** quand un fichier est joint et que vous avez coché « Vérifiée » ; changer le fichier
ou le document enlève la coche. Un document expiré est signalé. Le ZIP contient les fichiers joints, rangés
en Candidature et Offre ; avant le téléchargement, une fenêtre récapitule ce qui manque ou n'est pas validé. L'export du chiffrage, qui
contient vos coûts, n'en fait jamais partie : reportez vos prix sur le bordereau de l'acheteur et déposez-le.
Les formulaires du DCE (DC1, DC2, acte d'engagement, déclarations, attestation de visite, cadre de réponse, fiche
de liaison…) se remplissent dans l'onglet **Administratif** de l'appel d'offres, si le DCE les donne en Word ; le
menu « Administratif » les range par appel d'offres, avec leur état (à faire, en cours, à valider, validé,
refusé) et, dans le menu, le nombre à valider. Pour chacun, lisant le formulaire Word du DCE : « Remplir à la main », ou
« Déléguer à l'IA ». Avec l'IA, chaque valeur affiche sa source : Entreprise ou Chiffrage (recopiée telle quelle par le
logiciel), « IA : à vérifier », ou « Manquant » avec ce qu'il faut fournir ; le formulaire attend alors votre décision.
**Valider** écrit le Word, le joint à la pièce et la coche « Vérifiée » ; le formulaire est verrouillé jusqu'à « Rouvrir ».
**Refuser** demande pourquoi : corrigez à la main, ou relancez l'IA, qui lit votre remarque. Relancer l'IA ne change
jamais vos modifications ; « Aperçu Word » génère le document sans valider. Un formulaire par lot : ajoutez une pièce
pour chaque lot. Le montant vient du chiffrage validé du lot. Les
déclarations sur l'honneur, le lieu, la date et la signature restent à compléter sur le document. Le mémoire s'exporte en Word depuis sa page (« Exporter en Word ») : ce qui reste à rédiger y est signalé
entre crochets ; relisez-le, puis déposez sa version finale. La signature et le dépôt restent de votre côté.

## L'aide à la décision

La même analyse que la fiche IA donne un avis (GO, GO sous conditions, NO-GO ou infos insuffisantes),
affiché en haut de l'appel d'offres. Ce qui l'explique est rangé dans la fiche IA :

- **En un coup d'œil** : l'avis en une phrase et vos boutons « On y va (GO) » / « On passe (NO-GO) » ;
- **Atouts et risques** : au plus trois raisons d'y aller et trois de renoncer, marquées « Confirmé »,
  « À vérifier » ou « Information manquante » ; « (déduction) » signale ce que l'IA déduit ;
- **À régler** : au plus trois points à trancher, dont la réponse peut changer la décision.

Les analyses faites avant le 28/12/2026 peuvent en contenir plus : « Voir … de plus » les déplie. Les
plus anciennes n'ont pas d'avis : il s'obtient en relançant l'analyse (payant), jamais automatiquement.

## L'analyse financière (DPGF, BPU, DQE)

La section « Analyse financière », sous « Analyse du DCE », ne se lance qu'avec son bouton (appel
payant à l'IA). Elle lit les pièces classées DPGF, BPU ou DQE, en tableur (XLS, XLSX, ODS, CSV) ou en
PDF, et donne :

- les **contrôles des montants**, faits par le logiciel sans IA, feuille par feuille : colonnes
  reconnues, nombre de postes, prix renseignés ou cadre à remplir, somme des montants, totaux
  écrits comparés aux lignes, TVA et TTC, incohérences avec leur cellule (par exemple « F6 :
  quantité × prix unitaire = 4 200,00, montant écrit 4 300,00 ») ;
- une **synthèse** par l'IA : postes principaux et points à vérifier, chacun avec sa source
  (document, feuille, ligne) ; le ✓ signifie que le texte cité a été retrouvé dans
  cette ligne.

Dans un PDF numérique, les tableaux sont reconstruits à partir de la position des mots et contrôlés
comme un tableur (« Tableau 1 (p. 2 à 3) ») ; un tableau dont la mise en page est ambiguë est marqué
« structure ambiguë » et ses contrôles sont à confirmer.

Les **pages scannées** (sans texte) des pièces écrites et financières sont lues par reconnaissance
de caractères (OCR), sur le serveur : le document l'indique (« 1 page(s) lue(s) par
reconnaissance de caractères (OCR), confiance moyenne 91 % : texte à vérifier »). Un tableau lu
par OCR n'est jamais présenté comme fiable : ses valeurs sont à vérifier sur le document. Les
plans ne sont pas lus.

L'IA ne propose aucun prix et ne calcule aucune rentabilité. Une valeur de formule non enregistrée
dans le fichier est signalée comme inconnue, jamais recalculée. Si une pièce de prix est mal
classée, corriger son type dans « Documents (DCE) ».

## Le chiffrage

L'onglet « Chiffrage » de la fiche d'un marché liste ses chiffrages (par lot s'il y a des lots) et en
crée un nouveau, avec la TVA et les coefficients des paramètres de GPE.

Le chiffrage se présente comme un **tableau Excel** : N°, désignation, quantité, unité, PU HT et
montant HT. Chaque cellule se modifie directement et s'enregistre en la quittant ; Entrée ou ↓
passe à la ligne suivante. La dernière ligne, vide, ajoute une ligne. Le montant HT est calculé par
le logiciel (quantité × PU, arrondi au centime). Dans la colonne PU, un mot (PM, inclus) est une
mention à 0 €. Pour **coller depuis Excel**, copier les colonnes dans l'ordre N°, Désignation,
Quantité, Unité, PU HT et coller dans la cellule de départ : les lignes en dessous sont remplacées,
les suivantes ajoutées. Les flèches ↑ ↓ déplacent une ligne, ✕ la supprime.

Un chiffrage complet se fait ainsi sans aucun détail. Le bouton **« Détail »** d'une ligne, facultatif,
donne ses options (chapitre, option PSE, ligne à vérifier) et son **sous-détail** : les coûts
d'**une unité** du poste (fourniture, main-d'œuvre, prestation, déplacement, location,
sous-traitance, forfait, divers). Le PU reste celui saisi, sauf à choisir « Calculé » : il est alors
calculé depuis le détail (affiché en italique dans le tableau ; y saisir un prix le remplace).

Avec un détail, le logiciel calcule :

- coût d'une ligne du sous-détail = quantité par unité × coût unitaire × (1 + perte) ;
- prix unitaire HT du poste = somme des coûts × coefficient de leur type, arrondie au centime ;
- montant HT = prix unitaire × quantité, arrondi au centime ;
- TVA calculée sur le total HT ; les options (PSE) sont totalisées à part ;
- marge = total HT − déboursé sec, connue seulement quand aucun coût ne manque.

Un poste peut aussi avoir un **prix imposé** (forfait : son sous-détail ne sert qu'à montrer la marge),
ou une **mention** sans prix (PM, inclus : montant 0). Un poste sans coût, sans prix ou sans quantité
reste « sans montant » : rien n'est deviné.

Un coût se saisit à la main, ou se choisit :

- dans les **taux de GPE** (heure d'électricien, kilomètre…) : le coût est copié ; « Recopier les
  taux actuels » le met à jour dans un brouillon, si un taux a changé depuis ;
- dans les **tarifs des fournisseurs** importés (recherche par référence, EAN ou mots) : le prix net
  par unité, les références et la date du prix sont copiés.

Quand la connexion à Rexel est active (voir « Chiffrage › Tarifs fournisseurs »), le formulaire permet aussi :

- **« Actualiser prix et disponibilités »** sur les offres trouvées : le prix de votre compte, le stock et
  les délais sont demandés à Rexel pour la quantité à acheter indiquée. Une offre sans trigramme fabricant
  garde son prix importé ;
- **« Vérifier chez Rexel »** : pour un produit absent des tarifs, saisissez le trigramme du fabricant et la
  référence commerciale. L'offre n'est créée que si Rexel donne un prix. Rexel ne propose pas de recherche
  par désignation.

Avant de retenir un prix, vérifiez son unité (à la pièce, au cent, au mètre) et le nombre d'unités vendues
pour ce prix. Une mention « TEST » signale un prix qui n'est pas celui de votre compte réel.

Sur un brouillon, **« Actualiser les prix fournisseurs »** compare chaque coût issu d'une offre au prix du jour,
pour la quantité à acheter sur tout le chiffrage, et affiche le stock et les délais. Le chiffrage ne change
que si vous cliquez sur « Recopier les prix » ; l'opération est inscrite à l'historique.

Un nouveau tarif ou un nouveau taux ne change jamais un chiffrage existant tant que vous ne le demandez pas.

« Importer un DPGF, BPU ou DQE du DCE » ajoute les lignes d'un bordereau du dossier (n°, désignation,
unité, quantité, chapitre), avec leur feuille et leur ligne d'origine. Les prix du fichier ne sont pas
repris. Les lignes d'un PDF, et celles qui n'ont pas pu être lues entièrement, sont marquées « À
vérifier » : décocher la case une fois vérifiées.

« Valider » fige le chiffrage. C'est refusé tant qu'un poste est sans montant, qu'un coût manque ou
qu'une ligne importée reste à vérifier. Pour le modifier ensuite, « Nouvelle version » en crée une
copie en brouillon ; à sa validation, l'ancienne version passe « Remplacée ». « Exporter (Excel) »
télécharge les postes, les totaux et le sous-détail. L'historique garde chaque création, import,
validation et nouvelle version.

**Avec l'IA** (seulement si l'analyse par IA est activée sur le serveur) : « Proposer des
fournitures » demande à l'IA de choisir, parmi les offres trouvées par le logiciel dans les tarifs
importés, celles qui correspondent au poste, avec une quantité par unité ; « Relecture par l'IA »
signale des points à vérifier. L'IA ne donne aucun prix et ne modifie rien : une proposition
acceptée ajoute un coût au prix du tarif ; la validation reste toujours humaine.

**Thomas, le chiffreur**, cherche d'abord dans vos devis Esabora, sans IA : pour chaque ligne sans prix,
le même ouvrage ou des ouvrages de la même famille (modules, structure, câbles…), ramenés à la taille du
chantier. Il propose un prix d'achat et des heures de pose ; à défaut, un ancien prix de vente. L'IA ne
sert que pour les lignes restantes. Une ligne sans base fiable reste à chiffrer, et chaque proposition
est à accepter. Pour l'électricité courante (prises, luminaires, câbles,
chemins de câbles, tableaux, informatique, incendie), il propose le temps de pose de vos devis ; si le matériel n'y est pas, la ligne reste
sans prix avec un coût « Matériel à chiffrer » à remplir. Les propositions et les remarques de l'IA s'ouvrent en fenêtre ; « Plein écran »
montre le tableau et le récapitulatif seuls (Échap pour sortir). Accepter un coût retire les anciennes propositions de l'IA sur la même ligne, pour ne rien compter deux fois.

Pour alimenter Thomas, dans « Bibliothèque de prix », « Ajouter des fichiers » accepte plusieurs devis
exportés d'Esabora d'un coup ; un devis déjà présent est refusé. « Paramètres › Guides › Chiffrage »
contient le guide, modifiable, et les coûts habituels calculés sur ces devis.

**Trois niveaux de prix** (agressif, normal, prudent) se choisissent par le bouton
« Niveau de prix », qui affiche le niveau actuel : cochez-en un, puis « Appliquer ». Le niveau agressif est refusé sous la marge minimale. Les pourcentages
se règlent dans les paramètres du chiffrage. **« À la main »** règle ce chiffrage seul : un écart avec le prix
normal (-5 pour baisser de 5 %), une marge à atteindre ou chaque coefficient. Rien n'est alors bloqué ; une marge
sous le minimum s'affiche en rouge.

**Prix d'achat et marges** : dans « Paramètres › Utilisateurs », une case par personne décide qui les
voit. Sans elle, la personne lit les prix de vente des chiffrages, sans pouvoir les modifier.

Les **paramètres de chiffrage** (TVA et coefficients par défaut, coûts horaires) se gèrent dans
« Chiffrage › Paramètres du chiffrage », bouton « Modifier » ; les **fournisseurs** (création, import d'un fichier de prix CSV ou XLSX) dans
« Chiffrage › Tarifs fournisseurs ».

**Afficher les gains** ajoute au tableau le coût total, le gain et la marge de chaque ligne et de chaque chapitre ;
le même bouton les masque. Une ligne vendue à perte est en rouge.

**Deux exports.** « Exporter DPGF » donne le fichier du maître d'œuvre rempli, à rendre ; si le chiffrage
n'est pas validé ou s'il reste des lignes sans prix, une fenêtre le dit avant l'export.
« Exporter les coûts » donne l'Excel de vos achats, heures, coefficients et marges : à ne jamais envoyer.

## Le mémoire technique

« Mémoire technique › Mémoires » liste les mémoires et en crée un, rattaché à un appel d'offres (et
à un lot) ou non. L'espace de travail a deux panneaux :

- **à gauche, la préparation** :
  - l'onglet **Exigences du DCE** liste les critères, sous-critères, éléments obligatoires,
    contraintes de forme, moyens, délais et méthodes attendus, avec le document et la page où ils
    sont écrits ; une exigence rattachée à aucune partie est marquée « Non couverte » ;
  - l'onglet **Sommaire** : parties, sous-parties et sections, avec leur description. On les
    ajoute, renomme, déplace (↑ ↓, → pour en faire une sous-partie, ← pour la remonter) et
    supprime ; « Partir du sommaire type » donne un premier plan ;
  - **« Analyser le DCE et proposer un sommaire »** (si l'IA est activée) relève les exigences et
    propose des parties, en pointillés : les accepter ou les refuser une à une. Une citation qui
    n'a pas été retrouvée dans le DCE est signalée. Le sommaire n'est jamais définitif tant qu'il
    n'est pas validé ; le modifier ensuite demande de le valider à nouveau ;
- **à droite, le document** : une page blanche où chaque section se tape directement et
  s'enregistre seule (« Enregistré »). La barre d'outils donne titres, gras, italique, souligné,
  listes, images (cliquer sur une image pour la remplacer ou la supprimer ; sa légende se modifie
  dans le texte) et emplacements réservés pour une photo, un schéma, un tableau ou un plan.

Sous chaque section : **Insérer depuis l'Entreprise** (présentation, moyens humains, moyens
matériels, certifications, références : les données réelles de GPE), **Demander à l'IA** (rédiger,
réécrire, développer, raccourcir, améliorer, corriger, préciser, adapter à une exigence choisie) et
**Versions précédentes**. Un texte de l'IA ou de l'Entreprise ne remplace jamais le vôtre : il
apparaît dans un encadré, avec « Remplacer mon texte », « Ajouter à la suite » ou « Ignorer ».
Rien n'est perdu : chaque texte remplacé reste dans les versions précédentes.

Une fois le sommaire validé, **« Rédiger les sections vides avec l'IA »** les rédige l'une après
l'autre : la section en cours et l'avancement s'affichent, « Arrêter » interrompt après la section
en cours. L'IA n'utilise que les données de l'Entreprise et du DCE, et liste ce qui manque au lieu de
l'inventer.

« Mémoire technique › Bibliothèque » reçoit les anciens mémoires de GPE (PDF avec texte ou Word).
Ceux marqués « Référence pour l'IA » l'aident pour le style et la présentation ; elle n'en reprend
aucun chantier ni aucune information qui ne figure pas dans les données actuelles de l'Entreprise.

**Paramètres › Guides de l'IA** réunit ce que GPE apprend à l'IA, un onglet par guide. Tout le monde peut les lire et tout y
modifier : « Modifier », puis « Mettre à jour ». L'IA suit la nouvelle version aussitôt, sans frais.

- **Matériel** : ce que GPE pose d'habitude. L'IA s'en sert pour proposer les solutions d'un chiffrage quand le DCE
  n'impose rien, à confirmer.
- **Mémoires**, un par domaine : consignes générales (suivies en priorité), ton, plan habituel et thèmes. Après l'import
  d'un nouveau mémoire dans la bibliothèque, « Lire les nouveaux mémoires » complète le guide : l'IA ne lit que ceux-là
  (payant) et part de votre version, en gardant vos corrections.

**Écrire au large.** « Masquer le sommaire » enlève le panneau de gauche et le sommaire du document, à l'écran seulement :
l'export Word garde le sien. « Plein écran » ne laisse que le mémoire ; Échap en sort. Le même bouton existe dans le
chiffrage et au-dessus des onglets d'un appel d'offres.

## Sur téléphone

Le même logiciel, présenté pour consulter et décider : Accueil, AO, Suivis, Veilles et Menu en bas de l'écran, les tableaux
en fiches, les filtres et les fenêtres qui montent du bas. Sur un appel d'offres, « Appeler » et « Écrire » joignent le
contact de l'avis, et la liste « Étape » remplace les onglets. Un chiffrage et un mémoire se lisent ; ils se modifient sur
un ordinateur. Le logiciel doit d'abord être hébergé en HTTPS pour être ouvert depuis un téléphone ; il s'ajoute alors à
l'écran d'accueil.

## Ce qui est envoyé à l'IA

Dans « Documents (DCE) », la colonne « Envoi à l'IA » indique pour chaque fichier s'il est
« Envoyé à l'IA », « Si la place le permet », réservé à l'« Analyse financière » ou « Non envoyé »,
avec la raison (doublon, plan ou dessin, très peu de texte, documentation générale…). Les pièces
essentielles (RC, avis, AE, CCAP, CCTP) passent d'abord, puis les documents utiles (diagnostic,
rapport, étude, PGC…). Si le logiciel se trompe, « Forcer l'envoi » ou « Exclure » corrige la
décision, et « Revenir au choix automatique » l'annule. Ce choix vaut pour la prochaine analyse : il
n'en lance aucune.

Quand le marché a plusieurs lots, le logiciel reconnaît ceux de vos métiers (électricité, photovoltaïque, bornes de
recharge) d'après l'avis, les noms des fichiers et le règlement. Les pièces des lots d'un autre métier ne sont pas envoyées ; en
cas de doute, elles le sont. Un chiffrage est créé pour chaque lot de vos métiers.

Pendant la lecture et l'analyse, un petit rond tourne sur l'onglet concerné ; un « ! » signale un échec.

## La fiche de synthèse

Chaque partie se déplie au clic ; son titre indique ce qu'elle contient (par exemple « 5 sur 11
renseignées », « 1 analysé sur 116 »). ✓ signifie que l'extrait a été retrouvé dans le document ; une étiquette orange signale ce
qui demande votre attention. Ce que les documents ne disent pas est regroupé sur une ligne à la fin de
chaque partie : cliquer sur un nom permet de le renseigner.

La fiche ne garde que l'essentiel : le détail (pièces à fournir, garanties, pénalités, prix, normes…) se
lit et se corrige dans « Analyse RC / CCAP » et « CCTP et choix techniques ».

Pour vérifier ce que dit l'IA, cliquez sur le ✓ puis sur le document : il s'ouvre à la page citée, le
passage surligné en jaune. Sur une page scannée sans texte, il s'ouvre à la bonne page sans surlignage.

## Nos choix techniques

Lancer Thomas ou la rédaction du mémoire avant de les valider ouvre un avertissement : on peut continuer quand
même. S'ils changent après le chiffrage (un autre onduleur, une autre quantité…), leur validation est à refaire et le
chiffrage l'affiche, jusqu'à « C'est vérifié ».

Dans « CCTP et choix techniques », six parties, une seule ouverte à la fois ; à droite du titre, ce qui reste à
faire : installation et quantités, matériel retenu, prestations du DPGF, exigences du DCE, chantier, questions à
l'acheteur. Tout se lit en texte ; « Modifier » ou « Répondre » ouvre une fenêtre. ✓ montre la page du DCE où
l'information a été lue. Ce qui est déjà dans « Liste du matériel » et « Analyse du chantier » n'est pas répété.

« Étudier les prestations avec l'IA » dit **quoi poser** pour chaque ligne du DPGF, d'après le DCE, le
matériel retenu et vos choix. **Combien ça coûte** (articles, heures) se fait dans « Étude du chiffrage ».

1. **En un coup d'œil** : l'avis, la date limite, la visite, les lots, le montant, la durée, votre décision.
2. **Atouts et risques** : raisons d'y aller ou de renoncer, délai court, exigences particulières.
3. **À régler** : questions à trancher, ce qui n'est pas sûr, documents non analysés.
4. **Ce qui est demandé** : objet, prestations, acheteur, lieu.
5. **Pour répondre** : critères d'attribution, qualifications.

## Signification des états

| État | Signification |
|------|---------------|
| Source vérifiée | L'extrait cité a été retrouvé dans le document et contient la valeur. L'interprétation reste à confirmer en lisant l'extrait (par exemple « visite facultative mais fortement recommandée »). |
| Source non vérifiée | L'extrait n'a pas été retrouvé tel quel dans la page : vérifier dans le document. |
| Non indiqué dans les documents analysés | L'information n'a pas été trouvée. Elle peut se trouver dans un document non analysé (tableur, plan, scan). |
| Ambiguë | Les documents permettent plusieurs lectures. |
| Contradictoire | Les documents, ou l'avis et le dossier, donnent des valeurs différentes. |
| Validée / Corrigée / Rejetée | Décision d'un utilisateur : elle prime sur l'analyse. La valeur proposée par l'analyse et l'auteur de la décision restent visibles. |

Une fiche est « Analysée, non vérifiée » tant qu'un utilisateur ne l'a pas validée, puis
« Validée par [nom] le [date] ». Modifier une information après coup annule la validation de
la fiche.

## États des documents

| État | Signification |
|------|---------------|
| Lu | Texte extrait de toutes les pages. |
| Lu en partie (scan) | Certaines pages n'ont pas de texte (document scanné) : elles ne sont pas analysées. |
| Non analysé | Tableur, plan ou image : conservé et téléchargeable, pas analysé dans cette version. |
| Non analysé (échec) | Fichier illisible ou protégé ; « Relancer la lecture » permet de réessayer. |

## Limites

- Une seule source : le BOAMP. Les marchés publiés uniquement ailleurs ne sont pas couverts.
- Le DCE est déposé à la main.
- L'analyse par IA n'est pas encore activée (aucun fournisseur configuré).
- Une fois activée, l'analyse lit le règlement de consultation, l'avis, l'acte d'engagement, le
  CCAP, le CCTP et les autres pièces lues (PDF, Word, texte, HTML, pages scannées lues par OCR),
  dans une limite de volume. Les pièces de prix (DPGF, BPU, DQE) vont à l'analyse financière,
  lancée à la demande. Les plans et les images ne sont pas analysés.
- L'analyse est une aide à la lecture, pas une garantie : vérifier les informations
  importantes (date limite, visite, qualifications) à leur source avant de décider.
