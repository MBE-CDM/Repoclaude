package ma.eqdom.middleware.moteur;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ma.eqdom.middleware.moteur.eval.Contexte;
import ma.eqdom.middleware.moteur.eval.ErreurTransformation;
import ma.eqdom.middleware.moteur.eval.ErreurTransformation.Categorie;
import ma.eqdom.middleware.moteur.eval.Evaluateur;
import ma.eqdom.middleware.moteur.eval.Modele;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.ChampEntree;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.Connecteur;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.EtapeApi;
import ma.eqdom.middleware.moteur.modele.DefinitionFlux.RegleMapping;
import ma.eqdom.middleware.moteur.modele.ResultatTest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Moteur générique exécuté en mode test (console) : connecteur d'entrée → contrôles → mapping/transco →
 * connecteur de sortie, avec les systèmes cibles SIMULÉS (rien n'est réellement envoyé).
 * Le comportement dépend uniquement de la définition du flux : ajouter une fiche = ajouter un fichier flux/*.yml.
 */
public class MoteurTest {
    public static final ObjectMapper JSON = JsonMapper.builder()
            .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
            .enable(JsonGenerator.Feature.WRITE_BIGDECIMAL_AS_PLAIN)
            .disable(SerializationFeature.INDENT_OUTPUT).build();

    /** Une unité d'entrée : message JSON, ligne de lot ou ligne SQL. */
    private record UniteEntree(int numero, Map<String, Object> donnees, String erreurStructure) {}

    private final DefinitionFlux def;
    private final Map<String, String> options;
    private final ResultatTest r = new ResultatTest();
    private final LocalDateTime dateTraitement;

    public MoteurTest(DefinitionFlux def, Map<String, String> options) {
        this.def = def;
        this.options = options == null ? Map.of() : options;
        String d = this.options.get("dateTraitement");
        this.dateTraitement = d == null || d.isBlank() ? LocalDateTime.now().withNano(0) : LocalDateTime.parse(d.replace("Z", ""));
    }

    public ResultatTest executer(String entree) {
        r.flux = def.code();
        r.pattern = def.pattern() == null ? "?" : def.pattern().entree() + " → " + def.pattern().sortie() + (def.pattern().cardinalite() == null ? "" : " (" + def.pattern().cardinalite() + ")");
        List<UniteEntree> unites;
        try {
            unites = lire(entree);
        } catch (ErreurTransformation e) {
            r.statut = "REJETE";
            String c = e instanceof ErreurLot && def.codesErreur() != null && def.codesErreur().trailer() != null ? codeFiche(def.codesErreur().trailer()) : code(e.categorie());
            r.resume = c + " – " + e.getMessage() + (def.entree().type() == Connecteur.BATCH_CSV ? " : lot entier rejeté, aucun appel" : "");
            r.etape("Réception " + def.entree().type(), "REJETE", r.resume);
            return r;
        }
        r.etape("Réception " + def.entree().type(), "OK", unites.size() + " unité(s) reçue(s)" + (def.entree().endpoint() == null ? "" : " sur " + def.entree().endpoint()));

        List<Map<String, String>> lignesAcceptees = new ArrayList<>();
        Set<String> cles = new HashSet<>();
        boolean transmettre = "TRANSMETTRE".equalsIgnoreCase(def.entree().politiqueAnomalie());

        for (UniteEntree u : unites) r.unites.add(traiterUnite(u, cles::add, transmettre, lignesAcceptees));
        long rejets = r.unites.stream().filter(u -> "REJETE".equals(u.statut)).count();
        long doublons = r.unites.stream().filter(u -> "DOUBLON".equals(u.statut)).count();
        r.etape("Contrôles techniques et mapping", rejets > 0 ? "PARTIEL" : "OK",
                (unites.size() - rejets - doublons) + " conforme(s), " + rejets + " rejetée(s)" + (rejets > 0 && def.entree().type() == Connecteur.RABBITMQ_JSON ? " → DLQ" : "") + ", " + doublons + " doublon(s)");

        switch (def.sortie().type()) {
            case BATCH_CSV -> fichierLot(lignesAcceptees);
            case RABBITMQ_JSON -> messages(lignesAcceptees);
            case REST_JSON -> { }
            case SQL -> r.etape("Sortie", "NON_SUPPORTE", "SQL n'est pas un connecteur de sortie");
        }
        if (def.sortie().compteRendu() != null) fichierCompteRendu();
        if (def.sortie().reponse() != null) reponseExposee();

        compteurs();
        comparer();
        return r;
    }


    /** Traite une unité : contrôles du contrat, doublon, mapping. Une ligne conforme est ajoutée à lignesAcceptees. */
    private ResultatTest.Unite traiterUnite(UniteEntree u, java.util.function.Predicate<String> nouvelleCle, boolean transmettre, List<Map<String, String>> lignesAcceptees) {
        ResultatTest.Unite res = new ResultatTest.Unite();
        res.numero = u.numero();
        Contexte ctx = contexte(u);
        if (u.erreurStructure() != null) {
            rejeter(res, def.entree().type() == Connecteur.BATCH_CSV ? Categorie.OBLIGATOIRE : Categorie.STRUCTURE, u.erreurStructure());
            ctx.variable("statut", "REJETE").variable("codeErreur", res.code).variable("message", res.message);
            compteRendu(u, ctx, res);
            return res;
        }

        // 1. Contrôles du contrat d'entrée (CI-A)
        List<ResultatTest.Anomalie> controles = controler(u.donnees(), ctx);
        // 2. Doublon technique
        if (def.entree().cleDoublon() != null) {
            // Plusieurs clés possibles séparées par « ; » (ex. FPAY-01 : eventId ; id_avis dans le lot)
            String doublon = null;
            for (String modeleCle : def.entree().cleDoublon().split("\\s*;\\s*")) {
                String cle = Modele.evaluer(modeleCle, ctx);
                if (res.identifiant == null) res.identifiant = cle;
                if (!cle.isEmpty() && !nouvelleCle.test(modeleCle + "=" + cle) && doublon == null) doublon = cle;
            }
            String cle = doublon;
            if (cle != null) {
                res.statut = "DOUBLON"; res.code = code(Categorie.DOUBLON); res.message = "doublon technique (" + cle + ") : non ajouté, acquitté et journalisé";
                ctx.variable("statut", "DOUBLON").variable("codeErreur", res.code).variable("message", res.message);
                compteRendu(u, ctx, res);
                return res;
            }
        }
        if (!controles.isEmpty() && !transmettre) {
            res.anomalies.addAll(controles);
            res.statut = "REJETE"; res.code = controles.get(0).code(); res.message = controles.get(0).message();
            ctx.variable("statut", "REJETE").variable("codeErreur", res.code).variable("message", res.message);
            compteRendu(u, ctx, res);
            return res;
        }
        res.anomalies.addAll(controles);

        // 3. Mapping (sorties fichier / message) ou enchaînement d'API
        if (def.sortie().type() == Connecteur.REST_JSON) {
            appelsApi(u, ctx, res, transmettre);
            compteRendu(u, ctx, res);
            return res;
        }
        Evaluateur ev = new Evaluateur(def.mapping(), ctx);
        Map<String, String> ligne = ev.evaluerTout();
        res.trace.addAll(ev.trace());
        for (Evaluateur.Anomalie a : ev.anomalies()) res.anomalies.add(new ResultatTest.Anomalie(code(a.categorie()), a.champ(), a.message()));
        if (!res.anomalies.isEmpty() && !transmettre) {
            res.statut = "REJETE"; res.code = res.anomalies.get(0).code(); res.message = res.anomalies.get(0).message();
            return res;
        }
        res.statut = res.anomalies.isEmpty() ? "ACCEPTE" : "TRANSMIS_AVEC_ANOMALIES";
        if (res.identifiant == null) res.identifiant = ligne.values().stream().findFirst().orElse("");
        lignesAcceptees.add(ligne);
        return res;
    }

    /* ---------------- API utilisée par les connecteurs réels (runtime) ---------------- */

    /** Résultat du traitement d'un message reçu : unité (statut, code de la fiche) et ligne de sortie si conforme. */
    public record Traitement(ResultatTest.Unite unite, Map<String, String> ligne) {}

    /**
     * Traite un message unitaire reçu par un connecteur (RabbitMQ, API) avec exactement les mêmes contrôles et le même
     * mapping que la console. nouvelleCle : registre persistant des clés de doublon (renvoie false si déjà vue).
     */
    public Traitement traiterMessage(String texte, int numero, java.util.function.Predicate<String> nouvelleCle) {
        List<UniteEntree> l;
        try { l = lireJson(texte); }
        catch (ErreurTransformation e) {
            ResultatTest.Unite u = new ResultatTest.Unite();
            u.numero = numero;
            rejeter(u, Categorie.STRUCTURE, e.getMessage());
            return new Traitement(u, null);
        }
        if (l.size() != 1) {
            ResultatTest.Unite u = new ResultatTest.Unite();
            u.numero = numero;
            rejeter(u, Categorie.STRUCTURE, "un message doit contenir un seul objet JSON");
            return new Traitement(u, null);
        }
        UniteEntree ue = new UniteEntree(numero, l.get(0).donnees(), l.get(0).erreurStructure());
        List<Map<String, String>> lignes = new ArrayList<>();
        ResultatTest.Unite res = traiterUnite(ue, nouvelleCle, "TRANSMETTRE".equalsIgnoreCase(def.entree().politiqueAnomalie()), lignes);
        return new Traitement(res, lignes.isEmpty() ? null : lignes.get(0));
    }

    /** Fichier lot généré (nom, contenu, sémaphore) et totaux de contrôle du trailer. */
    public record FichierLot(String nom, String contenu, String semaphore, int lignes, String sommeMontant) {}

    /** Génère le fichier lot d'un flux à partir des lignes mappées (entête, lignes, trailer), comme la console. */
    public static FichierLot genererLot(DefinitionFlux def, List<Map<String, String>> lignes, LocalDateTime date, String sequence) {
        Map<String, String> o = new java.util.HashMap<>();
        o.put("dateTraitement", date.toString());
        o.put("sequence", sequence);
        MoteurTest m = new MoteurTest(def, o);
        m.fichierLot(lignes);
        ResultatTest.Sortie f = m.r.sorties.stream().filter(x -> x.nom.equals("fichier")).findFirst().orElse(null);
        if (f == null) return null;
        String nom = f.destination.substring(f.destination.lastIndexOf('/') + 1);
        String sem = def.sortie().fichier().semaphore() == null ? null : semaphore(nom, def.sortie().fichier().semaphore());
        BigDecimal somme = BigDecimal.ZERO;
        for (Map<String, String> l : lignes) { String v = l.getOrDefault("montant", ""); if (v.matches("-?\\d+(\\.\\d+)?")) somme = somme.add(new BigDecimal(v)); }
        return new FichierLot(nom, f.contenu, sem, lignes.size(), somme.toPlainString());
    }

    /* ---------------- Réception (CI-A) ---------------- */

    private List<UniteEntree> lire(String texte) {
        if (texte == null || texte.isBlank()) throw new ErreurTransformation(Categorie.STRUCTURE, "entrée vide");
        return switch (def.entree().type()) {
            case RABBITMQ_JSON, REST_JSON, SQL -> lireJson(texte);
            case BATCH_CSV -> lireLot(texte);
        };
    }

    @SuppressWarnings("unchecked")
    private List<UniteEntree> lireJson(String texte) {
        JsonNode n;
        try { n = JSON.readTree(texte); }
        catch (com.fasterxml.jackson.core.JsonProcessingException e) { throw new ErreurTransformation(Categorie.STRUCTURE, "JSON invalide : " + e.getOriginalMessage()); }
        List<UniteEntree> l = new ArrayList<>();
        List<JsonNode> elements = new ArrayList<>();
        if (n.isArray()) n.forEach(elements::add); else elements.add(n);
        int i = 0;
        for (JsonNode e : elements) {
            i++;
            if (!e.isObject()) { l.add(new UniteEntree(i, Map.of(), "structure JSON non conforme : objet attendu")); continue; }
            l.add(new UniteEntree(i, JSON.convertValue(e, Map.class), null));
        }
        return l;
    }

    private List<UniteEntree> lireLot(String texte) {
        var lot = def.entree().lot();
        String sep = lot.separateur() == null ? ";" : lot.separateur();
        List<String> lignes = new ArrayList<>(List.of(texte.replace("\r\n", "\n").replace('\r', '\n').split("\n")));
        lignes.removeIf(String::isBlank);
        if (lignes.isEmpty()) throw new ErreurTransformation(Categorie.STRUCTURE, "lot vide");
        List<String> entete = List.of(lignes.get(0).replace("﻿", "").trim().split(java.util.regex.Pattern.quote(sep), -1));
        if (lot.colonnes() != null && !entete.equals(lot.colonnes()))
            throw new ErreurTransformation(Categorie.STRUCTURE, "entête non conforme : attendu " + String.join(sep, lot.colonnes()));
        List<String> details = lignes.subList(1, lignes.size());
        if (Boolean.TRUE.equals(lot.trailer())) {
            String dernier = details.isEmpty() ? "" : details.get(details.size() - 1);
            if (!dernier.startsWith("TRAILER")) throw new ErreurLot("trailer absent");
            String[] t = dernier.split(java.util.regex.Pattern.quote(sep), -1);
            details = details.subList(0, details.size() - 1);
            if (t.length < 3) throw new ErreurLot("trailer incomplet : " + dernier);
            if (Long.parseLong(t[1].trim()) != details.size()) throw new ErreurLot("trailer : " + t[1].trim() + " lignes annoncées, " + details.size() + " reçues");
            if (lot.champSomme() != null) {
                int idx = entete.indexOf(lot.champSomme());
                BigDecimal somme = BigDecimal.ZERO;
                for (String d : details) { String[] c = d.split(java.util.regex.Pattern.quote(sep), -1); if (idx < c.length && c[idx].matches("\\d+")) somme = somme.add(new BigDecimal(c[idx])); }
                if (somme.compareTo(new BigDecimal(t[2].trim())) != 0) throw new ErreurLot("trailer : somme annoncée " + t[2].trim() + ", somme des lignes " + somme);
            }
            r.etape("Contrôle du lot (entête, trailer)", "OK", details.size() + " lignes, somme conforme");
        }
        List<UniteEntree> l = new ArrayList<>();
        int i = 0;
        for (String d : details) {
            i++;
            String[] c = d.split(java.util.regex.Pattern.quote(sep), -1);
            Map<String, Object> m = new LinkedHashMap<>();
            for (int k = 0; k < entete.size(); k++) m.put(entete.get(k), k < c.length ? c[k] : null);
            l.add(new UniteEntree(i, m, c.length == entete.size() ? null : "nombre de colonnes incorrect (" + c.length + " au lieu de " + entete.size() + ")"));
        }
        return l;
    }

    /** Erreur de niveau lot (trailer) : lot entier rejeté, aucun appel. */
    private class ErreurLot extends ErreurTransformation {
        ErreurLot(String m) { super(Categorie.STRUCTURE, m); }
    }

    private Contexte contexte(UniteEntree u) {
        Contexte c = new Contexte(u.donnees(), def.transcos(), dateTraitement);
        c.variable("numLigne", String.valueOf(u.numero()));
        c.variable("nomLot", options.getOrDefault("nomLot", ""));
        c.variable("sequence", options.getOrDefault("sequence", "001"));
        String da = options.get("dateArrete");
        c.variable("dateArrete", da == null || da.isBlank() ? dateTraitement.toLocalDate().minusDays(1).toString() : da);
        return c;
    }

    /* ---------------- Contrôles du contrat d'entrée ---------------- */

    private List<ResultatTest.Anomalie> controler(Map<String, Object> d, Contexte ctx) {
        List<ResultatTest.Anomalie> l = new ArrayList<>();
        if (def.entree().champs() == null) return l;
        for (ChampEntree c : def.entree().champs()) {
            Object brut = Contexte.chemin(d, c.nom());
            String v = Contexte.texte(brut);
            boolean requis = Boolean.TRUE.equals(c.obligatoire());
            if (c.obligatoireSi() != null) requis = Modele.condition(c.obligatoireSi(), ctx);
            if (brut == null || v.isEmpty()) {
                if (requis) l.add(new ResultatTest.Anomalie(code(Categorie.OBLIGATOIRE), c.nom(), c.nom() + " : champ obligatoire absent"));
                continue;
            }
            String err = verifier(c, brut, v);
            if (err != null) l.add(new ResultatTest.Anomalie(code(err.startsWith("TRANSCO:") ? Categorie.TRANSCO : Categorie.FORMAT), c.nom(), c.nom() + " : " + err.replaceFirst("^TRANSCO:", "")));
        }
        return l;
    }

    private String verifier(ChampEntree c, Object brut, String v) {
        String type = c.type() == null ? "STRING" : c.type().toUpperCase();
        try {
            switch (type) {
                case "INTEGER" -> { if (!(brut instanceof Number n && new BigDecimal(n.toString()).stripTrailingZeros().scale() <= 0) && !v.matches("-?\\d+")) return "entier attendu, reçu « " + v + " »"; }
                case "NUMBER" -> { if (!(brut instanceof Number) && !v.matches("-?\\d+(\\.\\d+)?")) return "nombre attendu, reçu « " + v + " »"; }
                case "DATE" -> LocalDate.parse(v, DateTimeFormatter.ofPattern((c.format() == null ? "yyyy-MM-dd" : c.format()).replace("yyyy", "uuuu")).withResolverStyle(ResolverStyle.STRICT));
                case "DATETIME" -> OffsetDateTime.parse(v);
                case "UUID" -> UUID.fromString(v);
                case "STRING" -> { }
                default -> { }
            }
        } catch (Exception e) {
            return type.toLowerCase() + " invalide : « " + v + " »" + (c.format() != null ? " (format " + c.format() + ")" : "");
        }
        if (c.longueur() != null && v.length() != c.longueur()) return "longueur " + v.length() + " au lieu de " + c.longueur();
        if (c.longueurMax() != null && v.length() > c.longueurMax()) return "longueur " + v.length() + " > " + c.longueurMax();
        if (c.regex() != null && !v.matches(c.regex())) return "format non conforme (" + c.regex() + ") : « " + v + " »";
        if (c.valeurs() != null && !c.valeurs().isEmpty() && !c.valeurs().contains(v)) return "valeur « " + v + " » non attendue (" + String.join(", ", c.valeurs()) + ")";
        return null;
    }

    private void rejeter(ResultatTest.Unite res, Categorie cat, String message) {
        res.statut = "REJETE"; res.code = code(cat); res.message = message;
        res.anomalies.add(new ResultatTest.Anomalie(res.code, "—", message));
    }

    String code(Categorie c) {
        var ce = def.codesErreur();
        String code = ce == null ? null : switch (c) {
            case STRUCTURE -> ce.structure();
            case OBLIGATOIRE -> ce.obligatoire();
            case FORMAT -> ce.format();
            case TRANSCO -> ce.transco();
            case DOUBLON -> ce.doublon();
        };
        return code == null ? c.name() : (code.contains("-") ? code : def.code() + "-" + code);
    }

    private String codeFiche(String c) { return c == null ? null : c.contains("-") ? c : def.code() + "-" + c; }

    /* ---------------- Sortie fichier (lot / photo) ---------------- */

    private void fichierLot(List<Map<String, String>> lignes) {
        var f = def.sortie().fichier();
        if (lignes.isEmpty()) {
            r.etape("Génération du fichier", "AUCUN", "aucune ligne conforme : aucun fichier produit (un lot vide n'est jamais déposé)");
            return;
        }
        String sep = f.separateur() == null ? ";" : f.separateur();
        String eol = "LF".equalsIgnoreCase(f.finDeLigne()) ? "\n" : "\r\n";
        List<String> colonnes = def.mapping().stream().map(RegleMapping::cible).toList();
        StringBuilder sb = new StringBuilder();
        if (!Boolean.FALSE.equals(f.entete())) sb.append(String.join(sep, colonnes)).append(eol);
        for (Map<String, String> l : lignes) sb.append(String.join(sep, colonnes.stream().map(c -> champCsv(l.getOrDefault(c, ""), sep)).toList())).append(eol);
        Contexte ctx = contexteGlobal();
        ctx.variable("nbLignes", String.valueOf(lignes.size()));
        for (String c : colonnes) {
            BigDecimal s = BigDecimal.ZERO; boolean num = true;
            for (Map<String, String> l : lignes) { String v = l.getOrDefault(c, ""); if (v.matches("-?\\d+(\\.\\d+)?")) s = s.add(new BigDecimal(v)); else if (!v.isEmpty()) num = false; }
            if (num) ctx.variable("somme." + c, s.toPlainString());
        }
        if (f.trailer() != null) sb.append(Modele.evaluer(f.trailer(), ctx)).append(eol);
        String nom = Modele.evaluer(f.nom(), ctx);
        ResultatTest.Sortie s = sortie("fichier", "FICHIER", destination(nom), sb.toString());
        s.commentaire = "Dépôt atomique : " + nom + ".tmp → " + nom + (f.semaphore() != null ? " → " + semaphore(nom, f.semaphore()) : "");
        if (f.semaphore() != null) sortie("semaphore", "FICHIER", destination(semaphore(nom, f.semaphore())), "");
        r.etape("Génération du fichier " + nom, "OK", lignes.size() + " ligne(s)" + (f.trailer() != null ? ", trailer contrôlé" : ""));
        r.etape("Livraison " + def.sortie().type() + " (simulée)", "OK", "→ " + destination(nom));
    }

    private static String semaphore(String nom, String s) { return s.startsWith(".") ? nom.replaceFirst("\\.[^.]+$", "") + s : Modele.evaluer(s, null); }

    private String destination(String nom) { return (def.sortie().endpoint() == null ? "" : def.sortie().endpoint().replaceFirst("/$", "") + "/") + nom; }

    static String champCsv(String v, String sep) {
        return v.contains(sep) || v.contains("\"") || v.contains("\n") || v.contains("\r") ? "\"" + v.replace("\"", "\"\"") + "\"" : v;
    }

    private Contexte contexteGlobal() {
        Contexte c = new Contexte(Map.of(), def.transcos(), dateTraitement);
        c.variable("sequence", options.getOrDefault("sequence", "001"));
        c.variable("nomLot", options.getOrDefault("nomLot", ""));
        String da = options.get("dateArrete");
        c.variable("dateArrete", da == null || da.isBlank() ? dateTraitement.toLocalDate().minusDays(1).toString() : da);
        return c;
    }

    /* ---------------- Sortie messages RabbitMQ ---------------- */

    private void messages(List<Map<String, String>> lignes) {
        int i = 0;
        for (Map<String, String> l : lignes) {
            ObjectNode o = JSON.createObjectNode();
            for (RegleMapping rm : def.mapping()) poser(o, rm.cible(), l.get(rm.cible()), rm.type(), true);
            sortie("message#" + (++i), "MESSAGE", def.sortie().endpoint(), joli(o));
        }
        r.etape("Publication RabbitMQ (simulée)", "OK", lignes.size() + " message(s) → " + def.sortie().endpoint());
    }

    /* ---------------- Sortie API REST (1 ou N étapes) ---------------- */

    private void appelsApi(UniteEntree u, Contexte ctx, ResultatTest.Unite res, boolean transmettre) {
        String derniere = "";
        for (EtapeApi e : def.sortie().etapes()) {
            Evaluateur ev = new Evaluateur(e.corps() == null ? List.of() : e.corps(), ctx);
            Map<String, String> corps = ev.evaluerTout();
            res.trace.addAll(ev.trace());
            List<ResultatTest.Anomalie> an = ev.anomalies().stream().map(a -> new ResultatTest.Anomalie(code(a.categorie()), e.nom() + "." + a.champ(), a.message())).toList();
            if (!an.isEmpty() && !transmettre) {
                res.anomalies.addAll(an);
                res.statut = "REJETE"; res.code = an.get(0).code(); res.message = an.get(0).message() + " (aucun appel)";
                ctx.variable("statut", "REJETE").variable("codeErreur", res.code).variable("message", res.message).variable("categorie", an.get(0).code());
                ctx.variable("categorieRejet", ev.anomalies().get(0).categorie().name());
                return;
            }
            ObjectNode body = JSON.createObjectNode();
            for (RegleMapping rm : e.corps() == null ? List.<RegleMapping>of() : e.corps()) poser(body, rm.cible(), corps.get(rm.cible()), rm.type(), true);
            Map<String, String> entetes = new LinkedHashMap<>();
            entetes.put("Content-Type", "application/json");
            if (e.entetes() != null) e.entetes().forEach((k, v) -> entetes.put(k, Modele.evaluer(v, ctx)));
            String url = (def.sortie().endpoint() == null ? "" : def.sortie().endpoint().replaceFirst("/$", "")) + Modele.evaluer(e.chemin(), ctx);

            int tentatives = e.tentatives() == null ? 1 : e.tentatives();
            int statut = 0; String reponse = "";
            int essais = 0;
            for (; essais < tentatives; essais++) {
                statut = statutSimule(e, u.numero());
                reponse = corpsSimule(e);
                if (!e.codes().retry().contains(statut)) break;
            }
            ResultatTest.Sortie s = sortie(e.nom() + "#" + u.numero(), "APPEL_API", (e.methode() == null ? "POST" : e.methode()) + " " + url, joli(body));
            s.entetes = entetes;
            s.statutSimule = statut;
            s.reponseSimulee = reponse;
            if (essais > 0) s.commentaire = (Math.min(essais + 1, tentatives)) + " tentative(s)";
            ctx.variable("httpStatus", String.valueOf(statut));
            if (e.codes().succes().contains(statut)) {
                derniere = e.nom();
                ctx.variable("etapeReussie", e.nom());
                if (e.extraire() != null) {
                    try {
                        JsonNode rep = JSON.readTree(reponse == null || reponse.isBlank() ? "{}" : reponse);
                        e.extraire().forEach((var, ptr) -> ctx.variable("etape." + e.nom() + "." + var, Contexte.texte(rep.at(ptr).isMissingNode() ? null : rep.at(ptr).asText())));
                    } catch (Exception ex) { /* réponse simulée non JSON */ }
                }
                if (statut == 409 && def.sortie().etapes().size() == 1) { /* déjà intégré : traité */ }
                continue;
            }
            if (e.codes().rejet().contains(statut)) {
                res.statut = "REJETE"; res.code = codeFiche(e.codeRejet());
                res.message = "rejet fonctionnel " + e.nom() + " (HTTP " + statut + ")" + (reponse == null || reponse.isBlank() ? "" : " : " + reponse);
                ctx.variable("statut", "REJETE").variable("codeErreur", res.code).variable("message", res.message).variable("categorieRejet", "REJET_CIBLE");
                return;
            }
            res.statut = "A_REJOUER"; res.code = codeFiche(def.codesErreur() == null ? null : def.codesErreur().technique());
            res.message = e.nom() + " indisponible (HTTP " + statut + ") après " + tentatives + " tentative(s) – reprise à l'étape " + e.nom();
            ctx.variable("statut", "A_REJOUER").variable("codeErreur", res.code).variable("message", res.message).variable("categorieRejet", "TECHNIQUE");
            return;
        }
        res.statut = "TRAITE";
        res.message = "toutes les étapes réussies (" + derniere + ")";
        ctx.variable("statut", "TRAITE").variable("codeErreur", "").variable("message", "").variable("categorieRejet", "");
        if (res.anomalies.isEmpty() == false) res.message += " ; anomalies transmises";
    }

    private int statutSimule(EtapeApi e, int numero) {
        String o = options.get("reponse." + e.nom());
        if (o != null && !o.isBlank()) {
            String[] l = o.split("\\s*,\\s*");
            return Integer.parseInt(l[Math.min(numero, l.length) - 1].trim());
        }
        return e.simulation() != null && e.simulation().statut() != null ? e.simulation().statut() : 200;
    }

    private String corpsSimule(EtapeApi e) {
        String o = options.get("corps." + e.nom());
        if (o != null && !o.isBlank()) return o;
        return e.simulation() == null || e.simulation().corps() == null ? "" : e.simulation().corps();
    }

    /** Pose une valeur dans un objet JSON (chemins « a.b » et « liste[0].c »), typée. */
    static void poser(ObjectNode racine, String chemin, String valeur, String type, boolean omettreVides) {
        if ((valeur == null || valeur.isEmpty()) && omettreVides) return;
        String[] parties = chemin.split("\\.");
        ObjectNode cur = racine;
        for (int i = 0; i < parties.length; i++) {
            String p = parties[i];
            boolean dernier = i == parties.length - 1;
            int b = p.indexOf('[');
            if (b > 0) {
                String nom = p.substring(0, b);
                int idx = Integer.parseInt(p.substring(b + 1, p.length() - 1));
                ArrayNode arr = cur.has(nom) ? (ArrayNode) cur.get(nom) : cur.putArray(nom);
                while (arr.size() <= idx) arr.addObject();
                if (dernier) { arr.set(idx, valeurJson(valeur, type)); return; }
                cur = (ObjectNode) arr.get(idx);
            } else if (dernier) {
                cur.set(p, valeurJson(valeur, type));
            } else {
                cur = cur.has(p) ? (ObjectNode) cur.get(p) : cur.putObject(p);
            }
        }
    }

    private static JsonNode valeurJson(String v, String type) {
        if (v == null || v.isEmpty()) return JSON.nullNode();
        try {
            if ("NUMBER".equalsIgnoreCase(type)) return JSON.getNodeFactory().numberNode(new BigDecimal(v));
            if ("INTEGER".equalsIgnoreCase(type)) return JSON.getNodeFactory().numberNode(Long.parseLong(v));
        } catch (NumberFormatException e) { /* valeur non numérique transmise telle quelle (passe-plat) */ }
        return JSON.getNodeFactory().textNode(v);
    }

    /* ---------------- Compte rendu (ex. FPAY-02) et réponse exposée (ex. FPAY-06) ---------------- */

    private final List<Map<String, String>> lignesCompteRendu = new ArrayList<>();
    private record UniteContexte(ResultatTest.Unite unite, Contexte ctx) {}
    private final List<UniteContexte> contextesReponse = new ArrayList<>();

    private void compteRendu(UniteEntree u, Contexte ctx, ResultatTest.Unite res) {
        contextesReponse.add(new UniteContexte(res, ctx));
        if (def.sortie().compteRendu() == null) return;
        ctx.variable("statut", res.statut == null ? "" : res.statut).variable("codeErreur", res.code == null ? "" : res.code)
                .variable("message", res.message == null ? "" : res.message);
        Evaluateur ev = new Evaluateur(def.sortie().compteRendu().colonnes(), ctx);
        lignesCompteRendu.add(ev.evaluerTout());
    }

    private void fichierCompteRendu() {
        var f = def.sortie().compteRendu();
        String sep = f.separateur() == null ? ";" : f.separateur();
        String eol = "LF".equalsIgnoreCase(f.finDeLigne()) ? "\n" : "\r\n";
        List<String> cols = f.colonnes().stream().map(RegleMapping::cible).toList();
        StringBuilder sb = new StringBuilder(String.join(sep, cols)).append(eol);
        for (Map<String, String> l : lignesCompteRendu) sb.append(String.join(sep, cols.stream().map(c -> champCsv(l.getOrDefault(c, ""), sep)).toList())).append(eol);
        Contexte ctx = contexteGlobal();
        ctx.variable("nbLignes", String.valueOf(r.unites.size()));
        for (String st : List.of("TRAITE", "DOUBLON", "REJETE", "A_REJOUER")) ctx.variable("nb" + st, String.valueOf(r.unites.stream().filter(u -> st.equals(u.statut)).count()));
        if (f.trailer() != null) sb.append(Modele.evaluer(f.trailer(), ctx)).append(eol);
        String nom = Modele.evaluer(f.nom(), ctx);
        sortie("compteRendu", "FICHIER", nom, sb.toString());
        r.etape("Compte rendu " + nom, "OK", "déposé pour l'émetteur (simulé)");
    }

    private void reponseExposee() {
        var rep = def.sortie().reponse();
        for (UniteContexte uc : contextesReponse) {
            ResultatTest.Unite u = uc.unite();
            Contexte ctx = uc.ctx();
            String st = u.statut;
            String categorie = ctx.variables().getOrDefault("categorieRejet", "");
            int http;
            String statutMetier;
            Map<String, Integer> s = rep.statuts() == null ? Map.of() : rep.statuts();
            if ("TRAITE".equals(st)) { http = rep.statutSucces() == null ? 200 : rep.statutSucces(); statutMetier = "VALIDATED"; }
            else if ("DOUBLON".equals(st)) { http = s.getOrDefault("doublon", 409); statutMetier = "ALREADY_INTEGRATED"; }
            else if ("A_REJOUER".equals(st)) { http = s.getOrDefault("technique", 503); statutMetier = "RETRY_LATER"; }
            else if ("REJET_CIBLE".equals(categorie)) { http = s.getOrDefault("rejetCible", 422); statutMetier = "REJECTED"; }
            else if (u.code != null && u.code.equals(code(Categorie.TRANSCO))) { http = s.getOrDefault("transco", 422); statutMetier = "REJECTED"; }
            else { http = s.getOrDefault("validation", 400); statutMetier = "REJECTED"; }
            ctx.variable("statutReponse", statutMetier).variable("codeErreur", u.code == null ? "" : u.code).variable("message", "TRAITE".equals(st) || u.message == null ? "" : u.message);
            Evaluateur ev = new Evaluateur(rep.corps(), ctx);
            Map<String, String> v = ev.evaluerTout();
            ObjectNode o = JSON.createObjectNode();
            for (RegleMapping rm : rep.corps()) poser(o, rm.cible(), v.get(rm.cible()), rm.type(), true);
            ResultatTest.Sortie so = sortie("reponse#" + u.numero, "REPONSE", "HTTP " + http + " → appelant", joli(o));
            so.statutSimule = http;
        }
        r.etape("Réponse synchrone à l'appelant", "OK", contextesReponse.size() + " réponse(s)");
    }

    /** JSON indenté, montants conservés tels quels (1523.50 reste 1523.50). */
    static String joli(JsonNode n) {
        try { return JSON.writerWithDefaultPrettyPrinter().writeValueAsString(n); } catch (Exception e) { return n.toString(); }
    }

    /* ---------------- Synthèse et comparaison à la fiche ---------------- */

    private ResultatTest.Sortie sortie(String nom, String type, String destination, String contenu) {
        ResultatTest.Sortie s = new ResultatTest.Sortie();
        s.nom = nom; s.type = type; s.destination = destination; s.contenu = contenu;
        r.sorties.add(s);
        return s;
    }

    private void compteurs() {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("unites", r.unites.size());
        for (String st : List.of("ACCEPTE", "TRANSMIS_AVEC_ANOMALIES", "TRAITE", "DOUBLON", "REJETE", "A_REJOUER")) {
            long k = r.unites.stream().filter(u -> st.equals(u.statut)).count();
            if (k > 0) c.put(st, k);
        }
        r.compteurs = c;
        boolean rejet = r.unites.stream().anyMatch(u -> "REJETE".equals(u.statut) || "A_REJOUER".equals(u.statut));
        boolean anomalies = r.unites.stream().anyMatch(u -> !u.anomalies.isEmpty() || "DOUBLON".equals(u.statut));
        r.statut = r.unites.stream().allMatch(u -> "REJETE".equals(u.statut)) ? "REJETE" : rejet ? "PARTIEL" : anomalies ? "OK_AVEC_ANOMALIES" : "OK";
        r.resume = c.toString();
    }

    private void comparer() {
        String nomExemple = options.get("exemple");
        if (nomExemple == null || def.exemples() == null) return;
        def.exemples().stream().filter(e -> nomExemple.equals(e.nom())).findFirst().ifPresent(ex -> {
            if (ex.sortiesAttendues() == null) return;
            for (var att : ex.sortiesAttendues()) {
                String[] p = att.sortie().split(":", 2);
                ResultatTest.Sortie s = r.sorties.stream().filter(x -> x.nom.equals(p[0])).findFirst().orElse(null);
                if (s == null) { r.comparaisons.add(new ResultatTest.Comparaison(att.sortie(), false, att.contenu(), null, "sortie non produite")); continue; }
                String obtenu = p.length > 1 ? (s.entetes == null ? null : s.entetes.get(p[1])) : s.contenu;
                r.comparaisons.add(Comparateur.comparer(att.sortie(), att.contenu(), obtenu));
            }
        });
    }
}
