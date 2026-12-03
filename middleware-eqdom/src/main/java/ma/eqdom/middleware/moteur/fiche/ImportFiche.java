package ma.eqdom.middleware.moteur.fiche;

import ma.eqdom.middleware.moteur.MoteurTest;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.ChampEntree;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.Connecteur;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.RegleMapping;
import ma.eqdom.middleware.moteur.fiche.DocumentFiche.Paragraphe;
import ma.eqdom.middleware.moteur.fiche.DocumentFiche.Tableau;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Import d'une fiche unitaire de flux (.docx) : détection du pattern à partir des contrats d'interface CI-A / CI-B,
 * extraction du mapping, des contrôles, du catalogue d'erreurs, de l'exemple et des points ouverts.
 * Produit un BROUILLON de définition à relire dans la console : les règles non reconnues sont signalées (TODO).
 */
public final class ImportFiche {

    /** Contrat d'interface lu dans la fiche (table « Contrats d'interface » du § 3). */
    public record ContratInterface(String ci, String producteur, String consommateur, String transport, String format, String acquittement,
                                   String role, Connecteur connecteur) {}

    public record Resultat(DefinitionFlux definition, List<ContratInterface> contrats, List<String> avertissements, Map<String, Integer> statistiques) {}

    private final List<String> avertissements = new ArrayList<>();
    private DocumentFiche doc;

    private ImportFiche() {}

    public static Resultat importer(InputStream docx, String nomFichier) throws IOException {
        return new ImportFiche().analyser(DocumentFiche.lire(docx), nomFichier);
    }

    private Resultat analyser(DocumentFiche d, String nomFichier) {
        this.doc = d;
        String code = valeurLigne("Code flux").replaceAll("\\s+", "").replace("-", "");
        if (code.isEmpty()) { code = "FLUX" + Math.abs(nomFichier.hashCode() % 1000); avertissements.add("Code flux introuvable : " + code + " attribué, à corriger."); }
        String libelle = valeurLigne("Libellé du flux");
        String version = valeurColonne("Version");

        // 1. Contrats d'interface et détection du pattern
        List<ContratInterface> contrats = contrats();
        ContratInterface ciA = contrats.stream().filter(c -> "ENTREE".equals(c.role())).findFirst().orElse(null);
        ContratInterface ciB = contrats.stream().filter(c -> "SORTIE".equals(c.role())).findFirst().orElse(null);
        if (ciA == null || ciB == null) avertissements.add("Table des contrats d'interface incomplète : pattern à compléter manuellement.");
        Connecteur entree = ciA == null ? null : ciA.connecteur(), sortie = ciB == null ? null : ciB.connecteur();
        String cardinalite = cardinalite(entree, sortie, ciB);
        String description = premierTexte("Objectif métier");

        // 2. Mapping : une table « Champ source … Champ cible » par cible (plusieurs pour des API chaînées)
        List<TableMapping> tables = tablesMapping();
        List<RegleMapping> mapping = new ArrayList<>();
        List<DefinitionFlux.EtapeApi> etapes = new ArrayList<>();
        Map<String, Map<String, String>> transcos = new LinkedHashMap<>();
        List<ChampEntree> champs = champsEntreeDeclares();
        boolean champsDeclares = !champs.isEmpty();
        for (TableMapping t : tables) {
            List<RegleMapping> regles = new ArrayList<>();
            for (List<String> ligne : t.tableau.lignes().subList(1, t.tableau.lignes().size())) for (List<String> l : parCible(ligne, t)) {
                RegleMapping r = regle(l, t, transcos);
                if (r == null) continue;
                regles.add(r);
                if (!champsDeclares) champEntree(l, t).ifPresent(c -> {
                    if (champs.stream().noneMatch(x -> x.nom().equals(c.nom()))) champs.add(c);
                    if (cel(l, t.oblSource()).startsWith("C")) avertissements.add(c.nom() + " : obligatoire sous condition (« " + cel(l, t.regleCol()) + " ») – condition à exprimer (obligatoireSi).");
                });
            }
            if (sortie == Connecteur.REST_JSON) {
                Matcher m = Pattern.compile("(API\\S*?)\\s.*\\((GET|POST|PUT|PATCH|DELETE)\\s+([^)]+)\\)").matcher(t.titre == null ? "" : t.titre);
                String nom = m.find() ? m.group(1).replace("-", "") : "A" + (etapes.size() + 1);
                String methode = m.find(0) ? m.group(2) : "POST", chemin = m.find(0) ? m.group(3).trim() : "/" + nom.toLowerCase(Locale.ROOT);
                if (t.titre == null || !t.titre.contains("(")) {
                    Matcher p = Pattern.compile("(POST|GET|PUT)\\s+\\{?baseUrl[^}]*\\}?(/\\S+)").matcher(ciB == null ? "" : ciB.transport());
                    if (p.find()) { methode = p.group(1); chemin = p.group(2); }
                }
                chemin = chemin.replace("{depositId}", "{@etape." + (etapes.isEmpty() ? nom : etapes.get(0).nom()) + ".depositId}");
                etapes.add(new DefinitionFlux.EtapeApi(nom, methode, chemin, entetes(), regles, null,
                        new DefinitionFlux.Codes(List.of(200, 201, 409), List.of(400, 404, 422), List.of(500, 502, 503, 504)), null, 3,
                        new DefinitionFlux.Simulation(200, "{}")));
            } else mapping.addAll(regles);
        }
        if (tables.isEmpty()) avertissements.add("Aucune table de mapping « Champ source → Champ cible » trouvée.");

        // 3. Structure du lot (entrée CSV) / du fichier (sortie CSV)
        DefinitionFlux.Lot lot = entree == Connecteur.BATCH_CSV ? lotEntree() : null;
        DefinitionFlux.Fichier fichier = sortie == Connecteur.BATCH_CSV ? fichierSortie(code) : null;

        // 4. Catalogue d'erreurs et catégories
        List<DefinitionFlux.ErreurCatalogue> erreurs = catalogue(code);
        DefinitionFlux.CodesErreur codes = categories(erreurs);

        // 5. Exemples, données sensibles, points ouverts
        List<DefinitionFlux.Exemple> exemples = exemples(entree, sortie, etapes);
        extraireTranscos(transcos, exemples);
        if (!modelesComposites.isEmpty()) {
            java.util.function.UnaryOperator<RegleMapping> composite = r -> {
                for (var e : modelesComposites.entrySet())
                    if (r.transformations() != null && r.transformations().contains("transco(" + e.getKey() + ")"))
                        return new RegleMapping(r.cible(), null, e.getValue(), r.constante(), r.transformations(), r.condition(), r.type(), r.obligatoire(), r.obligatoireSi(), r.description());
                return r;
            };
            mapping.replaceAll(composite);
            etapes.forEach(e -> e.corps().replaceAll(composite));
        }
        List<String> sensibles = sensibles();
        List<String> notes = new ArrayList<>();
        String po = valeurLigne("Notes / points ouverts");
        if (!po.isEmpty()) for (String s : po.split("\n")) if (!s.isBlank()) notes.add("PO : " + s.trim());
        notes.addAll(avertissements.stream().map(a -> "IMPORT : " + a).toList());

        var def = new DefinitionFlux(code, libelle, version, nomFichier, "BROUILLON",
                new DefinitionFlux.Pattern(entree, sortie, cardinalite, description.isEmpty() ? null : description.split("\n")[0]),
                new DefinitionFlux.Entree(entree, ciA == null ? null : ciA.transport(), null, lot, champs.isEmpty() ? null : champs, null, "REJETER",
                        entree == Connecteur.RABBITMQ_JSON ? amqp(ciA) : null, entree == Connecteur.BATCH_CSV || entree == Connecteur.REST_JSON ? chemin(ciA) : null),
                new DefinitionFlux.Sortie(sortie, ciB == null ? null : ciB.transport(), null, fichier, etapes.isEmpty() ? null : etapes, null, null,
                        sortie == Connecteur.BATCH_CSV ? chemin(ciB) : null),
                mapping.isEmpty() ? null : mapping, transcos.isEmpty() ? null : transcos, codes, erreurs.isEmpty() ? null : erreurs,
                sensibles.isEmpty() ? null : sensibles, exemples.isEmpty() ? null : exemples, notes,
                referentiels.isEmpty() ? null : referentiels);
        Map<String, Integer> stats = new LinkedHashMap<>();
        List<RegleMapping> toutes = new ArrayList<>(mapping);
        etapes.forEach(e -> toutes.addAll(e.corps()));
        stats.put("regles", toutes.size());
        stats.put("reglesAReprendre", (int) toutes.stream().filter(r -> r.description() != null && r.description().startsWith("TODO")).count());
        stats.put("champsEntree", champs.size());
        stats.put("erreurs", erreurs.size());
        stats.put("exemples", exemples.size());
        return new Resultat(def, contrats, avertissements, stats);
    }

