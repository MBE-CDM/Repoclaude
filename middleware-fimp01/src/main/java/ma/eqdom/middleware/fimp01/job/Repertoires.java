package ma.eqdom.middleware.fimp01.job;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import ma.eqdom.middleware.fimp01.config.Fimp01Properties;
import ma.eqdom.middleware.fimp01.fichier.NommageFichier;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDate;
import java.util.Optional;

/**
 * Répertoires de travail : en-cours (fichier .tmp), photos (fichier prêt à livrer, conservé pour redépôt),
 * archive (90 jours, volume chiffré en production), retours (fichiers du Hub), etat (JSON par date).
 */
@Component
public class Repertoires {
    private final Path racine;
    private final ObjectMapper json = new ObjectMapper().registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS).enable(SerializationFeature.INDENT_OUTPUT);

    public Repertoires(Fimp01Properties props) { this.racine = props.repertoireTravail(); }

    public Path enCours() { return dossier("en-cours"); }
    public Path photos() { return dossier("photos"); }
    public Path archive() { return dossier("archive"); }
    public Path retours() { return dossier("retours"); }
    public Path etat() { return dossier("etat"); }

    public Path photo(LocalDate d) { return photos().resolve(NommageFichier.nom(d)); }

    private Path dossier(String nom) {
        try { return Files.createDirectories(racine.resolve(nom)); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    public void enregistrer(EtatPhoto e) {
        try {
            Path f = etat().resolve(e.dateArrete().format(NommageFichier.YYYYMMDD) + ".json");
            Path tmp = f.resolveSibling(f.getFileName() + ".tmp");
            json.writeValue(tmp.toFile(), e);
            Files.move(tmp, f, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException ex) { throw new UncheckedIOException(ex); }
    }

    public Optional<EtatPhoto> lire(LocalDate d) {
        Path f = etat().resolve(d.format(NommageFichier.YYYYMMDD) + ".json");
        if (!Files.exists(f)) return Optional.empty();
        try { return Optional.of(json.readValue(f.toFile(), EtatPhoto.class)); } catch (IOException ex) { throw new UncheckedIOException(ex); }
    }
}
