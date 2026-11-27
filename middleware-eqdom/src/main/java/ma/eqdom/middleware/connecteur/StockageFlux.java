package ma.eqdom.middleware.connecteur;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Stockage persistant d'un flux (survit au redémarrage du middleware – RES-04 « aucun message perdu ; lot en cours conservé ») :
 * lot en cours (une ligne JSON par message accepté, écrite avant l'ACK), clés de doublon déjà vues, séquence des lots par jour,
 * historique des lots déposés, fichiers en attente de redépôt, archives.
 */
public class StockageFlux {
    private static final ObjectMapper JSON = new ObjectMapper().registerModule(new JavaTimeModule()).disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    /** Ligne du lot en cours : message accepté et sa ligne mappée. */
    public record LigneLot(int numero, Instant recuLe, String identifiant, Map<String, String> ligne) {}

    /** Lot clôturé : fichier généré et état du dépôt. */
    public record Lot(String nom, int lignes, String somme, Instant clotureLe, String statut, Instant deposeLe, String destination, String erreur) {}

    private final Path dir;
    private final Set<String> cles = new HashSet<>();

    public StockageFlux(Path racine, String code) {
        this.dir = racine.resolve(code);
        try {
            Files.createDirectories(dir.resolve("archive"));
            Files.createDirectories(dir.resolve("a-deposer"));
            Path c = dir.resolve("cles.txt");
            if (Files.exists(c)) cles.addAll(Files.readAllLines(c, StandardCharsets.UTF_8));
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public Path dossier() { return dir; }

    /* ---------- Clés de doublon (idempotence) ---------- */

    /** Enregistre la clé ; false si elle a déjà été vue (doublon). Persisté avant l'ACK. */
    public synchronized boolean nouvelleCle(String cle) {
        if (!cles.add(cle)) return false;
        ecrire("cles.txt", cle + "\n");
        return true;
    }

    public synchronized boolean contient(String cle) { return cles.contains(cle); }

    /** Enregistre les clés d'un message ACCEPTÉ (un message rejeté puis corrigé doit pouvoir être republié). */
    public synchronized void enregistrer(List<String> nouvelles) { for (String c : nouvelles) nouvelleCle(c); }

    /** Retire les clés « dans le lot en cours » (ex. id_avis) à la clôture, garde les clés techniques globales (eventId). */
    public synchronized void oublierCles(String prefixe) {
        cles.removeIf(c -> c.startsWith(prefixe));
        try { Files.writeString(dir.resolve("cles.txt"), String.join("\n", cles) + (cles.isEmpty() ? "" : "\n")); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    /* ---------- Lot en cours ---------- */

    public synchronized void ajouter(LigneLot l) {
        try { ecrire("lot-en-cours.jsonl", JSON.writeValueAsString(l) + "\n"); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public synchronized List<LigneLot> lotEnCours() {
        Path f = dir.resolve("lot-en-cours.jsonl");
        List<LigneLot> l = new ArrayList<>();
        if (!Files.exists(f)) return l;
        try { for (String s : Files.readAllLines(f, StandardCharsets.UTF_8)) if (!s.isBlank()) l.add(JSON.readValue(s, LigneLot.class)); }
        catch (IOException e) { throw new UncheckedIOException(e); }
        return l;
    }

    public synchronized void viderLotEnCours() {
        try { Files.deleteIfExists(dir.resolve("lot-en-cours.jsonl")); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    /* ---------- Séquence des lots du jour ---------- */

    public synchronized String sequenceSuivante(LocalDate jour) {
        Path f = dir.resolve("sequence.json");
        try {
            Map<String, Integer> m = Files.exists(f) ? JSON.readValue(f.toFile(), new TypeReference<LinkedHashMap<String, Integer>>() {}) : new LinkedHashMap<>();
            int n = m.getOrDefault(jour.toString(), 0) + 1;
            m.clear();
            m.put(jour.toString(), n);
            JSON.writeValue(f.toFile(), m);
            return String.format("%03d", n);
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    /* ---------- Fichiers et historique ---------- */

    public synchronized void conserver(String nom, String contenu) {
        try {
            Files.writeString(dir.resolve("archive").resolve(nom), contenu, StandardCharsets.UTF_8);
            Files.writeString(dir.resolve("a-deposer").resolve(nom), contenu, StandardCharsets.UTF_8);
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public synchronized String fichier(String nom) {
        try {
            Path a = dir.resolve("archive").resolve(Path.of(nom).getFileName().toString());
            return Files.exists(a) ? Files.readString(a, StandardCharsets.UTF_8) : null;
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public synchronized void deposeAvecSucces(String nom) {
        try { Files.deleteIfExists(dir.resolve("a-deposer").resolve(nom)); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public synchronized void historiser(Lot lot) {
        List<Lot> l = lots();
        l.removeIf(x -> x.nom().equals(lot.nom()));
        l.add(0, lot);
        try { JSON.writeValue(dir.resolve("lots.json").toFile(), l.subList(0, Math.min(200, l.size()))); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public synchronized List<Lot> lots() {
        Path f = dir.resolve("lots.json");
        if (!Files.exists(f)) return new ArrayList<>();
        try { return new ArrayList<>(JSON.readValue(f.toFile(), new TypeReference<List<Lot>>() {})); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    /** Empreintes des lots entrants déjà traités (FPAY-02 RT01 : même nom ou même SHA-256 → ignoré). */
    public synchronized boolean dejaTraite(String nom, String sha256) {
        return !nouvelleCle("lot-nom=" + nom) | !nouvelleCle("lot-sha=" + sha256);
    }

    private void ecrire(String fichier, String texte) {
        try {
            Files.writeString(dir.resolve(fichier), texte, StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND, StandardOpenOption.SYNC);
        } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    static void deplacerAtomique(Path de, Path vers) throws IOException {
        Files.move(de, vers, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
    }
}