    /* ---------------- Tables de correspondance (§ 7) ---------------- */

    private record TranscoAExtraire(String table, String cible, List<String> sources, String transfo, String texteSource, String texteCible) {}
    private final List<TranscoAExtraire> aExtraire = new ArrayList<>();
    private final Map<String, DefinitionFlux.Referentiel> referentiels = new LinkedHashMap<>();
    /** Champ source → description fonctionnelle (colonnes entre « Obl. » et le champ cible de la table de mapping). */
    private final Map<String, String> descriptionsSource = new LinkedHashMap<>();
    /** Table à clé composée → modèle de la clé (ex. motifs → {code_banque_recouv}|{code_retour_bq}). */
    private final Map<String, String> modelesComposites = new LinkedHashMap<>();

    /** « action / statusCode » dans la colonne cible : une ligne par champ cible. */
    private static List<List<String>> parCible(List<String> l, TableMapping t) {
        String c = cel(l, t.cible());
        if (!c.matches("[A-Za-z_]\\w*(\\s*/\\s*[A-Za-z_]\\w*)+")) return List.of(l);
        List<List<String>> r = new ArrayList<>();
        for (String nom : c.split("\\s*/\\s*")) { List<String> copie = new ArrayList<>(l); copie.set(t.cible(), nom); r.add(copie); }
        return r;
    }

    /**
     * Clé composée : quand la règle dit « code banque + motif banque → code Eqdom », la clé de la table est la concaténation
     * des colonnes « Code banque » et « Motif banque » (séparées par |), et le champ source de chaque partie est retrouvé
     * par sa description fonctionnelle dans la table de mapping (« code de la banque de recouvrement », « motif banque »).
     */
    private List<Integer> composite(TranscoAExtraire x, Tableau t, int v, List<Integer> cles) {
        if (cles.size() != 1 || x.transfo() == null || x.sources().size() != 1) return cles;
        String[] parts = x.transfo().split("→|->")[0].replaceAll("(?i)transcodification", "").split("\\+");
        if (parts.length < 2) return cles;
        List<String> h = t.entete();
        List<Integer> cols = new ArrayList<>();
        List<String> sources = new ArrayList<>();
        for (String part : parts) {
            java.util.Set<String> mp = mots(part);
            int col = -1, meilleur = 0;
            for (int i = 0; i < h.size(); i++) {
                if (i == v || cols.contains(i)) continue;
                java.util.Set<String> mh = mots(h.get(i));
                int commun = intersection(mp, mh), score = 2 * commun - (mh.size() - commun);
                if (commun > 0 && score > meilleur) { meilleur = score; col = i; }
            }
            String source = null; int ms = 0;
            for (var e : descriptionsSource.entrySet()) {
                if (sources.contains(e.getKey())) continue;
                int score = 10 * intersection(mp, mots(e.getValue())) + intersection(mp, mots(e.getKey()));
                if (score > ms) { ms = score; source = e.getKey(); }
            }
            if (col < 0 || source == null) return cles;
            cols.add(col); sources.add(source);
        }
        if (!sources.contains(x.sources().get(0))) return cles;
        modelesComposites.put(x.table(), "{" + String.join("}|{", sources) + "}");
        avertissements.add("Table « " + x.table() + " » : clé composée " + String.join(" + ", cols.stream().map(i -> cel(h, i)).toList())
                + " (modèle " + modelesComposites.get(x.table()) + ").");
        return cols;
    }

    /**
     * Remplit chaque table de correspondance à partir des tableaux de la fiche :
     * 1) colonnes dont l'entête contient le nom du champ source (clé) et du champ cible (valeur) ;
     * 2) sinon, colonnes où l'on retrouve sur une même ligne la valeur source et la valeur cible de l'exemple de la fiche.
     */
    private void extraireTranscos(Map<String, Map<String, String>> transcos, List<DefinitionFlux.Exemple> exemples) {
        Map<String, String> valeursExemple = valeursExemple(exemples);
        for (TranscoAExtraire x : aExtraire) {
            Map<String, String> table = transcos.get(x.table());
            boolean trouve = false;
            for (Tableau t : doc.tableaux()) {
                List<String> h = t.entete().stream().map(c -> c.toLowerCase(Locale.ROOT)).toList();
                if (h.isEmpty() || h.get(0).startsWith("champ")) continue;
                int v = -1;
                for (int i = 0; i < h.size(); i++) if (h.get(i).contains(x.cible().toLowerCase(Locale.ROOT))) { v = i; break; }
                List<Integer> cles = new ArrayList<>();
                for (String src : x.sources()) for (int i = 0; i < h.size(); i++) if (i != v && h.get(i).contains(src.toLowerCase(Locale.ROOT))) { cles.add(i); break; }
                if (v >= 0 && cles.isEmpty()) { if (x.sources().isEmpty()) cles.add(v == 0 ? 1 : 0); else continue; }
                if (v < 0 && x.sources().size() == 1) {
                    String vs = valeursExemple.get(x.sources().get(0)), vc = valeursExemple.get("->" + x.cible());
                    if (vs != null && vc != null && !vc.isEmpty()) {
                        for (List<String> r : t.lignes()) {
                            int k = r.stream().map(String::trim).toList().indexOf(vs);
                            if (k < 0) continue;
                            for (int i = 0; i < r.size(); i++) if (i != k && r.get(i).trim().split("\\s+")[0].equals(vc)) { v = i; cles = List.of(k); break; }
                            if (v >= 0) break;
                        }
                    }
                }
                if (v < 0 || cles.isEmpty()) continue;
                trouve = remplir(x, table, t, v, cles);
                if (trouve) break;
            }
            if (!trouve) {
                var parSection = parSection(x);
                if (parSection != null) trouve = remplir(x, table, parSection.tableau(), parSection.valeur(), List.of(parSection.cle()));
            }
            if (!trouve) avertissements.add("Table de correspondance « " + x.table() + " » à renseigner (" + x.transfo() + ").");
            else avertissements.add("Table « " + x.table() + " » extraite automatiquement (" + table.size() + " entrées) : à vérifier.");
        }
    }


    /** Remplit la table exécutable et le référentiel à partir des colonnes clé et valeur d'un tableau de la fiche. */
    private boolean remplir(TranscoAExtraire x, Map<String, String> table, Tableau t, int v, List<Integer> clesTrouvees) {
                List<Integer> cles = composite(x, t, v, clesTrouvees);
                Map<String, String> choix = new LinkedHashMap<>();
                Map<String, List<String>> multiples = new LinkedHashMap<>();
                for (List<String> r : t.lignes().subList(1, t.lignes().size())) {
                    String cellule = cel(r, v), premier = cellule.split("\\s+")[0];
                    String cleR = String.join("|", cles.stream().map(i -> cel(r, i).replace("(vide)", "")).toList());
                    // Cellule à plusieurs codes (« CP et CP_SG », « CP / CP_SG ») : le premier est transmis, le choix est tracé
                    if (!cleR.isEmpty() && cellule.matches("(?i)\\S+\\s*(et|ou|/|,)\\s*\\S+.*") && !premier.equalsIgnoreCase("à") && !premier.equalsIgnoreCase("selon")) {
                        choix.put(cleR, premier);
                        multiples.computeIfAbsent(cellule, k -> new ArrayList<>()).add(cleR);
                    }
                }
                multiples.forEach((cellule, cs) -> avertissements.add("Table « " + x.table() + " » : la fiche indique « " + cellule + " » pour " + String.join(", ", cs)
                        + " ; « " + cellule.split("\\s+")[0] + " » est transmis (premier code). Code unique à confirmer par le métier."));
                referentiels.put(x.table(), referentiel(t, String.join(" + ", cles.stream().map(i -> cel(t.entete(), i)).toList()), cel(t.entete(), v), choix));
                Map<String, List<String>> contradictions = new LinkedHashMap<>();
                for (List<String> r : t.lignes().subList(1, t.lignes().size())) {
                    String valeur = cel(r, v).split("\\s+")[0];
                    String cle = String.join("|", cles.stream().map(i -> cel(r, i).replace("(vide)", "")).toList());
                    if (cle.isEmpty() || cle.startsWith("…") || cle.startsWith("...") || valeur.startsWith("…")) continue;
                    if (valeur.equals("—") || valeur.equals("-")) valeur = "";   // « — » : rien à transmettre pour cette clé
                    if (valeur.equalsIgnoreCase("à") || valeur.equalsIgnoreCase("selon")) { valeur = cel(r, v); avertissements.add("Table « " + x.table() + " » : valeur à compléter pour « " + cle + " » (" + valeur + ")."); }
                    String deja = table.putIfAbsent(cle, valeur);
                    if (deja != null && !deja.equals(valeur)) contradictions.computeIfAbsent(cle, k -> new ArrayList<>(List.of(deja))).add(valeur);
                }
                contradictions.forEach((cle, vs) -> avertissements.add("Table « " + x.table() + " » : « " + cle + " » apparaît avec des valeurs différentes ("
                        + String.join(", ", vs) + ") ; « " + vs.get(0) + " » est retenue (première ligne), à arbitrer par le métier."));
        return !table.isEmpty();
    }

    private record Colonnes(Tableau tableau, int cle, int valeur, int score) {}

    /**
     * Repérage sans exemple : parmi les tableaux de la section « Règles de correspondance » (§ 7), la colonne clé est celle
     * dont le titre ressemble le plus au champ source (ex. « Type contrat » pour contractType – type de contrat XLoan), la
     * colonne valeur celle dont le titre ressemble au champ cible (« Code produit » pour typ_prd – type de produit) et
     * dont les valeurs sont des codes (de préférence ceux cités dans la règle : CA, CM, CP, LA).
     */
    private Colonnes parSection(TranscoAExtraire x) {
        java.util.Set<String> ms = mots(x.texteSource()), mc = mots(x.texteCible());
        ms.removeAll(MOTS_VIDES); mc.removeAll(MOTS_VIDES);
        java.util.Set<String> codesCites = new java.util.HashSet<>();
        Matcher mm = Pattern.compile("\\b[A-Z][A-Z0-9_]{1,9}\\b").matcher(x.texteCible() == null ? "" : x.texteCible());
        while (mm.find()) codesCites.add(mm.group());
        codesCites.removeAll(List.of("VARCHAR", "DECIMAL", "DATE", "STRING", "INTEGER", "NUMBER", "ASIS", "O", "F"));
        Colonnes meilleure = null;
        for (Tableau t : tableauxCorrespondance()) {
            List<String> h = t.entete();
            List<List<String>> corps = t.lignes().subList(1, t.lignes().size());
            if (h.size() < 2 || corps.isEmpty()) continue;
            int v = -1, c = -1, sv = Integer.MIN_VALUE, sc = Integer.MIN_VALUE;
            for (int i = 0; i < h.size(); i++) {
                java.util.Set<String> mh = mots(h.get(i));
                int s1 = intersection(mh, ms), s2 = intersection(mh, mc);
                final int col = i;
                boolean courts = corps.stream().allMatch(r -> !cel(r, col).isEmpty() && cel(r, col).split("\\s+")[0].matches("[\\p{L}0-9_]{1,12}"));
                boolean sansEspace = corps.stream().allMatch(r -> !cel(r, col).contains(" ") || cel(r, col).matches("(?i)\\S+\\s+(et|ou)\\s+\\S+"));
                boolean cites = !codesCites.isEmpty() && corps.stream().allMatch(r -> codesCites.contains(cel(r, col).split("\\s+")[0]));
                int scoreV = s2 - s1 + (cites ? 3 : 0) + (courts && sansEspace ? 1 : 0);
                int scoreC = s1 - s2 + (courts && sansEspace ? 1 : 0);
                if ((s2 > 0 || cites) && scoreV > sv) { sv = scoreV; v = i; }
                if (s1 > 0 && scoreC > sc) { sc = scoreC; c = i; }
            }
            if (v < 0 || c < 0 || v == c) continue;
            Colonnes col = new Colonnes(t, c, v, sv + sc);
            if (meilleure == null || col.score() > meilleure.score()) meilleure = col;
        }
        return meilleure;
    }

    private static final java.util.Set<String> MOTS_VIDES = java.util.Set.of("de", "du", "la", "le", "les", "des", "et", "d", "l", "a", "au", "en", "par", "pour", "o", "f",
            "string", "integer", "number", "varchar", "decimal", "date", "direct", "transcodification", "obligatoire", "facultatif", "code", "valeur", "libelle", "court", "long");

    /** Mots normalisés (sans accents, camelCase et snake_case découpés). */
    private static java.util.Set<String> mots(String texte) {
        if (texte == null) return new java.util.HashSet<>();
        String t = java.text.Normalizer.normalize(texte.replaceAll("([a-z])([A-Z])", "$1 $2"), java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
        java.util.Set<String> m = new java.util.HashSet<>();
        for (String w : t.split("[^a-z0-9]+")) if (!w.isEmpty()) { m.add(w); if (w.equals("contract")) m.add("contrat"); if (w.equals("product") || w.equals("prd")) m.add("produit"); }
        return m;
    }

    private static int intersection(java.util.Set<String> a, java.util.Set<String> b) { int n = 0; for (String s : a) if (b.contains(s)) n++; return n; }

    /** Tableaux de la section « Règles de correspondance » (de l'en-tête de section § 7 au suivant) ; à défaut, tous les tableaux hors mapping. */
    private List<Tableau> tableauxCorrespondance() {
        List<DocumentFiche.Bloc> blocs = doc.blocs();
        int debut = -1, fin = blocs.size();
        for (int i = 0; i < blocs.size(); i++) {
            if (!(blocs.get(i) instanceof Tableau t) || t.lignes().size() != 1) continue;
            List<String> r = t.lignes().get(0);
            boolean entete = !r.isEmpty() && cel(r, 0).matches("\\d{1,2}");
            if (!entete) continue;
            if (debut < 0 && String.join(" ", r).toLowerCase(Locale.ROOT).contains("correspondance")) debut = i;
            else if (debut >= 0) { fin = i; break; }
        }
        List<Tableau> l = new ArrayList<>();
        for (int i = Math.max(debut, 0); i < fin; i++)
            if (blocs.get(i) instanceof Tableau t && t.lignes().size() > 1 && !cel(t.entete(), 0).toLowerCase(Locale.ROOT).startsWith("champ")) l.add(t);
        return l;
    }

    /** Recopie la table de la fiche, avec le texte qui la précède (description) et le « Point ouvert » qui la suit. */
    private DefinitionFlux.Referentiel referentiel(Tableau t, String colCle, String colValeur, Map<String, String> choix) {
        List<DocumentFiche.Bloc> blocs = doc.blocs();
        int i = blocs.indexOf(t);
        List<String> avant = new ArrayList<>();
        for (int j = i - 1; j >= 0 && blocs.get(j) instanceof DocumentFiche.Paragraphe p && avant.size() < 4; j--) if (!p.texte().isBlank()) avant.add(0, p.texte().trim());
        String po = null;
        for (int j = i + 1; j < blocs.size() && j <= i + 3 && blocs.get(j) instanceof DocumentFiche.Paragraphe p; j++)
            if (p.texte().trim().toLowerCase(Locale.ROOT).startsWith("point ouvert")) { po = p.texte().trim(); break; }
        List<List<String>> lignes = t.lignes().subList(1, t.lignes().size()).stream().map(r -> r.stream().map(String::trim).toList()).toList();
        return new DefinitionFlux.Referentiel(avant.isEmpty() ? null : String.join("\n", avant), t.entete().stream().map(String::trim).toList(),
                colCle.isEmpty() ? null : colCle, colValeur.isEmpty() ? null : colValeur, lignes, choix.isEmpty() ? null : choix, po);
    }

    /** Valeurs de l'exemple : champ source → valeur, et "->colonne" → valeur attendue en sortie (fichier CSV). */
    private static Map<String, String> valeursExemple(List<DefinitionFlux.Exemple> exemples) {
        Map<String, String> m = new LinkedHashMap<>();
        if (exemples.isEmpty()) return m;
        var ex = exemples.get(0);
        try {
            var n = MoteurTest.JSON.readTree(ex.entree());
            if (n.isObject()) n.fields().forEachRemaining(e -> { if (e.getValue().isValueNode()) m.put(e.getKey(), e.getValue().asText()); });
        } catch (Exception e) { /* entrée non JSON */ }
        if (ex.sortiesAttendues() != null) for (var s : ex.sortiesAttendues()) {
            if (!"fichier".equals(s.sortie())) continue;
            String[] l = s.contenu().split("\n");
            if (l.length < 2) continue;
            String[] h = l[0].trim().split(";", -1), v = l[1].trim().split(";", -1);
            for (int i = 0; i < Math.min(h.length, v.length); i++) m.put("->" + h[i], v[i]);
        }
        return m;
    }

    /* ---------------- Contrats d'interface ---------------- */

    private List<ContratInterface> contrats() {
        List<ContratInterface> l = new ArrayList<>();
        for (Tableau t : doc.tableaux()) {
            List<String> h = t.entete();
            if (h.size() < 4 || !h.get(0).trim().equals("CI") || h.stream().noneMatch(x -> x.toLowerCase().contains("transport"))) continue;
            for (List<String> r : t.lignes().subList(1, t.lignes().size())) {
                if (r.size() < 4) continue;
                String prod = r.get(1), cons = r.get(2), transport = r.get(3);
                // Convention des fiches : CI-…-A = entrée du middleware, CI-…-B = sortie ; sinon déduit de producteur / consommateur.
                String ci = r.get(0).trim();
                String role = ci.matches(".*-A$") ? "ENTREE" : ci.matches(".*-B$") ? "SORTIE"
                        : cons.toLowerCase().contains("middleware") ? "ENTREE" : prod.toLowerCase().contains("middleware") ? "SORTIE" : "?";
                l.add(new ContratInterface(r.get(0).trim(), prod, cons, transport, r.size() > 4 ? r.get(4) : "", r.size() > 5 ? r.get(5) : "", role, connecteur(transport + " " + (r.size() > 4 ? r.get(4) : ""))));
            }
        }
        return l;
    }

    static Connecteur connecteur(String transport) {
        String t = transport.toLowerCase(Locale.ROOT);
        if (t.contains("rabbitmq") || t.contains("amqp")) return Connecteur.RABBITMQ_JSON;
        if (t.contains("sftp") || t.contains("cft")) return Connecteur.BATCH_CSV;
        if (t.contains("jdbc") || t.matches("(?s).*\\bsql\\b.*")) return Connecteur.SQL;
        if (t.contains("https") || t.contains("rest") || t.contains("api") || t.contains("post ")) return Connecteur.REST_JSON;
        return null;
    }

    private static String cardinalite(Connecteur e, Connecteur s, ContratInterface ciB) {
        if (e == null || s == null) return "à préciser";
        if (e == Connecteur.RABBITMQ_JSON && s == Connecteur.BATCH_CSV) return "N messages → 1 lot";
        if (e == Connecteur.SQL && s == Connecteur.BATCH_CSV) return "N lignes → 1 fichier";
        if (e == Connecteur.BATCH_CSV && s == Connecteur.REST_JSON) return "1 lot → N appels API";
        if (e == Connecteur.BATCH_CSV && s == Connecteur.RABBITMQ_JSON) return "1 lot → N messages";
        if (e == Connecteur.REST_JSON && s == Connecteur.REST_JSON) {
            long n = ciB == null ? 1 : Pattern.compile("/[\\w{}/-]+").matcher(ciB.transport()).results().count();
            return n > 1 ? "1 appel → " + n + " API chaînées" : "1 appel → 1 API";
        }
        return "1 → 1";
    }

    /* ---------------- Mapping ---------------- */

    private record TableMapping(Tableau tableau, String titre, int source, int typeSource, int oblSource, int cible, int typeCible, int oblCible, int transfo, int regleCol) {}

    private List<TableMapping> tablesMapping() {
        List<TableMapping> l = new ArrayList<>();
        String titre = null;
        for (var b : doc.blocs()) {
            if (b instanceof Paragraphe p) { titre = p.texte(); continue; }
            Tableau t = (Tableau) b;
            List<String> h = t.entete().stream().map(x -> x.toLowerCase(Locale.ROOT)).toList();
            if (h.isEmpty() || !h.get(0).startsWith("champ source") || h.stream().noneMatch(x -> x.startsWith("champ cible"))) continue;
            int cible = indice(h, "champ cible", 0);
            l.add(new TableMapping(t, titre, 0, indice(h, "type", 0), indice(h, "obl", 0), cible, indice(h, "type", cible), indice(h, "obl", cible),
                    indice(h, "transfo", 0), indice(h, "règle", 0)));
        }
        return l;
    }

    private static int indice(List<String> h, String prefixe, int apres) {
        for (int i = apres; i < h.size(); i++) if (h.get(i).startsWith(prefixe)) return i;
        return -1;
    }

    private static String cel(List<String> l, int i) { return i >= 0 && i < l.size() ? l.get(i).trim() : ""; }

    private static String nomChamp(String brut) {
        String s = brut.split("\n")[0].trim();
        if (s.isEmpty() || s.startsWith("—") || s.startsWith("-") || s.toLowerCase().startsWith("réf") || s.toLowerCase().startsWith("réponse")) return null;
        Matcher m = Pattern.compile("^([A-Za-z_][\\w.\\[\\]]*)").matcher(s);
        return m.find() ? m.group(1) : null;
    }

    private RegleMapping regle(List<String> l, TableMapping t, Map<String, Map<String, String>> transcos) {
        String src0 = nomChamp(cel(l, t.source()));
        if (src0 != null && t.oblSource() >= 0 && t.cible() > t.oblSource() + 1)
            descriptionsSource.putIfAbsent(src0, String.join(" ", l.subList(t.oblSource() + 1, Math.min(t.cible(), l.size()))));
        String cibleBrute = cel(l, t.cible());
        String cible = nomChamp(cibleBrute.replace(" (chemin)", ""));
        if (cible == null || cibleBrute.toLowerCase().startsWith("non transmis")) return null;
        String source = nomChamp(cel(l, t.source()));
        String sourceBrute = cel(l, t.source()).split("\n")[0];
        String transfo = cel(l, t.transfo()), regleTxt = cel(l, t.regleCol()), typeCible = cel(l, t.typeCible()), typeSource = cel(l, t.typeSource());
        String tl = (transfo + " " + regleTxt).toLowerCase(Locale.ROOT);
        boolean obligatoire = cel(l, t.oblCible()).startsWith("O");
        List<String> tr = new ArrayList<>();
        String constante = null, modele = null, todo = null, type = null;
        if (tl.contains("constante")) {
            Matcher m = Pattern.compile("constante\\s+(\\S+)", Pattern.CASE_INSENSITIVE).matcher(transfo);
            constante = m.find() ? m.group(1) : regleTxt.split("[\\s;,]")[0];
            source = null;
        } else if (transfo.equalsIgnoreCase("vide") || tl.startsWith("vide")) {
            source = null;
        } else if (tl.contains("date de génération")) {
            modele = "{@dateTraitement|format(" + formatDate(typeCible, "dd/MM/yyyy") + ")}"; source = null;
        } else if (tl.contains("horodatage") || typeCible.toLowerCase().contains("datetime")) {
            modele = "{@dateTraitement|horodatage()}"; source = null;
        } else {
            if (source == null) todo = "TODO : source non identifiée (" + cel(l, t.source()).replace("\n", " ") + ")";
            if (tl.contains("concaténation")) todo = "TODO : concaténation à exprimer par un modèle (" + transfo + ")";
            if (tl.contains("÷ 1000") || tl.contains("/ 1000")) { tr.add("diviser(1000)"); tr.add("decimal(2)"); type = "NUMBER"; }
            else if (tl.contains("centimes") || tl.contains("÷ 100")) { tr.add("diviser(100)"); tr.add("decimal(2)"); type = "NUMBER"; }
            else if (tl.contains("2 décimales") || tl.contains("point décimal")) tr.add("decimal(2)");
            Matcher def = Pattern.compile("valeur par défaut\\s+(\\S+)", Pattern.CASE_INSENSITIVE).matcher(transfo);
            if (def.find()) tr.add(0, "defaut(" + def.group(1) + ")");
            if (tl.contains("premiers caractères")) {
                Matcher n = Pattern.compile("(\\d+)\\s+premiers").matcher(tl);
                tr.add("sousChaine(0," + (n.find() ? n.group(1) : "3") + ")");
            }
            if (typeCible.toLowerCase().contains("date") && !tr.contains("date")) {
                String in = formatDate(typeSource, transfo.contains("→") ? formatAvantFleche(transfo) : "yyyy-MM-dd");
                String out = formatDate(typeCible, "dd/MM/yyyy");
                if (!in.equals(out)) tr.add("date(" + in + "," + out + ")");
            }
            if (tl.contains("transcodification")) {
                String table = cible.replaceAll("[^A-Za-z0-9]", "");
                transcos.putIfAbsent(table, new LinkedHashMap<>());
                tr.add("transco(" + table + ")");
                List<String> sources = new ArrayList<>();
                for (String p : sourceBrute.split("\\+")) { String n = nomChamp(p.trim()); if (n != null) sources.add(n); }
                if (sources.size() > 1) { modele = "{" + String.join("}|{", sources) + "}"; source = null; }
                aExtraire.add(new TranscoAExtraire(table, cible, sources, transfo, String.join(" ", l.subList(0, Math.min(t.cible(), l.size()))), String.join(" ", l.subList(Math.min(t.cible(), l.size()), l.size()))));
            }
            // Cible DECIMAL(n,2) : 2 décimales, même quand seule une valeur par défaut est indiquée
            if (typeCible.matches("(?i).*decimal\\s*\\(\\s*\\d+\\s*,\\s*2\\s*\\).*") && !tr.contains("decimal(2)")) tr.add("decimal(2)");
            if (typeCible.matches("(?i).*(number|décimal|decimal).*") && type == null && !typeCible.toLowerCase().startsWith("decimal")) type = "NUMBER";
            if (typeCible.matches("(?i)^(integer|entier).*")) type = "INTEGER";
        }
        if (todo != null) avertissements.add(cible + " : " + todo);
        String description = todo != null ? todo : (transfo.isEmpty() ? null : transfo.replace("\n", " "));
        return new RegleMapping(cible, source, modele, constante, tr.isEmpty() ? null : tr, null, type, obligatoire ? Boolean.TRUE : null, null, description);
    }

    private static String formatAvantFleche(String t) {
        Matcher m = Pattern.compile("([A-Za-z/\\-]{6,10})\\s*→").matcher(t);
        return m.find() ? m.group(1) : "yyyy-MM-dd";
    }

    /** Format de date d'un libellé de type : « Date (dd/MM/yyyy) », « Date ISO », AAAAMMJJ… */
    static String formatDate(String type, String defaut) {
        String t = type.replace("AAAAMMJJ", "yyyyMMdd").replace("yyyy-mm-dd", "yyyy-MM-dd");
        Matcher m = Pattern.compile("(dd/MM/yyyy|yyyy-MM-dd|yyyyMMdd|dd-MM-yyyy)").matcher(t);
        if (m.find()) return m.group(1);
        if (t.toLowerCase().contains("iso")) return "yyyy-MM-dd";
        return defaut;
    }

    private java.util.Optional<ChampEntree> champEntree(List<String> l, TableMapping t) {
        String nom = nomChamp(cel(l, t.source()));
        if (nom == null) return java.util.Optional.empty();
        return java.util.Optional.of(champ(nom, cel(l, t.typeSource()), cel(l, t.oblSource()), cel(l, t.regleCol())));
    }

    private static ChampEntree champ(String nom, String type, String obl, String controle) {
        String tl = type.toLowerCase(Locale.ROOT);
        String t = tl.startsWith("date") ? "DATE" : tl.startsWith("datetime") ? "DATETIME" : tl.startsWith("uuid") ? "UUID"
                : tl.matches("^(integer|entier).*") ? "INTEGER" : tl.startsWith("number") || tl.startsWith("num ") ? "NUMBER" : "STRING";
        if (tl.startsWith("datetime")) t = "DATETIME";
        Integer max = null, exact = null;
        Matcher m = Pattern.compile("(?:str|an|varchar)\\s*\\(?(\\d+)", Pattern.CASE_INSENSITIVE).matcher(type);
        if (m.find()) max = Integer.valueOf(m.group(1));
        String regex = null;
        Matcher n = Pattern.compile("^(?:n|num)\\s+(\\d+)$", Pattern.CASE_INSENSITIVE).matcher(type.trim());
        if (n.find()) { regex = "\\d{1," + n.group(1) + "}"; t = "STRING"; } // « N 12 » : numérique, 12 positions au plus
        Matcher ch = Pattern.compile("(\\d+) chiffres").matcher(controle);
        if (ch.find() && regex == null) regex = "\\d{" + ch.group(1) + "}";
        String format = "DATE".equals(t) ? formatDate(type, "yyyy-MM-dd") : null;
        boolean o = obl.startsWith("O");
        String si = null; // conditionnel (C) : condition à exprimer à la relecture, signalée dans les avertissements
        return new ChampEntree(nom, t, o ? Boolean.TRUE : obl.startsWith("F") ? Boolean.FALSE : null, max, exact, format, regex, null, si);
    }

    /** Table de contrôle de l'entrée (ex. FPAY-06 « Champ Hub | Type | Obl. | Description | Contrôle technique »). */
    private List<ChampEntree> champsEntreeDeclares() {
        List<ChampEntree> l = new ArrayList<>();
        for (Tableau t : doc.tableaux()) {
            List<String> h = t.entete().stream().map(x -> x.toLowerCase(Locale.ROOT)).toList();
            if (h.size() < 4 || !h.get(0).startsWith("champ") || h.stream().noneMatch(x -> x.contains("contrôle technique"))) continue;
            for (List<String> r : t.lignes().subList(1, t.lignes().size())) {
                for (String nom : cel(r, 0).split(",")) {
                    String n = nomChamp(nom.trim());
                    if (n != null) l.add(champ(n, cel(r, 1), cel(r, 2), cel(r, 4)));
                }
            }
        }
        return l;
    }

    private static Map<String, String> entetes() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("Authorization", "Bearer <jeton>");
        m.put("X-Correlation-Id", "{correlationId}");
        m.put("Idempotency-Key", "TODO");
        return m;
    }

    /* ---------------- Topologie des connecteurs ---------------- */

    /** Exchange, routing key, file, DLX et DLQ lus dans le § 5 (ou la ligne CI-A) de la fiche. */
    private DefinitionFlux.Amqp amqp(ContratInterface ci) {
        String t = texteComplet();
        String ex = trouver(t, "[ÉE]change\\s*:\\s*([\\w.-]+)"), rk = trouver(t, "Routing Key\\s*:\\s*([\\w.-]+)"),
                q = trouver(t, "Queue\\s*:\\s*([\\w.-]+)"), dlx = trouver(t, "DLX\\s*:\\s*([\\w.-]+)"), dlq = trouver(t, "DLQ\\s*:\\s*([\\w.-]+)");
        if (ci != null) {
            if (ex == null) ex = trouver(ci.transport(), "exchange\\s+([\\w.-]+)");
            if (rk == null) rk = trouver(ci.transport(), "routing key\\s+([\\w.-]+)");
            if (q == null) q = trouver(ci.transport(), "file\\s+([\\w.-]+)");
        }
        if (q == null) avertissements.add("File RabbitMQ du connecteur non trouvée dans la fiche : à renseigner (entree.amqp.queue).");
        return new DefinitionFlux.Amqp(ex, rk, q, dlx, dlq == null && q != null ? q + ".dlq" : dlq, 10);
    }

    /** Répertoire ou chemin d'API cité dans le transport d'un contrat (ex. /in/fpay-01, /fpay06/v1/paiements-recus). */
    private static String chemin(ContratInterface ci) {
        return ci == null ? null : trouver(ci.transport(), "(/[\\w./{}-]+)");
    }

    private static String trouver(String texte, String regex) {
        Matcher m = Pattern.compile(regex, Pattern.CASE_INSENSITIVE).matcher(texte == null ? "" : texte);
        return m.find() ? m.group(1) : null;
    }

    /* ---------------- Lot / fichier ---------------- */

    private DefinitionFlux.Lot lotEntree() {
        String structure = valeurLigne("Structure");
        Matcher m = Pattern.compile("entête\\s+([\\w;]+)").matcher(structure);
        List<String> colonnes = m.find() ? List.of(m.group(1).split(";")) : null;
        if (colonnes == null) avertissements.add("Colonnes du lot d'entrée non trouvées dans la ligne « Structure ».");
        boolean trailer = structure.contains("TRAILER");
        return new DefinitionFlux.Lot(";", colonnes, trailer, structure.contains("somme des montants") ? "montant" : null);
    }

    private DefinitionFlux.Fichier fichierSortie(String code) {
        String nom = valeurLigne("Nom du fichier");
        if (nom.isEmpty()) {
            Matcher m = Pattern.compile("Fichier\\s*:\\s*(\\S+\\.csv)").matcher(texteComplet());
            nom = m.find() ? m.group(1) : code + "_{@dateTraitement|format(yyyyMMdd)}.csv";
        }
        String semaphore = nom.contains(".ok") || texteComplet().contains("sémaphore") ? ".ok" : null;
        nom = nom.split("\\s*\\+")[0].trim()
                .replace("<yyyyMMdd>", "{@dateTraitement|format(yyyyMMdd)}").replace("<HHmmss>", "{@dateTraitement|format(HHmmss)}")
                .replaceAll("<seq[^>]*>", "{@sequence}").replace("YYYYMMDD", "{@dateArrete|format(yyyyMMdd)}");
        String structure = valeurLigne("Structure");
        String trailer = null;
        Matcher t = Pattern.compile("(TRAILER;[^\\n]+)").matcher(structure);
        if (t.find()) trailer = t.group(1).trim().replace("<nombre de lignes>", "{@nbLignes}").replace("<somme des montants>", "{@somme.montant|decimal(2)}")
                .replace("<date de génération>", "{@dateTraitement|format(dd/MM/yyyy)}");
        String conv = valeurLigne("Conventions") + " " + valeurLigne("Colonnes");
        return new DefinitionFlux.Fichier(nom, ";", conv.contains("CRLF") || !conv.contains("LF") ? "CRLF" : "LF", Boolean.TRUE, null, trailer, semaphore);
    }

    /* ---------------- Erreurs ---------------- */

    private List<DefinitionFlux.ErreurCatalogue> catalogue(String code) {
        List<DefinitionFlux.ErreurCatalogue> l = new ArrayList<>();
        for (Tableau t : doc.tableaux()) {
            List<String> h = t.entete();
            if (h.size() < 4 || !h.get(0).trim().equals("Code") || !h.get(2).toLowerCase().startsWith("cause")) continue;
            for (List<String> r : t.lignes().subList(1, t.lignes().size()))
                l.add(new DefinitionFlux.ErreurCatalogue(cel(r, 0), cel(r, 1), cel(r, 2), cel(r, 3), cel(r, 4)));
        }
        return l;
    }

    private static DefinitionFlux.CodesErreur categories(List<DefinitionFlux.ErreurCatalogue> erreurs) {
        Map<String, String> c = new LinkedHashMap<>();
        for (var e : erreurs) {
            String cause = e.cause().toLowerCase(Locale.ROOT);
            String court = e.code().replaceAll(".*-", "");
            String cat = cause.contains("trailer") ? "trailer"
                    : cause.contains("doublon") || cause.contains("déjà traité") ? "doublon"
                    : cause.contains("table") ? "transco"
                    : cause.contains("obligatoire") ? "obligatoire"
                    : cause.contains("format") || cause.contains("longueur") ? "format"
                    : cause.contains("json") || cause.contains("illisible") || cause.contains("entête") || cause.contains("structure") ? "structure"
                    : cause.contains("indisponible") || cause.contains("technique") || cause.contains("timeout") ? "technique" : null;
            if (cat != null) c.putIfAbsent(cat, court);
        }
        return new DefinitionFlux.CodesErreur(c.get("structure"), c.get("obligatoire"), c.get("format"), c.get("transco"), c.get("doublon"), c.get("technique"), null, c.get("trailer"), null);
    }

    /* ---------------- Exemples ---------------- */

    private List<DefinitionFlux.Exemple> exemples(Connecteur entree, Connecteur sortie, List<DefinitionFlux.EtapeApi> etapes) {
        String entreeTxt = null;
        List<DefinitionFlux.SortieAttendue> attendues = new ArrayList<>();
        for (Tableau t : doc.tableaux()) {
            if (t.lignes().size() != 1 || t.lignes().get(0).size() != 1) continue;
            String c = t.lignes().get(0).get(0);
            String premiere = c.split("\n")[0];
            if (!premiere.matches("(?s)^CI.?\\S*\\s*[–-].*")) continue;
            String corps = c.substring(premiere.length()).trim();
            boolean coteA = premiere.matches("^CI\\S*-A\\b.*") || premiere.matches("^CI\\S*A\\s.*");
            if (coteA && entreeTxt == null) {
                entreeTxt = entree == Connecteur.BATCH_CSV ? corps : json(corps);
            } else if (!coteA) {
                if (sortie == Connecteur.BATCH_CSV) attendues.add(new DefinitionFlux.SortieAttendue("fichier", corps.replaceAll("(?m)^\\s+", "")));
                else if (sortie == Connecteur.REST_JSON) {
                    String etape = etapes.isEmpty() ? "A1" : etapes.get(0).nom();
                    for (String ligne : corps.split("\n")) {
                        Matcher h = Pattern.compile("^([A-Za-z-]+):\\s*(.+)$").matcher(ligne.trim());
                        if (h.matches() && !ligne.contains("{")) attendues.add(new DefinitionFlux.SortieAttendue(etape + "#1:" + h.group(1), h.group(2).trim()));
                    }
                    String j = json(corps);
                    if (j != null && j.startsWith("{")) attendues.add(new DefinitionFlux.SortieAttendue(etape + "#1", j));
                }
            }
        }
        if (entreeTxt == null) {
            avertissements.add("Pas d'exemple d'entrée dans la fiche : à saisir dans la console.");
            return List.of();
        }
        return List.of(new DefinitionFlux.Exemple("Exemple de la fiche (§ 6)", "fiche (import automatique)", entreeTxt, attendues.isEmpty() ? null : attendues, null));
    }

    private static String json(String texte) {
        int a = texte.indexOf('{'), b = texte.lastIndexOf('}');
        if (a < 0 || b < a) return texte;
        String j = texte.substring(a, b + 1);
        try { return MoteurTest.JSON.readTree(j).toPrettyString(); } catch (Exception e) { return j; }
    }

    /* ---------------- Utilitaires ---------------- */

    private List<String> sensibles() {
        String t = valeurLigne("Habilitations / données sensibles");
        Matcher m = Pattern.compile("[Dd]onnées sensibles identifiées\\s*:\\s*(.+)").matcher(t);
        if (!m.find()) return List.of();
        List<String> l = new ArrayList<>();
        for (String s : m.group(1).split(",")) { String n = s.trim().split("[\\s/]")[0]; if (!n.isEmpty()) l.add(n); }
        return l;
    }

    /** Valeur de la cellule qui suit un libellé (« Code flux » → « FPAY 01 »). */
    private String valeurLigne(String libelle) {
        for (Tableau t : doc.tableaux())
            for (List<String> r : t.lignes())
                for (int i = 0; i + 1 < r.size(); i++)
                    if (r.get(i).trim().equalsIgnoreCase(libelle)) return r.get(i + 1).trim();
        return "";
    }

    private String valeurColonne(String libelle) { return valeurLigne(libelle); }

    private String premierTexte(String libelle) { return valeurLigne(libelle); }

    private String texteComplet() {
        StringBuilder sb = new StringBuilder();
        for (var b : doc.blocs()) {
            if (b instanceof Paragraphe p) sb.append(p.texte()).append('\n');
            else for (List<String> r : ((Tableau) b).lignes()) sb.append(String.join(" | ", r)).append('\n');
        }
        return sb.toString();
    }
}
